# Changelog

本项目所有重要变更记录于此。版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。

## 0.25.0 — 插件页右上角「检查更新 / 一键更新」，装好后走热重载原地生效（2027-01-01）

### 新增

- **插件页页头新增更新按钮**（`lib/client.js` 的 `UpdateButton`，紧跟保存状态徽标、位于点星 / 反馈左侧；主区 `main` 槽改为把客户端 `ctx` 传入 `BuxuPanelPage`；页头右侧仍由 `.bp-community{margin-left:auto}` 的点星 / 反馈组占据）：
  - 打开插件页检查一次，发现新版时按钮变成强调色的 **`↑ 更新到 vX.Y.Z`**（描边 + 淡强调底色 + tooltip `当前 vX → vY，点击一键更新`）；无更新为低对比 `✓ 已是最新`（tooltip 带当前版本）；检查中为 `↻ 检查更新…`；更新中禁用并转圈，按钮下方一行进度（下载 / 安装百分比、官方步骤或「正在验证新版」）；成功 `✓ 已更新到 vX`；需重启 `已安装 vX，重启 DSH 后生效`（按钮禁用，不自动重启）；失败 `更新失败 · 重试` 并显示原因；不可更新为 `↑ 有新版本 vX` + 说明。
  - 有更新时点一下就更新，**不再二次确认**；更新中不弹模态框，也不挡设置项。自动检查失败静默不打扰（回到中性 `↻ 检查更新`），只有手动点击检查失败才提示原因。
  - 发现新版后若两条官方通道都拒绝本地 `link:` 安装：按钮显示 `↑ 有新版本 vX`，下方一行说明「本地链接安装不支持一键更新：请先在本地仓库拉取新版本，再点右上角『热重载插件』；或到发布页手动安装」，并给「打开发布页」入口；**不自动迁移或改动本地仓库 / profile**。
- **Host 只读更新检查路由**（新增 `lib/update.js`，在 `lib/index.js` 挂载；`package.json` 的 `files` 与 `check` 脚本已加入该文件）：
  - `GET /dsh-theme-buxu/update.json[?force=1]`：只接受 GET，同源校验，复用 `community.js` 的 `isTrustedSameOrigin` 与 `readPluginVersion`；返回 `{ ok, current, latest, updateAvailable, checkedAt, source, releaseUrl }`，失败时返回 `{ ok:false, current, checkedAt, error }`。
  - 当前版本读包内 `package.json`；最新版本查询 npm 官方源 `registry.npmjs.org/dsh-theme-buxu/latest`，失败回退 `registry.npmmirror.com`（每次 6 秒超时）；自实现语义化版本解析与比较（含预发布、构建元数据、前导零校验）。Host 进程内存缓存 6 小时（失败缓存 60 秒），`?force=1` 强制重查；并发请求合并为一次上游查询；命中缓存时若磁盘上的 `package.json` 版本已变（刚更新完），按新版本重新比较 `updateAvailable`。只查询写死的包名，不带账号、设备或本机信息。
- **一键更新复用官方通道，插件自己不写文件**：
  1. **dshmarket 公开 Update API v1**：`GET /dsh-market/api/v1/capabilities` 探测 → `GET /updates?name=dsh-theme-buxu&force=1` → `POST /updates { packageName }` → 轮询 `GET /operations?operationId=…`，显示真实 `progress.percent` 与 verifying 阶段；成功后按 `outcome.refreshRequired` / `restartRequired` 决定热重载或只提示重启；失败显示 `failure.message`（含回滚情况）。
  2. 市场不可用或判定不可更新时回退 **DSH 内置 `pluginManager`** 客户端远程接口：`listBundles({})`（适配桌面版 0.4.0-rc.2 带可选 `options` 的远程签名；不传会报 `expected 1 argument(s), got 0`）→ `listVersions('dsh-theme-buxu', {})` → 只对 `status:'listed'` 里存在且无 `incompatible` 标记的目标版本调用 `updateBundle(name, version, { requestId, registry })`，并订阅 `plugin-manager/update-state` 显示 检查 / 移除 / 安装 / 恢复步骤；`result.application` 非 `applied` / `restart-required` 时显示诊断，安装失败后若 `restore` 成功则附「已恢复到 v旧版本」；`restart-required` 只提示重启。
  3. 本地 `link:` / `file:` 或 Git 安装：`pluginManager` 侧识别为非 registry 安装，给出不支持提示（见上）；不做任何自动迁移。
  4. 两条官方通道都拿不到时提示「未找到可用的更新通道」，并给发布页入口。
- **装好后走现有「热重载插件」链路**（`POST /dsh-theme-buxu/hot-reload`，带 `x-buxu-hot-reload: 1`）原地换新代码再自动刷新页面；HMR 返回 `queued` 时轮询 `/dsh-theme-buxu/hot-reload-status` 等新实例（最长 20 秒）；热重载失败或提示需重启时仍显示「已更新到 vX，重启 DSH 后生效」类提示，不自行杀进程。组件在更新期间被 HMR 卸载也不影响后续刷新（成功回调不依赖组件仍挂载）。
- **点星按钮文案**（`CommunityBar`）：把抽象「点星」改成用途明确的 **`☆ 给作者 GitHub 点亮星星`**，已点星后为 `★ 已给作者 GitHub 点亮星星`（保留强调色）；tooltip 改为「给作者 GitHub 点亮星星（点击 Star）」，取消时提示「已给作者 GitHub 点亮星星；点击取消」；`aria-label` 同步。
- **页头样式**（`panelCss()`）：`.bp-update` / `.bp-update-btn`（`is-muted` / `is-available` / `is-done` / `is-warn` / `is-error`）、转圈 `.bp-update-spin`、进度行 `.bp-update-note` 与 `.bp-update-open` 链接；更新按钮下的提示行左对齐（与按钮同起点），全部沿用主题语义 token / 强调色并带兜底值，总开关关闭时仍可读。
- **隐私说明**：README 的「隐私」「隐私与兼容性」「设计原则」等段同步：新增打开插件页时每 ≤6 小时一次的匿名 npm 版本查询（只带包名与固定 UA），其余只读联网行为不变；更新安装只走官方通道。
- 版本 0.24.0 → 0.25.0（minor：新增更新按钮与检查路由，配置字段无增删）。

### 验证

- `npm run check` 通过（退出码 0，含新文件 `lib/update.js`）。
- Host 单测（`E:\DSH\_work\2027-01-01_buxu-panel-redesign\update_unit_test.mjs`）**20/20** 通过：语义化版本解析 / 比较（预发布、前导零非法拒绝）、npmjs 优先与 npmmirror 回退（HTTP 失败、非法版本、超时中止）、错误信息、6 小时缓存过期、`force=1` 绕过、并发去重、失败短缓存与自动重试、不可读当前版本不发请求、缓存期间磁盘版本变化后的重算，以及 `mountUpdate` 路由的 GET-only / 跨源 403 / 同源 200 / 缓存 / `force=1`。
- 隔离实例（DSH 0.4.0-rc.2，独立 `DSH_HOME`，`dsh web --port 42951`，Junction 指向源码）状态与流程回归 **44/44** 通过：真实 `/dsh-theme-buxu/update.json` 返回 `{ current: "0.25.0", latest: "0.24.0", updateAvailable: false }`，初始检查自动请求、手动重查带 `force=1`；自动检查失败静默 / 手动失败提示并重试恢复；市场通道全流程（capabilities → GET updates → POST updates 202 → operations 轮询 45% → verifying → succeeded refreshRequired → 热重载 POST 头 `x-buxu-hot-reload: 1` → 刷新后 mock 返回新版并显示 `✓ 已是最新`）；市场失败显示「更新失败 · 重试 + 磁盘空间不足」且不触发热重载；`restartRequired` 显示「已安装 v0.25.0，重启 DSH 后生效」且按钮禁用、不热重载；真实 `pluginManager` 对本地 `link:` 安装返回不适用并提示、不热重载；900px 窄屏不横向溢出、按钮位于点星左侧。
- `pluginManager` 通道回归（`update_pm_test.py`）**21/21** 通过：`listBundles` 实参确认为 `{"options":{}}`，`listVersions` 带 `name` + `options`，`updateBundle` 带目标版本、`requestId` 与 `registry`；成功后调用热重载并刷新；`application:'failed'` + 恢复旧版时显示失败原因与「已恢复到 v0.24.0」、不热重载；`restart-required` 只提示重启；`listVersions` 标记 `incompatible` 的目标不会触发 `updateBundle` 并给出提示。
- 隔离实例上对真实 `hot-reload` 路由的实测：`POST /dsh-theme-buxu/hot-reload` 返回 `{"ok":true,"outcome":"reloaded"}`，实例 id 变更（未重启进程）；页面无 pageerror / 应用 console error（mock 的 404/502 资源状态日志除外）。截图：`E:\DSH\_work\2027-01-01_buxu-panel-redesign\up-0*.png`。
- 页头位置与点星文案回归（用户标注调整后）：1280 / 1376 / 1200 / 1000 / 900 / 820 / 760 / 700 宽度均无横向溢出、更新按钮与社区组不重叠；更新按钮紧跟保存状态（间隔约 12px），社区组仍右对齐；未点星 `☆ 给作者 GitHub 点亮星星` 与已点星 `★ 已给作者 GitHub 点亮星星` 两种文案、tip / aria-label 均已核对；更新提示行展开时位于按钮正下方、900px 时社区组自动换到下一行不重叠；更新流程 44/44 与 pluginManager 通道 21/21 回归仍全部通过。截图：`hdr-01` ~ `hdr-11`（`E:\DSH\_work\2027-01-01_buxu-panel-redesign\`）。
- 未验证：真实 npm 已发布新版（当前 npm latest 仍是 0.24.0 < 本地 0.25.0，无法对真实 registry 触发「可更新」）；真实 registry 安装态下的 `updateBundle` 由 mock 远程响应验证，未在真机执行真实安装（本机为 `link:` 安装且官方通道按设计拒绝）。

## 0.24.0 — 插件页精简：对话头像置顶、整体配色一横排、推理条缩到 5 个预设、取消「质感与排版」（2027-01-01）

### 调整

- **分区精简为 6 个，且「对话头像」置顶**：标签顺序改为 头像 / 配色 / 推理条 / 布局 / 余笺 / 常规；进页默认高亮第一个分区，点第一个标签回到页面顶部（连同页头一起可见）。`BuxuPanelPage` 的初始 `active` 与滚动判定初值改为 `PANEL_TABS[0][0]`，不再写死 `palette`。
- **取消「质感与排版」分区**（`lib/client.js` 的 `qualitySection` 整块移除）：灰阶倾向（`tone`）、透视质感（`glassEffect`）、排印优化（`typography`）三个字段与对应主题能力**原样保留**（`buildCss`、`typographyCss`、`glassCss`、`DEFAULTS_FOR_UI`、Host schema 均未动），只是不再在设置页暴露控件；之前选过「偏冷 / 完整 / 关闭排印」的用户继续按原值生效，不受本次改动影响。
- **整体配色改为一横排**：不再分「深色 / 浅色」两段多行网格与组标题 —— 18 套内置配色按现有顺序（深色 7 套在前、浅色 11 套在后）排在一条可横向滑动的卡片带里，单行不换行；卡片宽 106px，带横向滚动条与滚动吸附；卡片只保留色样与名称（副标题改为小号深浅标注，去掉「原生布局」等噪声）。选中导致高亮在带外的配色（例如云白排第 15 张）时，卡片带自动横向滚动把当前卡片带到可见处（只动这一行 `scrollLeft`，不牵动整页滚动）。隐藏 / 自定义配色仍收在卡片带下方的折叠区。
- **推理强度条内置预设从 18 个缩减为 5 个**：余烬 / Codex 蓝紫 / 绯焰 / 琥珀 / 海焰（另有「自定义」与用户自存预设）。被移除的 12 个旧预设（苔焰、紫焰、兰焰、烈焰、单色蓝阶、暖阳、青蓝绿、靛紫粉、石墨灰、珊瑚朱、绯红阶、暖棕阶）仍保留在 `EFFORT_LEGACY_GRADIENTS` 与 Host 白名单里用于旧配置回放；不再出现在可选列表。
  - 配色方案引用的推荐推理条同步重映射到这 5 个：苔焰→海焰，紫焰→Codex 蓝紫，兰焰→绯焰；余烬 / Codex 蓝紫 / 绯焰 / 琥珀 / 海焰本身不变。`effectiveEffortId` 遇到旧预设 id 时通过 `currentEffortPresetId` 归位到保留项，预设区高亮与名称保持一致。真正的旧值仍由 `effortGradientById` 解析（保留原渐变），仅「从未手选过的配色推荐」走新映射。
- 版本 0.23.0 → 0.24.0（minor：插件页二次精简，配置字段无增删）。

### 验证

- `npm run check` 通过（退出码 0）。
- 隔离实例（DSH 0.4.0-rc.2，独立 `DSH_HOME`，`dsh web --port 42951`，插件目录 Junction 指向源码）回归 **18/18** 通过：6 个标签与 6 张卡片（头像第一、无质感分区）、`tone` / `typography` 控件不再出现、18 套配色单行（`rows=1`，`scrollWidth=2082 > clientWidth=846`，无深浅组标题）、横滑有效、推理条恰好 5 个内置预设（`ember/codex/blushfire/amber/seafire`）+ 自定义、选预设与恢复跟随配色、切浅色云白与回炭金、标签点击高亮与首位分区滚到顶、900px 窄屏无页面横向溢出但配色带可横滑、自定义配色创建/删除仍正常、无 pageerror / console error。
- 选中带外配色（云白）自动横滑到可见（`scrollLeft → 1236`），切回炭金回到 0；截图存档：`E:\DSH\_work\2027-01-01_buxu-panel-redesign\r2-*.png`。

## 0.23.0 — 插件页重做：卡片式分区 + 分区标签 + 一整套新绘图标（2027-01-01）

### 调整

- **插件页整体重排为「页头 + 吸顶分区标签 + 七张分区卡片」**（`lib/client.js` 的 `BuxuPanelPage`）：
  - 页头：品牌墨滴徽标 + 标题 + 实时保存状态徽标（已自动保存 / 正在保存 / 仅临时预览）+ GitHub 点星与反馈入口；保存状态从原先占据正文的一条横条收进页头；
  - 吸顶标签：配色 / 质感 / 推理条 / 布局 / 头像 / 余笺 / 常规，点按平滑滚动到对应卡片，手工滚动时自动高亮视线所在分区（滚到底部时按"最近卡片"判定，不会错跳到上一张）；
  - 七张卡片：分区图标 + 标题 + 一句作用说明（右上可带当前值小标签），卡片之间用留白分隔，不再是一条条细线把整页割碎；原先「外观 / 内容与布局」两个弱分组及双栏拼贴全部取消，改为单一清晰的纵向顺序：整体配色 → 质感与排版 → 推理强度条 → 布局与尺寸 → 对话头像 → 标题栏·余笺 → 常规（总开关与恢复默认）。
  - 分区内的控件样式为插件页私有 CSS（`.bp-*`），随页面组件以独立 `<style data-buxu-panel-style>` 挂载并带变量兜底：总开关关闭时主题样式表会被 teardown 删除，插件页仍保持完整卡片排版（已实测：关闭后仍为 14px 圆角卡片，原生深色变量接管）。
- **整体配色区重做为卡片网格**（`PaletteCard` + `PaletteSwatch` 卡片模式）：
  - 色样在最上方完整展示（不再被「✓ / ×」压住两个角），名称单独一行；选中勾位于色样右上、移除「×」在悬停/聚焦时出现在卡片右下，两者不再叠在色块上；
  - 当前配色卡以强调色描边 + 淡强调底色标出；深色 / 浅色分组带套数计数与细线；
  - 自定义配色改为可折叠小节：已有配色逐行「名称 + 侧栏/内容区/强调 三个取色器 + 使用/删除」，新配色为虚底虚线框表单；修掉此前自定义配色创建后卡片列表不刷新的观感问题（新配色行即时出现并标「使用中」；既有 7 张内置卡不重复渲染自定义项）；
  - 折叠小节（自定义配色 / 已隐藏配色 / 推理条高级）改为受控 `Fold` 组件：父组件因保存回读重渲染时不会把用户刚展开的小节合上。
- **质感与排版区**：灰阶三档改为分段控件（中性 / 偏冷 / 偏暖），透视质感改为三档分段（关闭 / 柔和 / 完整）；玻璃说明与「重绘」收进旁注行（原先暴露在页面上的「玻璃自检：探针✓…」调试行改为按钮 title + 触发重绘）；排印优化改为整行开关 + 说明。
- **推理强度条区**：预置方案卡改为紧凑色带卡（色带 9px 高、等宽栅格）；跟随状态与「恢复跟随配色」放在同一行；自定义渐变与预设收进折叠小节（内含 4 个色标、取色器、存为预设）；材质与刻度 / 星尘扫光改为整行开关 + 说明。
- **布局与尺寸区**：5 个滑块改为自适应两列（标签 + 滑轨 + 等宽数值），随窗口宽度折列；跟随缩放为整行开关。
- **对话头像区**：助手 / 我的头像各占一张浅描边行卡（预览 + 名称 + 上传/恢复默认按钮 + 最近使用缩略图），上传按钮带图标；不再是大段行内裸样式。
- **标题栏 · 余笺区**：四个图标选项改为带图标槽的方形选项卡（图标 20px、文字左对齐），描述文字收进旁注行。
- **常规区**：总开关与「恢复全部默认」收进同一张卡片；重置按钮为中性描边、悬停才显红色提示（原先常驻红色边框太抢眼）。
- **图标全部重绘**（`PanelIcon` 24 网格 / 1.7 圆头描边一套 + `BuxuIcon` 新墨滴）：
  - 品牌墨滴：页头用 20px 细节版（水滴轮廓 + 月牙高光 + 右下反光点），侧栏 16px 用极简单形版，小尺寸不再有旧版的挖空灰点；
  - 分区图标：调色盘（配色）、三层叠片（质感）、四芒星（推理条）、版式框（布局）、人像（头像）、笺纸（余笺）、三轨滑杆（常规）；
  - 操作图标：关闭 ×、勾选 ✓、加号、上传、重置箭头、刷新、垃圾桶、信息 i、对话气泡，均按光学尺寸手调，不再用字符 ✓ / × 充当图标；
  - 修掉余笺「金色钱袋」位图在设置页无尺寸约束、撑到 83×96px 盖住整行的问题（图标槽内固定 20px，与金币 / 线描 / 余印同量级）。
- 版本 0.22.1 → 0.23.0（minor：插件页重设计，功能与配置字段不变，无数据结构变更）。

### 兼容

- 所有既有配置字段、持久化链路、`data-buxu-*` 钩子与公开行为不变；5 个分区内的开关 / 滑块 / 取色器 / 折叠区都保留原行为（配色切换、自定义配色增删改、隐藏/恢复/彻底删除、灰阶、玻璃三档、排印、推理条预设与自定义预设、滑块、头像上传裁剪、余笺四图标、总开关、恢复全部默认）。
- 仅改 `lib/client.js`、`package.json`、`CHANGELOG.md`、`README.md` 与市场条目版本引用；未改 Host（`lib/index.js`）、布局覆盖规则、头像规则、纸纹规则。
- 插件页 CSS 的纸纹遮挡关系修正一处：`[data-buxu-paper-host] > *:not(style)` —— 页内 `<style>` 不再被提升为定位层。

### 验证

- `npm run check` 全部通过（退出码 0）。
- 隔离实例（DSH 0.4.0-rc.2，独立 `DSH_HOME`，本机 `dsh web --port 42951`，插件目录 Junction 指向源码）实拍与交互：
  - 交互回归 16/16 通过：7 个分区标签与 7 张卡片、点选深/浅配色即时切换并回切、移除按钮悬停才显形、自定义配色展开/创建/删除、灰阶分段、排印开关、标签滚动高亮（点击后保持当前分区，滚轮操作后才跟随）、社区反馈面板开合、900px 窄屏无横向溢出；
  - 追加交互 10/10 通过：渐变预置渲染与选择、恢复跟随配色、余笺图标四选、滑块键盘步进、高级折叠默认关闭与点击展开、恢复全部默认回到炭金；
  - 总开关关闭再开启：主题样式节点删除后插件页仍为卡片排版（14px 圆角 / 半透明卡片 / 细描边），重新开启后全套主题恢复；无 pageerror / console error。
  - 截图存档：`E:\DSH\_work\2027-01-01_buxu-panel-redesign\final-*.png`、`ico-*.png`。

## 0.22.1 — 默认对话头像尺寸 26 px → 48 px（2026-12-31）

### 调整

- **默认对话头像尺寸由 26 px 改为 48 px**（用户反馈「头像再放大一点点」）：助手首/尾段头像与「我」的头像默认边长 48 px，对应气泡留白 56 px、垂直居中偏移 top −12 px、默认 12% 圆角约 6 px；多段回复中间段仍保持原有 18 px 基准（随正文字号微调）不变。用户在设置页手动调过的头像尺寸不受影响；范围仍为 18–56 px。
- 同步三处默认值，避免新配置回落到旧尺寸：
  - `lib/client.js` 的 `GEO_DEFAULTS.avatarSize` 与 `DEFAULTS_FOR_UI()`（「恢复全部默认」）26 → 48；
  - `lib/index.js` 的 Host schema `avatarSize.default` 26 → 48（否则未保存过该项的配置会被 Host 端默认值 26 覆盖客户端默认）；
  - 更新 `lib/client.js` 中 48 px 下的圆角说明注释与 `README.md` 默认值说明。
- 版本 0.22.0 → 0.22.1（patch：仅默认尺寸与随之同步的默认值/文档，无新逻辑）。

### 验证

- `npm run check` 全部通过（退出码 0）；`btcheck.cjs` 全部通过（283 对花括号）；`yujian/host` 单测 15/15。
- 离线 Chromium harness（真实 `lib/client.js`，配置不提供 `avatarSize`，走默认值）：首/尾段助手头像 `48px`、`top -12px`、`padding-left 56px`，中间段 `18px / top 3px / opacity 0.8`、留白保持 56px；用户头像 `right: -56px`（= avatarSize+8）；全部助手头像仍为 `data:image/gif`，无 JS 报错。
- 既有 `avatar-check/harness.py` 回归全套 **ALL PASS**（显式 avatarSize 40 的全场景：首尾大小、中间缩小、禁用/启用、字号增量、会话切换、空闲零 DOM 写入）。
- Host schema 默认值核对：`avatarSize: z.number().min(18).max(56).step(1).default(48)`；本机桌面配置 `cordis.patch.yml` 的 `avatarSize` 已为 48。

## 0.22.0 — 默认助手头像改为动态鲸鱼 GIF；插件页新增 GitHub 点星与反馈入口（2026-12-31）

### 新增

- **默认助手头像改为透明底动态鲸鱼 GIF**：助手默认头像由静态 PNG 鲸鱼换成 256×256、40 帧 / 20fps / 2 秒循环的透明底 GIF（内联 base64，约 193 KB），带气泡动效。用户默认头像（黄底墨镜笑脸 PNG）不变。自定义头像上传（PNG/JPEG/WebP 裁剪）与「恢复默认」「最近使用」逻辑不变；统一由 `builtinAvatarUrl()` 按类型给出 `data:image/gif`（助手）/ `data:image/png`（用户），CSS 兜底与 JS 回落共用同一份内置图。
- **插件页顶部新增「GitHub 点星」与「反馈 / 建议」入口**（`lib/client.js` + 新增 Host 模块 `lib/community.js`）：
  - `GET /dsh-theme-buxu/community.json`：读取仓库星数、当前账号是否已点星、凭据来源与诊断信息（插件版本 / DSH 版本 / 系统）；
  - `POST /dsh-theme-buxu/star`：点星 / 取消点星，成功后重读星数与状态；
  - `POST /dsh-theme-buxu/feedback`：以本机 GitHub 身份创建 issue，按类型自动带 `bug` / `enhancement` / `question` 标签。
  - 凭据顺序：`GH_TOKEN` / `GITHUB_TOKEN` 环境变量 → 本机 `gh auth token`；只在 Host 进程内存中使用，不下发前端、不写文件、不打印日志。所有写入型 POST 校验同源头 + 自定义头 `x-buxu-community: 1`，限制请求体 32 KB、标题 2–120 字、描述 5–6000 字、联系方式 ≤120 字；页面内反馈 15 秒冷却。
  - 无凭据降级：读星数仍可用（匿名 API，60 秒缓存）；点星降级为打开/复制作仓库链接；反馈改为生成本地 Markdown 草稿（含基础诊断），可复制或打开 GitHub 预填 issue 页面。
  - 页面细节：页头右侧 `★ 星数 / ☆ 点星 / 反馈·建议`；登录状态检查期间按钮显示「… 检查登录」并禁用，避免误判为未登录；切换侧栏页面再返回时保留草稿与展开状态；提交成功后清空表单。
- 版本 0.21.3 → 0.22.0（minor：两个用户可感知的新功能）。`package.json` 的 `files` / `check` 加入 `lib/community.js`。

### 验证

- `npm run check` 全部脚本通过（退出码 0）；`btcheck.cjs` 全部通过（283 对花括号）；既有 `yujian/host` 单测 15/15。
- Host 离线单测 33/33 通过（凭据解析与优先级、匿名/登录态读取与缓存、点星 PUT/DELETE、反馈 POST、401/403/422/超时/500 错误文案、输入长度校验、issue URL 白名单、同源头校验 `x-buxu-community` 与 `dsh-app://app`、请求体超限 413、畸形 JSON 400、反馈 15 秒冷却 429 等）。
- 动态头像真机验证（离线 Chromium harness + 真实 `lib/client.js`）：
  - 解码 GIF：`GIF89a`、256×256、40 帧、每帧 50 ms 共 2 秒、`loop=0`、各帧透明比例约 73–74%、disposal=2；首/中/尾帧可正常渲染。
  - 计算样式：所有助手头像 `background-image` 为 `data:image/gif`，用户头像仍为 `data:image/png`；尺寸 `40px`（首尾）/`18px`（中间）、`border-radius: 26%`、`contain` / `no-repeat` 不变，零报错。
  - 动画实测：间隔 450 ms 截取头像区域三次，图像字节与哈希均不同（`ANIMATED: True`）；插入 40 条助手消息 + observer 约 182 ms。
  - 既有 `avatar-check/harness.py` 全套 **ALL PASS**（首尾大小、中间大小、禁用/启用、字号增量、会话切换、空闲零 DOM 写入）。
