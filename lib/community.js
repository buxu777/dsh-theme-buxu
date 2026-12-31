/**
 * 不虚 · 质肤 —— 「GitHub 点星 / 反馈建议」的 Host 半。
 *
 * 为什么要有 Host 半：浏览器里直接打开 github.com 常常打不开，
 * 而本机 Host 进程能访问 api.github.com，也能复用本机 `gh` 登录态。
 * 所以页面只跟同源路由说话，真正的 GitHub 请求都在这里发出：
 *
 *   GET  /dsh-theme-buxu/community.json   仓库星数 / 是否已点星 / 凭据与诊断信息
 *   POST /dsh-theme-buxu/star             点星 / 取消点星（真实改动 GitHub 状态）
 *   POST /dsh-theme-buxu/feedback         以本机 GitHub 身份创建一条 issue
 *
 * 凭据来源（按顺序）：环境变量 GH_TOKEN / GITHUB_TOKEN → 本机 `gh auth token`。
 * 凭据只在 Host 进程内存里用于请求头，绝不下发浏览器、不写文件、不打印日志。
 * 两者都没有时，读取星数仍可用（匿名 API），写操作返回 401，由客户端降级为
 * 「打开仓库 / 复制反馈内容 + 预填 issue 链接」。
 *
 * 安全边界：
 *   - owner/repo 写死为常量，客户端不能指定目标仓库；
 *   - 所有写入型 POST 要求自定义请求头 + 同源校验（挡跨站表单）；
 *   - 请求体大小、标题、正文、联系方式都有上限；
 *   - GitHub 返回的错误文案只做截断展示，不透传凭据或响应头。
 *
 * 路由沿用 webServer 默认准入（同源且已认证的页面才能访问）。
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)

export const REPO_OWNER = 'buxu777'
export const REPO_NAME = 'dsh-theme-buxu'
export const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`
export const ISSUES_URL = `${REPO_URL}/issues`
export const NEW_ISSUE_URL = `${ISSUES_URL}/new`

export const COMMUNITY_ROUTE = '/dsh-theme-buxu/community.json'
export const STAR_ROUTE = '/dsh-theme-buxu/star'
export const FEEDBACK_ROUTE = '/dsh-theme-buxu/feedback'
export const COMMUNITY_HEADER = 'x-buxu-community'

const API_ROOT = 'https://api.github.com'
const API_VERSION = '2022-11-28'
const API_TIMEOUT_MS = 15000
const GH_TIMEOUT_MS = 6000
const MAX_BODY_BYTES = 32 * 1024
const TITLE_MIN = 2
const TITLE_MAX = 120
const BODY_MIN = 5
const BODY_MAX = 6000
const CONTACT_MAX = 120
const FEEDBACK_COOLDOWN_MS = 15000
const ANON_CACHE_TTL_MS = 60 * 1000
const CLIENT_UA = 'dsh-theme-buxu'

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url))
const PACKAGE_DIR = path.resolve(LIB_DIR, '..')

/** 反馈类型 → 仓库已有标签。仓库标签见 GitHub：bug / enhancement / question。 */
export const FEEDBACK_KINDS = Object.freeze({
  bug: { label: 'bug', zh: '问题反馈' },
  feature: { label: 'enhancement', zh: '功能建议' },
  other: { label: 'question', zh: '其他' },
})

/* ------------------------------------------------------------------ *
 * 小工具
 * ------------------------------------------------------------------ */

function messageOf(error) {
  if (!error) return ''
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return ''
  return String(error.message || error)
}

function isTimeout(error) {
  return Boolean(error) && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

/** 诊断信息里的插件版本：直接读包根 package.json，热重载后自然是最新的。 */
export function readPluginVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8'))
    return typeof pkg.version === 'string' ? pkg.version : '未知'
  } catch (error) { return '未知' }
}

/** DSH 版本：优先从安装目录读，读不到以环境变量兜底。 */
export function readDshVersion(env = process.env) {
  const installDir = env && env.DSH_INSTALL_DIR
  if (installDir) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(installDir, 'package.json'), 'utf8'))
      if (pkg && typeof pkg.version === 'string' && pkg.version) return pkg.version
    } catch (error) { /* 读不到就走兜底 */ }
  }
  return '未知'
}

