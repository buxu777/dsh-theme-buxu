/**
 * 不虚 · 质肤 —— 标题栏「余笺」的 Host 半。
 *
 * 只做一件事：注册一条同源只读路由 /dsh-theme-buxu/yujian.json，把
 * 「账号余额 + 今日全账号用度估算 + 峰谷日历」汇总成一份清洗过的 JSON。
 * 所有凭据（账号 grant、Platform session、API Key）只在 Host 进程内使用，
 * 不下发浏览器、不写文件、不打印日志。
 *
 * 路由沿用 DSH webServer 的默认准入（required）：只有已认证的同源页面能访问。
 *
 * 挂载方式：由 lib/index.js 的 apply() 调 mountYujian(ctx)，内部通过
 * ctx.inject(['webServer', 'deepseekAccount']) 等两个服务就绪再注册；缺少任一
 * 服务（例如非 Web profile）时只是不出现余笺，不影响主题其它功能。
 */

import fs from 'node:fs'
import path from 'node:path'
import {
  beijingDayRange,
  foldUsage,
  normalizeAccountWallets,
  normalizeApiKeyWallets,
  yujianCalendar,
} from './yujian.js'

export const YUJIAN_ROUTE = '/dsh-theme-buxu/yujian.json'

const BALANCE_API_URL = 'https://api.deepseek.com/user/balance'
const USAGE_PATH = '/api/v0/usage/by_api_key/amount'
const CACHE_TTL_MS = 10_000
const BALANCE_TIMEOUT_MS = 20_000
const USAGE_TIMEOUT_MS = 20_000

let cachedDshVersion = ''

/** 取当前运行的 DSH 版本（用于账号接口的 x-client-version）；读不到时退回保守值。 */
function dshVersion() {
  if (cachedDshVersion) return cachedDshVersion
  try {
    const installDir = process.env.DSH_INSTALL_DIR
    if (installDir) {
      const pkg = JSON.parse(fs.readFileSync(path.join(installDir, 'package.json'), 'utf8'))
      if (pkg && typeof pkg.version === 'string' && pkg.version) {
        cachedDshVersion = pkg.version
        return cachedDshVersion
      }
    }
  } catch (error) { /* 读不到就退回下面的值 */ }
  cachedDshVersion = '0.3.0'
  return cachedDshVersion
}

function clientMeta() {
  return {
    version: dshVersion(),
    locale: 'zh-CN',
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  }
}

function issue(scope, code, message, stale = false) {
  return { scope, code, message, stale }
}

function isTimeoutOrAbort(error) {
  return Boolean(error) && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

function requestSignal(parentSignal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs)
  return parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout
}

function jsonResponseHeaders() {
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    pragma: 'no-cache',
    'x-content-type-options': 'nosniff',
  }
}

function writeJson(res, status, value, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    ...jsonResponseHeaders(),
    'content-length': String(body.length),
    ...extraHeaders,
  })
  res.end(body)
}

/** 只放行 http(s) 的官方充值 / 用量链接；其余一律丢弃。 */
function sanitizeLinks(state) {
  const links = state && typeof state === 'object' ? state.links : null
  if (!links || typeof links !== 'object') return null
  const pick = (raw) => {
    try {
      const url = new URL(String(raw))
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
    } catch (error) { return null }
  }
  const topUpUrl = pick(links.topUpUrl)
  const usageUrl = pick(links.usageUrl)
  if (!topUpUrl && !usageUrl) return null
  return { topUpUrl, usageUrl }
}

/**
 * 读余额：优先 DSH 官方账号钱包（与「设置 → 账户」同一路）；
 * 未登录或接口不可用时，才回退到 DEEPSEEK_API_KEY 的 /user/balance。
 */
