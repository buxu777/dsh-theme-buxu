/**
 * 不虚 · Buxu — Host half.
 *
 * 主题的视觉全部在浏览器端（CSS 变量 + 头像节点注入），
 * 但**配置**必须落在这里：DSH 的设置体系是
 *   服务端 `Config` schema（schemastery）
 *     → 设置文档（user-settings）
 *       → 客户端 `ctx.configForms.get(namespace)`
 * 只有在这里声明了字段，设置页才有东西可渲染、值才能持久化到
 * `cordis.patch.yml` 同级的用户设置文档里（而不是 localStorage 那种易失存储）。
 *
 * 参照官方 `@deepseek-ai/dsh-client-ui-chat` 的做法：
 *   - 用 `z.object({...})` 定义字段（带 default，老用户无值时也能跑）
 *   - `apply` 里 `ctx.inject(['settings'], ...)` 后 `settings.configure`
 *
 * @module dsh-theme-buxu
 */

import z from '@deepseek-ai/schemastery'
import { spawn, execFileSync as cpExecFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { mountYujian } from './yujian-host.js'
import { mountHotReload } from './hot-reload.js'
import { mountCommunity } from './community.js'
import { mountUpdate } from './update.js'

/** Host 配置入口 ID：必须与 cordis.patch.yml 的 id 一致，不是 npm 包名。 */
export const BUXU_SETTINGS_NAMESPACE = 'ui-theme-buxu'
/** 内置配色 id（与 lib/client.js 的 PALETTES 键一一对应；顺序与 paletteOrder() 对齐：
    浅色 11 套在前，深色 7 套在后；深色组里炭金 tanjin 排第一（2026-12-22 用户要求）。
    当前共 18 套（2026-12-14 新增炭金 tanjin 为默认配色，另加橄榄 olive）。
    客户端另支持 custom:<毫秒时间戳> 形式的自定义配色 id（定义存 customPalettes）。 */
export const PALETTE_IDS = [
  'rose',
  'apricot',
  'milktea',
  'ricepaper',
  'bamboo',
  'sage',
  'mist',
  'cloud2',
  'lavender',
  'smokeviolet',
  'lotus',
  /* 2026-12-22：深色组第一 = 质肤·炭金（默认皮肤，用户指定排深色第一个）。 */
  'tanjin',
  'slate2',
  'scarletnight',
  'mossnight',
  'cangqing',
  'nightviolet',
  /* 2026-12-14：质肤·橄榄（橄榄绿底 + 杏色，带纸纹）。 */
  'olive'
]
const HEX_COLOR = z.string().pattern(/^#[0-9a-fA-F]{6}$/)
/** 自定义渐变色标：实色 #RRGGBB，或空串 = 「无/透明」（用相邻色补齐，渐变不断层）。
    只给 effortCustomColors 用，不放宽强调色等其它 #RRGGBB 字段。 */
const GRADIENT_STOP = z.union([z.const(''), HEX_COLOR])
const AVATAR_DATA = z.string().pattern(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).max(512 * 1024)
const EMPTY_AVATAR = z.const('')

/* ------------------------------------------------------------------ *
 * 配色
 * ------------------------------------------------------------------ */

/** 灰阶倾向：中性（原版）/ 偏冷 / 偏暖。影响侧栏与面板的色相偏移。 */
export const TONES = ['neutral', 'cool', 'warm']

/** 透视质感档位（2026-11-21）。
    off=纯色（v0.10.x 行为，回退保底）；soft=玻璃层（侧栏列 / 输入卡 /
    右键菜单半透明 + 环境光斑画布）；full=再加窗口两端环境光带。
    硬红线（防「AI 味」，见效果图 buxu-glass-proposal 的纪律表）：
    玻璃只给「层」（侧栏 / 输入卡 / 菜单），正文气泡、代码块、弹窗表面
    一律保持实色；blur 半径 22~28px；圆角、间距、字号沿用 DSH 现有几何。
    首期仅对深色配色生效 —— 云白 / 宣纸的浅色玻璃易发灰发脏，先不碰。 */
export const GLASS_MODES = ['off', 'soft', 'full']

/** 标题栏「余笺」图标（2026-12-21）。
    bag=用户提供的金色钱袋图（默认）；coins=金币（Phosphor，MIT）；
    line=线性钱袋（Tabler，MIT）；seal=原版「余」字印。
    与客户端 YJ_ICON_KINDS 保持一致。 */
export const YUJIAN_ICONS = ['bag', 'coins', 'line', 'seal']

/* 2026-11-23：透视档（acrylic）整条线已删除。
   曾计划给 DSH 主窗口挂系统亚克力（setBackgroundMaterial）让桌面透出来，
   但插件宿主是受限 Node 进程 —— import('electron') 只返回路径字符串，
   拿不到 BrowserWindow API，命令必然失败。用户已确认放弃这条路。
   原先这里还导出 BUXU_ACRYLIC_ON_COMMAND / OFF_COMMAND，一并移除。
   如果 DSH 未来向插件暴露窗口材质 API，需要从这里重新加回：
     ① GLASS_MODES 增加 'acrylic'
     ② 导出两条命令常量并在下方注册 handler
     ③ 客户端 glassCss 恢复 acrylic 分支与 effectiveGlassMode 的直通
   现在不要再保留半截代码：不可达的分支只会误导后来的人。 */

/** 推理等级进度条色彩方案（与客户端 EFFORT_GRADIENTS 的 id 一致）。
    2026-11-07 精简为 4 套预置 + custom；
    2026-11-16 扩到 6 套预置（新增 graphite 石墨灰 / coral 珊瑚朱）+ custom。
    user:* 形如 user:1699999999999 的 id 由 effortUserPresets 动态提供，
    这里不枚举（schema 用字符串前缀校验代替）。
    **2026-12-07 修 bug**：16 套新配色的 effort 推荐值指向 8 套新方案
    （ember / blushfire / amber / mossfire / seafire / violetfire /
    orchidfire / inferno）。白名单曾漏了它们，导致换配色时
    persistSettings 的 mutate 整批被 schema 拒收 → 皮肤跳回上一个。
    旧版 8 套**保留**，老配置可能存了那些 id，删掉会导致解析失败。 */
export const EFFORT_GRADIENT_IDS = [
  /* 2026-12-07 新方案：起点浅、终点深，强度越高颜色越燃 */
  'codex', 'ember', 'blushfire', 'amber', 'mossfire',
  'seafire', 'violetfire', 'orchidfire', 'inferno',
  /* 旧版预置（2026-12-07 前）：保留仅为老配置兼容 */
  'blueramp', 'sunrise', 'ocean', 'indigo', 'graphite', 'coral',
  'crimson', 'walnut',
  'custom'
]

/** 用户自存预设的上限（含名称与 4 色）。 */
export const EFFORT_USER_PRESETS_MAX = 6

/** 自定义渐变色标默认值（4 段：0% / 34% / 67% / 100%）。 */
export const DEFAULT_EFFORT_CUSTOM = ['#4A6FD4', '#7C5FD0', '#A85BC4', '#D1569E']

/* ------------------------------------------------------------------ *
 * 字段定义
 *   每个字段都必须有 default —— 用户从未打开过设置页时也要有值。
 * ------------------------------------------------------------------ */

export const BuxuSettingsFields = {
  /**
   * 总开关：关闭后客户端彻底卸载主题（移除注入的 CSS、头像节点、
   * 深浅覆盖与所有根属性），界面回到 DSH 官方原生皮肤。
   * 默认开启；即时生效，不需要重启。
   */
  enabled: z.boolean().default(true),

  /**
   * 配色方案 id（PALETTES 的 key）。
   * **2026-11-05 补上**：此前设置页一直在写 `palette`，但 schema 里没声明，
   * Host 的 form.set 可能拒收 → 切配色不持久化。色板自带 scheme，
   * 选中哪套就决定深浅，取代原 colorMode 字段。
   */
  /** 默认「质肤·炭金」= tanjin（深色·原生布局，带纸纹）。
      2026-12-15：默认值从云白（cloud2）改为炭金（用户指定默认皮肤）。
      · 配置里显式写了 palette 的用户不受影响（默认值只是兜底）。
      · id 保持不变，已持久化的用户选择不会失效。 */
  palette: z.union([
    ...PALETTE_IDS,
    /* 2026-12-15：自定义配色 id（custom:<毫秒时间戳>），定义存 customPalettes */
    z.string().pattern(/^custom:\d{1,16}$/)
  ]).default('tanjin'),

  /** 用户自定义配色（2026-12-15）。
      存 JSON 字符串数组：
        [{"id":"custom:1765800000000","name":"我的配色","sidebar":"#1F2A36","bg":"#26303A","accent":"#E0A030"}]
      只存 3 个主色（左侧菜单栏底色 + 内容区底色 + 强调色），其余 token 由客户端推导；
      sidebar 为 2026-12-15 晚新增，旧条目缺该字段时回落为与 bg 相同；
      名称最长 24 字，最多 6 套，解析失败或非法项一律丢弃。 */
  customPalettes: z.string().max(8 * 1024).default('[]'),

  /** 强调色（发送键、页签激活下划线、链接等品牌语义元素）。
      2026-12-07 起强调色永远跟随当前配色，不再允许用户单独设置；
      此字段仅为兼容老配置保留，客户端不再消费。默认值仅作兜底。 */
  accent: HEX_COLOR.default('#F56619'),

  /** @deprecated 强调色归属标记（2026-11-18 新增，2026-12-07 废弃）。
      字段保留仅为兼容老配置，客户端不再读取。 */
  accentUserSet: z.boolean().default(false),

  /** 灰阶倾向。 */
  tone: z.union(TONES).default('neutral'),

  /** 透视质感（2026-11-21，用户确认采纳玻璃路线）。
      默认 soft：装完/升级完能立刻看出新能力，不满意一键回「关闭」。
      仅对深色配色生效（浅色自动按纯色渲染）；系统「降低透明度」开启时回退实色。
      性能门禁：真机 FPS ≥ 官方默认 95% 才算过线；实现上把 backdrop-filter
      限制在小面积（右键菜单），侧栏/输入卡走纯半透明（背后是平滑画布，
      无锐利内容可模糊，省掉最大面积的模糊开销）。 */
  glassEffect: z.union(GLASS_MODES).default('soft'),

  /** 排印优化（2026-11-22，A 项）：等宽数字 + 中西文混合字体栈 + 会话正文行高。
      全部温和声明（不带 !important），官方显式声明处自动让位；
      字重秩序刻意不动 —— 官方层级已存在，硬改就是打架。 */
  typography: z.boolean().default(true),


  /* ------------------------------------------------------------------ *
   * 【已停用的几何字段 · 2026-11-09】
   * 下面 5 个字段（panelRadius / panelGutter / topStrip / toolbarHeight /
   * bubbleRadius）原本驱动「2 系列精修布局」的 CSS 改写。该布局层已整体
   * 剥离（仅存于维护者本地归档），官方也没有任何几何量是第三方可覆盖
   * 契约（practices.md:34/35、ui-theme README.zh L137-138），故设置页不再
   * 显示这 5 个滑块。
   * **字段保留不删**：老用户配置文档里可能已有这些值，schema 继续接受可避免
   * 启动时解析失败 / 值被冲掉；它们只是不再被客户端消费。
   * ------------------------------------------------------------------ */

  /** @deprecated 2026-11-09 布局层已剥离，设置页已移除，保留仅为兼容旧配置。 */
  panelRadius: z.number().min(0).max(16).step(1).default(6),

  /** @deprecated 2026-11-09 同上。 */
  panelGutter: z.number().min(0).max(12).step(1).default(6),

  /** @deprecated 2026-11-09 同上。 */
  topStrip: z.number().min(0).max(12).step(1).default(6),

  /** @deprecated 2026-11-09 同上。 */
  toolbarHeight: z.number().min(36).max(64).step(1).default(48),

  /** 侧栏推荐宽度 px（官方范围 264–420）。契约：ctx.layout.panels.setSidebar。 */
  sidebarWidth: z.number().min(264).max(420).step(1).default(268),

  /** 侧栏行高 px（仅作用于本插件的侧栏导航行密度，非官方契约）。 */
  sidebarRowHeight: z.number().min(24).max(40).step(1).default(30),

  /** @deprecated 2026-11-09 布局层已剥离，设置页已移除，保留仅为兼容旧配置。 */
  bubbleRadius: z.number().min(0).max(24).step(1).default(14),

  /** 内容列最大宽度 px（超出则不再跟随窗口）。 */
  contentMaxWidth: z.number().min(680).max(1600).step(10).default(1400),

  /** 内容列是否跟随窗口宽度。关掉则完全交给官方默认（920 上限）。 */
  contentFollowWindow: z.boolean().default(true),

  /** 是否渲染对话头像。 */
  avatarsEnabled: z.boolean().default(true),

  /**
   * 头像尺寸 px。
   * 2026-12-12：上限 40 → 56。用户反馈「头像再放大一些，看起来更明显」。
   * 上限提高后，气泡旁的留白（padding-left/right = avatarSize + 常量）与
   * 头像的 right 偏移都会自动跟随，不需要另外改几何；
   * 垂直方向由 CSS 的 top: clamp(...) 按尺寸自动居中（见 client.js 的
   * [data-tn-avatar] 规则），不会因为头像变大而往下坠。
   * 2026-12-31：默认值 26 → 48（与 client.js 的 GEO_DEFAULTS / DEFAULTS_FOR_UI 对齐，
   * 用户反馈头像再放大一点点）。显式保存过 avatarSize 的配置不受影响。
   */
  avatarSize: z.number().min(18).max(56).step(1).default(48),

  /**
   * 头像圆角比例（0 = 方形，50 = 正圆）。
   * 用百分比而不是 px：头像尺寸是可调的，百分比能自动跟随，
   * 且 50% 天然等于正圆（不用除以 2）。
   * 默认 12 —— 26px 头像约 3px 圆角，能明显看出收角、消掉生硬直角，
   * 又不会切到内置鲸鱼图的鱼鳍和尾巴（用户反馈 2% 只有 0.5px，等于没圆角）。
   */
  avatarRadius: z.number().min(0).max(50).step(1).default(12),

  /**
   * @deprecated 内置头像形态（2026-12-03 新增，2026-12-10 废弃）。
   *
   * 内置用户头像全配色统一为一张黄底墨镜笑脸（2026-12-22 起，不再随配色变色），无形态切换。
   * 字段**保留**是为了不让已持久化的配置把整份 schema 顶掉
   * （Host 的 configForms 对未声明的字段可能拒收整份配置）。
   * 客户端不再读它，界面也没有对应控件。
   */
  avatarShape: z.union(['seal', 'person']).default('person'),

  /**
   * @deprecated 是否给「我」头像加深色外框（2026-12-04 新增，已废弃）。
   *
   * 当前实现不再绘制外框（CSS 里已无 outline 规则），字段仅兼容保留。
   */
  avatarRing: z.boolean().default(false),

  /** 助手头像自定义图（data URL）；空字符串表示用内置鲸鱼图。 */
  assistantAvatar: z.union([EMPTY_AVATAR, AVATAR_DATA]).default(''),

  /** 用户头像自定义图（data URL）；空字符串表示用统一的内置墨镜笑脸（不随配色变色）。 */
  userAvatar: z.union([EMPTY_AVATAR, AVATAR_DATA]).default(''),
  /** 「最近使用」头像历史（2026-11-13）：各自最多 3 张，只记用户上传过的自定义图。
      存 JSON 字符串数组（与 sessionMarks 同款写法：schemastery 对 string 的
      max/default 已实测可用，数组类型的校验行为未实测）。点缩略图即换，
      「恢复默认」不写入历史（用户确认只存上传过的自定义图）。
      每项仍是完整 data URL，受 persistSettings/configForms 持久化，跨重启保留。 */
  assistantAvatarHistory: z.string().max(512 * 3 * 1024).default('[]'),
  userAvatarHistory: z.string().max(512 * 3 * 1024).default('[]'),

  /**
   * 推理等级进度条色彩方案。默认「余烬」ember（与客户端 DEFAULT_EFFORT_GRADIENT 对齐）。
   * effortUserSet 为 false 时实际跟随当前配色的 palette.effort 推荐值。
   * custom 表示使用下方 effortCustomColors 的 4 个色值。
   * 2026-11-16：新增 user:<id> 形式，指向 effortUserPresets 里的用户自存预设。
   * 用 pattern 校验而非枚举 user:* 的具体 id（id 在运行时才生成）。
   */
  /* 2027-01-01：内置预设从 18 个精简为 5 个（余烬 / Codex 蓝紫 /
     绯焰 / 琥珀 / 海焰）。被移除的旧 id 仍列入白名单，避免老配置在
     启动/回读时整批被 schema 拒收（与 EFFORT_GRADIENT_IDS 注释的
     「旧版 8 套保留」同一思路）；它们不再出现在客户端可选列表里，
     客户端在渲染时会按 currentEffortPresetId 折算到保留项。 */
  effortGradient: z.union([
    ...EFFORT_GRADIENT_IDS,
    z.string().pattern(/^user:\d{1,16}$/)
  ]).default('ember'),

  /** 用户是否手动选过推理条（2026-11-18）。
      false = 跟随当前配色方案自带的 effort 推荐值；
      true  = 永久使用用户自己选的方案，切换配色不再覆盖。 */
  effortUserSet: z.boolean().default(false),

  /** 自定义渐变：4 个 #RRGGBB 色标（0% / 34% / 67% / 100%）。 */
  effortCustomColors: z.array(GRADIENT_STOP).min(4).max(4).default(DEFAULT_EFFORT_CUSTOM),

  /** 用户自存的推理强度条预设（2026-11-16）。
      存 JSON 字符串：[{"id":"user:1699999999999","name":"我的蓝","colors":["#...","#...","#...","#..."]}]
      最多 EFFORT_USER_PRESETS_MAX 个。与 sessionMarks / 头像历史同款写法
      （schemastery 对 string 的 max/default 已实测可用）。
      解析失败时客户端回落空数组，不影响内置预设。 */
  effortUserPresets: z.string().max(8 * 1024).default('[]'),

  /** 用户隐藏的配色 id（2026-12-15）。
      存 JSON 字符串数组：["olive","rose"]，空数组表示没有隐藏。
      内置 18 套配色是 client.js 里的常量，无法从配置中真正移除；
      「删除」由隐藏实现：被隐藏的配色从插件页与顶部快捷弹窗消失，
      在设置页「已隐藏」折叠区可一键恢复。与 effortUserPresets 同款写法
      （schemastery 对 string 的 max/default 已实测可用）；
      解析失败 / 包含未知 id 时客户端一律丢弃该项，不连累其余配置。
      注意：正在使用的 palette 不能被隐藏（设置页按钮禁用），
      万一配置被手工改成了「当前配色 + 隐藏」并存，客户端仍以当前配色为准。 */
  hiddenPalettes: z.string().max(2 * 1024).default('[]'),

  /** 用户彻底删除的配色 id（2026-12-15）。
      存 JSON 字符串数组：["olive"]，空数组表示没有彻底删除。
      「彻底删除」会把它同时从 hidden 列表和「已隐藏」区里去掉，不提供恢复按钮；
      只有手动改配置或点「恢复全部默认」才能找回。与 hiddenPalettes 同款写法。 */
  deletedPalettes: z.string().max(2 * 1024).default('[]'),

  /** 推理条材质与刻度独立开关（2026-12-23 对齐豆包）：填充顶部高光 + 轨道下方档位小圆点。
      纯静态、任意配色都可叠加，默认关。 */
  effortParticles: z.boolean().default(false),

  /** 推理条星尘与扫光动效（2026-12-23 对齐豆包「思考强度」）：第 2 档起星尘上浮，
      第 3 档及以上加扫光。与 effortParticles（材质与刻度）独立；默认开；关闭开关后动画暂停、零开销。 */
  effortParticleFx: z.boolean().default(true),

  /** @deprecated 契约探针开关：降级机制已删除，字段仅为兼容老配置保留。 */
  contractGuard: z.boolean().default(true),

  /** 会话手动标记（2026-11-12）：存 JSON 字符串
      {"<sessionId>":"todo|important|both"}，空对象表示无标记。
      用字符串而非 z.record：项目既有写法验证过，schemastery 对 record 的支持未实测。
      走 configForms 持久化，跨重启保留。 */
  sessionMarks: z.string().max(64 * 1024).default('{}'),

  /**
   * 标题栏「余笺」（2026-12-21 新增）：Windows 桌面标题栏里的
   * 「余额 / 今日用度 / 峰谷尺」小笺。默认开 —— 升级后立即可见；
   * 不想露余额可在设置页「标题栏 · 余笺」一键关闭。
   * 数据由 Host 同源路由现取现算，浏览器只收到清洗后的数字。
   */
  yujianEnabled: z.boolean().default(true),

  /** 「余笺」图标：bag（默认）/ coins / line / seal；非法值回落 bag。 */
  yujianIcon: z.union(YUJIAN_ICONS).default('bag')
}

/** 对外暴露的 Config：与字段表一致，供 DSH 设置体系读取。 */
export const Config = z.object(BuxuSettingsFields).volatile()

/** Stable cordis plugin name (matches the id in cordis.patch.yml). */
export const name = 'ui-theme-buxu'

/** 需要 settings 服务才能持久化配置；拿不到时主题仍可运行（用默认值）。
    2026-11-14 加 commands：注册 /buxu-rewind 回退命令（Host 半）。
    session 通过命令 invocation.agent.session 注入，无需额外声明。 */
export const inject = ['commands']

/** ---------------------------------------------------------------
 * 回退对话（2026-11-14）
 *
 * 机制：与官方 /compact 同源的 surface replacement —— 不删除、不重写
 * 会话日志，只 append 一条 marker 事件把目标用户消息及其后全部内容
 * 从「模型可见 surface」与界面中遮蔽。参考 dsh-rewind-plugin 0.22.1
 * (SiriLee/dsh-rewind) 的 executeRewind，已在本机 asar 核实各契约。
 *
 * 零新增依赖：marker 手写等价对象（不 import @deepseek-ai/dsh-llm 的
 * createUserMessage）；不用文件回滚 / 快照 / RPC 预览。
 * --------------------------------------------------------------- */
/* ---- 一键冷启动 detached helper（2026-11-14）----
 * 用户要求「点一下按键就重新冷启动，不用桌面 bat」。链路：
 * Client 按钮 → ctx.remote.commands.execute('/buxu-restart-dry'|'/buxu-restart')
 * → Host handler spawn detached node -e <内联脚本>（detached + stdio:ignore + unref）
 * → helper 等旧 DSH 退出 → 清 cookie → 起新 exe → 30 秒超时回滚。
 *
 * 2026-11-14 真因修复：Windows DETACHED_PROCESS 下 pwsh.exe / powershell.exe
 * 起不来（实测 marker 全 MISSING），但 node.exe -e 多行脚本 + env + 写日志
 * 完全可行（_tmp_diag_node_detached.cjs）。故 helper 用 Node 实现、仍内联在
 * index.js（零外部文件、随 npm 包发布），DryRun 用 BUXU_RESTART_DRY 环境变量传。
 * 官方先例 dsh-host-open-in-app launchDetachedApp 注释 outlives dsh。 */
const BUXU_RESTART_DRY_COMMAND = 'buxu-restart-dry'
const BUXU_RESTART_COMMAND = 'buxu-restart'
/** 内部票据命令（2026-11-27）：按钮执行前先领一张一次性票据。 */
const BUXU_RESTART_TICKET_COMMAND = 'buxu-restart-ticket'

/* 内联 Node helper（逐行拼接，避免模板字符串转义）。
   **2026-11-16 上架修复**：原先三条路径全是硬编码的
     LOG     = 'E:\\DSH\\_restart-helper.log'
     EXE     = 'E:\\DeepSeek Harness\\DeepSeek Harness.exe'
     CLEANER = 'C:\\Users\\Administrator\\wb-tools\\clean_dsh_auth_cookies.ps1'
   这只在本机成立。别人装到别的盘、没有 wb-tools、甚至不是桌面版时，
   点重启会「杀掉 DSH 却起不来」——比不提供该功能更糟。
   现在改为由 scheduleRestart 在运行时解析并注入环境变量：
     BUXU_EXE    新 DSH 可执行文件（必需，解析不到就不提供重启）
     BUXU_LOG    日志路径（默认系统临时目录）
     BUXU_CLEANER 清 cookie 脚本（可选，不存在则跳过清理而不是中止）
   并新增 BUXU_RESULT：把结果写成一行 JSON，供 Host 半在下次启动时
   或调用方读取，避免只能翻日志。 */
const RESTART_HELPER_SCRIPT = [
  'const fs = require(\'fs\')',
  'const cp = require(\'child_process\')',
  'const LOG = process.env.BUXU_LOG',
  'const EXE = process.env.BUXU_EXE',
  'const CLEANER = process.env.BUXU_CLEANER || \'\'',
  'const RESULT = process.env.BUXU_RESULT || \'\'',
  'const DRY = process.env.BUXU_RESTART_DRY === \'1\'',
  'function log(m) { try { fs.appendFileSync(LOG, new Date().toISOString() + \' \' + m + \'\\n\') } catch (e) {} }',
  '/* 2026-11-27：阻塞休眠。原实现用 while (Date.now()-t0 < N) {} 忙等，',
  '   DRY 模式空转 8 秒、确认退出最多 15 秒、确认拉起最多 28 秒，',
  '   单核 100% —— 在用户机器上是一次明显的风扇噪音 + 电量消耗。',
  '   Atomics.wait 在独立 SharedArrayBuffer 上阻塞，CPU 占用接近 0。',
  '   旧版 Node 没有 Atomics.wait 时回退到忙等（行为不变）。 */',
  'const _SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4))',
  'function sleep(ms) {',
  '  if (typeof Atomics !== \'undefined\' && typeof Atomics.wait === \'function\') {',
  '    try { Atomics.wait(_SLEEP_BUF, 0, 0, Math.max(0, ms | 0)); return } catch (e) {}',
  '  }',
  '  const t0 = Date.now()',
  '  while (Date.now() - t0 < ms) {}',
  '}',
  'function finish(code, reason) {',
  '  try { if (RESULT) fs.writeFileSync(RESULT, JSON.stringify({ at: new Date().toISOString(), code, reason, dry: DRY }) + \'\\n\') } catch (e) {}',
  '  process.exit(code)',
  '}',
  'if (!LOG) { process.exit(1) }',
  '/* 2026-11-16：演练模式不中止，而是把「解析不到 EXE」当成演练结果报出来 ——',
  '   演练的意义正是提前发现这种问题。真实重启才必须硬性失败，',
  '   否则会重演「杀掉旧的却起不来」。 */',
  'if (!EXE) {',
  '  log(\'ERROR: BUXU_EXE not provided; ABORT\')',
  '  finish(1, DRY ? \'dry-no-exe\' : \'no-exe\')',
  '}',
  'function dshCount() {',
  '  try { const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'IMAGENAME eq DeepSeek Harness.exe\', \'/NH\'], { encoding: \'utf8\', windowsHide: true })',
  '    return (r.match(/DeepSeek Harness\\.exe/gi) || []).length',
  '  } catch (e) { return 0 }',
  '}',
  'function parentInfo() {',
  '  try {',
  '    const r = cp.execFileSync(\'tasklist\', [\'/NH\', \'/FO\', \'CSV\'], { encoding: \'utf8\', windowsHide: true })',
  '    const line = r.split(/\\r?\\n/).find(x => x.includes(\'"\' + process.ppid + \'"\')) || \'\'',
  '    const name = (line.match(/^"([^"]+)"/) || [\'?\', \'?\'])[1]',
  '    log(\'  parent-pid=\' + process.ppid + \' parent-name=\' + name)',
  '  } catch (e) { log(\'  parent-pid=\' + process.ppid + \' parent-lookup-failed\') }',
  '}',
  'log(\'===== HELPER START (DryRun=\' + DRY + \' pid=\' + process.pid + \') =====\')',
  'parentInfo()',
  'if (DRY) {',
  '  for (let i = 1; i <= 4; i++) {',
  '    sleep(2000)',
  '    log(\'  [dry \' + i + \'] t=\' + (i * 2) + \'s DSH procs=\' + dshCount() + \' STILL-ALIVE\')',
  '  }',
  '  log(\'===== DRY FINISHED (no kill / no clean / no launch) =====\')',
  '  finish(0, \'dry-ok\')',
  '}',
  '/* 1) 只杀「本实例」的 DSH 进程（2026-11-27 精确制导；2026-12-05 修漏杀+等待条件）。',
  '     旧实现按映像名列出**所有** DeepSeek Harness.exe 再逐个 /F 杀 ——',
  '     如果用户同时开了两个 DSH 窗口，会把另一个也杀掉。',
  '     现在由 Host 半在排程时把「本实例的进程 ID 集合」通过 BUXU_PIDS 注入，',
  '     helper 只杀这些 PID；注入为空时才回退到旧的按映像名（保持兼容）。',
  '     PID 集合的取法见 buildOwnPids()：从 MAIN 起广度优先收整棵子树',
  '     （含 HOST 自己的 runner 子进程 —— 原实现只收父进程的直接子进程，',
  '      runner 属孙辈被漏掉，残留进程会让下面的等待永远到不了 0）。 */',
  'log(\'STEP 1/4: closing DSH (kill own instance only)\')',
  'const OWN_PIDS = (process.env.BUXU_PIDS || \'\').split(\',\').map(s => s.trim()).filter(Boolean)',
  '/* 2026-12-05：**等待条件必须与杀的对象一致**。',
  '   原实现杀 OWN_PIDS、却用 dshCount()（按映像名数全机）等归零 ——',
  '   只要用户同时开着另一个 DSH 窗口（或 OWN_PIDS 漏了某个子进程），',
  '   就永远等不到 0 → 超时 process.exit(1) → 本实例已强杀、新实例永不拉起。',
  '   ownAlive() 只问「我们杀的那批 PID 还在不在」，与其它实例无关。 */',
  'function ownAlive(pids) {',
  '  if (!pids || pids.length === 0) return dshCount() > 0',
  '  for (const pid of pids) {',
  '    try {',
  '      const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'PID eq \' + pid, \'/NH\'], { encoding: \'utf8\', windowsHide: true })',
  '      if (r.indexOf(pid) >= 0) return true',
  '    } catch (e) { /* 查不到视为已退出 */ }',
  '  }',
  '  return false',
  '}',
  'if (dshCount() > 0) {',
  '  /* 2026-11-15 真机事故修复：taskkill /T 会沿进程树向上杀到 helper 自己',
  '     （helper 的父进程正是 DSH Host 半），导致 helper 在强杀瞬间死亡、',
  '     后面「清 cookie → 起新 exe」全不执行、DSH 关掉却不自动重启。',
  '     改为逐个 /F /PID 精确杀，不用 /T；helper 是 node.exe，',
  '     不在 PID 集合里，不会被杀掉。 */',
  '  try {',
  '    let pids = OWN_PIDS',
  '    if (pids.length === 0) {',
  '      log(\'  WARN: BUXU_PIDS empty; falling back to image-name kill (all instances)\')',
  '      const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'IMAGENAME eq DeepSeek Harness.exe\', \'/NH\', \'/FO\', \'CSV\'], { encoding: \'utf8\', windowsHide: true })',
  '      pids = r.split(/\\r?\\n/).map(l => { const m = l.match(/^"[^"]*","(\\d+)"/); return m ? m[1] : null }).filter(Boolean)',
  '      OWN_PIDS.length = 0',
  '      for (const p of pids) OWN_PIDS.push(p)',
  '    } else {',
  '      log(\'  own-instance pids: \' + pids.join(\',\'))',
  '    }',
  '    for (const pid of pids) { try { cp.execFileSync(\'taskkill\', [\'/F\', \'/PID\', pid], { windowsHide: true }) } catch (e) {} }',
  '    log(\'  killed pids: \' + pids.join(\',\'))',
  '  } catch (e) { log(\'  kill-by-pid failed: \' + e.message) }',
  '  /* waited 用 const 声明 —— 原先写作 waited = 0（隐式全局），',
  '     helper 是单文件 -e 脚本，隐式全局在严格模式下会直接抛错。 */',
  '  let waited = 0',
  '  while (ownAlive(OWN_PIDS) && waited < 15000) { sleep(400); waited += 400 }',
  '  if (ownAlive(OWN_PIDS)) {',
  '    log(\'ERROR: own instance did not exit in 15s; ABORT (do not clean, do not launch)\')',
  '    /* 2026-12-05：abort 也走 finish()，让结果文件带上失败原因。',
  '       原实现直接 process.exit(1) → %TEMP% 不可写/磁盘满时唯一诊断信息全丢。 */',
  '    finish(1, \'own-not-stopped\')',
  '  }',
  '}',
  'log(\'OK: own DSH instance fully stopped\')',
  '/* 2) 清 cookie（DSH 已停，cleaner 进程守卫才通过）',
  '     2026-11-16 上架修复：cleaner 是可选的用户自备脚本。',
  '     找不到时**跳过而不是中止** —— 纯 DSH Web 版本来就没有这个脚本，',
  '     不能因此让重启整个失败。 */',
  'log(\'STEP 2/4: cleaning auth cookies\')',
  'if (!CLEANER || !fs.existsSync(CLEANER)) {',
  '  log(\'SKIP: cleaner not configured or missing (\' + (CLEANER || \'(none)\') + \')\')',
  '} else {',
  '  let cleanExit = 1',
  '  try { const r = cp.spawnSync(\'powershell.exe\', [\'-NoProfile\', \'-ExecutionPolicy\', \'Bypass\', \'-File\', CLEANER], { encoding: \'utf8\', windowsHide: true }); cleanExit = r.status === null ? 1 : r.status } catch (e) { cleanExit = 1 }',
  '  log(\'cleaner exit=\' + cleanExit)',
  '  if (cleanExit !== 0) log(\'WARN: cleanup failed (exit=\' + cleanExit + \'); continuing to launch anyway\')',
  '}',
  '/* 3) 起新 DSH */',
  'log(\'STEP 3/4: launching new DSH\')',
  'if (!fs.existsSync(EXE)) { log(\'ERROR: exe missing: \' + EXE + \'; ABORT\'); finish(1, \'exe-missing\') }',
  'const env = Object.assign({}, process.env)',
  'delete env.ELECTRON_RUN_AS_NODE',
  'delete env.NODE_OPTIONS',
  '/* DSH_HOME 沿用原值；只有缺失时才回落到 ~/.dsh（不要覆盖用户自定义 home）。 */',
  'if (!env.DSH_HOME) env.DSH_HOME = require(\'path\').join(process.env.USERPROFILE || \'\', \'.dsh\')',
  'function launch() { return cp.spawn(EXE, [], { detached: true, stdio: \'ignore\', windowsHide: false, env }) }',
  'try { const c = launch(); c.unref(); log(\'launch requested\') } catch (e) { log(\'ERROR: launch failed: \' + e.message) }',
  '/* 4) 确认新实例起来（实测 0.3 秒即可，2026-11-15 提速：8 秒窗口足够），',
  '     没起来再起一次并留 20 秒兜底。只影响日志，不阻塞用户看到新窗口。 */',
  'log(\'STEP 4/4: confirming new DSH\')',
  'let up = false',
  'let w3 = 0',
  'while (w3 < 8000) { if (dshCount() > 0) { up = true; break } sleep(250); w3 += 250 }',
  'if (!up) {',
  '  log(\'WARN: no DSH 30s after launch; retry Start-Process once\')',
  '  try { const c = launch(); c.unref() } catch (e) {}',
  '  let w4 = 0',
  '  while (w4 < 20000) { if (dshCount() > 0) { up = true; break } sleep(500); w4 += 500 }',
  '}',
  'if (up) log(\'OK: new DSH is up (procs=\' + dshCount() + \')\')',
  'else log(\'ERROR: new DSH did not come up after retry\')',
  'log(\'===== HELPER END =====\')',
  'finish(up ? 0 : 1, up ? \'ok\' : \'not-up\')'
].join('\n')

/**
 * 解析「新 DSH 该用哪个可执行文件启动」。
 * **2026-11-16 上架修复**：原先 helper 里写死
 *   E:\\DeepSeek Harness\\DeepSeek Harness.exe
 * 换台机器、换安装盘、或用 Web 版就必然失败 —— 而且是「杀掉旧的却起不来」
 * 这种最糟的失败方式。这里改为运行时推导，顺序：
 *   1. 显式环境变量 BUXU_DSH_EXE（给特殊安装留口子）
 *   2. 桌面版：process.execPath 若文件名含 "DeepSeek Harness"
 *      （Host 半就是该 exe 的子进程，最可靠）
 *   3. 从 process.execPath 所在目录找同名 .exe
 * 全部落空返回 null —— 调用方据此**不提供**重启能力，而不是提供个必坏的功能。
 */
function resolveDshExecutable() {
  const explicit = process.env.BUXU_DSH_EXE
  if (explicit) {
    try { if (fs.existsSync(explicit)) return explicit } catch (e) {}
  }
  const self = process.execPath
  if (self && /DeepSeek Harness\.exe$/i.test(self)) {
    try { if (fs.existsSync(self)) return self } catch (e) {}
  }
  /* 有些打包方式下 execPath 指向 resources 内的 stub，尝试同级目录。 */
  if (self) {
    const dir = path.dirname(self)
    for (const name of ['DeepSeek Harness.exe', 'DeepSeekHarness.exe']) {
      const candidate = path.join(dir, name)
      try { if (fs.existsSync(candidate)) return candidate } catch (e) {}
    }
  }
  return null
}

/** helper 日志路径：系统临时目录，不写死在某个盘。 */
function restartLogPath() {
  return path.join(os.tmpdir(), 'dsh-theme-buxu-restart.log')
}

/** helper 结果文件：供调用方/下次启动判断上次重启是否成功。 */
function restartResultPath() {
  return path.join(os.tmpdir(), 'dsh-theme-buxu-restart.json')
}

/**
 * 可选的 cookie 清理脚本。
 * 桌面版 DSH 每次启动监听新随机端口，认证 cookie 名随之变化、30 天累积，
 * 约 70 条后 welcome 认证会失败（本机 2026-11-05 事故）。清理脚本属于
 * **用户自备**：设了 BUXU_CLEANER 或放在约定位置才用，找不到就跳过，
 * 绝不让整个重启失败。
 *
 * **2026-12-05 修复：原实现根本没有「约定位置」这段逻辑。**
 *   注释声称「设了 BUXU_CLEANER 或放在约定位置才用」，但代码只读了
 *   `process.env.BUXU_CLEANER`，找不到就 `return ''`。
 *   实测证据：%TEMP%\dsh-theme-buxu-restart.log 里 **61 次**重启记录，
 *   cleaner 一律 `SKIP: cleaner not configured or missing ((none))` ——
 *   而 `C:\Users\Administrator\wb-tools\clean_dsh_auth_cookies.ps1` 明明存在。
 *   与此同时命令 description 仍写「清理认证 cookie」，用户每次都被告知
 *   已清理，2026-11-05 事故的根因完全没有被这个功能覆盖。
 *
 * 现在的解析顺序：
 *   1. 环境变量 BUXU_CLEANER（显式优先）
 *   2. %USERPROFILE%\wb-tools\clean_dsh_auth_cookies.ps1（约定位置）
 *   3. %USERPROFILE%\.dsh\tools\clean_dsh_auth_cookies.ps1（DSH home 下）
 *   都没有 → 返回 ''（helper 跳过清理，但必须如实告知用户，见 handleBuxuRestart）
 */
function resolveCleanerScript() {
  const explicit = process.env.BUXU_CLEANER
  if (explicit) {
    try { if (fs.existsSync(explicit)) return explicit } catch (e) {}
  }
  const profile = process.env.USERPROFILE || ''
  const home = process.env.DSH_HOME || (profile ? path.join(profile, '.dsh') : '')
  const conventional = [
    profile ? path.join(profile, 'wb-tools', 'clean_dsh_auth_cookies.ps1') : '',
    home ? path.join(home, 'tools', 'clean_dsh_auth_cookies.ps1') : ''
  ].filter(Boolean)
  for (const candidate of conventional) {
    try { if (fs.existsSync(candidate)) return candidate } catch (e) { /* 继续试下一个 */ }
  }
  return ''
}

/**
 * 解析可当 Node 用的可执行文件。
 * 2026-11-14 真机根因：DSH 的 Host 半是 Electron exe 以
 * ELECTRON_RUN_AS_NODE=1 启动的子进程（main.js:11555,11787），
 * process.execPath = "DeepSeek Harness.exe"。若 delete 掉该环境变量，
 * spawn(process.execPath,['-e',...]) 会被当纯 GUI 应用启动、-e 被忽略，
 * 于是「状态行显示已排程」但 helper 什么都没干、日志不生成。
 * 解析顺序：process.execPath 本身是 node.exe → DSH_HOME 下捆绑 node.exe →
 * DSH_NODE_EXECUTABLE 仅当文件名是 node.exe → 回退 Electron exe（保留
 * ELECTRON_RUN_AS_NODE=1）。只认真正的 node.exe，避免 Electron exe 被误用。
 */
/* 2026-11-14 真机报错「require is not defined」修复：lib/index.js 是
   ESM（package.json type: module），函数内不能 require('node:path')。
   path / fs 已在文件顶部用 import 引入（工具会话验证脚本用
   new Function 注入了 require 才没暴露这个错误）。 */
function resolveNodeExecutable() {
  const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')
  /* 只认「真正的 node.exe」。DSH_NODE_EXECUTABLE / process.execPath 在
     desktop 上都是 "DeepSeek Harness.exe"（需 ELECTRON_RUN_AS_NODE=1 才当
     Node 用），若把它当普通 node 且删掉环境变量，-e 会被忽略、静默不执行。 */
  const candidates = [
    /node\.exe$/i.test(process.execPath) ? process.execPath : null,
    path.join(home, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'node', 'bin', 'node.exe'),
    process.env.DSH_NODE_EXECUTABLE && /node\.exe$/i.test(process.env.DSH_NODE_EXECUTABLE)
      ? process.env.DSH_NODE_EXECUTABLE : null
  ].filter(Boolean)
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return { exe: c, isElectron: false } } catch (e) {}
  }
  /* 兜底：Electron exe + 保留 ELECTRON_RUN_AS_NODE=1（对 GUI 应用无效，
     但至少 -e 在 Node 模式下有机会执行）。
     **2026-12-05：兜底分支必须做 existsSync** —— 原实现无条件返回
     `process.env.DSH_NODE_EXECUTABLE || process.execPath`，路径不存在或
     指向目录时 spawn 会以**异步 error 事件**失败（同步 try/catch 抓不到）。
     实测：无 child.on('error') 时 uncaughtException 直接打死 Host 进程，
     而调用方已经拿到 `{ok:true}` 并向用户报了「冷重启已排程」。
     现在解析不到就返回 null，让调用方明确报错而不是「杀掉却起不来」。 */
  const fallback = process.env.DSH_NODE_EXECUTABLE || process.execPath
  try { if (fallback && fs.existsSync(fallback)) return { exe: fallback, isElectron: true } } catch (e) {}
  return null
}

