# dsh-theme-buxu · 不虚 · 质肤

DeepSeek Harness（DSH）的主题与界面个性化插件：18 套内置配色、可自定义配色、纸纹与透视玻璃质感、按配色自适应的对话头像与推理强度条，以及回退、归档、会话标记、重启等会话工具。所有选项都在 DSH 设置页的「不虚 · 质肤」分区里调整。

![炭金配色下的新会话页](screenshots/01-tanjin.png)

## 功能

### 18 套内置配色（默认炭金）

每套配色都自带强调色和推荐的推理强度条，切换配色时一起切换；强调色不可单独修改。

**深色 7 套**

| 配色 | 强调色 | 推荐推理条 |
|---|---|---|
| 质肤 · 炭金（默认） | `#D4A43A` | Codex 蓝紫 |
| 质肤 · 石墨 | `#A5ADB6` | 余烬 |
| 质肤 · 藏青 | `#5D8AC6` | 海焰 |
| 质肤 · 夜紫 | `#9B7FD4` | 紫焰 |
| 质肤 · 绯夜 | `#D47A80` | 绯焰 |
| 质肤 · 墨绿 | `#6FAE8F` | 苔焰 |
| 质肤 · 橄榄 | `#EECEB3` | 苔焰 |

**浅色 11 套**

| 配色 | 强调色 | 推荐推理条 |
|---|---|---|
| 质肤 · 豆沙 | `#A3504E` | 绯焰 |
| 质肤 · 杏粉 | `#B5714A` | 琥珀 |
| 质肤 · 奶茶 | `#8E5E3A` | 琥珀 |
| 质肤 · 宣纸 | `#8D5E35` | 琥珀 |
| 质肤 · 竹青 | `#5C8055` | 苔焰 |
| 质肤 · 鼠尾草 | `#467A5E` | 苔焰 |
| 质肤 · 雾蓝 | `#436A9A` | 海焰 |
| 质肤 · 云白 | `#465F72` | 余烬 |
| 质肤 · 熏衣草 | `#6454A0` | 紫焰 |
| 质肤 · 烟紫 | `#7059A6` | 紫焰 |
| 质肤 · 藕荷 | `#8E5A84` | 兰焰 |

- 配色全部通过官方 `--dsw-alias-*` token 注入，`layout` 均为 `plain`，不改写官方布局结构。
- 灰阶倾向可选 中性 / 偏冷 / 偏暖，微调色相偏移。
- 设置页「整体配色」与头部配色按钮都可切换配色；弹窗按「自定义 → 深色 → 浅色」分组展示，卡片为 112×76 紧凑单行卡（色块 46px + 名称，无副标题），列数按最大分组的张数自动收敛（最多 6 列）。

### 自定义配色（最多 6 套）

![设置页中的自定义配色](screenshots/03-custom-palette.png)

- 在设置页「整体配色 → 自定义配色」中新建：只填 名称（可选，≤24 字）、左侧菜单栏底色、内容区底色、强调色四个输入，其余文字、表面、边框、悬停/选中、纸纹等 token 自动推导。
- 文字对比度自动保证（正文、次级、三级分别按可读性下限挑选明度）；侧栏独立底色时，侧栏内文字与交互色按侧栏底色单独推导，与内容区解耦。
- 每套自定义配色可原地改名、改色；「使用」即应用，「删除」直接移出（弹窗确认）。当前正在使用的自定义配色不能删除。
- 自定义配色没有专属头像，按内容区深浅借用默认深浅配色的头像。
- 最多 6 套；`customPalettes` 配置上限 8 KB。

### 隐藏 / 彻底删除内置配色

- 配色卡片右上角「×」：从列表隐藏（当前使用的配色不可隐藏），进入设置页「已隐藏（n 套）」折叠区，可一键「恢复」。
- 在「已隐藏」区可「彻底删除」：记入 `deletedPalettes`，不再出现在已隐藏区，设置页不提供恢复；只能手动改配置或点「恢复全部默认」找回。
- 三组改动都走 Host 配置持久化。

### 纸纹质感

