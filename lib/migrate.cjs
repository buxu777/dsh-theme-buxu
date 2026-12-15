/**
 * 不虚 · 会话跨工作区迁移（真移动，2026-11-28）
 *
 * 为什么必须「先退出 DSH 再改文件」：
 *   WorkspaceRegistry 在 Service.init 里把每个会话的 SessionHeader 读进内存缓存
 *   （dsh-workspace/src/index.ts 的 replaceHeaderIndex / indexHeader），
 *   attachSession 校验用的 readSessionHeader() 只查这份缓存；刷新缓存的
 *   replaceHeaderIndex 是 private，插件拿不到。所以运行期改完 cwd 再 attach，
 *   必然继续用旧 cwd 比对，报 "its cwd resolves to 'E:\旧目录'"。
 *
 * 为什么只重压第一帧：
 *   实测本机 131 个会话日志里有 98 个是「多帧 zstd」（每批 append 一帧），
 *   其中 55 个尾部有大片 0 字节；整份解压再重压会破坏它们。
 *   本模块只解压/重压第一帧（header 帧，宿主 assertZstdHeaderFrame 要求它
 *   恰好是一行），其余字节逐字节原样搬运。
 *
 * 归属的真源：
 *   workspace.json（storage-domain 的 single 布局单元，`<home>/storages/workspace.json`）
 *   里每个工作区记录的 sessionIds；会话日志物理位置由 header.cwd 决定
 *   （sessions/<projectKey(cwd)>/<encodeSegment(id)>/session.v4.jsonl.zstd）。
 *   两者必须同时改，否则会话会被 header 校验过滤掉。
 */

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const ZSTD_MAGIC = 0xfd2fb528
/** 宿主写日志时的 zstd 选项：带 checksum（dsh-session-persistence-jsonl/src/zstd.ts）。 */
const CHECKSUM_OPTIONS = { params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 } }

/** 日志文件名（当前格式代）。 */
const LOG_NAME = 'session.v4.jsonl.zstd'

/* ------------------------------------------------------------------ *
 * 路径编码：必须与宿主逐字节一致
 * （dsh-session-persistence-jsonl/src/format.ts 的 projectKey / encodeSegment）
 * ------------------------------------------------------------------ */

function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0')
  }
  return out
}

function projectKey(cwd) {
  if (cwd.length === 0) throw new Error('cannot encode an empty project path')
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i++) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += '~' + code.toString(16).toUpperCase().padStart(4, '0')
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return `--${slug.slice(0, 251)}--`
}

/* ------------------------------------------------------------------ *
 * 多帧 zstd：只定位第一帧，不解压其余部分
 * ------------------------------------------------------------------ */

/**
 * 结构性扫描第一帧的字节范围（不解压）。
 * @param buffer - 完整日志字节。
 * @returns 第一帧的 [start, end)。
 */
function firstFrameRange(buffer) {
  if (buffer.length < 5) throw new Error('日志太短，读不到第一帧')
  if (buffer.readUInt32LE(0) !== ZSTD_MAGIC) throw new Error('第一帧魔数不对（不是 zstd 日志）')
  let off = 4
  const descriptor = buffer.readUInt8(off)
  off += 1
  if ((descriptor & 0x18) !== 0) throw new Error('zstd 帧头保留位非 0')
  const contentSizeFlag = descriptor >>> 6
  const singleSegment = (descriptor & 0x20) !== 0
  const checksum = (descriptor & 0x04) !== 0
  const dictionaryFlag = descriptor & 0x03
  const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
  const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
  off += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
  for (;;) {
    if (buffer.length - off < 3) throw new Error('第一帧被截断（块头不完整）')
    const blockHeader = buffer.readUIntLE(off, 3)
    off += 3
    const lastBlock = (blockHeader & 1) !== 0
    const blockType = (blockHeader >>> 1) & 0x03
    const blockSize = blockHeader >>> 3
    if (blockType === 0x03) throw new Error('第一帧块类型保留值')
    off += blockType === 0x01 ? 1 : blockSize
    if (off > buffer.length) throw new Error('第一帧被截断（块体不完整）')
    if (lastBlock) break
  }
  if (checksum) off += 4
  if (off > buffer.length) throw new Error('第一帧被截断（校验和缺失）')
  return { start: 0, end: off }
}