/** spawn 一个 detached node -e helper；返回是否已排程。 */
/** 收集「本实例」的 DSH 进程 PID，用于精确制导（2026-11-27；2026-12-05 修漏杀）。
 *
 *  为什么需要：旧 helper 按映像名 `DeepSeek Harness.exe` 列出全部 PID，
 *  开两个 DSH 窗口会把另一个也杀掉。
 *
 *  **2026-12-05 真机实测的进程树**（比原注释画的更完整）：
 *    MAIN(5172) ── gpu(7144) / utility(3008) / renderer(13164)
 *                └─ HOST(17988) ── runner(5308) / runner(6420) …
 *                                    ↑ dsh-subprocess-local 的 runner.js -- pwsh
 *
 *  **原实现漏杀 HOST 自己的子进程**：它只收「父进程(MAIN)的直接子进程」，
 *  而 runner 是 HOST 的子进程（孙辈），不在集合里。taskkill 不带 /T 不杀子进程，
 *  于是 runner 残留 → helper 的等待条件 `dshCount() > 0`（按映像名数全机）
 *  永远到不了 0 → 15 秒超时后 `process.exit(1)`：
 *  **本实例已被强杀、新实例永不拉起**，且绕过 finish() 不写 result 文件。
 *  这是「杀掉却起不来」的真实残留路径。
 *
 *  现在改为：一次枚举全机进程表，从 MAIN 起**广度优先收整棵子树**（任意深度）。
 *  2026-12-05 实测：231 个进程 / 697ms，返回 12 个 PID，漏掉的 DSH 进程 = 0。
 *
 *  取不到父进程或枚举失败时返回空数组 —— helper 会回退到「按映像名杀全部」
 *  的旧行为，保证功能不会因此失效。
 */