- 社区功能真机（隔离 DSH 0.4.0-rc.2 实例 + 无头 Edge）：
  - 隔离实例真实路由 `GET /dsh-theme-buxu/community.json` 返回 `200`：`connected: true`、`credentialSource: "gh"`、`viewer.login: "buxu777"`、`repo.stars: 1`、`viewer.starred: true`。
  - UI 测试 27/27（表单校验、类型选择、提交、issue 链接、点星/取消切换、断连降级、复制提示等，写请求均由浏览器拦截模拟）；补充测试 16/16（窄屏 900px 不溢出、侧栏折叠、浅色豆沙配色可读、502/422 错误提示且保留表单、切页草稿保留、真实路由非法请求 400/403/413）；加载竞态测试 7/7（延迟 3.5 秒返回状态时按钮显示检查登录并禁用，返回后恢复）。
  - 真实 401 路径：用无效 token 调真实 GitHub API，点星/反馈均返回「GitHub 凭据无效或已过期…」提示，未崩溃、未误报成功、未写入。
- 主实例：`community.json / star / feedback` 已由 404 变为 401（新 Host 路由已加载，未登录请求被认证层拒绝）；主窗口页面需刷新/热重载后出现新入口。

### 说明

- 发布物体积：`lib/client.js` 因内联 GIF 由约 820 KB 增至约 1.07 MB（tgz 约增加 194 KB）。
- 本次未真实创建 GitHub issue 或执行点星写操作（留待用户验收时按需确认）。

## 0.21.3 — 适配 DSH 0.4.0-rc.2 的 CSS Modules 新类名：修复操作栏常显/代码块/防重影/移除按钮，并同步安装文档（2026-12-31）

### 修复

- **DSH 0.4（0.4.0-rc.1 / rc.2）把 CSS Modules 类名生成规则从 `_hash_name` 改为 `hash_name`**（如 `_9x8YkG_actions` → `_1KfHza_actions`、`_9x8YqG_language` → `_9x8YqG_language` 同形但旧匹配 `[class*='_language_']` 因尾部下划线缺失而失效）。`lib/client.js` 里依赖旧类名的规则在 0.4.0-rc.2 全部匹配不到；现已改为新旧双兼容（`:is([class*='_old_'], [class$='_new'])` 等，0.3 行为不变）：
  - **消息操作栏常显失效**：`[class*='_actions_']:is([data-clock='start'],[data-clock='end'])` 只匹配旧名，0.4 下旧消息操作栏在 `[data-actions-reveal='hover']` 中又回到 `opacity:0` 只有悬停才出现；改为匹配 `[class*='_actions_']` + `[class$='_actions']`（仍按 `data-clock` 限定，不碰按钮 hover/布局/头像），并保留 reduced-motion 下 transition:none。
  - **代码块头部样式失效**：`_language_` / `_header_` / `_actions_` / `_action_` 改为同时匹配 `[class$='_language']`、`[class$='_header']`、`[class$='_actions']`、`[class$='_action']`（`CodeCard` 的 `twcAya_header` / `twcAya_language` / `twcAya_actions` / `twcAya_action`；`code_viewer` 的 `_9x8YqG_*`），恢复语言标签字重/字距、操作按钮 hover 淡底与焦点环、间距 6px。
  - **Shimmer 重影防层失效**：旧 `[class*='_decoration_']` / `_sweep_` / `_highlight_` 改为 `[class*='_decoration']` / `[class*='_sweep']` / `[class*='_highlight']`（覆盖 `_0KdI3W_decoration` / `_sweep` / `_highlight`；`_highlight` 前后带下划线不会命中无关的 `-highlight` 类）；同时保留装饰层后代文字透明兜底。
  - **附件移除按钮类名兜底失效**：`_remove_` → `:is([class*='_remove_'], [class$='_remove'])`（`yTDIAG_remove` 等）；原有 aria-label 路径保留。
- **安装文档与 0.21.2 发布物不一致**：`README.md` 的 npm 显式版本、Release tgz 链接与更新说明仍停在 0.21.1；`market/buxu777__dsh-theme-buxu.yml` 的 tarball 也仍是 v0.21.1、英文简介缺 `(不虚质肤)`。本次同步到 0.21.3，并补上 0.21.2 / 0.21.3 的说明；`docs/RELEASE_TEMPLATE.md` 的示例版本保持不变（纯模板）。
- 版本 0.21.2 → 0.21.3（patch：仅兼容性修复 + 文档同步，无功能/配置改动）。

### 验证

- `node --check lib/client.js` exit 0；`btcheck.cjs` 全部通过（CSS 注释 133 对、花括号 282 对）；`npm run check` 6 个 `lib/` 脚本通过。
- 隔离实例（DSH 0.4.0-rc.2，`DSH_HOME=E:\DSH\_buxu_040_compat_20261228\home`，`dsh --profile web --host 127.0.0.1 --port 42941 --no-open`，无头 Edge CDP）：主题正常加载：`<html data-dsh-theme-buxu="tanjin" data-buxu-paper="on" data-buxu-glass="soft">`，style 134KB；触发器徽标 1 个，中文档位「最高」（官方 `span._9r0rkG_triggerCaption` 被隐藏、`title` 保持官方文本）；模型菜单打开后 `data-buxu-effort-slider` 存在且可读（关闭/低/高/最高），团队行为「智能体团队协作：关闭」；页面无 JS 异常、无控制台错误。
- 同一 0.4.0-rc.2 隔离页内合成 DOM 实测修复前后：新类名 `_1KfHza_actions[data-clock=end]` 位于 `[data-actions-reveal=hover]` 内，修复前 computed opacity=0，修复后=1；`twcAya_language` 字重 400→500、字距 normal→0.22px；`twcAya_actions` gap 4px→6px；`_0KdI3W_decoration` / `_0KdI3W_highlight` display none；无关的 `_nsPyG_dsh-plugin-highlight`（注意是连字符）仍为 block 未被误伤；旧类名样式行为保持。
- 离线回归（真实 `lib/client.js` + Chromium）：`verify_trigger.py`、`verify_trigger_edges.py`、`behave2.py`、`behave3.py`、`verify_zh.py`、`verify_busy_edges.py`、`verify_fallback.py`、`verify_sweep.py`、`flicker_compare.py`、`bounce_compare.py` 全 exit 0；`team_hover.py` 35/35；`avatar-check/harness.py` ALL PASS（69 项）。热重载单测 12/12；余笺/host 单测 15/15。
- 发布物核对：修复后 `npm run pack:dry` 15 文件、约 480 kB；发布后 npm 官方源 tgz 与 GitHub Release 资产逐字节一致；市场条目 tarball 更新到 v0.21.3。

## 0.21.2 — 适配 DSH 0.4.0-rc.1：engines.dsh 放宽为 >=0.3.0-alpha.1（2026-12-28）

### 修复

- **升级 DSH 0.4.0-rc.1 后插件被整包跳过、主题完全不生效**：DSH 0.4 启动新增插件兼容性预检（`dsh-app-boot` 的 `evaluatePluginCompatibility()`：读取插件 `package.json` 的 `engines.dsh`，按 `semver.satisfies(runtimeVersion, range, { includePrerelease: true })` 判定；不满足即把整个 bundle 记入 `skippedBundles` 跳过，不应用它的 `cordis.patch.yml`，也不报红窗，只在启动 stderr 打印一行 `dsh: skipping profile bundle ...`）。旧声明 `^0.3.0-alpha.1` 等价于 `>=0.3.0-alpha.1 <0.4.0-0`，不包含 `0.4.0-rc.1`，导致 `ui-theme-buxu` 行从未插入 loader，主题、头像、思考强度滑条、余笺全部不加载。将 `engines.dsh` 改为 `>=0.3.0-alpha.1`（覆盖 0.3.x 与 0.4.x，后续小版本升级不再被版本闸门误拦）。
- **DSH 0.4.0-rc.1 把模型触发器里的官方档位节点从 `_triggerEffort` 改名为 `_triggerCaption`**：`syncTriggerEffort()` 里的 `raw` 查询只认 `[class*='_triggerEffort']`，0.4 下找不到就按「无档位节点」清掉徽标 → 输入框模型按钮上的「34×8 迷你渐变条 + 中文档位（最高/高…）」消失、只剩官方英文 `High`。把 `raw` 查询与触发器重绘判定（3 处）改为同时认 `[class*='_triggerEffort'], [class*='_triggerCaption']`，0.3 行为不变；官方 `title` / `aria-label` 原样保留。
- 版本 0.21.1 → 0.21.2（patch：仅兼容性修复，无功能改动）。

### 验证

- 隔离实例复现（`DSH_HOME=E:\DSH\_buxu_040_compat_20261228\home`，`dsh --profile web --host 127.0.0.1 --port 42931 --no-open`，DSH 0.4.0-rc.1）：
  - 修复前 stderr：`dsh: skipping profile bundle "dsh-theme-buxu": Error: Plugin dsh-theme-buxu@0.21.1 is incompatible with dsh 0.4.0-rc.1: requirements {"engines.dsh":"^0.3.0-alpha.1"} ...`（整包被跳过）；
  - 修复后重启：stderr 无 skipping 行，端口 42931 正常监听；无头 Edge 打开页面后 `<html data-dsh-theme-buxu="tanjin" data-buxu-paper="on" data-buxu-glass="soft">`，`data-buxu-*` 挂载属性 261 处（effort-slider / effort-row / trigger-effort / team-switch / team-popover / avatar-edge 等），页面截图为炭金主题（金色主按钮、侧栏出现「不虚·质肤」入口）。
- 隔离实例 0.4.0-rc.1 复验（0.21.2，CDP 无头 Edge）：
  - 页面 `<html data-dsh-theme-buxu="tanjin" data-buxu-paper="on" data-buxu-glass="soft">`，主按钮背景 `rgb(212,164,58)`（#D4A43A），控制台错误/异常 0；设置页正常渲染（深色 3 套：炭金/石墨/藏青，浅色 4 套，玻璃自检「注入 ✓ · 当前 tanjin」）。
  - 模型菜单：内嵌 `data-buxu-effort-slider` 1 个（216×48，标签 关闭/低/高/最高，填充 162px）；选 DeepSeek-V4.1-Flash 后触发器徽标 `data-buxu-trigger-effort` 出现（pill 34×8、中文「高」，官方 `_triggerCaption` 被隐藏且 `title` 保持 `DeepSeek-V4.1-Flash · High`）；点「最高」后徽标变「最高」、`--buxu-effort-pos: 100%`、官方 `title` 变 `· Max`。
  - 选择器体检：`lib/client.js` 的 53 个 `[class*='...']` 依赖在 0.4.0-rc.1 存活 51 个，失效 2 个（`composerCard` / `inputCard` 是已无引用的死常量）；10 个 `[class$='...']` 后缀依赖对应类名仍在（`xxx_logoRow`、`xxx_newSession`、`xxx_header`、`viewTabs`、`tabLabel` 等）。
- 根因在 `app.asar/dsh/node_modules/@deepseek-ai/dsh-app-boot/lib/index.js`：`loadProfileDirectory()` 的 `evaluatePluginCompatibility(bundleManifest, exemptions)` 不通过即 `throw` → `skippedBundles`；`preflight()` 也把不满足的行 `disabled = true`。0.4 另提供 `compatibility.json` 精确版本豁免（`dsh plugin allow-version`），但正确做法是更新插件声明，未给本机加豁免。
- `npm run check` 6 个 `lib/` 脚本语法通过。

## 0.21.1 — 折叠回复展开时补扫对话头像（2026-12-25）

### 修复

- **折叠分组 hidden 属性变化补扫头像**：`lib/client.js` 头像扫描 effect 新增独立的 `hidden` 属性 MutationObserver（subtree + `attributeFilter: ['hidden']`），展开/收起折叠过程组后下一帧 rAF 补扫，cleanup 时断开。此前当 DSH「折叠时的回复」设为「仅最终回答」时，历史轮中间回复位于带 `hidden` 属性的折叠分组内、被 `scanDirect` 跳过（正确）；用户点开分组时官方只移除 `hidden` 属性（React motion 直接改属性，不产生 childList / characterData 变更），原 body hub 收不到通知 → 展开后的中间段落没有头像；折叠前已插入头像的行则因旧 `data-buxu-avatar-edge` 标记被清而停在默认 40px 尺寸。修复后展开自动补回头像并恢复 `first / mid / last` 标记与 18px 中间尺寸。
- 版本 0.21.0 → 0.21.1（patch：仅修复，无功能改动）。

### 验证

