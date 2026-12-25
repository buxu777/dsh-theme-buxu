/**
 * 不虚 · 质肤 —— 「热重载插件」的 Host 半。
 *
 * 在运行中的 DSH 里只替换本插件：借用 DSH 自带的 HMR 服务
 * `hmr.reconcileProfile()`（`@deepseek-ai/dsh-hmr`，DSH 0.2.1+ 提供）比较
 * 已加载模块与磁盘文件，逐出改动的模块并重启受影响的插件条目，然后由
 * 客户端刷新页面加载新的 client.js。不关闭进程、不重启整个应用。
 *
 * 为什么不是直接调一次就完事：
 *   - 发请求的这个实例马上会被换掉，但它的闭包还活着（HTTP 响应对象属于
 *     webServer，不属于插件），所以同一个请求仍能把结果写回去。
 *   - 如果新代码连加载都过不了，Host 不会保留旧代码。因此先对改动的文件做
 *     预检（相对导入是否存在 + `node --check` 语法检查），不通过就不发起
 *     替换，旧版本继续跑。
 *   - 哪个实例正在服务必须记在每个模块之外（globalThis 上的 Symbol），
 *     因为被换掉的正是模块本身。
 *
 * 另有只读状态路由 /dsh-theme-buxu/hot-reload-status：热重载排队时客户端
 * 轮询它，看到服务实例换了再刷新页面。两个路由都沿用 webServer 的默认
 * 认证准入；写入型 POST 还要求自定义请求头 + 同源校验，挡住跨站表单。
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)

export const HOT_RELOAD_ROUTE = '/dsh-theme-buxu/hot-reload'
export const HOT_RELOAD_STATUS_ROUTE = '/dsh-theme-buxu/hot-reload-status'
export const HOT_RELOAD_HEADER = 'x-buxu-hot-reload'

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url))
const PACKAGE_DIR = path.resolve(LIB_DIR, '..')
const INSTANCE_KEY = Symbol.for('dsh-theme-buxu.serving-instance')
const CLIENT_FILE = 'lib/client.js'
/* 等 HMR 队列的上限：超时后返回 202「已排队」，HMR 本身继续跑，客户端轮询状态。 */
const QUEUE_WAIT_MS = 5000
/* reconcileProfile 返回后给新实例注册路由的余量（正常是随调用即时完成）。 */
const SETTLE_WAIT_MS = 2000

let instanceSequence = 0

/** HMR 服务按形状识别：老版本 DSH 的 hmr 服务没有 reconcileProfile。 */
export function asHmr(value) {
  if (!value || typeof value !== 'object') return undefined
  return typeof value.runExclusive === 'function' && typeof value.reconcileProfile === 'function'
    ? value
    : undefined
}

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

function readService(ctx, name) {
  if (!ctx || typeof ctx.get !== 'function') return undefined
  try { return ctx.get(name) } catch (error) { return undefined }
}

/** 当前在提供服务的实例记录（跨模块替换保存在 globalThis 上）。 */
export function currentInstance() {
  return globalThis[INSTANCE_KEY]
}

/** 宣告本实例开始服务，并拍一份 lib 文件的当前快照。 */
export function claimInstance(files) {
  instanceSequence += 1
  const id = `${String(Date.now())}-${String(instanceSequence)}-${Math.random().toString(16).slice(2, 8)}`
  const record = { id, files: files || snapshotPluginFiles() }
  globalThis[INSTANCE_KEY] = record
  const handle = {
    id,
    files: record.files,
    /* 被 HMR 停掉时 cleanup 会调用 release()；用来区分「没轮到本插件替换」与
       「已停掉、等新实例挂上来」。reconcileProfile 返回后若仍未被 release，
       说明 HMR 根本没动本插件，不必白等 settle 窗口。 */
    released: false,
    release: () => {
      handle.released = true
      const now = globalThis[INSTANCE_KEY]
      if (now && now.id === id) delete globalThis[INSTANCE_KEY]
    },
  }
  return handle
}

/** 列出本插件 lib/ 下的脚本文件（相对包根，正斜杠）。 */
function listPluginFiles() {
  try {
    return fs.readdirSync(LIB_DIR)
      .filter((name) => /\.(?:js|cjs|mjs)$/i.test(name))
      .sort()
      .map((name) => 'lib/' + name)
  } catch (error) {
    return []
  }
}