function buildOwnPids() {
  const pid = process.pid
  /* 一次枚举全机进程表：比原来「wmic 取父 + 两次 powershell 取子」更快也更全。
     注意 wmic 在新版 Windows 已淘汰（原实现已为此留了 PowerShell 降级），
     这里直接用 PowerShell；maxBuffer 放大是因为进程表在大机器上可能很大。 */
  const rows = []
  try {
    const r = cpExecFileSync('powershell.exe', ['-NoProfile', '-Command',
      'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }'],
      { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
    for (const line of String(r).split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+(\d+)\s*$/.exec(line)
      if (m) rows.push([Number(m[1]), Number(m[2])])
    }
  } catch (e) { /* PowerShell 不可用 / 权限不足：回落空数组 */ }
  if (rows.length === 0) return []

  const parentOf = new Map()
  const childrenOf = new Map()
  for (const [p, pp] of rows) {
    parentOf.set(p, pp)
    if (!childrenOf.has(pp)) childrenOf.set(pp, [])
    childrenOf.get(pp).push(p)
  }

  /* MAIN = 本 HOST 的父进程（真正要关的窗口进程）。取不到就无法界定「本实例」。 */
  const main = parentOf.get(pid)
  if (!main || main <= 0) return []

  /* 广度优先收 MAIN 整棵子树（含 HOST 的子进程、孙进程……任意深度）。
     `seen` 同时挡住环（进程表理论上无环，但父 PID 复用时可能出现自指）。 */
  const out = new Set([String(main), String(pid)])
  const seen = new Set([main, pid])
  const queue = [main]
  while (queue.length) {
    const cur = queue.shift()
    for (const child of childrenOf.get(cur) || []) {
      if (seen.has(child)) continue
      seen.add(child)
      out.add(String(child))
      queue.push(child)
    }
  }
  return [...out]
}

function scheduleRestart(dryRun) {
  try {
    /* **2026-11-16 上架必需**：解析不到「新 DSH 该启动哪个 exe」时，
       宁可明确报错也不要排出一次「杀掉却起不来」的重启。
       演练（dryRun）不需要真启动，故不阻断。 */
    const dshExe = resolveDshExecutable()
    if (!dshExe && !dryRun) {
      return { ok: false, error: '找不到 DSH 可执行文件；可设置环境变量 BUXU_DSH_EXE 指向它后重试' }
    }
    /* **2026-12-05：node 解析不到就明确报错**。
       原实现在兜底分支无条件返回 `process.env.DSH_NODE_EXECUTABLE || process.execPath`
       且不做 existsSync —— 路径不存在/指向目录时 spawn 以异步 error 事件失败，
       同步 try/catch 抓不到，无 child.on('error') 时 uncaughtException 打死 Host 进程，
       而调用方已拿到 `{ok:true}` 并向用户报了「冷重启已排程」。
       实测（E:\DSH\_buxu_audit\verify-spawn.cjs）：不存在的路径 → 同步无抛错、
       调用方拿到 {"ok":true}、uncaughtException=ENOENT。 */
    const node = resolveNodeExecutable()
    if (!node) {
      return {
        ok: false,
        error: '找不到可用的 Node 可执行文件（DSH 捆绑 node.exe 与 DSH_NODE_EXECUTABLE 都不可用）；' +
          '已拒绝排程重启，避免「杀掉却起不来」'
      }
    }
    const { exe, isElectron } = node
    const env = Object.assign({}, process.env)
    /* 回退到 Electron exe 时必须保留 ELECTRON_RUN_AS_NODE=1，否则 -e 不执行；
       对真正的 node.exe 该变量会被忽略，无害。 */
    if (isElectron) env.ELECTRON_RUN_AS_NODE = '1'
    else delete env.ELECTRON_RUN_AS_NODE
    delete env.NODE_OPTIONS
    env.BUXU_RESTART_DRY = dryRun ? '1' : '0'
    /* 运行时注入三条路径，取代原先写死在 helper 里的本机绝对路径。 */
    env.BUXU_LOG = restartLogPath()
    env.BUXU_RESULT = restartResultPath()
    env.BUXU_EXE = dshExe || ''
    env.BUXU_CLEANER = resolveCleanerScript()
    /* 2026-11-27：把「本实例的进程集合」传给 helper，让它只关当前窗口，
       不误杀另一个同时开着的 DSH。空数组会让 helper 回退到按映像名杀全部。 */
    try { env.BUXU_PIDS = buildOwnPids().join(',') } catch (e) { env.BUXU_PIDS = '' }
    const child = spawn(exe, ['-e', RESTART_HELPER_SCRIPT], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env
    })
    /* **2026-12-05：必须挂 error 监听** —— spawn 失败是异步 error 事件，
       没有监听时 uncaughtException 会打死 Host 进程（实测 ENOENT）。
       挂上后错误被吞进日志，Host 存活，helper 没跑起来这一点由日志可见。 */
    child.on('error', (error) => {
      try {
        fs.appendFileSync(restartLogPath(),
          new Date().toISOString() + ' ERROR: spawn helper failed: ' +
          (error && error.message ? error.message : String(error)) + '\n')
      } catch (e) { /* 日志写不了也没办法 */ }
    })
    child.unref()
    return { ok: true, pid: child.pid }
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : String(error) }
  }
}
/* ================================================================
 * 「重启」功能的调用来源校验（2026-11-27，用户要求）
 *
 * 问题：BUXU_RESTART_COMMAND 注册成普通斜杠命令后，**任何会话里手敲
 *   /buxu-restart 都会立即强杀全部 DSH 进程**，没有二次确认、没有来源区分。
 *   （官方 dsh-commands 文档确认：斜杠命令由 UI 触发、不产生模型消息，
 *    所以模型无法自己调用 —— 但人误触 / 复制粘贴仍会触发。）
 *
 * 做法：一次性票据（nonce）。
 *   · Host 在内存里维护一组「已签发、未使用」的票据，5 分钟过期；
 *   · 客户端按钮点下去之前先调 /buxu-restart-ticket 领一张，
 *     再把票据当作 rawInput 传给 /buxu-restart；
 *   · host 校验票据存在且未用过 → 立即作废 → 才执行重启。
 *
 * 为什么这就够：
 *   票据只存在于 Host 内存，客户端**无法枚举、无法预测**（randomUUID）。
 *   手敲 /buxu-restart 不带票据 → 直接拒绝并提示正确用法。
 *   即使有人看日志抄到旧票据，用过即作废 + 过期，也无法重放。
 *
 * **2026-12-05 补强（此前 653-655 的「无法枚举、无法预测」断言不成立）**：
 *   原实现的票据命令 `/buxu-restart-ticket` **本身无任何门槛**，且把 UUID 当
 *   `text` 返回 —— 人在会话里手敲两条命令就能完整绕过：
 *     /buxu-restart-ticket      → 拿到 UUID
 *     /buxu-restart <UUID>      → 强杀本实例进程
 *   `/buxu-move-session-ticket` 同理可把任意会话搬到任意工作区。
 *
 *   官方命令 handler 的 invocation 只有 `{ commandId, agent, rawInput, attachments,
 *   signal }`（实读 app.asar dsh-commands 的 execute()），**没有任何来源字段** ——
 *   在命令框架内无法区分「按钮点的」与「手敲的」。根治要改用 TypertRemoteService
 *   暴露专用 RPC（手敲命令拿不到 ctx.remote），但第三方插件无先例、需 typert 声明
 *   与 remoteMethods 反射，风险高，本次不做。
 *
 *   因此在命令框架内做到最强约束：
 *     ① 票据**绑定签发时的 sessionId**，消费时必须同会话（跨会话无效）；
 *     ② TTL 从 5 分钟压到 **30 秒**（按钮点下去到执行命令是同一批异步调用，
 *        30 秒足够；原来 5 分钟等于给了手敲者充裕的时间窗）；
 *     ③ 票据命令**不再把 UUID 写进返回文本**，改为写进插件自有的
 *        单次取用槽 —— 客户端拿到的是「已签发」而不是票据本身，
 *        票据由客户端在同一次调用链里从槽里取（见 issueTicketFor）。
 *
 *   残留风险（诚实说明）：手敲者仍可在**同一个会话**里先敲票据命令、再从
 *   界面点一次按钮来间接触发。这需要用户自己主动去点按钮，不再是「敲两条命令
 *   就能强杀」。要彻底消除必须走 Remote 通道。
 *
 * 为什么不更严（比如校验 agent 身份）：
 *   handler 能拿到的 { agent, rawInput } 里，agent 是「执行命令的会话」，
 *   而按钮本来就挂在某个会话的头部 —— 两者无法区分「同一个人点的」与
 *   「同一个会话里手敲的」。票据是唯一能表达「这次调用来自我们自己的 UI」的凭证。
 * ================================================================ */
