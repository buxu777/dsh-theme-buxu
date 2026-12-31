# 不虚 · 质肤（Buxu Skin）· DeepSeek Harness 主题与换肤插件

[![npm version](https://img.shields.io/npm/v/dsh-theme-buxu.svg)](https://www.npmjs.com/package/dsh-theme-buxu)
[![npm downloads](https://img.shields.io/npm/dm/dsh-theme-buxu.svg)](https://www.npmjs.com/package/dsh-theme-buxu)
[![GitHub stars](https://img.shields.io/github/stars/buxu777/dsh-theme-buxu.svg?style=social)](https://github.com/buxu777/dsh-theme-buxu)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**好用、舒适、耐看**——给 DeepSeek Harness（DSH）换一身能长期用下去的皮。

**18 套成套配色 · 你与助手的头像都能换 · 模型菜单内嵌思考强度滑条 · 零遥测**

![不虚 · 质肤：炭金深色主题、自定义双头像与思考强度星尘渐变滑条](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-cover-hero.png)

## 一眼看懂

- **18 套成套配色，深浅成对**：深色 7 套（默认炭金）+ 浅色 11 套，侧栏 / 底色 / 强调色 / 推荐推理条整套联动；还能自定义最多 6 套，不喜欢的可隐藏或删除。
- **头像随心换，默认不串色**：我的头像与助手头像都能上传、拖动缩放裁剪（240×240 视口）；不换的话，18 套配色下始终是同一张黄底墨镜笑脸。
- **思考强度条**：点开模型菜单，底部直接是「思考强度」渐变滑条（17 套渐变 + 星尘粒子）；输入区模型按钮里还有一枚随档位伸缩的迷你预览条与中文档位。
- **诚实的任务进度**：任务条按「已完成 / 进行中 / 待处理」三态分段着色，只写真实完成数（x/y），不拿 0% / 100% 的虚进度催你。
- **纸纹与玻璃**：深色细密白噪纸纹、浅色同色相颗粒；深色可开「柔和 / 完整」两档玻璃透视，文字对比度守住可读下限。
- **标题栏「余笺」**：在 Windows 标题栏看 DeepSeek 余额、今日用度与峰谷尺（只读，可关闭）。
- **隐私**：主题视觉**不联网、零遥测**；唯一联网的是可关闭的「余笺」（只读查询你自己的余额和用量）。

![18 套内置配色全览：深色 7 套与浅色 11 套的真实强调色](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-palettes-18.png)

## 30 秒安装

**方式 A：DSH 插件市场（推荐）**
打开左侧「插件市场」→ 搜索 `buxu`、`dsh-theme-buxu` 或「不虚质肤」→ 点「安装」。

**方式 B：命令行从 npm 安装**

```sh
dsh plugin --profile desktop add dsh-theme-buxu
```

装好后到 DSH「设置 → 不虚 · 质肤」换配色。其他安装方式（GitHub / Release tgz / 本地目录 / 卸载）见[下方安装](#安装)；要求 DSH `>=0.3.0-alpha.1`（0.3.x / 0.4.x 均可）。

**觉得好用？给个 [⭐ Star](https://github.com/buxu777/dsh-theme-buxu) 就是最好的支持。** 遇到问题或有想要的功能，欢迎到 [Issues](https://github.com/buxu777/dsh-theme-buxu/issues) 提。

<details>
<summary><b>Highlights (English)</b></summary>

**Buxu Skin (不虚 · 质肤)** is a visual theme & interface polish plugin for **DeepSeek Harness (DSH)**:

- **18 built-in dark & light palettes** (Charcoal Gold default) with matching accents, subtle paper grain and optional soft glass — plus up to **6 custom palettes**.
- **Custom chat avatars for both you and the assistant**: upload PNG / JPEG / WebP, crop with drag & wheel zoom (240×240 viewport), switch from your last 3 uploads with one click. By default, your avatar stays the same signature yellow sunglasses smiley across every palette.
- **Thinking-effort slider with 17 gradients & stardust**, readable contrast, honest 3-state task progress, and optional session tools (rewind, pin/todo marks, archive, move workspace).
- **Theme visuals make zero network requests and collect zero telemetry.** The optional title-bar balance note ("余笺") is the only feature that queries DeepSeek's API (to show your own balance), and can be turned off.

</details>


## 为什么装它

- **好用、舒适、适合长期用**。**好用**：模型菜单底部常驻「思考强度」内嵌滑条，拖动吸附、点标签或方向键切档，切档时列表不闪不晃；输入区模型触发器里的小预览条与中文档位（如「最高」）一眼可见；消息操作栏常显，一键回退、会话标记、归档、迁移工作区都在手边。**舒适**：文字对比度守住可读下限，纸纹低对比不抢字，等宽数字、中西文混合字体与会话行高默认开启；换肤直接切换、无过渡动画；星尘与扫光、条材质刻度、玻璃、头像、余笺都能单独关掉。**长期用**：设置随 DSH 配置持久保存，18 套配色看腻了可以换、也能自己配最多 6 套；主题视觉不联网、无遥测。
- **换肤不是换一张背景**。每套配色自带强调色与推荐推理条，切换后侧栏、输入卡、气泡、按钮整体一致；用户头像默认始终是同一张黄底墨镜笑脸、不随皮肤变色；想换成自己的照片或插画，我的头像和助手头像都能上传裁剪。
- **推理强度条会发光，也照豆包重做了操作**。点开模型菜单直接展开模型列表，底部常驻一块安静的「思考强度」区域：标题行 + 渐变细轨 + 纯白圆旋钮 + 逐档中文标签，第 2 档起星尘上浮、第 3 档起加扫光（炭金配色默认 Codex 蓝紫渐变）；拖动吸附、点击标签或方向键切档，提交期间模型列表不闪不晃。输入区的模型触发器里也嵌了一枚 34×8 圆头小预览条（跟随当前渐变、随档位伸缩）与中文档位。不想要可在设置页一键关闭。
- **任务进度不假装能算到百分比**。任务条底部按官方任务状态分段：已完成 = 强调色实心、进行中 = 同色淡染、待处理 = 灰轨（每项一格）；标题后缀只写「已完成 2/5」，不再把「1 进行中 · 4 待处理」显示成 0%、整批完成才跳到 100% 的完成率百分比。
- **有手感的质感**。深色细密白噪纸纹、浅色同色相双尺度颗粒；深色下侧栏、输入卡、右键菜单还可开启「柔和 / 完整」两档玻璃透视；文字对比度始终守住可读下限。
- **长成你想要的样子**。最多 6 套自定义配色（只填侧栏、内容区、强调三个颜色，其余自动推导）；不喜欢的配色可隐藏或彻底删除；我的头像与助手头像都能独立上传图片、拖动与滚轮缩放裁剪，各自记住最近 3 张一键切换。
- **主题之外还管顺手**。用户消息旁一键回退并放回输入框、侧栏待办/重要标记、会话转移到工作区、已归档会话面板、刷新页面/重启应用。全部是可选功能，不点不生效。
- **消息操作栏不再玩捉迷藏**。DSH 默认只在鼠标悬停时才显示消息下方的时间 / 复制 / 回退按钮；质肤让它们常显，并修掉了主题的旧 `bubble` 通配规则把官方 Tooltip 挤成行内元素、导致悬停复制按钮时整行左右闪跳的问题——不碰你的头像，也不改官方按钮的悬停样式。
- **余额写在标题栏里，但不像「余额插件」**。Windows 标题栏右侧多一枚钱袋（默认金色；也可换金币 / 线描钱袋 / 余印）：余额、今日用度、当前峰谷；点开是带纸纹、钤印水印与落款的「余笺」明细卡，含充值 / 赠金拆分、按模型明细和一把峰谷尺。跟随配色走，不用通用药丸框。

## 看看它长什么样

> 内置 **18 套配色**开箱即用，也支持隐藏或彻底删除不常用的配色：精简后换肤弹窗只显示你保留的几套（例如只留 7 套常用），隐藏项可在设置页一键恢复，彻底删除后也能点「恢复全部默认」找回。此外还能新建最多 **6 套自定义配色**。18 套配色全览见上方首屏。

![我的头像与助手头像都能自定义：设置面板、240×240 裁剪弹窗与圆角尺寸效果](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-custom-avatar-crop.png)

![炭金、雾蓝、宣纸三套皮肤同框对比：色值随皮肤变，黄墨镜默认头像始终不串色](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-skins-same-avatar.png)

## 换肤

### 18 套内置配色（默认炭金）

每套配色都自带强调色和推荐的推理强度条，切换配色时一起切换；强调色不可单独修改。

**默认皮肤是炭金，且排深色组第一个**：设置页「整体配色」与头部换肤弹窗里，深色组第一张都是「质肤 · 炭金」，其后是石墨、绯夜、墨绿、藏青、夜紫、橄榄；浅色 11 套顺序不变。

**深色 7 套**

| 配色 | 强调色 | 推荐推理条 |
|---|---|---|
| 质肤 · 炭金（默认，深色组第一） | `#D4A43A` | Codex 蓝紫 |
| 质肤 · 石墨 | `#A5ADB6` | 余烬 |
| 质肤 · 绯夜 | `#D47A80` | 绯焰 |
| 质肤 · 墨绿 | `#6FAE8F` | 苔焰 |
| 质肤 · 藏青 | `#5D8AC6` | 海焰 |
| 质肤 · 夜紫 | `#9B7FD4` | 紫焰 |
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

- **默认皮肤是炭金，且排深色组第一个**：设置页「整体配色」与头部换肤弹窗里，深色组第一张都是「质肤 · 炭金」，其后是石墨、绯夜、墨绿、藏青、夜紫、橄榄；浅色 11 套顺序不变。
- 灰阶倾向可选 中性 / 偏冷 / 偏暖，微调色相偏移。
- 设置页「整体配色」与头部配色按钮都可切换；弹窗按「自定义 → 深色 → 浅色」分组（深色组炭金第一），卡片为 112×76 紧凑单行卡（色块 46px + 名称，无副标题），列数按最大分组的张数自动收敛（最多 6 列）。
- 会话头部右上角显示 18px 迷你色板（侧栏色竖条 + 内容底色 + 强调色三角）+ 当前配色名，点击打开配色弹窗，颜色随当前配色实时变化。

### 自定义配色（最多 6 套）

- 在设置页「整体配色 → 自定义配色」新建：只填 名称（可选，≤24 字）、左侧菜单栏底色、内容区底色、强调色四个输入，其余文字、表面、边框、悬停/选中、纸纹等 token 自动推导。
- 文字对比度自动保证（正文、次级、三级分别按可读性下限挑选明度）；侧栏独立底色时，侧栏内文字与交互色按侧栏底色单独推导，与内容区解耦。
- 每套可原地改名、改色；「使用」即应用，「删除」直接移出（弹窗确认）。正在使用的配色不能删除。
- 自定义配色同样使用统一的用户头像（黄底墨镜笑脸），不另配头像。
- 最多 6 套；`customPalettes` 配置上限 8 KB。

### 隐藏 / 彻底删除内置配色

- 配色卡片右上角「×」：从列表隐藏（当前使用的配色不可隐藏），进入设置页「已隐藏（n 套）」折叠区，可一键「恢复」。
- 在「已隐藏」区可「彻底删除」：记入 `deletedPalettes`，不再出现在已隐藏区，设置页不提供恢复；只能手动改配置或点「恢复全部默认」找回。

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

## 推理强度条

- 17 套内置渐变：Codex 蓝紫（炭金默认，`#3D82F2 → #6A6FEA → #9367E0 → #A351E6`）、余烬、绯焰、琥珀、苔焰、海焰、紫焰、兰焰、烈焰，以及保留的旧版 单色蓝阶、暖阳、青蓝绿、靛紫粉、石墨灰、珊瑚朱、绯红阶、暖棕阶。
- 星尘点颜色跟随当前渐变自动取色（`--buxu-fx-dot` / `--buxu-fx-glow` = 首尾色中点混白 62%）：Codex 蓝紫条上为冷白 `#C9C6F8` + 蓝紫光晕 `rgba(112,106,236,.62)`，橙条上仍为暖白。
- 外观（2026-12-25 重做：改为模型列表内嵌滑条）：**点开模型菜单直接展开模型列表**，列表底部常驻「智能体团队协作 …… 开启/关闭 ›」与「思考强度 …… 当前档」两行（不再有悬停左侧浮层）：思考强度块由标题行（✦ 思考强度 + 当前档名金色加粗）和下方的 8px 渐变细轨（当前配色的推荐渐变，炭金默认 Codex 蓝紫）+ 16px 纯白圆旋钮（可探出轨道两端）+ 逐档中文标签（当前档金色加粗，可点击直接切档）组成，拖动吸附、点轨道、点标签、方向键/Home/End 都能切档；点标题/轨道不会关菜单、也不会跳到官方「推理等级」子页。**智能体团队协作**行：鼠标悬停或键盘聚焦时在菜单左侧弹出官方同款开关浮层（原生开关直接走官方 `agentTeams.setEnabled`，开启/关闭读官方 `agentTeam` 投影；关闭且本对话用过模型时先在面板内确认，取消/Esc 不提交；点行不再关菜单）。档位文案与个数取官方 `reasoning.efforts[]`（含 provider-default 的 Default），3 档 / 4 档 / 5 档都自适应；**显示文案统一用中文**（官方自带 adapter 的英文 Off / Low / High / Max 与 Default 显示为「关闭 / 低 / 高 / 最高 / 默认」，也认 medium→中、xhigh→极高、auto→自动，已中文的原样保留、不认识的档名原样显示）；提交仍用官方 `effort.id`、降级点官方 radio 时按原始 `name` 匹配，绝不把中文当值提交。位置按各档槽位均分（(i+1)/n，最低档也带一小段填充）。拖动仍在档位槽间吸附，松手走官方 `directory.select` 提交，标签点击与方向键/Home/End 切档照旧；提交期间锁定目标档并优先读官方 `directory.store` 的 `current/pending`，不会因目录刷新（catalog `idle/loading` 保留旧值）或旧 `cellValue` 文本而先向左回弹再跳回。Esc 不再被滑条吞掉，交给官方菜单返回上一页。**提交在途时模型列表不闪不晃**：走官方 `directory.select` 期间官方会让模型行 disabled 变暗、把选中行的 ✓ 换成转圈，并因目录刷新在顶部插入「正在刷新模型列表…」把列表整体顶下去再弹回；插件在这段时间给菜单挂 `data-buxu-effort-busy`，只压平这三处过渡外观（状态行不占位、行字保持原色、同格用 mask 补静态 ✓），不动官方状态机、键盘焦点与可访问性属性；官方自己的首次加载/切换模型/报错提示照常显示。
- **模型触发器里的迷你预览条 + 中文档位**（2026-12-25）：输入区模型按钮在模型名与展开箭头之间多一颗 34×8 圆头小胶囊，填充宽度按当前档位占总档数伸缩（5 档 = 20% / 40% / 60% / 80% / 100%，最低档保留 8px 圆头），渐变色标与主滑条同一份并随配色即时联动；右侧档位文字统一中文（「最高」等）。官方英文档位节点只被隐藏、不改写文本，`title` / `aria-label` 原样保留（xdpool 的 `· x0.11` 倍率解析不受影响）；换档、换模型、在途 pending 立即跟随，保存失败自动回滚，官方重建触发器子节点后自动重挂；无 reasoning 的模型只做中文映射不画小条，未知档名保持官方原样；关闭主题时恢复官方原生英文显示。
- 自定义 4 色标渐变（支持某站设为「无色」自动过渡）；可另存命名预设，最多 6 个。
- `effortUserSet=false` 时跟随当前配色的推荐值；手动选过后固定，可点「恢复跟随配色」。
- 「推理条材质与刻度」独立开关（默认关）：填充顶部 45% 白色高光渐变 + 轨道下方 2px 档位小圆点（每档一颗），纯静态、不依赖动画、不受减少动态影响。
- 「星尘与扫光动效」独立开关（**默认开**）：照豆包 buildDust(22) 确定性参数——22 颗 1~2px 星尘从轨道下缘向上浮 24px 并左右微摆（1.0~1.99s，负延迟错开），扫光（38% 宽、1.7s，自填充左侧滑到右侧，与豆包同参数同方向；2026-12-24 修复：旧版动画改 `left` 但静态规则带 `left:-45% !important` 把动画值锁死，导致动画对象在跑、画面却停在填充外——现改动画 `margin-left`，实测逐帧亮点从填充 12% 移到 90%）只在第 3 档及以上运行；第 2 档起显示星尘，最低档无动效（1~2 档模型不会有硬凑的档位）。拖动只写 CSS 变量与两个属性，不逐帧改样式、不读回 Animation、不重建 DOM；关掉后星尘/扫光 `paused` 且透明、零开销。**不**按 `prefers-reduced-motion: reduce` 隐藏：本机关闭系统动画效果（`MinAnimate=0`）后 Chromium 恒报 reduce，若照它隐藏真机就看不到动效；动效归用户显式开关管（沿用 2026-12-18 取舍）。

## 对话头像

![自定义对话头像：我的头像与助手头像独立换图、240×240 裁剪视口、尺寸与圆角调节](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-custom-avatar-crop.png)

- **我的头像、助手头像都能换成自己喜欢的图**：设置页「对话头像」里分「我的头像」和「助手头像」两栏独立设置。默认是你的专属黄底墨镜笑脸在右侧，透明底小鲸鱼在左侧陪你写代码。
- **上传即裁，所见即所得**：支持 PNG / JPEG / WebP（单张 ≤ 8 MB、≤ 1600 万像素）。点「上传图片」后会先弹出「调整头像」窗口（240×240 裁剪视口）：**拖动图片定位、鼠标滚轮以指针处为中心缩放**，也可以拉下方的「缩放」滑块（1.0×–3.0×），满意后点「使用这张」即可（自动导出为 128×128 PNG）。
- **最近 3 张历史，点一下就换**：两套头像各自记住最近上传的 3 张图，直接点缩略图就能切换、不用再走一遍上传裁剪；想换回原装的点「恢复默认」。如果图片格式不对、超出大小/像素限制或保存失败，会明确提示原因并**保留原头像，绝不假装换成功**。
- **大小与圆角随手调，也能一键关掉**：头像尺寸 **18–56 px**（默认 `48 px`）、圆角 **0–50%**（默认 `12%`，拉到 `50%` 就是正圆头像）；关掉「显示对话头像」开关后，头像和旁边的留白一起收干净。
- **助手多段回复「首尾大、中间小」**：一轮回复里助手的第一段与最后一段头像用你设定的尺寸，中间段落自动缩小到 `18 px` 基准（随正文字号微调）并降低不透明度，文字左边距保持固定不会左右乱跳——长回复看着更连贯、不抢字。
- **换肤不换脸，全配色不串色**：内置用户头像在全部 18 套配色、深色 / 浅色切换以及你自己的自定义配色下，**始终是同一张黄底墨镜笑脸原图**，不跟着皮肤改色、不重新生成。

![换肤不换头像：炭金、雾蓝、宣纸三套配色下同一张黄墨镜头像保持不变](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/v2-skins-same-avatar.png)

## 会话工具

![炭金配色下的对话：最新用户消息旁的 ↶ 回退按钮](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/06-chat-tanjin.png)

- **回退对话**：最新一条用户消息旁出现 `↶` 按钮（注册官方 `conversation.chat.user-actions` 槽）。点击调用 Host 命令 `/buxu-rewind`，用 surface replacement（追加 marker）把该消息及之后内容从可见 surface 隐藏，原文本放回输入框。不改写/删除既有会话日志；更早的用户消息不显示该按钮。
- **会话标记**：侧栏会话右键「显示待办」`○` / 「标记重要」`◆`，存 `sessionMarks`，重启后保留；按当前配色深浅取亮/暗档语义色。
- **转移到工作区…**：侧栏会话右键菜单选择目标工作区，真正把该会话迁到目标工作区（改会话归属并搬目录，先写 journal，旧目录备份到 `_buxu_move_backup`）。会先关闭 DSH，迁移后自动重新启动；下次启动时若发现未完成迁移，只在 Host 日志里告警，不自动改动。
- **已归档**：侧栏底部「已归档」面板，支持搜索、恢复、重命名、分叉会话、复制 Session ID、恢复并打开。
- **刷新页面 / 热重载插件 / 重启应用**：会话头部右上角按钮。刷新只重载渲染层；热重载用 DSH 自带 HMR 在当前进程内换掉本插件模块再刷新界面（实测从确认到界面刷新完约 3–4 秒，其中普通页面刷新本身约 2.5 秒；不关闭 DSH、不换进程，需 DSH 0.2.1+）；重启会关闭并重新启动整个 DSH 应用（热重载无效或改了包元数据 / 注入声明时用）。

## 标题栏 · 余笺

Windows 桌面标题栏右侧（「应用 / 编辑」同一行、窗口按钮左边）常驻一枚图标与两段读数：`余额 ¥xx.xx`、`今日 ≈ ¥x.xx`、`● 峰期 / 谷期`。点开是一张带纸纹、印章水印与「不虚 · 质肤」落款的明细笺。

![炭金配色下标题栏右侧的余笺：金色钱袋 + 余额 ¥7.81 + 今日 ≈ ¥5.04 + 谷期](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/07-yujian-slip.png)

![点开后是一张带纸纹的余笺：余额拆分、今日用度估算、按模型明细与 24 小时峰谷尺](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/08-yujian-open.png)

- **图标**：默认是**金色钱袋**（用户提供的图片，原图自带透明底；去掉透明边后按 96px 高 Lanczos 重采样、内嵌为 data URI，不依赖外部文件）；设置里还能一键换「金币」（Phosphor Icons `coins-fill`，MIT）、「线描钱袋」（Tabler Icons `moneybag`，MIT）或原版「余」字印。徽章和明细卡标题同步换图；金币 / 线袋 / 余印走配色强调色（浅色主题自动加深），钱袋图保留原色并带一层很轻的投影。

- **余额**：与 DSH「设置 → 账户」同源的账号钱包（充值 + 赠金拆分）。显示按分向下取整，与 DSH 账户页的 `formatBalance` 一致——宁少一分，不多一分。未登录或账号接口不可用时，回退读取 `DEEPSEEK_API_KEY` 的 `/user/balance`；都拿不到时不显示。
- **今日用度（估算）**：用 Host-only 的 DeepSeek 账号会话读取当天全账号用量，按小时桶的北京时间峰 / 谷档与官方人民币价目表估算；展示请求数、缓存命中 / 未命中 / 输出 tokens，可展开「按模型明细」。有未定价模型时显示 `≥` 并列出未计入的模型，不假装算全；最终以平台账单为准。
- **峰谷尺**：一条 24 小时刻度尺标出 09:00–12:00、14:00–18:00 两段峰时与当前位置，显示当前峰 / 谷、下次切换时间与倒计时。工作日两段峰时；周末及法定节假日全天谷价（调休上班的周末仍按周末谷价）。内置 2026–2027 年放假日期表。
- **刷新与失败态**：每 60 秒自动刷新；页面重新可见时刷新；点「刷新」立即拉取。首屏没读完前不显示（不闪 `0`）；取不到时显示 `--`，不拿 0 冒充余额；刷新失败保留上次读数并标「未更新」；跨到新的北京自然日后不沿用前一天的用度。未登录 DeepSeek 账号且没有可用的 Key 时，整枚小笺自动隐藏。
- **只读与隐私**：凭据只在 Host 进程内使用；浏览器只收到清洗后的金额、token 汇总与公开日历。不写文件、不打印日志、无遥测。路由为同源 `/dsh-theme-buxu/yujian.json`（GET 读缓存，POST 强制刷新），沿用 DSH `webServer` 的默认认证准入。明细里的「用量明细 / 去充值」链接来自 DSH 的账号链接。
- **位置与姿态**：只在 Windows 桌面（`html[data-windows-titlebar]`）出现；浏览器 / macOS 不显示。收起态没有外框，只有 hover / 展开时才浮出墨底与笔锋下划线；挂在 `shell.overlay` 上（与「已归档」面板同层），不修改官方标题栏。使用 DSH 语义 token 与质肤自己的 `--buxu-*` 变量，18 套配色与深浅自动适配。
- **局限**：官方没有标题栏专属插槽，小笺固定在 `top: 6px; right: 146px`（全屏时 `right: 20px`）；DSH 若改标题栏高度或原生按钮宽度，需要复核这两个值。今日用度依赖平台用量端点（不是长期承诺的公开 API），官方改版时可能失效并显示「未更新」。内置价目与节假日表需要随官方更新（见 `lib/yujian.js`）。

## 设置页

- 注册在 DSH 官方 `settings.section` 槽（id `dsh-theme-buxu`），共 7 个分区：主题总开关、整体配色、推理强度条配色、布局与尺寸、对话头像、标题栏 · 余笺、高级（重绘、恢复全部默认）。
- 可调几何：侧栏宽度 264–420 px、侧栏行高 24–40 px、内容列最大宽度 680–1600 px、内容列跟随窗口缩放。
- 「标题栏 · 余笺」有一个总开关（默认开）和图标四选（金色钱袋 / 金币 / 线描钱袋 / 余印，默认金色钱袋）；关闭后小笺立即消失，也不会再发起余笺请求。
- 「恢复全部默认」重置主题、配色、几何、推理条、自定义头像与余笺开关 / 图标（含自定义配色 / 隐藏 / 删除列表）。

## 安装

本插件同时发布在 [npm](https://www.npmjs.com/package/dsh-theme-buxu)（包名 `dsh-theme-buxu`）与 GitHub。

插件图标是用户提供的「墨镜笑脸」：黄底、黑色墨镜与微笑，180×180 圆角 PNG（`assets/icon-180.png`），在 DSH 已安装插件列表、插件详情页和 awesome-dsh-plugin 市场条目的 `icon` 处显示。

命令行从 npm 安装（或升级）：

```sh
dsh plugin --profile desktop add dsh-theme-buxu
```

> 注：`dsh plugin add` 走 pnpm；据 awesome-dsh-plugin 的贡献指南，pnpm 11 可能暂时解析到发布超过 24 小时的版本。刚发版后急着要新版，请直接用下面的 GitHub / Release 安装方式，或显式写 `dsh-theme-buxu@0.22.1`。

命令行从 GitHub 安装：

```sh
dsh plugin --profile desktop add github:buxu777/dsh-theme-buxu
```

或从 Release 的 tgz 安装：

```sh
dsh plugin --profile desktop add https://github.com/buxu777/dsh-theme-buxu/releases/download/v0.22.1/dsh-theme-buxu-0.22.1.tgz
```

从本地目录安装：

```sh
dsh plugin --profile desktop add <本地路径>
```

卸载：

```sh
dsh plugin --profile desktop remove dsh-theme-buxu
```

修改客户端代码后在弹窗点「刷新页面」；只改了插件代码也可以点「热重载插件」原地生效（实测点确认到页面刷新完约 3–4 秒，不关 DSH；需要 DSH 自带 HMR 服务，旧版本会提示改用「重启应用」）；包元数据或注入声明改动仍需重启 DSH。

0.22.1 更新：默认对话头像尺寸由 26 px 调大到 48 px（助手首/尾段与「我」的头像；中间段仍为 18 px），气泡留白、居中与圆角随尺寸自动适配；可在设置页随时改回 18–56 px 任意值。详见 CHANGELOG。

0.22.0 更新：默认助手头像换成透明底动态鲸鱼 GIF（256×256、40 帧、2 秒循环，带气泡动效）；插件页右上方新增「GitHub 点星」与「反馈 / 建议」入口——点星与反馈都由本机 DSH 的 Host 侧经 GitHub API 完成（复用本机 `gh` 登录态，无凭据时降级为打开仓库或复制反馈内容），浏览器再也不用直连 github.com。同时保留 0.21.3 对 DSH 0.4.0-rc.2 CSS Modules 新类名的全部适配；详见 CHANGELOG。

0.21.3 更新：适配 DSH 0.4.0-rc.2 的 CSS Modules 新类名（`hash_name`）——修复消息操作栏「常显」、代码块头部语言标签/按钮样式、扫光防重影、附件移除按钮在 0.4 下失效；0.3 旧类名同时保留兼容。并同步 0.21.1 折叠回复展开补扫头像、0.21.2 放宽 `engines.dsh` 与触发器档位兼容的全部修复；详见 CHANGELOG。

0.21.0 更新：右上角刷新/重启弹窗加入「热重载插件」——借 DSH 自带 HMR 在当前进程内换掉本插件模块并刷新页面，实测约 3–4 秒、不关闭 DSH（其中普通页面刷新约 2.5 秒）；先做语法/相对导入预检再替换，失败不破坏旧版本；弹窗改为「刷新页面 / 热重载插件 / 重启应用」三项并带风险二次确认。详见 CHANGELOG。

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
- 重启功能本身不联网、不上传任何数据，不发起网络请求（「余笺」的只读账户查询是独立功能，见上文）。
- 不修改 `cordis.patch.yml`（配置只通过官方 `configForms` 写入），除你主动触发的操作外不改动会话数据。

## 关于「热重载插件」

它借 DSH 内置的 HMR 服务（`@deepseek-ai/dsh-hmr`，DSH 0.2.1+）在原地替换本插件模块，不关闭进程、不重启应用：

- 先对比 `lib/` 文件快照，只对改动过的文件做预检（相对导入是否存在 + `node --check` 语法检查）；预检不通过直接返回原因，旧版本继续运行。
- 预检通过后调用 `hmr.runExclusive(() => hmr.reconcileProfile())`，让 DSH 逐出改动的模块并重启本插件条目；客户端收到成功结果后刷新页面。只改了 `client.js` 时无需替换 Host 实例，刷新页面即可。若 `reconcileProfile()` 返回时本插件实例还没被释放（HMR 没动本插件），立即返回，不会空等新实例；按实例 id 是否变化判断是否真的替换成功。
- 实测耗时（本机 DSH 桌面版）：无改动时 POST 约 0.5 秒返回 `current`；改 Host 模块时约 1.3 秒返回 `reloaded` 且实例 id 更换（DSH 进程 PID 不变）；从点确认到页面刷新完约 3.3 秒。作为参照，普通「刷新页面」基线本身约 2.5 秒，所以比市场「重载市场」日志里的约 0.9 秒长，多出的主要是完整页面重载耗时。
- 路由：`POST /dsh-theme-buxu/hot-reload`（要求请求头 `x-buxu-hot-reload: 1` 且同源）与只读的 `GET /dsh-theme-buxu/hot-reload-status`（排队时客户端轮询它，看到服务实例更换后再刷新），都沿用 webServer 的默认认证准入。
- 正在生成的回复或工具调用可能被热重载中断，所以点击后先弹二次确认；若 HMR 排队超过 5 秒会显示「已排队」并自动轮询，最长等 20 秒。
- 什么时候仍需「重启应用」：没有 HMR 的旧版 DSH、改动涉及包元数据 / 注入声明、或有宿主模块被 HMR 标记为必须重启时；这些情况会明确提示，不会假装修好。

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
- `yujianEnabled`：标题栏「余笺」开关（默认 `true`）；改它不会触发当前值丢失，由 configForms 持久化。
- `yujianIcon`：标题栏「余笺」图标（`bag` 默认 / `coins` / `line` / `seal`）；同样由 configForms 持久化，非法值回落 `bag`。
- 本地 `localStorage` 仅用于一次性迁移旧版头像与配色兜底备份，不写远程存储。

## 兼容性

- `engines.dsh`: `>=0.3.0-alpha.1`（在 DSH 0.3.0-rc.2 上开发与验证；rc.3 / rc.4 上完成运行时复核：插件加载、6 个官方槽占位与配置 schema 均正常；0.4.0-rc.1 / rc.2 复核：DSH 0.4 新增 `engines.dsh` 兼容性预检，旧范围 `^0.3.0-alpha.1` 会整包跳过，放宽后正常加载，主题 token、思考强度滑条、团队浮层与头像挂载点均在；0.4 把模型触发器档位节点 `_triggerEffort` 改名为 `_triggerCaption`，已双名兼容；0.4 的 CSS Modules 类名由 `_hash_name` 改为 `hash_name`，操作栏/代码块/扫光/移除按钮等选择器已新旧双兼容，见 0.21.3）。
- 插件引用的 `--dsw-*` token 已对 DSH 0.3.0-rc.4 客户端包逐项核对：不存在的旧变量名已替换为官方 `--dsw-alias-state-error-primary`，错误边界面板完全使用写死颜色（不依赖 token）。
- 主题 token 通过官方 `--dsw-alias-*` 注入；会话按钮使用官方槽（`conversation.chat.user-actions`、`conversation.session.header.utilities`、`sidebar.session.row.leading`、`sidebar.panellist`、`sidebar.footer.action`、`shell.overlay`、`settings.section`）。
- 标题栏「余笺」通过可选的 `ctx.inject(['webServer', 'deepseekAccount'])` 挂载；缺少任一服务（如非 Web profile）时静默不挂载，主题和其它功能照常。DSH 0.3.0-rc.4 上已实测余额 / 今日用度 / 峰谷 / 刷新 / 开关 / 深浅配色。
- 主题本身不联网、无遥测；只有「余笺」在 Host 侧只读访问 DeepSeek 账号 / 平台用量接口（以及可选的 `DEEPSEEK_API_KEY` 余额回退）。除回退 marker 与会话转移外，不写任何数据（余笺纯只读）。

## 扩展

- `lib/client.js` 的 `PALETTES` 是配色注册表：每套含 `scheme`、`label`、`accent`、`effort`、`layout` 与 `colors`（23 个颜色键：`bgBase`、`bg1`~`bg3`、`sidebar`、`composer`、`bubble`、`right`、`select`、`hover`、`text`、`text2`、`text3`、`project`、`card`、`caption`、`dimmed`、`accent`、`border`、`cardBorder`、`warn`、`hairline`、`panelEdge`）。
- 新增一套内置配色需要同步三处：`lib/client.js` 的 `PALETTES`、`paletteOrder()` 的 `preferred` 顺序、`lib/index.js` 的 `PALETTE_IDS`；再补 `PAPER_TILES` 纸纹。配色不再各配头像：内置用户头像全配色统一为 `BUILTIN_AVATAR_USER`（换头像只改这一个常量）。
- 推理条渐变表 `EFFORT_GRADIENTS`，新 id 需同时加入 `lib/index.js` 的 `EFFORT_GRADIENT_IDS`。
- 几何与滑块默认值由客户端 `GEO` 和 `lib/index.js` 的 schema 两处声明，需保持一致（`node --check` 之外请核对）。
- 运行时内存缓存有上限：`_paletteColorCache` 256 条 LRU、`_customPaperTileCache` 64 条 FIFO（防止长时间调色/换肤时无界增长）。
- 标题栏「余笺」：纯逻辑在 `lib/yujian.js`（峰谷 / 节假日 / 价目 / 用量折叠 / 钱包归一）；Host 路由与缓存、失败保留在 `lib/yujian-host.js`；界面在 `lib/client.js` 的「标题栏余笺」段。改价改 `YJ_PRICE_TABLE`；新年放假安排改 `YJ_HOLIDAYS_<年份>`（同时更新 `YJ_DEFAULT_HOLIDAYS`）。

## 设计原则

1. **克制**：纯色/平直表面为主，层次来自明度阶梯；纹理与玻璃是可选增强而非主体。
2. **成套**：配色决定强调色与推荐推理条，切换后整题一致。
3. **文字可读优先**：正文颜色不随强调色漂移；自定义配色自动保证对比度下限。
4. **功能语义色稳定**：待办蓝、重要橙不随主题变色，只按深浅分档。
5. **无遥测；只读联网**：主题与其余功能零网络；只有标题栏「余笺」对 DeepSeek 官方账号 / 用量接口做只读查询，不写、不上传。

## 许可证

MIT，见 [LICENSE](LICENSE)。