async function readBalance(account, getService, signal) {
  let accountIssue = null
  try {
    const outcome = await account.getBalance(clientMeta())
    if (outcome === null) {
      accountIssue = issue('balance', 'SIGNED_OUT', '未登录 DeepSeek 账号')
    } else if (outcome && outcome.status === 'ready') {
      const normalized = normalizeAccountWallets(outcome)
      if (normalized) return { value: { ...normalized, at: Date.now() } }
      accountIssue = issue('balance', 'BALANCE_SHAPE', '账号余额数据格式异常')
    } else {
      accountIssue = issue('balance', 'BALANCE_UNAVAILABLE', '账号余额服务暂时不可用')
    }
  } catch (error) {
    accountIssue = isTimeoutOrAbort(error)
      ? issue('balance', 'BALANCE_TIMEOUT', '账号余额服务响应超时')
      : issue('balance', 'BALANCE_UNAVAILABLE', '账号余额服务暂时不可用')
  }

  let fallbackIssue = null
  try {
    const credentials = typeof getService === 'function' ? getService('credentials') : null
    const credential = credentials && typeof credentials.resolve === 'function'
      ? await credentials.resolve('DEEPSEEK_API_KEY')
      : null
    if (!credential || !credential.value) {
      fallbackIssue = issue('balance', 'NO_API_KEY', '未配置可用于余额查询的 API Key')
    } else {
      const response = await fetch(BALANCE_API_URL, {
        method: 'GET',
        headers: {
          authorization: 'Bearer ' + String(credential.value),
          accept: 'application/json',
        },
        redirect: 'error',
        signal: requestSignal(signal, BALANCE_TIMEOUT_MS),
      })
      if (!response.ok) {
        fallbackIssue = response.status === 401
          ? issue('balance', 'API_KEY_REJECTED', 'API Key 被拒绝，无法查询余额')
          : issue('balance', 'BALANCE_HTTP_ERROR', '余额服务暂时不可用')
      } else {
        let raw = null
        try { raw = await response.json() } catch (error) { raw = null }
        const normalized = normalizeApiKeyWallets(raw)
        if (normalized) return { value: { ...normalized, at: Date.now() } }
        fallbackIssue = issue('balance', 'BALANCE_SHAPE', '余额服务返回的数据格式异常')
      }
    }
  } catch (error) {
    fallbackIssue = isTimeoutOrAbort(error)
      ? issue('balance', 'BALANCE_TIMEOUT', '余额服务响应超时')
      : issue('balance', 'BALANCE_UNAVAILABLE', '余额服务暂时不可用')
  }

  if (accountIssue && accountIssue.code === 'SIGNED_OUT' && fallbackIssue) {
    return {
      error: {
        ...fallbackIssue,
        code: fallbackIssue.code === 'NO_API_KEY' ? 'SIGNED_OUT' : fallbackIssue.code,
      },
    }
  }
  return { error: accountIssue || fallbackIssue || issue('balance', 'BALANCE_UNAVAILABLE', '余额服务暂时不可用') }
}

/**
 * 读今日全账号用度：用 Host-only 的 Platform 会话只读请求用量接口，
 * 按小时桶的北京时间档位 × 官方人民币价目表在本地估算。
 */
async function readUsage(account, signal) {
  let session = null
  try {
    session = await account.getPlatformSession()
  } catch (error) {
    return { error: issue('usage', 'USAGE_UNAVAILABLE', '无法读取 DeepSeek 账号会话') }
  }
  if (!session || !session.token || !session.origin) {
    return { error: issue('usage', 'SIGNED_OUT', '登录 DeepSeek 账号后可看全账号今日用度') }
  }

  const range = beijingDayRange(Date.now())
  let url = null
  try {
    url = new URL(USAGE_PATH, session.origin)
    url.searchParams.set('start', String(range.startSec))
    url.searchParams.set('end', String(range.endSec))
    url.searchParams.set('tz', String(range.tzOffsetSec))
  } catch (error) {
    return { error: issue('usage', 'USAGE_UNAVAILABLE', '今日用度服务地址无效') }
  }

  let response = null
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        ...(session.requestHeaders && typeof session.requestHeaders === 'object' ? session.requestHeaders : {}),
        'x-dsh-auth-token': session.token,
        accept: 'application/json',
      },
      redirect: 'error',
      signal: requestSignal(signal, USAGE_TIMEOUT_MS),
    })
  } catch (error) {
    return {
      error: isTimeoutOrAbort(error)
        ? issue('usage', 'USAGE_TIMEOUT', '今日用度服务响应超时')
        : issue('usage', 'USAGE_UNAVAILABLE', '无法连接今日用度服务'),
    }
  }

  if (response.status === 401) {
    return { error: issue('usage', 'SESSION_EXPIRED', 'DeepSeek 登录已失效，请到设置里重新登录') }
  }
  if (!response.ok) {
    return { error: issue('usage', 'USAGE_HTTP_ERROR', '今日用度服务暂时不可用（HTTP ' + response.status + '）') }
  }

  let raw = null
  try { raw = await response.json() } catch (error) { raw = null }
  const folded = foldUsage(raw, { startSec: range.startSec, endSec: range.endSec })
  if (!folded.ok) {
    if (folded.code === 'SESSION_EXPIRED') {
      return { error: issue('usage', 'SESSION_EXPIRED', 'DeepSeek 登录已失效，请到设置里重新登录') }
    }
    return { error: issue('usage', 'USAGE_SHAPE', '今日用度数据格式异常') }
  }

  return {
    value: {
      date: range.dateKey,
      ...folded,
      estimated: true,
      at: Date.now(),
      windowStart: range.startSec,
      windowEnd: range.endSec,
    },
  }
}