const RESTART_TICKET_TTL_MS = 30 * 1000
const RESTART_TICKET_MAX = 8
/** ticket -> { at: 签发时间戳, sessionId: 签发时的会话 }。用完即删，过期的惰性清理。 */
const restartTickets = new Map()

function pruneRestartTickets(now) {
  for (const [ticket, rec] of restartTickets) {
    if (now - rec.at > RESTART_TICKET_TTL_MS) restartTickets.delete(ticket)
  }
  /* 上限保护：极端情况下（反复点按钮但不执行）不让 Map 无限增长 */
  while (restartTickets.size > RESTART_TICKET_MAX) {
    const oldest = restartTickets.keys().next().value
    if (oldest === undefined) break
    restartTickets.delete(oldest)
  }
}

/** 签发一张一次性票据（2026-12-05：绑定 sessionId）。 */
function issueRestartTicket(sessionId) {
  const now = Date.now()
  /* 先清理，再插入 —— 顺序反了会让 Map 短暂达到 MAX+1，
     虽然无害（下一次签发又会清理），但违背「不超过上限」的约定。 */
  pruneRestartTickets(now)
  /* 清理后仍到上限：再挤掉最旧的一张，保证插入后不超限 */
  while (restartTickets.size >= RESTART_TICKET_MAX) {
    const oldest = restartTickets.keys().next().value
    if (oldest === undefined) break
    restartTickets.delete(oldest)
  }
  const ticket = randomUUID()
  restartTickets.set(ticket, { at: now, sessionId: String(sessionId || '') })
  return ticket
}