/** 记录 lib 下每个脚本的大小与修改时间，用来判断磁盘上有没有新代码。 */
export function snapshotPluginFiles() {
  const files = {}
  for (const rel of listPluginFiles()) {
    try {
      const st = fs.statSync(path.join(PACKAGE_DIR, rel))
      files[rel] = `${String(st.size)}:${String(st.mtimeMs)}`
    } catch (error) {
      files[rel] = null
    }
  }
  return files
}

/** 对比两份快照，返回新增 / 改动 / 删除的文件相对路径。 */
export function diffPluginFiles(before, after) {
  const a = before && typeof before === 'object' ? before : {}
  const b = after && typeof after === 'object' ? after : {}
  const names = new Set([...Object.keys(a), ...Object.keys(b)])
  const changed = []
  for (const name of names) {
    if ((a[name] ?? null) !== (b[name] ?? null)) changed.push(name)
  }
  return changed.sort()
}

/** 只认真正的 node.exe；找不到时退回 Electron exe（保留 ELECTRON_RUN_AS_NODE=1）。 */
function resolveCheckNode() {
  const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')
  const candidates = [
    /node\.exe$/i.test(process.execPath) ? { exe: process.execPath, electron: false } : null,
    { exe: path.join(home, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'node', 'bin', 'node.exe'), electron: false },
    process.env.DSH_NODE_EXECUTABLE && /node\.exe$/i.test(process.env.DSH_NODE_EXECUTABLE)
      ? { exe: process.env.DSH_NODE_EXECUTABLE, electron: false } : null,
    (process.env.DSH_NODE_EXECUTABLE || process.execPath)
      ? { exe: process.env.DSH_NODE_EXECUTABLE || process.execPath, electron: true } : null,
  ].filter(Boolean)
  for (const c of candidates) {
    try { if (fs.existsSync(c.exe)) return c } catch (error) { /* 看下一个 */ }
  }
  return null
}

/**
 * 预检改动的文件：相对导入必须存在；交给 `node --check` 做语法检查。
 * 返回 `{ ok, checked, detail }`；找不到 node 时 checked=false 放行（与
 * dshmarket 的做法一致，避免只读环境把功能彻底锁死）。
 */