- 18 套内置配色统一启用 64px 重复纸纹：深色 7 套用 1px 细密白噪（v8，目标 sd 2.3/3.1）；浅色 11 套用 v10 同色相双尺度颗粒（低频云斑 σ≈1.6 权重 0.20 + 高频细粒 σ≈0.35 权重 0.80，目标 sd 1.8，每套独立 seed 与细微方向差异）——颗粒只改变底色明度、不拉灰。自定义配色运行时按底色亮度生成同口径纸纹（浅色走同色相等量颗粒，深色走灰阶白噪）。
- 作用于主内容区、底部输入区（`composerSeat`）、插件页等背景；插件页的直接子元素被提升到 `z-index: 1`，纸纹始终在文字下方；始终开启，无单独开关。

### 透视质感（玻璃）

- 三档：关闭 / 柔和（默认）/ 完整。仅对深色配色生效，浅色自动按纯色渲染。
- 作用于左侧栏、输入卡与右键菜单；正文气泡、代码块、弹窗表面保持实色。系统开启「降低透明度」时回退为近似实色。
- 不提供窗口级透视（插件拿不到窗口材质权限）。

### 排印与浮层

- 排印优化（默认开）：等宽数字、中西文混合字体栈、会话正文行高；温和声明，官方显式覆盖处自动让位。
- 浮层三档中性阴影只给菜单/弹窗/大面板，内容区保持全平。
- 换肤不做过渡动画，直接切换。

### 对话头像

![设置页](screenshots/02-settings.png)

- 用户内置头像：每套内置配色一张「太阳镜笑脸」（96×96 PNG），底色取该配色的强调色。
- 助手内置头像：128×128 鲸鱼图。
- 支持上传 PNG / JPEG / WebP（单张 ≤ 8 MB、≤ 1600 万像素），拖动/滚轮裁剪并导出 128×128 PNG；保留最近 3 张历史可直接切换；「恢复默认」回落到内置头像。
- 头像尺寸 18–56 px（默认 26），圆角 0–50%（默认 12%）；可在设置页关闭对话头像显示。

### 推理强度条配色

- 17 套内置渐变：Codex 蓝紫（炭金默认，`#3D82F2 → #6A6FEA → #9367E0 → #A351E6`）、余烬、绯焰、琥珀、苔焰、海焰、紫焰、兰焰、烈焰，以及保留的旧版 单色蓝阶、暖阳、青蓝绿、靛紫粉、石墨灰、珊瑚朱、绯红阶、暖棕阶。
- 星尘点颜色跟随当前渐变自动取色（--buxu-fx-dot / --buxu-fx-glow = 首尾色中点混白 62%）：Codex 蓝紫条上为冷白 `#C9C6F8` + 蓝紫光晕 `rgba(112,106,236,.62)`，橙条上仍为暖白。
- 自定义 4 色标渐变（支持某站设为「无色」自动过渡）；可另存命名预设，最多 6 个。
- `effortUserSet=false` 时跟随当前配色的推荐值；手动选过后固定，可点「恢复跟随配色」。
- 「推理条材质与刻度」独立开关（默认关）：镜面高光 + 档位圆点（2px），纯静态无动画。旋钮 16px 白色实心圆，用 clamp 内缩 8px，0%/100% 档位不会被轨道裁成半圆。
- 「星尘粒子动效」独立开关（**默认开**，Codex 风格）：推理条填充区内 22 颗星尘（确定性相位/高度、CSS transform 合成动画），位置越高能量越强：≤1/3 无、2/3 约 0.5、满档 1；星云辉光 + 45% 宽的扫光在约 45% 档位以上出现。拖动时只改 CSS 变量与 `Animation.playbackRate`（0.55×~2×，duration 不变 → 不回退），不重建 DOM；关掉后动画 `paused`、零开销；系统「减少动态」下隐藏扫光、保留星尘。

### 会话增强

- **回退对话**：最新一条用户消息旁出现 `↶` 按钮（注册官方 `conversation.chat.user-actions` 槽）。点击调用 Host 命令 `/buxu-rewind`，用 surface replacement（追加 marker）把该消息及之后内容从可见 surface 隐藏，原文本放回输入框。不改写/删除既有会话日志；更早的用户消息不显示该按钮。
- **会话标记**：侧栏会话右键「显示待办」`○` / 「标记重要」`◆`，存 `sessionMarks`，重启后保留；按当前配色深浅取亮/暗档语义色。
- **转移到工作区…**：侧栏会话右键菜单选择目标工作区，真正把该会话迁到目标工作区（改会话归属并搬目录，先写 journal，旧目录备份到 `_buxu_move_backup`）。会先关闭 DSH，迁移后自动重新启动；下次启动时若发现未完成迁移，只在 Host 日志里告警，不自动改动。
- **已归档**：侧栏底部「已归档」面板，支持搜索、恢复、重命名、分叉会话、复制 Session ID、恢复并打开。
- **刷新页面 / 重启应用**：会话头部右上角按钮。刷新只重载渲染层；重启会关闭并重新启动整个 DSH 应用（需重新加载 Host 半时用）。
- **头部配色按钮**：会话头部右上角显示 18px 迷你色板（左侧栏色竖条 26% + 内容底色 + 强调色三角形）+ 当前配色名 + 下拉箭头，点击打开配色弹窗；颜色随当前配色实时变化。