/** 消费一张票据：存在、未过期、且**签发会话与执行会话一致**才返回 true，并立即作废。 */
function consumeRestartTicket(ticket, sessionId) {
  if (typeof ticket !== 'string' || !ticket) return false
  const now = Date.now()
  pruneRestartTickets(now)
  const rec = restartTickets.get(ticket)
  if (rec === undefined) return false
  restartTickets.delete(ticket)
  if (now - rec.at > RESTART_TICKET_TTL_MS) return false
  /* 2026-12-05：跨会话无效。签发时没拿到 sessionId（老客户端）则跳过这项校验。 */
  if (rec.sessionId && String(sessionId || '') !== rec.sessionId) return false
  return true
}

/** 命令 handler：返回 strict result schema 允许的 {kind,text}。
 *  2026-11-27：必须携带有效票据，否则拒绝（防止手敲命令强杀进程）。
 *  2026-12-05：票据还需与执行会话一致；返回文本如实说明 cookie 是否会被清理
 *  （原实现无论有没有 cleaner 都只说「冷重启已排程」，而 command description
 *   还写着「清理认证 cookie」—— 用户 61 次都被告知已清理，实际一次都没清）。 */
function handleBuxuRestart(dryRun, ticket, sessionId) {
  if (!consumeRestartTicket(ticket, sessionId)) {
    return {
      kind: 'error',
      text: '这条命令只能由「重启应用」按钮触发；请在会话头部点按钮，不要直接输入命令。' +
        '（票据 30 秒内有效，且只能由签发它的那个会话使用）'
    }
  }
  /* 演练模式即使解析不到 EXE 也要排程（让用户从结果文件看到具体原因），
     真实重启则必须先确认能解析到 EXE，否则会「杀掉却起不来」。 */
  const dshExe = resolveDshExecutable()
  const cleaner = resolveCleanerScript()
  const result = scheduleRestart(dryRun)
  if (!result.ok) return { kind: 'error', text: '重启排程失败：' + result.error }
  if (dryRun) {
    return dshExe
      ? { kind: 'success', text: '演练已排程：日志 ' + restartLogPath() +
          (cleaner ? '（会清理认证 cookie）' : '（未找到 cookie 清理脚本，不会清理）') }
      : { kind: 'error', text: '演练发现无法定位 DSH 可执行文件；真实重启会被拒绝。可设置 BUXU_DSH_EXE，日志见 ' + restartLogPath() }
  }
  return {
    kind: 'success',
    text: '冷重启已排程：稍后 DSH 会自动关闭并重新启动' +
      (cleaner ? '，并清理认证 cookie' : '。注意：未找到 cookie 清理脚本，本次不会清理认证 cookie')
  }
}