export async function preflightChanged(changed) {
  const problems = []
  const importPattern = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"](\.\.?\/[^'"]+)['"]/g
  for (const rel of changed) {
    const abs = path.join(PACKAGE_DIR, rel)
    let text = null
    try { text = fs.readFileSync(abs, 'utf8') } catch (error) { problems.push(rel + ' 读不到') }
    if (text === null) continue
    let match
    while ((match = importPattern.exec(text)) !== null) {
      const spec = match[1].split(/[?#]/)[0]
      const target = path.resolve(path.dirname(abs), spec)
      if (!fs.existsSync(target)) problems.push(path.basename(rel) + ' 引用了不存在的文件 ' + match[1])
    }
  }
  if (problems.length > 0) {
    return { ok: false, checked: true, detail: problems.slice(0, 3).join('；') }
  }
  const node = resolveCheckNode()
  if (!node) return { ok: true, checked: false, detail: '' }
  const env = Object.assign({}, process.env)
  if (node.electron) env.ELECTRON_RUN_AS_NODE = '1'
  else delete env.ELECTRON_RUN_AS_NODE
  delete env.NODE_OPTIONS
  for (const rel of changed) {
    const abs = path.join(PACKAGE_DIR, rel)
    try {
      await execFileAsync(node.exe, ['--check', abs], { env, windowsHide: true, timeout: 8000 })
    } catch (error) {
      const raw = String((error && error.stderr) || (error && error.message) || error).trim()
      const first = raw.split(/\r?\n/).filter(Boolean).slice(0, 3).join(' ').slice(0, 240)
      return { ok: false, checked: true, detail: path.basename(rel) + ' 语法检查未通过：' + first }
    }
  }
  return { ok: true, checked: true, detail: '' }
}

function reply(status, body) {
  return { status, body }
}

/**
 * 执行一次原地热重载。返回 `{ status, body }`，由路由原样写成 JSON。
 * 可注入 `{ queueWaitMs, settleWaitMs, log }` 方便测试。
 */
export async function performHotReload(ctx, instance, options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {}
  const hmr = asHmr(readService(ctx, 'hmr'))
  if (hmr === undefined) {
    return reply(501, {
      ok: false,
      outcome: 'unsupported',
      error: '当前 DSH 不支持原地热重载（没有可用的 HMR 服务）。请用「重启应用」。',
    })
  }
  if (!instance) {
    return reply(500, {
      ok: false,
      outcome: 'failed',
      error: '热重载状态丢失，请用「重启应用」。',
    })
  }

  const changed = diffPluginFiles(instance.files, snapshotPluginFiles())
  if (changed.length > 0) {
    const verdict = await preflightChanged(changed)
    if (!verdict.ok) {
      log('warn', 'preflight refused: ' + verdict.detail)
      return reply(422, {
        ok: false,
        outcome: 'refused',
        detail: verdict.detail,
        error: '新代码没通过预检，旧版本继续正常运行：' + verdict.detail,
      })
    }
    if (!verdict.checked) log('warn', 'preflight skipped: no usable node executable')
  }
  const hostChanged = changed.some((rel) => rel !== CLIENT_FILE)
  log('info', 'hot reload requested (changed: ' + (changed.join(', ') || 'none') + ')')

  let swap
  try {
    swap = Promise.resolve(hmr.runExclusive(() => hmr.reconcileProfile()))
  } catch (error) {
    const detail = messageOf(error)
    const stillOurs = currentInstance() && currentInstance().id === instance.id
    log('warn', 'hot reload could not start: ' + detail)
    return reply(502, stillOurs ? {
      ok: false,
      outcome: 'restart-needed',
      detail,
      error: '热重载没有启动（' + detail + '），旧版本继续运行。请用「重启应用」。',
    } : {
      ok: false,
      outcome: 'failed',
      detail,
      error: '热重载失败，插件未能启动。请完全退出并重新打开 DSH。',
    })
  }

  const queueWaitMs = options.queueWaitMs ?? QUEUE_WAIT_MS
  let timer
  const waited = await Promise.race([
    swap.then((report) => ({ report }), (error) => ({ error })),
    new Promise((resolve) => { timer = setTimeout(() => resolve('queued'), queueWaitMs) }),
  ]).finally(() => { clearTimeout(timer) })

  if (waited === 'queued') {
    /* 已经排进 HMR 队列的替换不能撤；这里只是不再等它，让客户端去轮询状态路由。 */
    void swap.catch((error) => log('warn', 'queued hot reload failed: ' + messageOf(error)))
    return reply(202, {
      ok: true,
      outcome: 'queued',
      before: instance.id,
      message: 'DSH 正在处理其他变更，热重载已排队，完成后会自动刷新页面。',
    })
  }

  if (waited && waited.error) {
    const detail = messageOf(waited.error)
    const now = currentInstance()
    if (now && now.id !== instance.id) {
      log('info', 'hot reload completed despite reported error: ' + detail)
      return reply(200, { ok: true, outcome: 'reloaded', instance: now.id })
    }
    const stillOurs = now && now.id === instance.id
    log('warn', 'hot reload failed: ' + detail)
    return reply(502, stillOurs ? {
      ok: false,
      outcome: 'restart-needed',
      detail,
      error: '热重载失败，旧版本仍在运行。可以修正后再试，或用「重启应用」。',
    } : {
      ok: false,
      outcome: 'failed',
      detail,
      error: '热重载失败，插件未能启动。请完全退出并重新打开 DSH。',
    })
  }

  const report = (waited && waited.report) || { warnings: [], pending: [] }
  const finishUnchanged = () => {
    const pending = Array.isArray(report.pending) ? report.pending : []
    const pendingOurs = pending.some((item) => item && typeof item.url === 'string' && item.url.includes('dsh-theme-buxu'))
    if (report.restartReason !== undefined || pendingOurs || (hostChanged && changed.length > 0)) {
      const why = report.restartReason !== undefined
        ? 'DSH 无法比较运行中的模块文件'
        : pendingOurs
          ? '有宿主模块改动需要重启才能生效'
          : 'DSH 没有识别到本插件的宿主代码变动'
      log('warn', 'hot reload did not replace this instance: ' + why)
      return reply(502, {
        ok: false,
        outcome: 'restart-needed',
        detail: why,
        error: '这次没能热重载插件（' + why + '），旧版本仍在运行。请用「重启应用」。',
      })
    }
    return reply(200, {
      ok: true,
      outcome: changed.length > 0 ? 'refreshed' : 'current',
      clientChanged: changed.includes(CLIENT_FILE),
      instance: instance.id,
    })
  }
  let now = currentInstance()
  if (now && now.id !== instance.id) {
    log('info', 'hot reload complete')
    return reply(200, { ok: true, outcome: 'reloaded', instance: now.id })
  }
  /* reconcileProfile 已经返回、本插件却没被 release：HMR 没有动它，
     马上按「无改动 / 需重启」答复，避免白等 settle 窗口（实测能省约 2 秒）。 */
  if (now && now.id === instance.id && !instance.released) return finishUnchanged()

  const settleWaitMs = options.settleWaitMs ?? SETTLE_WAIT_MS
  const deadline = Date.now() + settleWaitMs
  for (;;) {
    now = currentInstance()
    if (now && now.id !== instance.id) {
      log('info', 'hot reload complete')
      return reply(200, { ok: true, outcome: 'reloaded', instance: now.id })
    }
    if (now && now.id === instance.id && !instance.released) return finishUnchanged()
    if (Date.now() >= deadline) break
    await new Promise((resolve) => setTimeout(resolve, 60))
  }

  now = currentInstance()
  if (now && now.id === instance.id) return finishUnchanged()
  return reply(502, {
    ok: false,
    outcome: 'failed',
    error: '热重载后新版本没有启动，请完全退出并重新打开 DSH。',
  })
}

function writeJson(res, status, value, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    pragma: 'no-cache',
    'x-content-type-options': 'nosniff',
    'content-length': String(body.length),
    ...extraHeaders,
  })
  res.end(body)
}