- `npm run check` 6 个 `lib/` 脚本语法通过。
- 离线回归（真实 `lib/client.js` + Chromium，`E:\DSH\_work\2026-12-25_avatar-check\harness.py`）69 项断言全部通过：含 hidden→展开后自动得到 `first/mid/last = 40/18/40` 且各 1 个头像、再次折叠→展开仍正确；流式逐段追加、发新消息换轮、头像尺寸 26/40/56、头像/主题开关、字号缩放、整块会话容器切换、空闲零 DOM 写入等。
- 真机（DSH 0.3.0-rc.5，`--remote-debugging-port=9333`）：5 个会话 / 904 个 flow 行 / 120 段助手正文复扫全部正常（最新轮首尾 40px、中间及历史轮 18px）；把第 52 轮一个 mid 行临时设 `hidden` → `edge` 清零，移除 `hidden` 后自动恢复 `edge=mid / 18×18 / opacity .8 / nAv=1`；空闲 2 秒 0 次 DOM 变动；展开/收起折叠过程组前后 4 段保持 40/18/18/40。详见 `E:\DSH\_work\2026-12-25_avatar-check\report.md`。

## 0.21.0 — 「热重载插件」：不关进程原地换模块（2026-12-25）

### 新增 / 改动

- **右上角弹窗加入「热重载插件」**：位于「刷新页面」与「重启应用」之间。点击先弹风险确认（实测约 3–4 秒、不关闭 DSH，可能打断正在生成的回复或工具调用），确认后 POST `/dsh-theme-buxu/hot-reload`，由 Host 调 DSH 自带 HMR 服务 `hmr.reconcileProfile()` 在当前进程内逐出改动模块并重启本插件，完成后自动刷新页面；DSH 进程 PID 不变。标题更新为「刷新、热重载或重启」，三项各带人话说明。
- **Host 半（`lib/hot-reload.js`）**：对比 `lib/` 文件快照判断改动；改动文件先做相对导入存在性 + `node --check` 语法预检，不通过返回 422 且旧版本继续运行；预检通过后经 `hmr.runExclusive(...)` 替换实例，用 globalThis 上的 Symbol 跨模块追踪当前服务实例，替换后实例 id 变化才算成功。只改了 `client.js` 返回 `refreshed`（只需刷新页面）；无改动返回 `current`；宿主模块需重启/无法比较/预检或替换失败分别返回明确的 `restart-needed` / `failed` 文案，不假装修好。`reconcileProfile()` 返回后若本插件实例没有被 release（HMR 没动它），立即返回，不空等新实例 settle 窗口（无改动时 POST 从约 2.5 秒降到约 0.5 秒）。HMR 排队超过 5 秒返回 202 `queued` 与实例 id，客户端轮询 `GET /dsh-theme-buxu/hot-reload-status` 等实例更换后刷新（最长 20 秒）。
- **安全与兼容**：写入型 POST 要求自定义请求头 `x-buxu-hot-reload: 1` 且 Origin 与 Host 同源（无 Origin 时放行，保留同源相对 fetch 的兼容）；状态路由只读 GET；两路由均沿用 webServer 默认认证准入。旧版 DSH 缺 `hmr` 服务时返回 501「不支持热重载，请用重启应用」，缺 `webServer` 时静默跳过，不影响主题其它功能。
- **打包与文档**：`package.json` 版本 0.20.0 → 0.21.0，`files` 加入 `lib/hot-reload.js`，`check` 脚本加入该文件语法检查；README 同步「刷新 / 热重载 / 重启」说明与「关于『热重载插件』」专节。

### 验证

- `npm run check` 6 个 `lib/` 脚本通过；`npm pack --dry-run` 通过（15 文件、479.8 kB）；Host 逻辑单测 12 组全部通过（快照/差异、无 HMR 501、无改动 current、仅客户端改动 refreshed、Host 改动并换实例 reloaded、未换实例 restart-needed、pending 需重启、异常映射、排队 202 与后台完成、预检拦语法错/缺失相对导入、路由方法/请求头/同源校验/销毁清理）。
- 真机端到端验证（本机 DSH 桌面版，热重载测试用 `--remote-debugging-port=9333 --force-renderer-accessibility` 启动，验证后应正常重启去掉调试参数）：
  - 修改 `lib/hot-reload.js` 后点弹窗「热重载插件」→ 确认，POST 返回 `{"ok":true,"outcome":"reloaded","instance":"1798173871879-1-a43e79"}`（旧实例 `1798173784170-1-51aa30`），耗时约 1.3 秒；DSH 主进程 28592、Host 19992、渲染 30644 等 PID 仍为 12:41:26 启动的同一批，进程未退出，证明是进程内换插件而非重启。页面随后刷新，新文案生效。
  - 无改动时直接 POST 耗时 535 ms，返回 `current`；从点确认到页面重新加载完成 3320 ms；同期普通「刷新页面」基线 2543 ms（所以文案写「约 3–4 秒」而不是「约 1 秒」；dshmarket 日志里的 0.9 秒只是 HMR 服务端耗时，不含完整页面重载）。
  - 另验证过只改 `client.js` 的自动 HMR 路径：编辑后实例 id 更换而 PID 不变；客户端热重载确认框、三项列表、错误/排队文字轮询逻辑经单测与页面截图核对。

## 0.20.0 — 思考强度内嵌滑条 + 触发器迷你预览条 + 新展示图与 npm 瘦身（2026-12-25）

### 新增 / 改动

- **思考强度条改为模型列表内嵌滑条**：旧版鼠标悬停「推理强度」行时在左侧弹出浮层；现改为模型菜单底部常驻一块「思考强度」区域（标题行「✦ 思考强度 …… 当前档名金色加粗」+ 8px 渐变细轨 + 16px 纯白圆旋钮 + 逐档中文标签 + 星尘/扫光），打开模型菜单就能直接拖、点轨道、点标签或用方向键/Home/End 切档；去掉悬停浮层与旧的「关菜单→重开→进官方子页」代理逻辑，失败时标题/滑条/标签一起回滚并显示错误文案，末档标签内收防溢出。模型列表高度上限放宽到 `min(420px, 100dvh - 96px)`；团队协作行及其悬停浮层保持不变。
- **模型触发器内的迷你渐变预览条 + 中文档位**：输入区模型按钮在模型名与展开箭头之间新增一颗 34×8 圆头小胶囊（渐变色标与主滑条同一份，随配色即时联动；填充宽度按当前档位占总档数伸缩，5 档 = 20% / 40% / 60% / 80% / 100%，最低档保留 8px 圆头）与中文档位文字（如「最高」）。官方英文档位节点只加隐藏标记、不改写文本，`title` / `aria-label` 原样保留（xdpool 读 `title + textContent` 解析 `· x0.11` 倍率不受影响）；换档、换模型、在途 pending 立即跟随，保存失败自动回滚，官方重建触发器子节点或整块 composer 后自动重挂且不重复；多触发器并存时只挂可见的那个并清理残留；无 reasoning 的模型只做中文映射不画小条，未知档名保持官方原样；关闭主题时撤掉徽标并恢复官方英文显示（`teardownTheme` 兜底）。
- **智能体团队协作行交互修复**：改为悬停/键盘聚焦时在菜单左侧弹出官方同款开关浮层（原生开关直接调官方 `agentTeams.setEnabled`，开启/关闭读官方 `agentTeam` 投影；关闭且本对话用过模型时先在面板内确认，取消/Esc 不提交）；点行不再关菜单或跳官方 detail 页。修复三处焦点问题：行点击不再抢焦点导致浮层钉住；确认/取消/Esc 隐藏面板前先把焦点交给仍可见的开关；开关在途不用原生 disabled（改 `aria-disabled` + 点击守卫），避免官方 `onBlur(relatedTarget=null)` 误关菜单。
- **展示图与 README 更新**：新增 5 张 `v2-` 界面与功能展示图（高保真场景示意图：`v2-cover-hero.png` 首屏封面含放大聊天头像与思考强度星尘渐变滑条、`v2-chat-avatars.png`、`v2-custom-avatar-crop.png`、`v2-skins-same-avatar.png`、`v2-palettes-18.png`），`screenshots.json` 改为这 5 张（封面为 `v2-cover-hero.png`）；README 首屏换新图、`## 看看它长什么样` 与 `## 对话头像` 整节重写、新增英文 Highlights，正文同步改为内嵌滑条与触发器预览条描述；剩余 3 张旧截图（06/07/08）的引用改为 `raw.githubusercontent.com` 绝对地址，保证 npm 包内也能显示。
- **npm 包瘦身与元数据**：`package.json` 的 `files` 从 14 项精简为 12 项（去掉 `screenshots/` 与 `demo.gif`，仓库里的这些文件保留不动），包体积从约 4.47 MB 降到约 0.46 MB；`description` 换成突出自定义对话头像的英文短句，`keywords` 并集去重为 21 个，新增 `check` / `pack:dry` / `prepack` 脚本与 `publishConfig.registry`（固定官方源；本机非 CI 环境无法生成 provenance 签名，故未启用 `provenance: true`）。`locale/zh.json`、`locale/en.json` 的描述同步改为内嵌滑条口径。
- **市场条目与简介**：`market/buxu777__dsh-theme-buxu.yml` 的 `description.zh`（68 字）/ `description.en`（150 字符）改为自定义头像前置的新文案（两版都落在 60～155 区间、网页 meta 不截断，中文卡片 3 行内露出完整头像卖点），`tarball` 升到 v0.20.0；随后向上游 `awesome-dsh-plugin/awesome-dsh-plugin` 提 PR 更新该条目。
- 版本 0.19.1 → 0.20.0（minor：新增内嵌滑条与触发器预览条等用户可感知功能）。

### 验证

- `node --check` 5 个 `lib/` 脚本通过；`btcheck.cjs` 模板串体检全部通过（CSS 注释/花括号配对）。
- 余笺/host 单测 15/15 pass；离线行为回归全部 exit 0：`verify_trigger.py`（英文 4 档 / 中文 5 档 / Default 回落 / pending / 失败回滚 / 换模型 / 换配色 / 主题关开 / 重建节点 / 无 reasoning / 未知档名）、`verify_trigger_edges.py`（启动即关主题再开启、自定义渐变、隐藏旧触发器、整块 composer 替换、快速换档、长模型名、无 reasoning 多模型目录）、`behave2.py`、`behave3.py`、`verify_busy_edges.py`、`verify_zh.py`、`verify_fallback.py`、`verify_sweep.py`、`flicker_compare.py`、`bounce_compare.py`、`team_hover.py`（35/35）。
- 真机（运行中的桌面 DSH，通过主题自带「重载页面」加载新代码，未重启进程、未改 asar）：触发器显示模型名 + `· x0.11` + 迷你渐变条 + 「最高」；点触发器可正常展开模型菜单（底部内嵌滑条与团队协作行都在），两次 Esc 关闭菜单后触发器仍正常；未发送聊天消息。
- `check_release.cjs --online` 通过；`npm run check` / `npm pack --dry-run` 通过（14 个打包文件）；`npm publish --registry https://registry.npmjs.org` 后核验官方源版本与 tarball；GitHub Release v0.20.0 与上游市场 PR 状态见发布记录（`E:\DSH\_work\2026-12-25_buxu-release-020\publication.md`）。

## 0.19.1 — 简介重写：好用、舒适、耐看、适合长期用（2026-12-24）

### 改动（仅文案，功能代码零改动）

- **GitHub 仓库 About 简介**：重写为「不虚 · 质肤 / Buxu Skin — 好用、舒适、耐看，为长期日常使用打磨的 DSH 主题与界面个性化插件……」，点出 18 套配色、纸纹与深色下可选柔和透视、豆包风「思考强度」浮层滑条与中文档位、可读对比下限、默认等宽数字与会话行高、换肤直接切换无过渡、设置随 DSH 持久保存、各项独立开关、主题视觉不联网无遥测。
- **npm 包简介**（`package.json` description）：换成 249 字符的英文短句，先定性「a handy, comfortable DSH theme for long-term daily use」，再列 18 套深浅配色（默认炭金）、纸纹、可选柔和玻璃、豆包风思考强度滑条、可读对比、即时切换、零遥测（≤255 字符，完整显示在 npm 列表）。
- **市场条目**（`market/buxu777__dsh-theme-buxu.yml` 的 `description.zh/en`）：中文 279 字、英文 1025 字符；把「好用、舒适、耐看 / handy, comfortable and easy on the eyes」放在句首；按三组事实展开——**好用**：思考强度浮层滑条（中文档位、拖动吸附、切档不闪不晃）、消息操作栏常显、一键回退/标记/归档/迁移工作区；**舒适**：文字对比度守住可读下限、纸纹低对比垫在文字下方、等宽数字/中西文混合字体/会话行高默认开启、换肤无过渡动画、星尘扫光/条材质/玻璃/头像/余笺各有开关；**长期用**：设置随 DSH 持久保存、18 套配色可换、最多 6 套自定义配色、主题视觉不联网无遥测。tarball 指向 v0.19.1。
- **README**：首句与首段改为「好用、舒适、耐看——给 DeepSeek Harness 换一身能长期用下去的皮」，在「为什么装它」最前新增一条「好用、舒适、适合长期用」（以功能事实对应三个词）；安装段的版本引用更新到 0.19.1。
- **`locale/zh.json` / `locale/en.json` 的 meta.description**：同步为同一主线的短简介。
- 市场提交规则要求「只说功能，不带营销词 / 不夸大」：以上每个形容都锚定到可核对的功能（可读下限、默认开启、独立开关、持久化、无遥测），未使用「最好/最强/第一/极致」等词，未改数字与 API 名称。

### 验证

- `node --check`（`lib/*.js`）、YAML 解析、`package.json` / `locale/*.json` JSON 解析通过。
- `check_release.cjs --online`：PASS 16 / WARN 0 / FAIL 0（版本 0.19.1 未被 npm 占用、无旧 tag、README 与 market tarball 均为 0.19.1）。
- `node --test` 余笺/host 单测 15/15；`btcheck.cjs` 全部通过。
- 功能代码与 0.19.0 完全一致（`lib/` 未改），无需重跑行为 harness；`git diff --stat` 只含 `package.json`、`README.md`、`CHANGELOG.md`、`market/buxu777__dsh-theme-buxu.yml`、`locale/zh.json`、`locale/en.json`。

## 0.19.0 — 推理强度条对齐豆包「思考强度」 + 任务条三态分段（2026-12-24）

### 新增 / 改动

- **模型菜单「思考强度」浮层滑条（对齐豆包）**：打开模型菜单时自动展开模型列表（不再停在「模型 / 推理等级」根页），在列表底部追加「智能体团队协作 ……」与「推理强度 …… 当前档 ›」两行；鼠标悬停或键盘聚焦「推理强度」行时，菜单左侧弹出 252px 圆角浮层：标题行「思考强度 …… 当前档（金色加粗）」、8px 推荐渐变细轨（炭金默认 Codex 蓝紫）、16px 纯白圆旋钮（可探出轨道两端）、轨道下方逐档文字标签（当前档金色加粗，可点击直接切档）。鼠标移入浮层保持展开，移开约 0.25s 收起；点「推理强度」行重开官方「推理等级」子页，点「智能体团队协作」行进入官方 detail 页，原根页「推理等级」行与 Esc 返回照旧。档位与个数取官方 `reasoning.efforts[]`（3/4/5 档自适应），显示文案统一中文（Off/Low/Medium/High/Max/Default → 关闭/低/中/高/最高/默认，xhigh→极高、auto→自动，未知原名保留）；提交仍走官方 `effort.id`，降级点官方 radio 时按原始 `name` 匹配。
- **拖动与提交稳态（不闪不动）**：位置按档位槽均分（最低档也有一小段填充），拖动吸附槽位，松手经官方 `directory.select` 提交；提交期间锁定目标档并优先读官方 `directory.store` 的 current/pending（catalog 刷新保留旧值兜底），不会先回弹再跳回；Esc 不再被滑条吞掉。走官方 select 期间官方会让模型行 disabled 变暗、把 ✓ 换转圈、在顶部插入「正在刷新模型列表…」把列表顶下去再弹回——插件在该时段给菜单挂 `data-buxu-effort-busy`，只压平这三处过渡外观（状态行不占位、行字保持原色、同格 mask 补静态 ✓），不动官方状态机、键盘焦点与可访问性属性，首次加载/切换模型/报错提示照常显示。
- **推理条星尘与扫光（照豆包重建）**：星尘改为 22 颗 1~2px 从轨道下缘上浮 24px 并左右微摆（1.0~1.99s、负延迟错开，仅第 2 档起显示）；扫光 38% 宽、1.7s 自填充左侧滑到右侧，仅第 3 档及以上运行；扫光动画改 `margin-left`（旧版动画改 `left` 却被静态 `left:-45% !important` 锁死，动画在跑但画面停在填充外）；拖动只写 CSS 变量与两个属性，不逐帧改样式、不重建 DOM，关闭开关后星尘/扫光 `paused` 且透明。「推理条材质与刻度」开关（默认关）改为顶部 45% 白色高光 + 轨道下方每档 2px 小圆点，静态不依赖动画。不按 `prefers-reduced-motion` 隐藏动效（本机关闭系统动画后 Chromium 恒报 reduce），归显式开关管。
- **任务条进度语义修正**：旧版按「已完成数 / 总数」显示百分比——进行中完全不计入，`1 进行中 · 4 待处理` 恒为 0%，整批任务标完成才跳到 80%/100%，观感像 0% 直接到 100%。现改为：底部进度条按官方三态计数每项一格（已完成 = 用户强调色实心、进行中 = 强调色 42% 淡染、待处理 = 灰轨，格间细缝），标题后缀只写真实完成数「已完成 0/5 → 4/5 → 5/5」（官方 8 语言词表：中/英/日/西/法/德/俄/葡），解析不出状态词时不写；顺带修同文案下进度 span 被重建后后缀属性丢失不再补写的问题（每次 apply 核对 span 自身属性），稳态仍零写入。

### 验证

- `node --check lib/client.js`、`node --check lib/index.js` 退出码 0；`btcheck.cjs` 模板串体检全部通过；`node --test` 余笺/host 单测 15/15。
- 任务条离线 harness（真实官方 `TodoPanel` DOM/类名/CSS + 插件产物）覆盖上轮真实日志状态序列（1 进行中+4 待处理 → 4 已完成+1 进行中 → 5 已完成）：旧版 `0% → 80% → 100%`，新版 `已完成 0/5 → 4/5 → 5/5`，分段条 5 格依次淡金 → 4 实心金 + 1 淡金 → 5 实心金；另测多状态、完成→返工、中/英/日/西/法/德/俄/葡文案、异常文本不覆盖、展开/收起、节点替换后属性补写、卸载重挂。
- 既有推理条/模型列表回归脚本 9 个（`behave2.py`、`behave3.py`、`behave.py`、`bounce_compare.py`、`verify_sweep.py`、`flicker_compare.py`、`verify_zh.py`、`verify_busy_edges.py`、`verify_fallback.py`）退出码均为 0；`extract_css.cjs` 重新生成 `prod.css`。

### 说明

- `lib/index.js` 仅更新 `effortParticles` / `effortParticleFx` 字段注释，字段名、默认值与 schema 未变；无新增配置项。
- `assets/icon-180.png`、`screenshots/`、`demo.gif`、用户头像未变；`screenshots.json` 未改。

## 0.18.4 — 修复复制按钮悬停闪动 + 消息操作栏常显（2026-12-23）

### 修复