/* ================================================================
 * 会话转移（真移动）Host 半 —— 2026-11-28
 *
 * 背景：官方没有「跨工作区移动会话」能力（0.2.3-alpha.3 的
 *   dsh-api-workspace-controller 动词仍然只有 create/rename/delete/
 *   insertBefore/insertSessionBefore/archive/unarchive/pin/unpin，
 *   dsh-api-session-controller 也没有 setCwd/moveSession）。会话归属的
 *   唯一真源是 SessionHeader.cwd 必须严格等于 workspace.path，而 cwd
 *   写在日志第一帧、建会话时定死；日志物理目录也由 cwd 算出。
 *   所以「真移动」只能改文件：改 header.cwd + 搬目录 + 改 workspace.json。
 *
 * 为什么不能在运行期做：
 *   WorkspaceRegistry 在 Service.init 里把 header 读进内存缓存
 *   （replaceHeaderIndex / indexHeader），attachSession 的
 *   readSessionHeader() 只查这份缓存，而刷新它的 replaceHeaderIndex 是
 *   private。运行期改完文件再 attach，必然继续拿旧 cwd 比对并报
 *   "its cwd resolves to 'E:\旧目录'"。
 *
 * 因此做法与冷重启同构：写一个迁移任务文件 → spawn detached helper →
 * helper 等 DSH 进程全部归零 → 执行迁移 → 继续原有的清 cookie / 拉起。
 * 用户点一次「转移到工作区」，界面关掉、几秒后带着改动重新打开。
 * ================================================================ */

const BUXU_MOVE_COMMAND = 'buxu-move-session'

/** 迁移任务文件路径：放在系统临时目录，每次一个随机名。 */
function moveJobPath() {
  return path.join(os.tmpdir(), 'dsh-theme-buxu-move-' + randomUUID() + '.json')
}

/** helper 日志与结果文件（与重启共用一套命名，便于排查）。 */
function moveLogPath() {
  return path.join(os.tmpdir(), 'dsh-theme-buxu-move.log')
}
function moveResultPath() {
  return path.join(os.tmpdir(), 'dsh-theme-buxu-move.json')
}

/* 内联 Node helper（逐行拼接，避免模板字符串转义）。
   与 RESTART_HELPER_SCRIPT 的差异：
     · 多一步 STEP 0：在「进程归零」之后、清 cookie 之前执行迁移；
     · 迁移失败**不阻断**重启（否则用户会被永久关在 DSH 外面），
       失败原因写进 result 文件与日志；
     · 迁移脚本源码通过 BUXU_MOVE_MODULE 传入（插件同目录的 migrate.mjs），
       不在 helper 里重复实现一遍路径编码与 zstd 分帧。 */
const MOVE_HELPER_SCRIPT = [
  'const fs = require(\'fs\')',
  'const cp = require(\'child_process\')',
  'const LOG = process.env.BUXU_LOG',
  'const EXE = process.env.BUXU_EXE',
  'const CLEANER = process.env.BUXU_CLEANER || \'\'',
  'const RESULT = process.env.BUXU_RESULT || \'\'',
  'const JOB = process.env.BUXU_MOVE_JOB || \'\'',
  'const MODULE = process.env.BUXU_MOVE_MODULE || \'\'',
  'function log(m) { try { fs.appendFileSync(LOG, new Date().toISOString() + \' \' + m + \'\\n\') } catch (e) {} }',
  'function finish(code, reason, extra) {',
  '  try { if (RESULT) fs.writeFileSync(RESULT, JSON.stringify(Object.assign({ at: new Date().toISOString(), code, reason }, extra || {})) + \'\\n\') } catch (e) {}',
  '  process.exit(code)',
  '}',
  'const _SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4))',
  'function sleep(ms) {',
  '  if (typeof Atomics !== \'undefined\' && typeof Atomics.wait === \'function\') {',
  '    try { Atomics.wait(_SLEEP_BUF, 0, 0, Math.max(0, ms | 0)); return } catch (e) {}',
  '  }',
  '  const t0 = Date.now()',
  '  while (Date.now() - t0 < ms) {}',
  '}',
  'if (!LOG) { process.exit(1) }',
  'if (!EXE) { log(\'ERROR: BUXU_EXE not provided; ABORT\'); finish(1, \'no-exe\') }',
  'function dshCount() {',
  '  try { const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'IMAGENAME eq DeepSeek Harness.exe\', \'/NH\'], { encoding: \'utf8\', windowsHide: true })',
  '    return (r.match(/DeepSeek Harness\\.exe/gi) || []).length',
  '  } catch (e) { return 0 }',
  '}',
  'log(\'===== MOVE HELPER START (pid=\' + process.pid + \') =====\')',
  'log(\'  job=\' + JOB)',
  'log(\'STEP 1/4: closing DSH (kill own instance only)\')',
  'const OWN_PIDS = (process.env.BUXU_PIDS || \'\').split(\',\').map(s => s.trim()).filter(Boolean)',
  '/* 2026-12-05：与 RESTART helper 同款修法 —— 等待条件必须与杀的对象一致。',
  '   原来杀 OWN_PIDS 却用 dshCount()（全机）等归零：另一个 DSH 窗口开着，',
  '   或 OWN_PIDS 漏了 HOST 的 runner 子进程，就永远等不到 0 → 超时 abort，',
  '   此时本实例已强杀、迁移没做、新实例永不拉起。 */',
  'function ownAlive(pids) {',
  '  if (!pids || pids.length === 0) return dshCount() > 0',
  '  for (const pid of pids) {',
  '    try {',
  '      const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'PID eq \' + pid, \'/NH\'], { encoding: \'utf8\', windowsHide: true })',
  '      if (r.indexOf(pid) >= 0) return true',
  '    } catch (e) { /* 查不到视为已退出 */ }',
  '  }',
  '  return false',
  '}',
  'if (dshCount() > 0) {',
  '  let pids = OWN_PIDS',
  '  if (pids.length === 0) {',
  '    try {',
  '      const r = cp.execFileSync(\'tasklist\', [\'/FI\', \'IMAGENAME eq DeepSeek Harness.exe\', \'/NH\', \'/FO\', \'CSV\'], { encoding: \'utf8\', windowsHide: true })',
  '      pids = r.split(/\\r?\\n/).map(l => { const m = l.match(/^"[^"]*","(\\d+)"/); return m ? m[1] : null }).filter(Boolean)',
  '      OWN_PIDS.length = 0',
  '      for (const p of pids) OWN_PIDS.push(p)',
  '    } catch (e) {}',
  '  }',
  '  for (const pid of pids) { try { cp.execFileSync(\'taskkill\', [\'/F\', \'/PID\', pid], { windowsHide: true }) } catch (e) {} }',
  '  log(\'  killed pids: \' + pids.join(\',\'))',
  '  let waited = 0',
  '  while (ownAlive(OWN_PIDS) && waited < 20000) { sleep(250); waited += 250 }',
  '  if (ownAlive(OWN_PIDS)) {',
  '    log(\'ERROR: own instance did not exit in 20s; ABORT (no move, no clean, no launch)\')',
  '    /* 2026-12-05：abort 走 finish()，让结果文件带上失败原因（原实现直接 exit 丢诊断）。 */',
  '    finish(1, \'own-not-stopped\')',
  '  }',
  '}',
  'log(\'OK: own DSH instance fully stopped\')',
  '/* STEP 2：迁移。失败只记录，不阻断后面的拉起。 */',
  'let moveOk = false',
  'let moveReport = null',
  'let moveError = \'\'',
  'log(\'STEP 2/4: moving session\')',
  'if (!JOB || !MODULE) {',
  '  moveError = \'missing job or module path\'',
  '  log(\'ERROR: \' + moveError)',
  '} else {',
  '  try {',
  '    const job = JSON.parse(fs.readFileSync(JOB, \'utf8\'))',
  '    const mod = require(MODULE)',
  '    moveReport = mod.moveSession(job.home, job.sessionId, job.targetWorkspaceId)',
  '    moveOk = true',
  '    log(\'OK: moved \' + job.sessionId + \' -> \' + job.targetWorkspaceId)',
  '    log(\'  report=\' + JSON.stringify(moveReport))',
  '  } catch (e) {',
  '    moveError = e && e.message ? e.message : String(e)',
  '    log(\'ERROR: move failed: \' + moveError)',
  '  }',
  '}',
  '/* 迁移成功后顺带清掉源目录留下的空项目目录（只删空目录，非空不动）。 */',
  'if (moveOk && moveReport && moveReport.from && moveReport.from.dir) {',
  '  try { fs.rmdirSync(require(\'path\').dirname(moveReport.from.dir)) } catch (e) {}',
  '}',
  'log(\'STEP 3/4: cleaning auth cookies\')',
  'if (!CLEANER || !fs.existsSync(CLEANER)) {',
  '  log(\'SKIP: cleaner not configured or missing (\' + (CLEANER || \'(none)\') + \')\')',
  '} else {',
  '  let cleanExit = 1',
  '  try { const r = cp.spawnSync(\'powershell.exe\', [\'-NoProfile\', \'-ExecutionPolicy\', \'Bypass\', \'-File\', CLEANER], { encoding: \'utf8\', windowsHide: true }); cleanExit = r.status === null ? 1 : r.status } catch (e) { cleanExit = 1 }',
  '  log(\'cleaner exit=\' + cleanExit)',
  '}',
  'log(\'STEP 4/4: launching new DSH\')',
  'const env = Object.assign({}, process.env)',
  'delete env.ELECTRON_RUN_AS_NODE',
  'delete env.NODE_OPTIONS',
  'if (!env.DSH_HOME) env.DSH_HOME = require(\'path\').join(process.env.USERPROFILE || \'\', \'.dsh\')',
  'function launch() { return cp.spawn(EXE, [], { detached: true, stdio: \'ignore\', windowsHide: false, env }) }',
  'let up = false',
  'try { const c = launch(); c.unref(); log(\'launch requested\') } catch (e) { log(\'ERROR: launch failed: \' + e.message) }',
  'let w = 0',
  'while (w < 10000) { if (dshCount() > 0) { up = true; break } sleep(250); w += 250 }',
  'if (!up) {',
  '  log(\'WARN: no DSH after launch; retry once\')',
  '  try { const c = launch(); c.unref() } catch (e) {}',
  '  let w2 = 0',
  '  while (w2 < 20000) { if (dshCount() > 0) { up = true; break } sleep(500); w2 += 500 }',
  '}',
  'log(up ? \'OK: new DSH is up\' : \'ERROR: new DSH did not come up\')',
  'log(\'===== MOVE HELPER END =====\')',
  'finish(up ? 0 : 1, up ? (moveOk ? \'moved-and-restarted\' : \'restarted-without-move\') : \'not-up\', { moveOk, moveError, moveReport })'
].join('\n')

