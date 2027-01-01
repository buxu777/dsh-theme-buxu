/**
 * 不虚 · 质肤 —— 「更新检查」的 Host 半。
 *
 * 为什么要有 Host 半：页面里直接请求 registry.npmjs.org 会撞 CORS，
 * 而且不同机器的 npm 镜像可达性不同。所以页面只问同源路由：
 *
 *   GET /dsh-theme-buxu/update.json[?force=1]
 *
 * Host 读取包内 package.json 的当前版本，向 npm 官方源查 latest 标签，
 * 官方源失败时回退 npmmirror，按语义化版本比较得到 updateAvailable。
 * 结果在 Host 进程内存缓存 6 小时（失败缓存 60 秒避免反复超时），
 * ?force=1 强制重查。只有打开插件页时检查一次，没有定时轮询。
 * 这里只做检查，不下载、不写文件；真正的安装由客户端走 DSH 官方
 * pluginManager / dshmarket v1 通道完成。
 *
 * 隐私：请求只带包名与固定 User-Agent，不带任何账号、设备或本机信息。
 *
 * 安全边界：只接受 GET；同源校验；只查写死的包名；不向客户端透传原始错误细节。
 */

import { readPluginVersion, REPO_URL, isTrustedSameOrigin } from './community.js'

export const UPDATE_ROUTE = '/dsh-theme-buxu/update.json'
export const UPDATE_PACKAGE_NAME = 'dsh-theme-buxu'
export const UPDATE_CACHE_TTL_MS = 6 * 60 * 60 * 1000
export const UPDATE_ERROR_TTL_MS = 60 * 1000
export const UPDATE_FETCH_TIMEOUT_MS = 6000
export const UPDATE_REGISTRIES = Object.freeze([
  Object.freeze({ name: 'npmjs', url: 'https://registry.npmjs.org' }),
  Object.freeze({ name: 'npmmirror', url: 'https://registry.npmmirror.com' }),
])

const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

/** 解析语义化版本（含预发布与构建元数据）；不合法返回 null。 */
export function parseSemver(value) {
  if (typeof value !== 'string') return null
  const m = SEMVER_RE.exec(value.trim())
  if (!m) return null
  const major = Number(m[1])
  const minor = Number(m[2])
  const patch = Number(m[3])
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) return null
  const prerelease = m[4] ? m[4].split('.') : []
  /* 语义化版本：预发布里的纯数字标识不得有前导零（"01" 非法，"0" 合法）。 */
  if (prerelease.some((part) => part === '' || (/^\d+$/.test(part) && part.length > 1 && part.startsWith('0')))) return null
  return { major, minor, patch, prerelease }
}

function compareIdentifiers(a, b) {
  const aNumeric = /^\d+$/.test(a)
  const bNumeric = /^\d+$/.test(b)
  if (aNumeric && bNumeric) {
    const na = Number(a)
    const nb = Number(b)
    return na === nb ? 0 : (na < nb ? -1 : 1)
  }
  if (aNumeric) return -1
  if (bNumeric) return 1
  return a === b ? 0 : (a < b ? -1 : 1)
}

/** 语义化版本比较：a<b 返回 -1，a>b 返回 1，相等 0；任一不合法返回 null。 */
export function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return null
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] < pb[key] ? -1 : 1
  }
  const al = pa.prerelease
  const bl = pb.prerelease
  if (al.length === 0 && bl.length === 0) return 0
  if (al.length === 0) return 1
  if (bl.length === 0) return -1
  const n = Math.max(al.length, bl.length)
  for (let i = 0; i < n; i++) {
    const x = al[i]
    const y = bl[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const c = compareIdentifiers(x, y)
    if (c !== 0) return c
  }
  return 0
}

/** 是否有比当前版本更新的版本。 */
export function isNewerVersion(latest, current) {
  const c = compareSemver(latest, current)
  return c !== null && c > 0
}

/** 依次询问 npm 官方源与 npmmirror；返回首个可用结果，全部失败抛错。 */
export async function fetchLatestVersion(options = {}) {
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : globalThis.fetch
  if (typeof fetchImpl !== 'function') throw new Error('当前环境不支持 fetch')
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : UPDATE_FETCH_TIMEOUT_MS
  const registries = Array.isArray(options.registries) && options.registries.length > 0
    ? options.registries
    : UPDATE_REGISTRIES
  let lastError = ''
  for (const registry of registries) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller
      ? setTimeout(() => { try { controller.abort() } catch (error) { /* 忽略 */ } }, timeoutMs)
      : null
    try {
      const init = {
        method: 'GET',
        headers: { accept: 'application/json', 'user-agent': 'dsh-theme-buxu-update-check' },
        signal: controller ? controller.signal : undefined,
      }
      const res = await fetchImpl(registry.url + '/' + UPDATE_PACKAGE_NAME + '/latest', init)
      if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0))
      const data = await res.json()
      const version = data && typeof data.version === 'string' ? data.version.trim() : ''
      if (!parseSemver(version)) throw new Error('返回的版本号无效')
      return { version, source: registry.name, registry: registry.url }
    } catch (error) {
      lastError = error && error.name === 'AbortError'
        ? '请求超时'
        : (error && error.message ? error.message : String(error))
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  throw new Error(lastError || '所有 npm 源均不可用')
}

