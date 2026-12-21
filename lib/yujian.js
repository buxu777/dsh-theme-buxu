/**
 * 不虚 · 质肤 —— 标题栏「余笺」的纯逻辑（无 I/O，可在普通 Node 里直接测）。
 *
 * 「余笺」= 一张记在标题栏的余额小笺：
 *   · 余额：DSH 账号钱包（或 API Key 回退的 /user/balance）；
 *   · 今日用度：DeepSeek 开放平台全账号当天用量，按「小时桶的北京时间档位 × 官方价目表」估算；
 *   · 峰谷：北京时间周一至周五 09:00–12:00、14:00–18:00 为峰期，
 *           其余时段（含周末与法定节假日全天）为谷期。
 *
 * 口径依据（2026-12-21 核对）：
 *   · DeepSeek 官方《模型 & 价格》：https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
 *   · 2026 年节假日：国办发明电〔2025〕7 号
 *     https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
 *   · 2027 年节假日：国办发明电〔2026〕10 号
 *     https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm
 *
 * 说明：周末一律谷价 —— 官方口径是「周末及中国法定节假日全天均为空闲时段」，
 * 所以调休上班的周末也不按峰期算，节假日表只收放假日期。
 *
 * 用法与字段口径参考了社区插件 dsh-plugin-balance-titlebar（MIT，online0618）与
 * DeepSeek 官方页面；本文件是「余笺」自己的实现，不依赖对方包。
 */

export const YJ_DAY_MS = 86_400_000
export const YJ_BEIJING_OFFSET_MS = 8 * 3_600_000
export const YJ_BEIJING_TZ_SECONDS = 28_800

/** 峰期窗口（北京时间当日分钟数，[起, 止)）。 */
export const YJ_PEAK_WINDOWS_MIN = Object.freeze([
  Object.freeze([540, 720]), // 09:00–12:00
  Object.freeze([840, 1080]), // 14:00–18:00
])

const YJ_BOUNDARY_SPECS = Object.freeze([
  Object.freeze([540, 'peak']),
  Object.freeze([720, 'valley']),
  Object.freeze([840, 'peak']),
  Object.freeze([1080, 'valley']),
])

/** 2026 年放假日期（33 天，国办发明电〔2025〕7 号）。 */
export const YJ_HOLIDAYS_2026 = Object.freeze([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
])

/** 2027 年放假日期（29 天，国办发明电〔2026〕10 号）。 */
export const YJ_HOLIDAYS_2027 = Object.freeze([
  '2027-01-01', '2027-01-02', '2027-01-03',
  '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
  '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13',
  '2027-04-03', '2027-04-04', '2027-04-05',
  '2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-06-09',
  '2027-09-15',
  '2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04',
  '2027-10-05', '2027-10-06', '2027-10-07',
])

/** 内置节假日表（2026–2027）。2028 起未收录：退回「周末 + 工作日两段峰期」的普通规则。 */
export const YJ_DEFAULT_HOLIDAYS = Object.freeze(
  [...YJ_HOLIDAYS_2026, ...YJ_HOLIDAYS_2027].sort(),
)

/**
 * DeepSeek 官方人民币价目表：元 / 百万 tokens，每项为 [谷价, 峰价]。
 * 2026-12-21 对照官方《模型 & 价格》抄录；官方改价后只改这里。
 */
export const YJ_PRICE_TABLE = Object.freeze({
  flash: Object.freeze({
    hit: Object.freeze([0.02, 0.04]),
    miss: Object.freeze([1, 2]),
    out: Object.freeze([4, 8]),
  }),
  pro: Object.freeze({
    hit: Object.freeze([0.15, 0.3]),
    miss: Object.freeze([4.5, 9]),
    out: Object.freeze([13.5, 27]),
  }),
})

/** 旧版/别名模型名（都按 Flash 档计价，官方页脚注 1）。 */
const YJ_FLASH_ALIASES = new Set([
  'deepseek-chat',
  'deepseek-reasoner',
  'deepseek-v3',
  'deepseek-v3.2',
  'deepseek-v4-flash',
  'deepseek-v4-flash-vision-exp',
])

