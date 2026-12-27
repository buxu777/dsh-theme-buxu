# 不虚 · 质肤 · 发布模板与上架清单

> 目标：让第一次看到插件的人，30 秒内知道「这是什么、好不好看、怎么装」，并愿意点 Star。
> 每次发版，GitHub Release、npm、awesome-dsh-plugin（dsh-market 目录）、dsh.so 四处都要更新。

## 一、Release 标题公式

```
不虚 · 质肤 vX.Y.Z · 一句话说清用户能得到什么
```

- ✅ 好的：`不虚 · 质肤 v0.22.0 · 新增「云白」配色与更准的任务进度`
- ❌ 避免：`fix: rescan chat avatars when folded replies expand`

## 二、Release 说明模板（直接复制）

```markdown
# 不虚 · 质肤 vX.Y.Z

**一句话：这版最值得升级的东西（用户能感知到的变化，≤ 40 字）。**

![一张最有说服力的截图或 GIF](https://raw.githubusercontent.com/buxu777/dsh-theme-buxu/main/screenshots/xxx.png)

## 这版有什么新东西

- **{功能名}**：{用「现在你可以…」描述效果和怎么用，1–2 句}。
- **{功能名}**：…（最多 3 条，最重要的放第一条）

## 顺手修好的小问题

- {用户会遇到的现象 → 现在怎样了}，一句话一条。

## 怎么升级

- **插件市场**：左侧「插件市场」→ 搜索 `buxu` → 更新到 vX.Y.Z。
- **命令行**：`dsh plugin --profile desktop add dsh-theme-buxu@X.Y.Z`
- 刚发版 24 小时内 pnpm 可能解析到旧版；急着用请装本页下方的 `dsh-theme-buxu-X.Y.Z.tgz`。

**兼容性**：DSH `>=0.3.0-alpha.1`（0.3.x / 0.4.x 可用，本版在 DSH 0.4.0-rc.1 验证过）。

---

如果它让你的 DSH 更好看、更顺手，欢迎到 [GitHub 点个 ⭐ Star](https://github.com/buxu777/dsh-theme-buxu)；有问题或想要的功能，来 [Issues](https://github.com/buxu777/dsh-theme-buxu/issues) 说一声。
（技术实现、校验数据、文件哈希放这里之后或折叠块里，不要放正文最上面。）
```

## 三、改好的示范（用 v0.21.1 当例子）

```markdown
# 不虚 · 质肤 v0.21.1

**折叠回复展开时不再漏头像：把 DSH 设为「仅最终回答」后，点开历史折叠过程也能看到中间回复的头像，大小也回到正确档位。**

## 这次修好了什么

- 点开折叠的过程分组 → 中间回复的头像自动补上，不再空白。
- 头像保持「首尾大、中间小」的 40 / 18 / 40 尺寸，不会突然缩回默认 40px。
- 其余 0.21.0 的能力（右上角「热重载插件」、思考强度内嵌滑条等）都不变。

## 怎么升级

- **插件市场**：左侧「插件市场」→ 搜索 `buxu` → 更新到 v0.21.1。
- **命令行**：`dsh plugin --profile desktop add dsh-theme-buxu@0.21.1`
- 或在本页附件下载 `dsh-theme-buxu-0.21.1.tgz`。

**兼容性**：DSH `>=0.3.0-alpha.1`。

---

喜欢的话给个 ⭐ Star：https://github.com/buxu777/dsh-theme-buxu
```

## 四、每次发版的顺序（照做即可）

1. [ ] `package.json` 版本号 + `CHANGELOG.md` 加本版条目；跑自查（语法检查 / 回归 / `npm run check`），确认 `main` 干净。
2. [ ] `npm publish`，推送 `git tag vX.Y.Z` 和 `main`。
3. [ ] GitHub Release：标题用公式，正文用上面模板，上传 `.tgz` 附件（文件名 `dsh-theme-buxu-X.Y.Z.tgz`）。
4. [ ] awesome-dsh-plugin（dsh-market 的目录来源）：**从最新 main 新开分支**，只改 `data/plugins/buxu777__dsh-theme-buxu.yml` 的 `tarball` / 必要信息（不要用旧分支，否则会把别人的改动覆盖掉）。确认 `description.zh` 开头仍是「不虚质肤（Buxu Skin）：」，并保留用户会搜的词：DSH 主题、换肤、配色、纸纹、头像、思考强度、余笺、零遥测。提 PR 后等 `check` 变绿。
5. [ ] dsh.so：到 https://www.dsh.so/submit/ 输入仓库 `github.com/buxu777/dsh-theme-buxu`，Run checks → 提交（格式校验通过、安全扫描无阻断项）；每次新版本都要重新提交刷新版本与扫描。上架后确认分类是主题 / Skins & themes（自动生成如果是 tool，联系维护者改）。
6. [ ] 目录生效检查：等 `dsh-plugin-catalog` 新一版发布（每天约 14:45）后，在 dsh-market 分别搜 `buxu`、`不虚质肤`，确认都能搜到，且卡片简介、截图是最新的。
7. [ ] 站外：发一条 1 图或 15 秒 GIF 的更新贴（小红书 / 即刻 / DSH 用户群）；标题带「DSH 主题」「DeepSeek Harness 换肤」。
8. [ ] 一周后复盘：npm 周下载、GitHub 星标、dsh-market 主题页位置；记下哪条内容带来最多下载。

## 五、描述与关键词清单（写条目 / README / 发文时对照）

- 中文：**不虚质肤**（连续写，不要拆成「不虚 · 质肤」——dsh-market 搜索按子串匹配）、Buxu Skin、DSH 主题、换肤、皮肤、配色、纸纹、头像、思考强度、任务条、余笺、零遥测
- 英文：Buxu Skin, DSH theme, DSH plugin, dark & light palettes, paper grain, custom avatars, thinking-effort slider, zero telemetry
- 图标：`assets/icon-180.png`；市场截图：`screenshots/` 下的 `v2-*.png`（封面 `v2-cover-hero.png`、18 套配色 `v2-palettes-18.png`）。

## 六、文案三条底线

1. **先说人话，再说原理**：第一屏只写「你会看到什么」；实现细节、断言、哈希放折叠块或 CHANGELOG。
2. **每版至少一张新图或 GIF**：换肤 / 新配色 / 新面板这类视觉更新必须有对比图，纯文字没人点。
3. **每次结尾都给人三步**：怎么升级、哪里点 Star、哪里提 Issue。