- **消息操作栏复制按钮悬停闪动**：主题在用户消息行内给 `[class*='bubble']` 加 `position: relative !important` 用于头像定位；这条通配规则同时命中了 DSH 官方 `Tooltip` 的浮层（编译后类名 `eHXGia_bubble`，在复制按钮 hover 时以 `position: fixed` 插入同一行，且未使用 portal）。插入前被改回 relative 的浮层占位导致整行内容左右跳位、离开即消失 → 用户看到按钮不停闪。修复：该规则排除官方 Tooltip（`:not([role='tooltip']):not([data-side])`）；不改头像设置、不改官方 UI、不改消息气泡样式。两张用户截图逐像素差异只在操作栏 x=860–985,y=229–256，证实是 Tooltip 插入导致的布局位移而非 hover 的 background 过渡。
- **消息操作栏常显**：用户反馈「复制按钮这块，鼠标悬停上去才显示，要修一下」。DSH 官方默认对旧消息操作栏（`[data-actions-reveal='hover']`、`:has(~ :is([data-chat-flow-kind='user'…])) ._actions_`）设 `opacity:0` 仅悬停显示。主题只加 `opacity: 1 !important`（选择器按 `data-clock='start'/'end'` 限定到官方 `MessageIconActions` 操作栏，不碰 Tooltip/按钮 hover/布局/头像）；悬停时按钮背景仍由官方 `._action:hover` 正常显示，工具提示仍通过已修复的 `eHXGia_bubble` 定位规则正常弹出。

## 0.18.3 — 用户头像全配色统一 / 默认炭金排深色组第一（2026-12-22）

### 改动

- **用户内置头像改为全配色统一一张**：用用户提供的新图（黄底、黑色墨镜 + 微笑，原图 1088×1087 JPEG）居中裁方 → Lanczos 缩成 128×128 RGB PNG（18,945 bytes，内嵌 base64 25,260 字符），存为 `BUILTIN_AVATAR_USER`；深色 7 套、浅色 11 套、自定义配色全部共用这一张，不再随皮肤换底色或换图（此前 18 套内置配色各有一张 `AVATAR_SUN_*`，约 91 KB base64）。删除这 18 个常量与 `AVATAR_BY_PALETTE`、`userAvatarForPalette()`；`currentPaletteId()` 保留（徽标等仍在用）。`builtinAvatar('user')` 直接返回该常量；CSS `[data-tn-avatar='user']` 与 JS 回落（恢复默认 / 新节点插入 / 未上传自定义头像）读同一数据源。助手头像（鲸鱼）与用户上传自定义头像的逻辑不变。
- 切配色时不再调用 `applyAvatarOverrides('user')`：头像内容哈希指纹不再随配色变化，节点上的图仍正确，省掉一次全量遍历（`lib/client.js` 的 `applyThemeTokens` 内）。
- **默认皮肤炭金、且在深色组排第一**：`paletteOrder()` 的 `preferred` 把 `tanjin` 移到 `slate2` 之前。深色组顺序变为：炭金、石墨、绯夜、墨绿、藏青、夜紫、橄榄；浅色 11 套顺序不变。设置页「整体配色」与头部换肤弹窗都按这个顺序分组渲染（两组都以深色组在上），炭金成为深色第一张。`lib/index.js` 的 `PALETTE_IDS` 同步重排（同文件注释一并更新）。
- `DEFAULT_PALETTE_ID = 'tanjin'`、schema `.default('tanjin')`、「恢复全部默认」均保持炭金；另把 `paletteForScheme('dark')` 改为优先返回默认配色（炭金），此前它返回 `PALETTES` 注册表第一套深色（石墨）。已显式保存了其他 `palette` 的用户配置不受影响。
- 文档与元数据同步：README（首段、换肤要点、配色顺序说明、自定义配色、对话头像、扩展须知）、`lib/index.js` 注释、`locale/zh.json`、`locale/en.json`、`package.json` 的 description、`market/buxu777__dsh-theme-buxu.yml` 的 zh/en 简介（写明全配色统一头像与默认炭金深色组第一）。

### 验证

- `node --check lib/client.js`、`node --check lib/index.js` 退出码 0；`btcheck.cjs` 全部通过（CSS 花括号 221 对）。
- 离线加载 `lib/client.js` 工厂并取内部函数实测：`paletteOrder()` 深色 = `[tanjin, slate2, scarletnight, mossnight, cangqing, nightviolet, olive]`、首项 `tanjin`；`DEFAULT_PALETTE_ID='tanjin'`；`DEFAULTS_FOR_UI().palette='tanjin'`；`paletteForScheme('dark').id='tanjin'`、`('light').id='cloud2'`；`builtinAvatar('user') === BUILTIN_AVATAR_USER`、`builtinAvatar('assistant') === BUILTIN_AVATAR_ASSISTANT`；`readAvatar('user')` 默认 `null`。
- 内嵌用户头像解码为 128×128 PNG，与原图视觉一致（黄底墨镜笑脸、无旧配色底色）。

### 说明

- 本次不改市场截图（`screenshots/` 仍为 0.18.2 的 8 张，其中旧截图中出现的用户头像为旧版配色底色，属历史画面）；不改助手头像、不改 `assets/icon-180.png`（插件图标仍是同款黄底墨镜笑脸，180×180）。
- 市场 PR #25550（仍 OPEN）追加提交更新 tarball 与简介；截图链路不变。

## 0.18.2 — 市场介绍与截图：蓝调「欢迎使用」进场图放第 2 张（2026-12-22）

### 改动

- **插件介绍（awesome-dsh-plugin 的 `description.zh` / `en`）重写**：中文版先讲「不虚 · 质肤」是什么、18 套配色与跟随配色的推理条 / 纸纹 / 透视玻璃 / 头像，再讲窗口标题栏的「余笺」余额小笺；英文版同步。去掉营销腔，只写功能与事实，两个语言版本一句话对齐。
- **截图顺序调整**：`screenshots.json`（awesome-dsh-plugin 与 dsh-market 读的就是它，按数组顺序取前三张展示在卡片上）第 2 位改为用户提供的「欢迎使用 不虚·质肤」实拍：蓝调开场海报、墨镜笑脸头像与开场对话（672×376 PNG，`screenshots/02-welcome-intro.png`，原图未改像素、仅复制）。原第 2 张「石墨设置页」顺延为第 3 张，其后顺延；为保持 8 张上限，移除最弱的「对话头像设置小图」（`05-settings-avatars.png`，358×255），现在共 8 张：01 三套配色 → 02 欢迎图 → 03 石墨设置页 → 04 推理条配色 → 05 推理等级菜单 → 06 炭金对话 → 07 余笺收起 → 08 余笺展开。
- **README**：首屏三配色图后加入欢迎图；其余截图引用文件名按新顺序同步（`03/04/05-…`）；安装段版本号换成 0.18.2；`files` 白名单已含 `screenshots`，随 npm/Release 包发布。
- 版本号 0.18.1 → 0.18.2；不改运行代码。

### 说明

- 第 1 张图为旧版三配色拼图（1600×930），暂未重绘；「放在第二张」通过 `screenshots.json` 顺序实现，不改动 01 文件。
- 市场侧生效链路：推 `main` 后 awesome-dsh-plugin 的 build-site 会在推送构建 / 次日 cron 中运行 `probe-screenshots.mjs` 重新解析本仓库 `screenshots.json`，写入 catalog 的 `screenshots`（带内容版本号 `?v=`）；`description` 仍由 `data/plugins/buxu777__dsh-theme-buxu.yml` 提供，需要提 PR。本机 dshmarket 下次打开/刷新时拉 npm 上的 `dsh-plugin-catalog` 新版本后生效。

## 0.18.1 — 新插件图标 / 市场卡片头像：墨镜笑脸（2026-12-21）

### 改动

- **插件图标换成用户提供的墨镜笑脸图**（原图 1088×1087 JPEG，黄底 + 黑色墨镜 + 微笑）：以脸部为中心裁 880×880 → 180×180 圆角 PNG（圆角 40/180，透明四角，约 42 KB），替换 `assets/icon-180.png` 与 `icon.svg`；`package.json` 的 `./icon` 导出改为 `./assets/icon-180.png`，`files` 去掉 `icon.svg`，并删除旧的六色条 `icon.svg`。
- 这张图标同时用于：DSH 已安装插件列表的「不虚 · 质肤」行图标、插件详情页；awesome-dsh-plugin 市场条目的 `icon`（`raw.githubusercontent.com/.../main/assets/icon-180.png`）。DSH 市场的卡片头像位优先显示条目 `icon`，所以本机市场里 `buxu777` 那一行同样会显示它；其它只显示 GitHub 账号头像的地方（GitHub 主页、评论等）不受影响，要统一请到 GitHub 个人设置里上传。
- 版本号 0.18.0 → 0.18.1；不改运行代码。

## 0.18.0 — 标题栏「余笺」+ 金色钱袋图标（2026-12-21）

### 新增

- **标题栏「余笺」**：Windows 桌面标题栏右侧（窗口按钮左边）的一枚余额小笺。收起态是「余」印 + `余额 ¥xx.xx` + `今日 ≈ ¥x.xx` + `● 峰期 / 谷期`，没有外框；hover / 展开才浮出墨底与笔锋下划线。点开是带纸纹、印章水印和「不虚 · 质肤」落款的明细笺：充值 / 赠金拆分、今日用度估算（请求数、缓存命中 / 未命中 / 输出 tokens）、可展开的按模型明细、24 小时峰谷尺（当前指针 + 下次切换 + 倒计时）、刷新 / 用量明细 / 去充值。只挂 Windows `shell.overlay`，浏览器 / macOS 不显示；18 套配色与深浅自动适配。
- **Host 只读路由** `GET / POST /dsh-theme-buxu/yujian.json`：只读账号钱包（与「设置 → 账户」同源），以及 Host-only 平台会话读取的当天全账号用量；按小时桶的北京时间档位与官方人民币价目表估算，未知模型标 `≥` 并列出未计入模型。未登录时用 `DEEPSEEK_API_KEY` 的 `/user/balance` 回退；凭据只在 Host，响应只含清洗后的数字、公开日历和官方充 / 用量链接。沿用 `webServer` 默认认证准入；60 秒缓存（POST 强制刷新），失败保留上次读数并标 stale，跨日不沿用昨日用度。
- **峰谷口径**：北京时间周一至周五 09:00–12:00、14:00–18:00 为峰期；周末与法定节假日全天谷期（调休上班的周末仍按周末谷价）。节假日内置 2026（33 天）与 2027（29 天）国务院办公厅放假日期。
- **设置页**：新增第 6 分区「标题栏 · 余笺」总开关（`yujianEnabled`，默认 `true`）与图标四选（`yujianIcon`，默认 `bag`）；「高级」顺延为 7；「恢复全部默认」同步重置余笺开关与图标。
- **新文件**：`lib/yujian.js`（纯逻辑：北京日历 / 价目 / 用量折叠 / 钱包归一）、`lib/yujian-host.js`（路由、缓存、失败降级）；`package.json` 的 `files` 已收进这两个文件。`lib/index.js` 新增 `yujianEnabled` / `yujianIcon` 字段并在 `apply` 里用 `ctx.inject(['webServer', 'deepseekAccount'])` 可选挂载。

### 审阅后修复（独立 UI/UX 审阅）

- **浅色对比度**：DSH 的 `--dsw-alias-state-warn-primary` 在云白标题栏 / 浅纸面上只有约 1.8:1，峰期橙字几乎看不清。改为自定分档色：深色主题峰 `#F8B975` / 谷 `#62E393`（炭金纸面约 4.9 / 5.2:1，橄榄底也 ≥4.5:1）；浅色主题峰 `#9C4A08` / 谷 `#17653E`（云白标题栏约 4.8 / 5.5:1，浅纸面约 5.3 / 6.1:1）。已用 Python 按 sRGB 相对亮度逐色核算并实拍确认。
- **stale 时间**：Host 原先每次刷新都写 `fetchedAt: Date.now()`，全失败沿用旧读数时界面却标「上次成功」——时间其实是失败的时刻。现在单独维护 `lastSuccessAt`，只有至少一路取到新数据才更新；全失败沿用旧值，首读全失败则为 `null`（界面显示「尚未取得数据」）。补了两条 Host 测试。
- **失败/降级提示**：收起态徽标由「仅 stale」放宽为「stale 或存在任何 issue」：首读全失败、只有一路失败也显示 `!` 与说明；未登录且无旧值时不再显示「上次成功 --」。
- **小字号可读性**：峰谷倒计时 10 → 10.5px、数字字重 500；副标题 / 标签 / 轴刻度 9 → 9.5px；脚注 9.5 → 10px；峰谷规则文案收到 10px 以防窄一点时折成两行；金额按分向下取整后与 DSH 官方「账户」页一致（实测同为 ¥10.56 / ¥7.83）。

### 设计决定

- 视觉完全按「不虚 · 质肤」的纸笺 / 钤印语言自绘，不套第三方插件的药丸框与 `.dsbt-*` 结构：无边框落款式胶囊 + 余字印 + 笔锋下划线 + 纸纹 / 印章水印明细卡 + 带刻度的峰谷尺。
- **余额按分向下取整**（不舍入），与 DSH「设置 → 账户」的 `formatBalance`（Big.roundDown）一致，避免小笺比官方页多显示一分。实测官方 ¥10.85 / 小笺 ¥10.86 的差异来自四舍五入；改后两边同为 ¥10.56 / ¥10.56。
- 浅色配色的链接色用 `--buxu-user-accent`，不用 `--buxu-user-accent-text`（浅色主题下后者是白色，在浅色纸面上几乎看不见）。
- 数据口径与平台用量端点借鉴了社区插件 `dsh-plugin-balance-titlebar`（MIT，online0618）与 DeepSeek 官方定价页；实现、字段与界面均为本插件自有。

### 验证

- `node --test yujian.test.mjs host.test.mjs`：**15/15 通过**。其中 `yujian.test.mjs` 11 项（2026–2027 节假日、时辰边界、跨周末 / 假期 / 跨年下一界点、价目、用量折叠、未知模型 partial、钱包归一、负余额）；`host.test.mjs` 4 项（账号余额 + 用量 + 链接；账号登出回退 API Key；失败保留上次读数并 stale 且 `fetchedAt` 保持上次成功时刻；首读全失败 `fetchedAt=null`；405；链接白名单；响应无 token / api_key 泄漏）。
- `node --check`：`lib/client.js`、`lib/index.js`、`lib/yujian.js`、`lib/yujian-host.js` 均 0；`_btcheck.cjs` 全过；`YJ_CSS` 120 对花括号、无插值 / 反引号；`keys.cjs` 38==38、无缺无多。
- 真机（DSH 0.3.0-rc.4，Windows desktop，1282×821）：标题栏小笺出现并读到实时余额 / 今日用度 / 峰期；点击展开、按模型明细展开、刷新（读账中 → 时间更新）、Esc 关闭、点外关闭；设置页开关关→小笺消失、开→恢复；临时切云白（浅色）实拍核对后切回炭金；与「设置 → 账户」余额一致（同显 ¥10.56 / ¥7.83）。临时把客户端路由指到不存在路径，实拍失败态：`--`、未更新、原因说明均出现，随后改回正常。
- 独立 UI/UX 审阅结论：**可交付、无阻断**；提出的对比度与 stale 时间两处「应修」已在本轮修完并复测。

### 图标调整：金色钱袋（2026-12-21，用户选图）

- **默认图标改为用户提供的「金色钱袋」**：原图 592×677 RGBA、自带透明底；裁掉透明边后按 96px 高 Lanczos 重采样（约 13 KB），以 data URI 内嵌于 `lib/client.js`（`YJ_BAG_SRC`），不依赖外部文件。收起态 17×17 槽位、明细卡标题 28×28、设置页图标按钮 22px 共用同一张图；保留原色（暖金 + 墨线）并加很轻的投影。
- **图标四选**：设置页「标题栏 · 余笺」新增 `yujianIcon`（`bag` 默认 / `coins` 金币 / `line` 线描钱袋 / `seal` 原版余印），徽章、明细卡、设置页按钮同步换图。`coins` 取自 Phosphor Icons `coins-fill`，`line` 取自 Tabler Icons `moneybag`（均 MIT，仅内嵌两条 path，已在代码注释注明出处与许可）；符号类图标走 `--buxu-user-accent`，浅色主题自动向黑混 28%（已按 18 套配色核算对比度，最差仍 ≥4.9:1）。
- 排查过程：全网搜了一圈（Tabler / Phosphor / Remix / Lucide / MingCute 等）做成同屏对比表（`_work/2026-12-21_yujian-icon/contact-sheet.png`），结论是彩色钱袋最直观、最有「余额」辨识度；线性钱袋最克制，适合低存在感。默认按用户选择用钱袋，另三款留作设置项。
- 修复：图标 `<img>` 类名一度写成 `buxu-yj-ic-bag` 而没有对应 CSS，导致图片按原始 83×96 显示、按钮被挤出标题栏 → 改为 `buxu-yj-ic-img` 后恢复 17×17。
- 复测：设置页四种图标逐一点选（金币 → 线描钱袋 → 金色钱袋），标题栏与明细卡同步换图并持久化；钱袋图在炭金、云白两种配色下均实拍确认；切回炭金、`yujianIcon: bag`。

## 0.17.5 — 演示动图 + 市场介绍改版（2026-12-19）

### 新增

- `demo.gif`（960×540，约 6 秒循环）：炭金 → 石墨 → 云白 三配色交叉淡入 + Codex 蓝紫推理条星尘流动演示；README 首屏 Hero 图之前展示，不进入插件运行路径（仅随包分发）。

### 文档 / 分发

- README 重排为「一句话定位 → 为什么装它 → 看看它长什么样 → 换肤 / 推理强度条 / 对话头像 / 会话工具 / 设置页 → 安装…」；6 张真实窗口截图替换旧 3 张（含炭金/石墨/云白三配色对比 Hero、设置页、17 渐变、菜单滑块特写、头像区、对话回退按钮）。
- `market/buxu777__dsh-theme-buxu.yml` 简介同步改写（中英），与上游 awesome-dsh-plugin 条目内容对齐。
- `screenshots.json` 更新为 6 张新图；`package.json` 的 `files` 增加 `demo.gif`。

## 0.17.4 — 星尘粒子流速整体放慢 15%（2026-12-18）

用户：「粒子的流速可以比现在慢一点点」。

### 改动

- 新增 `EFFORT_FX_SPEED_SCALE = 0.85`：`effortFxSpeedFor(pct)` 的速度曲线整条 ×0.85。
- `EFFORT_FX_MAX_RATE` 2 → 1.7（即 2× → 1.7×）；低档保底仍为 `EFFORT_FX_MIN_RATE = 0.55`，但实际生效区间变为 0.55×（≤33.3%）~ 1.7×（100%），中间 2/3 档 0.85×。
- 仍是只改 `Animation.playbackRate`，不改 duration/delay → 拖动仍不会让粒子回退；能量/可见性阈值、星尘数量、颜色皆未动；扫光（.buxu-fx-sweep，3.2s）单独一条 CSS 动画，不在本次调整范围。
- 速度对照：档位 0/33% → 0.55×（不变下限）；55% → 0.55×；67% → 0.85×（原 1.0×）；85% → 1.32×（原 1.55×）；100% → 1.7×（原 2.0×）。

### 文档与测试

- `test_fx.cjs` 速度断言更新：66.7% → 0.85×、100% → 1.7×，并新增 33.3% 下限保持 0.55× 检查；全部 PASS。
- README「星尘粒子动效」速度区间更新为 0.55×~1.7×（整条 ×0.85），并顺手把扫光宽度更正为 38%（0.17.2 实际值，原文仍写 45%）。

### 验证

- `node --check` 三文件 0；keys 36==36；consistency 0；render 449 无异常；test_fx ALL PASS；custom 0；glass 58/58；avatar 8/8；package.json 0.17.4。

## 0.17.3 — Codex 蓝紫渐变 + 星尘跟随渐变取色（2026-12-18）