/** 给反馈正文用的诊断块（只含版本与系统，不含任何路径、账号或会话内容）。 */
export function buildDiagnostics(options = {}) {
  const env = options.env || process.env
  return {
    pluginVersion: options.pluginVersion || readPluginVersion(),
    dshVersion: options.dshVersion || readDshVersion(env),
    platform: os.platform(),
    arch: os.arch(),
    osRelease: os.release(),
  }
}

export function formatDiagnostics(d = {}) {
  const lines = [
    `- 插件：dsh-theme-buxu ${d.pluginVersion || '未知'}`,
    `- DSH：${d.dshVersion || '未知'}`,
    `- 系统：${d.platform || '未知'} ${d.osRelease || ''}（${d.arch || '未知'}）`.trim(),
  ]
  return lines.join('\n')
}

/** 生成反馈 issue 的 Markdown 正文；直连提交与降级复制共用同一模板。 */
export function buildFeedbackBody(input, diagnostics) {
  const kind = FEEDBACK_KINDS[input.kind] || FEEDBACK_KINDS.other
  const parts = [
    `### ${kind.zh}`,
    '',
    input.description.trim(),
  ]
  if (input.contact && input.contact.trim()) {
    parts.push('', '### 联系方式（可选）', '', input.contact.trim())
  }
  parts.push('', '### 基础诊断', '', formatDiagnostics(diagnostics))
  parts.push('', '<!-- 由 dsh-theme-buxu 插件页内反馈表单生成；请勿填写密码、Token 或私人会话内容。 -->')
  return parts.join('\n')
}

/** 构造「预填 issue」链接：无凭据时给浏览器兜底用（只含用户自己写的内容）。 */
export function buildNewIssueUrl(input, diagnostics) {
  const url = new URL(NEW_ISSUE_URL)
  url.searchParams.set('title', String(input.title || '').trim().slice(0, TITLE_MAX))
  url.searchParams.set('body', buildFeedbackBody(input, diagnostics))
  const kind = FEEDBACK_KINDS[input.kind]
  if (kind) url.searchParams.set('labels', kind.label)
  return url.toString()
}

/* ------------------------------------------------------------------ *
 * 输入校验
 * ------------------------------------------------------------------ */

function fail(error, code = 'BAD_REQUEST') {
  return { ok: false, code, error }
}

/** 校验反馈表单；返回 { ok:true, value } 或 { ok:false, code, error }。 */
export function validateFeedback(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const kind = typeof input.kind === 'string' ? input.kind : 'other'
  if (!Object.prototype.hasOwnProperty.call(FEEDBACK_KINDS, kind)) {
    return fail('反馈类型无效')
  }
  const title = typeof input.title === 'string' ? input.title.trim().replace(/\s+/g, ' ') : ''
  if (title.length < TITLE_MIN) return fail(`标题至少 ${TITLE_MIN} 个字`)
  if (title.length > TITLE_MAX) return fail(`标题最多 ${TITLE_MAX} 个字`)
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  if (description.length < BODY_MIN) return fail(`描述至少 ${BODY_MIN} 个字`)
  if (description.length > BODY_MAX) return fail(`描述最多 ${BODY_MAX} 个字`)
  const contact = typeof input.contact === 'string'
    ? input.contact.replace(/[\r\n]+/g, ' ').trim()
    : ''
  if (contact.length > CONTACT_MAX) return fail(`联系方式最多 ${CONTACT_MAX} 个字`)
  return { ok: true, value: { kind, title, description, contact } }
}

/* ------------------------------------------------------------------ *
 * 凭据
 * ------------------------------------------------------------------ */

/** 候选 `gh` 可执行文件：PATH 里的 gh，以及 Windows 常见安装位置。 */
export function ghCandidates(env = process.env) {
  const list = ['gh']
  if (os.platform() === 'win32') {
    const programFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files'
    const localAppData = env.LOCALAPPDATA || ''
    list.push(path.join(programFiles, 'GitHub CLI', 'gh.exe'))
    if (localAppData) list.push(path.join(localAppData, 'Programs', 'GitHub CLI', 'gh.exe'))
  }
  return list
}

/**
 * 解析本机凭据：环境变量优先（显式配置），否则问 `gh auth token`。
 * 返回 `{ token, source, login? }` 或 null；token 只留在内存里。
 */