function isTrustedSameOrigin(req, requireHeader) {
  const headers = (req && req.headers) || {}
  if (requireHeader && String(headers[HOT_RELOAD_HEADER] || '') !== '1') return false
  const origin = headers.origin
  if (typeof origin !== 'string' || origin === '' || origin === 'null') return true
  const host = headers.host
  if (typeof host !== 'string' || !host) return false
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase() } catch (error) { return false }
}

/** 挂载热重载与状态路由；由 lib/index.js 的 apply() 调用。缺少 webServer 时静默跳过。 */
export function mountHotReload(ctx) {
  if (!ctx || typeof ctx.inject !== 'function') return
  ctx.inject(['webServer'], (child) => {
    let busy = false
    let instance = null
    const log = (level, text) => {
      try {
        const logger = child.logger
        const fn = logger && logger[level]
        if (typeof fn === 'function') fn.call(logger, '[dsh-theme-buxu] ' + text)
      } catch (error) { /* 日志不可用不影响功能 */ }
    }

    child.effect(() => {
      instance = claimInstance(snapshotPluginFiles())
      const unregisterReload = child.webServer.register({
        kind: 'exact',
        path: HOT_RELOAD_ROUTE,
        handler: async (req, res) => {
          const method = String((req && req.method) || 'GET').toUpperCase()
          if (method !== 'POST') {
            writeJson(res, 405, { ok: false, outcome: 'method-not-allowed', error: '只接受 POST' }, { allow: 'POST' })
            return
          }
          if (!isTrustedSameOrigin(req, true)) {
            writeJson(res, 403, { ok: false, outcome: 'forbidden', error: '请求来源不受信任' })
            return
          }
          if (busy) {
            writeJson(res, 409, { ok: false, outcome: 'busy', error: '正在热重载，请稍候' })
            return
          }
          busy = true
          try {
            const result = await performHotReload(child, instance, { log })
            writeJson(res, result.status, result.body)
          } catch (error) {
            const detail = messageOf(error)
            log('warn', 'hot reload route failed: ' + detail)
            writeJson(res, 500, {
              ok: false,
              outcome: 'failed',
              detail,
              error: '热重载过程中出错：' + detail + '。请用「重启应用」。',
            })
          } finally {
            busy = false
          }
        },
      })
      const unregisterStatus = child.webServer.register({
        kind: 'exact',
        path: HOT_RELOAD_STATUS_ROUTE,
        handler: (req, res) => {
          const method = String((req && req.method) || 'GET').toUpperCase()
          if (method !== 'GET') {
            writeJson(res, 405, { ok: false, error: '只接受 GET' }, { allow: 'GET' })
            return
          }
          if (!isTrustedSameOrigin(req, false)) {
            writeJson(res, 403, { ok: false, error: '请求来源不受信任' })
            return
          }
          const now = currentInstance()
          writeJson(res, 200, { ok: true, instance: now ? now.id : null, at: Date.now() })
        },
      })
      return () => {
        try { unregisterReload() } catch (error) { /* 忽略 */ }
        try { unregisterStatus() } catch (error) { /* 忽略 */ }
        if (instance) instance.release()
      }
    }, 'dsh-theme-buxu: hot reload route')
  })
}