用户选中「整条改成 Codex 蓝→紫渐变」：预置新增 `codex`，炭金默认从 `inferno`（橙）切到 `codex`（蓝紫），星尘颜色不再固定暖白、改由当前渐变色自动推导。

### 新增预置 `codex`（Codex 蓝紫）

- 色标按用户 Codex 参考图逐点采样后拟合：`#3D82F2 0%, #6A6FEA 34%, #9367E0 67%, #A351E6 100%`（起点亮蓝 → 34% 蓝紫 → 67% 紫 → 满档亮紫，与参考图 0%/34%/67%/100% 采样 #2F74EA/#5268D6/#A574CB/#904FDD 同相）。
- 位于 EFFORT_GRADIENTS 首位（设置页预设卡第一张）；`lib/index.js` 的 `EFFORT_GRADIENT_IDS` 白名单同步加入 `codex`（17 个内置 + custom，防 Host schema 拒收）。
- `tanjin`（质肤·炭金，默认配色）的推荐 `effort` 从 `inferno` → `codex`；其余 17 套配色推荐值不变。

### 老配置迁移：无 effortUserSet 的旧默认 inferno 不锁死

- `migrateLegacyEffortOwnership`：配置里没有 `effortUserSet` 标记、值仍是旧炭金默认 `inferno` 时返回 null（视为「跟随配色」，随新推荐切换成 codex）；显式 `effortUserSet: true` 或其它值一律不动。用户手动选过烈焰且已标记的配置保持烈焰。
- 说明：用户当前 profile 的 `cordis.patch.yml` 未写 effortUserSet，若 Host 现场快照仍带 inferno 且字段缺失，迁移逻辑会把它判为跟随 → 自动变蓝紫；若旧快照已带 effortUserSet=true 则需在设置页手动点「Codex 蓝紫」。

### 星尘/光晕颜色跟随渐变

- `effortGradientCss` 计算 `fxTint`：取当前渐变色标首尾两色的中点，混白 62% 得星点色 `--buxu-fx-dot`，中点原色得光晕 `--buxu-fx-glow`（alpha .62）；无有效色标时为 null → 回落到基础 CSS 的暖白。
- `.buxu-fx-dot` 的 background/box-shadow 改用这两个变量：Codex 蓝紫条 → `#C9C6F8` 冷白星点 + `rgba(112,106,236,.62)` 蓝紫光晕；余烬/烈焰橙条 → `#F0D1C0` 暖白 + 橙光晕；紫焰 → `#D5CDE6` + 紫光晕。
- 星云辉光与扫光保持柔白，不改色。

### 验证

- `node --check` 三文件 exit 0；keys 36==36；consistency：gradients client 18 == index 18，sameSet true；render 446 无异常；test_fx ALL PASS；glass 58/58；avatar 8/8；custom exit 0。
- 离线 headless Edge 预览（Codex 蓝紫渐变 + 实际 tint 变量）：8%/35% 无星、55% 起星尘、100% 为冷白星尘 + 满弧白旋钮，颜色与参考图同相。

## 0.17.2 — 推理条旋钮完整圆 + 刻度内缩 + 星尘柔化（2026-12-18）

用户截图反馈 0.17.1 的 Max 档「还是不太好看」：旋钮在最右端被轨道 overflow 裁成半圆（白半圆贴边），星尘点太大太亮像噪点。本版针对这三点。

### 旋钮不再被轨道裁切

- 根因：`[data-buxu-effort-track]` 是 18px 高、`overflow:hidden`、左右各 1px 边框；内高仅 16px，而旋钮 20px 且 `left: var(--buxu-effort-pos)` 在 100% 时圆心落在轨道右边界上，右半圆被裁掉 → 看起来像「白半圆 + 一条竖边」。
- 修法：旋钮改成 16px（= 轨道内高 18−2），`left: clamp(8px, var(--buxu-effort-pos), calc(100% - 8px))`：0%/100% 时圆心内缩 8px，圆始终完整落在圆角轨道内。投影改为 `0 1px 3px rgba(0,0,0,.38)` + 轻微内阴影；hover 只略加深投影。
- 刻度点同样内缩 `clamp(8px, var(--buxu-tick-pos), calc(100% - 8px))`，与旋钮圆心一致；端点刻度不再被裁。

### 刻度/星尘更轻

- 刻度：3px → **2px** 圆点，不透明度 0.9 → 0.85，投影 2px → 1.5px，未激活色 0.62 → 0.55 白；激活纯白。「材质与刻度」开关块同步为 2px。
- 星尘：22 颗点的 `width/height` 3px → **2px**，颜色纯白 → 暖白 `#FFF6E4`，光晕 `rgba(255,214,150,.65)`，每颗按哈希系数 `calc(.30 + .55*var(--b))` 调不透明度和 `.75~1.25` 缩放，不再整片刺眼白点。
- 星云辉光与扫光的白度/宽度同步下调（glow 0.10/0.34 → 0.07/0.24 暖白；sweep 宽 45% → 38%、峰值 0.42 → 0.26、透明度 `.25 + energy*.5`），只在高能量柔亮，不再抢渐变本身。

### 验证

- `node --check` 三文件 exit 0；keys 36==36；consistency；render 446 无异常；custom；glass 58/58；avatar 8/8；test_fx ALL PASS。
- headless Edge 离线预览（含 8%/35%/55%/67%/85%/100% 六档）确认：100% 档旋钮为完整白圆、0% 端点带圆角；星尘/刻度为 2px 暖白/白点；无半圆裁切。

## 0.17.1 — 推理条刻度改圆点 + 旋钮去黑边（2026-12-18）

用户对照 Codex 截图反馈：刻度竖线在深色菜单里像分割线、旋钮右侧「黑头」难看。0.17.0 发布后的视觉修正。

### 刻度：1px 贯通竖线 → 3px 小圆点

- 基础样式 `[data-buxu-effort-tick]`：4px 灰点 → 3px 半透明白点（rgba(255,255,255,0.62)）+ 0 0 2px 深色投影；激活档位变纯白 #FFFFFF。
- 「材质与刻度」开关（effortParticles）里的强化块同步改：不再用 `height:100%; width:1px; border-radius:0` 的竖线，改为 3px 圆点 + `transform: translate(-50%,-50%)`；深色主题下不再替换成 24% 白线。
- 档位仍是 4 个点均分（由 refreshTicks 按真实档位数生成），当前档位点更亮。

### 旋钮：去掉 2px 黑描边与中心竖线标记

- 基础 `[data-buxu-effort-knob]`：`border: 2px solid rgba(0,0,0,.42)` 删除，改成纯白实心圆 + `0 2px 6px rgba(0,0,0,.42)` 柔和投影；hover 投影略放大。
- 删除 `[data-buxu-effort-knob]::after` 中心竖线标记（原 2026-12-08 用来表达“正压在刻度上”，视觉上像黑头）；现在由「圆点变亮 + 位置」表达档位。
- 删除不再使用的 `knobMark` 常量与 `--buxu-effort-knob-mark` CSS 变量。
- 激活档位的 `--buxu-effort-on-fg` 变量仍保留（用于刻度/knob 填充的对比计算）。

### 验证

- `node --check` 三文件 exit 0；keys 36==36；consistency、render(446)、custom、glass 58/58、avatar 8/8、test_fx ALL PASS 全 exit 0。
- 离线 headless Edge 预览确认：刻度只见小圆点，旋钮为白圆带柔影、无黑边无中心线。
- 未在 DSH 真机菜单内验证。

## 0.17.0 — 推理等级强度条：Codex 风格星尘粒子动效（2026-12-18）

### 新功能：星尘粒子动效（effortParticleFx，默认开）

- 模型菜单「推理等级」滑条的填充区内新增 22 颗星尘粒子（3px 圆点 + 柔和光晕）：CSS `transform` / `opacity` 动画全部走合成层，不触发布局重排；DOM 在 `buildSlider` 一次性 `innerHTML` 生成，之后只改属性与 `Animation.playbackRate`，无逐帧样式写入。
- 能量随档位：`effortFxEnergyFor(pct)`：≤1/3 为 0（隐藏）、2/3 约 0.5、满档 1；`effortFxSpeedFor(pct)`：0.55× ~ 2×，按位置线性变化；只改 `playbackRate`、duration/delay 不变，来回拖动不会让粒子回退。
- 相位用黄金比低差异序列（`(i+1)×φ % 1`），高度用确定性哈希槽位并与相位排名解耦（实测高度-相位相关系数 -0.11），每颗亮度/大小由哈希决定。
- 星云辉光 + 45% 宽扫光随能量渐显；扫光只在能量 ≥ 0.15 且开关打开时运行。
- 粒子层挂在填充区（`[data-buxu-effort-fill]`）内部、随填充宽度裁切：填充越短可见星越少，不会跑到未填充段。
- 开关：设置页「推理强度条配色 → 星尘粒子动效」，与「推理条材质与刻度」独立；默认开。关闭后动画 `paused`、`opacity: 0`，无开销。
- `prefers-reduced-motion: reduce` 时隐藏扫光、保留星尘（与参考实现一致；开关本身默认开，用户可关闭）。
- 新增 schema 字段 `effortParticleFx`（boolean，default true），`DEFAULTS_FOR_UI` 同步（36 个键），`themeInputSignature` 与 `applyLocalVisualPatch` 的 VISUAL 白名单已加入该字段（开关无需 Host 重载即可即时生效）。

### 文件变化

- `lib/client.js`：新增 `effortFxHash01` / `effortFxStarLayout` / `effortFxStarDelay` / `effortFxEnergyFor` / `effortFxSpeedFor` / `EFFORT_FX_STAR_MARKUP` / `effortFxSvgCss`；`buildCss` 追加 `effortFxSvgCss()`；`buildSlider` 的 `setPos` / 同步 / `subscribeSettings` 接入 `updateFx`；`DEFAULTS_FOR_UI` 注释更新为 36 个键。
- `lib/index.js`：`BuxuSettingsFields` 新增 `effortParticleFx`。
- `README.md`：推理强度条配色下补充星尘粒子说明。
- `package.json`：版本 0.16.0 → 0.17.0。

### 验证

- `node --check` 三文件 exit 0；`keys.cjs` schema 36 == DEFAULTS_FOR_UI 36（missing/extra 均为空）；`consistency.cjs` exit 0；`_qa_render_page.cjs` 446 元素无异常；`test_custom_palette.mjs`、`_qa_glass.cjs` 58/58、`_qa_avatar_perpalette.cjs` 8/8 全 exit 0。
- `test_fx.cjs`：22 颗星、y 8~92 且 22 个不同槽位、|corr| < 0.35、能量 0/33→0、66.7→0.5、100→1、速度 0.55/1/2、22 颗 dot、delay ∈ [-2,0]、markup 含 glow+sweep。
- 离线预览（headless Edge 截图）：位置 8%/35% 无星、55% 起出现星点、85%/100% 最密并可看到扫光。
- 未在 DSH 真机菜单内验证（无 CDP 自动化），需 F5 后在模型菜单里目测确认。

## 0.16.0 — 错误态改用官方 token + 缓存上限（2026-12-18）

0.15.0 之后的维护性优化，不改变任何界面行为。

### 修复：3 个不存在的官方 CSS 变量