export async function resolveCredential(options = {}) {
  if (options.token) return { token: options.token, source: options.source || 'injected' }
  const env = options.env || process.env
  const execFileImpl = options.execFileImpl || execFileAsync
  const fromEnv = typeof env.GH_TOKEN === 'string' && env.GH_TOKEN.trim()
    ? env.GH_TOKEN.trim()
    : (typeof env.GITHUB_TOKEN === 'string' && env.GITHUB_TOKEN.trim() ? env.GITHUB_TOKEN.trim() : '')
  if (fromEnv) return { token: fromEnv, source: 'env' }
  for (const exe of ghCandidates(env)) {
    try {
      const result = await execFileImpl(exe, ['auth', 'token'], {
        env, timeout: GH_TIMEOUT_MS, windowsHide: true, maxBuffer: 64 * 1024,
      })
      const out = result && typeof result.stdout === 'string' ? result.stdout : ''
      const token = out.trim().split(/\r?\n/)[0].trim()
      if (token) return { token, source: 'gh' }
    } catch (error) { /* 试下一个候选 */ }
  }
  return null
}

/* ------------------------------------------------------------------ *
 * GitHub API 封装（可注入 fetch 便于离线测试）
 * ------------------------------------------------------------------ */

function apiHeaders(token) {
  const headers = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': API_VERSION,
    'user-agent': CLIENT_UA,
  }
  if (token) headers.authorization = `Bearer ${token}`
  return headers
}

async function readJsonSafe(response) {
  try { return await response.json() } catch (error) { return null }
}

/** GitHub 错误 → 用户能看懂的一句话；不把响应头或 token 带出去。 */
function describeGithubError(status, payload, headers) {
  const remaining = headers && typeof headers.get === 'function' ? headers.get('x-ratelimit-remaining') : null
  if (status === 401) return 'GitHub 凭据无效或已过期，请重新运行 gh auth login（或更新 GH_TOKEN）'
  if (status === 403) {
    if (remaining === '0') return 'GitHub API 达到速率限制，请稍后再试'
    return 'GitHub 拒绝了本次操作（可能无权写入该仓库）'
  }
  if (status === 404) return 'GitHub 上找不到仓库，或当前账号没有权限'
  if (status === 422) {
    const first = payload && Array.isArray(payload.errors) && payload.errors[0]
    const detail = first && typeof first.message === 'string' ? `：${first.message.slice(0, 120)}` : ''
    return `GitHub 认为提交内容不合法${detail}`
  }
  if (status === 429) return 'GitHub API 请求过于频繁，请稍后再试'
  if (status >= 500) return `GitHub 服务暂时不可用（HTTP ${status}），请稍后再试`
  return `GitHub 请求失败（HTTP ${status}）`
}

/**
 * 发一次 GitHub API 请求。成功返回 `{ ok:true, status, data, headers }`；
 * 失败返回 `{ ok:false, status, code:'GITHUB_ERROR'|'NETWORK'|'TIMEOUT', error }`。
 */
async function githubRequest(options, method, apiPath, body) {
  const fetchImpl = options.fetchImpl || fetch
  const headers = apiHeaders(options.token)
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(options.timeoutMs || API_TIMEOUT_MS),
  }
  if (body !== undefined) {
    headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetchImpl(`${API_ROOT}${apiPath}`, init)
  } catch (error) {
    if (isTimeout(error)) return { ok: false, status: 0, code: 'TIMEOUT', error: '连接 GitHub 超时，请检查网络或代理后重试' }
    const cause = error && error.cause && error.cause.code ? error.cause.code : ''
    return { ok: false, status: 0, code: 'NETWORK', error: `无法连接 GitHub API${cause ? `（${cause}）` : ''}` }
  }
  const status = Number(response.status) || 0
  /* 204 没有响应体；其余按 JSON 解析，解析失败不影响按状态码判定。 */
  let payload = null
  if (status !== 204) payload = await readJsonSafe(response)
  if (status >= 200 && status < 300) {
    return { ok: true, status, data: payload, headers: response.headers }
  }
  return {
    ok: false,
    status,
    code: 'GITHUB_ERROR',
    error: describeGithubError(status, payload, response.headers),
  }
}

/* ------------------------------------------------------------------ *
 * 业务操作
 * ------------------------------------------------------------------ */

/**
 * 读取社区状态：仓库星数 + （有凭据时）当前账号与是否已点星。
 * 未登录时匿名读仓库信息并做 60 秒缓存，避免消耗匿名额度。
 */