/**
 * 挂载「余笺」路由。由 lib/index.js 的 apply() 调用。
 * 依赖 webServer + deepseekAccount；缺少时静默不挂载，主题照常工作。
 */
export function mountYujian(ctx) {
  if (!ctx || typeof ctx.inject !== 'function') return
  ctx.inject(['webServer', 'deepseekAccount'], (child) => {
    let disposed = false
    let cache = null
    let inflight = null
    /* 最近一次真正取到新数据的时刻（epoch 毫秒）。全部失败、沿用上次读数时，
       fetchedAt 必须仍是它，界面上的「上次成功 HH:mm:ss」才不是刷新失败的时刻。 */
    let lastSuccessAt = 0
    const controller = new AbortController()
    const lastGood = { balance: null, usage: null }

    async function buildSnapshot() {
      const todayKey = beijingDayRange(Date.now()).dateKey
      const [balanceResult, usageResult, links] = await Promise.all([
        readBalance(child.deepseekAccount, (key) => child.get(key), controller.signal)
          .catch(() => ({ error: issue('balance', 'BALANCE_UNAVAILABLE', '余额服务暂时不可用') })),
        readUsage(child.deepseekAccount, controller.signal)
          .catch(() => ({ error: issue('usage', 'USAGE_UNAVAILABLE', '今日用度服务暂时不可用') })),
        Promise.resolve()
          .then(() => child.deepseekAccount.getState())
          .then(sanitizeLinks)
          .catch(() => null),
      ])

      const issues = []
      let balance = null
      if (balanceResult.value) {
        balance = balanceResult.value
        lastGood.balance = balance
      } else {
        const error = balanceResult.error || issue('balance', 'BALANCE_UNAVAILABLE', '余额服务暂时不可用')
        if (lastGood.balance) {
          balance = lastGood.balance
          issues.push({ ...error, stale: true })
        } else {
          issues.push(error)
        }
      }

      /* 本次至少有一路取到了新数据 → 更新「上次成功」时刻；全失败则保留旧时刻。 */
      if (balanceResult.value || usageResult.value) lastSuccessAt = Date.now()

      let usage = null
      if (usageResult.value) {
        usage = usageResult.value
        lastGood.usage = usage
      } else {
        const error = usageResult.error || issue('usage', 'USAGE_UNAVAILABLE', '今日用度服务暂时不可用')
        // 跨到新的北京自然日后，不把昨天的用度当成今天显示。
        if (lastGood.usage && lastGood.usage.date === todayKey) {
          usage = lastGood.usage
          issues.push({ ...error, stale: true })
        } else {
          issues.push(error)
        }
      }

      return {
        ok: true,
        fetchedAt: lastSuccessAt || null,
        stale: issues.some((entry) => entry.stale === true),
        balance,
        usage,
        links,
        calendar: yujianCalendar(),
        issues,
      }
    }

    async function getSnapshot(force) {
      const now = Date.now()
      if (!force && cache && now - cache.at < CACHE_TTL_MS) return cache.payload
      if (inflight) return inflight
      inflight = buildSnapshot()
        .then((payload) => {
          if (!disposed) cache = { at: Date.now(), payload }
          return payload
        })
        .finally(() => { inflight = null })
      return inflight
    }

    child.effect(() => {
      const unregister = child.webServer.register({
        kind: 'exact',
        path: YUJIAN_ROUTE,
        handler: async (req, res) => {
          const method = String(req.method || 'GET').toUpperCase()
          if (method !== 'GET' && method !== 'POST') {
            writeJson(res, 405, { ok: false, error: 'method not allowed' }, { allow: 'GET, POST' })
            return
          }
          try {
            const payload = await getSnapshot(method === 'POST')
            writeJson(res, 200, payload)
          } catch (error) {
            writeJson(res, 500, { ok: false, error: '余笺暂时读不到账户数据' })
          }
        },
      })

      return () => {
        disposed = true
        try { controller.abort() } catch (error) { /* 忽略 */ }
        cache = null
        inflight = null
        try { unregister() } catch (error) { /* 忽略 */ }
      }
    }, 'dsh-theme-buxu: yujian route')
  })
}