- 逐项核对插件引用的 102 个 \`--dsw-*\` 变量：\`--dsw-alias-state-error-border\`、\`--dsw-alias-state-error-label\`、\`--dsw-alias-state-error-bg\`、\`--dsw-specific-sidebar-nav-item-hover\` 在 DSH 0.3.0-rc.4 客户端包中都不存在（0 处定义）。
- 「彻底删除」按钮（隐藏区）的边框与文字改用实际存在的官方语义 token \`--dsw-alias-state-error-primary\`（fallback 颜色不变）。
- 「不虚 · 质肤 渲染出错」错误边界面板按注释本意完全写死颜色，不再依赖任何 \`--dsw-*\` 变量：边框 \`#B4232C\`、底色 \`rgba(180,35,44,0.08)\`、文字 \`light-dark(#D9505A, #FF8A8A)\`（浅色用深红/深色用亮红；浏览器不支持 light-dark 时退回深色档红）。
- \`--dsw-specific-sidebar-nav-item-hover\` 只在注释里（说明官方 0.2.2 起已删），无代码引用。

### 内存缓存上限

- \`_customPaperTileCache\`：以 \`bg|accent\` 为键，自定义配色可原地无限改色，此前无上限；新增 64 条上限，超出时淘汰最旧（FIFO）。
- \`_paletteColorCache\`：此前注释称「输入不变缓存上限 = 配色数 × 偏好组合」，实际未设上限；新增 256 条 LRU（命中时移到末尾，超出淘汰最旧）。

### 未改动的已知低优先项

- \`accentOwnedByUser\` 仍只有定义 + 注释引用（保留以兼容旧测试/阅读）。
- 兼容字段 \`accentUserSet\` / \`avatarShape\` / \`avatarRing\` / \`contractGuard\` / 5 个旧几何字段仍保留 schema 不生效（README 已如实列出）。

## 0.15.0 — 浅色纸纹 v10 + 头部色板徽章 + 配色弹窗紧凑重做（2026-12-18）

把 2026-12-17 工作区里已完成并验证的界面改动正式发布（0.14.0 之后的未提交部分）。

### 浅色纸纹 v10（18 套内置 + 自定义）

- 问题：v9 浅色纸纹是灰阶 tile 叠在彩色底上，等于往底色里蒙灰——豆沙 / 薰衣草 / 奶茶等高彩底显脏，且 11 套噪声形态相关性高达 0.995~0.996，看起来完全一样。
- 浅色 11 套重做（`PAPER_TILES` 重新生成）：同色相等量标量颗粒（tile_c = 底色_c + d，d 为零均值整数标量噪声；幅度取底色到 0/255 公共余量的 0.9/3，逐通道回中到底色均值），normal 混合不再拉灰；双尺度噪声（低频云斑 σ≈1.6 权重 0.20 + 高频细粒 σ≈0.35 权重 0.80）；每套独立 seed（sha256(id)）与细微方向差异（薰衣草/奶茶/雾蓝/竹青横向，豆沙/藕荷/烟紫纵向，其余各向同性）；目标合成亮度 sd 1.8（v9 为 2.8、v8 为 5.0）；索引色 PNG（256 色内，单张 2.2~2.8 KB，11 套合计约 28.6 KB）。
- 深色 7 套维持 v8 灰阶白噪不变。
- `_customPaperTileFor` 浅色分支同步改为 v10 算法（周期盒式近似 FFT 高斯）：双尺度噪声 + 同色相等量颗粒；当底座为饱和色（公共余量 < 6，如 #FF7A00）时改用逐通道余量，避免纸纹被整块压平；浅色目标 sd 1.8、alpha 上限 0.9；深色仍为灰阶白噪。

### 插件页纸纹层级修复

- `[data-buxu-paper-host]::before` 是绝对定位 z-index:0，按绘制顺序会盖在普通流文字上，浅色主题下插件页文字被洗成约 2:1 对比度。新增 `html[data-buxu-paper='on'] [data-buxu-paper-host] > * { position: relative; z-index: 1; }`，纸纹回到文字下方。

### 头部配色按钮重做

- 固定黑底白 T 恤 SVG（`data-buxu-shirt`）换成 18px「当前配色迷你色板」：左侧栏色竖条（26%）+ 内容底色 + 强调色三角；颜色与弹窗色块同源 `resolvePaletteColors`，换肤时随 tick 刷新。
- 删除 `data-buxu-shirt` 相关 CSS，色块改用 inset 描边，hover 时描边混入强调色。

### 配色弹窗紧凑重做

- 卡片从 132×108 收到 112×76（色块 46px + 名称 15px 行高 + padding 4 + 边框），去掉每张卡重复的「深色 · 原生布局」副标题（组标题已写明），配色名不再被截断。
- 色块 `PaletteSwatch` 新增 23% 左侧栏竖条（`sidebar`，缺省回退 `bg`），三色关系一眼可读；未选中边框改用 `--buxu-pop-border`。
- 分组标题改为「深色（n）/ 浅色（n）/ 自定义（n）」，每组单独一个定宽 grid；列数 = min(可用宽放得下的列, 最大分组的张数, 6)，弹窗宽高按每组行数精确求和（含组标题 18px、标题-卡片间距 4px、组间距 6px、边框 2px），修复「右侧空一大片」「『浅色（4）』组被裁掉」「内容比容器宽 2px 出横向溢出/竖向滚动条」。
- 弹窗常量 `PAD` 12→8、`GAP` 10→6、`HEAD_H` 41→34，新增 `SWATCH_H` / `GROUP_H`。

### 元数据

- `package.json` 版本 0.14.0 → 0.15.0；README 纸纹、头部配色按钮、配色弹窗、兼容性（rc.2 开发验证，rc.3/rc.4 运行时复核）同步更新。

## 0.14.0 — 自定义配色 + 默认炭金 + 浅色纸纹 v9（2026-12-16）

发布前整理版：把 2026-12-15 晚之后工作区里已开发验证但未发布的改动并入 0.14.0，并清理发布阻断、死代码与过期文档。

### 自定义配色（最多 6 套）

- 客户端新增 `customPalettes` 配置（JSON 字符串数组，上限 8 KB，最多 6 套）；每项只存 `id`（`custom:<毫秒时间戳>`）、`name`（≤24 字）、`sidebar`（左侧菜单栏底色）、`bg`（内容区底色）、`accent`（强调色）四个可见字段。
- `deriveCustomPaletteColors` 由 3 个主色自动推导整套 23 键色板：按 `bg` 相对亮度判定深浅，正文/次级/三级文字按对比度下限挑明度；`deriveSidebarTheme` / `sidebarThemeCss` 在侧栏独立底色时单独推导侧栏文字、悬停、选中、边框，与内容区解耦。
- `_effortForAccent` 按强调色色相自动挑选推荐推理条；`_customPaperTileFor` 按底色亮度运行时生成 64px 纸纹（深浅分档）。
- `palette` schema 接受 `custom:\d{1,16}`；`resolvePaletteColors` 缓存键纳入 `bgBase` 与配色强调色，原地改色即时生效。
- 设置页「整体配色」下新增「自定义配色（n/6）」行：名称、左侧菜单栏、内容区、强调四个输入 + 使用 / 删除；当前正在使用的自定义配色不能删除。头部配色弹窗把「自定义（n）」组排在深色、浅色之前。
- 自定义配色没有专属头像，按内容区深浅借用默认浅色/深色配色的头像。
- 旧条目缺少 `sidebar` 字段时回落为与 `bg` 相同；解析失败或非法项逐项丢弃，不影响其余配置。

### 默认配色改为炭金

- 默认配色 `DEFAULT_PALETTE_ID` 从 `cloud2`（云白）改为 `tanjin`（炭金），`lib/index.js` 的 schema 默认值同步改为 `tanjin`；显式配置过 `palette` 的用户不受影响。
- 设置页「整体配色」按深色在上、浅色在下渲染；头部弹窗保持「自定义 → 深色 → 浅色」。

### 纸纹修订

- 浅色 11 套的 64px 纸纹改用 FFT 高斯低通生成（sd 2.80，adj/sd ≈ 0.99），比 0.13.0 的 5.0 白噪更柔、更接近参考纸面；深色 7 套维持 v8 白噪（sd 2.3）。
- 纸纹扩展到内容区底部输入位 `composerSeat`（`[data-composer-seat]::before` / `[class*='composerSeat']::before`）。

### 发布整理与清理

- `package.json`：version 0.13.0 → 0.14.0；description/keywords 改为 18 套配色、自定义配色、纸纹等实际能力；`files` 从目录级 `lib` 改为显式白名单（`lib/client.js`、`lib/index.js`、`lib/migrate.cjs`、`assets`、`locale`、`screenshots`、`icon.svg`、`cordis.patch.yml`、`README.md`、`CHANGELOG.md`、`LICENSE`、`screenshots.json`）。20 个 `lib/*.bak-*` 与根 `package.json.bak-*` 移出仓库归档，打包产物不再包含备份（`npm pack --dry-run`：16 个文件，packed 约 1.45 MB，unpacked 约 1.98 MB）。
- 删除 `lib/client.js` 里无引用的死代码：16 个 `AVATAR_PERSON_*` 常量、`BUILTIN_AVATAR_USER`、`PalettePreview` 及其 `PREVIEW_W`/`PREVIEW_H`、`currentLabel()`、`sectionStyle`/`titleStyle`/`subtitleStyle`、`effectiveAccent()`；`AVATAR_PERSON_BY_PALETTE` 更名为 `AVATAR_BY_PALETTE`（内容一直是 `AVATAR_SUN_*`）。
- `lib/index.js`：schema `effortGradient` 默认值由 `blueramp` 改为 `ember`，与客户端 `DEFAULT_EFFORT_GRADIENT` 对齐；清理「头像印章/人形」「内置狗狗图」「精简为 4 套」「accent 由用户手动设置」等过期字段注释，并给 `accentUserSet` / `avatarShape` / `avatarRing` / `contractGuard` 补上 `@deprecated` 说明；保留全部字段以兼容旧配置。
- 清理 `lib/client.js` 中「八套/六套」「契约探针」「PalettePreview」「32 个键」等过期注释。
- `README.md` 重写为 0.14.0 实际功能；`locale/zh.json`、`locale/en.json`、`market/buxu777__dsh-theme-buxu.yml` 文案统一改为 18 套配色 / 自定义配色 / 纸纹 / 默认炭金。
- `LICENSE`：删除已不适用的 heroicons 第三方素材声明（0.13.0 起内置用户头像已是每套配色一张的太阳镜笑脸，代码里不再含 heroicons 图形或 path）。
- 截图：`screenshots/01-slate.png`（旧石墨配色、旧「我」字头像、含个人使用痕迹）移除，换成三张裁剪过的匿名截图 `01-tanjin.png`、`02-settings.png`、`03-custom-palette.png`，`screenshots.json` 同步更新。`01-tanjin.png`、`03-custom-palette.png` 来自 2026-12-15 的界面实拍，`02-settings.png` 来自 2026-12-16 的设置页；三张均已裁掉左侧栏中的账号名与右下角第三方积分挂件。

### 0.13.0 记录勘误

0.13.0 的 CHANGELOG 写的是「头像印章/人形双形态重做」「heroicons 人形头像」，但该版本实际发布的代码已是每套配色一张的太阳镜笑脸（`AVATAR_SUN_*`，36 处引用），`hiddenPalettes` / `deletedPalettes` 也已在 0.13.0 入库，而非本版新增。以本版 0.14.0 的说明与仓库代码为准。

## 0.13.0 — 头像印章/人形重做 + 回退按钮迁移官方槽 + 换肤提速（2026-12-15）

### 回退按钮迁移官方 user-actions 槽 + engines.dsh 声明（2026-12-15）

**背景**：DSH 0.3.0-rc.1 升级核查确认旧实现兼容无恙，但官方新增了公开槽
`conversation.chat.user-actions`（dsh-client-ui-chat 的 UserMessageNodeView
渲染，输出进 MessageIconActions 的 extraActions，位于 copy 与 branch 之间）
——正是旧 cloneElement hack 的落点，且走公开契约。

**改动**：

1. client：回退 ↶ 按钮改为注册该官方槽（id: `dsh-theme-buxu-rewind`）。
   删除旧路径全部 5 个未公开契约依赖：StoredEntry.component 改写、
   priority===0 匹配、row.props.actions、extraActions 形状、
   entries()/subscribe() 扫描。
2. 行为差异：steering 行不再有按钮（官方槽只覆盖 user kind，且 Host 半
   planRewind 本就永远回退到最后一条真人消息）；↶ 只出现在最新一条
   user 消息上。回填输入框改走条目 standardProps.inputActions.setDraft
   （公开契约），文本经 useChat 按 messageId 取节点 content；焦点恢复不变。
   按钮加 `data-action-ongoing`（官方契约：动作运行期间操作栏保持可见）。
3. package.json：补 `"engines": {"dsh": "^0.3.0-alpha.1"}`。此前无任何版本
   声明 = 宣称任意版本兼容，与实际不符。按 dsh-version.md：下界精确复制
   运行版本的 prerelease 段。
4. Host 半零改动（`/buxu-rewind` 命令与 marker 契约不变）。

**验证**：`node --check` 两文件通过；semver 实测 `^0.3.0-alpha.1` 接受运行版
`0.3.0-rc.1`；官方槽契约经 cordis_inspect + 官方源码核实。按钮真机渲染待
重载页面后人工确认。

### 人形头像配色提饱和（2026-12-04）

**用户反馈**：「用户头像配色不够醒目」。

**先量化再改**。定义醒目指数 = 覆盖率 × HSV 饱和 × log10(对底对比)，实测：

| 配色 | 印章 | 人形（改前） | 人形（改后） | 提升 |
|---|---|---|---|---|
| 石墨 | 0.412 | **0.055** | 0.141 | **+156%** |
| 云白 | 0.454 | **0.064** | 0.136 | **+114%** |
| 曜黑 | 0.431 | 0.096 | 0.138 | +43% |
| 栗木 | 0.428 | 0.116 | 0.146 | +26% |

**根因**：是我自己把饱和度夹死了 —— 代码里写着 `max(0.22, min(0.55, s))`，
实际落到 0.34~0.39。当初为了「不抢眼」，压过头了。

**三条杠杆的实测对比**（不是拍脑袋选的）：

| 杠杆 | 醒目指数 | 结论 |
|---|---|---|
| 提饱和 s55→70→85 | 0.106 → 0.124 → **0.141** | ✅ 唯一有效 |
| 加粗笔画（stroke 0.55） | 0.124 → 0.129 | ⚠️ 只多 1% 面积，几乎无感 |
| 加淡色底（覆盖 24%→99%） | 0.124 → **0.074** | ❌ 反而更差：底色冲淡图形，对底对比掉到 1.29 |

**最终做法**：只提饱和。深色皮肤 **0.85**、浅色皮肤 **0.75**
（浅色底上图形必须偏深，拉满 0.85 会发闷成「墨水蓝」）。
对比仍保 ≥4.5，所以不会变成荧光色。

**顺带修掉两个统计 bug**（都曾导致判断依据错误）：

1. `l_for()` 的二分方向反了 —— 参数名 `darker` 在深色底上语义相反，
   导致一路往暗处退、收敛到纯黑（主色算出 `#000000`）。
   改成显式 `need_light`，并在注释里记下这个坑。
2. HSV 饱和计算只归一化了前两个通道，第三通道仍是 0~255，
   算出**负饱和**（-0.94、-2.44）。三通道全部归一化后才对。

**验证**：新增断言「人形醒目指数 ≥0.09 且平均饱和 ≥0.80」，
并已验证它能拦住旧版本（注入后报 `slate2(0.055)`）。
`_qa_avatar_valid` 39/39、`_qa_avatar_perpalette` 29/29、`_qa_all` 除 4 项外全绿。

### 人形头像改用 heroicons（2026-12-04）

**用户要求**：「全网去搜一下现成的人形图标，弄个更好看的」。

**筛选过程**（14 个候选，全部按真实 30px 判断，不看放大图）：

| 淘汰原因 | 涉及 |
|---|---|
| 自带圆圈 → 等于多加一层外框，与「外框不是必须的」冲突 | bootstrap-person-circle、heroicons-user-circle、phosphor-user-circle-fill、phosphor-user-square-fill、phosphor-user-focus-fill、remix-account-circle-fill、lucide-circle-user-round |
| 头肩糊成一团、太实 | material-person |
| 肩部过宽、头偏小 | phosphor-user-fill、remix-user-3-fill |
| 线条风格，30px 下笔画太细 | lucide-user-round |

**留下 3 个纯人形**：bootstrap-person-fill / heroicons-user-solid / tabler-user-filled，
最终选 **heroicons user-solid** —— 头略大于肩、肩部收得自然，比手绘版（头肩几乎等宽、像方块）好看。

**授权**：heroicons 2.2.0，MIT，Copyright (c) Tailwind Labs, Inc.，商免署名。
LICENSE 已追加第三方声明，`lib/client.js` 注释也写明来源。

**踩到的坑：外部图标自带留白，直接按 62% 重放会偏小**

| 墨迹占画布 | 真实 30px 下墨迹 | 实心像素 | 与手绘版对比 |
|---|---|---|---|
| 62% | 16×19 | 152 | 比旧版（18×20 / 216）还小，发虚 |
| 70% | 17×22 | 198 | 宽度仍窄 1px |
| **76%** | **18×24** | **230** | 与旧版齐平，视觉分量略强 ✅ |

所以做法是：**按墨迹包围盒裁切后重放**，而不是整张 24×24 视口缩放 ——
图标自带的留白会被算进画布，导致图形偏小。
新增断言钉死这一条：人形在 30px 画布上墨迹宽必须 ≥17px。已验证它能拦住 62% 版（报 `slate2(15px)`）。

**验证**：`_qa_avatar_valid.cjs` 38/38、`_qa_avatar_perpalette` 29/29、
`_tmp_v10/verify` 28/28（印章与外框未受影响）、`_qa_all` 除 4 项外全绿。

### 用户头像推倒重来：印章 / 人形 双形态（2026-12-03）

**用户要求**：「如果把对话头像（用户的）的设计推倒重来，你发挥想象力设计一下」。

**先想清楚这个位置的硬约束**（决定了什么设计能成立）：

| 约束 | 值 | 影响 |
|---|---|---|
| 尺寸 | 30px，最小到 18px | 细节会被吃掉，必须「一眼成形」 |
| 圆角 | 用户可调 0~50% | 图片里不能烘圆角，否则 50% 时「圆里套方框」 |
| 主题 | 8 套配色，深浅各半 | 每种配色都得成立 |
| 内容 | **只能靠字或图形** | 官方没把用户名暴露给客户端（已核实 asar，`name` 字段只是 CSS 类名） |
| 语义 | 身份标记，不该抢正文 | 不能做成界面上最重的一笔 |

**六条探索路线**（刻意做成不同的「是什么」，而不只是不同的「怎么画」）：
印章 / 人形符号 / 身份卡片 / 一笔 / 柔剪影 / 手写体。

淘汰四条的理由（都是 30px 实测）：
- 身份卡片：顶部强调色横条在小尺寸下像划了一道；
- 一笔：认不出是什么，纯装饰无信息；
- 柔剪影：与「人形」重复，且更普通；
- 手写体：靠字体个性，缩到 18px 后手写感全失。

**留下两条，都做，可切换**：

1. **印章（默认）** —— 朱红印面 + 白字阴刻 + 圆角方 + 极轻印泥斑驳。
2. **人形** —— 头肩分离的圆角符号，用该配色强调色。

**印泥色的取值是个真问题**（迭代了三版）：
- 直接用强调色 → 墨玉变绿印、藏青变蓝印，不像印章了；
- 锁死朱红 → 八套皮肤头像一模一样，切皮肤看不出变化；
- 跟随色相做 clamp → 多套堆在边界值（都是 2°），又一样了；
- 用 id 哈希铺开 → 8 个样本下最小间隔只有 0.03°，两套撞色；
- **最终**：色相锁在朱红带 6~18°，按配色在主题里的**固定展示顺序**均匀切分（每套差 1.5°）。
  配色集合有限且顺序稳定，按下标切分才真正均匀。饱和/明度仍跟皮肤走。

**改动**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `index.js` schema | 新增 `avatarShape: z.union(['seal','person']).default('seal')` |
| 2 | `client.js` 常量 | `AVATAR_ME_DARK/LIGHT`（2 张）→ `AVATAR_SEAL_*` / `AVATAR_PERSON_*`（16 张） |
| 3 | `client.js` 取图 | 新增 `activeAvatarShape()` / `userAvatarForShape()`，`userAvatarForPalette()` 改为复用 |
| 4 | `client.js` 设置页 | 新增 `AvatarShapePicker` 组件，带两张真实 20px 预览图 |

**代价**：base64 从 11.4KB 涨到 95KB。这是「每套配色都不同」的必然结果 ——
旧方案深浅两张之所以省，正是因为它八套里有六套字节完全相同。

**验证**

- `verify_switch.cjs`（新）：真跑 `apply()` × 8 配色 × 2 形态，读注入的 base64 比对常量。
  16 张全部正确、形态内互不相同、跨形态无重叠。13/13。
- `verify_picker.cjs`（新）：真渲染设置页组件树（含 class 组件展开），断言选择器存在、
  恰有一个选中、两个选项都带真实 PNG 预览图。8/8 × 两种状态。
- `_qa_avatar_valid.cjs`：改写为「16 张」版本，断言印章印面占比 >75%、白字 >3%、
  人形不透明占比 12~45%（太低说明图形画错位）。37/37。
- `_qa_avatar_perpalette.cjs`：整份重写（旧版「按深浅分组」的逻辑已不适用）。29/29。
- `_qa_all`：80 项，除 4 项（另一会话改名）外全绿。

**已排除**：官方确实没把用户名暴露给客户端，所以「用名字首字母」这条路走不通；
头像只能靠「我」字或抽象图形。这一点已用 asar 源码核实过。

### 外框收窄到只作用于「我」（2026-12-02）

**用户要求**：「头像框只要改我的就行了，DeepSeek 的不要」。

**改动**：`[data-tn-avatar]:not(...)` → `[data-tn-avatar='user']:not(...)`，
并删掉给助手小头像降框宽的 `outline-width: 0.75px` 那条规则（不再需要）。

**为什么不给助手加框**：助手头像是官方那条鲸鱼，本身是有内容的图形；
它带透明留白，框和图形之间会空一圈、显得脱开；而且 18px 的中间段小头像上，
1px 框会把鲸鱼挤得更小。保持官方原样反而最干净。

**验证**：`_qa_avatar_valid.cjs` 新增断言，要求外框规则必须限定到 `user`，
且不得存在作用于 `assistant` 或裸 `[data-tn-avatar]` 的 outline 规则。26/26。
另用真实 CSS + 真实 DOM 渲染三列对照（user 有框 / 助手无框 / 自定义无框），已目视确认。

### 修复：头像外框不显示（2026-12-01）

**用户反馈**：「没有生效啊」—— 头像能看到新的中性字，但**外框完全没有**。

**根因（严重程度：功能完全失效）**

`applyAvatarOverrides` 里把内置/自定义头像的标记写成了**属性值**：

```js
const flag = isCustom ? '1' : '0'
el.setAttribute(AVATAR_CUSTOM_ATTR, flag)     // 内置头像 → data-buxu-avatar-custom="0"
```

而 CSS 的 `:not([data-buxu-avatar-custom])` **判定的是「属性是否存在」，不看值**。
属性一旦写入（哪怕是 `"0"`），`:not()` 就永远不匹配 →
内置头像的外框规则 `outline: 1px solid var(--buxu-avatar-ring)` **一次都没生效过**。
上一版之所以没问题，是因为那时候还没有这条 `:not()` 规则。

**修法**

标记只按「有无属性」表达：

```js
if (isCustom) { if (!el.hasAttribute(AVATAR_CUSTOM_ATTR)) el.setAttribute(AVATAR_CUSTOM_ATTR, '') }
else if (el.hasAttribute(AVATAR_CUSTOM_ATTR)) el.removeAttribute(AVATAR_CUSTOM_ATTR)
```

**为什么之前所有 QA 都没抓到**

`_qa_avatar_valid.cjs` 只做静态正则：它验了「CSS 里有 `:not([data-buxu-avatar-custom])`」
和「JS 里写了这个 attr」，但没验**两者组合后在真实 DOM 上的行为**。
`_qa_avatar_perpalette.cjs` 求出的是 CSS 文本，也不会执行 `applyAvatarOverrides` 的 DOM 分支。
这是个典型的「静态断言全绿、运行时行为错」的盲区。

**新增验证**

- `_qa_avatar_valid.cjs` 加回归断言：禁止 `setAttribute(AVATAR_CUSTOM_ATTR, '0')` 这种写法，
  并要求同时出现 `hasAttribute` / `removeAttribute`。已验证该断言能抓住旧写法（注入旧代码 → FAIL）。
- 新增 `_tmp_v7/repro.cjs`：用**真实生成的 CSS + 真实 DOM 结构**渲染最小复现页，
  断言「内置有框、自定义无框」。这类行为只能跑出来，正则验不了。

**验证**

- `_qa_avatar_valid.cjs` 25/25、`_qa_avatar_perpalette.cjs` 28/28、其余头像相关全绿。
- `_qa_all` 剩 4 项失败，仍与本次无关（另一会话改了 `copy-to-workspace` 的 id）。

### 头像第四次定稿：中性字 + 配色外框（2026-11-29 晚）

**用户取向**：「字可以用黑白色最简单，外框可以用匹配色」→ 澄清为「不一定是完全黑白，就是深浅的意思」。

**改动**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `AVATAR_ME_DARK` / `AVATAR_ME_LIGHT` | 取代原来 8 个 `AVATAR_ME_*`。**两张图**：深色皮肤近白 `#F4F4F4`（16.45:1）、浅色皮肤近黑 `#282828`（13.19:1），均无彩（R=G=B） |
| 2 | `avatarIsDark()` | 按 `PALETTES[pid].scheme` 选深浅，不按 id 硬编码 —— 将来加配色无需改这里 |
| 3 | `AVATAR_RING_BY_PALETTE` + `avatarRingColor()` | 外框色 = 该配色强调色；曜黑 `#D24B45` 对底仅 4.41:1，提亮到 `#D4544E`（4.72:1） |
| 4 | `[data-tn-avatar]` CSS | 变量 `--buxu-avatar-ink` → `--buxu-avatar-ring`；`outline-offset: 0` → `-2px` |

**为什么只需要两张图（不是八张）**

上一版八套各一张，但字改成中性色后，**深色六套的 PNG 逐字节完全相同**（sha 全为 `ecf536c1d58f`）。
存 8 份重复既浪费又会让「八张必须互不相同」的 QA 正确地失败。改成 2 张后：
体积 58KB → 11.4KB（省 80%），且断言可以更强 —— 直接验「同组必须复用、跨组必须不同」。

**为什么颜色只在框上**

「我」是身份标记，用配色色会跟正文抢注意力，而且八套强调色明度差很大（曜黑对底仅 4.4:1），
要保证可读就得逐套调，调完各套「白/灰/彩」观感又不统一。中性字 + 彩色框：
字永远是最易读的中性色，颜色落在 1px 框这个「界定范围」的角色上，
而且框是唯一随皮肤变化的部分 —— 一眼能看出换没换皮肤。

**验证**

- `_qa_avatar_valid.cjs`（重写）：断言字必须**无彩**（R=G=B，防止退回彩色字）、四角透明、
  两张不同、框色八套全部 ≥4.7:1。24/24。
- `_qa_avatar_perpalette.cjs`（重写）：生产 `buildCss` 逐套求值，验深色六套注入 DARK、
  浅色两套注入 LIGHT、同组 sha 一致、跨组不同、八套框色互不相同。28/28。
- `_qa_builtin_avatar_reset.cjs` / `_qa_readme_consistency.cjs`：断言随结构更新（旧结构已不存在）。32/32、32/32。
- `_qa_all` 除 4 项外全绿；那 4 项与本次无关（见下）。

**已知未完成（非本次引入）**

`_qa_all` 仍有 4 项失败：复制到工作区 / 重载 / 冷启动 / 回退。根因是**另一会话**把
`dsh-theme-buxu-copy-to-workspace` 改名为 `move-to-workspace`，这些脚本仍断言旧 id。
用 `git show HEAD:lib/client.js` 跑同样 3 项全过（66/0、22/0、49/0），可确认与头像改动无关。
按用户规则未擅自修改那部分代码。

### 头像第三次改版：无底纯字 + 同色框（2026-11-29）

**用户反馈**：「你对现在头像的样式满意吗，我总感觉看着不舒服」+「无底+匹配不同皮肤的字+外框」。

**先量，再改**。拿真实 30px 截图做像素统计，确认「不舒服」有可测的来源：

| 指标 | 实测 | 说明 |
|---|---|---|
| 中间调像素占比 | **17.2%** | 笔画边缘全糊成灰，白字实际被读作浅灰 |
| 完整不透明像素 | 68.7% | 整块实心色，四周无留白过渡 |
| 墨迹占画布 | 62% | 四周只剩 38% 留白，30px 下几乎顶满、发闷 |

结论：问题不在「字不够清楚」，而是**整块实心色是界面上最重的一笔**，紧挨浅色气泡时反差被放大，
头像抢了正文的视觉优先级；再叠 62% 的顶满字面，就成了「一块沉甸甸的色块塞满一个字」。

**改动**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `AVATAR_ME_*` × 8 | 改为**透明底纯字**：只有「我」，不铺任何底色。字占画布 57%、Bold 字重、96×96 |
| 2 | 新增 `AVATAR_INK_BY_PALETTE` + `avatarInkColor()` | 字色 = 该配色强调色按「对页面底色 ≥4.7:1」微调（深色往亮、浅色往暗），八套 4.72~8.14:1 |
| 3 | `[data-tn-avatar]` CSS | 新增 `outline: 1px solid var(--buxu-avatar-ink)` 作外框 |
| 4 | `applyAvatarOverrides` | 写入 `--buxu-avatar-ink`；给自定义头像打 `data-buxu-avatar-custom`，CSS 据此跳过外框 |
| 5 | `lib/index.js` 之外一律未动 | 另一会话正在改「转移到工作区」，不碰 |

**为什么外框用 CSS `outline` 而不是烘进图片**

1. 图片里画的是方框，用户把「头像圆角」调到 50% 时容器裁成圆形、方框还在 → 圆里套方框；
   `outline` 由浏览器按节点 `border-radius` 绘制，圆角变它就跟着变，50% 时自动成正圆框。
2. `outline` 不占布局。用 `border` 会把 30px 节点撑成 32px，顶掉旁边的文字。

**为什么字色要按皮肤算，而不是直接用强调色**

强调色是给「小面积点睛」用的（发送键、链接），直接拿来当 30px 字的颜色，
在曜黑上只有 3.4:1、在云白上又偏灰。按「对页面底色 ≥4.7:1」各自收敛后，
既保留色相又能读；而且**框和字必须同色**，所以色表同时供图片生成和 CSS 使用。

**验证**

- `_qa_avatar_valid.cjs`（重写）：从 base64 解 PNG，断言四角 alpha 必须为 0（证明色块真没了）、
  96×96、字色众数与 `AVATAR_INK_BY_PALETTE` 逐位一致、对页面底色 ≥4.6:1、八张互不相同。23/23。
- 用生产 `buildCss` 路径实跑，抽出注入的 CSS，确认 `outline` 规则与 `:not([data-buxu-avatar-custom])` 都在。
- 浏览器 1x 渲染核对八套配色 × 30px/18px × 有无框 × 圆角 0/26/50%。

**已知未完成**

`_qa_all` 有 4 项失败（复制到工作区 / 重载 / 冷启动 / 回退），根因是另一会话把
`dsh-theme-buxu-copy-to-workspace` 改名为 `move-to-workspace`，而这些脚本仍断言旧 id。
用 `git show HEAD:lib/client.js` 跑同样 3 项全过，可确认与本次头像改动无关 —— 未擅自改那部分代码。

### 默认「我」头像重做（2026-11-28）

**用户反馈**：默认头像（用户自己的「我」字方块）不好看、不精致。

**旧版为什么不好看（逐条核对）**

1. 底色是配色的**高饱和**版（石墨 `#F59E0B`、藏青 `#3B82F6`），一块比正文还抢眼的纯色，聊天气泡旁边很扎眼；
2. 源图自带的三角纹理在缩到 64px 后成了噪点，再叠 64 色量化，边缘与文字都有色带；
3. 圆角是烘进图片里的，用户把「头像圆角」调到 50% 时出现「圆里再套一个圆角方块」的双层切角；
4. 只有六套，曜黑 / 栗木沿用石墨那张，色相不跟皮肤走。

**改动**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `AVATAR_ME_*` × 8 | 全部换成 96×96 满出血方块：深调底（当前配色强调色压到白字对比 ≥6.2:1、饱和度 ×0.72）+ 竖向 4.5% 明度渐变 + 字下极轻投影；Noto Sans SC Medium，字占画布 62% |
| 2 | 新增 `AVATAR_ME_OBSIDIAN` / `AVATAR_ME_CHESTNUT` | 补齐曜黑、栗木的专属色，`AVATAR_ME_BY_PALETTE` 由 6 项扩到 8 项 |
| 3 | 常量上方注释 | 写清重做理由、设计取舍（含「为什么不做内缩白框」）与逐张实测对比度 |

**为什么是「深调底 + 白字」而不是原来的「鲜亮底 + 深色字」**：旧版选后者是为了在浅色皮肤上醒目，
但它把头像做成了界面上最亮的一块色。头像只是身份标记，不该比正文更抢眼。深调底 + 白字
在深色皮肤上是「同一材质的深浅差」，在浅色皮肤上是「一点沉稳的重色」，两种底都立得住，
而且白字对比可以稳定做到 6.2:1 以上（AAA），比深色字方案的 4.7:1 更可读。

**验证**

- `_qa_avatar_valid.cjs`（重写）：从 base64 解出 PNG，**按图片自身像素**反算白字对比度，
  不再依赖外部临时产物做基线；同时校验 96×96、体积区间、八张互不相同。18/18。
- `_qa_avatar_perpalette.cjs`（改造）：八套配色各求值一次 `buildCss`，确认 CSS 注入的那张
  == 该配色的常量那张；八张指纹两两不同。19/19。
- `_qa_readme_consistency.cjs`：断言由「README 不再声称白字」反转为「README 必须写白字与
  6.22~6.72:1」，并核对八套头像色值与代码注释逐项一致。30/30。
- `_qa_all.cjs` 全量 78 项通过。
- 真机（桌面版 1x 缩放、avatarSize=30 / radius=26%）截图核对：云白、石墨、栗木三套头像
  均已按配色切换，字形在 30px 下笔画完整、无锯齿噪点。

### 浅色皮肤黑块修复（2026-11-27）

**用户反馈**：云白 / 宣纸下左上 HARNESS 药丸、代码块、行内代码胶囊出现黑块；刚切换正常，约 1 秒后变坏。

**根因（读官方 asar 源码确证）**

1. 官方 `dsh-client-ui-layout` 的 `ThemePresenter.apply(snapshot)` 在启动与**每次 `theme/change`** 都按官方自己的偏好执行
   `body.setAttribute('data-ds-dark-theme', '')` / `removeAttribute(...)`，并写 `html.style.colorScheme`。
2. 主题 `applyColorMode` 的 `setAttribute` 补丁是 `orig.set(name, wantDark ? '' : value)` —— 浅色下把官方写入**原样放行**，
   属性被加回 body；`toggleAttribute`（官方启动脚本 `dsh-client-ui-theme` 用的）完全没拦。
3. 主题接管的 token 作用域是 `html:not([data-ds-dark-theme]) body`（属性在 body 上，仍命中），界面因此仍是浅色；
   未接管的 `--dsw-alias-markdown-inline-code` / `markdown-code-block` / `label-primary-inverted` 吃到官方深色档 → 黑底黑字。

**改动（全部在 lib/client.js）**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `applyColorMode` | `setAttribute` 浅色改为吞掉写入并 `removeAttribute`；新增 `toggleAttribute` 补丁；还原函数先让守卫静默，再还原四个方法 |
| 2 | `ensureDarkAttrGuard`（新增） | MutationObserver 守卫 body 的 KEY 属性 + html 的 `style`（color-scheme），与主题期望不一致时微任务内（绘制前）复位；`buxuWantsDark` 为 null（已还原原生 / 主题关闭）时静默；body 被 SPA 替换时重建 |
| 3 | `buildCss` token 块 | 接管 `markdown-code-block / -banner / inline-code / code-segment-selected / -unselected / citation / placeholder / turn-trigger-bg(-hover)`：正文色向底色混 5~10%，深色略亮、浅色略沉、色相自动跟皮肤；`label-primary-inverted` = bgBase，与 label-primary 永远互为反色 |

**验证**

- `_qa_darkattr_guard.cjs`（新，登记进 `_qa_all`）53/53：按官方源码逐行复刻 setAttribute / removeAttribute /
  toggleAttribute / style.colorScheme 回流与绕过补丁的直写，浅色下属性挂不上、color-scheme 复位、无自触发循环；
  深色下反向守卫；8 套配色代码面 token 全部接管，代码文字对比度 ≥10.6:1、HARNESS 药丸 ≥12.2:1、
  行内代码底与内容面差 1 档（1.14~1.15:1）。
- `_qa_body_hub.cjs` 架构断言更新为 4 个观察器并新增守卫结构检查，16/16。
- `_btcheck` ✓、`node --check` ✓、`_qa_all` 75/77（剩 2 项为本机缺 PIL 的旧问题，改前即失败）。
- 已部署安装副本（SHA256 `915EB80C…`），旧版备份 `client.js.bak-20261127-093911-darkattr`。

### 换肤提速（2026-11-27）

**用户反馈**：切换皮肤比较慢；设置页里切比内容窗口右上角快捷按钮「快一点点」。

**根因（读代码 + asar 扫描 + 对照脚本实测，非猜测）**

1. 「慢」的大头是**视觉上的淡入**：官方样式表给按钮 / 导航行 / 聊天视图等大量元素
   声明了 100~160ms 的 color / background-color 过渡（扫描 app.asar 得 52 种颜色类过渡
   声明）。主题一换，这些过渡同时启动，几百个元素逐帧重算 + 重绘，玻璃档下侧栏 /
   输入卡半透明层跟着每帧重画 —— 与 11-22 用户要求移除自家 150ms 动效是同一类问题，
   只是这次来自官方样式表。
2. **快捷按钮比设置页更慢**：弹窗开着时，一次点选会让设置层连发 5 次通知
   （本地预览 / 乐观更新 / pending / Host 回读 / 完成），`PalettePopover` 订阅后每次都
   同步 `forceUpdate` → 首帧之前把 8 张 SVG 缩略图（≈700 节点）重渲染 2 遍。
   设置页不开弹窗，所以少这一截。
3. 每次真正重绘都顺带做**强制回流**：`syncSidebarWidth()` / `syncCenterRight()` 在刚写完
   75KB 样式表后立刻 `getBoundingClientRect()`，外加一次 `:has()` 全文档查询；
   `avatarsRescan()` 6 次全文档 `querySelectorAll` 也抢在首帧之前；`applySettings`
   不论改了什么都在下一帧再做一次列宽强制测量。这些对「换配色」全是无用功
   （侧栏 / 右缘 / 列宽根本不会因配色变化）。

**改动（全部在 lib/client.js，均带回退说明）**

| # | 位置 | 改动 |
|---|------|------|
| 1 | `beginInstantSwitch` / `endInstantSwitch`（新增，`upsertStyle` 旁） | 真正重绘前给 `<html>` 挂 `data-buxu-switching`，配合一条静态守卫规则把**这一两帧**的 transition 关掉；双 rAF 后摘除，160ms 定时器兜底（后台 rAF 不跑也不至于永久压制）。启动期来源（`effect:*` / `domready` / `configForms:initial` / `contract:*`）不挂，避免就地完成官方右栏开合动画。`teardownTheme` 与 effect cleanup 一并清理。 |
| 2 | `PaletteOption` → `PaletteOptionMemo` | `React.memo` 包裹（宿主无 memo 时退化原样）；`resolvePaletteColors` 按 `id+tone+accent+accentUserSet` 缓存返回同一对象；`onPick` 按 id 固定引用（`palettePickHandler`）。结果：一次点选只有「选中态变了」的两张卡重渲染，其余 6 张命中 memo。 |
| 3 | `PalettePopover` 订阅 | 设置层通知改为 rAF 合并（5 次 → 下一帧最多 1 次），卸载时取消。 |
| 4 | `syncSidebarWidth` / `syncCenterRight` | 观察器在位且目标仍在文档里 → 直接返回不测量；目标被替换（重挂载）时自动重挂观察器。首次挂载行为不变。 |
| 5 | `applyThemeTokens` 里的 `avatarsRescan()` | 推到下一帧（无 rAF 的环境退回同步）；avatars effect cleanup 取消该帧。 |
| 6 | `applySettings` 里的 `contentWidthReeval()` | 只在 `contentMaxWidth` / `contentFollowWindow` / `enabled` 变化时调用。 |

**对照证据**（`new-chat/qa_switch_cost.cjs`：同一套桩分别加载改动前/后，模拟一次快捷换肤）

| 首帧之前 | 改动前 | 改动后 |
|---|---|---|
| 强制回流（getBoundingClientRect） | 2 | 0 |
| `:has()` 全文档查询 | 1 | 0 |
| 全文档 querySelectorAll | 6 | 1（其余 5 次移到下一帧） |
| 弹窗重渲染次数 | 2 | 1 |
| 缩略图组件调用（PaletteOption） | 16 | 2（6 次 memo 命中；下一帧合并的那次 8 张全部命中） |
| 下一帧强制测量（列宽） | 1 | 0 |
| 瞬时守卫 | 无 | 挂上 → 两帧后解除 ✓ |

**回归**：`_btcheck` ✓、`node --check` ✓、`_qa_all` 73/75（与改动前基线一致；仅剩的 2 项是
`_qa_shirt_render2.py` / `_qa_todo_preview.py`，本机 Python 缺 PIL，改动前就失败）。
`_qa_popdesign.cjs` 的「点选仍调用 switchPalette」断言随 #2 同步更新（兼容两种写法）。

**已知副作用（可接受）**：换肤瞬间若恰有官方布局动画在跑（如右栏开合 600ms），该动画会被就地完成。

**没做的事**：整树样式重算（CHANGELOG 11-25 实测 ≈44ms/7451 节点）仍是结构性成本，
本轮没有再碰 CSS 生成层。要再往下压只能减少 `[class*=…]`（58 处）与 `:has()`（27 处）选择器，
那是另一个量级的改造。

### 回退换肤性能改造（2026-11-25，用户确认）

**结论先说：换肤卡顿无法靠「少解析 CSS」解决。**

前一轮（d5eb574）把配色值变量化成 `--buxu-c-*`，再用 CSSOM 就地改值，
声称把整份替换 169.7ms 降到 0.9ms（188 倍）。这个数字是**空节点页面上的测量假象**。

本轮在真实规模（7451 节点）重新做 A/B：

| 场景 | 耗时 |
|---|---|
| 整份 80KB `textContent` 替换 | 44.8 ms |
| CSSOM 只改变量（上轮的做法） | 43.2 ms |
| 空 style 写入（基准） | 2.1 ms |
| **隐藏 DOM 后只改变量** | **0.6 ms** |
| 隐藏 DOM 后整份替换 | 1.8 ms |

三个事实：

1. CSSOM 增量只快 1.6ms（**3.6%**），远达不到体感差异。
2. 成本几乎全部来自「**变量一变 → 整树重算样式**」，与 CSS 解析无关
   —— 同样操作在隐藏 DOM 后从 43ms 掉到 0.6ms。
3. 只要主题用 CSS 变量覆盖全树 token，改一个变量就必然触发全树重算。
   这是**结构性成本**，不是实现缺陷。

**决定回退**：1200 行复杂度 + 10 项 QA 长期失败的代价，换 3.6% 的收益，不划算。

### 回退内容

以 `43a4450` 为基线恢复，**不机械 revert** —— 期间产生的真 bug 修复与真性能优化逐项重新应用：

保留（本次重新应用）：
- 「复制到工作区」两个真 bug：`create()` 返回结果对象被当 id 用；改名失败被静默吞掉。
- 「推荐」标签底色与文字同色（1.00:1）；「运行中会话不转圈」。
- `state-business-primary/tertiary` 对比度配对修复（浅色档 1.50→3.60:1）。
- 头像指纹改内容哈希 + 切配色只刷 user 头像（少解码 N×5.6KB 图片）。
- 玻璃配方守卫、菜单强调色断言等随之更新的测试。

丢弃（本次移除）：
- 全部 `--buxu-c-*` 变量化（165 处插值 / 29 个变量）。
- `applyCssViaCssom` + `flattenCssRuleDecls` + `collect` 递归展开（约 300 行）。
- `patchStyleVariables` 残留。

**代码净减少 711 行**（+262 / −973），客户端从 513KB 降到 478KB。
`buildCss` 单次 3.24ms / 75.2KB，与基线一致。

**QA：75 项全部通过。**

### 仍未解决的

换肤仍是 40~45ms 量级。若要真正消除感知，只能改架构：
不用 CSS 变量覆盖全树，改为根节点切 class + 多份静态样式表，
让浏览器只做样式表切换而非全树重算。那是另一个量级的工程，需要单独立项。

### 移除透视档（acrylic）

**透视档整条线删除**（2026-11-23，用户确认）。此前留着「休眠代码」，理由是可随时复活；
但不可达的分支只会让人误以为功能还在，决定清干净：

- `GLASS_MODES` 从 `['off','soft','full','acrylic']` 收回 `['off','soft','full']`。
- Host 半删除 `BUXU_ACRYLIC_ON_COMMAND` / `BUXU_ACRYLIC_OFF_COMMAND` 两条命令、
  `handleBuxuAcrylic()` 实现与其注册 effect。
- 客户端删除 `sendAcrylicCommand()`、`glassAcrylicHostState/Sent/Desired`、
  `glassClientCtx`、`onAC()` 渲染臂，以及 `glassCss` 里 4 处 `mode === 'acrylic'` 分支。
- 为什么删得掉：插件宿主是受限 Node 进程，`import('electron')` 只返回路径字符串，
  `electron.BrowserWindow` 永远不可达 —— 这条命令从设计上就不可能成功。

**升级影响**：配置里若残留 `glassEffect: acrylic`，schema 校验会拒收该值。
本仓库已把 `cordis.patch.yml` 与部署副本同步为 `soft`；**升级前请自行确认该字段**，
否则插件会因配置非法而加载失败。客户端另有一层兜底：任何非 `off`/`full` 的值都按 `soft` 处理。

**QA 反向守卫**：`_qa_glass` 原先断言「acrylic 源码齐备」，现改为「必须已彻底删除」，
并新增「生成 CSS 里不得出现 `data-buxu-glass='acrylic'`」。
注意该断言会先剔除注释再匹配 —— 删除说明里提到这些名字是正常的。
全套 73 项通过。

## 0.12.0 — 排印与浮层（2026-11-22）

「高级感的下一级不在颜色里，在排印与秩序里。」三个新层，全部温和声明、独立开关、深浅两套：

### A 排印层（新增 `typography` 开关，默认开）

- **数字等宽**：全局 `tabular-nums`——时间戳、计数、tok 数全部对齐（CJK 字形不受影响）。
- **中西文混合字体栈**：Segoe UI Variable Text（Win11）优先，装了思源黑体/更纱黑体自动用上，雅黑兜底；官方显式声明字体的组件（图标等）不受 body 继承影响。
- **会话正文行高 1.66**：只瞄会话流段落/列表，选择器未命中则无副作用。
- 字重秩序刻意不动：官方层级已存在，硬改就是打架。

### B 浮层深度阶梯（无开关，随主题走）

三档中性阴影阶梯 `--buxu-elev-1/2/3`（小浮层 / 菜单弹窗 / 大面板），深浅两套各自给值；`--buxu-pop-shadow` 升级为 elev-2 别名——右键菜单、换肤弹窗、复制到工作区子菜单零改动入列；归档面板升级 elev-3、归档小窗 elev-2。无彩色辉光（防 AI 味）；旋钮/删除键等元件细节阴影刻意留在阶梯外。

### ~~C 切换动效~~（已移除，2026-11-22 实机验证）

150ms 表面过渡在真机上把换肤瞬间拖成连续重绘，实测卡顿——用户决定移除，恢复秒切。经验：这类即时响应的工具，换肤就该瞬时完成；「动效答动作」不适用于全窗换肤场景。

### QA

`_qa_polish.cjs`（16 断言：A 开关与双主题覆盖、B 阶梯与兼容别名、C 注入与移除）纳入 `_qa_all.cjs`，全套 **73 项**通过。

## 0.11.0 — 透视质感（玻璃路线）+ 4 系列配色

用户确认采纳参考图（B端菜单栏设计）的「透视高级感」，推翻此前「不做毛玻璃」的结论。新增 `glassEffect` 三档设置（off / soft / full，默认 soft）：

### 插件停用即还原原生皮肤（2026-11-22 用户反馈修复）

用户在 DSH 插件管理里停用「不虚·质肤」后，界面停在主题态不回原生。根因：settings binding effect 的 disposer 只退订配置，注入的 `<style>`、html/body 属性（含玻璃属性）、头像节点全部残留。修复：disposer 调用 `teardownTheme()` 全量还原；`_qa_disable_cleanup.cjs`（5 断言）纳入 `_qa_all.cjs`（72 项）。若 DSH 的停用开关不做热卸载（需重载页面才跑 disposer），重载一次后原生皮肤同样能保持。

### 透视档（acrylic · 透出桌面 · 2026-11-21 用户明确需求）

用户要的是「能透过去看到应用后面的内容」——窗口级透视，不是内部层透明。查证：DSH 主窗口（createWindow, win32 primary）只有实色 backgroundColor，**没有**挂 backgroundMaterial；欢迎窗口挂了 acrylic，证明本 Electron 支持。新增：

- `glassEffect` 第四档 **透视（透出桌面 · 实验性）**：Host 半动态 `import('electron')`，把主窗口 `backgroundColor` 置 `#00000000` + `setBackgroundMaterial('acrylic')`（titleBarOverlay 同步置透），渲染层各表面 token 半透明（bg-base 80%、气泡/卡片 82~85%、输入卡 72%）。命令 `buxu-acrylic-on` / `buxu-acrylic-off`，需 **Windows 11 22H2+**（build 22621+）。
- 渲染层只在 Host 确认材质已挂后才切透视层（`glassAcrylicHostState` 跟踪命令往返），未确认前回退柔和档——透明层盖在实色窗口上会发黑。
- 已知风险：Electron 的 acrylic 材质在部分机器上有闪烁的已知问题；窗口闪烁若在透视档下变明显，切回柔和档。
- 自检行曾新增 `透视(Host)` 状态，实测返回 `fail: electron.BrowserWindow 不可达` —— 插件宿主是受限 Node 进程（import('electron') 只拿到路径字符串），拿不到窗口 API。**2026-11-21 用户决定放弃窗口级透视**：下拉移除透视选项、存量值迁移回柔和；acrylic 渲染层与 Host 命令保留为休眠代码（onAC 分支 / buxu-acrylic-* 命令），DSH 未来若向插件暴露窗口材质 API，恢复 effectiveGlassMode 的 acrylic 分支即可。

### 4 系列配色与推理条（2026-11-21 用户确认继续做）

- **质肤·曜黑**（深）：近纯中性黑 `#0F0F10` + 绯红强调 `#D24B45`（ref1 Netflix 神韵），补「红色系强调」空档；推荐推理条 **绯红阶**（纯红相明度阶，单色蓝阶的红版）。
- **质肤·栗木**（深）：暖棕黑 `#14100C` + 橙棕强调 `#D97E3F`（ref5 FifthColour 神韵），与宣纸成暖色深浅对照；推荐推理条 **暖棕阶**（棕相低饱和明度阶）。
- 对比度离线校验：正文 ≥13.4:1、次级 ≥8.7:1、三级 ≥5.3:1、相邻层级 ≥1.03:1；玻璃合成下正文 11.8~12.3:1。
- 头像：两套新配色暂沿用默认头像（专属配色头像后续版本补），切换/回落链路不受影响。
- QA：`_qa_palette2` / `_qa_palette_order` / `_qa_palette_accent_link` / `_qa_glass` 全部扩到八套配色、八条渐变。

### 新增

- **柔和**：侧栏列、输入卡、右键菜单半透明；`.frame` 画布换成环境光斑（强调色 ≤8%），玻璃透出光斑。侧栏列带 1px 玻璃高光细线。
- **完整**：再加窗口顶/底两条环境光带（≤10%，从透明顶条区横贯全窗）。
- **关闭**：纯色，v0.10 行为，回退保底。

### 实现要点

- Windows DOM 事实（AppFrame.module.css 实证）：`.frame` 整窗画布、`.frame::before` 顶条、`.sidebarCol`/SidebarRoot `.root` 均消费 `--dsw-specific-sidebar-fill`；玻璃档将该 token 置透明，画布改光斑，`sidebarCol` 铺半透明填充。选择器 `[class*='sidebarCol']` 为生产已实证契约（syncSidebarWidth），运行时探测失败自动回纯色（不缓存负结果，避免首帧空 DOM 误降级）。
- **性能取舍**：侧栏列与输入卡背衬是平滑画布，无锐利内容可模糊 —— 只做半透明，`backdrop-filter` 真模糊仅右键菜单（`blur(20px) saturate(1.15)`，小面积）。`prefers-reduced-transparency` 开启时整体回近似实色。
- **对比度校验**（`_qa_glass.cjs` 离线合成）：石墨修正案——侧栏玻璃填充用**侧栏色 55%** 打底而非文字色提亮（石墨强调色为浅灰，提亮方案会把正文对比度从 9.3:1 压到 8.0:1）；修正后四套深色玻璃面正文 9.3~11.9:1、次级 6.7~7.7:1、菜单 11.5~11.8:1。
- 浅色配色（云白/宣纸）暂不开放；`html[data-buxu-glass]` 属性随设置即时切换，teardown 兜底清除。
- **真机修正（2026-11-21 用户反馈，两轮）**：
  ① token 块选择器拼成 `body[dark] body[dark]` 双重 body —— 选择器恒假、token 覆盖静默失效（侧栏/输入卡仍是实色），子串断言查不出这种「规则存在但永不匹配」。已修 + `_qa_glass.cjs` 加「禁止双重 body」回归守卫（37 断言）。
  ② 架构改 v2：玻璃配方（光斑 → 55% 侧栏色 → bg-base）直接铺在 frame 画布上，token 置透明让 .root/sidebarCol/顶条全部让位 —— 侧栏、顶条、圆角缺口露出**同一块玻璃画布**，左连续、右有明暗差、圆角轮廓可见一次到位；顶条回归透明（画布本身已是玻璃色）。
- **升级注意**：Host 半未重载前（新 schema 未生效），档位切换会被 form.set 拒收（2026-11-05 palette 事故同款机制），界面仍渲染默认 soft；冷重启 DSH 一次即恢复。仅刷新渲染层时玻璃已按默认 soft 生效。
- **「点了没反应」根治（2026-11-21 用户反馈）**：Host 半未重载（schema 缺新字段/新配色 id）时，配色/强调色/推理条/玻璃档位的写入全被拒收。新增 `applyLocalVisualPatch` 客户端即时生效兜底（弹窗与设置页两条路径都接入）；契约复查纳入玻璃状态恢复（启动首帧探针失败 → DOM 就绪后自动补上，不再停在 off）。
- **玻璃自检行**：设置页「透视质感」下实时显示 `探针/属性/注入/当前配色` 四项状态 + 「重绘」按钮 —— 卡在哪一环一眼可见，不再靠猜。
- **侧栏 1px 玻璃高光细线已删**（2026-11-21 用户反馈：深色下是一条白线，实测 #343434 on #2B2B2B）；`_qa_glass` 加回归守卫（51 断言）。
- QA：`_qa_glass.cjs` 纳入 `_qa_all.cjs`，全套 71 项通过。

## 0.10.0 — 六套配色 + 配色联动

本次发布把「两套色板」扩展为「六套单色相配色」，并让强调色与推理强度条随配色联动。

### 新配色

在原有石墨 / 云白之外新增四套，全部为单色相（色相饱和度压到 8~15%，靠明度构层次）：

- **墨玉**（深）墨绿灰底 `#0E1310` + 青绿强调 `#62BC8F`
- **藏青**（深）深靛蓝灰底 `#0C1220` + 饱和蓝强调 `#5D8AC6`
- **石墨紫**（深）紫灰底 `#121116` 几乎中性 + 紫强调 `#9681CF`
- **宣纸**（浅）暖米底 `#F7F3EC` + 棕褐强调 `#8D5E35`

每套的六档明度阶梯（内容区 / 侧栏 / 卡片 / 浮层 / 输入框 / 气泡）均校验过：
正文对比 ≥ 13:1、次级 ≥ 8.6:1、三级 ≥ 5.2:1；相邻层级区分度 ≥ 1.03:1；
侧栏与卡片不同色（不复现旧版「侧栏与卡片同色」的缺陷）。

### 配色自带强调色与推理条

- 每套配色新增 `accent`（自带强调色）与 `effort`（推荐推理条）字段。
- 切换配色时，强调色与推理强度条一起切换，不再「只变了底色」。
- 新增 `accentUserSet` / `effortUserSet` 标记：手动改过之后，切换配色不再覆盖你的选择。
- 设置页两处都提供「恢复跟随配色」入口。
- **向后兼容**：老配置没有这两个标记时，若 `accent` 不等于默认橙 `#F56619`，视为用户设过并保留；从没改过的用户正确进入「跟随配色」。

### 默认头像

- 用户头像改为「我」字方块，**六套配色各一版**，随配色自动切换。
- 头像色 = 当前配色强调色的压深版，保留原图「深底白字」语言；白字对比全部 ≥ 4.5:1。
- 体积控制：64×64 量化 PNG，六张合计 36 KB（client.js 增加约 8%）。

### 重载 / 冷重启弹窗重做

- 4 个平级按钮 → 2 个行式条目 + 右上角 ×。每项一句人话说明。
- 删除「演练」按钮：改为点「重启应用」时静默做前置检查，通过才弹二次确认。
- 两行之间用主题色渐变分割线（两端淡出），随配色变化。
- 修复：确认重启按钮在 hover 时被通用规则盖成浅底导致文字看不清。

### 全量 token 补齐

审计官方 138 个 `--dsw-alias-*` token，发现插件原只覆盖 36 个，其中 42 个带颜色语义的未覆盖。按语义补齐 21 个：

- **品牌色 10 个**跟随强调色（`button-primary-fill/hover`、`link`、`brand-primary-invert` 等）
- **表面色 11 个**跟随底色阶梯（`card-fill`、`card-tile-fill`、`menu-group-header-fill` 等）
- **功能语义色 14 个刻意不覆盖**：错误红 / 成功绿 / 警告橙表达状态而非品牌，随主题变色会让「错误」看起来不严重；其明度已由各配色 `warn` 字段按深浅分档

同时修复发送按钮不跟随强调色：官方 `InputBar.module.css` 里发送圆圈用的是 `--dsw-alias-button-info-fill`（不是 `type=submit`），已直接覆盖该 token 及其 hover。

### 选中态与细节自适应

- **文字选中色**：原来用 `p.select`（只比底色亮一档的灰），选中区与页面底色的辨识度仅 1.34~1.77:1，看不清选中了什么。改为 `color-mix(强调色 45%, transparent)`，六套实测文字可读 ≥ 4.69:1、选中区辨识 ≥ 1.88:1。50% 会让石墨掉到 4.15:1 不合格，35% 辨识偏弱。
- **附件删除键**：半透明底圆 + 高对比前景 + 微弱投影，深浅主题都清晰。
- **会话标记色**：按配色深浅分两档（深色用亮档 `#6294DA`/`#EC823C`，浅色用暗档 `#2960AE`/`#B05111`）。原来固定色在云白/宣纸下重要色对比仅 2.41/2.49:1，几乎看不见。
- **弹层阴影**：按深浅给不同强度，浅色主题不再像一圈黑边。
- 以上全部用 `color-mix` + 主题 token，**新增配色无需逐项调整**。

### 其他修复

- 设置页配色缩略图与实际主题不一致：缩略图未注入顶层 `palette.accent`，显示旧色。抽出 `resolvePaletteColors()` 统一取色。
- 弹窗打开时的白色焦点框：容器 `tabIndex=-1` 接管焦点，条目不再自动获得 `:focus-visible`。
- 头像选中框曾用官方品牌蓝（不随主题），改走 `--buxu-user-accent`。
- **头像配色重做（六套全部更换）**：旧头像偏灰、辨识度低。原因有两层：
  ① 旧生成脚本只替换「色相 + 饱和度」，明度沿用源图绿底（32%），所以填多亮的色值出来都偏暗；石墨 `#4B5B6C` 饱和度仅 18%，等于在灰色上换色相。
  ② 头像上的「我」是白字，白字放在鲜亮色上对比度只有 1.9:1，反而更看不清 —— 这是「想更醒目」和「白字要可读」的硬冲突。
  现改为 **鲜亮底 + 深色字**，文字对比度 4.7~9.7:1：
  石墨 `#F59E0B` · 墨玉 `#34D399` · 藏青 `#3B82F6` · 石墨紫 `#A855F7` · 云白 `#60A5FA` · 宣纸 `#F97316`。
  同时把换色算法从「按饱和度阈值硬分类像素」改为**掩膜混合**（由 `min(r,g,b)` 反推文字覆盖率），消除了文字与底色之间的黄绿抗锯齿杂边。
  头像通过 CSS 注入（`[data-tn-avatar='user']` 的 `background-image`），随样式重建生效，**所有会话都会立刻更新**，不需要新开对话；只有用户自己上传过自定义头像时才不受影响。
- **浅色主题下的 3 处死选择器**（默认改云白后才暴露）：`.buxu-archive-group + ${scope} ...` 的兄弟选择器右侧以 `html` 开头、侧栏导航行密度用 `html:not([data-sidebar-collapsed]) ${scope}` 拼出两个 `html` —— 这三条在浅色下永远匹配不到。已分别修正为「兄弟选择器右半边不带 scope」与「`scopeExpanded` 按深浅各产出一个合法前缀」。深色路径原本就正常，所以此前测试未发现。

### 默认配色

- **默认配色从石墨（`slate2`）改为云白（`cloud2`）**，展示顺序也改为云白打头。
  理由：主题插件装完应当立刻看出效果；默认若与官方深色几乎一致，新用户第一眼会以为没生效。
- 配置里显式写了 `palette` 的用户不受影响（默认值只是兜底）。

## 0.9.0 — 首个公开版本

首个对外发布版本。面向 DeepSeek Harness（DSH）桌面版 / Web 版，提供一整套主题个性化能力：
配色方案、对话头像、界面几何微调，以及若干会话增强功能。全部设置集中在插件自己的设置页，
数据通过 DSH 官方配置体系持久化到 profile，不写 localStorage。

### 主题与配色

- **两套色板**：质肤 · 石墨（深色）、质肤 · 云白（浅色）。深浅由色板决定，不跟随系统主题。
  布局保持 DSH 官方原生形态，插件只注入配色 token 与少量功能层样式。
- **局部配色调节**：强调色、灰阶、面板圆角与间距、侧栏宽度与行高、对话气泡圆角、
  内容列宽（可跟随窗口）。
- **换肤弹窗**：会话头部「当前配色」按钮打开自适应网格弹窗，支持键盘关闭、焦点归还与窄屏布局。
- **兼容性自检**：配色通过官方 token 覆盖实现；关键 DOM 契约探针保留，升级后可在高级设置查看状态。

### 对话头像

- 助手正文与用户气泡使用真实 DOM 节点渲染头像。
- 支持上传 PNG / JPEG / WebP（上限 8 MB、1600 万像素），裁剪压缩为 128×128 PNG 后保存。
- 保存最近使用过的 3 张自定义头像，可点击直接切换。
- 「恢复默认」回落到内置的助手头像与用户头像。
- 头像尺寸、圆角可调；有独立总开关。

### 推理等级进度条

- 从当前会话的模型目录读取真实档位，提交后等待官方服务结果；支持方向键、Home/End、取消与失败回退。
- **6 套内置配色**：单色蓝阶（默认）、暖阳、青蓝绿、靛紫粉、石墨灰、珊瑚朱。
- **自定义渐变**：4 个色标（0% / 34% / 67% / 100%）自由取色；任一色标可设为「无色」，
  该站会被跳过，由前后有色站直接平滑过渡。
- **用户自存预设**：把调好的自定义渐变存成命名预设，最多 6 个，可选用、可删除。
- 气泡粒子效果为独立开关，可叠加在任意配色上，默认关闭。

### 会话增强

- **回退对话**：每条用户消息旁的 `↶` 回退到那一轮之前，原文本自动放回输入框，可直接改写后重发。
  走官方 surface replacement，不改写会话日志历史。
- **会话标记**：侧栏会话右键可标「显示待办」`○` / 「重要」`◆`，与官方状态圆点同尺寸对齐，重启后保留。
- **复制到工作区…**：右键把会话复制到另一个工作区（新建派生会话，原名加「（新）」后缀）。
- **会话头部工具**：一键「重载页面」刷新渲染层与插件代码；「冷重启 DSH」关闭并重新启动应用
  （用于需要重新加载 Host 半的场合）。两者是不同操作，界面上分别标注。

### 设置页

- 六个分区归为三组（外观 / 内容与布局 / 系统），组内两列独立堆叠，减少页面占用。
- 强调色只用于当前激活态控件，其余用中性灰。
- 每个取色器支持「无色」，色块上以斜线标记。

### 上架相关修复

- **冷重启不再依赖本机路径**：日志、可执行文件、cookie 清理脚本三处路径改为运行时解析
  （`BUXU_LOG` / `BUXU_EXE` / `BUXU_CLEANER` / `BUXU_DSH_EXE` 环境变量可覆盖）。
  解析不到 DSH 可执行文件时**明确拒绝**真实重启，避免「杀掉却起不来」；
  清理脚本不存在时**跳过清理继续**，不中止流程。
- **界面文案不再写死本机路径**：状态提示改用 Host 半返回的真实日志位置。
- **内部归档路径从源码注释中移除**（改为中性表述）。
- Windows 上 `DETACHED_PROCESS` 下 `pwsh.exe` 无法启动，冷重启 helper 改用 Node 内联脚本实现；
  强杀进程改用按 PID 精确终止，避免 `taskkill /T` 连带杀掉 helper 自身。

### 已知限制

- 冷重启依赖能定位到 DSH 可执行文件；非标准安装位置请用 `BUXU_DSH_EXE` 指定。
- 部分功能使用 DSH 的公开槽与公开服务；官方大版本升级后若结构变化，功能会自动降级而非报错，
  可在设置页「高级 → 兼容性」查看自检状态。
- 暂只内置两套色板（石墨 / 云白）。