export async function readCommunityState(options = {}, credential = null) {
  const cache = options.cache || null
  const now = options.now ? options.now() : Date.now()
  let repo = null
  let repoError = null
  if (!credential && cache && cache.repo && now - cache.at < ANON_CACHE_TTL_MS) {
    repo = cache.repo
  } else {
    const repoPath = `/repos/${REPO_OWNER}/${REPO_NAME}`
    const r = await githubRequest({ ...options, token: credential ? credential.token : null }, 'GET', repoPath)
    if (r.ok && r.data && typeof r.data === 'object') {
      repo = {
        fullName: String(r.data.full_name || `${REPO_OWNER}/${REPO_NAME}`),
        url: String(r.data.html_url || REPO_URL),
        issuesUrl: ISSUES_URL,
        newIssueUrl: NEW_ISSUE_URL,
        stars: Number.isFinite(r.data.stargazers_count) ? r.data.stargazers_count : 0,
        openIssues: Number.isFinite(r.data.open_issues_count) ? r.data.open_issues_count : 0,
        hasIssues: r.data.has_issues !== false,
      }
      if (cache) { cache.repo = repo; cache.at = now }
    } else {
      repoError = r.error || '读取 GitHub 仓库信息失败'
    }
  }

  let viewer = null
  if (credential) {
    const authedOptions = { ...options, token: credential.token }
    viewer = { source: credential.source, login: null, starred: null }
    const user = await githubRequest(authedOptions, 'GET', '/user')
    if (user.ok && user.data && typeof user.data.login === 'string') viewer.login = user.data.login
    const starred = await githubRequest(authedOptions, 'GET', `/user/starred/${REPO_OWNER}/${REPO_NAME}`)
    if (starred.ok) viewer.starred = true
    else if (starred.status === 404) viewer.starred = false
  }

  const diagnostics = buildDiagnostics(options)
  if (!repo) {
    return {
      ok: false, code: 'UPSTREAM', error: repoError || '读取 GitHub 仓库信息失败',
      connected: Boolean(credential), credentialSource: credential ? credential.source : null,
      viewer, diagnostics, checkedAt: now,
    }
  }
  return {
    ok: true,
    repo, connected: Boolean(credential),
    credentialSource: credential ? credential.source : null,
    viewer, diagnostics, checkedAt: now,
  }
}

/**
 * 点星 / 取消点星。`starred` 是期望状态（true=点星，false=取消）。
 * 成功后立刻重读仓库与 starred 状态返回最新值。
 */
export async function setRepositoryStar(options = {}, credential, desired) {
  if (!credential || !credential.token) {
    return { ...fail('本机尚未登录 GitHub，无法直接点星', 'NO_CREDENTIAL'), needLogin: true }
  }
  if (typeof desired !== 'boolean') return fail('starred 必须是布尔值')
  const path = `/user/starred/${REPO_OWNER}/${REPO_NAME}`
  const r = await githubRequest({ ...options, token: credential.token }, desired ? 'PUT' : 'DELETE', path)
  if (!r.ok) return { ...fail(r.error, r.code || 'GITHUB_ERROR'), status: r.status }
  const state = await readCommunityState({ ...options, cache: null }, credential)
  if (!state.ok) {
    /* 写操作已成功，只是重读失败：仍告诉前端成功，星数用 null 表示未知。 */
    return {
      ok: true, starred: desired, stars: null,
      repo: { fullName: `${REPO_OWNER}/${REPO_NAME}`, url: REPO_URL, issuesUrl: ISSUES_URL },
      warning: state.error,
    }
  }
  return {
    ok: true,
    starred: state.viewer ? state.viewer.starred : desired,
    stars: state.repo.stars,
    repo: state.repo,
  }
}