### 设置页

- 注册在 DSH 官方 `settings.section` 槽（id `dsh-theme-buxu`），共 6 个分区：主题总开关、整体配色、推理强度条配色、布局与尺寸、对话头像、高级（重绘、恢复全部默认）。
- 可调几何：侧栏宽度 264–420 px、侧栏行高 24–40 px、内容列最大宽度 680–1600 px、内容列跟随窗口缩放。
- 「恢复全部默认」重置主题、配色、几何、推理条与自定义头像（含自定义配色 / 隐藏 / 删除列表）。

## 安装

本插件通过 GitHub 分发（npm 上没有同名包）。

命令行从 GitHub 安装：

```sh
dsh plugin --profile desktop add github:buxu777/dsh-theme-buxu
```

或从 Release 的 tgz 安装（发布对应版本后可用）：

```sh
dsh plugin --profile desktop add https://github.com/buxu777/dsh-theme-buxu/releases/download/v0.14.0/dsh-theme-buxu-0.14.0.tgz
```

从本地目录安装：

```sh
dsh plugin --profile desktop add <本地路径>
```

卸载：

```sh
dsh plugin --profile desktop remove dsh-theme-buxu
```

修改客户端代码后在现有窗口按 F5 重新加载即可；修改 Host 半、包元数据或注入声明后需要重启 DSH。

## 关于「重启应用」

插件包含一个关闭并重新启动 DSH 的功能。它**会终止当前 DSH 实例的进程**，所以明确说明它做什么、不做什么：

**做什么**

- 仅在你主动点击「重启应用」并在二次确认里确认后才执行；点击时先由 Host 做一次前置检查（能否解析 DSH 可执行文件、Node 可执行文件），不通过会直接显示原因。
- 按钮先向 Host 领一张一次性票据（30 秒有效、绑定当前会话），再调用 `/buxu-restart`；手敲命令不带有效票据会被拒绝。
- 只终止本实例的进程（按宿主 PID 树收集的 PID 列表逐个 `taskkill /F /PID`），不退化为按映像名杀全部进程。
- 关闭后由 detached 的 Node helper 等待旧进程退出、可选清理认证 cookie、重新拉起 DSH；结果写入系统临时目录的 `dsh-theme-buxu-restart.json`，过程日志写入 `dsh-theme-buxu-restart.log`。
- 助手在寻找 `DeepSeek Harness.exe` 时按：`BUXU_DSH_EXE` 环境变量 → 当前进程「DeepSeek Harness.exe」→ 同目录同名 exe 推导；全部落空时拒绝真实重启，避免「杀了却起不来」。

**不做什么**

- 不自动执行，没有定时器、启动钩子或后台任务会触发。
- 不联网，不上传任何数据；插件代码里没有任何网络请求。
- 不修改 `cordis.patch.yml`（配置只通过官方 `configForms` 写入），除你主动触发的操作外不改动会话数据。

## 环境变量（冷重启 / 转移）

| 变量 | 作用 | 默认 |
|---|---|---|
| `BUXU_DSH_EXE` | 指定新实例要启动的 DSH 可执行文件 | 从当前进程推导 |
| `BUXU_CLEANER` | 可选：重启前执行的认证 cookie 清理脚本（`.ps1`） | 依次尝试 `%USERPROFILE%\wb-tools\clean_dsh_auth_cookies.ps1`、`%DSH_HOME%\tools\clean_dsh_auth_cookies.ps1`；都没有则跳过 |