/**
 * 解出第一帧的文本。
 *
 * 正常情况下第一帧只有一行 header。但本机实测有 2 个会话是**旧格式单帧日志**
 * （整个日志压成一帧，header 与事件在同一帧里）—— 这种日志按当前宿主的
 * `assertZstdHeaderFrame`（要求首帧恰好一行）本来就打不开。这里识别出来
 * 并标记 `legacySingleFrame`，改写字会顺手把它拆成「header 帧 + 正文帧」。
 *
 * @param buffer - 完整日志字节。
 * @returns header 对象、解析出的帧范围、以及是否为旧单帧格式。
 */
function readHeaderFrame(buffer) {
  const range = firstFrameRange(buffer)
  const plaintext = zlib.zstdDecompressSync(buffer.subarray(range.start, range.end))
  const text = plaintext.toString('utf8')
  const lines = text.split('\n')
  /* endsWith('\n') 时最后一段是空串 */
  const body = text.endsWith('\n') ? lines.slice(0, -1) : lines
  if (body.length === 0) throw new Error('第一帧是空的')
  const header = JSON.parse(body[0])
  if (!header || header.type !== 'session' || typeof header.id !== 'string') {
    throw new Error('第一帧不是会话 header')
  }
  const legacySingleFrame = body.length > 1
  return {
    header,
    range,
    text,
    legacySingleFrame,
    /* 旧单帧格式下，首帧里 header 之后的事件行（需要重新压成独立帧）。 */
    leftoverEvents: legacySingleFrame ? body.slice(1) : null,
  }
}

/**
 * 用新 header 重压第一帧，正文帧原样拼接。
 *
 * 普通多帧日志：首帧之外的所有字节**逐字节搬运**，一个字节都不重压。
 * 旧单帧日志：拆成 header 帧 + 事件帧（事件行原样，只是重新分帧）。
 *
 * @param buffer - 原日志完整字节。
 * @param header - 改过 cwd 的 header。
 * @param parsed - readHeaderFrame() 的结果。
 * @returns 新日志字节。
 */
function rewriteHeaderFrame(buffer, header, parsed) {
  const line = JSON.stringify(header) + '\n'
  const frame = zlib.zstdCompressSync(Buffer.from(line, 'utf8'), CHECKSUM_OPTIONS)
  if (parsed.legacySingleFrame) {
    const rest = parsed.leftoverEvents.join('\n') + '\n'
    const bodyFrame = zlib.zstdCompressSync(Buffer.from(rest, 'utf8'), CHECKSUM_OPTIONS)
    return Buffer.concat([frame, bodyFrame])
  }
  return Buffer.concat([frame, buffer.subarray(parsed.range.end)])
}

/* ------------------------------------------------------------------ *
 * workspace.json（single 布局单元）
 * ------------------------------------------------------------------ */

function readWorkspaceUnit(home) {
  const file = path.join(home, 'storages', 'workspace.json')
  const text = fs.readFileSync(file, 'utf8')
  return { file, text, doc: JSON.parse(text) }
}

/** 与 storage-json 的 serialize() 一致：2 空格缩进 + 结尾换行。 */
function serializeWorkspaceUnit(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`
}

/** 原子写：先写同目录临时文件再 rename（同 storage-json 的 writeAtomic 思路）。 */
function writeFileAtomic(file, content, mode = 0o600) {
  const dir = path.dirname(file)
  const temp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`)
  const fd = fs.openSync(temp, 'w', mode)
  try {
    fs.writeFileSync(fd, content)
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.renameSync(temp, file)
}

function findOwner(doc, sessionId) {
  const workspaces = (doc && doc.tables && doc.tables.workspaces) || {}
  for (const [workspaceId, record] of Object.entries(workspaces)) {
    if (record && Array.isArray(record.sessionIds) && record.sessionIds.indexOf(sessionId) >= 0) {
      return { workspaceId, record }
    }
  }
  return undefined
}

function workspaceById(doc, workspaceId) {
  const workspaces = (doc && doc.tables && doc.tables.workspaces) || {}
  return workspaces[workspaceId]
}

/* ------------------------------------------------------------------ *
 * 定位日志
 * ------------------------------------------------------------------ */

/**
 * 在所有项目目录下找这个会话的目录（宿主 findLog 的同构做法）。
 * @param home - DSH home。
 * @param sessionId - 会话 id。
 * @returns 会话目录与日志文件；重复出现视为损坏并抛错。
 */