function pad2(value) {
  return value < 10 ? '0' + value : String(value)
}

function numberOrZero(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

export function roundAmount(value, digits = 6) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  const scale = 10 ** digits
  return Math.round((numeric + Number.EPSILON) * scale) / scale
}

function holidaySet(holidays) {
  if (holidays instanceof Set) return holidays
  if (Array.isArray(holidays)) return new Set(holidays)
  return new Set(YJ_DEFAULT_HOLIDAYS)
}

/** 把 epoch 毫秒转成北京时间墙上时钟字段。 */
export function beijingParts(atMs) {
  const d = new Date(Number(atMs) + YJ_BEIJING_OFFSET_MS)
  const year = d.getUTCFullYear()
  const month = d.getUTCMonth() + 1
  const day = d.getUTCDate()
  const hour = d.getUTCHours()
  const minute = d.getUTCMinutes()
  return {
    year,
    month,
    day,
    weekday: d.getUTCDay(),
    hour,
    minute,
    minutes: hour * 60 + minute,
    dateKey: year + '-' + pad2(month) + '-' + pad2(day),
  }
}

/** atMs 所在北京时间自然日的零点（epoch 毫秒）。 */
export function beijingMidnightMs(atMs) {
  return Math.floor((Number(atMs) + YJ_BEIJING_OFFSET_MS) / YJ_DAY_MS) * YJ_DAY_MS - YJ_BEIJING_OFFSET_MS
}

/** 北京时间自然日窗口，供平台用量接口使用（epoch 秒）。 */
export function beijingDayRange(atMs) {
  const startMs = beijingMidnightMs(atMs)
  const startSec = Math.floor(startMs / 1000)
  return {
    dateKey: beijingParts(atMs).dateKey,
    startSec,
    endSec: startSec + 86_400,
    tzOffsetSec: YJ_BEIJING_TZ_SECONDS,
  }
}

/** atMs 此刻是否按峰价计费。 */
export function isPeakAt(atMs, holidays = YJ_DEFAULT_HOLIDAYS) {
  const parts = beijingParts(atMs)
  if (parts.weekday === 0 || parts.weekday === 6) return false
  if (holidaySet(holidays).has(parts.dateKey)) return false
  for (const [from, to] of YJ_PEAK_WINDOWS_MIN) {
    if (parts.minutes >= from && parts.minutes < to) return true
  }
  return false
}

/**
 * 严格晚于 atMs 的下一个峰/谷切换点。谷期整日（周末/节假日）会被跳过。
 * 返回 { at, to: 'peak'|'valley', dayOffset }；一整年都没有工作日时返回 null。
 */
export function nextPeakBoundary(atMs, holidays = YJ_DEFAULT_HOLIDAYS) {
  const hs = holidaySet(holidays)
  const firstDay = beijingMidnightMs(atMs)
  for (let dayOffset = 0; dayOffset <= 370; dayOffset++) {
    const dayStart = firstDay + dayOffset * YJ_DAY_MS
    const day = beijingParts(dayStart)
    if (day.weekday === 0 || day.weekday === 6 || hs.has(day.dateKey)) continue
    for (const [minuteOfDay, to] of YJ_BOUNDARY_SPECS) {
      const at = dayStart + minuteOfDay * 60_000
      if (at > atMs) return { at, to, dayOffset }
    }
  }
  return null
}

/** 模型名 → 价目档；未知模型返回 null（由调用方标「部分估算」，不瞎编价）。 */
export function priceForModel(model) {
  const name = String(model === undefined || model === null ? '' : model).trim().toLowerCase()
  if (!name) return null
  if (/(^|[-_/])pro($|[-_/])/.test(name) || name.includes('deepseek-v4-pro')) return YJ_PRICE_TABLE.pro
  if (name.includes('flash') || YJ_FLASH_ALIASES.has(name)) return YJ_PRICE_TABLE.flash
  return null
}

/**
 * 折叠平台 /api/v0/usage/by_api_key/amount 的响应。
 *
 * 兼容三种外形：完整 { code, data: { biz_code, biz_data } }、裸 { biz_data }、
 * 或直接 { series }（测试/未来改版）。只读 model / buckets / usage 里的数字，
 * 不读取也不回传任何 api_key 标识。
 */