/**
 * 创建更新检查器：进程内缓存 + 并发去重。
 * 可注入 now / ttlMs / errorTtlMs / fetchLatest / readCurrent 供测试。
 */
export function createUpdateChecker(options = {}) {
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : UPDATE_CACHE_TTL_MS
  const errorTtlMs = Number.isFinite(options.errorTtlMs) ? options.errorTtlMs : UPDATE_ERROR_TTL_MS
  const fetchLatest = typeof options.fetchLatest === 'function'
    ? options.fetchLatest
    : (overrides) => fetchLatestVersion(Object.assign({}, options, overrides))
  const readCurrent = typeof options.readCurrent === 'function' ? options.readCurrent : readPluginVersion
  let cached = null
  let inflight = null

  async function runCheck() {
    const current = readCurrent()
    if (!parseSemver(current)) {
      return { ok: false, current, error: '无法读取插件当前版本' }
    }
    try {
      const latest = await fetchLatest()
      const payload = {
        ok: true,
        current,
        latest: latest.version,
        updateAvailable: isNewerVersion(latest.version, current),
        checkedAt: new Date(now()).toISOString(),
        source: latest.source,
        releaseUrl: REPO_URL + '/releases/tag/v' + latest.version,
      }
      cached = { payload, expiresAt: now() + ttlMs }
      return payload
    } catch (error) {
      const payload = {
        ok: false,
        current,
        checkedAt: new Date(now()).toISOString(),
        error: '检查更新失败：' + (error && error.message ? error.message : String(error)),
      }
      cached = { payload, expiresAt: now() + errorTtlMs }
      return payload
    }
  }

  async function checkUpdate(opts = {}) {
    const force = !!(opts && opts.force === true)
    if (!force && cached && cached.expiresAt > now()) {
      const payload = cached.payload
      /* 包内 package.json 可能已被更新流程改掉（热重载后本模块未重建、或同一
         进程内先更新后重查）：命中缓存时也按磁盘上的当前版本重新比较，避免
         刚更新完页面还提示「有更新」。 */
      if (payload && payload.ok === true && typeof payload.latest === 'string') {
        const current = readCurrent()
        if (parseSemver(current) && current !== payload.current) {
          return Object.assign({}, payload, {
            current,
            updateAvailable: isNewerVersion(payload.latest, current),
          })
        }
      }
      return payload
    }
    if (inflight) return inflight
    inflight = runCheck().finally(() => { inflight = null })
    return inflight
  }

  return {
    checkUpdate,
    clear: () => { cached = null },
  }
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

/**
 * 挂载更新检查路由；由 lib/index.js 的 apply() 调用。缺少 webServer 时静默跳过。
 * 可注入 fetchImpl / ttlMs / now / readCurrent / fetchLatest 供测试。
 */
export function mountUpdate(ctx, options = {}) {
  if (!ctx || typeof ctx.inject !== 'function') return
  ctx.inject(['webServer'], (child) => {
    const checker = createUpdateChecker(options)
    const log = (level, text) => {
      try {
        const logger = child.logger
        const fn = logger && logger[level]
        if (typeof fn === 'function') fn.call(logger, '[dsh-theme-buxu] ' + text)
      } catch (error) { /* 日志不可用不影响功能 */ }
    }
    child.effect(() => {
      const unregister = child.webServer.register({
        kind: 'exact',
        path: UPDATE_ROUTE,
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
          let force = false
          try {
            force = new URL(String((req && req.url) || '/'), 'http://localhost').searchParams.get('force') === '1'
          } catch (error) { force = false }
          try {
            const payload = await checker.checkUpdate({ force })
            writeJson(res, payload.ok ? 200 : 502, payload)
          } catch (error) {
            log('warn', 'update check failed: ' + (error && error.message ? error.message : String(error)))
            writeJson(res, 500, { ok: false, error: '检查更新时出错，请稍后再试' })
          }
        },
      })
      return () => { try { unregister() } catch (error) { /* 忽略 */ } }
    }, 'dsh-theme-buxu: update route')
  })
}