function locateSessionDir(home, sessionId) {
  const root = path.join(home, 'sessions')
  const segment = encodeSegment(sessionId)
  const matches = []
  let projects = []
  try {
    projects = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  } catch (error) {
    if (error && error.code === 'ENOENT') return undefined
    throw error
  }
  for (const project of projects) {
    const dir = path.join(root, project, segment)
    if (!fs.existsSync(dir)) continue
    const log = path.join(dir, LOG_NAME)
    if (!fs.existsSync(log)) continue
    matches.push({ dir, log, project })
  }
  if (matches.length === 0) return undefined
  if (matches.length > 1) {
    throw new Error(`会话 ${sessionId} 在多个项目目录下都有日志：${matches.map((m) => m.project).join(', ')}`)
  }
  return matches[0]
}

/* ------------------------------------------------------------------ *
 * 迁移主流程
 * ------------------------------------------------------------------ */

/**
 * 把工作区 path 规范成宿主 realpathNormalize() 的形态。
 *
 * 为什么必须做（2026-11-29 自查发现的真实缺陷）：
 *   宿主 `dsh-workspace/src/paths.ts` 的 realpathNormalize() 用 `fs.realpath`，
 *   **会去掉尾部分隔符、解析 `..` 与符号链接**；而 attachSession 校验时是
 *   「realpath(header.cwd) === record.path」逐字符比较。
 *   如果 workspace.json 里的 path 被人手改成带尾斜杠（或含 `..` / 符号链接），
 *   我们照抄它会写出一个 cwd，realpath 后与 record.path 不等 →
 *   成员资格校验失败 → 会话从列表消失。
 *   这里直接对 path 做同样的 realpath，保证写进去的就是规范形态。
 *
 * @param raw - workspace.json 里的 path。
 * @returns 规范化后的绝对路径。
 */
function canonicalCwd(raw) {
  const text = String(raw || '')
  if (!text) throw new Error('工作区 path 为空')
  /* 先做结构规范化（去掉尾分隔符、折叠 . 与 ..），再 realpath 解符号链接。 */
  const normalized = path.resolve(text)
  return fs.realpathSync.native
    ? fs.realpathSync.native(normalized)
    : fs.realpathSync(normalized)
}

/**
 * 把一个会话从当前工作区真搬到目标工作区。
 *
 * 前置条件（调用方负责）：DSH 进程已全部退出，没有写句柄持有该日志。
 *
 * 步骤：
 *   1. 校验目标工作区存在、目录可解析、会话确实属于另一个工作区；
 *   2. 读日志首帧，改 cwd = 目标工作区 path（规范化形态）；
 *   3. 写中断标记 → 写到目标目录（新 header 帧 + 原正文帧逐字节）→ 自检；
 *   4. 备份旧目录（rename）；
 *   5. 改 workspace.json：从旧工作区摘掉，前插到目标工作区；
 *   6. 删掉该会话的 projection cache 记录（cwd 变了，旧缓存必然失配）；
 *   7. 清中断标记。
 *
 * @param home - DSH home 绝对路径。
 * @param sessionId - 要移动的会话 id。
 * @param targetWorkspaceId - 目标工作区 id。
 * @param options - `{ dryRun: true }` 只报告不落盘。
 * @returns 迁移报告。
 */