> 为什么需要清理 cookie：桌面版 DSH 每次启动监听新的随机端口，认证 cookie 名随端口变化、30 天才过期；累积约 70 条后 welcome 认证会失败。该清理脚本属于用户自备，插件不附带。
>
> 日志与结果文件固定写在系统临时目录（Windows 通常是 `%TEMP%`），文件名：`dsh-theme-buxu-restart.log` / `.json`、`dsh-theme-buxu-move.log` / `.json`。

## 配置与持久化

- Host 配置入口为 `ui-theme-buxu`（不是包名 `dsh-theme-buxu`），字段声明在 `lib/index.js` 的 `BuxuSettingsFields`，通过官方 settings / configForms 读写。
- 客户端采用乐观预览 + Host 校验 + 失败回读；配置不可用时显示「临时预览」，不承诺重启后保留。
- 配置里与配色相关的 JSON 字符串字段：`customPalettes`（自定义配色定义）、`hiddenPalettes`（隐藏）、`deletedPalettes`（彻底删除）、`sessionMarks`（会话标记）、`effortUserPresets`（推理条预设）、头像历史。均为纯文本 JSON，解析失败时逐项丢弃，不影响其余功能。
- 兼容保留但已不生效的字段：`accent` / `accentUserSet`（强调色现由配色决定）、`avatarShape` / `avatarRing`（头像无形态切换与外框）、`panelRadius` / `panelGutter` / `topStrip` / `toolbarHeight` / `bubbleRadius`（旧几何层已剥离）、`contractGuard`（降级探针已删除）。保留它们只为老配置不解析失败。
- 本地 `localStorage` 仅用于一次性迁移旧版头像与配色兜底备份，不写远程存储。

## 兼容性

- `engines.dsh`: `^0.3.0-alpha.1`（在 DSH 0.3.0-rc.2 上开发与验证；rc.3 / rc.4 上完成运行时复核：插件加载、6 个官方槽占位与配置 schema 均正常）。
- 插件引用的 `--dsw-*` token 已对 DSH 0.3.0-rc.4 客户端包逐项核对：不存在的旧变量名已替换为官方 `--dsw-alias-state-error-primary`，错误边界面板完全使用写死颜色（不依赖 token）。
- 主题 token 通过官方 `--dsw-alias-*` 注入；会话按钮使用官方槽（`conversation.chat.user-actions`、`conversation.session.header.utilities`、`sidebar.session.row.leading`、`sidebar.panellist`、`sidebar.footer.action`、`settings.section`）。
- 无网络请求、无遥测；除回退 marker 与会话转移外不写会话数据。

## 扩展

- `lib/client.js` 的 `PALETTES` 是配色注册表：每套含 `scheme`、`label`、`accent`、`effort`、`layout` 与 `colors`（23 个颜色键：`bgBase`、`bg1`~`bg3`、`sidebar`、`composer`、`bubble`、`right`、`select`、`hover`、`text`、`text2`、`text3`、`project`、`card`、`caption`、`dimmed`、`accent`、`border`、`cardBorder`、`warn`、`hairline`、`panelEdge`）。
- 新增一套内置配色需要同步三处：`lib/client.js` 的 `PALETTES`、`paletteOrder()` 的 `preferred` 顺序、`lib/index.js` 的 `PALETTE_IDS`；若要随包提供头像，再加 `AVATAR_SUN_<ID>` 并登记到 `AVATAR_BY_PALETTE`，同时补 `PAPER_TILES` 纸纹。
- 推理条渐变表 `EFFORT_GRADIENTS`，新 id 需同时加入 `lib/index.js` 的 `EFFORT_GRADIENT_IDS`。
- 几何与滑块默认值由客户端 `GEO` 和 `lib/index.js` 的 schema 两处声明，需保持一致（`node --check` 之外请核对）。
- 运行时内存缓存有上限：`_paletteColorCache` 256 条 LRU、`_customPaperTileCache` 64 条 FIFO（防止长时间调色/换肤时无界增长）。

## 设计原则

1. **克制**：纯色/平直表面为主，层次来自明度阶梯；纹理与玻璃是可选增强而非主体。
2. **成套**：配色决定强调色与推荐推理条，切换后整题一致。
3. **文字可读优先**：正文颜色不随强调色漂移；自定义配色自动保证对比度下限。
4. **功能语义色稳定**：待办蓝、重要橙不随主题变色，只按深浅分档。
5. **零网络、零遥测**。

## 许可证

MIT，见 [LICENSE](LICENSE)。