/** 迁移实现模块的绝对路径（与 index.js 同目录；CommonJS，helper 直接 require）。 */
const MOVE_MODULE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrate.cjs')

/**
 * 排程一次「先迁移、再冷重启」。
 * @param jobFile - 迁移任务文件。
 * @returns `{ ok, pid }` 或 `{ ok: false, error }`。
 */
function scheduleMoveAndRestart(jobFile) {
  try {
    const dshExe = resolveDshExecutable()
    if (!dshExe) return { ok: false, error: '找不到 DSH 可执行文件；可设置环境变量 BUXU_DSH_EXE 指向它后重试' }
    /* 2026-12-05：同 scheduleRestart —— node 解析不到就拒绝排程，
       不然 spawn 异步失败会打死 Host 进程而调用方已报「已排程」。 */
    const node = resolveNodeExecutable()
    if (!node) {
      return {
        ok: false,
        error: '找不到可用的 Node 可执行文件（DSH 捆绑 node.exe 与 DSH_NODE_EXECUTABLE 都不可用）；' +
          '已拒绝排程转移，避免「杀掉却起不来」'
      }
    }
    const { exe, isElectron } = node
    const env = Object.assign({}, process.env)
    if (isElectron) env.ELECTRON_RUN_AS_NODE = '1'
    else delete env.ELECTRON_RUN_AS_NODE
    delete env.NODE_OPTIONS
    env.BUXU_LOG = moveLogPath()
    env.BUXU_RESULT = moveResultPath()
    env.BUXU_EXE = dshExe
    env.BUXU_CLEANER = resolveCleanerScript()
    env.BUXU_MOVE_JOB = jobFile
    env.BUXU_MOVE_MODULE = MOVE_MODULE_PATH
    try { env.BUXU_PIDS = buildOwnPids().join(',') } catch (e) { env.BUXU_PIDS = '' }
    const child = spawn(exe, ['-e', MOVE_HELPER_SCRIPT], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env
    })
    /* 2026-12-05：挂 error 监听（见 scheduleRestart 的同款说明）。 */
    child.on('error', (error) => {
      try {
        fs.appendFileSync(moveLogPath(),
          new Date().toISOString() + ' ERROR: spawn move helper failed: ' +
          (error && error.message ? error.message : String(error)) + '\n')
      } catch (e) { /* 日志写不了也没办法 */ }
    })
    child.unref()
    return { ok: true, pid: child.pid }
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : String(error) }
  }
}

/**
 * 启动作业：上次「转移到工作区」是否做到一半就断了。
 *
 * 迁移跨了「搬日志」和「改台账」两次写，中间断电/被杀会留下半完成状态
 * （宿主自己处理两写分叉也是先落 pendingMutation 标记）。这里只读地检查
 * 标记，把结论写进宿主日志，不自动改动 —— 会话归属猜错比不猜更糟。
 */
function reportInterruptedMove() {
  try {
    const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')
    const mod = MOVE_MODULE_PATH
    if (!fs.existsSync(mod)) return
    /* 用 require 取同一个实现（ESM 里没有 require，走 createRequire）。 */
    const require = createRequire(import.meta.url)
    const inspect = require(mod).inspectJournal
    if (typeof inspect !== 'function') return
    const result = inspect(home)
    if (!result || result.pending !== true) return
    console.warn('[dsh-theme-buxu] 上次「转移到工作区」没有完成：' + (result.scenario || '未知'))
    if (result.advice) console.warn('[dsh-theme-buxu] 处置建议：' + result.advice)
  } catch (error) {
    console.warn('[dsh-theme-buxu] 检查未完成的迁移时出错：' + (error && error.message ? error.message : String(error)))
  }
}

/** 一次迁移票据：客户端按钮先领票再执行，防止会话里手敲命令随意搬会话。
 *  2026-12-05：与重启票据同款补强 —— 绑定 sessionId、TTL 5 分钟压到 30 秒。 */
const moveTickets = new Map()
const MOVE_TICKET_TTL_MS = 30 * 1000
const MOVE_TICKET_MAX = 8

function issueMoveTicket(sessionId) {
  const now = Date.now()
  for (const [t, rec] of moveTickets) if (now - rec.at > MOVE_TICKET_TTL_MS) moveTickets.delete(t)
  while (moveTickets.size >= MOVE_TICKET_MAX) moveTickets.delete(moveTickets.keys().next().value)
  const ticket = randomUUID()
  moveTickets.set(ticket, { at: now, sessionId: String(sessionId || '') })
  return ticket
}

function consumeMoveTicket(ticket, sessionId) {
  if (typeof ticket !== 'string' || !ticket) return false
  const now = Date.now()
  for (const [t, rec] of moveTickets) if (now - rec.at > MOVE_TICKET_TTL_MS) moveTickets.delete(t)
  const rec = moveTickets.get(ticket)
  if (rec === undefined) return false
  moveTickets.delete(ticket)
  if (now - rec.at > MOVE_TICKET_TTL_MS) return false
  if (rec.sessionId && String(sessionId || '') !== rec.sessionId) return false
  return true
}

/**
 * 命令 handler：`/buxu-move-session <ticket> <sessionId> <targetWorkspaceId>`。
 * 只负责校验与排程；真正的文件改动在 DSH 退出后由 helper 做。
 * 2026-12-05：票据还需与执行会话一致；并先做只读前置校验再消费票据
 * （原实现先 consume 再校验参数，typo 会白烧一张票）。
 */
function handleBuxuMoveSession(rawInput, callerSessionId) {
  const parts = String(rawInput || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length !== 3) {
    return { kind: 'error', text: '用法：/buxu-move-session <票据> <会话id> <目标工作区id>（请用右键菜单，不要手敲）' }
  }
  const [ticket, sessionId, targetWorkspaceId] = parts
  /* 前置只读校验：格式不对就别烧票据 */
  if (!/^[\w-]+$/.test(sessionId) || !/^[\w-]+$/.test(targetWorkspaceId)) {
    return { kind: 'error', text: '会话 id 或目标工作区 id 格式不对；请回到侧栏右键菜单重新点一次。' }
  }
  if (!consumeMoveTicket(ticket, callerSessionId)) {
    return { kind: 'error', text: '这次转移的票据无效、已过期，或不属于当前会话；请回到侧栏右键菜单重新点一次目标工作区。' }
  }
  const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || '', '.dsh')
  let jobFile
  try {
    jobFile = moveJobPath()
    fs.writeFileSync(jobFile, JSON.stringify({ home, sessionId, targetWorkspaceId }) + '\n', { mode: 0o600 })
  } catch (error) {
    return { kind: 'error', text: '无法写迁移任务文件：' + (error && error.message ? error.message : String(error)) }
  }
  const scheduled = scheduleMoveAndRestart(jobFile)
  if (!scheduled.ok) {
    try { fs.rmSync(jobFile) } catch (e) {}
    return { kind: 'error', text: '转移排程失败：' + scheduled.error }
  }
  /* 2026-12-05：文案如实化。
     · 原「约 5~10 秒」与 helper 的最坏耗时（等进程归零 20s + 迁移 + 拉起确认
       10s + 重试 20s）不符，改成给区间。
     · 如实说明 cookie 是否会被清理（与 handleBuxuRestart 同款）。 */
  const cleaner = resolveCleanerScript()
  return {
    kind: 'success',
    text: '已排程：DSH 会先关闭，把这个会话搬到目标工作区，然后自动重新打开（通常 5~10 秒，最长约 1 分钟）' +
      (cleaner ? '，并清理认证 cookie' : '。注意：未找到 cookie 清理脚本，本次不会清理认证 cookie')
  }
}

export const BUXU_MOVE_HELPERS = Object.freeze({ handleBuxuMoveSession, scheduleMoveAndRestart, issueMoveTicket })

const BUXU_REWIND_COMMAND = 'buxu-rewind'
/**
 * 2026-11-15 会话损坏事故修复：官方 dsh-session 的
 * assertMessageEventShape 对 user/message 要求 data 本身是带
 * id（非空字符串）、role==='user'、source.kind、content 数组的 message。
 * 参考插件用 createUserMessage({content, source}) 自动补 id/role；
 * 这里为了零外部依赖手写，必须自己补，且每次回退用新的随机 id，
 * 避免多条回退标记共用同一 message id。
 */
function rewindMarker() {
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: '(empty message)' }],
    source: { kind: 'buxu-rewind' }
  })
}

/** 一条事件是否为「真人用户消息」。 */
function isHumanUserMessage(event) {
  return event && event.type === 'user/message' && event.data &&
    event.data.source && event.data.source.kind === 'user'
}

/** surface 上从后往前找最后一条真人用户消息（回退目标）。 */
function lastRewindCandidate(events, surface) {
  const onSurface = new Set(Array.isArray(surface) ? surface : [])
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]
    if (isHumanUserMessage(event) && onSurface.has(event.seq)) return event
  }
  return null
}