function moveSession(home, sessionId, targetWorkspaceId, options = {}) {
  const dryRun = options.dryRun === true
  const unit = readWorkspaceUnit(home)
  const target = workspaceById(unit.doc, targetWorkspaceId)
  if (!target) throw new Error(`目标工作区 ${targetWorkspaceId} 不存在`)
  const rawTargetPath = String(target.path || '')
  if (!rawTargetPath) throw new Error(`目标工作区 ${targetWorkspaceId} 没有 path`)

  /* 2026-11-29 自查修复：目标目录必须真实存在且是目录。
     否则搬过去的会话 cwd 指向不存在的路径，宿主 indexHeader 会把它判为
     invalid 并过滤出列表 —— 用户看到的是「会话凭空消失」。
     原来这里没校验，属于会静默丢会话的缺陷。 */
  let targetPath
  try {
    targetPath = canonicalCwd(rawTargetPath)
  } catch (error) {
    throw new Error(
      `目标工作区目录不可解析（"${rawTargetPath}"）：` +
      `${error && error.message ? error.message : String(error)}。请先在磁盘上创建该目录`)
  }
  let targetStat
  try {
    targetStat = fs.statSync(targetPath)
  } catch (error) {
    throw new Error(`目标工作区目录不存在："${targetPath}"。请先创建它，否则会话会从列表消失`)
  }
  if (!targetStat.isDirectory()) throw new Error(`目标工作区路径不是目录："${targetPath}"`)

  const owner = findOwner(unit.doc, sessionId)
  if (!owner) throw new Error(`会话 ${sessionId} 不属于任何工作区（可能已归档在 Ungrouped）`)
  if (owner.workspaceId === targetWorkspaceId) throw new Error('会话已经在该工作区里了')

  const located = locateSessionDir(home, sessionId)
  if (!located) throw new Error(`找不到会话 ${sessionId} 的日志目录`)

  const buffer = fs.readFileSync(located.log)
  const parsed = readHeaderFrame(buffer)
  const { header } = parsed
  if (header.id !== sessionId) throw new Error(`日志 header id (${header.id}) 与请求的会话 (${sessionId}) 不一致`)
  const oldCwd = header.cwd
  if (oldCwd === targetPath) throw new Error('日志里的 cwd 已经是目标目录（归属和工作区记录不一致）')

  const nextHeader = { ...header, cwd: targetPath }
  const nextBuffer = rewriteHeaderFrame(buffer, nextHeader, parsed)

  const targetProject = projectKey(targetPath)
  const targetDir = path.join(home, 'sessions', targetProject, encodeSegment(sessionId))
  const targetLog = path.join(targetDir, LOG_NAME)
  if (fs.existsSync(targetLog)) throw new Error(`目标位置已存在同名日志：${targetLog}`)

  /* 自检：新日志首帧必须刚好一行、cwd 正确、正文一个字节都没变。 */
  const check = readHeaderFrame(nextBuffer)
  if (check.header.cwd !== targetPath) throw new Error('自检失败：新 header 的 cwd 没写进去')
  if (check.legacySingleFrame) throw new Error('自检失败：新日志首帧仍包含事件行')
  if (parsed.legacySingleFrame) {
    const restText = zlib.zstdDecompressSync(nextBuffer.subarray(check.range.end)).toString('utf8')
    if (restText !== parsed.leftoverEvents.join('\n') + '\n') {
      throw new Error('自检失败：旧单帧拆分后事件行不一致')
    }
  } else {
    const before = buffer.subarray(parsed.range.end)
    const after = nextBuffer.subarray(check.range.end)
    if (before.length !== after.length || !before.equals(after)) {
      throw new Error('自检失败：正文帧字节被改动')
    }
  }

  const report = {
    sessionId,
    from: { workspaceId: owner.workspaceId, path: workspaceById(unit.doc, owner.workspaceId).path, dir: located.dir, cwd: oldCwd },
    to: { workspaceId: targetWorkspaceId, path: targetPath, dir: targetDir },
    logBytes: buffer.length,
    headerFrameBytes: parsed.range.end,
    tailBytes: buffer.length - parsed.range.end,
    legacySingleFrame: parsed.legacySingleFrame,
    dryRun,
  }
  if (dryRun) return { ...report, applied: false }

  /* 中断标记：在动第一个文件之前落盘。
     2026-11-29 自查修复：原实现把「日志 rename 到备份」和「改台账」当成两个
     独立步骤，中间若断电/被杀，会出现「台账说会话在 A，日志却在备份目录」
     的半完成状态，宿主启动后该会话直接从列表消失，且没有任何线索告诉它该
     回滚还是继续。宿主自己处理两写分叉时会先持久一个 pendingMutation 标记
     （dsh-workspace/src/index.ts 的 recoverPendingMutation），这里照同一思路：
     先写标记 → 干活 → 删标记。启动时若发现标记，说明上次迁移没做完。 */
  const journalFile = path.join(home, 'storages', 'workspace.json.buxu-move-journal')
  const journal = {
    at: new Date().toISOString(),
    sessionId,
    targetWorkspaceId,
    sourceWorkspaceId: owner.workspaceId,
    sourceDir: located.dir,
    targetDir,
    targetPath,
  }
  writeFileAtomic(journalFile, JSON.stringify(journal, null, 2) + '\n')

  /* 3. 写到目标位置 */
  fs.mkdirSync(targetDir, { recursive: true })
  writeFileAtomic(targetLog, nextBuffer)

  /* 4. 备份旧目录（rename，同盘瞬时完成；不删除，留作回滚） */
  const backupRoot = path.join(home, 'sessions', '..', '_buxu_move_backup')
  fs.mkdirSync(backupRoot, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupDir = path.join(backupRoot, `${sessionId}.${stamp}`)
  fs.renameSync(located.dir, backupDir)

  /* 5. 改归属 */
  const sourceRecord = workspaceById(unit.doc, owner.workspaceId)
  sourceRecord.sessionIds = sourceRecord.sessionIds.filter((id) => id !== sessionId)
  sourceRecord.updatedAt = new Date().toISOString()
  target.sessionIds = [sessionId, ...target.sessionIds.filter((id) => id !== sessionId)]
  target.updatedAt = new Date().toISOString()
  const backupUnit = `${unit.file}.bak-buxu-move-${stamp}`
  fs.copyFileSync(unit.file, backupUnit)
  writeFileAtomic(unit.file, serializeWorkspaceUnit(unit.doc))

  /* 6. 投影缓存：identity 带 cwd，删掉让下次冷折叠重建 */
  const cacheFile = path.join(home, 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
  if (fs.existsSync(cacheFile)) {
    fs.copyFileSync(cacheFile, `${cacheFile}.bak-buxu-move-${stamp}`)
    fs.rmSync(cacheFile)
    report.projectionCacheRemoved = true
  }

  /* 7. 全部落盘成功 → 清中断标记 */
  fs.rmSync(journalFile, { force: true })

  return { ...report, applied: true, backupDir, workspaceUnitBackup: backupUnit }
}

/**
 * 启动自检：上次迁移是否做到一半就断了。
 *
 * 判定与处置（只报告，不自动改动 —— 迁移涉及会话归属，自动猜可能更糟）：
 *   · 标记存在 + 目标日志在 + 台账已指向目标 → 其实做完了，只是标记没删：可以直接删标记
 *   · 标记存在 + 目标日志在 + 台账仍指旧处 → 卡在 4/5 之间：日志已搬走、归属没改
 *   · 标记存在 + 目标日志不在 → 卡在 3 之前：源日志应该还在原位
 *
 * @param home - DSH home。
 * @returns `{ pending: false }` 或带修复建议的报告。
 */
function inspectJournal(home) {
  const journalFile = path.join(home, 'storages', 'workspace.json.buxu-move-journal')
  if (!fs.existsSync(journalFile)) return { pending: false }
  let journal
  try {
    journal = JSON.parse(fs.readFileSync(journalFile, 'utf8'))
  } catch (error) {
    return { pending: true, broken: true, journalFile, message: '中断标记无法解析：' + error.message }
  }
  const targetLog = path.join(journal.targetDir || '', LOG_NAME)
  const targetExists = fs.existsSync(targetLog)
  let ledgerSays = ''
  try {
    const unit = readWorkspaceUnit(home)
    const owner = findOwner(unit.doc, journal.sessionId)
    ledgerSays = owner ? owner.workspaceId : '(不在任何工作区)'
  } catch (error) {
    ledgerSays = '(台账读取失败: ' + error.message + ')'
  }
  let scenario, advice
  if (targetExists && ledgerSays === journal.targetWorkspaceId) {
    scenario = '已完成但标记未清除'
    advice = '迁移其实成功了，直接删除该标记文件即可：' + journalFile
  } else if (targetExists && ledgerSays === journal.sourceWorkspaceId) {
    scenario = '日志已搬走、归属未改'
    advice = '目标日志已就位（' + targetLog + '），但台账仍记在 ' + journal.sourceWorkspaceId
      + '。可从 ' + path.join(home, '_buxu_move_backup') + ' 找回原目录，或手工把 sessionIds 改到 '
      + journal.targetWorkspaceId
  } else if (!targetExists) {
    scenario = '尚未写出目标日志'
    advice = '源目录应仍在原位；确认后删除标记：' + journalFile
  } else {
    scenario = '状态未知'
    advice = '台账=' + ledgerSays + '，目标日志存在=' + targetExists + '，请人工核对'
  }
  return { pending: true, broken: false, journal, targetExists, ledgerSays, scenario, advice, journalFile }
}

/** 从 job 文件执行（helper 用）。job: { home, sessionId, targetWorkspaceId }。 */
function runJob(jobFile) {
  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8'))
  if (!job || typeof job.home !== 'string' || typeof job.sessionId !== 'string' || typeof job.targetWorkspaceId !== 'string') {
    throw new Error('迁移任务文件缺字段')
  }
  return moveSession(job.home, job.sessionId, job.targetWorkspaceId)
}

module.exports = {
  encodeSegment, projectKey, firstFrameRange, readHeaderFrame, rewriteHeaderFrame,
  readWorkspaceUnit, serializeWorkspaceUnit, writeFileAtomic, findOwner, workspaceById,
  locateSessionDir, moveSession, runJob, inspectJournal, canonicalCwd,
}