export function foldUsage(raw, options = {}) {
  const fail = (code) => ({ ok: false, code })
  if (!raw || typeof raw !== 'object') return fail('USAGE_SHAPE')
  if (raw.code !== undefined && Number(raw.code) !== 0) {
    return fail(Number(raw.code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const envelope = raw.data && typeof raw.data === 'object' ? raw.data : null
  if (envelope && envelope.biz_code !== undefined && Number(envelope.biz_code) !== 0) {
    return fail(Number(envelope.biz_code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const biz = envelope && envelope.biz_data !== undefined
    ? envelope.biz_data
    : (raw.biz_data !== undefined ? raw.biz_data : raw)
  if (!biz || typeof biz !== 'object' || !Array.isArray(biz.series)) return fail('USAGE_SHAPE')

  const { startSec, endSec, holidays = YJ_DEFAULT_HOLIDAYS } = options
  const models = new Map()
  let amount = 0
  let requests = 0
  let cacheHitTokens = 0
  let cacheMissTokens = 0
  let outputTokens = 0
  let unknownTokens = 0
  let buckets = 0

  const rowFor = (model) => {
    let row = models.get(model)
    if (!row) {
      const price = priceForModel(model)
      row = {
        model,
        priced: Boolean(price),
        amount: 0,
        requests: 0,
        tokens: 0,
        cacheHitTokens: 0,
        cacheMissTokens: 0,
        outputTokens: 0,
      }
      models.set(model, row)
    }
    return row
  }

  for (const series of biz.series) {
    if (!series || typeof series !== 'object') continue
    const model = typeof series.model === 'string' && series.model ? series.model : 'unknown'
    const row = rowFor(model)
    const price = priceForModel(model)
    if (!Array.isArray(series.buckets)) continue
    for (const bucket of series.buckets) {
      if (!bucket || typeof bucket !== 'object') continue
      const time = Number(bucket.time)
      if (!Number.isFinite(time)) continue
      if (startSec !== undefined && time < Number(startSec)) continue
      if (endSec !== undefined && time >= Number(endSec)) continue
      const usage = bucket.usage && typeof bucket.usage === 'object' ? bucket.usage : {}
      const hit = Math.max(0, numberOrZero(usage.PROMPT_CACHE_HIT_TOKEN))
      const miss = Math.max(0, numberOrZero(usage.PROMPT_CACHE_MISS_TOKEN))
      const out = Math.max(0, numberOrZero(usage.RESPONSE_TOKEN))
      const req = Math.max(0, numberOrZero(usage.REQUEST))
      const tokens = hit + miss + out
      buckets++
      requests += req
      cacheHitTokens += hit
      cacheMissTokens += miss
      outputTokens += out
      row.requests += req
      row.tokens += tokens
      row.cacheHitTokens += hit
      row.cacheMissTokens += miss
      row.outputTokens += out
      if (price) {
        const tier = isPeakAt(time * 1000, holidays) ? 1 : 0
        const cost = (hit * price.hit[tier] + miss * price.miss[tier] + out * price.out[tier]) / 1_000_000
        amount += cost
        row.amount += cost
      } else {
        unknownTokens += tokens
      }
    }
  }

  const byModel = [...models.values()]
    .map((row) => ({
      model: row.model,
      priced: row.priced,
      amount: row.priced ? roundAmount(row.amount) : null,
      requests: Math.round(row.requests),
      tokens: Math.round(row.tokens),
      cacheHitTokens: Math.round(row.cacheHitTokens),
      cacheMissTokens: Math.round(row.cacheMissTokens),
      outputTokens: Math.round(row.outputTokens),
    }))
    .sort((a, b) => b.tokens - a.tokens || a.model.localeCompare(b.model))

  return {
    ok: true,
    amount: roundAmount(amount),
    requests: Math.round(requests),
    tokens: Math.round(cacheHitTokens + cacheMissTokens + outputTokens),
    cacheHitTokens: Math.round(cacheHitTokens),
    cacheMissTokens: Math.round(cacheMissTokens),
    outputTokens: Math.round(outputTokens),
    byModel,
    partial: unknownTokens > 0,
    unknownModels: byModel.filter((row) => !row.priced && row.tokens > 0).map((row) => row.model),
    bucketCount: buckets,
    pricedModelCount: byModel.filter((row) => row.priced).length,
  }
}

function walletNumber(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

function pickCurrency(byCurrency) {
  if (byCurrency.size === 0) return null
  if (byCurrency.has('CNY')) return 'CNY'
  if (byCurrency.has('USD')) return 'USD'
  return byCurrency.keys().next().value
}

/** 官方账号 getBalance 结果 → 单一钱包视图（充值 + 赠金，均按币种汇总）。 */
export function normalizeAccountWallets(outcome) {
  if (!outcome || outcome.status !== 'ready' || !Array.isArray(outcome.value)) return null
  const map = new Map()
  const ensure = (currency) => {
    if (!map.has(currency)) map.set(currency, { normal: 0, bonus: 0 })
    return map.get(currency)
  }
  for (const wallet of outcome.value) {
    if (!wallet || typeof wallet !== 'object') continue
    const currency = String(wallet.currency || '').toUpperCase()
    const balance = walletNumber(wallet.balance)
    if (!currency || balance === null) continue
    ensure(currency).normal += balance
  }
  for (const wallet of Array.isArray(outcome.bonusWallets) ? outcome.bonusWallets : []) {
    if (!wallet || typeof wallet !== 'object') continue
    const currency = String(wallet.currency || '').toUpperCase()
    const balance = walletNumber(wallet.balance)
    if (!currency || balance === null) continue
    ensure(currency).bonus += balance
  }
  const currency = pickCurrency(map)
  if (currency === null) return null
  const row = map.get(currency)
  return {
    currency,
    total: roundAmount(row.normal + row.bonus, 8),
    toppedUp: roundAmount(row.normal, 8),
    granted: roundAmount(row.bonus, 8),
    source: 'account',
    available: true,
  }
}

/** GET https://api.deepseek.com/user/balance（API Key 回退）的响应 → 同一钱包视图。 */
export function normalizeApiKeyWallets(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.balance_infos)) return null
  const map = new Map()
  const ensure = (currency) => {
    if (!map.has(currency)) map.set(currency, { total: 0, toppedUp: 0, granted: 0 })
    return map.get(currency)
  }
  for (const wallet of data.balance_infos) {
    if (!wallet || typeof wallet !== 'object') continue
    const currency = String(wallet.currency || '').toUpperCase()
    if (!currency) continue
    const total = walletNumber(wallet.total_balance)
    const granted = walletNumber(wallet.granted_balance)
    const toppedUp = walletNumber(wallet.topped_up_balance)
    const row = ensure(currency)
    if (total !== null) row.total += total
    if (granted !== null) row.granted += granted
    if (toppedUp !== null) row.toppedUp += toppedUp
    if (total === null && granted !== null && toppedUp !== null) row.total += granted + toppedUp
    if (granted === null && total !== null && toppedUp !== null) row.granted += total - toppedUp
    if (toppedUp === null && total !== null && granted !== null) row.toppedUp += total - granted
  }
  const currency = pickCurrency(map)
  if (currency === null) return null
  const row = map.get(currency)
  return {
    currency,
    total: roundAmount(row.total, 8),
    toppedUp: roundAmount(row.toppedUp, 8),
    granted: roundAmount(row.granted, 8),
    source: 'apiKey',
    available: data.is_available !== false,
  }
}

/** 对外暴露的峰谷日历（随快照下发给 Client，Client 不重复维护节假日表）。 */
export function yujianCalendar() {
  return {
    timezone: 'Asia/Shanghai',
    timezoneOffsetSeconds: YJ_BEIJING_TZ_SECONDS,
    peakWindows: YJ_PEAK_WINDOWS_MIN.map((pair) => [...pair]),
    holidays: [...YJ_DEFAULT_HOLIDAYS],
  }
}