/** 以本机 GitHub 身份创建反馈 issue。 */
export async function submitFeedback(options = {}, credential, rawInput) {
  if (!credential || !credential.token) {
    return { ...fail('本机尚未登录 GitHub，无法直接提交', 'NO_CREDENTIAL'), needLogin: true }
  }
  const checked = validateFeedback(rawInput)
  if (!checked.ok) return checked
  const input = checked.value
  const diagnostics = buildDiagnostics(options)
  const kind = FEEDBACK_KINDS[input.kind]
  const body = buildFeedbackBody(input, diagnostics)
  const payload = { title: input.title, body }
  if (kind && kind.label) payload.labels = [kind.label]
  const r = await githubRequest(
    { ...options, token: credential.token }, 'POST',
    `/repos/${REPO_OWNER}/${REPO_NAME}/issues`, payload,
  )
  if (!r.ok) return { ...fail(r.error, r.code || 'GITHUB_ERROR'), status: r.status }
  const issue = r.data && typeof r.data === 'object' ? r.data : {}
  return {
    ok: true,
    issue: {
      number: Number.isFinite(issue.number) ? issue.number : null,
      url: typeof issue.html_url === 'string' && issue.html_url.startsWith(REPO_URL + '/issues/') ? issue.html_url : ISSUES_URL,
      title: typeof issue.title === 'string' ? issue.title : input.title,
    },
  }
}

/* ------------------------------------------------------------------ *
 * HTTP 路由层
 * ------------------------------------------------------------------ */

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

/** 与 hot-reload.js 同一套判定：自定义头 + Origin 必须等于 Host（无 Origin 的同源 GET 放行）。
    另外放行桌面客户端自己的特权源 `dsh-app://app`：它的请求没有可对照的 Host 头，
    且写入仍要求自定义头（跨站页面无法无预检发送），与 xdpool 插件的同源判定保持一致。 */
export function isTrustedSameOrigin(req, requireHeader) {
  const headers = (req && req.headers) || {}
  if (requireHeader && String(headers[COMMUNITY_HEADER] || '') !== '1') return false
  const origin = headers.origin
  if (typeof origin !== 'string' || origin === '' || origin === 'null') return true
  let parsed
  try { parsed = new URL(origin) } catch (error) { return false }
  if (parsed.protocol === 'dsh-app:' && parsed.hostname === 'app') return true
  const host = headers.host
  if (typeof host !== 'string' || !host) return false
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase() } catch (error) { return false }
}

/**
 * 读取并限制大小的 JSON 请求体。
 * 返回 `{ ok:true, value }`，或 `{ ok:false, tooLarge }` / `{ ok:false, tooLarge:false }`（格式错误）。
 * 注意不要用 null 表示「超限」，否则与「JSON 字面量 null」无法区分。
 */
async function readJsonBody(req, limitBytes = MAX_BODY_BYTES) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limitBytes) return { ok: false, tooLarge: true }
    chunks.push(chunk)
  }
  if (chunks.length === 0) return { ok: true, value: {} }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, tooLarge: false }
    return { ok: true, value: parsed }
  } catch (error) { return { ok: false, tooLarge: false } }
}

/**
 * 挂载社区路由；由 lib/index.js 的 apply() 调用。缺少 webServer 时静默跳过。
 * 可注入 `loadCredential` / `fetchImpl` 供测试；默认走真实 gh 与 GitHub API。
 */