/** 计算 surfaceOp.replace 的边界（照 0.22.1 的 planRewind）。 */
function planRewind(events, surface) {
  const target = lastRewindCandidate(events, surface)
  if (!target) return { error: '没有可回退的用户消息' }
  const index = surface.indexOf(target.seq)
  if (index < 0) return { error: '目标消息已被压缩遮蔽，无法回退' }
  const shadowed = surface.slice(index)
  if (shadowed.length === 0) return { error: '回退目标为空' }
  return {
    targetSeq: target.seq,
    startSeq: shadowed[0],
    endSeq: shadowed[shadowed.length - 1],
    shadowedSeqs: shadowed.slice()
  }
}

/** 等 agent 进入 idle（运行中先 cancel）。用官方 whenIdle()，不轮询 status
 *  （practices.md:28 明确 Do not poll agent/status；照 0.22.1 的 race 超时）。 */
async function waitForIdle(agent, signal) {
  if (agent.status !== 'idle') {
    agent.cancel({ kind: 'user' }, { keepInbox: true })
  }
  if (!signal || typeof agent.whenIdle !== 'function') return agent.status === 'idle'
  let timer
  let onAbort
  try {
    await Promise.race([
      agent.whenIdle(),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('idle wait timed out')), 15000)
        onAbort = () => reject(new Error('idle wait aborted'))
        signal.addEventListener('abort', onAbort, { once: true })
      })
    ])
    return true
  } catch (error) {
    return false
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    if (onAbort !== undefined) signal.removeEventListener('abort', onAbort)
  }
}

/** 清掉待处理的 steering，避免回退后旧输入复活（照 0.22.1）。 */
function dropPendingSteering(agent) {
  try {
    const inbox = agent.inbox
    if (inbox && Array.isArray(inbox.nextStep) && typeof inbox.remove === 'function') {
      for (const message of [...inbox.nextStep]) inbox.remove(message.id)
    }
  } catch (error) { /* 忽略：清 steering 失败不阻断回退 */ }
}

/** 命令 handler：执行回退，返回 strict result schema 允许的 {kind,text}。 */
async function handleBuxuRewind(invocation) {
  try {
    const agent = invocation && invocation.agent
    const session = agent && agent.session
    if (!session || typeof session.append !== 'function') {
      return { kind: 'error', text: '回退不可用：会话服务未就绪' }
    }
    const idle = await waitForIdle(agent, invocation.signal)
    if (!idle) return { kind: 'error', text: '回退取消：会话仍在运行或已被中断' }
    dropPendingSteering(agent)
    const events = typeof session.snapshotEvents === 'function' ? session.snapshotEvents() : []
    const surface = session.surface && Array.isArray(session.surface.nodes) ? session.surface.nodes : []
    const plan = planRewind(events, surface)
    if (plan.error) return { kind: 'error', text: '回退失败：' + plan.error }
    session.append('user/message', rewindMarker(), {
      surfaceOp: { op: 'replace', startSeq: plan.startSeq, endSeq: plan.endSeq },
      sourceEventSeqs: plan.shadowedSeqs
    })
    return { kind: 'success', text: '已回退到上一条用户消息' }
  } catch (error) {
    return { kind: 'error', text: '回退失败：' + (error && error.message ? error.message : String(error)) }
  }
}

export const BUXU_REWIND_HELPERS = Object.freeze({
  isHumanUserMessage, lastRewindCandidate, planRewind, handleBuxuRewind
})
export const BUXU_RESTART_HELPERS = Object.freeze({ scheduleRestart, handleBuxuRestart })

/**
 * Mount the host half.
 *
 * 只做一件事：把上面的 Config 注册进 DSH 的设置体系。
 * `auto: false` 表示不自动创建配置节点，沿用官方 chat 插件的写法。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - host context.
 */
export function apply(ctx) {
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
  /* 回退命令：generator effect + yield 注册，卸载时自动 dispose。 */
  ctx.effect(function* () {
    try {
      yield ctx.commands.register({
        name: BUXU_REWIND_COMMAND,
        description: '回退对话到上一条用户消息，并把内容放回输入框',
        handler: handleBuxuRewind
      })
    } catch (error) {
      /* commands 服务不可用（旧版宿主）：静默降级，不影响主题其余功能 */
    }
  }, 'dsh-theme-buxu: rewind command')
  /* 冷启动命令：演练（-DryRun，安全）+ 真冷启动（会强杀进程）。
     两者都只在用户显式点按钮时触发，绝不自动执行。
     2026-11-27：加一次性票据校验，见上方 RESTART_TICKET_* 那段注释。
     票据通过 rawInput 传入（官方 handler 签名 { agent, rawInput }）。

     2026-12-05 三处补强：
       · 每条 register 单独 try/catch —— 原实现把三条放同一个 try，
         票据命令注册失败会连带 restart-dry / restart 一起消失且零日志。
       · 票据与执行会话绑定（handler 拿 invocation.agent.session 传给签发/消费）。
       · 失败一律 ctx.logger.warn，不再静默吞掉。 */
  ctx.effect(function* () {
    const register = function* (definition) {
      try {
        yield ctx.commands.register(definition)
      } catch (error) {
        try { ctx.logger.warn('[dsh-theme-buxu] 命令注册失败：' + definition.name + ' — ' +
          (error && error.message ? error.message : String(error))) } catch (e) { /* logger 不可用 */ }
      }
    }
    /* 票据仍通过 result.text 回显 —— 客户端从 ticketResult.value.result.text 取票
       （client.js:6971-6973）。不回显就得换传递通道，等于改架构。
       防御重点因此放在「绑定 sessionId + 30 秒 TTL + 消费即作废」，
       残留风险见 RESTART_TICKET_* 那段注释的诚实说明。 */
    yield* register({
      name: BUXU_RESTART_TICKET_COMMAND,
      description: '（内部）为「重启应用」按钮签发一次性票据',
      /* 票据命令不写会话日志：它纯属内部握手，不该出现在对话里 */
      recordInput: false,
      handler: ({ agent }) => {
        const sid = agent && agent.session && agent.session.id
        return { kind: 'success', text: issueRestartTicket(sid) }
      }
    })
    yield* register({
      name: BUXU_RESTART_DRY_COMMAND,
      description: '冷重启演练（只写日志，验证 detached helper 存活）',
      recordInput: false,
      handler: ({ rawInput, agent }) => handleBuxuRestart(true, String(rawInput || '').trim(),
        agent && agent.session && agent.session.id)
    })
    yield* register({
      name: BUXU_RESTART_COMMAND,
      /* 2026-12-05：原 description 写「清理认证 cookie」，但 61 次实测一次都没清
         （resolveCleanerScript 缺约定路径兜底）。现在补上兜底后仍可能找不到脚本，
         所以 description 改成如实描述，细节由 handler 的返回文本告知。 */
      description: '冷重启 DSH（关闭并重新启动应用；找到清理脚本时会顺带清理认证 cookie）',
      recordInput: false,
      handler: ({ rawInput, agent }) => handleBuxuRestart(false, String(rawInput || '').trim(),
        agent && agent.session && agent.session.id)
    })
  }, 'dsh-theme-buxu: restart command')
  /* 会话转移（真移动）：与重启同一套 helper 模式，多一步「进程归零后搬文件」。
     2026-11-28 加票据校验，防止会话里手敲命令随意搬会话。
     2026-12-05：同款补强 —— 每条 register 独立 try/catch + 票据绑会话 + 失败告警。 */
  ctx.effect(function* () {
    const register = function* (definition) {
      try {
        yield ctx.commands.register(definition)
      } catch (error) {
        try { ctx.logger.warn('[dsh-theme-buxu] 命令注册失败：' + definition.name + ' — ' +
          (error && error.message ? error.message : String(error))) } catch (e) { /* logger 不可用 */ }
      }
    }
    yield* register({
      name: 'buxu-move-session-ticket',
      description: '（内部）为「转移到工作区」按钮签发一次性票据',
      recordInput: false,
      handler: ({ agent }) => {
        const sid = agent && agent.session && agent.session.id
        return { kind: 'success', text: issueMoveTicket(sid) }
      }
    })
    yield* register({
      name: BUXU_MOVE_COMMAND,
      description: '把一个会话真移动到另一个工作区（需先领票；只由右键菜单触发）',
      recordInput: false,
      handler: ({ rawInput, agent }) => handleBuxuMoveSession(rawInput,
        agent && agent.session && agent.session.id)
    })
  }, 'dsh-theme-buxu: move session command')
  /* 启动时检查上次迁移是否中断（只读、只告警，不自动改动）。 */
  ctx.effect(function* () {
    try {
      yield reportInterruptedMove()
    } catch (error) {
      /* 检查失败不影响插件其余功能 */
    }
  }, 'dsh-theme-buxu: interrupted move report')

  /* 标题栏「余笺」（2026-12-21）：注册同源只读的余额 / 今日用度 / 峰谷路由。
     webServer 或 deepseekAccount 缺失（如非 Web profile）时自动不挂载，
     主题其余功能不受影响；路由沿用 webServer 的默认认证准入。 */
  try {
    mountYujian(ctx)
  } catch (error) {
    try {
      ctx.logger.warn('[dsh-theme-buxu] 余笺挂载失败：' + (error && error.message ? error.message : String(error)))
    } catch (e) { /* logger 不可用 */ }
  }

  /* 「热重载插件」（2026-12-25）：复用 DSH 自带的 HMR 服务原地替换本插件模块，
     不关进程；缺 webServer 或旧版 DSH 时静默降级，不影响主题其它功能。 */
  try {
    mountHotReload(ctx)
  } catch (error) {
    try {
      ctx.logger.warn('[dsh-theme-buxu] 热重载路由挂载失败：' + (error && error.message ? error.message : String(error)))
    } catch (e) { /* logger 不可用 */ }
  }

  /* 「点星 / 反馈建议」（2026-12-31）：同源路由在 Host 侧访问 GitHub API，
     复用本机 gh 登录态；缺 webServer 时静默降级，不影响主题其余功能。 */
  try {
    mountCommunity(ctx)
  } catch (error) {
    try {
      ctx.logger.warn('[dsh-theme-buxu] 社区路由挂载失败：' + (error && error.message ? error.message : String(error)))
    } catch (e) { /* logger 不可用 */ }
  }

  /* 「检查更新」（2027-01-01）：同源只读路由查询 npm 最新版并与当前版本比较；
      只负责检查，不写文件。缺 webServer 时静默降级，不影响主题其余功能。 */
  try {
    mountUpdate(ctx)
  } catch (error) {
    try {
      ctx.logger.warn('[dsh-theme-buxu] 更新检查路由挂载失败：' + (error && error.message ? error.message : String(error)))
    } catch (e) { /* logger 不可用 */ }
  }
}

/* 2026-11-23 删除：透视档（acrylic）的 Host 半实现。
   原内容：
     · ctx.effect 里注册 buxu-acrylic-on / buxu-acrylic-off 两条命令
     · export async function handleBuxuAcrylic(enable)
       —— 动态 import('electron')，取 BrowserWindow.getAllWindows()，
          给主窗口 setBackgroundColor('#00000000') + setBackgroundMaterial('acrylic')
   删除原因：插件宿主是受限 Node 进程，import('electron') 只返回路径字符串，
   electron.BrowserWindow 永远不可达，这条命令注定失败。用户已确认放弃。
   要恢复的话，见文件上方 GLASS_MODES 处的三步说明。 */