export function mountCommunity(ctx, options = {}) {
  if (!ctx || typeof ctx.inject !== 'function') return
  ctx.inject(['webServer'], (child) => {
    const deps = {
      fetchImpl: typeof options.fetchImpl === 'function' ? options.fetchImpl : undefined,
      loadCredential: typeof options.loadCredential === 'function' ? options.loadCredential : resolveCredential,
      env: options.env || process.env,
    }
    const anonCache = {}
    let feedbackBusy = false
    let starBusy = false
    let lastFeedbackAt = 0

    const log = (level, text) => {
      try {
        const logger = child.logger
        const fn = logger && logger[level]
        if (typeof fn === 'function') fn.call(logger, '[dsh-theme-buxu] ' + text)
      } catch (error) { /* 日志不可用不影响功能 */ }
    }

    child.effect(() => {
      const unregisterState = child.webServer.register({
        kind: 'exact',
        path: COMMUNITY_ROUTE,
        handler: async (req, res) => {
          const method = String((req && req.method) || 'GET').toUpperCase()
          if (method !== 'GET') {
            writeJson(res, 405, { ok: false, error: '只接受 GET' }, { allow: 'GET' })
            return
          }
          if (!isTrustedSameOrigin(req, false)) {
            writeJson(res, 403, { ok: false, error: '请求来源不受信任' })
            return
          }
          try {
            const credential = await deps.loadCredential({ env: deps.env })
            const payload = await readCommunityState({
              fetchImpl: deps.fetchImpl, env: deps.env, cache: credential ? null : anonCache,
            }, credential)
            writeJson(res, payload.ok ? 200 : 502, payload)
          } catch (error) {
            log('warn', 'community state failed: ' + messageOf(error))
            writeJson(res, 500, { ok: false, error: '读取社区信息时出错，请稍后再试' })
          }
        },
      })

      const unregisterStar = child.webServer.register({
        kind: 'exact',
        path: STAR_ROUTE,
        handler: async (req, res) => {
          const method = String((req && req.method) || 'GET').toUpperCase()
          if (method !== 'POST') {
            writeJson(res, 405, { ok: false, error: '只接受 POST' }, { allow: 'POST' })
            return
          }
          if (!isTrustedSameOrigin(req, true)) {
            writeJson(res, 403, { ok: false, error: '请求来源不受信任' })
            return
          }
          const parsed = await readJsonBody(req)
          if (!parsed.ok) {
            if (parsed.tooLarge) writeJson(res, 413, { ok: false, error: '请求内容过大' })
            else writeJson(res, 400, { ok: false, error: '请求格式不正确' })
            return
          }
          const body = parsed.value
          if (typeof body.starred !== 'boolean') {
            writeJson(res, 400, { ok: false, error: '缺少 starred 参数' })
            return
          }
          if (starBusy) {
            writeJson(res, 409, { ok: false, error: '正在处理上一次操作，请稍候' })
            return
          }
          starBusy = true
          try {
            const credential = await deps.loadCredential({ env: deps.env })
            const result = await setRepositoryStar({ fetchImpl: deps.fetchImpl, env: deps.env }, credential, body.starred)
            if (!result.ok) {
              const status = result.code === 'NO_CREDENTIAL' ? 401 : (result.status === 401 ? 401 : 502)
              writeJson(res, status, result)
              return
            }
            writeJson(res, 200, result)
          } catch (error) {
            log('warn', 'star failed: ' + messageOf(error))
            writeJson(res, 500, { ok: false, error: '点星失败，请稍后再试' })
          } finally {
            starBusy = false
          }
        },
      })

      const unregisterFeedback = child.webServer.register({
        kind: 'exact',
        path: FEEDBACK_ROUTE,
        handler: async (req, res) => {
          const method = String((req && req.method) || 'GET').toUpperCase()
          if (method !== 'POST') {
            writeJson(res, 405, { ok: false, error: '只接受 POST' }, { allow: 'POST' })
            return
          }
          if (!isTrustedSameOrigin(req, true)) {
            writeJson(res, 403, { ok: false, error: '请求来源不受信任' })
            return
          }
          const parsed = await readJsonBody(req)
          if (!parsed.ok) {
            if (parsed.tooLarge) writeJson(res, 413, { ok: false, error: '请求内容过大' })
            else writeJson(res, 400, { ok: false, error: '请求格式不正确' })
            return
          }
          const body = parsed.value
          const now = Date.now()
          if (feedbackBusy) {
            writeJson(res, 409, { ok: false, error: '正在提交上一次反馈，请稍候' })
            return
          }
          if (now - lastFeedbackAt < FEEDBACK_COOLDOWN_MS) {
            writeJson(res, 429, { ok: false, error: '提交太快了，请稍后再试' })
            return
          }
          feedbackBusy = true
          try {
            const credential = await deps.loadCredential({ env: deps.env })
            const result = await submitFeedback({ fetchImpl: deps.fetchImpl, env: deps.env }, credential, body)
            if (!result.ok) {
              const status = result.code === 'NO_CREDENTIAL' ? 401
                : (result.code === 'BAD_REQUEST' ? 400
                  : (result.status === 401 ? 401 : (result.status === 422 ? 422 : 502)))
              writeJson(res, status, result)
              return
            }
            lastFeedbackAt = Date.now()
            writeJson(res, 200, result)
          } catch (error) {
            log('warn', 'feedback failed: ' + messageOf(error))
            writeJson(res, 500, { ok: false, error: '提交反馈时出错，请稍后再试' })
          } finally {
            feedbackBusy = false
          }
        },
      })

      return () => {
        try { unregisterState() } catch (error) { /* 忽略 */ }
        try { unregisterStar() } catch (error) { /* 忽略 */ }
        try { unregisterFeedback() } catch (error) { /* 忽略 */ }
      }
    }, 'dsh-theme-buxu: community routes')
  })
}
