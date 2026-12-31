window.__ModuleLoader__.load({
	id: 'dsh-theme-buxu',
	factory: (require) => {
		var module = { exports: {} }
		var exports = module.exports

		/* ================================================================
		 * dsh-theme-buxu v0.2 —— 不虚主题
		 *
		 * 结构：CSS 底座（主题色 / 面板几何 / 排版）
		 *     + slots 组件（对话头像），后者按官方规范注册，
		 *       不再往别人的 DOM 里塞节点。
		 *
		 * 依据（官方 cordis-plugin-development skill）：
		 *   ui-plugin.md      React 来自浏览器模块表，用 require('react')
		 *   practices.md:36   通过 slots 贡献 UI，组件外不写 DOM
		 *   practices.md:34   不要 require 官方 ui-primitives
		 *   ui-plugin.md:13   不读别人的 DOM/样式来估算位置，选已分配空间的槽
		 * ================================================================ */

		const STYLE_ID = 'dsh-theme-buxu-style'
		const ROOT_ATTR = 'data-dsh-theme-buxu'

		/* ---- 会话手动标记（2026-11-12）----
		   待办 = 小方块（蓝 #4A7FD0）；重要 = 菱形（橙 #F7630C）。
		   「锦上添花、不喧宾夺主」：官方 schedule-mark 是 16×20 中性灰图标，
		   官方状态圆点/角标是 6px。我们取 6px、70% 不透明度，比官方更收敛；
		   不发光、不加边框动画、没标记时什么都不渲染。
		   尺寸/颜色集中在这里，真机探针结果不同时只改这几行。 */
		const SESSION_MARK_SIZE = 6
		const SESSION_MARK_OPACITY = 0.7
		/* 2026-11-18：标记色改为**按当前配色深浅自适应**。
		   原来固定 #4A7FD0 / #F7630C，在云白/宣纸两套浅色主题下
		   重要色对比度只有 2.41 / 2.49:1（低于非文本元素 3:1 标准），
		   小菱形几乎看不见。
		   语义色相保持不变（待办仍是蓝、重要仍是橙）—— 它们是功能标识，
		   不是装饰，所以不做「跟着配色色相走」；只按深浅给两个明度档：
		     深色主题：亮档（蓝 #6294DA / 橙 #EC823C）
		     浅色主题：暗档（蓝 #2960AE / 橙 #B05111）
		   内置配色实测 vs 侧栏与 vs hover 均 >= 3:1（最差 3.67:1）。 */
		const SESSION_MARK_TODO_DARK = '#6294DA'
		const SESSION_MARK_IMPORTANT_DARK = '#EC823C'
		const SESSION_MARK_TODO_LIGHT = '#2960AE'
		const SESSION_MARK_IMPORTANT_LIGHT = '#B05111'
		/** 取当前配色对应的标记色。 */
		function sessionMarkColor(kind) {
			let isDark = true
			try {
				const st = settingsValue()
				const pid = (st && st.palette) || DEFAULT_PALETTE_ID
				const pal = PALETTES[pid]
				isDark = !pal || pal.scheme !== 'light'
			} catch (e) { /* 取不到设置时按深色处理 */ }
			const wantImportant = kind === 'important'
			if (isDark) return wantImportant ? SESSION_MARK_IMPORTANT_DARK : SESSION_MARK_TODO_DARK
			return wantImportant ? SESSION_MARK_IMPORTANT_LIGHT : SESSION_MARK_TODO_LIGHT
		}
		const SESSION_MARK_FIELD = 'sessionMarks'

		/** 解析 sessionMarks JSON，永不抛错；非法值回落空对象。 */
		function readSessionMarks() {
			try {
				const raw = settingsValue()[SESSION_MARK_FIELD]
				if (typeof raw !== 'string' || !raw) return {}
				const obj = JSON.parse(raw)
				return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
			} catch (e) { return {} }
		}
		/** 读单个会话的标记：'' | 'todo' | 'important' | 'both'。 */
		function sessionMarkOf(id) {
			const v = readSessionMarks()[id]
			return v === 'todo' || v === 'important' || v === 'both' ? v : ''
		}
		/** 切换某个位；写回走 persistSettings（与设置页同一持久化链路）。 */
		function toggleSessionMark(id, bit) {
			if (!id) return
			const all = readSessionMarks()
			const cur = all[id] === 'todo' || all[id] === 'important' || all[id] === 'both' ? all[id] : ''
			let hasTodo = cur === 'todo' || cur === 'both'
			let hasImportant = cur === 'important' || cur === 'both'
			if (bit === 'todo') hasTodo = !hasTodo
			else hasImportant = !hasImportant
			const next = hasTodo && hasImportant ? 'both' : hasTodo ? 'todo' : hasImportant ? 'important' : ''
			if (next) all[id] = next
			else delete all[id]
			let text
			try { text = JSON.stringify(all) } catch (e) { return }
			persistSettings({ [SESSION_MARK_FIELD]: text }, 'sessionMarks:toggle').catch(() => {})
		}

		/* 每个“元素+属性”只登记一次；重复写不增加引用，回滚只处理仍属于本插件的值。 */
		const _inlineTracked = new Map()
		function buxuTrack(el, kind, prop, value) {
			let props = _inlineTracked.get(el)
			if (!props) { props = new Map(); _inlineTracked.set(el, props) }
			if (!props.has(kind + ':' + prop)) props.set(kind + ':' + prop, value)
		}
		function buxuSetStyle(el, prop, value, priority) {
			if (!el || !el.style) return
			try {
				buxuTrack(el, 'style', prop, {
					value: el.style.getPropertyValue(prop),
					priority: el.style.getPropertyPriority(prop)
				})
				if (priority) el.style.setProperty(prop, value, priority)
				else el.style.setProperty(prop, value)
			} catch (e) { /* 元素已卸载或样式不可写 */ }
		}
		function buxuSetAttr(el, name, value) {
			if (!el) return
			try {
				buxuTrack(el, 'attr', name, {
					exists: el.hasAttribute(name),
					value: el.getAttribute(name)
				})
				el.setAttribute(name, value)
			} catch (e) { /* 元素已卸载或属性不可写 */ }
		}
		function buxuRollbackInline() {
			for (const [el, props] of _inlineTracked) {
				for (const [key, original] of props) {
					try {
						const split = key.indexOf(':')
						const kind = key.slice(0, split)
						const prop = key.slice(split + 1)
						if (kind === 'style') {
							if (original.value) el.style.setProperty(prop, original.value, original.priority)
							else el.style.removeProperty(prop)
						} else if (original.exists) el.setAttribute(prop, original.value)
						else el.removeAttribute(prop)
					} catch (e) { /* 元素已卸载等 */ }
				}
			}
			_inlineTracked.clear()
		}

	/* ================================================================
	 * body 级 MutationObserver 单一派发器（2026-11-15 轻量化组 A）
	 *
	 * 之前 5 个 effect 各建一个 observe(document.body, {subtree:true}) 的
	 * observer：兼容契约检查 / 头像扫描 / 头像覆盖 / TodoPanel / 推理条。
	 * 浏览器每批 DOM 变化都要派发 5 次回调，是常驻开销的主要来源。
	 * 现在合并为一个实例，把同一批 records 分发给所有订阅者；每个订阅者
	 * 原有的 shouldSchedule / 判等 / rAF 防抖逻辑一律保留，只是回调入口
	 * 从「各自 new MutationObserver」改成「订阅 hub」。
	 *
	 * 懒创建：第一个订阅者来时 observe，最后一个 unsubscribe 时 disconnect。
	 * options 取并集（childList + subtree + characterData）；只观察 body
	 * 属性的契约（attributeFilter）和 frame 元素的契约保持独立，不并入。
	 * ================================================================ */
	let _bodyHub = null
	let _bodyHubSubs = []
	function subscribeBodyMutations(cb) {
		if (typeof cb !== 'function') return () => {}
		const sub = { cb: cb }
		_bodyHubSubs.push(sub)
		if (!_bodyHub && typeof MutationObserver !== 'undefined' && document.body) {
			_bodyHub = new MutationObserver((records) => {
				const list = _bodyHubSubs.slice()
				for (let i = 0; i < list.length; i++) {
					try { list[i].cb(records) } catch (e) { /* 单个订阅者异常不拖垮其它 */ }
				}
			})
			try {
				_bodyHub.observe(document.body, { childList: true, subtree: true, characterData: true })
			} catch (e) { _bodyHub = null }
		}
		return () => {
			const at = _bodyHubSubs.indexOf(sub)
			if (at >= 0) _bodyHubSubs.splice(at, 1)
			if (_bodyHubSubs.length === 0 && _bodyHub) {
				try { _bodyHub.disconnect() } catch (e) {}
				_bodyHub = null
			}
		}
	}

		/* 头像资源说明（内置默认图 = 「恢复默认」回落到这些图）
		   2026-11-12：把内置图提取成模块级常量，CSS 与 JS 共用同一数据源，
		   并在 applyAvatarOverrides 里显式写回，不再依赖 removeProperty 的隐式层叠。
		   用户在设置里上传的头像走 configForms 持久化到 cordis.patch.yml，
		   由 applyAvatarOverrides() 覆写，与这里的内置默认图互不影响。

		   2026-12-22：助手 = 透明底鲸鱼（128×128）；用户 = 统一一张黄底墨镜笑脸
		   （128×128 PNG，退回默认/未上传自定义图时用；所有配色——深色、浅色、
		   自定义配色——共用这一张，不再随配色变色。原 18 张 AVATAR_SUN_* 已移除。） */
		const BUILTIN_AVATAR_ASSISTANT = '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'
		const BUILTIN_AVATAR_USER = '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'

		/* ================================================================
		 * 配色注册表 —— 多主题扩展点
		 *
		 * 每个主题一条声明式记录：id（键）、label（徽标/日志名）、colors（色板）。
		 * 新增主题 = 加一条记录，几何与组件代码零改动。
		 * 深浅两套由 body[data-ds-dark-theme] 驱动选择，
		 * 未来做成独立 DSH 皮肤插件时，同一注册表直接搬走。
		 * ================================================================ */
		/* ================================================================
		 * 色板注册表 —— **可扩展为 N 套**（2026-11-05 用户：今后不止黑白）
		 *
		 * 每套色板 = 一条独立记录，自带：
		 *   id       唯一键（设置里存的就是它）
		 *   scheme   'dark' | 'light' —— **只决定用哪套 CSS 选择器**
		 *            （DSH 的 body[data-ds-dark-theme] 只有这两个状态）
		 *   label    双语显示名（徽标 / 设置页用）
		 *   colors   完整色板（46 个键）
		 *
		 * **关键设计**：scheme 与「色板身份」解耦。
		 *   DSH 只提供 dark/light 二选一的选择器，
		 *   但我们可以在同一 scheme 下挂任意多套色板 ——
		 *   比如多个深色主题都走 body[data-ds-dark-theme]，
		 *   只是 colors 不同。
		 * 新增一套色板 = 往这个对象里加一条记录，别处零改动。
		 * ================================================================ */
		const PALETTES = {
			/* ---- 1 系列：原生布局（2026-11-05 收录）----
			   来源：一次契约降级时露出的「官方默认布局 + 我们的配色」，
			   用户觉得比完整布局更好看，要求收录为正式可点选方案。

			   **颜色与 cloud / slate 完全一致**，差异在 layout:'plain'：
			   只注入 token 层（配色），不注入任何布局改写 ——
			   于是保留官方的大圆角、无 6px 留边、无 1px 描边。
			   这样这个观感是「主动选出来的」，不再依赖随机降级。 */
			'slate2': {
				id: 'slate2',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·石墨', en: 'Buxu Slate' },
				/* 2026-11-18：配色自带强调色与推荐推理条。
				   用户未手动改过时跟随这些值（见 accentUserSet / effortUserSet），
				   保证切换配色时整体主题一致，而不是只有底色变。 */
				/* 2026-11-18：26% → 10% 饱和。
				   石墨是「中性」主题，强调色本就不该有明显色相；
				   原 #859EB7 与藏青 #5D8AC6 的色相只差 4°，切换时几乎看不出变化。
				   降饱和后与藏青的饱和度差从 22% 拉到 37.5%，
				   区分变成「中性 vs 有彩色」的语义差异，而不是硬拉色相。
				   对比度同时从 6.52:1 提升到 7.97:1。 */
				accent: '#A5ADB6',
				effort: 'ember',
				colors: {
					bgBase: '#161616', bg1: '#161616', bg2: '#2B2B2B', bg3: '#1C1F24',
					sidebar: '#2B2B2B', composer: '#2B2B2B', bubble: '#282828', right: '#161616',
					select: '#414141', hover: '#333333',
					text: '#D4D4D4', text2: '#B4B4B4', text3: '#939393',
					project: '#A0A0A0', card: '#1E1E1E',
					caption: '#929292', dimmed: '#939393',
					accent: '#68798C', border: 'rgba(255,255,255,0.07)',
					cardBorder: '#414141', warn: '#FF8A30', hairline: '#222222',
					panelEdge: '#3A3A3A'
				}
			},
			'cloud2': {
				id: 'cloud2',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·云白', en: 'Buxu Cloud' },
				/* 2026-11-18：配色自带强调色与推荐推理条。
				   用户未手动改过时跟随这些值（见 accentUserSet / effortUserSet），
				   保证切换配色时整体主题一致，而不是只有底色变。 */
				accent: '#465F72',
				effort: 'ember',
				colors: {
					bgBase: '#F2F2F4', bg1: '#F2F2F4', bg2: '#EBEBEE', bg3: '#FAFAFB',
					sidebar: '#E2E2E6', composer: '#FCFCFD', bubble: '#EBEBEE', right: '#F2F2F4',
					select: '#CFCFD4', hover: '#D8D8DC',
					text: '#1A1A1A', text2: '#3A3A3A', text3: '#636363',
					project: '#4E4E4E', card: '#FAFAFB',
					caption: '#5C5C5C', dimmed: '#636363',
					accent: '#4E6076', border: 'rgba(0,0,0,0.08)',
					cardBorder: '#D9D9DD', warn: '#C2610F',
					hairline: '#E8E8EA', panelEdge: '#C8C8CE'
				}
			},

			/* ---- 3 系列：单色相（2026-11-17 新增四套）----
			   设计原则：
			     · 平面：纯色块，无渐变/玻璃/背景图
			     · 单色相：靠明度构层次，色相饱和度极低（8~15%）
			     · 文字不跟着色相走 —— 避免正文发绿/发蓝/发紫，
			       那样会让长文阅读疲劳（VSCode 生态里 Gruvbox 的字色偏黄
			       就是典型反例，故此处一律用中性暖灰/冷灰）
			     · 强调色单独取更饱和的值，只用于小面积点睛
			   对比度已离线校验：正文/底 >=13:1（AAA）、次级 >=8.6:1、
			   相邻层级区分度 >=1.03:1、侧栏与卡片不同色。 */


			/* 藏青：深靛蓝灰底，静蓝点睛。
			   蓝偏移刻意比 GitHub Dark 更大（#0D1220 而非 #0D1117），
			   否则与质肤·石墨（#161616）区分不出来。 */
			'cangqing': {
				id: 'cangqing',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·藏青', en: 'Buxu Indigo' },
				/* 2026-11-18：配色自带强调色与推荐推理条。
				   用户未手动改过时跟随这些值（见 accentUserSet / effortUserSet），
				   保证切换配色时整体主题一致，而不是只有底色变。 */
				accent: '#5D8AC6',
				effort: 'seafire',
				colors: {
					bgBase: '#0C1220', bg1: '#0C1220', bg2: '#151D2C', bg3: '#1D2635',
					sidebar: '#111828', composer: '#1B2434', bubble: '#141B29', right: '#0C1220',
					select: '#25303F', hover: '#1A2230',
					text: '#D6DAE2', text2: '#ABB2BE', text3: '#838B98',
					project: '#979FAE', card: '#151D2C',
					caption: '#838B98', dimmed: '#838B98',
					accent: '#5B83B8', border: 'rgba(255,255,255,0.07)',
					cardBorder: '#222C3D', warn: '#E2A15C',
					hairline: '#171F2E', panelEdge: '#273244'
				}
			},


			/* 宣纸：暖米纸感，棕褐点睛。浅色系，与云白形成「冷白 / 暖米」对照。 */
			'ricepaper': {
				id: 'ricepaper',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·宣纸', en: 'Buxu Rice Paper' },
				/* 2026-11-18：配色自带强调色与推荐推理条。
				   用户未手动改过时跟随这些值（见 accentUserSet / effortUserSet），
				   保证切换配色时整体主题一致，而不是只有底色变。 */
				accent: '#8D5E35',
				effort: 'amber',
				colors: {
					bgBase: '#F7F3EC', bg1: '#F7F3EC', bg2: '#F0EAE0', bg3: '#FDFAF5',
					sidebar: '#ECE5D9', composer: '#FFFDF9', bubble: '#F1EBE0', right: '#F7F3EC',
					select: '#DDD3C3', hover: '#E8DFD1',
					text: '#2E2A24', text2: '#57514A', text3: '#736C62',
					project: '#5E574E', card: '#FDFAF5',
					caption: '#736C62', dimmed: '#736C62',
					accent: '#96663F', border: 'rgba(0,0,0,0.08)',
					cardBorder: '#DCD2C2', warn: '#B4562A',
					hairline: '#EEE8DD', panelEdge: '#D2C7B5'
				}
			},

			'lavender': {
				id: 'lavender',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·熏衣草', en: 'Buxu Lavender' },
				accent: '#6454A0',
				effort: 'violetfire',
				colors: {
					bgBase: '#E9E4F2', bg1: '#E9E4F2', bg2: '#DED7EC', bg3: '#F4F1F9',
					sidebar: '#DED7EC', composer: '#F4F1F9', bubble: '#DED7EC', right: '#E9E4F2',
					select: '#CFC6E2', hover: '#DED7EC', text: '#17141F', text2: '#37303F',
					text3: '#574E61', project: '#37303F', card: '#F4F1F9', caption: '#574E61',
					dimmed: '#574E61', accent: '#6454A0', border: 'rgba(0,0,0,0.08)', cardBorder: '#CFC6E2',
					warn: '#B5651D', hairline: '#DED7EC', panelEdge: '#CFC6E2',
				}
			},

			'rose': {
				id: 'rose',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·豆沙', en: 'Buxu Rose' },
				accent: '#A3504E',
				effort: 'blushfire',
				colors: {
					bgBase: '#F2E5E2', bg1: '#F2E5E2', bg2: '#E8D8D4', bg3: '#FAF3F1',
					sidebar: '#E8D8D4', composer: '#FAF3F1', bubble: '#E8D8D4', right: '#F2E5E2',
					select: '#DCC5C1', hover: '#E8D8D4', text: '#1F1516', text2: '#43302F',
					text3: '#66504F', project: '#43302F', card: '#FAF3F1', caption: '#66504F',
					dimmed: '#66504F', accent: '#A3504E', border: 'rgba(0,0,0,0.08)', cardBorder: '#DCC5C1',
					warn: '#B5651D', hairline: '#E8D8D4', panelEdge: '#DCC5C1',
				}
			},

			'sage': {
				id: 'sage',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·鼠尾草', en: 'Buxu Sage' },
				accent: '#467A5E',
				effort: 'mossfire',
				colors: {
					bgBase: '#E4EDE6', bg1: '#E4EDE6', bg2: '#D8E3DA', bg3: '#F1F6F2',
					sidebar: '#D8E3DA', composer: '#F1F6F2', bubble: '#D8E3DA', right: '#E4EDE6',
					select: '#C5D6C9', hover: '#D8E3DA', text: '#131C16', text2: '#33433A',
					text3: '#536459', project: '#33433A', card: '#F1F6F2', caption: '#536459',
					dimmed: '#536459', accent: '#467A5E', border: 'rgba(0,0,0,0.08)', cardBorder: '#C5D6C9',
					warn: '#B5651D', hairline: '#D8E3DA', panelEdge: '#C5D6C9',
				}
			},

			'milktea': {
				id: 'milktea',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·奶茶', en: 'Buxu Milk Tea' },
				accent: '#8E5E3A',
				effort: 'amber',
				colors: {
					bgBase: '#EFE6D8', bg1: '#EFE6D8', bg2: '#E5DAC9', bg3: '#F8F3EA',
					sidebar: '#E5DAC9', composer: '#F8F3EA', bubble: '#E5DAC9', right: '#EFE6D8',
					select: '#D8C8B2', hover: '#E5DAC9', text: '#1C150E', text2: '#42362A',
					text3: '#65574A', project: '#42362A', card: '#F8F3EA', caption: '#65574A',
					dimmed: '#65574A', accent: '#8E5E3A', border: 'rgba(0,0,0,0.08)', cardBorder: '#D8C8B2',
					warn: '#B5651D', hairline: '#E5DAC9', panelEdge: '#D8C8B2',
				}
			},

			'mist': {
				id: 'mist',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·雾蓝', en: 'Buxu Mist' },
				accent: '#436A9A',
				effort: 'seafire',
				colors: {
					bgBase: '#E3EAF3', bg1: '#E3EAF3', bg2: '#D7E0EC', bg3: '#F0F5FA',
					sidebar: '#D7E0EC', composer: '#F0F5FA', bubble: '#D7E0EC', right: '#E3EAF3',
					select: '#C5D3E3', hover: '#D7E0EC', text: '#121A24', text2: '#323F4D',
					text3: '#52606F', project: '#323F4D', card: '#F0F5FA', caption: '#52606F',
					dimmed: '#52606F', accent: '#436A9A', border: 'rgba(0,0,0,0.08)', cardBorder: '#C5D3E3',
					warn: '#B5651D', hairline: '#D7E0EC', panelEdge: '#C5D3E3',
				}
			},

			'nightviolet': {
				id: 'nightviolet',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·夜紫', en: 'Buxu Night Violet' },
				accent: '#9B7FD4',
				effort: 'violetfire',
				colors: {
					bgBase: '#17131F', bg1: '#17131F', bg2: '#221C2D', bg3: '#2B2438',
					sidebar: '#221C2D', composer: '#2B2438', bubble: '#221C2D', right: '#17131F',
					select: '#322A42', hover: '#221C2D', text: '#DDD8E8', text2: '#B3ABC4',
					text3: '#8A8299', project: '#B3ABC4', card: '#2B2438', caption: '#8A8299',
					dimmed: '#8A8299', accent: '#9B7FD4', border: 'rgba(255,255,255,0.07)', cardBorder: '#322A42',
					warn: '#E2A15C', hairline: '#221C2D', panelEdge: '#322A42',
				}
			},

			'scarletnight': {
				id: 'scarletnight',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·绯夜', en: 'Buxu Scarlet Night' },
				accent: '#D47A80',
				effort: 'blushfire',
				colors: {
					bgBase: '#1E1416', bg1: '#1E1416', bg2: '#2A1D20', bg3: '#34252A',
					sidebar: '#2A1D20', composer: '#34252A', bubble: '#2A1D20', right: '#1E1416',
					select: '#3D2A2E', hover: '#2A1D20', text: '#E6DADC', text2: '#BFAEB1',
					text3: '#968589', project: '#BFAEB1', card: '#34252A', caption: '#968589',
					dimmed: '#968589', accent: '#D47A80', border: 'rgba(255,255,255,0.07)', cardBorder: '#3D2A2E',
					warn: '#E2A15C', hairline: '#2A1D20', panelEdge: '#3D2A2E',
				}
			},

			'mossnight': {
				id: 'mossnight',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·墨绿', en: 'Buxu Moss Night' },
				accent: '#6FAE8F',
				effort: 'mossfire',
				colors: {
					bgBase: '#121A16', bg1: '#121A16', bg2: '#1B2621', bg3: '#23302A',
					sidebar: '#1B2621', composer: '#23302A', bubble: '#1B2621', right: '#121A16',
					select: '#2B3A32', hover: '#1B2621', text: '#D8E2DC', text2: '#AEBEB5',
					text3: '#86978D', project: '#AEBEB5', card: '#23302A', caption: '#86978D',
					dimmed: '#86978D', accent: '#6FAE8F', border: 'rgba(255,255,255,0.07)', cardBorder: '#2B3A32',
					warn: '#E2A15C', hairline: '#1B2621', panelEdge: '#2B3A32',
				}
			},

			'lotus': {
				id: 'lotus',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·藕荷', en: 'Buxu Lotus' },
				accent: '#8E5A84',
				effort: 'orchidfire',
				colors: {
					bgBase: '#EDE2EA', bg1: '#EDE2EA', bg2: '#E3D6E0', bg3: '#F6EEF4',
					sidebar: '#E3D6E0', composer: '#F6EEF4', bubble: '#E3D6E0', right: '#EDE2EA',
					select: '#D6C4D2', hover: '#E3D6E0', text: '#1F1620', text2: '#423243',
					text3: '#645266', project: '#423243', card: '#F6EEF4', caption: '#645266',
					dimmed: '#645266', accent: '#8E5A84', border: 'rgba(0,0,0,0.08)', cardBorder: '#D6C4D2',
					warn: '#B5651D', hairline: '#E3D6E0', panelEdge: '#D6C4D2',
				}
			},

			'apricot': {
				id: 'apricot',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·杏粉', en: 'Buxu Apricot' },
				accent: '#B5714A',
				effort: 'amber',
				colors: {
					bgBase: '#F5E7DC', bg1: '#F5E7DC', bg2: '#EBDBCE', bg3: '#FBF2EA',
					sidebar: '#EBDBCE', composer: '#FBF2EA', bubble: '#EBDBCE', right: '#F5E7DC',
					select: '#DFC9B8', hover: '#EBDBCE', text: '#231811', text2: '#473629',
					text3: '#6B5545', project: '#473629', card: '#FBF2EA', caption: '#6B5545',
					dimmed: '#6B5545', accent: '#B5714A', border: 'rgba(0,0,0,0.08)', cardBorder: '#DFC9B8',
					warn: '#B5651D', hairline: '#EBDBCE', panelEdge: '#DFC9B8',
				}
			},

			'bamboo': {
				id: 'bamboo',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·竹青', en: 'Buxu Bamboo' },
				accent: '#5C8055',
				effort: 'mossfire',
				colors: {
					bgBase: '#E6EDE4', bg1: '#E6EDE4', bg2: '#DAE4D8', bg3: '#F2F7F1',
					sidebar: '#DAE4D8', composer: '#F2F7F1', bubble: '#DAE4D8', right: '#E6EDE4',
					select: '#C9D8C6', hover: '#DAE4D8', text: '#161E15', text2: '#384638',
					text3: '#5A6859', project: '#384638', card: '#F2F7F1', caption: '#5A6859',
					dimmed: '#5A6859', accent: '#5C8055', border: 'rgba(0,0,0,0.08)', cardBorder: '#C9D8C6',
					warn: '#B5651D', hairline: '#DAE4D8', panelEdge: '#C9D8C6',
				}
			},

			'smokeviolet': {
				id: 'smokeviolet',
				scheme: 'light',
				layout: 'plain',
				label: { zh: '质肤·烟紫', en: 'Buxu Smoke Violet' },
				accent: '#7059A6',
				effort: 'violetfire',
				colors: {
					bgBase: '#E6E2EC', bg1: '#E6E2EC', bg2: '#DBD6E3', bg3: '#F2EFF6',
					sidebar: '#DBD6E3', composer: '#F2EFF6', bubble: '#DBD6E3', right: '#E6E2EC',
					select: '#CBC4D9', hover: '#DBD6E3', text: '#1A1721', text2: '#3C3647',
					text3: '#5D566B', project: '#3C3647', card: '#F2EFF6', caption: '#5D566B',
					dimmed: '#5D566B', accent: '#7059A6', border: 'rgba(0,0,0,0.08)', cardBorder: '#CBC4D9',
					warn: '#B5651D', hairline: '#DBD6E3', panelEdge: '#CBC4D9',
				}
			},


			/* ---- 4 系列：参考图衍生（2026-11-21，用户确认采纳）----
			   来源：2026-11-17 五张「B端菜单栏设计」参考图 + HTML 效果图确认
			   （buxu-color-proposal）。延续 3 系列单色相原则：底色近中性、
			   文字不跟色相、强调色小面积点睛；全部经对比度离线校验
			   （正文 ≥13.4:1、次级 ≥8.7:1、三级 ≥5.3:1、相邻层级 ≥1.03:1）。 */



			/* ---- 后续扩展位（加一条即可，无需改别处）----
			   'amber':  { id:'amber',  scheme:'dark',  label:{zh:'不虚·琥珀', en:'Buxu Amber'},  colors:{...} },
			   'forest': { id:'forest', scheme:'dark',  label:{zh:'不虚·苍青', en:'Buxu Forest'}, colors:{...} },
			   'paper':  { id:'paper',  scheme:'light', label:{zh:'不虚·纸白', en:'Buxu Paper'},  colors:{...} },
			   —— 同一 scheme 下可放任意多套，选择器由 scheme 决定。
			*/

			/* 质肤·炭金（2026-12-14 新增）
			   来源：用户提供的莫兰迪壁纸参考（Quiet Power / AURORA），
			   要「深灰底 + 芥末黄」的哑光纸感。

			   **取色原则与本文件其它配色一致，但文字层级是重新标定的**：
			   参考图的炭灰底色 #2F2F2F 相对亮度只有 0.024，
			   而 composer（输入卡）要更亮一档到 #474747，相对亮度 0.063。
			   在这个底上，三级文字必须 ≥0.4585 亮度才能过 4.5:1 ——
			   直接套用原方案那套灰阶（#8E877B 等）实测只有 2.61:1，不合格。
			   所以三档文字整体上提，层级比压缩到 1.33 / 1.28
			   （原浅色配色的 0.28 / 0.55 是「亮度比」，方向相反，量级不同）。
			   实测：正文 7.83:1 / 次级 5.59:1 / 三级 5.09:1，全部 ≥4.5:1；
			   强调色 #D4A43A 对底色 5.85:1。

			   纸纹（2026-12-14 起 18 套统一启用，强度按底色亮度分档，
			   见 buildCss 顶部的 PAPER_TILES 说明）。paper 字段本身已不再
			   参与开关判定 —— 保留它只为老配置解析不失效。 */
			'tanjin': {
				id: 'tanjin',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·炭金', en: 'Buxu Charcoal Gold' },
				accent: '#D4A43A',
				effort: 'codex',
				paper: true,
				colors: {
					bgBase: '#2F2F2F', bg1: '#2F2F2F', bg2: '#3D3D3D', bg3: '#434343',
					sidebar: '#393939', composer: '#474747', bubble: '#373737', right: '#2F2F2F',
					select: '#4E4E4E', hover: '#424242',
					text: '#F7F2EA', text2: '#DCD5C9', text3: '#C6BFB4',
					project: '#CFC8BC', card: '#454545',
					caption: '#C6BFB4', dimmed: '#C6BFB4',
					accent: '#D4A43A', border: 'rgba(255,255,255,0.08)',
					cardBorder: '#505050', warn: '#E08A3C',
					hairline: '#3A3A3A', panelEdge: '#585858'
				}
			},

			/* 质肤·橄榄（2026-12-14 新增）
			   来源：用户「Quiet Power」参考图里那张橄榄绿大圆弧 + 杏色底。
			   精确取色（725x1450 图量化统计）：橄榄 #424B39 占 56.6%、
			   杏 #EECEB3 占 41.6%；两色对比 6.14:1，撞色关系成立。

			   **配色方向反直觉但成立**：橄榄绿做底、杏色做强调 ——
			   参考图里深色占主体、暖杏是"透出来的光"，
			   所以 dark scheme + 浅杏强调，正是它的阅读关系。

			   文字层级重新标定：最亮表面 composer #56624A 相对亮度较高，
			   三级文字必须 ≥4.5:1，实测 #FCF6EE / #F2E8DA / #E6DACA
			   最差 4.70:1 达标（正文 6.05、次级 5.31）。
			   层级比 1.14 / 1.15，比炭金的 1.33/1.28 更紧 ——
			   因为橄榄底更亮，三档之间没有那么多明度空间可用。

			   paper: true 同炭金，仅为老配置兼容保留（强度按底色亮度
			   自动分档，不与炭金共用 tile）。 */
			'olive': {
				id: 'olive',
				scheme: 'dark',
				layout: 'plain',
				label: { zh: '质肤·橄榄', en: 'Buxu Olive' },
				accent: '#EECEB3',
				effort: 'mossfire',
				paper: true,
				colors: {
					bgBase: '#424B39', bg1: '#424B39', bg2: '#4D5843', bg3: '#535E48',
					sidebar: '#4A5440', composer: '#56624A', bubble: '#48513E', right: '#424B39',
					select: '#5C684F', hover: '#525D47',
					text: '#FCF6EE', text2: '#F2E8DA', text3: '#E6DACA',
					project: '#F0E5D6', card: '#545F49',
					caption: '#E6DACA', dimmed: '#E6DACA',
					accent: '#EECEB3', border: 'rgba(255,255,255,0.09)',
					cardBorder: '#5E6B51', warn: '#E8A44C',
					hairline: '#4B5641', panelEdge: '#657357'
				}
			},
		}

		/* ---- 自定义配色（2026-12-15）----
		   用户只调「底色 + 强调色」2 个主色，其余 token 全部由本段推导：
		     · 深浅 scheme：按底色相对亮度 <0.18 判深色、否则浅色
		     · 表面层级：深色向白混、浅色向白/黑混，保持相邻档可见
		     · 文字三档：按底色自动取对比度达标的灰阶（正文 ≥12:1，
		       次级 ≥7:1，三级 ≥4.5:1），避免用户选错字色读不清
		     · 强调色：原样使用用户所选色，不自动改
		     · 纸纹：按底色亮度生成零均值 64px tile（与内置同口径）
		   存储：schema 字段 customPalettes（JSON 字符串），最多 6 套；
		   palette 字段接受 custom:<毫秒时间戳>。 */
		const CUSTOM_PALETTES_MAX = 6
		const CUSTOM_PALETTE_RE = /^custom:\d{1,16}$/
		const CUSTOM_HEX_RE = /^#[0-9A-Fa-f]{6}$/
		const CUSTOM_TRANSPARENT_TILE =
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg=='
		const _customPaletteIds = new Set()
		const _customPaperTileCache = new Map()
		const CUSTOM_PAPER_TILE_CACHE_MAX = 64
		let _customPalettesRaw = null

		function isCustomPaletteId(id) {
			return typeof id === 'string' && CUSTOM_PALETTE_RE.test(id)
		}
		function normHex(h) {
			return typeof h === 'string' && CUSTOM_HEX_RE.test(h) ? h.toUpperCase() : ''
		}
		function parseCustomPalettes(raw) {
			if (typeof raw !== 'string' || raw === '') return []
			let arr
			try { arr = JSON.parse(raw) } catch (e) { return [] }
			if (!Array.isArray(arr)) return []
			const out = []
			const seen = new Set()
			for (const it of arr) {
				if (!it || typeof it !== 'object') continue
				const id = typeof it.id === 'string' ? it.id : ''
				if (!CUSTOM_PALETTE_RE.test(id) || seen.has(id)) continue
				const bg = normHex(it.bg)
				const accent = normHex(it.accent)
				if (!bg || !accent) continue
				/* 2026-12-15：新增左侧菜单栏底色；旧条目的缺失该字段 → 与内容区底色相同 */
				const sidebar = normHex(it.sidebar) || bg
				const name = (typeof it.name === 'string' && it.name.trim())
					? it.name.trim().slice(0, 24) : '自定义配色'
				seen.add(id)
				out.push({ id, name, bg, sidebar, accent })
			}
			return out.slice(-CUSTOM_PALETTES_MAX)
		}
		function _hexToRgb(hex) {
			const n = parseInt(hex.slice(1), 16)
			return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
		}
		function _rgbToHex(r, g, b) {
			const cl = (v) => Math.max(0, Math.min(255, Math.round(v)))
			return '#' + ((cl(r) << 16) | (cl(g) << 8) | cl(b)).toString(16).padStart(6, '0').toUpperCase()
		}
		function _mixHex(from, to, t) {
			const a = _hexToRgb(from), b = _hexToRgb(to)
			return _rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
		}
		function _hexRelLum(hex) {
			return _hexToRgb(hex).map((v) => {
				const c = v / 255
				return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
			}).reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0)
		}
		function _contrast(a, b) {
			const la = _hexRelLum(a), lb = _hexRelLum(b)
			const hi = Math.max(la, lb), lo = Math.min(la, lb)
			return (hi + 0.05) / (lo + 0.05)
		}
		/** 把 fg 朝极值方向逐步推，直到与 bg 的对比度达标；推到头仍不达标就返回极值。 */
		function _ensureContrast(fg, bg, min, darkScheme) {
			const target = darkScheme ? '#FFFFFF' : '#000000'
			let c = fg
			for (let i = 0; i < 24 && _contrast(c, bg) < min; i++) {
				c = _mixHex(c, target, 0.12)
			}
			return c
		}
		function _deriveTextTokens(bg) {
			const dark = _hexRelLum(bg) < 0.18
			const mixBg = (t) => _mixHex(bg, dark ? '#FFFFFF' : '#000000', t)
			const mixW = (t) => _mixHex(bg, '#FFFFFF', t)
			let text, text2, text3
			if (dark) {
				text = _ensureContrast(mixW(0.90), bg, 12, true)
				text2 = _ensureContrast(mixW(0.72), bg, 7, true)
				text3 = _ensureContrast(mixW(0.55), bg, 4.5, true)
			} else {
				text = _ensureContrast(mixBg(0.90), bg, 12, false)
				text2 = _ensureContrast(mixBg(0.78), bg, 7, false)
				text3 = _ensureContrast(mixBg(0.62), bg, 4.5, false)
			}
			return { dark, mixBg, mixW, text, text2, text3 }
		}
		/** 左侧菜单栏独立底色 → 自己的文字/悬停/选中/表面色，保证与内容区底色解耦后仍可读。 */
		function deriveSidebarTheme(sidebarHex) {
			const bg = normHex(sidebarHex) || '#2F2F2F'
			const t = _deriveTextTokens(bg)
			return {
				bg,
				dark: t.dark,
				text: t.text,
				text2: t.text2,
				text3: t.text3,
				hover: t.dark ? t.mixW(0.075) : t.mixBg(0.06),
				select: t.dark ? t.mixW(0.14) : t.mixBg(0.09),
				surface: t.dark ? t.mixW(0.10) : t.mixW(0.60),
				border: t.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
				cardBorder: t.dark ? t.mixW(0.17) : t.mixBg(0.13)
			}
		}
		function deriveCustomPaletteColors(bgHex, accentHex, sidebarHex) {
			const bg = normHex(bgHex) || '#2F2F2F'
			const accent = normHex(accentHex) || '#D4A43A'
			const t = _deriveTextTokens(bg)
			const dark = t.dark
			const mixBg = t.mixBg
			const mixW = t.mixW
			const text = t.text
			const text2 = t.text2
			const text3 = t.text3
			const sidebarIn = normHex(sidebarHex) || bg
			const sidebarTheme = deriveSidebarTheme(sidebarIn)
			const colors = dark ? {
				bgBase: bg, bg1: bg,
				bg2: mixW(0.06), bg3: mixW(0.10),
				sidebar: sidebarIn, composer: mixW(0.10), bubble: mixW(0.05), right: bg,
				select: mixW(0.14), hover: mixW(0.075),
				text, text2, text3,
				project: text2, card: mixW(0.09),
				caption: text3, dimmed: text3,
				accent, border: 'rgba(255,255,255,0.08)',
				cardBorder: mixW(0.17), warn: '#E8A44C',
				hairline: mixW(0.05), panelEdge: mixW(0.19),
				sidebarTheme
			} : {
				bgBase: bg, bg1: bg,
				bg2: mixBg(0.045), bg3: mixW(0.55),
				sidebar: sidebarIn, composer: mixW(0.65), bubble: mixBg(0.05), right: bg,
				select: mixBg(0.09), hover: mixBg(0.06),
				text, text2, text3,
				project: text2, card: mixW(0.55),
				caption: text3, dimmed: text3,
				accent, border: 'rgba(0,0,0,0.08)',
				cardBorder: mixBg(0.13), warn: '#B5651D',
				hairline: mixBg(0.04), panelEdge: mixBg(0.15),
				sidebarTheme
			}
			return { scheme: dark ? 'dark' : 'light', colors }
		}
		function _effortForAccent(accentHex) {
			const rgb = _hexToRgb(accentHex)
			const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255
			const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
			let h = 0
			if (d > 1e-6) {
				if (max === r) h = ((g - b) / d) % 6
				else if (max === g) h = (b - r) / d + 2
				else h = (r - g) / d + 4
				h *= 60
				if (h < 0) h += 360
			}
			if (h >= 25 && h < 60) return 'amber'
			if (h >= 60 && h < 160) return 'mossfire'
			if (h >= 160 && h < 215) return 'seafire'
			if (h >= 215 && h < 285) return 'violetfire'
			if (h >= 285 && h < 335) return 'orchidfire'
			if (h >= 335 || h < 15) return 'blushfire'
			return 'ember'
		}
		function buildCustomPalette(entry) {
			const d = deriveCustomPaletteColors(entry.bg, entry.accent, entry.sidebar)
			return {
				id: entry.id,
				scheme: d.scheme,
				layout: 'plain',
				label: { zh: entry.name, en: entry.name },
				accent: entry.accent,
				effort: _effortForAccent(entry.accent),
				custom: true,
				colors: d.colors
			}
		}
		/** 运行时生成自定义配色的纸纹 tile（64px，零均值，按底色分档强度）。
		 *  浅色走 v10 同色相等量标量颗粒 + 双尺度；深色走 v8 灰阶白噪。 */
		function _customPaperTileFor(entry) {
			const key = entry.bg + '|' + entry.accent
			if (_customPaperTileCache.has(key)) return _customPaperTileCache.get(key)
			const rgb = _hexToRgb(entry.bg)
			const L = (rgb[0] + rgb[1] + rgb[2]) / 3
			const dark = _hexRelLum(entry.bg) < 0.18
			const targetSd = L < 40 ? 2.3 : (L < 120 ? 3.1 : 1.8)
			const lim = Math.min(L, 255 - L)
			const A = lim * 0.9
			let tile = { alpha: 0, img: CUSTOM_TRANSPARENT_TILE }
			try {
				const doc = document
				if (doc && typeof doc.createElement === 'function' && A > 1) {
					const cv = doc.createElement('canvas')
					cv.width = 64; cv.height = 64
					const g2 = cv.getContext && cv.getContext('2d')
					if (g2) {
						/* 确定性 PRNG（xorshift32），按底色派生种子，同配色永远同纹 */
						let seed = 0x9E3779B9
						const hex = entry.bg + entry.accent
						for (let i = 0; i < hex.length; i++) seed = (seed ^ hex.charCodeAt(i)) * 0x01000193 >>> 0
						if (seed === 0) seed = 0x1234567
						const rnd = () => {
							seed ^= seed << 13; seed >>>= 0
							seed ^= seed >>> 17
							seed ^= seed << 5; seed >>>= 0
							return (seed / 0xFFFFFFFF) * 2 - 1
						}
						const raw = new Float64Array(64 * 64)
						for (let i = 0; i < raw.length; i++) raw[i] = rnd()
						const box3 = (arr) => {
							const out = new Float64Array(arr.length)
							for (let y = 0; y < 64; y++) {
								for (let x = 0; x < 64; x++) {
									let s = 0
									for (let dy = -1; dy <= 1; dy++) {
										for (let dx = -1; dx <= 1; dx++) {
											s += arr[((y + dy + 64) % 64) * 64 + ((x + dx + 64) % 64)]
										}
									}
									out[y * 64 + x] = s / 9
								}
							}
							return out
						}
						const normArr = (arr) => {
							let m = 0
							for (let i = 0; i < arr.length; i++) m += arr[i]
							m /= arr.length
							let v = 0
							for (let i = 0; i < arr.length; i++) { const d = arr[i] - m; v += d * d }
							const s = Math.sqrt(v / arr.length) || 1
							const out = new Float64Array(arr.length)
							for (let i = 0; i < arr.length; i++) out[i] = (arr[i] - m) / s
							return out
						}
						/* 浅色（2026-12-17 v10）：同色相等量颗粒 + 双尺度 ——
						   低频云斑（3x3 盒式模糊 4 遍，周期边界，等效 sigma≈1.6）
						   + 高频细粒（sigma≈0.35）；tile_c = 底色_c + d，d 为零均值
						   标量整数噪声 → 逐通道均值仍等于底色，通道差/彩度逐像素保留。
						   与内置 11 套同一算法（内置用 FFT 高斯，这里用周期盒式近似）。
						   深色沿用 v8 白噪灰阶（用户认可，不动）。 */
						let noise = normArr(raw)
						if (!dark) {
							const b1 = box3(raw)
							const fineRaw = new Float64Array(raw.length)
							for (let i = 0; i < raw.length; i++) fineRaw[i] = raw[i] * 0.82 + b1[i] * 0.45
							const fine = normArr(fineRaw)
							let cloud = raw
							for (let k = 0; k < 4; k++) cloud = box3(cloud)
							cloud = normArr(cloud)
							for (let i = 0; i < raw.length; i++) noise[i] = 0.20 * cloud[i] + 0.80 * fine[i]
							noise = normArr(noise)
						}
						let tileSd
						const img = g2.createImageData(64, 64)
						if (dark) {
							/* 深色：灰阶白噪（原逻辑不变） */
							const vals = new Uint8ClampedArray(64 * 64)
							let sumV = 0
							for (let i = 0; i < noise.length; i++) {
								const v = Math.max(0, Math.min(255, Math.round(L + noise[i] * A * 0.62)))
								vals[i] = v; sumV += v
							}
							const shift = Math.round(L - sumV / vals.length)
							let sum2 = 0
							for (let i = 0; i < vals.length; i++) {
								vals[i] = Math.max(0, Math.min(255, vals[i] + shift))
								sum2 += vals[i]
							}
							let var2 = 0
							const m2 = sum2 / vals.length
							for (let i = 0; i < vals.length; i++) var2 += (vals[i] - m2) * (vals[i] - m2)
							tileSd = Math.sqrt(var2 / vals.length) || 1
							for (let i = 0; i < vals.length; i++) {
								const j = i * 4
								img.data[j] = vals[i]; img.data[j + 1] = vals[i]; img.data[j + 2] = vals[i]; img.data[j + 3] = 255
							}
						} else {
							/* 浅色：同色相等量标量颗粒。优先用「公共余量」（三通道同一幅度，
							   彩度 100% 保留）；若某通道贴住 0/255（公共余量 < 6，如饱和橙 #FF7A00），
							   改用逐通道余量，只让离边界远的通道起伏，避免整块平掉没有纸纹。 */
							const head = Math.min(255 - Math.max(rgb[0], rgb[1], rgb[2]), Math.min(rgb[0], rgb[1], rgb[2]))
							const perCh = head < 6
							const ampC = [0, 1, 2].map((c) => Math.max(1.6,
								(perCh ? Math.min(rgb[c], 255 - rgb[c]) : head) * 0.9 / 3))
							const ch = [new Float64Array(4096), new Float64Array(4096), new Float64Array(4096)]
							for (let c = 0; c < 3; c++) {
								let sum = 0
								for (let i = 0; i < 4096; i++) {
									const v = Math.max(0, Math.min(255, Math.round(rgb[c] + noise[i] * ampC[c])))
									ch[c][i] = v; sum += v
								}
								const shift = Math.round(rgb[c] - sum / 4096)
								for (let i = 0; i < 4096; i++) ch[c][i] = Math.max(0, Math.min(255, ch[c][i] + shift))
							}
							let lm = 0
							for (let i = 0; i < 4096; i++) lm += (ch[0][i] + ch[1][i] + ch[2][i]) / 3
							lm /= 4096
							let lv = 0
							for (let i = 0; i < 4096; i++) {
								const d = (ch[0][i] + ch[1][i] + ch[2][i]) / 3 - lm
								lv += d * d
							}
							tileSd = Math.sqrt(lv / 4096) || 1
							for (let i = 0; i < 4096; i++) {
								const j = i * 4
								img.data[j] = ch[0][i]; img.data[j + 1] = ch[1][i]; img.data[j + 2] = ch[2][i]; img.data[j + 3] = 255
							}
						}
						const alpha = Math.min(0.9, Math.round((targetSd / tileSd) * 10000) / 10000)
						g2.putImageData(img, 0, 0)
						const url = cv.toDataURL('image/png')
						const b64 = typeof url === 'string' && url.indexOf(',') >= 0 ? url.slice(url.indexOf(',') + 1) : ''
						if (b64) tile = { alpha, img: b64 }
					}
				}
			} catch (e) { /* 生成失败退回透明 tile（不显示纸纹，不影响其余配色） */ }
			/* 缓存上限：自定义配色最多 6 套，但可原地无限改色；超出后清最旧，
			   避免长时间调色把 tile（base64 PNG）无限堆积。 */
			if (_customPaperTileCache.size >= CUSTOM_PAPER_TILE_CACHE_MAX) {
				const oldest = _customPaperTileCache.keys().next().value
				if (oldest !== undefined) _customPaperTileCache.delete(oldest)
			}
			_customPaperTileCache.set(key, tile)
			return tile
		}
		/** 把 customPalettes 配置同步进 PALETTES / PAPER_TILES 注册表。 */
		function syncCustomPalettes(raw) {
			if (typeof raw !== 'string') return
			if (raw === _customPalettesRaw) return
			_customPalettesRaw = raw
			const list = parseCustomPalettes(raw)
			const seen = new Set()
			for (const entry of list) {
				seen.add(entry.id)
				PALETTES[entry.id] = buildCustomPalette(entry)
				_customPaletteIds.add(entry.id)
				try {
					if (typeof PAPER_TILES === 'object' && PAPER_TILES) {
						PAPER_TILES[entry.id] = _customPaperTileFor(entry)
					}
				} catch (e) { /* PAPER_TILES 尚未初始化时跳过，运行期会再同步 */ }
			}
			for (const id of Array.from(_customPaletteIds)) {
				if (!seen.has(id)) {
					delete PALETTES[id]
					_customPaletteIds.delete(id)
					try { if (typeof PAPER_TILES === 'object' && PAPER_TILES) delete PAPER_TILES[id] } catch (e) { /* 忽略 */ }
				}
			}
		}
		function hasPalette(id) {
			if (typeof id !== 'string') return false
			if (isCustomPaletteId(id) && !Object.prototype.hasOwnProperty.call(PALETTES, id)) {
				try { syncCustomPalettes(settingsValue().customPalettes) } catch (e) { /* 忽略 */ }
			}
			if (typeof Object.hasOwn === 'function') return Object.hasOwn(PALETTES, id)
			return Object.prototype.hasOwnProperty.call(PALETTES, id)
		}

		/** 默认配色 id：与 lib/index.js schema 的 default 保持一致。
		    所有「palette 无效/缺失」的兜底统一走它，不再散落。 */
		/* 2026-12-15：默认配色从云白（cloud2）改为炭金（tanjin）。
		   用户指定默认皮肤为「质肤·炭金」；配置里显式写了 palette 的不受影响。 */
		const DEFAULT_PALETTE_ID = 'tanjin'

		/**
		 * 配色展示顺序（group 内）：浅色 11 套 → 深色 7 套；**深色组炭金排第一**（2026-12-22
		 * 用户要求：默认皮肤炭金，且在深色组排第一），其后是石墨、绯夜、墨绿、藏青、夜紫、橄榄；
		 * 组内其余仍按色相角排列。设置页渲染时按「深色在上、浅色在下」分组并过滤自定义 id，
		 * 头部弹窗按「自定义 → 深色 → 浅色」展示，两组都读这里的顺序。
		 * 未列入的新配色自动追加在末尾，不会丢失。
		 * 新增内置配色时需同步三处：PALETTES、这个 preferred、lib/index.js 的 PALETTE_IDS。
		 */
		function paletteOrder() {
			/* rest 兜底：万一 PALETTES 出现 preferred 之外的 id，
			   仍能显示在末尾而不是消失。 */
			const preferred = ['rose', 'apricot', 'milktea', 'ricepaper', 'bamboo', 'sage', 'mist', 'cloud2', 'lavender', 'smokeviolet', 'lotus', 'tanjin', 'slate2', 'scarletnight', 'mossnight', 'cangqing', 'nightviolet', 'olive']
			/* 自定义 id 由 paletteOrderVisible 按配置顺序追加，这里排除避免重复 */
			const rest = Object.keys(PALETTES).filter((k) => preferred.indexOf(k) < 0 && !isCustomPaletteId(k))
			return preferred.filter((k) => PALETTES[k]).concat(rest)
		}

		/* ---- 隐藏配色（2026-12-15）----
		   18 套内置配色是代码常量，无法在运行时真删。用户要的「删除」做成
		   **隐藏**：配置字段 hiddenPalettes（JSON 字符串数组）记录被隐藏的 id，
		   paletteOrderVisible() 在展示列表里把它们滤掉，设置页「已隐藏」折叠区
		   里可一键恢复。与 effortUserPresets 同款写法，解析失败一律回落空数组。 */
		function parseHiddenPalettes(raw) {
			if (typeof raw !== 'string' || raw === '') return []
			let arr
			try { arr = JSON.parse(raw) } catch (e) { return [] }
			if (!Array.isArray(arr)) return []
			const out = []
			for (const it of arr) {
				if (typeof it === 'string' && hasPalette(it) && out.indexOf(it) < 0) out.push(it)
			}
			return out
		}
		/** 彻底删除的配色 id（2026-12-15）。与 hiddenPalettes 同款解析。 */
		function parseDeletedPalettes(raw) {
			return parseHiddenPalettes(raw)
		}
		/** 展示用顺序：paletteOrder() 去掉被隐藏的项。 **当前正在使用的配色永远保留**
		    （配置被手工改成「current + hidden」并存时，不能让界面选中一个看不见的皮肤）。 */
		function paletteOrderVisible(s) {
			try { syncCustomPalettes(s && s.customPalettes) } catch (e) { /* 忽略 */ }
			const hidden = parseHiddenPalettes(s && s.hiddenPalettes)
			const deleted = parseDeletedPalettes(s && s.deletedPalettes)
			/* 自定义配色：按配置里的顺序追加（不参与隐藏/彻底删除列表 —— 它直接改配置） */
			const customDefs = parseCustomPalettes(s && s.customPalettes).filter((d) => PALETTES[d.id])
			const customIds = customDefs.map((d) => d.id)
			const withCustom = paletteOrder().concat(customIds)
			if (!hidden.length && !deleted.length) return withCustom
			const active = s && hasPalette(s.palette) ? s.palette : null
			return withCustom.filter((k) =>
				isCustomPaletteId(k) || k === active || (hidden.indexOf(k) < 0 && deleted.indexOf(k) < 0))
		}

		/* ---- 推理等级进度条色彩方案（2026-11-07 起用，2026-11-16 扩到 6 套）----
		   6 套从**不同维度**设计，默认「单色蓝阶」：
		     ① 单色蓝阶 —— 纯明度变化（同一色相，最克制）
		     ② 暖阳     —— 暖色升温（黄→橙→珊瑚红）
		     ③ 青蓝绿   —— 冷暖过渡（蓝→青→绿）
		     ④ 靛紫粉   —— 邻近冷色（靛→紫→粉）
		     ⑤ 石墨灰   —— 无彩灰阶，最不抢眼，适合配任何色板
		     ⑥ 珊瑚朱   —— 暖红系强对比，进度感最醒目
		   粒子效果改为**独立开关** effortParticles，任意配色都能叠加，
		   不再是某套配色自带。另有 custom：4 个取色器自定义渐变。
		   2026-11-16 新增「用户预设」：自定义配好后可存成自己的预设
		   （命名、可选、可删），存在 effortUserPresets，最多 6 个。
		   动画只用 CSS 伪元素 / @keyframes，不新建 DOM、不触发 MutationObserver，
		   且尊重 prefers-reduced-motion —— 不拖累首帧提速。 */
		const DEFAULT_EFFORT_GRADIENT = 'ember'
		/* **2026-12-07 重设计**：8 套新方案，原则是「起点浅、终点深，
		   强度越高颜色越燃」。云白 / 石墨（中性底）用橙色系强对比最显眼；
		   有色相的配色配同色系但更饱和的推理条，浑然一体。
		   旧版 8 套保留在后面（标注「旧版」）—— 老配置可能存了旧 id，
		   删掉会导致解析失败或显示异常。 */
		const EFFORT_GRADIENTS = [
			{
				id: 'ember', label: '余烬',
				desc: '橙红强对比，中性底上最显眼（云白 / 石墨默认）',
				cssStops: '#F6C89A 0%, #EE9A54 34%, #DE6A2E 67%, #B8431A 100%'
			},
			{
				id: 'codex', label: 'Codex 蓝紫',
				desc: '蓝 → 紫冷色渐变，炭金默认（Codex 风格）',
				cssStops: '#3D82F2 0%, #6A6FEA 34%, #9367E0 67%, #A351E6 100%'
			},
			{
				id: 'blushfire', label: '绯焰',
				desc: '粉红逐级升温，豆沙 / 绯夜配套',
				cssStops: '#F2BFC0 0%, #E58B8F 34%, #D25A62 67%, #A8323C 100%'
			},
			{
				id: 'amber', label: '琥珀',
				desc: '暖棕逐级加深，宣纸 / 奶茶 / 杏粉配套',
				cssStops: '#EBD0A8 0%, #D9A868 34%, #BE7F3E 67%, #94571F 100%'
			},
			{
				id: 'mossfire', label: '苔焰',
				desc: '绿意逐级浓烈，鼠尾草 / 竹青 / 墨绿配套',
				cssStops: '#C5DDBE 0%, #8FC088 34%, #5A9E5E 67%, #2F6E3A 100%'
			},
			{
				id: 'seafire', label: '海焰',
				desc: '蓝调逐级深沉，雾蓝 / 藏青配套',
				cssStops: '#BFD6EC 0%, #7FAEDD 34%, #4485C8 67%, #225A96 100%'
			},
			{
				id: 'violetfire', label: '紫焰',
				desc: '紫调逐级浓郁，熏衣草 / 烟紫 / 夜紫配套',
				cssStops: '#D2C6EA 0%, #A88FD9 34%, #7B5AC0 67%, #50308F 100%'
			},
			{
				id: 'orchidfire', label: '兰焰',
				desc: '粉紫逐级加深，藕荷配套',
				cssStops: '#E6C4DC 0%, #D08FC0 34%, #B45EA0 67%, #8A3274 100%'
			},
			{
				id: 'inferno', label: '烈焰',
				desc: '最亮最饱和，燃感最强（可手动选）',
				cssStops: '#FFD9A0 0%, #FFA94D 34%, #FF7A1F 67%, #E04A00 100%'
			},
			/* --- 旧版预置（2026-12-07 前）：保留仅为老配置兼容 --- */
			{
				id: 'blueramp', label: '单色蓝阶',
				desc: '旧版预置，纯明度变化（2026-12-07 前默认）',
				cssStops: '#8FB6E8 0%, #6B9BE0 34%, #4A7FD0 67%, #2E5FB8 100%'
			},
			{
				id: 'sunrise', label: '暖阳',
				desc: '旧版预置，黄 → 橙 → 珊瑚红',
				cssStops: '#F5C451 0%, #F0A24B 34%, #E9764A 67%, #D94F4F 100%'
			},
			{
				id: 'ocean', label: '青蓝绿',
				desc: '旧版预置，蓝 → 青 → 绿',
				cssStops: '#3D7FD1 0%, #3FA9C9 34%, #43BE9B 67%, #4FB877 100%'
			},
			{
				id: 'indigo', label: '靛紫粉',
				desc: '旧版预置，靛 → 紫 → 粉',
				cssStops: '#4A6FD4 0%, #7C5FD0 34%, #A85BC4 67%, #D1569E 100%'
			},
			{
				id: 'graphite', label: '石墨灰',
				desc: '旧版预置，无彩灰阶',
				cssStops: '#C9CDD4 0%, #9BA1AB 34%, #6E7580 67%, #464C55 100%'
			},
			{
				id: 'coral', label: '珊瑚朱',
				desc: '旧版预置，朱红强对比',
				cssStops: '#FFB07A 0%, #FF8A5C 34%, #F2603F 67%, #C93B2E 100%'
			},
			{
				id: 'crimson', label: '绯红阶',
				desc: '旧版预置，纯红相明度阶',
				cssStops: '#DEA6A4 0%, #D47873 34%, #C24E47 67%, #99302B 100%'
			},
			{
				id: 'walnut', label: '暖棕阶',
				desc: '旧版预置，棕相明度阶',
				cssStops: '#DDB490 0%, #CB9663 34%, #B07741 67%, #85532B 100%'
			},
			/* --- 自定义（色值来自配置字段 effortCustomColors）--- */
			{
				id: 'custom', label: '自定义',
				desc: '用下方 4 个取色器自己配一套渐变',
				cssStops: null, custom: true
			}
		]
		/** 自定义色标的默认值（4 段：0% / 34% / 67% / 100%）。 */
		const DEFAULT_EFFORT_CUSTOM = ['#4A6FD4', '#7C5FD0', '#A85BC4', '#D1569E']
		function effortGradientById(id) {
			return EFFORT_GRADIENTS.find((g) => g.id === id) || EFFORT_GRADIENTS[0]
		}
		/** 当前生效的推理条 id（2026-11-18）。
		    用户没手动选过（effortUserSet !== true）时，跟随配色方案自带的
		    effort 推荐值 —— 否则换配色只变底色、推理条仍是旧的，整体不协调。 */
		/** 用户是否「真正设过」推理条。
		 *
		 * 2026-12-05：改成**只信显式标记** `effortUserSet`（与 accentOwnedByUser 同款）。
		 *
		 * 原实现有一套推断：「值不等于任何一套配色的推荐 effort → 视为用户自选」。
		 * 它与「恢复跟随配色」按钮部分自锁 —— 实测（把函数抽出执行，配宣纸）：
		 *     用户选 coral    → 按钮写入 coral   → 点之后仍 coral   ❌（宣纸自带 sunrise）
		 *     用户选 custom   → 按钮写入 custom  → 点之后仍 custom  ❌
		 *     用户选 ocean    → 按钮写入 sunrise → 点之后 sunrise   ✓
		 *     用户选 graphite → 按钮写入 sunrise → 点之后 sunrise   ✓
		 * 原因是 `custom` / `user:*` 被无条件判成「用户自选」，按钮把标记置 false 后
		 * 推断立刻又把它判回来。
		 *
		 * 老配置兼容同样走一次性迁移（migrateLegacyEffortOwnership）：
		 * 只在 `effortUserSet` 字段缺失时推断一次并写回配置。
		 */
		function effortOwnedByUser(s) {
			if (!s) return false
			return s.effortUserSet === true
		}
		/**
		 * 老配置迁移（推理条）：只在 `effortUserSet` 字段不存在时推断一次并写回。
		 * @param {object} s 当前配置快照
		 * @returns {object|null} 需要写回的迁移字段；不需要迁移返回 null
		 */
		function migrateLegacyEffortOwnership(s) {
			if (!s || s.effortUserSet !== undefined) return null
			const cur = s.effortGradient
			if (typeof cur !== 'string') return null
			/* 0.17.3：炭金推荐从 inferno（橙）换成 codex（蓝紫）。老配置没有 effortUserSet 标记、
			   值仍是旧默认 inferno 时视为「跟随配色」，不锁成用户自选。 */
			if (cur === 'inferno') return null
			/* custom / user:* 一定是用户自己弄的 */
			if (cur === 'custom' || cur.startsWith('user:')) return { effortUserSet: true }
			/* 内置方案：如果它不是任何配色的推荐值，说明用户特意选过 */
			for (const pid of Object.keys(PALETTES)) {
				if (PALETTES[pid] && PALETTES[pid].effort === cur) return null
			}
			return { effortUserSet: true }
		}
		function effectiveEffortId(s2) {
			const st = s2 || settingsValue()
			if (effortOwnedByUser(st) && typeof st.effortGradient === 'string') {
				return st.effortGradient
			}
			const pid = (st && st.palette) || DEFAULT_PALETTE_ID
			const pal = PALETTES[pid]
			if (pal && typeof pal.effort === 'string') return pal.effort
			return (st && st.effortGradient) || DEFAULT_EFFORT_GRADIENT
		}
		/** 当前生效的推理条对象。 */
		function effectiveEffort(s2) {
			return effortGradientById(effectiveEffortId(s2))
		}
		/** 强调色的 schema 默认值（仅在配色缺少 accent 时兜底）。 */
		const DEFAULT_ACCENT_FALLBACK = '#F56619'
		/** 生成自定义方案的色标串。
		    空串 = 「无/透明」：**跳过该站**，只把有色站按原百分比（0/34/67/100）
		    输出，CSS linear-gradient 会在前后两个有色站之间自动平滑过渡
		    —— 即「从前一个颜色过渡到下一个」，而不是补成同色的平段
		    （2026-11-14 真机反馈后修正）。4 站全空时回退默认实色。 */
		function customCssStops(colors) {
			const arr = Array.isArray(colors) && colors.length === 4 ? colors : DEFAULT_EFFORT_CUSTOM
			const ok = (c) => /^#[0-9A-Fa-f]{6}$/.test(c)
			const at = [0, 34, 67, 100]
			const stops = []
			for (let i = 0; i < 4; i++) {
				const x = arr[i]
				if (x === '') continue                 /* 无色站跳过 */
				stops.push((ok(x) ? x : DEFAULT_EFFORT_CUSTOM[i]) + ' ' + at[i] + '%')
			}
			if (stops.length === 0) return DEFAULT_EFFORT_CUSTOM.map((c, i) => c + ' ' + at[i] + '%').join(', ')
			/* 少于 2 个色标时 linear-gradient 不会过渡：补一个终点，保证始终有渐变 */
			if (stops.length === 1) stops.push(stops[0].split(' ')[0] + ' 100%')
			return stops.join(', ')
		}
		/** 当前生效的色标串：自定义方案从配置读，其余用预置。 */
		function activeCssStops(g, settings) {
			return g.custom ? customCssStops(settings && settings.effortCustomColors) : g.cssStops
		}

		/* ---- 用户自存预设（2026-11-16）----
		   存在 effortUserPresets（JSON 字符串），形如：
		     [{"id":"user:1699999999999","name":"我的蓝","colors":["#..","#..","#..","#.."]}]
		   设计约束：
		     · 只存 4 个色值（与内置预设同构），用 customCssStops 生成渐变；
		     · 解析失败一律回落空数组 —— 坏数据不能连累内置预设；
		     · 最多 EFFORT_USER_PRESETS_MAX 个，超出时丢弃最旧的；
		     · id 用 user:<毫秒时间戳>，与 Host schema 的 /^user:\d{1,16}$/ 对齐。 */
		const EFFORT_USER_PRESETS_MAX = 6
		function parseUserPresets(raw) {
			if (typeof raw !== 'string' || raw === '') return []
			let arr
			try { arr = JSON.parse(raw) } catch (e) { return [] }
			if (!Array.isArray(arr)) return []
			const out = []
			for (const it of arr) {
				if (!it || typeof it !== 'object') continue
				const id = typeof it.id === 'string' ? it.id : ''
				if (!/^user:\d{1,16}$/.test(id)) continue
				const colors = Array.isArray(it.colors) ? it.colors : null
				if (!colors || colors.length !== 4) continue
				const okColors = colors.every((c) => c === '' || /^#[0-9A-Fa-f]{6}$/.test(c))
				if (!okColors) continue
				const name = (typeof it.name === 'string' && it.name.trim()) ? it.name.trim().slice(0, 24) : '未命名'
				out.push({ id, name, colors: colors.slice() })
			}
			return out.slice(-EFFORT_USER_PRESETS_MAX)
		}
		/** 把用户预设转成与内置同构的 gradient 对象，便于复用 gradCard / activeCssStops。 */
		function userPresetToGradient(p) {
			return {
				id: p.id, label: p.name,
				desc: '用户预设',
				cssStops: customCssStops(p.colors),
				custom: false,
				userPreset: true,
				colors: p.colors
			}
		}

		/* 按 scheme 找色板：默认配色（炭金）若属于该 scheme 就优先返回它（默认皮肤 = 炭金），
		   否则回落到该 scheme 注册表里的第一套。
		   这是「配色方案」与「DSH 深浅状态」之间的唯一桥接点。 */
		function paletteForScheme(scheme) {
			const def = PALETTES[DEFAULT_PALETTE_ID]
			if (def && def.scheme === scheme) return def
			for (const key of Object.keys(PALETTES)) {
				if (PALETTES[key].scheme === scheme) return PALETTES[key]
			}
			return PALETTES[Object.keys(PALETTES)[0]]
		}

		const DARK = paletteForScheme('dark').colors
		const LIGHT = paletteForScheme('light').colors

		/* 共享几何常量 —— 所有配色共用，不随主题变。
		   集中声明避免「改一处漏一处」（坑 15 教训）。 */
		/* 默认几何 —— 用户没配置时用这套（= 之前的定稿值，视觉零变化）。 */
		const GEO_DEFAULTS = Object.freeze({
			topStrip: 6,        // 顶部细线高度
			titleRowH: 48,      // 工具行高度（顶条 6 + 48 = 54 = frame padding-top）
			radius: 6,          // 面板圆角
			gutter: 6,          // 四周留边宽度
			edge: 1,            // 描边线宽
			rowH: 30,           // 侧栏行高
			sidebarW: 268,      // 推荐侧栏宽度（官方范围 264-420）
			bubbleR: 14,        // 用户气泡圆角
			avatarSize: 26,     // 对话头像边长
			avatarR: 12,        // 头像圆角比例（%，50 = 正圆；默认 12 ≈ 3px 可感知收角）
			avatarsOn: true     // 是否渲染对话头像
		})

		/* 生效几何 —— **必须是 let**：设置页改完要能热更新。
		   applyThemeTokens / buildCss 每次重绘都读这里的当前值。 */
		let GEO = Object.assign({}, GEO_DEFAULTS)

		/** 用设置值覆盖几何默认值（只覆盖给了值的字段）。 */
		function applyGeometryFromSettings(s) {
			const next = Object.assign({}, GEO_DEFAULTS)
			if (s) {
				if (typeof s.topStrip === 'number') next.topStrip = s.topStrip
				if (typeof s.toolbarHeight === 'number') next.titleRowH = s.toolbarHeight
				if (typeof s.panelRadius === 'number') next.radius = s.panelRadius
				if (typeof s.panelGutter === 'number') next.gutter = s.panelGutter
				if (typeof s.sidebarRowHeight === 'number') next.rowH = s.sidebarRowHeight
				if (typeof s.sidebarWidth === 'number') next.sidebarW = s.sidebarWidth
				if (typeof s.bubbleRadius === 'number') next.bubbleR = s.bubbleRadius
				if (typeof s.avatarSize === 'number') next.avatarSize = s.avatarSize
				if (typeof s.avatarRadius === 'number') next.avatarR = s.avatarRadius
				if (typeof s.avatarsEnabled === 'boolean') next.avatarsOn = s.avatarsEnabled
			}
			GEO = next
		}

		/* ---------------------------------------------------------------
		 * SEL —— DSH DOM 映射层（工厂：传入 buildCss 的 scope）
		 *
		 * **全部官方哈希类名选择器只允许出现在这一层**。
		 * DSH 升级改了 DOM → 只修这里；组件层（buildCss）只消费 S.*。
		 * 选择：data-* 属性选择器是半公开 API，较稳，保留在组件层内联；
		 * class 哈希（CSS modules）是 fragile 的，必须走 SEL。
		 * 取证方式：document.title 诊断遍历（2026-11-04）。
		 * --------------------------------------------------------------- */
		const SEL = (scope) => ({
			// 框架
			frame: "[class*='frame']:has([class*='centerCol'])",
			frameTop: "[class*='frame']:has([class*='sidebarCol'])",
			sidebarCol: "[class*='sidebarCol']",
			centerCol: "[class*='centerCol']",
			// 会话头部 / 工具行
			titleRow: "[data-slot='conversation.session.header'] [class*='titleRow']",
			anyTitleRow: "[class*='titleRow']",
			titleCluster: "[data-slot='conversation.session.header'] [class*='titleCluster']",
			headerActions: "[data-slot='conversation.session.header'] [class*='headerActions']",
			headerUtilities: "[data-slot='conversation.session.header'] [class*='headerUtilities']",
			headerCorner: "[data-slot='conversation.session.header'] [class*='headerCorner']",
			anyHeaderUtilities: "[class*='headerUtilities']",
			anyHeaderCorner: "[class*='headerCorner']",
			headerBlock: "[data-slot='conversation.session.header'] > div[class$='_header']",
			// 压平范围必须限 frame 之内（2026-11-04）：全局版会把 body 级门户页面
			// （充值页等 dshmarket overlay）自己的头部也压成 0 高，导航/返回键消失。
			// **2026-11-08 事故修复**：官方窗口 header 是 <header data-window-drag>，
			// 而 TodoPanel 的 DXuOLW_header 是 <button>（root 是 overflow:hidden）。
			// 旧选择器裸 [class*='_header'] 把两者一起压成 height:0 → 石墨2/云白2
			// （full 布局）下任务框连缩小态都消失；皮肤1 不注入布局层所以正常。
			// 加 header 标签限定：只命中官方窗口 <header>，不碰任何 <button>。
			// 比 Level 4 复杂 :not 更保守，Chromium/Electron 全版本确定生效。
			officialHeader: "[class*='frame']:has([class*='centerCol']) header[class*='_header']:not([data-slot])",
			crumbs: "[data-slot='conversation.session.header'] [class*='crumbs']",
			// 页签行
			tabsRow: "[data-slot='conversation.session.header'] [class$='_tabs']",
			viewTabs: "[data-slot='conversation.session.header'] [class$='viewTabs']",
			tab: "[data-slot='conversation.session.header'] [class$='_tab']",
			tabLabel: "[data-slot='conversation.session.header'] [class$='_tabLabel']",
			// 侧栏行（文字层级）
			sideSection: "[class*='sidebar'] :is([class*='sectionTitle'], [class*='sectionLabel'], [class*='groupTitle'], [class*='groupLabel'])",
			sideProjectTitle: "[class*='sidebar'] [class*='projectRow'] :is([class*='title'], [class*='projectText']), " + scope + " [class*='sidebar'] [class*='projectText'] > [class*='title']",
			sideProjectSvg: "[class*='sidebar'] [class*='projectRow'] svg",
			sideProjectRow: "[class*='sidebar'] [class*='projectRow']",
			sideLogoRow: "[class$='_logoRow']",
			sideBrand: "[class$='_brand']",
			sideNewSession: "[class$='_newSession']",
			sideSessionTitle: "[class*='sidebar'] :is([class*='sessionRow'], [class*='searchResultRow']) [class*='title']",
			sideSessionTime: "[class*='sidebar'] :is([class*='sessionRow'], [class*='searchResultRow']) [class*='time']",
			// 右栏（dockkit）
			rpPanel: "[data-sidebar-right-panel]",
			rpOpen: "[data-sidebar-right-panel][data-sidebar-right-open]",
			rpStrip: "[data-sidebar-right-panel] [class*='_tabHostHeader']",
			dockPane: "[data-sidebar-right-panel][data-sidebar-right-open] [data-dockkit-pane]",
			// 右栏开始页卡片（两种模块变体，2026-11-04 取证）
			entry: "[class$='_entry']",
			entryIcon: "[class$='_entryIcon']",
			shimmerDecoration: "[class*='_decoration']",
			shimmerSweep: "[class*='_sweep']",
			shimmerText: "[data-shimmer-text]",
			// 内容组件（fragile 哈希，同样收拢）
			bubble: "[class*='bubble']",
			composerCardish: "[class*='composerCard'], [class*='inputCard']",
			floating: "[class*='menu'], [class*='Menu'], [class*='dialog'], [class*='Dialog'], [class*='popover'], [class*='Popover']"
		})

		/* ---------------------------------------------------------------
		 * SPEC —— ZCode 设计规格层
		 *
		 * 全部视觉度量集中于此；改设计 = 改这里。
		 * 值的出处标注：[ZC源码] = ZCode 前端源码实测，
		 * [ZC截图] = 用户提供的 ZCode 参考截图实测，[DSH] = DSH 侧约束。
		 * 阶段 1（结构搬迁）先落当前值，保证零视觉变化；
		 * 阶段 2（右栏对齐）再改为 ZCode 值。
		 * --------------------------------------------------------------- */
		const SPEC = {
			radius: {
				panel: 6,      // [ZC截图] 参考图左上角弧 6px
				window: 8,     // [ZC截图] 窗口左上角
				card: 16,      // [DSH] composer 卡现状 16
				entryCard: 12, // [ZC截图] 右栏开始页卡片圆角（阶段2 已启用）
				iconTile: 8    // [ZC截图] 卡片图标块圆角
			},
			space: {
				cardGap: 10,       // [DSH] 阶段1=现状卡间距；阶段2 → 12-16（ZC）
				sectionGap: 24,    // [ZC截图] 分区之间
				stripPadX: 20,     // [DSH] 工具行/页签行左右内边距
				cardPadX: 14,      // [ZC截图] 卡片左右内边距
				cardPadY: 10       // [ZC截图] 卡片上下内边距
			},
			size: {
				iconTile: 36,      // [ZC截图] 卡片图标块
				entryIcon: 26,     // [DSH] 现状 entry 图标
				stripH: 38,        // [DSH] 右栏 dockkit 顶条实测 38px
				badge: 22          // [DSH] 头部徽标高
			},
			type: {
				sectionTitle: '600 15px',
				cardTitle: '500 13px',
				cardDesc: '400 12px'
			}
		}

		/* ================================================================
		 * 2026-12-05：分组降级机制（CSS_GROUPS / splitCssGroups / probeGroup /
		 * groupEnabled / effectProbe / LAYOUT_MARK / tokenOnly / degradeMode）
		 * **已整体删除**。
		 *
		 * 为什么删（都是实测，不是推断）：
		 *   ① 8 套配色的 `layout` 全是 `'plain'` → `tokenOnly` 恒 true；
		 *      而 `LAYOUT_MARK` 位于 buildCss 模板的**最后 85 个字符**
		 *      （模板 60487 字符，标记在偏移 60402），`css.slice(0, markAt)`
		 *      切掉的只是一句注释 —— 所有内置配色的 CSS 产物完全相同。
		 *   ② `CSS_GROUPS` 的 14 个 anchor 字符串**在模板里一个都不存在**
		 *      （实测 14/14 NOT FOUND），`splitCssGroups` 的 `at[]` 全是 0，
		 *      `probeGroup` 永远没机会禁用任何组 → `GROUP_DISABLED` 恒 `[]`
		 *      → `degradeMode` 恒 false → 整条「契约探针 + 自动降级」是死代码。
		 *   ③ `CONTRACTS` / `probeContracts` / `shouldDegrade` 同样无人调用。
		 *
		 * 为什么**不是**把 LAYOUT_MARK 移回布局层起点：
		 *   那样 `tokenOnly` 恒 true 会把标记之前的 443 个规则块整段切掉，
		 *   其中包含 9 处 `${GEO.*}` 引用（设置页「头像尺寸 / 头像圆角 /
		 *   侧栏行高」三个滑块靠它们生效）、4 处头像开关门控规则
		 *   （「显示对话头像」「给「我」头像加外框」）、14 处官方 bug 修复补丁。
		 *   那是视觉回归，不是修复。
		 *
		 * 现在的做法：buildCss 直接返回完整 CSS —— 与删除前的**实际注入内容
		 * 逐字节一致**（因为 tokenOnly 本来就什么都没切掉），零视觉变化，
		 * 只是代码不再声称一套不存在的机制。
		 * ================================================================ */

		/* ================================================================
		 * 2026-12-05：代码语法高亮字符色（--shiki-token-*）—— 方案 B
		 *
		 * 用户决定：代码块**背景跟皮肤**（插件早已接管，见下方 markdown-code-block），
		 * **字符保留官方 9 色相** —— 因为官方那套色彩身份（粉=关键字 / 紫=函数 /
		 * 绿=字符串 / 橙=参数）是几十年积累的阅读肌肉记忆，换成单色相后每个
		 * token 都要重新学。
		 *
		 * 实测背景：官方默认是 --dsw-static-neutral-bluish-50（浅）/ -900（深），
		 * 都是官方蓝灰；插件接管后是 color-mix(text 5%, bg1)，跟皮肤走。
		 * 字符色官方在 shiki.css 里硬编码（实读 app.asar）：
		 *   :root{ --shiki-token-keyword:#d6336c; ... }  浅色档
		 *   body[data-ds-dark-theme]{ --shiki-token-keyword:#faa2c1; ... }  深色档
		 * 插件原先**一个都没覆盖** → 换配色后代码块字符仍是官方 OpenColor 调色板。
		 *
		 * 现状问题（实测）：深色 6 套皮肤官方字符色全部 ≥6.58:1 ✓；
		 * 但**浅色两套（云白 / 宣纸）有 7/9 个 token 低于 4.5:1** ——
		 *   云白 comment 2.69 / string 2.79 / parameter 2.90 / constant 3.40 …
		 *   宣纸 comment 2.74 / string 2.85 / parameter 2.96 / constant 3.47 …
		 * 这是官方字符色在浅底上的固有问题，与插件无关。
		 *
		 * 方案 B 的做法：**只把浅色档每个 token 的明度压深到 ≥4.5:1，
		 * 色相与饱和度完全不动**（实测色相变化 ≤0.4°、饱和变化 ≤0.4），
		 * 所以「粉=关键字、绿=字符串」的色彩身份 100% 保留，只是整体略深。
		 *   · 本来就达标的 function（5.10/5.20）与 punctuation（6.62/6.76）**不动**
		 *   · 不达标的按语义重要性给不同目标对比度（不是统一压到 4.5）——
		 *     统一压会把 9 个 token 挤进同一区间，实测可辨性从 1.04 掉到 1.00
		 *   · 压深后可辨性 1.02，与官方原样 1.04 基本持平
		 * 深色档**完全不动**（本来就全部达标）。
		 * ================================================================ */
		const SHIKI_TOKEN_OVERRIDE = {
			/* 质肤·云白（代码底 #E7E7E9）—— 官方浅色档压深 */
			cloud2: {
				'shiki-token-keyword': '#A92251',
				'shiki-token-constant': '#1663A9',
				'shiki-token-string': '#227231',
				'shiki-token-string-expression': '#257535',
				'shiki-token-link': '#1664AD',
				'shiki-token-parameter': '#A13E08',
				'shiki-token-comment': '#626971'
				/* function(#6741d9, 5.10) / punctuation(#495057, 6.62) 已达标，不覆盖 */
			},
			/* 质肤·宣纸（代码底 #EDE9E2）—— 官方浅色档压深 */
			ricepaper: {
				'shiki-token-keyword': '#AB2252',
				'shiki-token-constant': '#1664AB',
				'shiki-token-string': '#227432',
				'shiki-token-string-expression': '#257736',
				'shiki-token-link': '#1665AE',
				'shiki-token-parameter': '#A33F08',
				'shiki-token-comment': '#636A72'
				/* function(#6741d9, 5.20) / punctuation(#495057, 6.76) 已达标，不覆盖 */
			}
			/* 深色 6 套（石墨/墨玉/藏青/石墨紫/曜黑/栗木）官方字符色全部 ≥6.58:1，
			   不需要任何覆盖 —— 保持官方原样。 */
		}
		/* ---- 纸纹 tile 表（2026-12-17 v10：浅色改同色相双尺度，深色不动）----
		   **深色 7 套沿用 v8（用户认可）**：1px 白噪，sd 2.3 / 3.1，
		   adj/sd≈1.14、lag1≈0。
		   **浅色 11 套 v10（用户 2026-12-17 反馈：豆沙/薰衣草颗粒不舒服）**：
		   旧 v9 是灰阶 tile + normal 混合，tile 均值 == 底色亮度 L。
		   但灰阶叠在彩色底上 = 往底色里蒙灰：暗点（最暗 10% 颗粒）
		   的彩度 C* 从底色 14~16 掉到 7~9（豆沙 9.4/16、薰衣草 7.7/14），
		   合成平均 RGB 每通道漂 3~5 级；云白底色几乎无彩，所以只有
		   豆沙/薰衣草/蜜茶这类高彩底显脏，宣纸（暖色弱）不显，
		   且 11 套的噪声形态实测与云白相关 0.995~0.996 —— 形态完全相同。
		   新浅色（v10）：
		   · 同色相等量标量颗粒：tile_c = 底色_c + d（d 为整数零均值标量噪声，
		     幅度取「底色到 0/255 的公共余量 × 0.9 / 3」），逐通道再回中到底色均值
		     → normal 混合不再拉灰；暗点 C* 100% 保留（豆沙 16.0/16、薰衣草 14.0/14），
		     合成平均 RGB 漂移 0.00 级。
		     （先前试过乘性 tile = 底色*(1+k*n)：近白底 34.9% 像素顶到 255 截断，
		      已弃用。）
		   · 双尺度噪声：低频云斑（sigma≈1.6，权重 0.20）+ 高频细粒
		     （sigma≈0.35，权重 0.80），对齐参考图 10 的多尺度能量
		     （[1, 0.56, 0.29, 0.17, 0.13]，v9 单尺度为 [1, 0.60, 0.33, 0.16, 0.06]）。
		   · 每套独立 seed（sha256(id)）+ 细微方向差异：
		     薰衣草/蜜茶/雾蓝/竹青 横向；豆沙/莲紫/烟紫 纵向；其余各向同性。
		   · 合成亮度目标 sd=1.8（v9 为 2.8、v8 为 5.0）。
		   · 编码：索引色 PNG（256 色内），单张 2.2~2.8KB，
		     11 套合计 28.6KB（与 v9 灰阶 11 套约 28KB 几乎相同；深色 7 套不变）。

		   实现：tile 为 RGB PNG；逐通道均值精确等于底色 RGB（误差 <= 0.013 级），
		     合成亮偏 |drift| <= 0.01 级，色度不损失。
		   **深色 7 套**仍是灰阶 PNG + normal 混合，均值 == 底色亮度 L。

		   **为什么每套一张**：normal 混合下 out = 底色*(1-a) + tile*a，
		   要只加颗粒不改底色，tile 均值必须等于底色（浅色为 RGB，深色为 L）。

		   CSS 侧 --buxu-paper-size 必须同步写 64px（写 128px 会插值放大，
		   颗粒被平滑、sd 掉 34%）。 */
		const PAPER_TILES = {
			/* cloud2  tileSd=3.31  alpha=0.5434  compSd=1.80  等量颗粒(各向同性) 暗点C*=2.0/2 */
			cloud2: { alpha: 0.5434, img:
				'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'
			},
			/* ricepaper  tileSd=2.41  alpha=0.7457  compSd=1.80  等量颗粒(各向同性) 暗点C*=11.0/11 */
			ricepaper: { alpha: 0.7457, img:
				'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' +
				'AAAASUVORK5CYII='
			},
			/* lavender  tileSd=3.91  alpha=0.4606  compSd=1.80  等量颗粒(横向) 暗点C*=14.0/14 */
			lavender: { alpha: 0.4606, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAUVBMVEX28f/18P707/3z7vzy7fvx7Prw6/nv6vju6fft6Pbs5/Xr' +
				'5vTq5fPp5PLo4/Hn4vDm4e/l4O7k3+3j3uzi3evh3Org2+nf2uje2efd2Obc1+U2J9N2AAAJfElEQVR42h2Y2WLcOg5EFVviBhDg' +
				'pu7c+f8PnYP4IYltiU0WamOuXuXzjLeVourjSaVsaelMq9W99Lys+fg086Uyh3cb+Xl+x1h1LqlmV1OfyfrTm+25k46612zFTr6l' +
				'151yudszUpflTYfXJjJK1vHy7zG6XGLSzXpRKU21+vY1tfch/FGr6LQ2mvUu1nPz2Wx0Hu6j6umDb64tqq3IlO6d3SxbysPq8a23' +
				'Zm02V7M6u/V2Sv/seVavw87ulm1ep2jdPJuymenbvdSnztrGVBEO0bwsE1cV7+vr09vYr8vq5kPVxjXViu3hvK+efZtNUQ9AWbWy' +
				'35676+yl23nP1wpn1775nLV9Vrt8ZnHrInPeHNk+ICCtjK7LT5U+4yjd+Cw/28+as99mQwM6EW3XGUW2NrF3AqTPKQkAeaJqaZae' +
				'LcyPjezBR/vnnMHrXRujkma/9epa+lQ3OwaaTRmpGVtSCSyt6aNMvMtIeXX3aWtMqTnzSj/M4mrMcvhu7eHXPvs0yRyll6FNIUFu' +
				'ffbRpktfzHnBJeYG/bTYaGtcsMF07pcDiTf/DHmqKbzcPJhFa2awJTP6Vq37EBurg4CxjXpDpJb61lKlDpgDN4GHBWqp3z31luYC' +
				'NFb7v205r/vKmR0pR09Q5NLMztoDoZuM3WtZPVUrpfUj/AIKNF0z1kxgDleG5GLQg+FcEPaSd5UuxRdnk9NL8zU4a+EQvd86G4Td' +
				'QWqg0l8QXr1llcopeO/YtfZZ5rls+wlk4BCDhMccStAHh+qtM06bHLXOgTY0sQFhTYF315BhyG3Plqf1xa82GlkLAaOhVmtbCOr5' +
				'9dUm27GKbvqNygdEAtfLZI0K8SpKZzEO8s5zBCYjz9rZTLU4NfQUxRwq41bUGdoGU47QwbaPNJwzWxA0TnQ+p7H1JpUFXBq8Kgl0' +
				'HEwbaI+Wf44ae74OT+QuqSChOl9x16en1zELLU8f7NWKvniC7S/H4MAVu0i/N+h8XK5VNSP1QBvYVga+Pw1SMpOY7BtGEZJ6EmyY' +
				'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' +
				'4KYRMKv0/wNsMc/osQKipQAAAABJRU5ErkJggg=='
			},
			/* rose  tileSd=3.91  alpha=0.4604  compSd=1.80  等量颗粒(纵向) 暗点C*=16.0/16 */
			rose: { alpha: 0.4604, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAUVBMVEX/8u/+8e798O387+z77uv67er57On46+j36uf26eb16OX0' +
				'5+Tz5uPy5eLx5OHw4+Dv4t/u4d7t4N3s39zr3tvq3drp3Nno29jn2tfm2dbl2NVKrMQ6AAAJbElEQVR42i2XWZLcOg5FZZfECQQB' +
				'Dsoqv/0vtA8qOuwPO1NJYriTLtfSpX6Z1dzOq1pUzb7Eak+1lD6/R5+l7e9ebWr2ubpJbzbFvffZn2vp6G24yKgtvlPrPfcxZFo5' +
				'Y/hobfDM+eg+9Smc8HN66V2m1sSXV2up1CF1rM/kjOb1ybV+uKzFPS83TmnjmE3bXNZVV9fcPec1xMplIn2b+TBK8lVXH17bprPm' +
				'TzadPs0K1VUTExf7oech28pD631dqt2t/7gNf5fkoVWNoqdOo49cu+wly5vkUrWuUdS+dKjU2psOG9ecnR6Fj/reNhpNio5NKfxW' +
				'c6uPa6rMplCq+Ku9Sevbf1y5Yc5LPqfzfUvN+udI1aVTxdbcykEldRnjaXSgc1jr6Ytx8ele3imj52v4eflCGiXMXntRad7boheR' +
				'KiXbmGrzbV+q8aA+/VA0p+YqprGFkVcXRn1zpWhstQ3up0PvW2Pqa+UmqemUx6z5EgZ93PZx8au01956t12l1VgGI1+z8UMGudZr' +
				'fY/VO5WVv0CLR2iBTlVZxFjvFbsf2oBbZagSq2JELt1if6ziv++pNFW0jYCg8oXP44sJ2h7n8jkHSAnY8on03OKpVoAG2+ulTjtM' +
				'rBQGY+Pv3wZUOYRRFV/L9zXH3p3f3V8sgl3ZuxrXJRHK7VrrrBuMNg6DB3VQnXXhus1oqfyqTC6xd8kwwh+WQcvJcipJyu3Va4kn' +
				'ZTT5LBlRl1r5sl6A2xp+5buuzz8puzOaXPUbhD+3tNxL5iCWa2CgQ6U9uSLWr0Pk+ZO5iBFdI6flJzYOZFz7N5Mu4rk40FglXe1t' +
				'ZY7Fnp+csrjBuaeBocaMm13mpT+SBVLaKCajK13COOeeVFaUWqmdTWYx1vt+bLEn+TAUWHxJepSKnolgiG1wzsGTv4uNLTvD8732' +
				'QC7E0Rpd35A0Ft+aDBh7rVi/PnlMOD6HgqVgiZtoQwD4iA/gjzQ2Oml/rVoz363qH6ZzQVla5897+KGqQ2If3qxyLk2hXchFK0AF' +
				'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' +
				'AAAAAElFTkSuQmCC'
			},
			/* sage  tileSd=5.41  alpha=0.3327  compSd=1.80  等量颗粒(各向同性) 暗点C*=9.0/9 */
			sage: { alpha: 0.3327, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAb1BMVEX2//j1/vf0/fbz/PXy+/Tx+vPw+fLv+PHu9/Dt9u/s9e7r' +
				'9O3q8+zp8uvo8ern8Onm7+jl7ufk7ebj7OXi6+Th6uPg6eLf6OHe5+Dd5t/c5d7b5N3a49zZ4tvY4drX4NnW39jV3tfU3dbT3NXS' +
				'29TCy/87AAAKE0lEQVR42h1X14KkRhJE0mw3lElbHuiZ3dP/f+MFehoDlMkMl1uzamP0Wijvg1QuL+RdrUzabfLpTElr4cr0plLb' +
				'VC1VV7TWtex2bnWeNYrKrqWwqp19Jk6EZWL9PoMoi6Wg5nsW6ueokood2q5u7LOurZy9iq3zukeQTNefc5WUpCQOpnhWrbqbeMEi' +
				'Zc8laeP9yGclP7ySbN4s91bGd22JSvlpPlrL+JVTH2V4S+LruzcvfTY1a8Xbj4l0bFPc8ubJa/+YNrc29Bo1j6syzhukCUtEjVb/' +
				'iGfyyr02l2uSEWslOr34ZllWLzdZ9nlV1dHGVXJpbQ4lOmLycveeiFSnYHffZfQDG8yT/V60UWTXPONoFzv2sc461gyBKQeSmkMc' +
				'//blbRxV3OvgVhrFtOoc3Zw3Gp5iEJ+L7H+O3vzKWmfL+o51xj5pdOqlGFGuTas1v3rizH1+a+azbofu+UuycPR6oenWtHQAoXvR' +
				'3GocpbrdVip6m5SkWKuZidwHZbXXFsnw41DiopI0lXWVUgYDMHRUOvovm6NIXTUkiiQ6qdDleBcrjSmbjZWl4omYoXhWzHsZ8TCc' +
				'Q7/NWwRCAFVvlFrbBUtUme3BgTbVsHFdKxntkiLnf1qL6ShyZDO/svTBdcrfiRXFFwpoMO+xhdQkAD/17nnjsXpjtUhBAE6K2XKp' +
				'HYiRd56Ly+vX1yjU0BLOQ6Qms9FFxAdTl7xdpRUFKVAISnvsGqij8PRZJROoJRva7JL3X4CMCc4+sulXbk2ccZ0N/AIsH4BG5xiJ' +
				'Sf17zB/z+enWltD6HplBsDyJ6okDV6U5xu0E6OsmDDZX4zSrkS9HwW3Yebf6wSbZ3rmMzsXZI1apwQTs4nOIXSB37xtWS1xaioNR' +
				'KvMMIBac6UY3hldQAt3Qp6hZUVH2ksNsqxM3k1F1O4iTlnUDCPJsXc24R9Rp791jRXfHQg1exWt92GXowXcDY+meeIo2creYWy/A' +
				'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'
			},
			/* milktea  tileSd=4.81  alpha=0.3746  compSd=1.80  等量颗粒(横向) 暗点C*=23.0/23 */
			milktea: { alpha: 0.3746, img:
				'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'
			},
			/* mist  tileSd=3.60  alpha=0.4994  compSd=1.80  等量颗粒(横向) 暗点C*=16.0/16 */
			mist: { alpha: 0.4994, img:
				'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'
			},
			/* lotus  tileSd=5.41  alpha=0.3328  compSd=1.80  等量颗粒(纵向) 暗点C*=11.0/11 */
			lotus: { alpha: 0.3328, img:
				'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'
			},
			/* apricot  tileSd=3.01  alpha=0.5988  compSd=1.80  等量颗粒(各向同性) 暗点C*=25.0/25 */
			apricot: { alpha: 0.5988, img:
				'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' +
				'gg=='
			},
			/* bamboo  tileSd=5.40  alpha=0.3332  compSd=1.80  等量颗粒(横向) 暗点C*=9.0/9 */
			bamboo: { alpha: 0.3332, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAb1BMVEX4//b3/vX2/fT1/PP0+/Lz+vHy+fDx+O/w9+7v9u3u9ezt' +
				'9Ovs8+rr8unq8ejp8Ofo7+bn7uXm7eTl7OPk6+Lj6uHi6eDh6N/g597f5t3e5dzd5Nvc49rb4tna4djZ4NfY39bX3tXW3dTV3NPU' +
				'29INAd6CAAAKIElEQVR42h2X6Xrztg6E1X6xLXHDRnCT7CQ9vf9rPKP6yQ/HliUSGLwz3CIHr+wmjc/cyYLMWGul682tVubcn2sV' +
				'IosvFl2dNYmThCQqZtq2U4s8S5Oy1C0kZTLOIqWvqn20Us6sPVCK+BVnay7hUC7U/2Wr5n37mZrLqKmudkpok3OTSs2z1Np73kO5' +
				'X/gvB16J6xCRhmWuyTozrY2LO505VLah3M80x9Ahmdql68o7RyqBRhX60t8+7ZyfOdhPT7VUefet8KkuX1lZDtzDdWKVHzXqosqp' +
				'UKKjk3rOhC17IekDS16n1J521u0b9TovsSpCIm9UpJ5zUi+VNWCXaVroIrXVXqdqE5bp5+k8uu8PrtvF6e0nrjBzfzHVUqY36UIl' +
				'cfMoXbFzdMTxrrampWbsrtq49ChSNv9Y9xHV28ghP/9+hdRrp8hFpbUk4u27qKHGFL8e1ZRjmlXwteqLWt74MxqhcaNqJKvhD9WV' +
				'Lrcps63ar9btcrTeuoRHYmlm7D1zR0GCmm8BHyjJoNB52DW0t3GE1BYJVUYp7S5mTjGSD6oUQrKSgnuZdiT3ja1/nx5PomJSZpvS' +
				'v7Hzs0bhSpp2sTCU6MuorEPx4GZe0mJZ+PjSrTfv39Xaj0c2Muzn6fW+DA2d8teDxkgeGGuSi49aQqizM+7k1a2qbgPrXNDX0gPP' +
				'kWXyUsqam+VF9vw6ZPVQZqEhP836renR6vgjEhsr2nj2+j6p9WqUWDE1nAxlKbkmq61kerX3Hxn6kOqelQq+6qkEg2owM3NLEEhJ' +
				'Mfc2LWrZc0HxpjGj6R9FF5P05EZBMDnZQpZVz1rOrhpyKHFbFbqnZ23DT4sR5W6RIZhRidf00LuNwk4Jjd4tiqyPV3sRk+eDYtqu' +
				'7E0rNC+2aEAJb2wmi6Mg0JnptGGh6PuAmp6oZ+tXXyNSKx2b6mnDGyPwBPDo5npwS19ZUEb8vHCwBkJIaZpSMfsJ9d1/aoe62tM6' +
				'9MYbJNxlJvmn4hFF8AN6ycTsYLhNsg0uN6BcYp8+DgzU940qaL2V46FxG+RzvUj0t36VKHaqHAo06DsMUK5LwSjvdlZfGCLxz1w+' +
				'Kuq+xjMfJW2cJNg+GsT8yrnQAs4cs+7lII2Dh9qBz5Xe45C6Pi1dn+ras+cypdQtov1eZFGsYAYAiy8q/hrvBEHmD5U/EQII0F5I' +
				'51Uw8VghRLKXs1QCkQ77FGv5lTQDzbmwueT8TpVzNjFV7KJS6YPyupYayIVBs5h8FejAO2ALoN1yTwlQyVVsjy5sbHuRPKC0FcG1' +
				'nrVhvvqcFxUA1+bACG1PkLzWuDyVgd1ic+WJ+xkUugfGjrz8/FIUjBr0ZCf6Amwyzwt1g0a2HYpB5Suc5SMovJfwRxWiT/nFDjy4' +
				'NIxQex4dMEmwjdnvab1V1up8bADGXcFnmQvynpC7OrHpa/tKMid3MLtJ5lkdNkB49vNsr0oU4gW175taPL08HIYRvi/MNQwJuue/' +
				'tnTssdlpdP1ETAh0icVWENpn8QU/1FfpdavQagn5dM0BpF5TRraDejwCFN91ABf/kaPFiI06NyAOzOaWYx9RNo1eL+GG4kL5/P0G' +
				'U+ioWqJ3P+j6EIxgiho6XLM6tpnCUQyul+fFeUv7HN+J4bzEM1Gru/cJPLZ1jl9O/T8yzuG0dwfOvZ5Xz3/957vejhZRRJVudqbi' +
				'9Z+W+oXZH1QiUMiYQeC3GZYt8dUGVNThhBqP+hnq80g7xlnL22t+W63zc4o2CiBiSj7sdMANgwNIpy/s3PSIbaLhVv2DGtZ0uGzI' +
				'FLFKagwLuk5iD68OP1UJWkbr8LN7GjH0AHJ97TN9PRsnwsAJkKOylQ/a22a8yzKWKabPiqHPBMasa6CQNCtP84nZpLNjMO8MgmBy' +
				'xFJ0K79nowWZpJryhTZhWcBF3edaKJXFp/R636LIDiym0TD3esm3Vl1cbCswmLTg8X++QPXSjgOjHLKTvYdfTdIzyms/s0dUZjgM' +
				'zl6Bmd8T5YUrbVUmo1MZ5E5+gijs87uECTmjl5AeZrxF2KGhNIAB3oaYEDYuFZ3X2iS+dUACyF83TcQI2swpVCQuez8xz7mUBKUZ' +
				'5hU5zKevpPB13NUdIQtJ58TsztbRf3OLzIgf6dnK3RnUPpKkHenJinYa/NjxAIGpkXc9g26oaeDYj6O9G2g92gUeGgGthGecPZaA' +
				'PeDZDfrPVsuO+AGHfOzIU/nQDehG1qiwlg5nqHcjHeZeIURLIw/kpPleMM+CFWIhA85hQx5IYZn3RJv8RKQmx9Qb4qY4qNOB9ywp' +
				'Q4fC0RYWpQSrCucZxF9Ao1ic1JBYq2y2xkVoMW4QMqwZrJbXH6QyCAlVR6BlICLdRMtXwl3RcSPmT7M6uPtmjTCpT0UYIJRPx5kO' +
				'6AO15xTAVjkComtCXIBrxdajtgs1qJixAwVq252Juj7ruMuMQdGTUayUHhk9IX1CrZDNvQWrHbwSoIHBEiRA5EH9bPMDVmJDAYv8' +
				'O/rUiUQGw5YksMkc0A0YED8KYm1zCA555zhSe2k4ESPGtlaCNbe5o3qHzhtZGRIDWBLn1zPnAw8s89kh/f7YkUZg+zu90TdC0pXN' +
				'/UQ6bRNOgrCPk4FZeOar4bID2S45HFHr6f1gxD3q5/MZrR9QDDwKWNrm7CHkT8Uy52rlzjQKzQa6gyT26xmpGFyhWm8uosEB8laH' +
				'f/md+DbIWzp5HZnZNWL5MKpewE0oOdl9APG+LNcrgBX59Xd6HTvLhWi+Wva56bgzYRxXiTgWnEiC2q9S+mcCcrgCaQI0Q+wr9Hvm' +
				'/Croz45Z8IhOgucbUYaEF4SNhA4cACzxnfN5AmLn2dGB921kL8UhyIMHKg+1DFk9sJ0554Z0is2cK8F54JYLUQCJ2XB+KBWqguvc' +
				'ekY8gIMmxlEB0brUBdK2gf70LQCdnkjRXDVkzHN95mk1EmrCVSIMueuOwIjzFh//vn+5ovtetCiGNwFpd5UA2IHjBww3s6MbQnsd' +
				'I8LKbfGcJSYNx+AdyWoReOo4/4DAMrxtdAeNhUj0dTyYO+c79kIA13nCElAB9Pt+RA4E8Dc00BBdMLHzaoCEbvJCmpP2g6QDlK9x' +
				'h4aOST0B24vDC3hHUoa4BV47vSAjYEISPTpy/agZ09g6XmtkZDfFmUhxIcIHpKSAvZTcNCqMrivBlpcAFh5/cF32AGFt8O7PEuQC' +
				'gAwwzDhrgKFFXgRMoYtobQZSv19c9RmQfO9BtusFiUHbZwPW/1k45Rm81sseCK6sN+VBX4DKS+ZvG7GskNFlZix4RZb9dWEv37bq' +
				'9saco0jNrtkOTMH/EA+84ISHwUa2ohffuBjjAQCiqTjmaARao8Fz4GEnYh6yM0oqJzLghCvch1eGVpGJmCl97QqMSY4tFcFtK0Py' +
				'FWkE1gqRf7aB7NAIwQ32jj5VnC+0f9ChioMU5v0pB/IT0gMUKThX49Ap8z6XvopeNcX/A4DaIAWlFSj+AAAAAElFTkSuQmCC'
			},
			/* smokeviolet  tileSd=5.69  alpha=0.3162  compSd=1.80  等量颗粒(纵向) 暗点C*=10.0/10 */
			smokeviolet: { alpha: 0.3162, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAclBMVEX59f/49P738/328vz18fv08Prz7/ny7vjx7ffw7Pbv6/Xu' +
				'6vTt6fPs6PLr5/Hq5vDp5e/o5O7n4+3m4uzl4evk4Orj3+ni3ujh3efg3Obf2+Xe2uTd2ePc2OLb1+Ha1uDZ1d/Y1N7X093W0tzV' +
				'0dvU0NoWrKeGAAAKLElEQVR42h1X6VrruBL0nQMkttZe1FrtBA7z/q94y8Mf8kEsS9W1aRt2Umo1hES1n5ljmopP1Br5mNtSNsuk' +
				'iZSCy6ZlNZ8pcaz7Z3CBtycta5V3CTv7UFPy9VVTaTrch8xqb+XAOdPxEaeYXb2f4xCHRR6hlJK3rE3m9W1HFpbBrZX1Hm5Uq8Ra' +
				'9efbqlbrnbO1omt6s0IkMUYxWqdtJvjkrRF2qpOPRyoSqOD5bLG3ITY6nj/PySnNV0s411Sr8chcWu1byZ9HkdyjrF5skacYuEwW' +
				'ITln+XnVXC1ysZh67fcjXDjzZ0wJn5pu5zWpuFyGMksuctx7H011iu89sZ1t/Puvhmk79ZLy6GI5kjXtVksqG8vVm337hOVGEXGG' +
				's2KTYd+JO5bFGfer1/mm2PjTZSVOWWUuzmsQb+V58FVnPa9R9PvSomk0187pHWtMJTyxnyEi1ZicaS+1ZLHo5AjyanN7e+9a3qlV' +
				'ehUtLEwpFyPPqVDwKXqeVRr3yMkBWDWdGMySFEEde22n6cFZ+1Vj/Y8zNHzCpO5ZuOdX4jREgyauil2oq9gotrkqf2XeVTbB30Ns' +
				'rYlzEhKmxMkY75yr7QfJcsKYg+Sq/ed3dG74NP42H0OWPTw3IAlUfOrqfaKCEc02S8tMQ//JOAVdco5Ypaaj/W3jXTN21wOe0bP3' +
				'tnEuZ5PMOWqOjP2UnxzLyh67cSJRx5TkMMCkjY92CrWcsbDlOkjfY7tKaQlsV8hHJft6HNGir0lnzUFqpcr+e9TqcVS/g1/6NFA+' +
				'evNUDVQuFrgZzm7L5vfU/wHug6VzEFtp/la9T/b5EQBSzM+cLWd9RAJk1rpsEF4qDGkIQ1xXfe5ORoY02NUCUv7thZ1jKvRiJRzE' +
				'xihJtDvG5FPe5sBEI/DXcjUZ4hkzb8WKC0VaEK+9k9PTHOHHgxaRBHRJuZ+rZdmadPoK3ofY39KTGOB499UWlXFc45qtzCytGfYE' +
				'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' +
				'AAAAAElFTkSuQmCC'
			},
			/* slate2  L=22.0  alpha=0.1805  sd=2.3  adj/sd=1.141 (白噪，v8 认可) */
			slate2: { alpha: 0.1805, img:
				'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' +
				'/wNx+JKU89bp6gAAAABJRU5ErkJggg=='
			},
			/* cangqing  L=17.7  alpha=0.227  sd=2.3  adj/sd=1.148 (白噪，v8 认可) */
			cangqing: { alpha: 0.227, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAALEUlEQVR42gXBiY7buLIA0BIXUQWa1tJqwXGSCQbz/5908TCB' +
				'0eOlZYKhJVJUofqdI4f0j+ZB/HyZ7wE0/zKnPJxe8qdUP/OwDKqzo5ysdkVKMwgzZvtlvpcJvv4+cncaUKqR5reZuK0KDPSL' +
				'aaYhCOdRX47bGMVR/wvbl1Kr+kGf40Gq17sPQ2hNiZjMNctvcl3yObZ6toWNVlLkWM63E9icMU4AtzGMQNTSskpDueZVa7bG' +
				'j+I6MhlZbIETJB37QLj7T1mvvfMKrsfw7n9c5X0EO2fB5qu0edBXdwhvGu2G/mBKylbqGnlxHrBgbudRlOOz1VC1BIN0l01J' +
				'JsKRJHJHOYXTx3q+5eIl2RtIy1lOD4CAq3qxHA3piqxUJRVincNi3YD3cmhuVoANArgtafzo2mEbIUKx4rBJPZqC927kCW7t' +
				'DPaYOL1U66HjMCzmEvS4rfZTFDMDEW4GNVBe2//otL9kMBID7zaf/pdytVSlf6SCr79mWbi/TGDL+bijLFGfg4WC7fULtL3S' +
				'6dN3AmNrlyypFVUiayN2XAT1FWLzYpzs5xjsY9FUIfG4WkGigGzXH8zaeHKro1HuRPJv+Vi+Obh161NSTcdik6DhsdR/Rqft' +
				'qpfcB/jTax3xCKlMF+4gtVouy1Jd3Z936btGX9fG1Fa7dQpKPDBkNdReRLhFaAeOsfyMmDJBQh1BFOJDcGgwDUsP0t2H+RRc' +
				'wVur1eO9COo+R/D+u/081bIUz3zsTSnL2WjaXv2LhF23Ys3S1QbnQR4cbsY9FmvCsoKEIIIcfNJNMMLHDgkjsbn2+Phc2y9b' +
				'DBcWgP75bc+hfgmJIUCuDFShZlEb26tORZNG8SUJWQu5m/6PM2bucy+QFj3sZLUghGuvFxclChcm2tsEwpqq5U3fO2rQvXYu' +
				'K5vF/aEiFnZQLK5hrWUxHRYYSxhnbZKRk7Lewasj1CnnRSxOzZn1jPrI7cqYoLb26O3D2LS1MpxjXmjTwY431/MflmtRcMDQ' +
				'eMd+MnZWAirDlbYfAX0zmjTGLmB/tW4PY9nk/UBuMfWXI1V7Y4z8ubwwJMewdlbrm2qjSeGrVTwNj31cxVxojxycjfchBzoZ' +
				'2waTKojJD8AepaQ3AsdeiYiXMdQdz4DqKx2CTr80gBs20stkku0wgqg5f/zECKP483eoGUiSIGkWXMlZoMj4Yd1R/bE6QzjH' +
				'2/hAOjCYgwo011/DUtniJH8ePOGHMvwCedJHYRc5OP+S2nVzZ+eWTJRNxA8zXpGiDaP7FCZhzJEF7b5TWnTRDWllQOnKbCuq' +
				'Z2FyKd0T3fOUyPNolILueQKw0kadOo/hx3JKi6v6chF5Y51tZTorhwWGT3n/VdTaD6mKLsJMb3YG6wdlFmGrBAhwc77h7uPH' +
				'8WHtresCMXIK4x0qpyFNoOhDOecTvef4ngH6BHH499dTQ+MRdt1AREy4PxqArFxyRMr52MAgR+V5d8AA6EcytPcPE1sCHZnA' +
				'CME2YtU8iqnXT4nNHxBJ2yLjtD7ERAYFgNrp9+99x4i/YU85u2ZH+ojnBD0heXTgQPXgd/1U1JDWymc6J2hAKfyQwwV/Kp6M' +
				'vfyU/QPOm/Xl+4W+85yknZ3pI1KOyflTFEco0ri+DM+kTeHMwW3SsNGz4dvy/f9shlYvZQruWSl1tN2/JvQR72XCLuDSUqn2' +
				'kejiAIsWiO5qPr/JkxdYE7fe5lIYXyvF97Xnlyz4/MZtBQbFKgzbJIcI2XqLKlbL+cFzM5Hy8tisdQZ1/WU+p6xmpeBUhFjF' +
				'YDfDd3fBW7K4ejuP8N+bsZfBzoMx4ShqSbEUkF0px2WFQ4mdYSMmw/O0ohU055ecVkU9Hf6dgil1Nmj8yHOfI7QFwxjzSZEs' +
				'XBzZqgeJzy6zYP/+ANzZYVA55XNRxZulppPWc5Np7ThaU9KwYB54zq3EfL7r1iu/7jpMPBsdp7iZQEG4gU8fpDPXPKalhDfP' +
				'NH0sR7ydxKut6MZv9iqN807cWqsKD2LdFBUUebxxsXqD7TqUjkdfu+uXaHU44721QeHN1LRu9Japlx0NXnI4zhMbCriiBt/m' +
				'lhMJN9NIiPouShh1IRdCrKtNvaZ2xYuKI2/8JVuvuJCFUuMe2tqC2KBg4MFJs7tki36Oy1tHjH6wKo6JhLoO+PlNwcutjHJI' +
				'smORh23liIHLUPxR16+3WdrnQMfZ3cjVD5cbkZnRXLvVDS+7HfYI0+0HgCxKBtT5+XVabF1E3nQR5dUU0MGwT84ozJATrFo3' +
				'YekKk3txMEiSkgojV3oHQOqTfp59msjF2CedcHcaYkPKJ90rfe/xo//QTnmlNDwBqdEqDfDMSp5IT4Q2TseZRi+QiUm7NKyL' +
				'iii8a8dgymr/a4Nu61KEiXbs6rJA50IwJxKE5KNLRPce4C+4p0m7Z3RJQQZNykOKAO8a7oQeknL9rtJOakDle+UiqDQ8e/po' +
				'GoC8w++m109oELyLPaXdv7tIkKMiOFMErUglHZ1Pv0DRM7oddnkQoAfoYhBTxYJQKmnaa6VdXo7xtKpVHeI7YfsgN4XwXUqX' +
				'Zn0Ut+C6NNy0lZNEKJ/Slb6y2XSz4LgtXyo6/4Z12Yox3D5Ud/uLOPIXMFy+mdXEupdRFzFm2UX7H+kcCJTvHk3Fi9NE9bcw' +
				'XaQSX9I9Wu2idZdiKytjdMRLu2CgGs3sgpYm1JZEOgNVJZxNVubeln4VOprgvN79Tu2Fm1XgQtT1rzLximxECd2+gmMpJvZm' +
				'lea4dfYZPLm5gyNTtblyiJBBfN9CO1UG7KJcmX+oG6JaS7t2s4GYs+yyi5jdIug++l88raO98Nda0qC8zcqVNsBI9yWsbyYv' +
				'9Dk0C5XSXg0O+v5LgWxjnKKrK/EyvmOtF5VHNM9TdlLZhvyv32/HRdfUwVpB7GD7MroavT7f+gDcBqldDsDFzqpnKfyOM3iw' +
				'VaJGPgCG45KlsNfj3R5rcms5KfADZwIyxDRsJKcZlyNH6POwFFY6vJvxUSdd5Hyec30bkvMY4kmUK4Epiu8dg2UCu6zcaJAj' +
				'QY9qmk14QX+IWki+GMo2UgOAsY1Mp620i7Fo7/0KGYuBaILUpHovvPhf0+edfis6w/kBZ5cj/JPw7M/vOeqG7oMa7t4peHzo' +
				'iKCyy4gIUfd3GD7OCuQ/j5ilbY4FgPVs1Wba35b8rp397PVTA6f4nQzAaZMBbedPiwoRqZO2sMpGVoN9IotSMxphHkIvKX2L' +
				'taRY5zV2jLkl3mgZF1EIw9auMtF3EuTYquyMTEXYbfi96OUY1by3M+MEHLA9rierRDAOdJiEztZkllRMTV29OmiXpeDiWOq3' +
				'5aVMGTYjsMCB2k7coMlQXTEiiGwgmOFjzRy2MZUpugdvh4XqV2tzkQ8lf/KffZx7o9KXMPdzPETvmjxyM8xTTEUZb5eNeihA' +
				'NrW3M4+oZkbh7rO1nAdpymi4vMCfPZZTfLlQh8kvOYSfH2y1TtigpC7+WARzoYS/1/F+DKHq9mMM0Ehr77KmM9gH6Du9GvVK' +
				'vy516VvaenoNEVapWDLP1qGb36tInS504iBLje45VFMER6A8NA4iEEHjHu+gI+wwRHeH5IAmuCuC893pfzFN6nGGewK9I0zw' +
				'IduMnxiHVGdeBXZKd5cxVMIv3+6FNrEMoQx5sdpwYP2QJ2kvst90q02vC5dFwukhjVksdnG6L5Y/5fm2gYaDADvO6qCs4eag' +
				'fWmzU6tj8fgZPykMbGfm2KMc89AoKvynyWE8ZSzDZ++OYBRI4DUlXhcyUWkJJVBbLxWHvzyWIueTt1Ts/wPjykYwYeSmRwAA' +
				'AABJRU5ErkJggg=='
			},
			/* nightviolet  L=20.7  alpha=0.1909  sd=2.3  adj/sd=1.161 (白噪，v8 认可) */
			nightviolet: { alpha: 0.1909, img:
				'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'
			},
			/* scarletnight  L=22.3  alpha=0.1788  sd=2.3  adj/sd=1.147 (白噪，v8 认可) */
			scarletnight: { alpha: 0.1788, img:
				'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' +
				'AABJRU5ErkJggg=='
			},
			/* mossnight  L=24.0  alpha=0.1638  sd=2.3  adj/sd=1.145 (白噪，v8 认可) */
			mossnight: { alpha: 0.1638, img:
				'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'
			},
			/* tanjin  L=47.0  alpha=0.0854  sd=2.3  adj/sd=1.14 (白噪，v8 认可) */
			tanjin: { alpha: 0.0854, img:
				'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'
			},
			/* olive  L=71.8  alpha=0.0752  sd=3.099  adj/sd=1.144 (白噪，v8 认可) */
			olive: { alpha: 0.0752, img:
				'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'
			},
		}
		/** 当前配色的纸纹（tile + alpha）。未知 id 回落到默认配色，保证永不 undefined。 */
		function paperTileFor(pid) {
			if (isCustomPaletteId(pid)) {
				try {
					const defs = parseCustomPalettes(settingsValue().customPalettes)
					for (const d of defs) if (d.id === pid) return _customPaperTileFor(d)
				} catch (e) { /* 出错回落默认纸纹 */ }
			}
			return PAPER_TILES[pid] || PAPER_TILES[DEFAULT_PALETTE_ID]
		}

		/** 当前配色 id，由 applyThemeTokens 在调 buildCss 前写入（见那里的说明）。 */
		let shikiPaletteId = null
		/**
		 * 生成 shiki 字符色的 CSS 声明（2026-12-05 方案 B）。
		 *
		 * 抽成函数而不是在模板里内联 IIFE：模板是 CSS 文本，内联 JS 会让
		 * 「剥注释后的规则体比对」这类静态检查把 JS 花括号误算成 CSS 规则块
		 * （实测规则块数 508 → 510 的假差异就是这么来的）。
		 *
		 * @returns {string} 形如 "  --shiki-token-keyword: #A92251 !important;\n…"
		 *   当前配色没有覆盖表时返回空串 —— 深色 6 套保持官方原样。
		 */
		function shikiOverrideCss() {
			const ov = SHIKI_TOKEN_OVERRIDE[shikiPaletteId] ||
				(isCustomPaletteId(shikiPaletteId) && PALETTES[shikiPaletteId] &&
					PALETTES[shikiPaletteId].scheme === 'light'
					? SHIKI_TOKEN_OVERRIDE.cloud2 : null)
			if (!ov) return ''
			const keys = Object.keys(ov)
			if (!keys.length) return ''
			return keys.map((k) => '  --' + k + ': ' + ov[k] + ' !important;').join('\n') + '\n'
		}

		/**
		 * @param {object} p 已应用用户偏好（含 s.accent）的色板
		 * @param {string} baseAccent 色板原生的强调色（不随用户 accent 变）
		 *   2026-11-06 用户定调：强调色只作用于「局部特殊部分」（发送键、
		 *   选中态、下划线、滑块、链接），绝不能改变整体框架主体配色。
		 *   官方有些 token（brand-primary 等）会被大面积组件消费，
		 *   因此这些 token 一律喂色板原值，用户 accent 只写进
		 *   --buxu-user-accent 这个专用变量，供白名单控件使用。
		 * @param {boolean} dark 该配色是否为深色档
		 *
		 * 2026-12-05：移除 `tokenOnly` 形参。8 套配色全是 layout:'plain' →
		 * tokenOnly 恒 true，而 LAYOUT_MARK 在模板末尾 → slice 什么都没切掉，
		 * 这个参数对产物零影响，只会误导读者以为存在「只注入 token 层」的模式。
		 */
		function buildCss(p, dark, baseAccent) {
			const scope = dark ? 'body[data-ds-dark-theme]' : 'html:not([data-ds-dark-theme]) body'
			/* 2026-11-18：需要同时限定「侧栏展开态」的选择器用这个。
			   原写法把 scope 前缀拼在 html:not([data-sidebar-collapsed]) 之后，
			   浅色下会展开成两个 html 串在一条选择器链上（html 是根元素，
			   不可能嵌套），整条恒不匹配。这个 bug 之前没被发现，因为默认
			   配色是深色（石墨），测试只走深色路径；默认改为云白后才暴露。
			   注意：本条注释不要出现反引号与美元花括号，否则会干扰
			   _btcheck 对模板字面量边界的识别。 */
			const scopeExpanded = dark
				? 'html:not([data-sidebar-collapsed]) body[data-ds-dark-theme]'
				: 'html:not([data-sidebar-collapsed]):not([data-ds-dark-theme]) body'
			const frameAccent = baseAccent || p.accent
			const userAccent = p.accent
			const userAccentContrast = accentForeground(userAccent)
			const userAccentText = dark ? p.accent : accentForeground(p.accent)
			const S = SEL(scope)
			/* 纸纹 tile：按当前配色取（applyThemeTokens 在调 buildCss 之前
			   已把配色 id 写进 shikiPaletteId，两者共用同一处写入点）。 */
			const paperTile = paperTileFor(shikiPaletteId)
			const css = `
/* 窗口四角底色：html/body 跟随侧栏色。
   frame 的 8px 圆角抠掉的楔形区露出的是 html/body 背景——
   之前是面板色 #161616，与侧栏 #2B2B2B 只差 8% 亮度，
   看起来就是「没有弧度的黑角」。刷成侧栏色后楔形成为侧栏的一部分，
   圆角轮廓由 frame 圆角 + 顶部细线伪元素共同勾出。

   **只能刷 html，不能刷 body**（实测教训）：
   body 是 centerCol 等面板内容的祖先，background 会被子元素继承透视，
   在 centerCol 内容未渲染（空白会话/懒加载）时整块主区露出侧栏色，
   审计 7 项 FAIL。html 元素不参与内容布局，只提供画布底色，
   补四角楔形区刚好且不会渗透到主区。 */
${dark ? 'html:not([data-ds-dark-theme])' : 'html:not([data-ds-dark-theme])'},
${dark ? 'body[data-ds-dark-theme]' : 'html:not([data-ds-dark-theme])'} {
  background: ${p.sidebar} !important;
}
${scope} {
  color-scheme: ${dark ? 'dark' : 'light'};
  color: ${p.text} !important;
  --dsw-alias-bg-base: ${p.bgBase} !important;
  --dsw-alias-bg-layer-1: ${p.bg1} !important;
  --dsw-alias-bg-layer-2: ${p.bg2} !important;
  --dsw-alias-bg-layer-3: ${p.bg3} !important;
  --dsw-alias-bg-overlay: ${p.bg3} !important;
  --dsw-alias-bg-module-platform: ${p.bg3} !important;
  --dsw-alias-label-primary: ${p.text} !important;
  --dsw-alias-label-secondary: ${p.text2} !important;
  --dsw-alias-label-tertiary: ${p.text3} !important;
  --dsw-alias-label-caption: ${p.caption} !important;
  --dsw-alias-label-dimmed: ${p.dimmed} !important;
  /* 文档 / PDF 预览表面（2026-11-05 深色实测发现）：
     官方在深色块里仍把 bg-document-preview 指到 neutral-bluish-100（浅色）
     —— PDF 纸张保持白色是合理的设计，但**整个预览容器**跟着刷成浅色，
     深色模式下右栏变成一大块刺眼的白。
     主题接管为面板档（深色即深灰），纸张本身的可读性由预览组件自身保证。 */
  --dsw-alias-bg-document-preview: ${p.bg2} !important;
  --dsw-alias-label-document-preview: ${p.text2} !important;
  --dsw-alias-bg-document-selection: color-mix(in srgb, ${frameAccent} 30%, transparent) !important;
  /* 官方 alias-bg 补齐（2026-11-05 终检 P3）：这些面板不常驻、易漏，
     一旦露出官方色，深色下会出现局部亮块（文档预览就是这么暴露的）。 */
  --dsw-alias-bg-skeleton: ${p.bg2} !important;
  --dsw-alias-bg-multi-select: color-mix(in srgb, ${frameAccent} 18%, transparent) !important;
  --dsw-alias-bg-mask-drop: color-mix(in srgb, ${p.sidebar} 72%, transparent) !important;
  --dsw-alias-bg-mask-photo: color-mix(in srgb, ${p.bgBase} 82%, transparent) !important;
  /* shimmer 扫光色（2026-11-04 重影修复）：官方默认深色档是
     color-mix(neutral-00 45%, transparent) 的白色半透明。ShimmerText 组件用
     ::after{content:attr(data-shimmer-text)} 把同一份文字复制到
     ._decoration_1rdzk_25 装饰层，靠这个 token 着色；主题把面板刷成中性灰后
     白色复制文字对比过强，动画停在中间帧时就是「重影」。
     改成与正文同色系的 22% 透明度：扫光仍能亮一下，但不再有白色鬼影。 */
  --dsw-alias-label-shimmer: color-mix(in srgb, ${p.text} 22%, transparent) !important;
  --dsw-alias-brand-primary: ${frameAccent} !important;
  /* ===== 2026-11-18 全量排查：补齐「不跟随主题」的官方 token =====
     审计发现官方定义 138 个 --dsw-alias-*，插件原只覆盖 36 个，
     其中 42 个带颜色语义的未覆盖 —— 换配色后这些仍是 DeepSeek 蓝/固定灰。
     按语义分三类处理，下面只补 A、C 两组：
       A 品牌色 → 跟随配色强调色（原本是蓝，不跟随会「按钮还是蓝的」）
       C 表面色 → 跟随底色阶梯（卡片/工具栏底色，不协调最明显）
       B 功能语义色（错误红/成功绿/警告橙）**刻意不覆盖** ——
         它们表达状态而非品牌，随主题变色会让「错误」看起来不严重。
         其明度已在各配色 warn 字段里按深浅分档。 */

  /* ---- A 品牌色：跟随强调色 ---- */
  --dsw-alias-brand-primary-invert: ${userAccent} !important;
  --dsw-alias-brand-primary-new-colorprimary-new-color: ${userAccent} !important;
  --dsw-alias-button-primary-fill: ${userAccent} !important;
  --dsw-alias-button-primary-hover: color-mix(in srgb, ${userAccent} 88%, #FFFFFF) !important;
  --dsw-alias-button-primary-dimmed: color-mix(in srgb, ${userAccent} 55%, ${p.bg2}) !important;
  /* 2026-11-23（对比度审计）：state-business-primary 与 tertiary 被拆成两个
     色相族 —— tertiary 跟强调色、primary 跟官方品牌蓝，而官方 CSS 把它们
     **当一对**用（PlanModeControl .chip = 浅底 tertiary + primary 作字）。
     两半不同族 → 实测掉到 1.50:1（云白）/ 1.64:1（宣纸），比官方基线还差。
     改为 tertiary 取官方对应档静态值（深色 deepseek-800 / 浅色 deepseek-100），
     primary 补上深浅分档（原先两套明暗都写 400，浅色下只有 1.96:1）。 */
  --dsw-alias-state-business-tertiary: ${dark
    ? 'var(--dsw-static-deepseek-800)'
    : 'var(--dsw-static-deepseek-100)'} !important;
  --dsw-alias-interactive-bg-hover-accent: color-mix(in srgb, ${userAccent} 16%, ${p.hover}) !important;
  --dsw-alias-link: ${userAccent} !important;
  --dsw-alias-onboarding-accent: ${userAccent} !important;
  /* 2026-11-23：label-primary-bluish 不再直接等于强调色。
     官方把它和 state-business-tertiary 当一对用（HeroShell .previewBadge：
     浅底 + 这货作字，官方浅色 10.53:1 / 深色 9.79:1）。
     若 bluish 仍是同一个强调色实心，就变成同色相叠同色底 ——
     实测 3.29:1（云白）~ 3.97:1（栗木），比官方差一半。
     改为「强调色往文字色方向压深/提亮」：保住配色身份，同时拉开明度差。 */
  --dsw-alias-label-primary-bluish: ${dark
    ? 'color-mix(in srgb, ' + userAccent + ' 62%, #FFFFFF)'
    : 'color-mix(in srgb, ' + userAccent + ' 72%, ' + p.text + ')'} !important;

  /* ---- C 表面色：跟随底色阶梯 ---- */
  --dsw-alias-card-fill: ${p.card} !important;
  --dsw-alias-card-fill-hover: ${p.hover} !important;
  --dsw-alias-card-tile-fill: ${p.bg2} !important;
  --dsw-alias-settings-card-fill: ${p.card} !important;
  --dsw-alias-button-floating-fill: ${p.composer} !important;
  --dsw-alias-button-ghost-active-fill: ${p.select} !important;
  --dsw-alias-button-tool-bar-fill: ${p.composer} !important;
  --dsw-alias-button-tool-bar-fill-invisible: transparent !important;
  --dsw-alias-button-contrast-fill: ${p.bg3} !important;
  --dsw-alias-menu-group-header-fill: ${p.bg3} !important;
  --dsw-alias-markdown-tag: ${p.bg3} !important;
  /* ---- 代码面 / 反色文字（2026-11-27 浅色皮肤黑块修复）----
     官方在 body 与 body[data-ds-dark-theme] 两套里定义这一组 token，主题原先
     没接管：只要官方把 data-ds-dark-theme 写回 body，它们就整体翻成深色档
     （行内代码胶囊 / 代码块 / HARNESS 药丸文字全黑）。方法补丁 + MutationObserver
     守卫已把回流堵死，这里再接管一层，让代码面对任何回流路径都免疫，
     并且 8 套配色的代码面都从「正文色向底色混 5~9%」推导 —— 深色略亮、浅色略沉，
     色相自动跟皮肤（宣纸偏暖、墨玉偏绿），不再露官方的中性蓝灰。
     消费方：markdown 行内代码、代码块 / 终端 / 搜索块 / 网页块底与 header 横幅、
     工具卡 IN/OUT、技能说明卡、引用搜索框、shiki 高亮背景、字面量「代码段」标签等。 */
  --dsw-alias-markdown-code-block: color-mix(in srgb, ${p.text} 5%, ${p.bg1}) !important;
  --dsw-alias-markdown-code-block-banner: color-mix(in srgb, ${p.text} 9%, ${p.bg1}) !important;
  --dsw-alias-markdown-inline-code: color-mix(in srgb, ${p.text} 7%, ${p.bg1}) !important;
  --dsw-alias-markdown-code-segment-selected: ${p.composer} !important;
  --dsw-alias-markdown-code-segment-unselected: color-mix(in srgb, ${p.text} 5%, ${p.bg1}) !important;
  --dsw-alias-markdown-citation: color-mix(in srgb, ${p.text} 10%, ${p.bg1}) !important;
  --dsw-alias-markdown-placeholder: color-mix(in srgb, ${p.text} 9%, ${p.bg1}) !important;
  --dsw-alias-turn-trigger-bg: color-mix(in srgb, ${p.text} 5%, ${p.bg1}) !important;
  --dsw-alias-turn-trigger-bg-hover: ${p.hover} !important;
  /* ---- 语法高亮字符色（--shiki-token-*，2026-12-05 方案 B）----
     官方在 shiki.css 里硬编码 9 个 token 的颜色（浅色档 / 深色档各一套），
     插件原先一个都没覆盖 → 换配色后代码块字符仍是官方 OpenColor 调色板。
     实测：深色 6 套皮肤官方字符色全部 ≥6.58:1 ✓，但浅色两套（云白 / 宣纸）
     有 7/9 个 token 低于 4.5:1（云白 comment 2.69、string 2.79、parameter 2.90）。
     这里只对浅色两套输出压深后的值（色相/饱和度不动，见 SHIKI_TOKEN_OVERRIDE
     上方那段说明）；深色 6 套与浅色档里本来就达标的 function / punctuation
     都不输出任何声明 —— 保持官方原样。 */
${shikiOverrideCss()}
  /* 反色文字：官方浅色 neutral-00（白）/ 深色 neutral-800（深灰），主题原先未接管，
     回流时 HARNESS 药丸（currentColor 底 + 反色文字）就黑底黑字。
     取配色最底层：浅色近白、深色近黑，与 label-primary 永远互为反色。 */
  --dsw-alias-label-primary-inverted: ${p.bgBase} !important;
  /* 用户强调色：只给局部控件白名单消费，框架主体色一律不受它影响。
     2026-11-06 用户反馈「强调色把整体页面颜色都换了」的根治。 */
  --buxu-user-accent: ${userAccent} !important;
  /* 2026-11-18：发送按钮跟随强调色。
     官方 InputBar.module.css 里发送圆圈是
       .primary { background: var(--dsw-alias-button-info-fill) }
       .primary:hover { background: var(--dsw-alias-button-info-hover) }
     默认是 #3964FE(浅) / #679EFE(深) 的「info-fill 对」，与主题无关。
     之前用 [button[type=submit]] 选择器完全没命中（官方不用 submit）。
     改为直接覆盖这两个 token —— 官方读 token，不依赖 CSS Module 哈希类名。
     hover 提亮 12%，对应官方 .primary:hover 的行为。 */
  --dsw-alias-button-info-fill: ${userAccent} !important;
  --dsw-alias-button-info-hover: color-mix(in srgb, ${userAccent} 88%, #FFFFFF) !important;
  /* 2026-11-07：插件内所有原本引用 state-business-primary 的地方
     已统一改用 --buxu-user-accent（用户强调色）。此 token 保留官方品牌蓝定义，
     仅供官方组件自身消费，避免改它波及整体框架配色。 */
  /* 2026-11-07：插件内所有原本引用 state-business-primary 的地方
     已统一改用 --buxu-user-accent（用户强调色）。此 token 保留官方品牌蓝定义，
     仅供官方组件自身消费，避免改它波及整体框架配色。
     2026-11-23：补上深浅分档。原先两套明暗都写 deepseek-400（深色档的亮蓝），
     浅色主题下落在近白底上只有 1.96:1 —— 官方浅色用的是 deepseek-500。 */
  --dsw-alias-state-business-primary: ${dark
    ? 'var(--dsw-static-deepseek-400)'
    : 'var(--dsw-static-deepseek-500)'} !important;
  --dsw-alias-brand-text: ${p.text} !important;
  --dsw-alias-border-l1: ${p.border} !important;
  --dsw-alias-border-l2: ${p.border} !important;
  --dsw-alias-border-l3: ${p.border} !important;
  --dsw-alias-interactive-bg-active: ${p.select} !important;
  --dsw-alias-interactive-bg-hover: ${p.hover} !important;
  --dsw-alias-interactive-bg-hover-solid: ${p.hover} !important;
  --dsw-alias-scrollbar-bg-l1: ${p.bg2} !important;
  --dsw-alias-scrollbar-bg-l2: ${p.bg2} !important;
  --dsw-alias-scrollbar-hover-l1: ${p.select} !important;
  --dsw-alias-scrollbar-hover-l2: ${p.select} !important;
  --dsw-specific-sidebar-fill: ${p.sidebar} !important;
  --dsw-specific-sidebar-nav-item-active: ${p.select} !important;
  --dsw-specific-sidebar-nav-item-active-accent: ${frameAccent} !important;
  /* v0.2.2 起官方删除 --dsw-specific-sidebar-nav-item-hover（并入
     --dsw-alias-interactive-bg-hover，侧栏 .panelRow:hover 直接用后者）。
     保留声明只会是无效声明，直接移除。 */
  /* 按钮族（v0.2.2 新增，主题必须接管，否则「新会话」等控件露出官方底色）：
     .newSession 用 button-elevated-fill、hover 用 button-floating-hover。
     沿用主题既有的「最亮交互面」= composer 档，hover 走 hover 档。 */
  --dsw-alias-button-elevated-fill: ${p.composer} !important;
  --dsw-alias-button-floating-hover: ${p.hover} !important;
  --dsw-specific-input-major: ${p.composer} !important;
  --dsw-specific-bubble: ${p.bubble} !important;
  --dsw-specific-menu: ${p.bg3} !important;
  --dsw-specific-selector: ${p.bg2} !important;
  --dsw-specific-tip: ${p.bg3} !important;
  /* specific 补齐：气泡高亮（引用/搜索命中）与登录输入框，
     两者都会在特定流程出现，不补齐同样会露出官方色。 */
  --dsw-specific-bubble-highlight: color-mix(in srgb, ${frameAccent} 20%, ${p.bubble}) !important;
  --dsw-specific-login-input: ${p.composer} !important;
  /* 换肤弹窗专用表面（2026-11-05 第五版）。
     portal 节点挂在 body 下，属于本作用域的后代，能继承这里的变量。
     之前弹窗直接取 bg-layer-1，与它背后的主内容区完全同色，
     深浅两套都糊成一片 —— 用户反馈「没有层次感」。
     改法：弹窗表面取 bg2（与内容区 bg1 明确差一档），标题区取 bg1
     再差一档；外框与组间线取 panelEdge（比 7% 透明度的 border 强得多）；
     行间线取 panelEdge 的半透明版；阴影按深浅分别给足对比。 */
  --buxu-pop-surface: color-mix(in srgb, ${p.bg2} 92%, #FFFFFF 8%) !important;
  --buxu-pop-head: ${p.bg1} !important;
  --buxu-pop-border: ${p.panelEdge} !important;
  --buxu-pop-divider: color-mix(in srgb, ${p.panelEdge} 55%, transparent) !important;
  --buxu-pop-row-hover: ${p.hover} !important;
  --buxu-pop-row-active: ${p.select} !important;
  --buxu-pop-thumb-border: ${p.panelEdge} !important;
  --buxu-user-accent-contrast: ${userAccentContrast} !important;
  --buxu-user-accent-text: ${userAccentText} !important;
  /* ---- 浮层深度阶梯（2026-11-22，B 项）----
     三档中性阴影只给「浮层」，内容区保持全平；无彩色辉光（防 AI 味）。
     elev-1 小浮层（下拉/提示）· elev-2 菜单与弹窗 · elev-3 大面板。
     --buxu-pop-shadow 保留为 elev-2 的别名 —— 既有消费者（右键菜单、
     换肤弹窗、转移到工作区子菜单）自动入列，零改动。 */
  --buxu-elev-1: ${dark ? '0 2px 6px rgba(0,0,0,.35), 0 1px 2px rgba(0,0,0,.28)' : '0 2px 5px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.05)'} !important;
  --buxu-elev-2: ${dark ? '0 10px 28px rgba(0,0,0,.46), 0 2px 6px rgba(0,0,0,.32)' : '0 10px 24px rgba(0,0,0,.13), 0 2px 6px rgba(0,0,0,.07)'} !important;
  --buxu-elev-3: ${dark ? '0 18px 44px rgba(0,0,0,.54), 0 4px 10px rgba(0,0,0,.4)' : '0 16px 38px rgba(0,0,0,.15), 0 4px 10px rgba(0,0,0,.08)'} !important;
  --buxu-pop-shadow: var(--buxu-elev-2) !important;
}

 /* ---- 会话右键主菜单浮层：跟主题走中性灰（2026-11-13）----
    官方 [data-context-menu][role=menu] 容器自身不写 background，靠外层材质，
    深色下是官方蓝灰、与黑白灰主题不一致；云白下更会露出深色底。
    这里用主题自己的 --buxu-pop-* 中性灰 token 覆写表面/描边/阴影/文字，
    与归档面板、换肤弹窗、转移到工作区子菜单同一套，深浅自动跟随。
    选择器只用官方稳定属性（data-context-menu + role=menu），零哈希类名。
    菜单项 hover 仍由官方 --dsw-alias-interactive-bg-hover 处理（主题已在
    token 层把该变量覆写成 p.hover，云白下自动变浅）。 */
 ${scope} [data-context-menu][role='menu'] {
   background: var(--buxu-pop-surface) !important;
   border: 1px solid var(--buxu-pop-border) !important;
   box-shadow: var(--buxu-pop-shadow) !important;
   color: ${p.text} !important;
 }

/* 文字选中色（2026-11-18 重做）。
   ::selection 不能被继承，必须直接挂在元素上，所以用通配选择器覆盖。

   旧写法用 p.select 作背景 —— 那只是「比底色亮一档的灰」，
   选中区与页面底色的辨识度仅 1.34~1.77:1，用户反馈「复制时看不清选中内容」。
   新写法：强调色 45% 让浏览器与底色合成。
   45% 是实测最优（内置配色全测）：
     · 文字可读 >= 4.5:1（最差 4.69，石墨）
     · 选中区辨识 >= 1.6:1（最差 1.88，宣纸）
   50% 会让石墨掉到 4.15:1 不合格；35% 则辨识偏弱（1.61）。
   用 color-mix 而非计算好的 hex —— 内置配色与用户自定义强调色都自动适配，
   今后新增配色无需再单独调。 */
${scope} ::selection {
  background: color-mix(in srgb, ${p.accent} 45%, transparent) !important;
  color: inherit !important;
}
${scope} ::-moz-selection {
  background: color-mix(in srgb, ${p.accent} 45%, transparent) !important;
  color: inherit !important;
}
/* 输入框/可编辑区的选中同样处理（部分浏览器对它们单独生效） */
${scope} input::selection,
${scope} textarea::selection,
${scope} [contenteditable]::selection {
  background: color-mix(in srgb, ${p.accent} 45%, transparent) !important;
  color: inherit !important;
}

${scope} :is([class*='sidebar']) {
  background: ${p.sidebar} !important;
  background-image: none !important;
}

/* ---------------------------------------------------------------
 * 代码块头部角标（2026-11-05 第二版，用户否掉胶囊方案）
 *
 * 用户反馈：胶囊（浅底 + 描边 + 圆角）像个补丁，和周围不融，
 *   「太难看了」。改为**纯文字 / 裸图标**：不加任何容器。
 *
 * 范围：左上的语言标签（代码块 / css），右上的收起 + 复制两个按钮。
 *   头部容器、代码正文、交互逻辑全不动。
 *
 * 官方结构（index-lh_YM6sT.css，哈希类名用 [class*=] 通配避免失效）：
 *   [class*='_header_']    flex, space-between, padding:10px 18px 8px 22px   （DSH ≤0.3）
 *   [class*='_header']/[_language']/[_actions']/[_action']                     （DSH 0.4+：CSS Modules 类名改为 hash_name，无尾部下划线）
 *   [class*='_language_']  color:tertiary, 等宽字, 无底色
 *   [class*='_actions_']   flex, gap:4px
 *   [class*='_action_']    24x24, transparent, hover 才出底
 *
 * 设计：语言标签只保留小号等宽浅色文字，靠字重/字距/颜色与
 *   正文区分；按钮保持官方的透明裸图标，仅补一点间距、
 *   hover 淡底和焦点环。全部走 --dsw-alias-* token，深浅自动跟随。
 * --------------------------------------------------------------- */
/* 语言标签：纯文字，无底色无描边无圆角 */
${scope} :is([class*='_language_'], [class$='_language']) {
  display: inline !important;
  height: auto !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  color: var(--dsw-alias-label-tertiary) !important;
  font-family: var(--ds-font-family-code, var(--dsw-font-family)) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: 0.02em !important;
  line-height: 18px !important;
  white-space: nowrap !important;
}
/* 2026-11-15 闪动修复（第三轮）：这整段原本是给**代码块头部**按钮设计的
   （见上面 720-724 的官方结构注释），但 [class*='_actions'] 通配会误伤
   用户消息下方的 MessageIconActions 操作栏（复制等 28×28 按钮，官方自带
   transition: all）。质肤的 background/transition !important 与官方 hover
   打架 → 鼠标放上去就闪。
   代码块头部必有 [class*='_language'] 语言标签，消息操作栏没有，
   用 :has() 把 6 条规则全部收窄到代码块头部，彻底不碰消息操作栏。
   :has() 在本文件 356 行起已大量使用，宿主支持。 */
/* 右侧按钮组：只拉开一点间距 */
${scope} :is([class*='_header_'], [class$='_header']):has(:is([class*='_language_'], [class$='_language'])) :is([class*='_actions_'], [class$='_actions']) {
  gap: 6px !important;
}
/* 单个操作按钮：官方的透明裸图标，只补 hover 与焦点环 */
${scope} :is([class*='_header_'], [class$='_header']):has(:is([class*='_language_'], [class$='_language'])) :is([class*='_actions_'], [class$='_actions']) :is([class*='_action_'], [class$='_action']) {
  border: 0 !important;
  border-radius: var(--dsw-radius-sm) !important;
  background: transparent !important;
  color: var(--dsw-alias-label-tertiary) !important;
  transition: background-color 120ms ease, color 120ms ease !important;
}
${scope} :is([class*='_header_'], [class$='_header']):has(:is([class*='_language_'], [class$='_language'])) :is([class*='_actions_'], [class$='_actions']) :is([class*='_action_'], [class$='_action']):hover {
  background: var(--dsw-alias-interactive-bg-hover) !important;
  color: var(--dsw-alias-label-primary) !important;
}
${scope} :is([class*='_header_'], [class$='_header']):has(:is([class*='_language_'], [class$='_language'])) :is([class*='_actions_'], [class$='_actions']) :is([class*='_action_'], [class$='_action']):focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--buxu-user-accent)) !important;
  outline-offset: 2px !important;
}
@media (prefers-reduced-motion: reduce) {
  ${scope} :is([class*='_header_'], [class$='_header']):has(:is([class*='_language_'], [class$='_language'])) :is([class*='_actions_'], [class$='_actions']) :is([class*='_action_'], [class$='_action']) {
    transition: none !important;
  }
}
/* 消息操作栏（MessageIconActions，按钮带 data-clock）不匹配上面的
   :has([class*='_language']) 限定，因此完全不被质肤接管，交还官方
   自己的 hover / transition: all —— 这是「不闪」的根本。 */
/* 2026-12-23 用户要求：消息下方的操作栏（时间 / 复制 / ↶）不要只在悬停时
   才出现，改为一律常显。官方默认为「旧消息」和助手回复尾部在非悬停时
   设 opacity:0（MessageIconActions.module.css 的 [data-actions-reveal='hover']
   与 :has(~ :is([data-chat-flow-kind='user'…])) 两条规则，带 opacity 过渡）。
   这里只覆盖该行的 opacity（0.6 不变、悬停仍保持 1），不碰按钮背景/hover
   过渡，不碰 Tooltip 浮层，不碰布局和头像。 */
${scope} :is([class*='_actions_'], [class$='_actions']):is([data-clock='start'], [data-clock='end']),
${scope} [data-actions-reveal='hover'] :is([class*='_actions_'], [class$='_actions']):is([data-clock='start'], [data-clock='end']) {
  opacity: 1 !important;
}
@media (prefers-reduced-motion: reduce) {
  ${scope} :is([class*='_actions_'], [class$='_actions']):is([data-clock='start'], [data-clock='end']) {
    transition: none !important;
  }
}
/* 头像 CSS 归入 token 层：plain 色板 / 降级模式也会输出，避免切配色后头像消失。 */
${scope} [data-chat-flow-kind='assistant-step'][data-chat-group-part='response'],
${scope} [data-chat-flow-kind='assistant-step']:not([data-chat-group-part]) {
  position: relative !important;
}
/* 头像留白只在「开启头像」时生效。
   **属性必须挂在 body 上，不能挂在 html 上**（2026-11-05 事故）：
   scope 本身已经以 html/body 开头（浅色态是
   [html:not([data-ds-dark-theme]) body]），若再前缀一个 html[...]
   就拼成 [html[...] html:not(...) body] —— 同一链里两个 html，
   **永远不匹配**。用户点「浅色」后留白规则整条失效，头像压到文字上。
   所以：属性挂 body，前缀就是 scope 后紧跟 [data-...]。
   注意：这个文件里的 CSS 全部在模板字符串内，
   **注释里绝对不能出现反引号**（会让整个模板字符串提前结束）。
   同理也不要写美元符号加花括号（会被当成插值求值）。 */
${scope}[data-dsh-theme-buxu-avatars='on'] [data-chat-flow-kind='assistant-step'][data-chat-group-part='response'],
${scope}[data-dsh-theme-buxu-avatars='on'] [data-chat-flow-kind='assistant-step']:not([data-chat-group-part]) {
  padding-left: ${GEO.avatarSize + 8}px !important;
}
/* 头像节点样式（由 JS 插入，带 data-tn-avatar 属性）
   **2026-11-05 修正**：初版直接 background-size:cover + border-radius:50%，
   实测显示为「圆角方形 + 白底」而不是圆形头像。
   原因：鲸鱼 webp 是**白底实心图**（不是透明 PNG），
   cover 把它按正方形铺满，白色就是图片内容本身，
   border-radius 只裁背景的绘制区域，图片的白底仍然填满整个方形。
   修法：用 mask 把整个节点裁成正圆 —— 连图片内容一起裁，
   白底与四角会一起消失，只留下圆形区域内的图案。 */
${scope} [data-tn-avatar] {
  position: absolute !important;
  left: 0 !important;
  /* 2026-12-12 头像放大：top 原为写死的 2px。
     头像尺寸可调（18-56px），固定 top 意味着头像一大就往下坠、
     底部比气泡低一截；而加上 clamp 下限又会在 48/56px 时被卡住、
     头像顶出气泡上沿（实测 48px 期望 -12px 却只得 -8px）。
     现在**不再夹紧**，直接按「居中到气泡首行（行高 24px）」算：

         top = (24px - avatarSize) / 2

     18px → +3px；26px → -1px；40px → -8px；56px → -16px。
     负值表示头像比首行高，上下对称溢出 —— 这正是「居中」应有的表现，
     不会出现单侧下坠。多行气泡时头像对齐的是**第一行文字**，
     与用户阅读起点一致（原来 2px 也是这个语义，只是没随尺寸变）。 */
  top: calc((24px - ${GEO.avatarSize}px) / 2) !important;
  width: ${GEO.avatarSize}px !important;
  height: ${GEO.avatarSize}px !important;
  /* 2026-11-05 定稿：用户提供的透明底鲸鱼图（1600x1562 PNG）
     处理链：裁透明包围盒 → 256px → 三色量化（透明/白/蓝 #0D50FF）→ 128px
     原图 522KB → 最终 4.0KB base64 5.4KB。
     眼睛与嘴是图里自带的白色，不再依赖 CSS 垫底或路径重组。

     圆角是**用户设置**（avatarRadius，0-50%，50% = 正圆），默认 12：
     26px 头像约 3px 收角，能看出圆角又不接近正圆；2% 实测只有
     0.5px，肉眼等于直角（用户反馈「不是圆角」）。用户换成方形
     自拍图时可以自己调大，50% 就是正圆，仍能避开鲸鱼鱼鳍。 */
  border-radius: ${GEO.avatarR}% !important;
  background-size: contain !important;
  background-position: center !important;
  background-repeat: no-repeat !important;
  opacity: 0.95;
  pointer-events: none !important;
  flex: none !important;
  z-index: 1 !important;
}
/* ---- 2026-11-09 助手头像「首尾大 / 中间小」----
    scanDirect 按官方 data-chat-turn 分组给正文段打 data-buxu-avatar-edge=
    first|last|mid；只有 mid 缩到「和文字差不多大」，首尾保持用户设置尺寸。
    · 小头像 18px（2026-11-10：14→16→22→20→18，逐档试到用户满意；因内置图
      带透明留白、contain 下图案仅占节点约 73%，故放大节点而非裁图案，图案完整不裁边），
      仍随官方字号增量 --dsh-content-font-delta 一起变（practices.md:34）；
    · 留白 padding-left 不随 mid 改变（仍是 GEO.avatarSize+8），中间段文字不左右跳；
    · 小头像垂直居中到文字行，圆角仍跟 avatarRadius；
    · transition 缓和流式生成时「旧尾降级为 mid」的尺寸跳变，尊重 reduced-motion；
    · 只作用于助手头像，用户头像（data-tn-avatar=user）完全不变；
    · 全部用官方 data-* 属性 + 插件自有标记，零哈希类名。 */
${scope} [data-buxu-avatar-edge='mid'] [data-tn-avatar='assistant'] {
  width: calc(18px + var(--dsh-content-font-delta, 0px)) !important;
  height: calc(18px + var(--dsh-content-font-delta, 0px)) !important;
  top: calc((24px + var(--dsh-content-font-delta, 0px) - (18px + var(--dsh-content-font-delta, 0px))) / 2) !important;
  opacity: 0.8 !important;
}
${scope} [data-tn-avatar='assistant'] {
  transition: width .18s var(--ds-ease-in-out, ease), height .18s var(--ds-ease-in-out, ease), top .18s var(--ds-ease-in-out, ease), opacity .18s var(--ds-ease-in-out, ease) !important;
}
@media (prefers-reduced-motion: reduce) {
${scope} [data-tn-avatar='assistant'] { transition: none !important; }
}
${scope} [data-tn-avatar='assistant'] {
  background-image: url("data:image/png;base64,${BUILTIN_AVATAR_ASSISTANT}") !important;
}
${scope} [data-tn-avatar='user'] {
  background-image: url("data:image/png;base64,${BUILTIN_AVATAR_USER}") !important;
}
/* 用户头像定位锚点：行容器本身设 relative。
   2026-11-06 起 JS 把头像挂到行容器（不再依赖内部 bubble 是否存在），
   所以这里必须给行容器留定位上下文；同时保留 bubble 的 relative，
   兼容旧版挂载位置。 */
/* **2026-11-16 补 pending 回声（「头像慢半拍」根因）**：
   官方用户气泡有两个生命周期阶段，DOM 标记完全不同 ——
   ① 按下发送 → Host 回传前：UserStyleBubble 直接渲染进 flow
      （chat/lib/client.js:6178），行容器是 .userRow 并带
      data-submission-echo（本地回声，:6181）或 data-pending-steering
      （Host 待处理 steering，:6180）；**没有** data-chat-flow-kind。
   ② Host 回传后（durable）：由 chatNode 包一层 flowItem，
      data-chat-flow-kind 挂在那层上（:4589）。
   旧选择器只认 ②，所以从点发送到回传这段往返里气泡已经上屏、
   却没有头像 —— 肉眼就是「头像慢半拍才出来」。
   把 ① 的两种行容器一并纳入，头像与留白即刻生效。 */
/* 注意：本段在模板字符串内，不能写 const / 反引号 / 美元花括号插值以外的 JS。 */
${scope} :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'], [data-submission-echo], [data-pending-steering]) {
  position: relative !important;
}
/* 2026-12-23 修复复制按钮悬停闪动：官方消息操作栏的 Tooltip 也带 *bubble* 类
   （Tooltip.module.css 编译为 eHXGia_bubble，且未开 portal，渲染在操作栏里），
   被上面的通配选择器命中 → 悬停复制按钮插 Tooltip 时，本来 position:fixed 的
   全局浮层被强制 position:relative !important（宽度仍 max-content，整行布局被挤，
   时间/按钮左右来回跳 = 用户看到的闪动）。浏览器对非本项目浮层强制改定位，不碰
   任何头像/气泡样式：只把 Tooltip（role=tooltip 或 data-side 存在）排除。 */
${scope} :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'], [data-submission-echo], [data-pending-steering]) [class*='bubble']:not([role='tooltip']):not([data-side]) {
  position: relative !important;
}
/* 右侧头像留白：只在开启头像时生效（属性挂 body，理由见上面那段注释） */
${scope}[data-dsh-theme-buxu-avatars='on'] :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'], [data-submission-echo], [data-pending-steering]) {
  padding-right: ${GEO.avatarSize + 46}px !important;
}
/* ---- 提问选择结果气泡（2026-11-06）----
   官方 QuestionReplyBubble 用 [data-question-reply] 作外层 row
   （flex column / align-items:flex-end），内部是
   [class*='bubbleWidth']（限宽、右对齐）包着 UserMessageBubble。
   它没有 data-chat-flow-kind='user'，所以头像扫描器要单独处理。

   **2026-11-06 修正「头像离气泡太远」**：
   初版给 row 加了 padding-right 想留白，但气泡本身是右对齐且限宽的，
   padding 会把整个气泡往左推、头像又锚在 row 右缘 → 中间空出约 250px。
   现在改为：row 不加任何 padding（气泡保持原位），
   把定位上下文移到 [class*='bubbleWidth'] 上，头像直接锚到它右缘，
   距离固定为一个头像宽度 + 8px，与标准用户消息一致。 */
${scope} [data-question-reply] {
  position: relative !important;
}
${scope} [data-question-reply] [class*='bubbleWidth'] {
  position: relative !important;
}
/* ---- 头部配色按钮（2026-11-05 第四版）----
    第三版是纯文字触发器，用户反馈「按钮没做」：看不出可点。
    这一版做成明确控件：当前色小色块 + 配色名 + 下拉箭头，
    细描边 + 轻底 + 4px 圆角（不是胶囊），hover 高亮。
    弹窗已改用 createPortal 挂到 body，不再依赖徽标做定位包含块，
    因此这里不需要 position:relative，也不再需要 overflow 补丁。

    **必须放在 LAYOUT_MARK 之前（token 层）**：plain 色板（石墨2/云白2）
    只注入标记之前的部分，若按钮样式落在布局层，选这两套时按钮会
    退化成没有描边/底色的裸 button —— 用户会看到「按钮不见了」。
    头像 CSS 同理，见上方注释。 */
${scope} .tn-header-badge {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  height: 22px !important;
  padding: 0 6px !important;
  margin-right: 8px !important;
  border: 1px solid var(--dsw-alias-border-l2) !important;
  border-radius: 5px !important;
  background: var(--dsw-alias-interactive-bg-hover) !important;
  color: var(--dsw-alias-label-secondary) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: 0.01em !important;
  line-height: 20px !important;
  white-space: nowrap !important;
  flex: none !important;
  align-self: center !important;
  user-select: none !important;
  pointer-events: auto !important;
  cursor: pointer !important;
  -webkit-app-region: no-drag !important;
}
@media (hover: hover) {
  ${scope} .tn-header-badge:hover {
    color: var(--dsw-alias-label-primary) !important;
    border-color: var(--buxu-user-accent) !important;
    background: var(--dsw-alias-bg-layer-1) !important;
  }
}
${scope} .tn-header-badge:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--buxu-user-accent)) !important;
  outline-offset: 2px !important;
}
/* 换装色块（2026-12-17 重设计）：18px 迷你色板，直接展示「当前配色」的
   侧栏条 + 内容底色 + 强调色三角形 —— 与弹窗色块同一套语言，
   「颜色显示更清楚」；旧版黑底白 T 恤是固定色，跟配色无关。
   结构：span[data-buxu-mini] 内三段 span，颜色由组件内联样式给。 */
${scope} .tn-header-badge-swatch {
  position: relative !important;
  width: 18px !important;
  height: 18px !important;
  flex: none !important;
  display: block !important;
  border-radius: 4px !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
  pointer-events: none !important;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.35) !important;
}
/* 悬停时按钮本身已提亮（见上），色块保持原样避免跳色 */
@media (hover: hover) {
  ${scope} .tn-header-badge:hover .tn-header-badge-swatch {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--buxu-user-accent) 60%, transparent) !important;
  }
}
/* 下拉箭头：纯 SVG，跟随文字色 */
${scope} .tn-header-badge-chevron {
  width: 10px !important;
  height: 10px !important;
  flex: none !important;
  opacity: 0.75 !important;
  pointer-events: none !important;
  transition: transform 120ms ease !important;
}
${scope} [data-buxu-badge-open='true'] .tn-header-badge-chevron {
  transform: rotate(180deg) !important;
}
@media (prefers-reduced-motion: reduce) {
  ${scope} .tn-header-badge-chevron { transition: none !important; }
}
/* 弹窗字体与浏览器表面（craft-floor: 没画出来的部分也要带上设计系统）。
   弹窗挂在 body 下、属 scope 后代，这里用通配归零字体上下文，
   分隔线/滚动条/焦点环则由 scoped token 供给，深浅各自成立。 */
[data-buxu-popover] {
  font-family: inherit !important;
  font-size: 12px !important;
  white-space: normal !important;
  letter-spacing: normal !important;
  -webkit-app-region: no-drag !important;
  color: var(--dsw-alias-label-primary) !important;
}
[data-buxu-popover] ::-webkit-scrollbar {
  width: 8px !important;
}
[data-buxu-popover] ::-webkit-scrollbar-track {
  background: transparent !important;
}
[data-buxu-popover] ::-webkit-scrollbar-thumb {
  background: var(--buxu-pop-border) !important;
  border-radius: 4px !important;
  border: 2px solid var(--buxu-pop-surface) !important;
}
[data-buxu-popover] :focus-visible {
  outline: 2px solid var(--buxu-user-accent) !important;
  outline-offset: -2px !important;
}
[data-buxu-popover] ::selection {
  background: var(--buxu-pop-row-active) !important;
  color: var(--dsw-alias-label-primary) !important;
}
/* 行 hover：内联样式只能定静态态，hover 必须走样式表 */
[data-buxu-popover] [data-buxu-palette]:hover {
  background: var(--buxu-pop-row-hover) !important;
}
[data-buxu-popover] [data-buxu-palette][data-buxu-active='true']:hover {
  background: var(--buxu-pop-row-active) !important;
}
/* ---- 配色色块的「纸感」材质（2026-12-14）----
   借鉴用户的 Quiet Power / AURORA 莫兰迪壁纸参考图：
   质感不来自颜色，而来自「细纹理 + 柔光」两件事。
   · ::before 纸纹：feTurbulence 生成的极细噪点，透明度压到 5.5%。
     压得更低就看不见（实测 3% 在 132×46 下已消失），
     再高就发脏（8% 起开始在深色上显颗粒）。
   · ::after 柔光：148° 线性渐变，左上微亮 5.5%、右下压暗 10%，
     模拟纸张受光方向，让平面色块有「微微鼓起」的错觉。
   两层都 pointer-events:none，不影响点击；只在色块内部（overflow:hidden 裁切）。
   不按配色动态生成 —— 它们是中性灰阶叠加，16 套共用一份。 */
[data-buxu-swatch]::before {
  content: "";
  position: absolute;
  inset: 0;
  opacity: 0.055;
  pointer-events: none;
  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 120px 120px;
}
[data-buxu-swatch]::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(148deg,
    rgba(255, 255, 255, 0.055) 0%,
    rgba(255, 255, 255, 0) 42%,
    rgba(0, 0, 0, 0.10) 100%);
}
/* ---- 会话主区纸纹背景（2026-12-14：18 套配色全部启用）----
   用户要求：参考图那种哑光纸感铺到所有皮肤（会话区 + 插件页），
   并且「对不同颜色、深浅的背景做对应的设计优化」。

   实现要点（都实测过）：
   ① 覆盖层高度必须跟内容走，不能写死 100vh。
      第一版写 height:100vh —— 只有首屏有纹理，往下滚就是纯色，
      实测预览图下半段标准差 0.00（完全空白）。这是最容易被静态截图
      骗过去的错误：首屏看着有纹理，滚动后才暴露。
      现在用 inset:0 铺满 centerCol 自身（它 overflow:auto，
      绝对定位的伪元素以它的 padding 盒为参照，滚动时随内容一起走）。
   ② pointer-events:none，否则整块主区的点击会被吃掉。
   ③ z-index:0 且内容层有 z-index:1 时，文字在纹理之上。
   ④ 混合模式用**默认的 normal**，不用 overlay / soft-light。
      实测（lab3）：overlay 在深色底几乎无输出（slate2 的 sd 只有 0.79），
      在浅色底又压得极狠 —— 同一档 alpha 下 18 套的产出差 15 倍。
      而 normal 混合下噪声是**零均值**的，产出严格是
        sd = alpha x sqrt(L x (255 - L))
      L 为底色 sRGB 亮度。lab4 实测 18 套 x 12 档 alpha 共 216 格，
      该式全部命中，亮度偏移 |d| <= 0.5。这是唯一能跨深浅统一的口径。
   ⑤ 深浅差异不靠换混合模式，靠**目标 sd 分档 + 颗粒形态分档**
      （详见 PAPER_TILES 上方注释，2026-12-15 修订）：
       · 深色 7 套：1px 白噪，目标 sd 2.3（L<40）/ 3.1（L<120，炭金橄榄 2.3~3.1）
       · 浅色 11 套：同色相 tinted tile + 双尺度噪声，目标 sd 1.8
         —— 2026-12-17 v10：灰阶 tile 会在高彩底上拉灰，改同色相；
         云斑 0.20 + 细粒 0.80，每套独立 seed 与方向（见 PAPER_TILES 注释）。
   ⑥ 底部输入区 composerSeat（官方 active 态 sticky，自带不透明渐变遮罩）
      会把纸纹盖住约 130px —— 给它补 ::before 叠回同款纹理（见下方规则）。

   关于「滚动时纹理是否跟内容跑」：伪元素随 centerCol 的内容一起滚动，
   视觉上等价于「纸贴在内容上」而不是「纸贴在屏幕上」。
   对纸纹这种无方向性纹理，两者观感一致（都不产生位移感），
   且避免了 position:fixed 在有 transform 的祖先里失效的问题。

   选择器用中心列的半公开类名 [class*='centerCol']（本文件既有用法）。 */
html[data-buxu-paper='on'] [class*='centerCol'] {
  position: relative !important;
}
/* 纸纹资源变量：按配色各取一份（表见 PAPER_TILES）。
   挂在 html 上，body 及所有后代都能继承 ——
   会话区（centerCol::before）与插件页（BuxuPanelPage 根节点）共用，
   同一套配色只解码一张图。alpha 也走变量，伪元素不必各自写死。 */
html[data-buxu-paper='on'] {
  --buxu-paper-image: url("data:image/png;base64,${paperTile.img}");
  /* 必须与 PAPER_TILES 里 tile 的实际像素尺寸一致（64px）。
     写成 128px 时浏览器会把 64px 的噪声**插值放大 2 倍** ——
     高频分量被平滑掉，实测 sd 从预测 2.30 掉到 1.51（低 34%）。 */
  --buxu-paper-size: 64px 64px;
  --buxu-paper-alpha: ${paperTile.alpha};
}

/* 会话内容容器（官方 ConversationRoot 的 .root）自带不透明
   background: var(--dsw-alias-bg-base)，它铺满整个 centerCol，
   把挂在 centerCol 上的纹理**完全盖住** —— 这就是「插件页有纸纹、
   会话页没有」的根因（插件页挂 main 槽，不在 .root 里）。

   修法：把会话根节点的背景改成 transparent，让 centerCol 的纹理透出来。

   **选择器必须精准**：[class*='_root'] 在 DSH 里有 63 个匹配
   （实测扫描 5500 个文件统计得出），用它会误伤其它模块。
   官方 JSX 里这个根节点写死了 data-phase（值 hero/active/settling），
   见 ConversationRoot 源码 —— 用 [data-phase] 作锚点是唯一精准的。
   **不能用直接子选择器（尖括号）**：实测 centerCol 里先是一层 mainPanel，
   会话根节点在 mainPanel 内部，直接子选择器不会命中。 */
html[data-buxu-paper='on'] [class*='centerCol'] [data-phase] {
  background: transparent !important;
}

html[data-buxu-paper='on'] [class*='centerCol']::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  opacity: var(--buxu-paper-alpha);
  background-image: var(--buxu-paper-image);
  background-size: var(--buxu-paper-size);
  background-repeat: repeat;
}
/* 2026-12-15：底部输入区（官方 .composerSeat，data-composer-seat）在 active 态
   自带一段不透明渐变背景（官方 ConversationRoot.module.css：
   background: linear-gradient(180deg, color-mix(base 0%, transparent) 0px,
   base 36px)），把 centerCol 的纸纹盖住了 —— 实测底部约 130px sd=0.00。
   修法：给 seat 加 ::before 叠回同款纸纹。seat 在 active 态是 sticky +
   z-index:9，自成层叠上下文；伪元素 z-index:-1 按绘制顺序落在
   「seat 自身背景之上、seat 内容（输入卡）之下」，不挡点击、不改布局。
   顶部用 mask 36px 淡入，与官方渐变同位置；hero 态 seat 没有那段背景，
   不需要这条（也不适用，hero 的 seat 不是定位元素）。 */
html[data-buxu-paper='on'] [class*='centerCol'] [data-phase='active'] [data-composer-seat]::before,
html[data-buxu-paper='on'] [class*='centerCol'] [data-phase='active'] [class*='composerSeat']::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: -1;
  opacity: var(--buxu-paper-alpha);
  background-image: var(--buxu-paper-image);
  background-size: var(--buxu-paper-size);
  background-repeat: repeat;
  -webkit-mask-image: linear-gradient(180deg, transparent 0px, #000 36px);
  mask-image: linear-gradient(180deg, transparent 0px, #000 36px);
}
/* 纹理之上再加一层极淡的斜向柔光，与色块卡保持同一套「纸受光」语言 */
html[data-buxu-paper='on'] [class*='centerCol']::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background: linear-gradient(148deg,
    rgba(255, 255, 255, 0.008) 0%,
    rgba(255, 255, 255, 0) 45%,
    rgba(0, 0, 0, 0.035) 100%);
}

/* 插件页（BuxuPanelPage）纸纹：与 centerCol 同一份纹理、同一套混合逻辑。
   用自己的 data 属性作锚点，不碰官方节点。 */
html[data-buxu-paper='on'] [data-buxu-paper-host]::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  opacity: var(--buxu-paper-alpha);
  background-image: var(--buxu-paper-image);
  background-size: var(--buxu-paper-size);
  background-repeat: repeat;
}
/* 2026-12-31（用户反馈「插件页背景和会话页不一样，统一用对话页这种效果」）：
   DSH 0.4 起插件页（main 槽）渲染在 centerCol 内部（mainPanel > [data-plugin] > host），
   centerCol::before 已经铺了一层完整纸纹；host::before 若再叠一层，颗粒会叠成双倍
   （实测空区灰度 sd：对话页 ≈2.33，插件页 ≈4.6，视觉上更粗更脏），而且 host 自己是
   滚动容器，absolute 的 ::before 会随内容滚走，滚动后底部露出没纹理的底色。
   修法：插件页在 centerCol 内时停用 host 自己的纸纹，只保留对话页同一套
   centerCol::before（Normal 混合、同一张 tile、同一 alpha、同一份柔光 ::after）；
   只有插件页不在 centerCol 内（旧版/独立主视图）时才由 host::before 兜底。
   host > * 的 position:relative + z-index:1 仍然保留，保证内容在纸纹之上。 */
html[data-buxu-paper='on'] [class*='centerCol'] [data-buxu-paper-host]::before {
  content: none !important;
  display: none !important;
}
/* 2026-12-17：插件页内容必须压在纸纹层之上。
   上面的 ::before 是 position:absolute + z-index:0，按绘制顺序会画在
   「非定位的普通流内容」之上 —— 浅色主题（尤其云白 0.756 / 宣纸 0.717
   的纸纹 alpha）会把整页文字洗成接近底色的灰，对比度掉到约 2:1
   （截图实测 label-primary 只剩 179 级，正常应为 41 级）。
   修法：把宿主节点的直接子元素提升为定位层 z-index:1，纸纹回到文字下方。
   不改布局：position:relative 不改变盒模型与 flex/grid 占位。 */
html[data-buxu-paper='on'] [data-buxu-paper-host] > * {
  position: relative;
  z-index: 1;
}
/* 思考/工具调用行文字淡化（用户 2026-11-04）：reasoning 段是辅助信息，
   降到 tertiary 档。
   **只能瞄准 _content_1rdzk 真实文本层**（2026-11-04 重影事故的正式修法）：
   官方工具行文本是双层结构 —— 内容层 + absolute 装饰层（_decoration_1rdzk_25，
   同矩形同文字、官方透明）。任何 :is(p, span, div) 级的 color !important
   都会把装饰层的透明改成可见 → 同款文字显形叠加 = 重影。
   单独瞄准内容层则装饰层不受影响，淡化安全。 */
/* 用官方半公开属性 data-shimmer-text 做唯一锚点：它就是被 ShimmerText 渲染、
   且会 ::after 复制文字的文本元素。content 类名在 4 个模块重名，不能单独用。 */
${scope} [data-chat-flow-kind='assistant-step'][data-chat-group-part='reasoning'] [data-shimmer-text] {
  color: ${p.text3} !important;
}

/* ShimmerText 装饰层防重影（2026-11-05 第三次修复，这次定位到根因）。
   官方 index-lh_YM6sT.css 的实际结构：
     ._sweep_1rdzk_34   position:absolute; inset:0;
                        color:var(--dsw-alias-label-shimmer);
                        mask-image:linear-gradient(...);
                        transform:translate(-100%);
                        animation: steps(48) infinite
     ._sweep_1rdzk_34 * { color:inherit !important }   ← 关键

   之前两版为什么没用：
   ① 给 [data-shimmer-text] 设色 —— decoration 层里没有带该属性的元素，
      选择器永远匹配不到。
   ② 给 _sweep_ 设 color:var(--dsw-alias-label-shimmer) !important
      —— 反而帮倒忙：_sweep_ * { color:inherit !important } 把这个颜色
      强制继承给所有后代复制文字，mask 停帧时就显形。
      steps(48) 动画停帧 / 截图合成瞬间 mask 没完全遮住 → 两份文字
      错开几像素叠在一起 = 用户反复报告的「重影」。

   修法：把 sweep 层里所有后代的 color 强制 transparent，
   用更高优先级压过官方的 !important。内容层与扫光动画不受影响。 */
${scope} [class*='_sweep'] * {
  color: transparent !important;
}
/* 工具/命令/技能/推理行的摘要里还有 data-shimmer-decoration：
   官方 CSS 给了 background:currentColor，扫光停帧时会画出一个
   可见色块 + 复制文字，形成另一类重影（2026-11-05 第四次反馈，
   出现在「编辑 / eval verify-xxx」这类工具卡片里，不是普通正文）。
   上面把 color 设 transparent 后 currentColor 变透明，但为稳妥
   再显式压掉 background。 */
${scope} [data-shimmer-decoration] {
  background: transparent !important;
  color: transparent !important;
}
/* ShimmerText 防重影（2026-11-06 第五次，这次命中真凶）。
   官方 index-lh_YM6sT.css 原文（已从 app.asar 取出核对）：
     ._text_1rdzk_17[data-shimmer-text]::after { content: attr(data-shimmer-text) }
     ._decoration_1rdzk_25 { position:absolute; inset:0; overflow:clip }
   **复制文字的是 [data-shimmer-text] 元素自己的 ::after 伪元素**，
   不是 _sweep_ 的后代、也不是 [data-shimmer-decoration]（后者只是个
   分隔符小圆点 span）。之前四版把 sweep / decoration 透明化，
   伪元素 content 一直在，所以「偶发重影」从未根治 —— 用户三张截图里
   连【用户提问气泡】都出现两层文字错位，正是这个原因。

   修法：直接把伪元素的 content 置空。用 [data-shimmer-text] 这个
   官方半公开属性做锚点，跨模块（reasoning / tool / command / skill /
   用户气泡）通用，不依赖哈希类名。
   注意：只压 content，不动 color —— 内容层的文字颜色仍需保留，
   否则整个卡片文字会消失。 */
/* **2026-11-08 第九次（官方源码实证，推翻第五/六次的做法）**：
   官方 TextShimmer 的 Wp 实现（前端 bundle @641049）：
     const r = useContext(O1) === true && typeof e == "string"
     return span({ "data-shimmer-text": r ? e : undefined, children: r ? null : e })
   即 **data-shimmer-text 元素本身 children=null，文字完全靠
   ::after { content: attr(data-shimmer-text) } 渲染**。
   前两版把该伪元素 content 置空是错的 —— 抹掉的是主文字本体，
   扫光层若还在，就只剩半透明副本，看起来正是「双层描边 / 残影」。
   同理 [data-question-reply] *::after{content:none} 也会误伤官方气泡
   里靠伪元素渲染的文字。两条一并删除。

   真正的复制层是 C2 在 active 时渲染的第二份真实 DOM：
     content 层 + decoration > sweep > highlight 层
   它们带 _decoration_ / _sweep_ / _highlight_ 类名 key。
   正确修法：直接隐藏这三个真实复制层，主文字伪元素保持不动。
   全局不带 scope，覆盖 portal 挂载点与任何层叠上下文。 */
[class*='_decoration'],
[class*='_sweep'],
[class*='_highlight'] {
  display: none !important;
}
/* 装饰层后代文字透明作为第二道保险（历史规则保留，与上面不冲突）。 */
[class*='_sweep'] *,
[class*='_decoration'] * {
  color: transparent !important;
}
/* 2026-11-07 第八次（真凶，官方代码实证）：
   推理过程块里每一行 ReasoningRow 收起态的 CSS 是
     .VJlF5q_root:not([data-expanded]){contain:size layout;height:calc(24px + ...)}
   且 root 自身**没有 overflow:hidden**（只有 .VJlF5q_row 有）。
   contain:size 把高度锁死 24px、contain:layout 建立独立层叠上下文，
   内容溢出后绘制到相邻行之上 → 展开过程块里「每行重影、相邻两行
   两段不同英文互叠、中文标签双描边」；顶部组标题无 contain:size 故不中招。

   行内 TextShimmer 调用都不带 active，decoration/sweep 复制层根本不生成，
   所以前面七版压 content/color/display 全压错了对象。

   修法：用稳定属性 data-variant='think'（ReasoningRow 根节点自带）定位，
   只作用于收起态 :not([data-expanded])：
     contain:none 解除尺寸/布局隔离，height:auto 让行按内容撑开，
     overflow:clip 兜底防溢出覆盖。展开态不受影响。 */
[data-variant='think']:not([data-expanded]) {
  contain: none !important;
  height: auto !important;
  overflow: clip !important;
}
/* ---- 推理强度滑块（2026-12-23 重做：对齐豆包「思考强度」最新设计）----
   豆包最新版：圆角浮卡里「标题行（左灰标题 / 右金色当前档）→ 8px 蓝紫渐变细轨
   → 16px 纯白圆旋钮 → 轨道下方逐档文字标签（当前档金色加粗）」，星尘从轨道
   下方上浮、档位越高扫光越亮。DSH 版放在官方「推理等级」menuitem 行内：
   官方行（label / cellValue / chevron）充当卡片标题行（cellValue 染成强调色），
   轨道、旋钮、标签排在行内下方，不另造第二行标题，不改官方提交通路。
   位置按档位槽均分：(i+1)/n × 100%（5 档 = 20/40/60/80/100%，与豆包一致；
   最低档也有一小段填充，不再贴在 0%）。填充/旋钮 160ms ease 过渡，拖动在槽位
   间吸附，松手仍走官方 selectEffort 提交。 */
[role='menuitem'][class*='_cell']:has(+ [role='menuitem'][data-buxu-effort]) {
  padding-bottom: 10px !important;
}
[role='menuitem'][data-buxu-effort] {
  position: relative !important;
  box-sizing: border-box !important;
  /* 整卡 95px 高（豆包实卡 1186..1281 ≈ 95px）：12 上留 + 21 内容行（垂直居中
     → 标题字中心 +22）+ 62 下留。官方文字行 / 金色档名在 y12~33；bar 在 y39~63，
     轨道 y47~55（豆包 +47~54）；标签行 y67~85，文字中心 +76（豆包 +75.5）；
     卡底留 10px。官方 .cell 自带 height:34px，必须显式改写才不会把 padding 撑成 74。 */
  height: 95px !important;
  padding: 12px 14px 62px 14px !important;
  margin: 0 !important;
  border-radius: 12px !important;
  background: var(--buxu-pop-surface) !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
}
/* 标题行：左灰标题、右金色加粗当前档（豆包「思考强度 …… 最高」）。 */
[role='menuitem'][data-buxu-effort] [class*='_cellLabel'] {
  color: var(--dsw-alias-label-tertiary) !important;
  font-size: 11px !important;
  font-weight: 400 !important;
}
[role='menuitem'][data-buxu-effort] [class*='_cellValue'] {
  color: var(--buxu-user-accent) !important;
  font-size: 12px !important;
  font-weight: 700 !important;
}
/* 滑条层：48px 高 = 2(bar 上留) + 24(bar) + 4(间距) + 18(labels)；距行底 10px。
     行高 95 → 滑条顶 y37：bar 39..63、轨道 47..55、标签 67..85。 */
[data-buxu-effort-slider] {
  position: absolute !important;
  left: 14px !important;
  right: 14px !important;
  bottom: 10px !important;
  height: 48px !important;
  display: block !important;
  cursor: pointer !important;
  touch-action: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
  border-radius: 8px !important;
}
[data-buxu-effort-slider]:focus-visible {
  outline: 2px solid var(--buxu-user-accent) !important;
  outline-offset: 2px !important;
}
[data-buxu-effort-slider][aria-disabled='true'] {
  cursor: not-allowed !important;
  opacity: 0.55 !important;
}
[data-buxu-effort-slider][aria-busy='true'] {
  cursor: wait !important;
}
[data-buxu-effort-slider][data-buxu-effort-error]:not([data-buxu-effort-error=''])::after {
  content: attr(data-buxu-effort-error) !important;
  position: absolute !important;
  right: 0 !important;
  bottom: -8px !important;
  color: var(--dsw-alias-state-warn-label, #FF8A30) !important;
  font-size: 10px !important;
  line-height: 14px !important;
  white-space: nowrap !important;
}
/* 滑轨区：24px 高；8px 轨道 top:8；16px 白圆旋钮 top:4（上下各溢出轨道 4px）。 */
[data-buxu-effort-bar] {
  position: relative !important;
  height: 24px !important;
  margin-top: 2px !important;
  display: block !important;
}
[data-buxu-effort-track] {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  top: 8px !important;
  height: 8px !important;
  border-radius: 5px !important;
  background: rgba(128, 128, 128, 0.26) !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
/* 渐变填充：宽度由 --buxu-effort-pos 驱动；色标由「推理条配色」动态生成覆盖，
   这里留 Codex 蓝紫兜底。overflow:hidden 裁住扫光与材质高光。 */
[data-buxu-effort-fill] {
  position: absolute !important;
  left: 0 !important;
  top: 0 !important;
  bottom: 0 !important;
  width: var(--buxu-effort-pos, 0%) !important;
  border-radius: 5px !important;
  background: linear-gradient(90deg, #3D82F2 0%, #6A6FEA 34%, #9367E0 67%, #A351E6 100%) !important;
  overflow: hidden !important;
  pointer-events: none !important;
  transition: width 0.16s ease !important;
}
/* 档位刻度层：默认隐藏；材质开关打开时由 effortGradientCss 置 display:block，
   2px 小圆点落在轨道正下方（top:20px），每个档位槽一颗。 */
[data-buxu-effort-ticks] {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  top: 20px !important;
  height: 4px !important;
  display: none !important;
  pointer-events: none !important;
  z-index: 2 !important;
}
/* 纯白圆旋钮（16px）：圆心落在档位槽上，允许探出轨道两端（margin-left:-8px，
   与豆包一致 —— 100% 时圆完整收在右端而不是被轨道 overflow 裁成半圆）。 */
[data-buxu-effort-knob] {
  position: absolute !important;
  top: 4px !important;
  left: var(--buxu-effort-pos, 0%) !important;
  margin-left: -8px !important;
  width: 16px !important;
  height: 16px !important;
  border-radius: 50% !important;
  background: #FFFFFF !important;
  border: 0 !important;
  box-sizing: border-box !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45) !important;
  pointer-events: none !important;
  z-index: 4 !important;
  transition: left 0.16s ease !important;
}
/* 档位文字标签行（18px）：文字取 efforts[i].name（readEfforts 统一映射成中文，
   未知原名保留；含 provider-default 的「默认」），任意档数自适应；位置与滑条槽位
   一一对应；当前档金色加粗、hover 提亮；可点击直接切档（走官方 selectEffort）。 */
[data-buxu-effort-labels] {
  position: relative !important;
  height: 18px !important;
  margin-top: 4px !important;
  display: block !important;
  font-size: 10.5px !important;
  cursor: pointer !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}
[data-buxu-effort-label] {
  position: absolute !important;
  top: 0 !important;
  left: var(--buxu-tick-pos, 50%) !important;
  transform: translateX(-50%) !important;
  box-sizing: border-box !important;
  max-width: calc(100% / var(--buxu-effort-label-count, 5) * 1.35) !important;
  padding: 2px 4px !important;
  border-radius: 4px !important;
  font-size: 10.5px !important;
  line-height: 14px !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  text-align: center !important;
  color: var(--dsw-alias-label-tertiary) !important;
  transition: color 0.12s ease !important;
}
@media (hover: hover) {
  [data-buxu-effort-label]:hover:not([data-on='true']) {
    color: var(--dsw-alias-label-primary) !important;
  }
}
[data-buxu-effort-label][data-on='true'] {
  color: var(--buxu-user-accent) !important;
  font-weight: 700 !important;
}
/* ---- 模型列表内「思考强度」内嵌滑条 + 团队协作悬停浮层（2026-12-24 重设计）----
   用户反馈：思考强度条放在左侧浮层里不如放进列表里好看、顺手。
   现在滑条常驻在模型菜单底部（列表内、团队行之下）：一行安静的小标题
   「✦ 思考强度 …… 当前档(金)」+ 8px 渐变细轨 / 白圆旋钮 / 逐档标签 / 星尘 / 扫光；
   不再悬停出左侧大浮层，打开菜单就能直接拖、点标签或方向键切档。
   块挂 [data-buxu-effort-dock] 内、属官方 [data-model-menu] 的 DOM，官方
   closeOutside / onBlur 天然认为在菜单内；pointerdown 不把焦点丢到 body。
   团队协作仍是唯一保留左侧悬停浮层的行，故 menu 仍需 overflow:visible。 */
[data-model-menu]:has([data-buxu-effort-dock]) {
  overflow: visible !important;
  /* 内嵌滑条让底部比原先高出约 44px：略微放宽菜单高度上限，尽量不减可见模型行数。 */
  max-height: min(420px, 100dvh - 96px) !important;
}
[data-buxu-effort-dock] {
  flex: 0 0 auto !important;
  position: relative !important;
  margin-top: 2px !important;
  padding-top: 2px !important;
}
[data-buxu-effort-dock]::before {
  content: '' !important;
  position: absolute !important;
  left: 8px !important;
  right: 8px !important;
  top: 0 !important;
  height: 1px !important;
  background: var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.08)) !important;
  pointer-events: none !important;
}
/* 思考强度块：与团队行共用同一左右内距（8px），标题行 20px + 48px 滑条 = 68px。
   左侧 14px 图标与团队行图标同列；右侧金色当前档与团队行状态值同列。 */
[data-buxu-effort-item] {
  position: relative !important;
  padding: 4px 8px 2px 8px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border-radius: 8px !important;
}
/* 不再在两行之间加分隔线：整个 dock 共用顶部一条细线，两行同属「插件控制区」，
   减少线条数量，避免列表底部显得零碎。 */
[data-buxu-effort-head] {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  height: 20px !important;
  margin: 0 0 1px 0 !important;
  padding: 0 !important;
  box-sizing: border-box !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}
[data-buxu-effort-head] .buxu-effort-head-ico {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 14px !important;
  height: 14px !important;
  flex: none !important;
  color: var(--dsw-alias-label-secondary, #bbb) !important;
  opacity: 0.82 !important;
}
[data-buxu-effort-head] .buxu-effort-head-ico svg {
  display: block !important;
  width: 14px !important;
  height: 14px !important;
}
[data-buxu-effort-head] .buxu-effort-head-label {
  flex: none !important;
  font-size: 12px !important;
  line-height: 18px !important;
  font-weight: 500 !important;
  letter-spacing: 0.01em !important;
  color: var(--dsw-alias-label-secondary, #bbb) !important;
  white-space: nowrap !important;
  transition: color 0.12s ease !important;
}
[data-buxu-effort-head] .buxu-effort-head-cur {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  text-align: right !important;
  font-size: 12px !important;
  line-height: 18px !important;
  font-weight: 700 !important;
  color: var(--buxu-user-accent) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
[data-buxu-effort-item]:has([data-buxu-effort-slider]:focus-visible) [data-buxu-effort-head-label] {
  color: var(--dsw-alias-label-primary) !important;
}
[data-buxu-effort-item] [data-buxu-effort-slider] {
  position: relative !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  width: auto !important;
  height: 48px !important;
  margin: 0 !important;
  border-radius: 8px !important;
}
/* 内嵌宽度比左侧浮层窄：最右档标签（如「最高」「极高」）若仍以槽位为中心会探出
   菜单右缘 2~3px（100% 槽位贴着轨道右端）。内嵌时把末档标签向左轻推 4px——
   仍以槽位为中心、仍正对旋钮，只是把溢出的半个字宽收回来，文字完整落在卡片内，
   且与前一档（80% 槽位）留出约 10px 间距，不像右对齐那样贴在一起。 */
[data-buxu-effort-item] [data-buxu-effort-label]:last-child {
  transform: translateX(calc(-50% - 4px)) !important;
}
/* 提交失败：内嵌条下方没有浮层那样的余量，错误文案不再悬在卡片底边外，
   改为在标题行位置以警示色显示（图标同步变警示色），轨道与标签仍可继续操作重试。 */
[data-buxu-effort-item]:has([data-buxu-effort-slider][data-buxu-effort-error]:not([data-buxu-effort-error=''])) [data-buxu-effort-head] .buxu-effort-head-label,
[data-buxu-effort-item]:has([data-buxu-effort-slider][data-buxu-effort-error]:not([data-buxu-effort-error=''])) [data-buxu-effort-head] .buxu-effort-head-cur {
  visibility: hidden !important;
}
[data-buxu-effort-item]:has([data-buxu-effort-slider][data-buxu-effort-error]:not([data-buxu-effort-error=''])) [data-buxu-effort-head] .buxu-effort-head-ico {
  color: var(--dsw-alias-state-warn-label, #FF8A30) !important;
  opacity: 0.95 !important;
}
[data-buxu-effort-item] [data-buxu-effort-slider][data-buxu-effort-error]:not([data-buxu-effort-error=''])::after {
  content: attr(data-buxu-effort-error) !important;
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  top: -22px !important;
  bottom: auto !important;
  height: 20px !important;
  line-height: 20px !important;
  text-align: right !important;
  font-size: 10.5px !important;
  font-weight: 500 !important;
  color: var(--dsw-alias-state-warn-label, #FF8A30) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  pointer-events: none !important;
}
/* ---- 输入区模型触发器内：思考强度小预览条 + 中文档位（2026-12-25）----
   用户参考图：模型名与档位之间嵌一颗 34×8 的小胶囊，整颗胶囊走当前推理条渐变
   （档位越低，填充越短；最高档 = 34px 蓝→紫整条），右侧档位文字统一中文。
   官方触发器里的 [class*='_triggerEffort']（DSH ≤0.3）/ [class*='_triggerCaption']（DSH 0.4+，
   官方把 triggerEffort 改名为 triggerCaption）由 JS 标记 data-buxu-trigger-raw-effort
   后隐藏（保留原节点与英文文本，React 照常更新它；这样不破坏 xdpool 读取
   title/textContent 的倍率解析）；可见的中文档位 + 小条由 JS 插入的
   [data-buxu-trigger-effort] 承载，仅当触发器仍有档位节点时出现。
   小条只做「当前档位预览」：不拦截指针（点击整颗触发器仍由官方开关菜单），
   不给触发器加新焦点；透明底只跟当前渐变预设联动（见 effortGradientCss）。 */
[data-buxu-trigger-raw-effort] {
  display: none !important;
}
[data-buxu-trigger-effort] {
  display: inline-flex !important;
  align-items: center !important;
  gap: 10px !important;
  flex: none !important;
  min-width: 0 !important;
  margin-left: 0 !important;
  white-space: nowrap !important;
  pointer-events: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
  color: var(--dsw-alias-label-caption, #a09a90) !important;
  font-family: inherit !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  line-height: 20px !important;
  letter-spacing: normal !important;
}
[data-buxu-trigger-effort-pill] {
  display: inline-block !important;
  flex: none !important;
  position: relative !important;
  width: 34px !important;
  height: 8px !important;
  border-radius: 999px !important;
  background: rgba(128, 128, 128, 0.28) !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
  pointer-events: none !important;
}
[data-buxu-trigger-effort][data-buxu-trigger-effort-nopill] [data-buxu-trigger-effort-pill] {
  display: none !important;
}
[data-buxu-trigger-effort-fill] {
  display: block !important;
  height: 100% !important;
  width: var(--buxu-effort-pos, 100%) !important;
  min-width: 8px !important;
  border-radius: 999px !important;
  background: linear-gradient(90deg, #3D82F2 0%, #6A6FEA 34%, #9367E0 67%, #A351E6 100%) !important;
  transition: width 0.16s ease !important;
  pointer-events: none !important;
  box-sizing: border-box !important;
}
[data-buxu-trigger-effort-label] {
  display: inline-block !important;
  flex: none !important;
  white-space: nowrap !important;
  pointer-events: none !important;
}
[data-buxu-effort-row] {
  box-sizing: border-box !important;
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  width: 100% !important;
  height: 34px !important;
  padding: 0 8px !important;
  margin: 0 !important;
  border: 0 !important;
  border-radius: var(--dsw-radius-md, 8px) !important;
  background: transparent !important;
  color: var(--dsw-alias-label-primary) !important;
  font-family: inherit !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  line-height: 20px !important;
  text-align: left !important;
  cursor: pointer !important;
  outline: none !important;
}
[data-buxu-effort-item]:has([data-buxu-effort-row]):hover [data-buxu-effort-row],
[data-buxu-effort-item]:has([data-buxu-effort-row]):focus-within [data-buxu-effort-row],
[data-buxu-effort-row][data-open='true'] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06)) !important;
}
[data-buxu-effort-row]:focus-visible {
  outline: 2px solid var(--buxu-user-accent) !important;
  outline-offset: -2px !important;
}
[data-buxu-effort-row] .buxu-effort-row-ico {
  width: 14px !important;
  height: 14px !important;
  flex: none !important;
  opacity: 0.86 !important;
}
[data-buxu-effort-row] .buxu-effort-row-ico svg {
  display: block !important;
  width: 14px !important;
  height: 14px !important;
}
[data-buxu-effort-row] .buxu-effort-row-label {
  flex: none !important;
  white-space: nowrap !important;
}
[data-buxu-effort-row] .buxu-effort-row-cur {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  text-align: right !important;
  color: var(--dsw-alias-label-secondary, #bbb) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
[data-buxu-effort-row] .buxu-effort-row-chev {
  width: 12px !important;
  height: 12px !important;
  flex: none !important;
  color: var(--dsw-alias-label-tertiary, #999) !important;
  transition: transform 0.12s ease !important;
}
/* ---- 模型列表底部「智能体团队协作」行 + 悬停/聚焦浮层开关（2026-12-24）----
   用户反馈：点击「智能体团队协作」后模型列表被关闭，逻辑不对；应像「推理强度」一样，
   鼠标悬停该行就在菜单左侧弹出开关面板，列表保持展开。
   浮层内容对齐官方 RootTeamModePane：说明 + 开关；关闭时若对话已用过模型
   （modelSelection.lastUsed 非空），照官方先弹确认，确认前不提交。 */
[data-buxu-team-item] {
  position: relative !important;
}
[data-buxu-team-item]:hover [data-buxu-effort-row],
[data-buxu-team-item]:focus-within [data-buxu-effort-row] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06)) !important;
}
[data-buxu-team-popover] {
  position: absolute !important;
  right: calc(100% + 2px) !important;
  bottom: 0 !important;
  z-index: 1300 !important;
  box-sizing: border-box !important;
  width: 252px !important;
  padding: 12px 14px 10px 14px !important;
  border-radius: 12px !important;
  background: var(--buxu-pop-surface) !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16), 0 10px 28px rgba(0, 0, 0, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
  color: var(--dsw-alias-label-primary) !important;
  text-align: left !important;
  cursor: default !important;
  display: none !important;
}
[data-buxu-team-popover]::before {
  content: '' !important;
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  right: -16px !important;
  width: 16px !important;
  background: transparent !important;
}
[data-buxu-team-popover][data-buxu-team-pop-side='right'] {
  right: auto !important;
  left: calc(100% + 2px) !important;
}
[data-buxu-team-popover][data-buxu-team-pop-side='right']::before {
  right: auto !important;
  left: -16px !important;
}
[data-buxu-team-item]:hover [data-buxu-team-popover],
[data-buxu-team-item]:focus-within [data-buxu-team-popover],
[data-buxu-team-popover][data-open='true'],
[data-buxu-team-popover][data-buxu-team-confirming] {
  display: block !important;
}
[data-buxu-team-popover] .buxu-team-pop-head {
  display: flex !important;
  justify-content: space-between !important;
  align-items: baseline !important;
  gap: 12px !important;
  margin-bottom: 6px !important;
}
[data-buxu-team-popover] .buxu-team-pop-title {
  flex: none !important;
  font-size: 11px !important;
  line-height: 16px !important;
  font-weight: 400 !important;
  color: var(--dsw-alias-label-tertiary) !important;
  white-space: nowrap !important;
}
[data-buxu-team-popover] .buxu-team-pop-cur {
  min-width: 0 !important;
  font-size: 12px !important;
  line-height: 16px !important;
  font-weight: 700 !important;
  color: var(--buxu-user-accent) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
[data-buxu-team-popover] .buxu-team-toggle-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 12px !important;
  min-height: 30px !important;
  margin: 0 0 2px !important;
}
[data-buxu-team-popover] .buxu-team-toggle-label {
  font-size: 13px !important;
  line-height: 20px !important;
  color: var(--dsw-alias-label-primary) !important;
}
[data-buxu-team-switch] {
  box-sizing: border-box !important;
  flex: none !important;
  display: inline-flex !important;
  align-items: center !important;
  width: 36px !important;
  height: 20px !important;
  padding: 2px !important;
  margin: 0 !important;
  border: 0 !important;
  border-radius: 999px !important;
  background: var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.22)) !important;
  cursor: pointer !important;
  position: relative !important;
  transition: background 0.12s !important;
}
[data-buxu-team-switch][aria-checked='true'] {
  background: var(--buxu-user-accent) !important;
}
[data-buxu-team-switch] .buxu-team-thumb {
  display: block !important;
  width: 16px !important;
  height: 16px !important;
  border-radius: 50% !important;
  background: var(--dsw-alias-label-primary-foreground, #fff) !important;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25) !important;
  transition: transform 0.12s !important;
}
[data-buxu-team-switch][aria-checked='true'] .buxu-team-thumb {
  transform: translateX(16px) !important;
}
[data-buxu-team-switch][aria-checked='false'] .buxu-team-thumb {
  background: var(--dsw-alias-switch-thumb, #fff) !important;
}
[data-buxu-team-switch]:disabled,
[data-buxu-team-switch][aria-disabled='true'] {
  opacity: 0.5 !important;
  cursor: default !important;
}
[data-buxu-team-switch]:focus-visible {
  outline: 2px solid var(--buxu-user-accent) !important;
  outline-offset: 2px !important;
}
[data-buxu-team-popover] .buxu-team-desc {
  margin: 2px 0 0 !important;
  padding: 0 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  color: var(--dsw-alias-label-secondary, #bbb) !important;
  overflow-wrap: anywhere !important;
}
[data-buxu-team-popover] .buxu-team-err {
  margin: 6px 0 0 !important;
  padding: 0 !important;
  font-size: 12px !important;
  line-height: 17px !important;
  color: var(--dsw-alias-state-error-primary, #e06c6c) !important;
  overflow-wrap: anywhere !important;
}
[data-buxu-team-popover] .buxu-team-err[hidden] {
  display: none !important;
}
[data-buxu-team-popover] .buxu-team-confirm {
  display: flex !important;
  flex-direction: column !important;
  gap: 6px !important;
  margin-top: 6px !important;
}
[data-buxu-team-popover] .buxu-team-confirm[hidden] {
  display: none !important;
}
[data-buxu-team-popover] .buxu-team-confirm-title {
  margin: 0 !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  line-height: 19px !important;
  color: var(--dsw-alias-label-primary) !important;
}
[data-buxu-team-popover] .buxu-team-confirm-text {
  margin: 0 !important;
  font-size: 12px !important;
  line-height: 17px !important;
  color: var(--dsw-alias-label-secondary, #bbb) !important;
  overflow-wrap: anywhere !important;
}
[data-buxu-team-popover] .buxu-team-confirm-warn {
  margin: 0 !important;
  font-size: 12px !important;
  line-height: 17px !important;
  color: var(--dsw-alias-label-tertiary) !important;
  overflow-wrap: anywhere !important;
}
[data-buxu-team-popover] .buxu-team-confirm-actions {
  display: flex !important;
  justify-content: flex-end !important;
  gap: 8px !important;
  margin-top: 2px !important;
}
[data-buxu-team-popover] .buxu-team-btn {
  height: 28px !important;
  padding: 0 12px !important;
  border-radius: 8px !important;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.18)) !important;
  background: transparent !important;
  color: var(--dsw-alias-label-primary) !important;
  font: inherit !important;
  font-size: 12px !important;
  line-height: 20px !important;
  cursor: pointer !important;
}
[data-buxu-team-popover] .buxu-team-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06)) !important;
}
[data-buxu-team-popover] .buxu-team-btn-primary {
  border-color: transparent !important;
  background: var(--buxu-user-accent) !important;
  color: var(--dsw-alias-label-primary-inverted, #111) !important;
  font-weight: 600 !important;
}
[data-buxu-team-popover] .buxu-team-btn:focus-visible {
  outline: 2px solid var(--buxu-user-accent) !important;
  outline-offset: 2px !important;
}
/* ---- 模型列表「不闪不动」稳定层（2026-12-24）----
   走官方 directory.select 时，官方菜单会进入它自己的过渡态：
     · 所有模型行 disabled → 文字变 --dsw-alias-label-dimmed（变灰一闪）；
     · 选中模型行 check 的对勾被换成 StateDot 转圈（闪动）；
     · Host 保存默认模型触发 catalog.refresh → directory.status='loading'，官方在
       列表上方插入「正在刷新模型列表…」状态行，列表与底部 dock 整体下移再上移（晃动）。
   官方原生菜单点完会 closeAfterSelection 关掉菜单，所以这些过渡态一闪而过；我们
   保留菜单展开，就必须把这些中间态压平。只改外观、不改官方逻辑与无障碍语义：
     ① 隐藏状态行（不占高度）→ 列表不再上下顶动；
     ② disabled 行保持正常主文字色（鼠标仍不可点，提交仍在途）；
     ③ 选中行的转圈隐藏，用与官方 check-outline 相同的 path 以 mask 补回静态 ✓。
   **只在我们的提交在途期间生效**：JS 在 commit 开始时给 [data-model-menu] 加
   data-buxu-effort-busy（滑条 aria-busy=true），结束/失败即移除。官方首次加载、
   切模型、目录报错等其它时机仍由官方自己表达 loading 与 disabled，不改语义。 */
[data-model-menu][data-buxu-effort-busy] [class*='_status'] {
  display: none !important;
}
/* 只点模型行（[data-provider-id] 是官方 renderModelLabel 的固定属性）；
   不碰推理子页 radio。官方选中的模型行 disabled 时模型名保持主文字色，
   勾/转圈同格，用 mask 在同一格补静态 ✓，不新增/挪动任何节点或尺寸。 */
[data-model-menu][data-buxu-effort-busy] [role='menuitemradio']:has([data-provider-id]):disabled,
[data-model-menu][data-buxu-effort-busy] [role='menuitemradio']:has([data-provider-id]):disabled [class*='_modelName'] {
  color: var(--dsw-alias-label-primary, inherit) !important;
  opacity: 1 !important;
}
[data-model-menu][data-buxu-effort-busy] [role='menuitemradio']:has([data-provider-id]):disabled [class*='_check'] > [data-state] {
  display: none !important;
}
[data-model-menu][data-buxu-effort-busy] [role='menuitemradio']:has([data-provider-id])[aria-checked='true']:disabled [class*='_check']::after {
  content: '' !important;
  display: block !important;
  width: 14px !important;
  height: 14px !important;
  background-color: currentColor !important;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4' fill='none' stroke='%23000' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4' fill='none' stroke='%23000' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat !important;
}
/* 不做快捷键：官方若渲染 kbd 也不额外强调，保持默认，不新增任何键帽样式。 */
/* ---- 附件/图片预览的删除键（2026-11-18）----
   用户反馈「上传图片右上角的 × 取消键看不清」。
   官方附件的 remove 按钮默认只有图标、无背景，深色下与缩略图糊在一起。
   修法：半透明深底圆 + 高对比前景，深浅主题都清晰；全部走 token。
   选择器走 aria-label 与剔除哈希的类名片段，不依赖 CSS Module 完整名。 */
${scope} [aria-label*='删除']:has(> svg),
${scope} [aria-label*='移除']:has(> svg),
${scope} [aria-label*='Remove']:has(> svg),
${scope} [aria-label*='remove']:has(> svg),
${scope} :is([class*='_remove_'], [class$='_remove']):has(> svg) {
  background: color-mix(in srgb, ${p.bgBase} 72%, transparent) !important;
  color: ${p.text} !important;
  border-radius: 50% !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, .35) !important;
}
${scope} [aria-label*='删除']:has(> svg):hover,
${scope} [aria-label*='移除']:has(> svg):hover,
${scope} [aria-label*='Remove']:has(> svg):hover,
${scope} [aria-label*='remove']:has(> svg):hover,
${scope} :is([class*='_remove_'], [class$='_remove']):has(> svg):hover {
  background: color-mix(in srgb, ${p.bgBase} 88%, ${p.text} 12%) !important;
  color: ${p.text} !important;
}

/* ---- 用户强调色白名单（2026-11-06）----
   只有这些「局部特殊部分」跟随用户选的强调色：
     发送/主按钮、链接、页签激活下划线、单选/多选选中态、
     滑块/进度条填充、滚动条 hover、选中文字背景。
   框架主体（侧栏/面板/卡片/气泡/输入卡底色、边框、正文色）
   一律不在这里，因此改强调色绝不会改变整体页面配色。 */
${scope} [data-slot='conversation.chat.flow'] a { color: var(--buxu-user-accent) !important; }
/* 2026-11-18：发送按钮真正的上色点在 token 层
   （--dsw-alias-button-info-fill，见上方）。这三条选择器在官方当前版本
   下不命中，保留作兜底：万一某些版本改用 submit / aria-label。 */
${scope} [data-slot='conversation.composer'] button[type='submit'],
${scope} [data-composer-card] button[aria-label*='发送'],
${scope} [data-composer-card] button[aria-label*='Send'] {
  background: var(--buxu-user-accent) !important;
}
${scope} input[type='range'],
${scope} input[type='checkbox']:checked,
${scope} input[type='radio']:checked { accent-color: var(--buxu-user-accent) !important; }
${scope} [role='tab'][aria-selected='true'],
${scope} [data-active='true'] { border-bottom-color: var(--buxu-user-accent) !important; }
${scope} [role='progressbar'] > * { color: var(--buxu-user-accent) !important; }
/* 2026-11-07：模型下拉菜单里的分组标题（DeepSeek 账号 / DeepSeek /
   WorkBuddy 模型 …）与当前选中项的 ✓ 用用户强调色，让层级归属与
   当前选择一眼可辨。选择器用官方稳定属性，不依赖哈希：
     分组标题 = [data-menu-group-heading]（共享包 MenuGroup 渲染）
     选中 ✓  = [role='menuitemradio'][aria-checked='true'] [class*='_check']
   只改文字/图标颜色，不动背景与布局，符合「强调色只作用于局部」原则。 */
${scope} [data-menu-group-heading] { color: var(--buxu-user-accent) !important; }
${scope} [role='menuitemradio'][aria-checked='true'] [class*='_check'] { color: var(--buxu-user-accent) !important; }
${scope} [role='menuitemradio'][aria-checked='true'] [class*='_check'] svg {
  color: var(--buxu-user-accent) !important;
  stroke: currentColor !important;
}
/* ---- 完全权限警示色（2026-11-07 从布局层移到 token 层）----
    安全警示属于功能本体，不该随款式变化：款式1（石墨1/云白1）此前
    只注入标记之前的 CSS，这条规则落在布局层里根本注入不到，于是
    完全权限在款式1 下没有橙色警示。四套色板的 warn 值本就成对相同
    （石墨1=石墨2，云白1=云白2），不需要改配色值，只要让规则进
    token 层，四套皮肤就都拿到与款式2 一致的警示色。
    读 aria-label 定位，只改文字与图标颜色，不动背景与布局。 */
${scope} button[aria-label*='完全权限'],
${scope} button[aria-label*='Full access'] {
  color: ${p.warn} !important;
}
${scope} button[aria-label*='完全权限'] svg,
${scope} button[aria-label*='Full access'] svg {
  color: ${p.warn} !important;
  filter: none !important;
}
/* ---- 任务条（TodoPanel）：2026-11-07 从布局层移到 token 层 ----
   历史原因：当时存在「token 层 / 布局层」之分，默认石墨1 是 layout:plain /
   降级模式 tokenOnly=true，buildCss 只返回 LAYOUT_MARK 之前的部分，
   用户真机「任务 1 进行中 · 6 待处理」卡片完全没有进度条/百分比。
   移到 token 层后四套色板（含 plain/降级）都会注入。
   2026-12-05：分组降级机制已整体删除（LAYOUT_MARK 在模板末尾、14 个 anchor
   全不存在 → tokenOnly 恒 true 却什么都没切掉），现在整份模板都会注入，
   这段历史注释保留仅作背景。 */

/* ---- 任务条（TodoPanel），2026-11-06 v4 ----
    官方 DOM（已核对 dsh-client-ui-conversation 源码）：
      section[data-testid=todo-panel] > div.body
        > button.header（4 个 span：lead/title/progress/chevron）
        > ul.list > li.item（展开态才有）
    全部用结构选择器，不依赖 DXuOLW_* 哈希类名。
    v2 分段胶囊；v3 同色轻描边 + 独立槽内进度条 + 百分比；
    v4 整条可点（padding 移到 button）+ 展开态标签行与任务行拉开距离。 */
${scope} [data-testid='todo-panel'] {
  position: relative !important;
  border: 1px solid ${p.cardBorder} !important;
  border-radius: ${SPEC.radius.entryCard}px !important;
  background: ${p.card} !important;
  overflow: hidden !important;
  /* 2026-12-24 分段进度条的三种状态色（定义在 section 上：--buxu-todo-bar
     写在 section 内联样式里也引用它们，嵌套 var 在同一元素上求值最稳）：
     已完成 = 用户强调色实心；进行中 = 强调色 42% 淡染（透出卡片底）；
     待处理 = 原轨道灰 p.select。 */
  --buxu-todo-done: var(--buxu-user-accent);
  --buxu-todo-doing: color-mix(in srgb, var(--buxu-user-accent) 42%, transparent);
  --buxu-todo-rest: ${p.select};
}
/* 2026-11-07 v6：进度条从「section 贴底」移到「header 行下方的独立留白区」。
   用户真机反馈：贴底时收起态压在胶囊下沿、展开态压在任务列表最后一行下面。
   做法：给 button 底部留出 10px 空间（见下方 padding: 6px 12px 10px），
   用两层 background-image 画在这段留白里，与上方胶囊文字、下方任务列表分开。
   background 相对 padding-box，left bottom 即从内容区左缘贴底，天然带 12px 内边距。
   仍是纯背景层、零绝对定位、零 DOM 改动，不会被 overflow:hidden 裁文字。
   2026-12-24 进度语义修正：旧版只画「已完成 / 总数」一条实心百分比段 —— 进行中
   完全不计入，于是「1 进行中 · 4 待处理」恒显示 0%，整批完成才跳到 80%/100%，
   看着像 0% 直接到 100%。现在由 JS 按官方 summary 的三种状态计数生成分段条
   写进 --buxu-todo-bar（每项一格：已完成实心 / 进行中同色淡染 / 待处理灰轨，
   格间细缝），填充层铺满（--buxu-todo-fill:100%）并把旧全宽灰轨
   --buxu-todo-track 收到 0%；没有 JS 数据时仍回退到原来的空轨 + 淡灰轨道。 */
${scope} [data-testid='todo-panel'] button {
  /* 2026-11-09：进度条完成段跟随用户强调色；2026-12-24 起三态配色见 section 规则。
     条高 3px、灰阶文字保持中性（不发光）。 */
  background-image:
    var(--buxu-todo-bar, linear-gradient(var(--buxu-todo-done), var(--buxu-todo-done))),
    linear-gradient(${p.select}, ${p.select}) !important;
  background-repeat: no-repeat, no-repeat !important;
  background-size: var(--buxu-todo-fill, 0%) 3px, var(--buxu-todo-track, 100%) 3px !important;
  background-position: left bottom, left bottom !important;
}
/* body 不再持有 padding：它属于 div.body，点在那里不会触发 button。
   2026-11-06 用户反馈「缩起时只有三个标签位置能点」——
   把内边距全部移到 button 上，让点击区铺满整条卡片。 */
${scope} [data-testid='todo-panel'] > div {
  padding: 0 !important;
  min-height: 0 !important;
  box-sizing: border-box !important;
}
${scope} [data-testid='todo-panel'] button {
  /* 显式声明 flex：官方 header 是否 flex 由版本决定，不能假设。
     padding 写在这里而不是 body 上，保证整条区域都在 button 的命中区。 */
  display: flex !important;
  align-items: center !important;
  flex-direction: row !important;
  min-height: 40px !important;
  width: 100% !important;
  gap: 8px !important;
  /* 2026-11-09：底部 10px 留白用于画细进度条（不与上方胶囊/下方任务行相挤） */
  padding: 6px 12px 10px 12px !important;
  box-sizing: border-box !important;
  cursor: pointer !important;
}
/* ① 箭头推到最右 */
${scope} [data-testid='todo-panel'] button > span:last-child {
  margin-left: auto !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 24px !important;
  height: 24px !important;
  border-radius: 6px !important;
  color: ${p.text3} !important;
  flex: none !important;
}
@media (hover: hover) {
  ${scope} [data-testid='todo-panel'] button:hover > span:last-child {
    background: ${p.hover} !important;
    color: ${p.text} !important;
  }
}
/* ② 左侧「任务」徽标：与卡片同色 + 仅描边，去掉深灰块
   （2026-11-06 用户反馈「背景没对齐、灰色太深」） */
${scope} [data-testid='todo-panel'] button > span:nth-child(1) {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 26px !important;
  height: 26px !important;
  flex: none !important;
  border: 0 !important;
  background: transparent !important;
  color: ${p.text3} !important;
}
${scope} [data-testid='todo-panel'] button > span:nth-child(2) {
  display: inline-flex !important;
  align-items: center !important;
  height: 26px !important;
  padding: 0 6px 0 0 !important;
  margin-left: -2px !important;
  flex: none !important;
  border: 0 !important;
  background: transparent !important;
  color: ${p.text} !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em !important;
  box-sizing: border-box !important;
}
/* ③ 右侧进度胶囊：官方文本自带「 · 」分隔；
   ::after 显示 JS 写入的「已完成 x/n」（data-buxu-todo-label）—— 只数已标完成
   的任务；进行中仍由正文的「N 进行中」与分段条里的淡染格表达，不再伪造百分比。 */
${scope} [data-testid='todo-panel'] button > span:nth-child(3) {
  display: inline-flex !important;
  align-items: center !important;
  gap: 6px !important;
  height: 26px !important;
  padding: 0 2px !important;
  flex: none !important;
  border: 0 !important;
  background: transparent !important;
  color: ${p.text3} !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: 0.01em !important;
  white-space: nowrap !important;
  box-sizing: border-box !important;
}
${scope} [data-testid='todo-panel'] button > span:nth-child(3)[data-buxu-todo-label]::after {
  content: attr(data-buxu-todo-label) !important;
  color: ${p.text} !important;
  font-weight: 600 !important;
  font-size: 11px !important;
  font-variant-numeric: tabular-nums !important;
  padding-left: 6px !important;
  line-height: 14px !important;
}
/* ④ v5：进度条已移到 section 的 background-image / box-shadow（见上方），
   这里不再有任何绝对定位伪元素 —— 上一版正是 ::before 盖住 header 文字。
   保留一条 reduced-motion 兜底：关掉背景尺寸的过渡（若将来加的话）。 */
/* ---- 展开态（2026-11-06）：标签行与第一个任务行拉开距离 ----
   官方展开时 div.body 内是 button.header + ul.list 两个子元素。
   之前 CSS 只覆盖缩起态，展开后 ul 紧贴 button → 用户反馈「太近」。
   用结构选择器 ul / li，不依赖 DXuOLW_* 哈希类名。
   ① header 底部加 10px 留白（:has(ul) 只在展开态命中）；
   ② 一条极淡分隔线把「标签行」和「任务行」分组；
   ③ ul 顶部 10px 内边距 + 首行上方额外 4px，任务行间距 8px。 */
${scope} [data-testid='todo-panel'] > div:has(ul) button {
  padding-bottom: 10px !important;
  border-radius: 0 !important;
}
${scope} [data-testid='todo-panel'] ul {
  padding: 10px 12px 4px 12px !important;
  border-top: 1px solid ${p.hairline} !important;
  margin: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  box-sizing: border-box !important;
}
${scope} [data-testid='todo-panel'] ul > li {
  min-height: 20px !important;
  line-height: 20px !important;
}
/* v5：进度条是背景层，不需要任何额外 padding，展开/缩起都自然撑开。 */
/* ---- 2026-11-09 头像预览（设置页）：由头像尺寸/圆角滑块驱动 ----
    预览 span 用 data-buxu-avatar-preview 标记，尺寸与圆角读同一份 GEO，
    与对话里的真实头像保持一致；走现有 upsertStyle 实时链路，零 React 改动。
    官方无对话头像节点（chat/conversation 包 avatar 零命中），纯插件自有功能。 */
${scope} [data-buxu-avatar-preview] {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex: none !important;
  width: ${GEO.avatarSize}px !important;
  height: ${GEO.avatarSize}px !important;
  border-radius: ${GEO.avatarR}% !important;
  font-size: 10px !important;
  color: var(--dsw-alias-label-tertiary) !important;
  border: 1px solid var(--dsw-alias-border-l2) !important;
  background-color: var(--dsw-alias-bg-layer-2) !important;
  background-size: contain !important;
  background-position: center !important;
  background-repeat: no-repeat !important;
  box-sizing: border-box !important;
}
/* ---- 已归档 A2（2026-11-09 重设计：官方列表式，去 AI 味）----
    用户真机反馈「卡片 AI 味重、和皮肤缺一致性」。复盘问题：每行独立
    12px 圆角描边卡片（AI 生成套路）、统计大字像指标卡、英文副标题、
    强调色竖线与图标方块都是纯装饰。官方皮肤的语言是：小圆角 8px、
    细线分隔、列表行直接铺在面板上、信息靠灰阶分层、强调色极少量。
    故整段重写为「官方列表面板」：300px 宽 / 一行一条 / 细线分隔 /
    标题行只写「已归档 28 项 · 3 个工作区」/ 零装饰。
    全部 var(--dsw-*)，自动跟随四套色板与深浅色。

    入口（footer.action）与官方 sectionHeader 同构：36px 高、
    --dsh-sidebar-row-padding、--dsw-alias-label-tertiary、--dsw-radius-md。 */
${scope} [data-buxu-archive-entry] {
  height: 36px !important; flex: none !important;
  display: flex !important; align-items: center !important; justify-content: flex-end !important;
  gap: 4px !important; box-sizing: border-box !important;
  padding: 0 8px 0 var(--dsh-sidebar-row-padding, 12px) !important;
  margin: 0 0 4px 0 !important; border: 0 !important;
  border-radius: var(--dsw-radius-md, 8px) !important;
  background: transparent !important; color: ${p.text3} !important;
  font: inherit !important; font-size: 11px !important; letter-spacing: .06em !important;
  cursor: pointer !important; position: relative !important; overflow: hidden !important;
  width: 100% !important; text-align: left !important;
}
${scope} [data-buxu-archive-entry]:hover { background: ${p.hover} !important; color: ${p.text2} !important; }
${scope} [data-buxu-archive-entry].is-open::before {
  content: '' !important; position: absolute !important; left: 0 !important; top: 7px !important; bottom: 7px !important;
  width: 2px !important; border-radius: 2px !important; background: ${p.text3} !important;
}
${scope} [data-buxu-archive-entry='wide'] .buxu-archive-entry-label {
  flex: 1 !important; min-width: 0 !important; display: flex !important; align-items: center !important; gap: 7px !important;
  white-space: nowrap !important; line-height: 20px !important;
}
${scope} .buxu-archive-entry-icon { display: inline-flex !important; color: ${p.text3} !important; }
${scope} .buxu-archive-entry-count {
  font-size: 10px !important; font-variant-numeric: tabular-nums !important;
  padding: 1px 6px !important; border-radius: 8px !important;
  color: ${p.text2} !important;
  background: ${p.bg2} !important;
}
${scope} .buxu-archive-entry-chevron { width: 28px !important; height: 28px !important; display: grid !important; place-items: center !important; border-radius: var(--dsw-radius-sm, 6px) !important; color: ${p.text2} !important; font-size: 12px !important; }
${scope} [data-buxu-archive-entry='rail'] {
  width: 36px !important; height: 36px !important; padding: 0 !important; margin: 0 auto 4px !important;
  justify-content: center !important; border-radius: 50% !important;
}
${scope} [data-buxu-archive-entry='rail'].is-open { background: ${p.hover} !important; }

/* 浮层：shell.overlay 容器默认 click-through，必须自己 pointer-events:auto。
   与官方 CordisPanel 同参数：fixed / z-index 30 / 8px 圆角。
   **2026-11-09 修复「浮层偏蓝」**：旧版用 --dsw-specific-menu，
   而本主题把它覆写成 p.bg3（深色 #1C1F24，蓝灰），官方深色菜单表面
   #303136 也是蓝灰 → 浮层明显偏蓝，与黑白灰主题不一致。
   改为只用主题自己的中性灰：表面 p.card、次级 p.bg2、描边 p.panelEdge。
   四套色板自动适配（石墨得深灰 / 云白得浅灰），将来带色主题也跟着 p.* 走。
   同时去掉 ::before 的 backdrop-filter —— 纯色表面不需要，模糊反而
   会把底下的蓝灰面板透上来。 */
${scope} [data-buxu-archive-panel] {
  position: fixed !important; left: 8px !important; bottom: 96px !important;
  width: 300px !important; max-width: calc(100vw - 24px) !important; max-height: 60vh !important;
  z-index: 30 !important; isolation: isolate !important; pointer-events: auto !important;
  display: flex !important; flex-direction: column !important; overflow: hidden !important;
  border: 1px solid ${p.panelEdge} !important; border-radius: 8px !important;
  background: ${p.card} !important;
  /* 2026-11-22：阴影入浮层阶梯 elev-3（大面板档），深浅两套由阶梯统一给值。 */
  box-shadow: var(--buxu-elev-3) !important;
  color: ${p.text} !important;
  font: inherit !important; font-size: 12px !important;
}
${scope} [data-buxu-archive-panel]::before {
  content: '' !important; position: absolute !important; inset: 0 !important;
  border-radius: inherit !important; z-index: -1 !important; pointer-events: none !important;
  background: ${p.card} !important;
}
/* 头部：一行标题 + 计数 + 关闭，无图标盒 / 无英文副标题 / 无强调色竖线 */
${scope} .buxu-archive-head {
  height: 36px !important; flex: none !important; display: flex !important; align-items: center !important;
  gap: 8px !important; padding: 0 12px !important; box-sizing: border-box !important;
  border-bottom: 1px solid ${p.panelEdge} !important;
}
${scope} .buxu-archive-head-title { font-size: 12px !important; font-weight: 600 !important; color: ${p.text} !important; }
${scope} .buxu-archive-head-count { font-size: 10.5px !important; color: ${p.text3} !important; }
${scope} .buxu-archive-close {
  margin-left: auto !important; width: 24px !important; height: 24px !important; flex: none !important;
  border: 0 !important; border-radius: 5px !important; background: transparent !important;
  color: ${p.text3} !important; cursor: pointer !important;
  display: grid !important; place-items: center !important; font-size: 13px !important;
}
${scope} .buxu-archive-close:hover { background: ${p.hover} !important; }
/* 工具行：只留搜索框 */
${scope} .buxu-archive-tools {
  height: 32px !important; flex: none !important; display: flex !important; align-items: center !important;
  padding: 0 10px !important; box-sizing: border-box !important;
  border-bottom: 1px solid ${p.panelEdge} !important;
}
${scope} .buxu-archive-search {
  flex: 1 !important; min-width: 0 !important; height: 22px !important; box-sizing: border-box !important;
  border: 1px solid ${p.panelEdge} !important; border-radius: 5px !important;
  background: ${p.bg2} !important; color: ${p.text} !important;
  padding: 0 7px !important; font: inherit !important; font-size: 10.5px !important; outline: none !important;
}
${scope} .buxu-archive-search::placeholder { color: ${p.text3} !important; }
/* 列表：整块铺开，行靠细线分隔，不再是一张张小卡片 */
${scope} .buxu-archive-list, ${scope} .buxu-archive-skeleton, ${scope} .buxu-archive-empty {
  flex: 1 !important; min-height: 0 !important; overflow-y: auto !important;
  padding: 2px 0 !important; box-sizing: border-box !important;
}
/* 2026-11-09 分组标识重设计（方案③ + 用户补的色差）：
   去掉橙色亮灯，用「淡底色带」做本周/更早的层次，「9px 灰阶方块」做分组标记
   （本周实心 / 更早空心），数量右对齐。强调色完全不出现在分组。 */
${scope} .buxu-archive-group-label {
  display: flex !important; align-items: center !important; gap: 8px !important;
  height: 30px !important; box-sizing: border-box !important;
  padding: 0 12px !important;
  font-size: 10px !important; letter-spacing: .04em !important; color: ${p.text3} !important;
  background: color-mix(in srgb, ${p.text} 4%, transparent) !important;
}
/* 2026-11-18 修复（浅色主题下才暴露）：
   原写法把 scope 前缀加了两次，浅色下展开成
   「html:not(...) body .A + html:not(...) body .B」——
   兄弟选择器右侧以 html 开头，而 html 是根元素不可能有兄弟，整条永远匹配不到。
   兄弟选择器的右半边不该再带 scope，它本来就在同一棵子树里。 */
${scope} .buxu-archive-group + .buxu-archive-group .buxu-archive-group-label {
  border-top: 1px solid ${p.panelEdge} !important;
  background: transparent !important;
}
${scope} .buxu-archive-group-sq {
  width: 9px !important; height: 9px !important; flex: none !important;
  border-radius: 2px !important; border: 1px solid ${p.panelEdge} !important;
  background: ${p.text3} !important; box-sizing: border-box !important;
}
${scope} .buxu-archive-group-sq.is-dim { background: transparent !important; opacity: .55 !important; }
${scope} .buxu-archive-group-name { font-size: 11px !important; font-weight: 600 !important; color: ${p.text2} !important; }
${scope} .buxu-archive-group-count { margin-left: auto !important; font-size: 9.5px !important; color: ${p.text3} !important; font-variant-numeric: tabular-nums !important; }
${scope} .buxu-archive-row {
  height: 34px !important; display: flex !important; align-items: center !important; gap: 8px !important;
  padding: 0 12px !important; box-sizing: border-box !important;
  border-bottom: 1px solid ${p.panelEdge} !important; position: relative !important;
}
${scope} .buxu-archive-row:last-child { border-bottom: 0 !important; }
${scope} .buxu-archive-row:hover { background: ${p.hover} !important; }
${scope} .buxu-archive-row.is-busy { opacity: .55 !important; }
${scope} .buxu-archive-row-text { flex: 1 !important; min-width: 0 !important; display: flex !important; align-items: center !important; }
/* 2026-11-09 用户「列表字太亮，要弱化」：真机像素采样行标题接近纯白
   （p90=250），与分组名(180)/头部(212)层级倒挂。改直接用主题自己的
   中性灰变量，彻底绕开 --dsw-alias-label-* 被官方覆盖的不确定性：
     行标题 = p.text2（次级灰，明显弱化）
     时间   = p.text3 再降一档透明度
     hover  = p.text（回到较亮，交互时才清晰）
   头部标题仍用 p.text，保持面板与列表的层级差。 */
${scope} .buxu-archive-row-title {
  font-size: 11.5px !important; color: ${p.text2} !important;
  white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
}
${scope} .buxu-archive-row:hover .buxu-archive-row-title { color: ${p.text} !important; }
${scope} .buxu-archive-row-meta { font-size: 10px !important; color: ${p.text3} !important; opacity: .8 !important; flex: none !important; }
${scope} .buxu-archive-row:hover .buxu-archive-row-meta { display: none !important; }
${scope} .buxu-archive-rename-input {
  width: 100% !important; box-sizing: border-box !important; height: 22px !important;
  border: 1px solid var(--buxu-user-accent) !important; border-radius: 4px !important;
  background: ${p.bg2} !important; color: ${p.text} !important;
  padding: 0 6px !important; font: inherit !important; font-size: 11.5px !important; outline: none !important;
}
/* 操作：默认隐藏，hover 才出；强调色只用于「恢复」 */
${scope} .buxu-archive-row-actions { display: none !important; gap: 3px !important; flex: none !important; }
${scope} .buxu-archive-row:hover .buxu-archive-row-actions, ${scope} .buxu-archive-row:focus-within .buxu-archive-row-actions { display: flex !important; }
${scope} .buxu-archive-act {
  width: 22px !important; height: 22px !important; border: 1px solid ${p.panelEdge} !important;
  border-radius: 5px !important; background: ${p.card} !important;
  color: ${p.text2} !important; cursor: pointer !important;
  display: grid !important; place-items: center !important; font-size: 10px !important; padding: 0 !important;
}
${scope} .buxu-archive-act:hover { background: ${p.hover} !important; }
${scope} .buxu-archive-act.is-primary { color: var(--buxu-user-accent) !important; border-color: color-mix(in srgb, var(--buxu-user-accent) 35%, transparent) !important; }
${scope} .buxu-archive-act:disabled { opacity: .5 !important; cursor: default !important; }
/* ⋯ 小窗：官方菜单位置，细线分隔 */
${scope} .buxu-archive-menu {
  position: absolute !important; right: 6px !important; top: 30px !important; z-index: 2 !important;
  min-width: 150px !important; padding: 4px !important; box-sizing: border-box !important;
  border: 1px solid ${p.panelEdge} !important; border-radius: 6px !important;
  background: ${p.card} !important; box-shadow: var(--buxu-elev-2) !important;
}
${scope} .buxu-archive-menu button {
  display: block !important; width: 100% !important; text-align: left !important;
  padding: 5px 8px !important; border: 0 !important; border-radius: 4px !important;
  background: transparent !important; color: ${p.text} !important;
  font: inherit !important; font-size: 11.5px !important; cursor: pointer !important;
}
${scope} .buxu-archive-menu button:hover { background: ${p.hover} !important; }
${scope} .buxu-archive-menu-path {
  padding: 5px 8px !important; font-size: 10px !important; color: ${p.text3} !important;
  white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important;
  border-top: 1px solid ${p.panelEdge} !important;
}
/* 底栏：纯文字，无装饰线 */
${scope} .buxu-archive-foot {
  height: 30px !important; flex: none !important; display: flex !important; align-items: center !important;
  justify-content: space-between !important; gap: 8px !important;
  padding: 0 12px !important; box-sizing: border-box !important;
  border-top: 1px solid ${p.panelEdge} !important;
  font-size: 10px !important; color: ${p.text3} !important;
}
/* 骨架屏：细线条，不做卡片 */
${scope} .buxu-archive-skeleton-row {
  height: 34px !important; margin: 0 12px !important;
  border-bottom: 1px solid ${p.panelEdge} !important;
  background: linear-gradient(90deg, ${p.hover} 25%, ${p.bg2} 50%, ${p.hover} 75%) !important;
  background-size: 200% 100% !important; animation: buxu-archive-shimmer 1.4s ease-in-out infinite !important;
}
@keyframes buxu-archive-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) {
${scope} .buxu-archive-skeleton-row { animation: none !important; }
}
/* 空态：纯文字，无图标盒 */
${scope} .buxu-archive-empty {
  display: flex !important; flex-direction: column !important; align-items: center !important;
  justify-content: center !important; gap: 6px !important; text-align: center !important;
}
${scope} .buxu-archive-empty-title { font-size: 12px !important; color: ${p.text2} !important; }
${scope} .buxu-archive-empty-desc { font-size: 10.5px !important; color: ${p.text3} !important; line-height: 1.7 !important; }

/* /compact 模拟阶段提示已删除（2026-11-09）：官方无真实进度源，回到官方原样。 */
/* ---- 2026-11-09 侧栏导航行密度（BEGIN）----
    依据 dsh-client-ui-sidebar README.zh.md:42/83/85 与归档 CSS 实证：
    · 官方 4 个 --dsh-sidebar-* 变量只管左右内边距/图标间距/底色内缩，
      没有一个控制纵向高度；min-height:36px 与容器 gap:2px 是硬编码。
    · 因此压缩纵向只能走「语义结构覆盖」：panellist 是唯一的 nav[aria-label]，
      其直接子元素是行 button（PanelRow / PanelMoreMenu 共用同一结构）。
    · 契约纪律：选择器不含官方内部构建产物的哈希类名（README:89 明确私有，升级会变）、
      不加权声明（官方 sidebar 包零强制覆盖，后注入 + 更高特异性即可生效）、
      不硬编码中文 aria-label（多语言）、不按面板 id/label 文本匹配（注册项动态变化）。
    · 用 html:not([data-sidebar-collapsed]) 限定展开态：折叠态几何独立保留（README:83），
      且官方在 collapsed 时把 panelList 整体 display:none，本块天然不生效。
    · GEO.rowH 由设置页「侧栏行高」滑块写入（schema 24-40，默认 30），
      applySettings → applyGeometryFromSettings → buildCss 链路已通，这里首次真正消费。
    · 官方 regionArea 是 flex:1：导航区少占多少，工作区列表自动多占多少，无需手动加高。 */
/* 2026-11-18：改用 scopeExpanded —— 原写法在浅色下会产生两个 html（恒不匹配）。 */
${scopeExpanded} nav[aria-label] {
  gap: 0;
  margin-bottom: 4px;
}
${scopeExpanded} nav[aria-label] > button {
  min-height: ${GEO.rowH}px;
  padding-top: 4px;
  padding-bottom: 4px;
  line-height: 20px;
}
/* ---- 2026-11-09 侧栏导航行密度（END）---- */

/* ---- 2026-11-23 修复「推荐」标签看不见（内置配色全中）----
   现象：用户提问卡片里选项后的「推荐」小标签只剩一块灰白药丸，字看不见。

   根因（官方 CSS 实证，dsh-client-ui-user-questions/QuestionComposer.module.css:371）：
     .badge { background: var(--dsw-specific-sidebar-nav-item-active-accent);
              color:      var(--dsw-alias-button-info-fill); }
   官方默认这一对是「靛蓝底 + 浅蓝字」（5.20:1 深色 / 3.60:1 浅色）。
   本主题为了「发送键跟随强调色」把 button-info-fill 改成了强调色，
   又把 nav-item-active-accent 也改成同一个强调色 ——
   两边同色，实测 1.00:1，字彻底融进底里。

   修法：不改那两个 token（前者是发送键的填充色，后者只有这个 badge 消费），
   改为给 badge 各自回落成官方那种「浅底 + 高饱和字」。
   选择器：官方类名是构建产物哈希（wnLwla_badge），不能硬编码；
   用官方 JSX 里写死的 [data-option-line] 作锚点。 */
${scope} [data-option-line] > span:last-child:not(:first-child) {
  background: color-mix(in srgb, ${frameAccent} 20%, ${p.card}) !important;
  color: ${frameAccent} !important;
}

/* ---- 2026-11-23 修复「运行中的会话没有转圈圈」----
   现象：侧栏会话行里，正在运行的会话前面只剩一个静止的空心圆环。

   根因：官方 StateDot 的旋转动画带
     @media (prefers-reduced-motion: reduce) { animation: none }
   Windows 关掉「在 Windows 中显示动画」后（本机 SPI=false），
   Chromium 把 prefers-reduced-motion 判成 reduce，官方随即把旋转整个关掉。
   用最小复现页确认：reduce 档下动画数=0。

   修法：只对**进度指示器**恢复旋转（2s 缓速、不做描边变形），
   其余装饰动效照旧尊重 reduce。定位用官方写死的 data-state 属性。 */
@media (prefers-reduced-motion: reduce) {
  ${scope} svg[data-state='ongoing'] > g {
    transform-origin: center !important;
    transform-box: view-box !important;
    animation: buxu-status-spin 2s linear infinite !important;
  }
  ${scope} svg[data-state='ongoing'] circle {
    animation: none !important;
    stroke-dasharray: 18 150 !important;
    stroke-dashoffset: -3 !important;
  }
}
@keyframes buxu-status-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 2026-12-05：模板尾部不再放 TNS:LAYOUT-BELOW 标记 ——
   它原本声称「之下是官方 DOM 布局改写」，但实测标记位于模板最后 85 个字符，
   之下什么都没有；配合 8 套配色全 plain（tokenOnly 恒 true），
   css.slice(0, markAt) 切掉的只是这句注释本身。标记与分组降级机制已整体删除
   （原因见 buildCss 上方 2026-12-05 那段说明）。 */
`
			/* 完整 CSS 一次性返回 + 尾部追加四层独立产物。
			   2026-12-05 之前这里有 tokenOnly / markAt<0 / splitCssGroups 三个分支，
			   三条路径最终注入的 CSS **逐字节相同**（tokenOnly 恒 true 且标记在末尾），
			   现在合并为一句，行为零变化。
			   追加的四层都不依赖布局分组：
			     · effortGradientCss   推理强度条渐变
			     · menuHoverCss        会话右键菜单项 hover
			     · reloadBtnHoverCss   重载/冷重启弹窗 hover
			     · glassCss            透视质感（深色专属）
			     · typographyCss       排印优化 */
			return css + effortGradientCss() + effortFxSvgCss() + menuHoverCss() + reloadBtnHoverCss() + glassCss(p, dark, baseAccent) + typographyCss() + sidebarThemeCss(p, scope)
		}

		/** 自定义配色：左侧菜单栏独立底色时，侧栏内文字/悬停/选中/描边单独按侧栏底色推导，
		    避免「侧栏浅、内容深」或反之导致侧栏文字看不清。内置配色无 sidebarTheme → 空串。 */
		function sidebarThemeCss(p, scope) {
			const sb = p && p.sidebarTheme
			if (!sb) return ''
			const lines = []
			lines.push('/* ---- 自定义配色：左侧菜单栏独立底色文字/交互档 ---- */')
			lines.push(scope + " [class*='sidebarCol'] {")
			lines.push('  background: ' + sb.bg + ' !important;')
			lines.push('  --dsw-specific-sidebar-fill: ' + sb.bg + ' !important;')
			lines.push('  --dsw-alias-label-primary: ' + sb.text + ' !important;')
			lines.push('  --dsw-alias-label-secondary: ' + sb.text2 + ' !important;')
			lines.push('  --dsw-alias-label-tertiary: ' + sb.text3 + ' !important;')
			lines.push('  --dsw-alias-label-caption: ' + sb.text3 + ' !important;')
			lines.push('  --dsw-alias-label-dimmed: ' + sb.text3 + ' !important;')
			lines.push('  --dsw-alias-interactive-bg-hover: ' + sb.hover + ' !important;')
			lines.push('  --dsw-alias-interactive-bg-active: ' + sb.select + ' !important;')
			lines.push('  --dsw-alias-interactive-bg-hover-solid: ' + sb.hover + ' !important;')
			lines.push('  --dsw-specific-sidebar-nav-item-active: ' + sb.select + ' !important;')
			lines.push('  --dsw-alias-button-elevated-fill: ' + sb.surface + ' !important;')
			lines.push('  --dsw-alias-button-floating-hover: ' + sb.hover + ' !important;')
			lines.push('  --dsw-alias-border-l1: ' + sb.border + ' !important;')
			lines.push('  --dsw-alias-border-l2: ' + sb.border + ' !important;')
			lines.push('  --dsw-alias-border-l3: ' + sb.border + ' !important;')
			lines.push('  --dsw-alias-bg-base: ' + sb.bg + ' !important;')
			lines.push('  --dsw-alias-bg-layer-1: ' + sb.bg + ' !important;')
			lines.push('  --dsw-alias-bg-layer-2: ' + sb.surface + ' !important;')
			lines.push('  --dsw-alias-bg-layer-3: ' + sb.surface + ' !important;')
			lines.push('  --dsw-alias-label-primary-inverted: ' + sb.bg + ' !important;')
			lines.push('}')
			return lines.join('\n') + '\n'
		}

		function upsertStyle(css) {
			let el = document.getElementById(STYLE_ID)
			if (!el) {
				el = document.createElement('style')
				el.id = STYLE_ID
				document.head.appendChild(el)
			}
			if (el.textContent !== css) el.textContent = css
		}

		/* ---------------------------------------------------------------
		 * 换肤「瞬时生效」守卫（2026-11-27 换肤提速）
		 *
		 * 现象：点皮肤后颜色要 100~160ms 才「淡」到新值。官方样式表给按钮 /
		 * 导航行 / 聊天视图等大量元素声明了 color / background-color 过渡
		 * （AppFrame.module.css、dsh-client-ui-chat 等，100~160ms，扫描
		 * app.asar 实证 52 种颜色类过渡声明）。主题一换，这些过渡同时启动：
		 * 几百个元素逐帧重算 + 重绘，玻璃档下侧栏 / 输入卡半透明层跟着每帧
		 * 重画，肉眼就是「切得慢、卡一下才到位」。2026-11-22 用户已定调
		 * 「换肤就该瞬时完成」（自家 150ms 动效因此移除），官方过渡同理。
		 *
		 * 做法：真正重绘前给 <html> 挂 data-buxu-switching，配合一条静态守卫
		 * 规则把**这一两帧**的 transition 全部关掉；下一帧绘制完成后（双 rAF）
		 * 摘掉属性。不改任何官方样式表，守卫 <style> 没有属性时完全惰性。
		 * 兜底：窗口隐藏时 rAF 不跑，160ms 定时器强制摘除，避免永久压制过渡。
		 * 已知副作用（可接受）：换肤瞬间若恰有官方布局动画在跑（如右栏开合
		 * 600ms），该动画会被就地完成。
		 * --------------------------------------------------------------- */
		const SWITCH_GUARD_ID = 'dsh-theme-buxu-switch-guard'
		const SWITCH_ATTR = 'data-buxu-switching'
		const SWITCH_GUARD_CSS = 'html[data-buxu-switching] *, html[data-buxu-switching] *::before, ' +
			'html[data-buxu-switching] *::after { transition: none !important; }'
		let switchGuardOffTimer = null
		/** 哪些重绘来源要挂瞬时守卫：用户驱动的配置变化与外部同步。
		    启动期的 effect:* / domready / configForms:initial / contract:* 不挂 ——
		    那时官方布局动画（右栏开合 600ms 等）可能正在跑，不该被就地完成。 */
		function instantSwitchWanted(where) {
			if (typeof where !== 'string' || !where) return false
			return where.indexOf('contract:') !== 0 &&
				where.indexOf('effect:') !== 0 &&
				where.indexOf('configForms:initial') !== 0 &&
				where !== 'domready'
		}
		function endInstantSwitch() {
			if (switchGuardOffTimer) { clearTimeout(switchGuardOffTimer); switchGuardOffTimer = null }
			try { document.documentElement.removeAttribute(SWITCH_ATTR) } catch (e) { /* 忽略 */ }
		}
		function beginInstantSwitch() {
			try {
				let guard = document.getElementById(SWITCH_GUARD_ID)
				if (!guard) {
					guard = document.createElement('style')
					guard.id = SWITCH_GUARD_ID
					guard.textContent = SWITCH_GUARD_CSS
					document.head.appendChild(guard)
				}
				/* 走 buxuSetAttr 登记：teardown 的行内回滚会把它一并清掉 */
				buxuSetAttr(document.documentElement, SWITCH_ATTR, '')
			} catch (e) { return /* 守卫失败不影响换肤本身 */ }
			if (switchGuardOffTimer) { clearTimeout(switchGuardOffTimer); switchGuardOffTimer = null }
			const off = endInstantSwitch
			/* 双 rAF：第 1 个在下一帧样式/绘制之前跑，第 2 个再下一帧才跑，
			   中间至少完成一次绘制 —— 新配色已经一帧上屏，这时再放开过渡。 */
			if (typeof requestAnimationFrame === 'function') {
				requestAnimationFrame(() => {
					if (typeof requestAnimationFrame === 'function') requestAnimationFrame(off)
					else off()
				})
			}
			/* 定时器兜底（后台 / rAF 被节流）：正常情况下会被双 rAF 先解除并清掉 */
			switchGuardOffTimer = setTimeout(off, 160)
		}

		/** 推理条动效层（2026-12-23 重做：对齐豆包「思考强度」星尘上浮 + 高档扫光）
		 *  结构照豆包 buildDust(n)：22 颗 1/1.5/2px 小圆点，left 按 (i*4.4+((i*37)%7)*0.4)%100
		 *  铺在填充区内，从轨道下缘（bottom:-1px）向上浮 24px 并左右微摆（--dx，±5px），
		 *  duration 1.0~1.99s、delay -0~-1.71s 保证任意时刻都有星点在空中；全部确定性、无随机。
		 *  · 显隐/档级由 updateFx 写 data-buxu-fx（设置总开关）与 data-buxu-fx-e
		 *    （0 无 / 1 第 2 档起上浮星尘 / 2 第 3 档起再加扫光）；颜色由 effortGradientCss 写
		 *    --buxu-fx-dot / --buxu-fx-glow（跟当前渐变色）。
		 *  · 拖动只改 --buxu-effort-pos 与两个属性，不逐帧写样式、不读回 Animation。
		 *  · 关掉开关：属性 data-buxu-fx=0 → 星尘与扫光动画 paused 且 opacity:0；
		 *  · 减少动态：**不**按 prefers-reduced-motion 隐藏。本机关闭了系统动画效果
		 *    （MinAnimate=0），Chromium 恒报 reduce；若照它隐藏，真机 F5 永远看不到动效。
		 *    沿用 2026-12-18 的取舍：动效归用户显式开关 effortParticleFx 管，关掉即暂停、
		 *    零开销；静态材质（effortParticles）本就与动画无关。 */
		const EFFORT_FX_COUNT = 22
		/** 豆包 buildDust 的同款参数（确定性、无随机数）。 */
		function effortFxDustParams(i) {
			return {
				left: (i * 4.4 + ((i * 37) % 7) * 0.4) % 100,
				size: 1 + (i % 3) * 0.5,
				dx: ((i * 53) % 11) - 5,
				dur: 1.0 + ((i * 29) % 10) * 0.11,
				delay: -((i * 17) % 20) * 0.09
			}
		}
		/** 档位索引 → 动效档级：0 无 / 1 星尘上浮 / 2 星尘+扫光。
		 *  与豆包一致：第 2 档（lv>=2）星尘上浮，第 3 档（lv>=3，高及以上）加扫光。
		 *  1-2 档模型（Default/High）自然无星尘，绝不硬凑五档。 */
		function effortFxStageForIndex(idx) {
			if (idx < 0) return 0
			if (idx >= 2) return 2
			if (idx >= 1) return 1
			return 0
		}
		const EFFORT_FX_DUST_MARKUP = (function buildEffortFxDustMarkup() {
			const parts = []
			for (let i = 0; i < EFFORT_FX_COUNT; i++) {
				const p = effortFxDustParams(i)
				parts.push('<span class="buxu-fx-dust" style="left:' + p.left.toFixed(1) + '%;width:' + p.size.toFixed(1) +
					'px;height:' + p.size.toFixed(1) + 'px;--dx:' + p.dx + 'px;animation-duration:' + p.dur.toFixed(2) +
					's;animation-delay:' + p.delay.toFixed(2) + 's"></span>')
			}
			return parts.join('')
		})()
		/** 动效层样式（追加在 buildCss 尾部）。 */
		function effortFxSvgCss() {
			return '\n/* ---- 推理条动效层（星尘上浮 + 高档扫光，照豆包 2026-12-23 设计）---- */\n' +
				'[data-buxu-effort-fx] { position: absolute !important; left: 0 !important; top: 0 !important; bottom: 0 !important; width: var(--buxu-effort-pos, 0%) !important; overflow: hidden !important; pointer-events: none !important; border-radius: 5px !important; z-index: 2 !important; opacity: 0 !important; transition: opacity .18s ease !important; }\n' +
				'[data-buxu-effort-slider][data-buxu-fx="1"][data-buxu-fx-e="1"] [data-buxu-effort-fx], [data-buxu-effort-slider][data-buxu-fx="1"][data-buxu-fx-e="2"] [data-buxu-effort-fx] { opacity: 1 !important; }\n' +
				'[data-buxu-effort-fx] .buxu-fx-dust { position: absolute !important; bottom: -1px !important; display: block !important; border-radius: 50% !important; background: var(--buxu-fx-dot, #C9C6F8) !important; box-shadow: 0 0 4px var(--buxu-fx-glow, rgba(112,106,236,.62)) !important; animation-name: buxu-fx-dust-rise !important; animation-timing-function: linear !important; animation-iteration-count: infinite !important; animation-play-state: paused !important; pointer-events: none !important; }\n' +
				'[data-buxu-effort-slider][data-buxu-fx="1"][data-buxu-fx-e="1"] [data-buxu-effort-fx] .buxu-fx-dust, [data-buxu-effort-slider][data-buxu-fx="1"][data-buxu-fx-e="2"] [data-buxu-effort-fx] .buxu-fx-dust { animation-play-state: running !important; }\n' +
				/* 2026-12-24 用户反馈「扫光要像豆包那样从左到右过去」：豆包 keyframes 动的是 left，
				   本插件所有覆盖规则带 !important；而 CSS 级联里 !important 声明压过动画值，
				   结果上一版 left:-45% !important 把动画的 left 锁死，扫光永远停在填充左侧外面
				   （动画对象在跑、currentTime 在走，但 getComputedStyle().left 恒为 -100.8px）。
				   现在改动 margin-left（百分比同样相对填充轨道宽度，-45% → 105% 与豆包一致，
				   且这里不写 margin-left !important，动画值才能生效），left 固定 0。 */
				'[data-buxu-effort-fill] > .buxu-fx-sweep { position: absolute !important; top: 0 !important; bottom: 0 !important; left: 0 !important; width: 38% !important; margin-left: -45%; background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.55) 50%, transparent 100%) !important; animation: buxu-fx-sweep 1.7s linear infinite !important; animation-play-state: paused !important; opacity: 0 !important; pointer-events: none !important; }\n' +
				'[data-buxu-effort-slider][data-buxu-fx="1"][data-buxu-fx-e="2"] [data-buxu-effort-fill] > .buxu-fx-sweep { animation-play-state: running !important; opacity: 1 !important; }\n' +
				'@keyframes buxu-fx-dust-rise { 0% { transform: translateY(0) translateX(0); opacity: 0; } 15% { opacity: .95; } 70% { opacity: .7; } 100% { transform: translateY(-24px) translateX(var(--dx, 0px)); opacity: 0; } }\n' +
				'@keyframes buxu-fx-sweep { 0% { margin-left: -45%; } 100% { margin-left: 105%; } }\n'
		}

		/** 推理等级进度条渐变 CSS（按设置生成，由 buildCss 追加到同一个 style 节点）。
		    配色由 effortGradient 决定；材质与刻度由**独立开关** effortParticles 决定，
		    任意配色都能叠加（不再绑在某套方案上）。
		    2026-12-23：跟随豆包最新「思考强度」条重做——
		      · 轨道 8px 细条 + 16px 纯白圆 knob + 轨道下方档位标签（主样式在新 CSS 块里）；
		      · 材质开关（effortParticles，默认关）：填充顶部 45% 白高光 + 轨道下方 2px 小圆点刻度，
		        纯静态、不依赖动画；
		      · 星尘/扫光动效见 effortFxSvgCss()，颜色由这里写入的 --buxu-fx-dot / --buxu-fx-glow 决定。 */
		function effortGradientCss() {
			const s = settingsValue()
			const g = effectiveEffort(s)
			const stops = activeCssStops(g, s)
			/* 0.17.3：星尘点/光晕跟随当前渐变色（蓝紫条 → 冷白星点 + 蓝紫光晕；橙条 → 暖白）。 */
			const fxTint = (() => {
				const cols = String(stops || '').match(/#[0-9a-fA-F]{6}/g) || []
				if (!cols.length) return null
				const mid = _mixHex(cols[0], cols[cols.length - 1], 0.5)
				const rgb = _hexToRgb(mid)
				return { dot: _mixHex(mid, '#FFFFFF', 0.62), glow: 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',.62)' }
			})()
			let css = '\n/* ---- 推理等级进度条配色：' + g.label + ' ---- */\n' +
				'[data-buxu-effort-fill] {\n' +
				'  background: linear-gradient(90deg, ' + stops + ') !important;\n' +
				'}\n' +
				/* 2026-12-25：输入区模型触发器里的小预览条与主滑条同一份渐变色标。 */
				'[data-buxu-trigger-effort-fill] {\n' +
				'  background: linear-gradient(90deg, ' + stops + ') !important;\n' +
				'}\n' +
				(fxTint ? '[data-buxu-effort-slider] {\n' +
					'  --buxu-fx-dot: ' + fxTint.dot + ';\n' +
					'  --buxu-fx-glow: ' + fxTint.glow + ';\n' +
					'}\n' : '')
			if (s.effortParticles === true) {
				css += [
					'/* 推理条材质（2026-12-23 照豆包 .bx-eff-mat 重做）：纯静态，不依赖动画。',
					'   填充顶部 45% 白色高光渐变（rgba(255,255,255,.35) → transparent）给细轨一点厚度；',
					'   轨道下方 2px 小圆点刻度（每档一颗，rgba(255,255,255,.55)）。当前档由金色标签文字表达，',
					'   刻度点不再区分激活态。 */',
					'[data-buxu-effort-fill]::after {',
					'  content: ""; position: absolute; left: 0; right: 0; top: 0; height: 45%;',
					'  background: linear-gradient(180deg, rgba(255,255,255,.35), transparent) !important;',
					'  border-radius: 5px 5px 0 0 !important; pointer-events: none !important;',
					'}',
					'[data-buxu-effort-ticks] {',
					'  display: block !important;',
					'}',
					'[data-buxu-effort-tick] {',
					'  position: absolute !important; top: 0 !important; left: var(--buxu-tick-pos, 50%) !important;',
					'  width: 2px !important; height: 2px !important; border-radius: 50% !important;',
					'  transform: translateX(-1px) !important;',
					'  background: rgba(255,255,255,.55) !important;',
					'}',
					'[data-buxu-effort-tick][data-on="true"] {',
					'  background: rgba(255,255,255,.55) !important;',
					'}',
				].join('\n') + '\n'
			}
			return css
		}

		/** 生效的玻璃档位（单一事实源：glassCss 与 html[data-buxu-glass] 属性共用）。
		    2026-11-21 透视质感：off / soft / full（GLASS_MODES，见 index.js）。
		    判定顺序：非法值→off；浅色配色→off（浅色玻璃面文字未校准，易发灰脏，
		    首期不开放）；DOM 契约缺失→off（与 contractGuard 同一安全哲学）。
		    探针 [class*='sidebarCol'] 已在 syncSidebarWidth 生产使用（2026-11-09 起），
		    属于已实证契约。**负结果不缓存** —— 首帧 React 未渲染时 DOM 为空是常态
		    （applyThemeTokens 探针教训：缓存空判定会导致永久误降级）。 */
		function effectiveGlassMode(dark) {
			const s = settingsValue()
			/* 只认显式的 off / full；字段缺失（快照缺字段的既有问题，
			   2026-11-07 palette 事故同款）或其它值 → 按 schema 默认 soft 处理，
			   与设置页下拉的显示值保持一致，避免「显示柔和实际纯色」。 */
			const raw = s ? s.glassEffect : undefined
			/* 2026-11-23：透视档（acrylic）整条线已删除。
			   曾试过给主窗口挂系统亚克力让桌面透出来，但插件宿主是受限 Node
			   进程，import('electron') 只拿到路径字符串，BrowserWindow 不可达，
			   真机自检实证失败。用户已确认放弃。GLASS_MODES 现在只剩
			   off / soft / full 三档；存量 'acrylic' 配置在 schema 层就会被拒，
			   这里再兜一层「任何非 off/full 的值一律按 soft」，避免老配置炸掉。 */
			const requested = raw === 'off' ? 'off'
				: (raw === 'full' ? 'full'
					: 'soft')
			if (requested === 'off' || !dark) return 'off'
			let ok = false
			try { ok = !!document.querySelector("[class*='sidebarCol']") } catch (e) { ok = false }
			return ok ? requested : 'off'
		}

		/** 透视质感 CSS（2026-11-21，用户确认采纳玻璃路线；效果图 buxu-glass-proposal）。
		    追加在 buildCss 产物末尾（与 effortGradientCss 同一追加机制），纯色档返回空串。

		    硬红线（防「AI 味」）：玻璃只给「层」——侧栏列 / 输入卡 / 右键菜单；
		    正文气泡、代码块、弹窗表面一律保持实色。光斑亮度 ≤8%（full 光带 ≤10%）。
		    圆角、间距、字号沿用 DSH 现有几何，不发明新语言。

		    性能取舍（关键决策）：侧栏列与输入卡的背衬是**平滑画布**，没有锐利内容
		    可模糊 —— 这两处只做半透明填充，**不加 backdrop-filter**；真模糊只用在
		    右键菜单（小面积、背后是正文）。跳过最大面积的模糊开销是帧率安全的根本，
		    观感与参考图一致（参考图的侧栏玻璃透出的也是柔和光斑，不是文字）。

		    Windows DOM 事实（AppFrame.module.css 实证，2026-11-19 asar 取证）：
		      .frame        background = --dsw-specific-sidebar-fill（整窗画布）
		      .frame::before  顶条 drag 区 = 同 token
		      .sidebarCol 与 SidebarRoot .root background = 同 token
		      .centerCol   background = --dsw-alias-bg-base（不透明，内容区不动）

		    v2 架构（2026-11-21 真机两轮修正后定型）：
		      **玻璃配方直接铺在 frame 画布上**（光斑 → 55% 侧栏色 → bg-base 四层），
		      token 把 sidebar-fill 置透明让 .root/sidebarCol/顶条全部让位 ——
		      侧栏、顶条、圆角缺口露出的**全部是同一块玻璃画布**，
		      「左连续、右有明暗差、圆角轮廓可见」一次到位。
		      真机教训 ①：token 块选择器曾拼成 body[dark] body[dark] 双重 body
		      （on() 已带 body 前缀，token 块又传了一次）——选择器恒假、规则静默失效，
		      子串断言查不出来（规则文本还在 CSS 里）。_qa_glass.cjs 已加
		      「禁止双重 body」回归守卫。
		      真机教训 ②：玻璃填充曾用文字色/强调色提亮 —— 石墨强调色是浅灰，
		      正文对比度 9.3:1 → 8.0:1；改用侧栏色自身 55% 打底后与实色持平。
		      真机教训 ③：顶条曾置透明 —— 画布≈内容区色，圆角失去明暗对比背景。
		      v2 里顶条透明是**对的**：因为 frame 画布本身就是玻璃色。
		    选择器纪律：sidebarCol 已生产实证；frame 规则自带 :has 守卫，官方改类名
		    时整块自然失效（html 底色是实色侧栏色，最多退回纯色观感，不会破图）。 */
		/** 玻璃自检一行文案（设置页实时显示，2026-11-21）：
		    探针（sidebarCol 在场）/ html 属性 / style 注入三项，加当前配色与深浅。
		    用户把这一行截给我，就能定位玻璃卡在哪一环 —— 不再靠猜。 */
		function glassSelfCheckText() {
			try {
				const probeOk = !!document.querySelector("[class*='sidebarCol']")
				const attr = document.documentElement.getAttribute('data-buxu-glass') || '无'
				const styleEl = document.getElementById(STYLE_ID)
				const cssOk = !!(styleEl && styleEl.textContent && styleEl.textContent.indexOf("data-buxu-glass='") >= 0)
				const dark = document.body ? document.body.hasAttribute('data-ds-dark-theme') : false
				return '玻璃自检：探针' + (probeOk ? '✓' : '✗') + ' · 属性 ' + attr + ' · 注入' + (cssOk ? '✓' : '✗') +
					' · 当前 ' + (activePaletteId || '?') + (dark ? '（深）' : '（浅）')
			} catch (e) {
				return '玻璃自检失败: ' + ((e && e.message) || e)
			}
		}

		function glassCss(p, dark, baseAccent) {
			const mode = effectiveGlassMode(dark)
			if (mode === 'off') return ''
			const BA = (typeof baseAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(baseAccent)) ? baseAccent : p.accent
			/* soft 与 full 共享基础玻璃；full 额外叠两条端部光带。
			   所有规则都带 body[data-ds-dark-theme] 作用域前缀：玻璃是深色专属，
			   同时保证特异度压过主题自身的 !important 规则（右键菜单那条
			   `${scope} [data-context-menu][role='menu']` 是 (0,3,1)，
			   不加 body 前缀的玻璃规则只有 (0,3,0)，会被实色规则压回去）。
			   注意：on() 已经带 body 前缀 —— **token 块不能再传 body 选择器**，
			   否则双重 body 恒不匹配（真机教训 ①）。 */
			const on = (sel) => "html[data-buxu-glass='soft'] body[data-ds-dark-theme] " + sel + ", html[data-buxu-glass='full'] body[data-ds-dark-theme] " + sel
			/* 2026-11-23：原 onAC / onAll 里的 acrylic 臂已随透视档一并删除。
			   onAll 现在与 on 等价，但保留它以免改动所有调用点。 */
			const onAll = on
			const canvasLayers = [
				'radial-gradient(42% 34% at 8% 2%, color-mix(in srgb, ' + BA + ' 8%, transparent), transparent 72%)',
				'radial-gradient(36% 30% at 0% 88%, color-mix(in srgb, ' + BA + ' 6%, transparent), transparent 72%)',
				'radial-gradient(26% 22% at 30% 34%, color-mix(in srgb, ' + p.text + ' 3%, transparent), transparent 75%)'
			]
			if (mode === 'full') {
				canvasLayers.push(
					'linear-gradient(to bottom, color-mix(in srgb, ' + BA + ' 10%, transparent), transparent 130px)',
					'linear-gradient(to top, color-mix(in srgb, ' + BA + ' 8%, transparent), transparent 110px)'
				)
			}
			/* 玻璃配方直接做进画布：55% 侧栏色打底（不用文字色提亮 —— 真机教训 ②），
			   再用 bg-base 兜底。
			   2026-11-23：原先 acrylic 档不要兜底层（要透出系统亚克力），
			   透视档废弃后该分支恒真，直接无条件 push。 */
			canvasLayers.push('color-mix(in srgb, ' + p.sidebar + ' 55%, transparent)')
			canvasLayers.push('var(--dsw-alias-bg-base)')
			const lines = []
			lines.push("/* ---- 透视质感（" + mode + "，2026-11-21）---- */")
			/* ① token 层：sidebar-fill 置透明（.root / sidebarCol / 顶条三处消费者
			   全部让位，露出 frame 画布）。选择器必须是单层 body —— 教训 ①。 */
			/* 注意：不能把 body 选择器传进 onAll/on —— 会拼成双重 body（真机教训 ①）。
			   token 块的目标就是 body 本身，直接写三臂。 */
			lines.push("html[data-buxu-glass='soft'] body[data-ds-dark-theme], html[data-buxu-glass='full'] body[data-ds-dark-theme] {")
			lines.push('  --dsw-specific-sidebar-fill: transparent !important;')
			lines.push('}')
			/* 输入卡半透明：55%（不透明内容面）。
			   2026-11-23：原 acrylic 分支（72% + 整窗 transparent）已随透视档删除。 */
			lines.push("html[data-buxu-glass='soft'] body[data-ds-dark-theme], html[data-buxu-glass='full'] body[data-ds-dark-theme] {")
			lines.push('  --dsw-specific-input-major: color-mix(in srgb, ' + p.composer + ' 55%, transparent) !important;')
			lines.push('}')
			/* ② 画布：frame 背景从纯侧栏色换成「光斑 + 玻璃配方」（blob ≤8%）。
			   centerCol 不透明（bg-base），光斑只从玻璃面与顶条区透出；
			   圆角缺口露出的也是这层玻璃色 → 与内容区的明暗差保住圆角轮廓。
			   2026-11-23：原 acrylic 分支（画布不留 bg-base 兜底）已随透视档删除。 */
			lines.push(on("[class*='frame']:has([class*='centerCol'])") + ' {')
			lines.push('  background: ' + canvasLayers.join(', ') + ' !important;')
			lines.push('}')
			/* ③ 顶条 drag 区透明：露出 frame 玻璃画布（教训 ③ 的正确形态 ——
			   画布本身已是玻璃色，透明才与侧栏柱连续；full 档顶带从这里横贯全窗）。
			   侧栏列不再加任何装饰：2026-11-21 用户反馈顶部的 1px 玻璃高光细线
			   在深色下就是一条「白线」（实测 #343434 on #2B2B2B）—— 删掉，
			   玻璃感由半透明 + 光斑自己表达，不加边缘描线（防 AI 味红线）。 */
			lines.push(on("[class*='frame']:has([class*='centerCol'])::before") + ' {')
			lines.push('  background: transparent !important;')
			lines.push('}')
			/* ⑤ 右键菜单：唯一真 blur 的玻璃（小面积，透出正文形成磨砂）。
			   2026-11-23：acrylic 档的 88% 不透明度分支出随透视档删除，统一 72%。 */
			lines.push(onAll("[data-context-menu][role='menu']") + ' {')
			lines.push('  background: color-mix(in srgb, ' + p.bg3 + ' 72%, transparent) !important;')
			lines.push('  backdrop-filter: blur(20px) saturate(1.15) !important;')
			lines.push('}')
			/* ⑥ 无障碍：系统「降低透明度」开启时整体回近似实色（与官方
			   AppFrame 对 darwin vibrancy 的同款处理保持一致）。 */
			lines.push('@media (prefers-reduced-transparency: reduce) {')
			lines.push('  ' + on("[class*='frame']:has([class*='centerCol'])") + ' { background: ' + p.sidebar + ' !important; }')
			lines.push('  ' + on("[data-context-menu][role='menu']") + ' { background: ' + p.bg3 + ' !important; backdrop-filter: none !important; }')
			lines.push("  html[data-buxu-glass='soft'] body[data-ds-dark-theme], html[data-buxu-glass='full'] body[data-ds-dark-theme] { --dsw-specific-input-major: " + p.composer + ' !important; }')
			lines.push('}')
			return lines.join('\n') + '\n'
		}

		/** 排印层（2026-11-22，A 项）。追加在 buildCss 产物末尾，深浅两套都生效。
		    三件事，全部温和声明（不带 !important，官方显式声明处自动让位）：
		    ① 数字等宽 tabular-nums —— CJK 字形不受影响；时间戳/计数/tok 数全部
		       对齐，聊天类界面最廉价的「贵」。
		    ② 中西文混合字体栈 —— Segoe UI Variable Text（Win11）优先，装了思源
		       黑体/更纱黑体的机器自动用上，雅黑兜底。官方显式声明 font-family
		       的组件（图标字体等）不受 body 继承影响。
		    ③ 会话正文行高 1.66 —— 只瞄会话流的段落/列表，选择器未命中则无副作用。
		    字重秩序刻意不动：官方层级已存在，硬改就是打架（防 AI 味）。 */
		function typographyCss() {
			const s = settingsValue()
			if (s.typography === false) return ''
			const STACK = '"Segoe UI Variable Text", "Segoe UI", -apple-system, "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif'
			const DARK = 'body[data-ds-dark-theme]'
			const LIGHT = 'html:not([data-ds-dark-theme]) body'
			const FLOW = "[data-slot='conversation.chat.flow']"
			const lines = []
			lines.push("/* ---- 排印层（2026-11-22）---- */")
			lines.push(DARK + ', ' + LIGHT + ' {')
			lines.push('  font-family: ' + STACK + ';')
			lines.push('  font-variant-numeric: tabular-nums;')
			lines.push('}')
			lines.push(DARK + ' ' + FLOW + ' p, ' + DARK + ' ' + FLOW + ' li, ' + LIGHT + ' ' + FLOW + ' p, ' + LIGHT + ' ' + FLOW + ' li {')
			lines.push('  line-height: 1.66;')
			lines.push('}')
			return lines.join('\n') + '\n'
		}

		/** 会话右键菜单项的 hover / 键盘焦点反馈（2026-11-13）。
		   官方 primitives.Menu 的 ._item_1p5el_105:hover:not(:disabled) 用
		   --dsw-alias-interactive-bg-hover，:focus-visible 同色且 outline:none。
		   插件项是内联 style 的 button，无法写伪类，故由这里注入纯属性选择器 CSS；
		   不带 scope 前缀（子菜单 portal 到 body，且官方菜单规则本就全局）。
		   纯 CSS，不触发 React 重渲染，@media(hover:hover) 与官方一致。 */
		function menuHoverCss() {
			return [
				'/* ---- 会话右键自定义菜单项 hover（与官方 primitives.Menu 一致） ---- */',
				'@media (hover: hover) {',
				'  [data-buxu-menu-item]:hover:not(:disabled):not([aria-disabled="true"]) {',
				'    background: var(--dsw-alias-interactive-bg-hover, var(--buxu-pop-row-hover)) !important;',
				'  }',
				'}',
				'[data-buxu-menu-item]:focus-visible:not(:disabled) {',
				'  background: var(--dsw-alias-interactive-bg-hover, var(--buxu-pop-row-hover)) !important;',
				'  outline: none;',
				'}',
				'[data-buxu-menu-item] {',
				'  border-radius: var(--dsw-radius-md, 6px) !important;',
				'  transition: background-color .12s var(--ds-ease-in-out, ease);',
				'}',
				'@media (prefers-reduced-motion: reduce) {',
				'  [data-buxu-menu-item] { transition: none; }',
				'}'
			].join('\n') + '\n'
		}
		/** 弹窗内可点元素的 hover（2026-11-18 重设计后重写）。
		    旧版针对「4 个按钮 + go 用 brightness 提亮」；
		    新版是「两行条目（go / restart）+ 确认按钮组（restart-go / restart-back / cancel）」，
		    统一走 --buxu-pop-row-hover（与官方 primitives.Menu 同款观感），
		    行式条目整行高亮、按钮给底色，focus-visible 同等对待。 */
		function reloadBtnHoverCss() {
			const ROW = "[data-buxu-reload='go'], [data-buxu-reload='restart']"
			const BTN = "[data-buxu-reload='restart-go'], [data-buxu-reload='restart-back'], [data-buxu-reload='cancel']"
			return [
				'/* ---- 重载/冷重启弹窗：行条目与按钮的 hover ---- */',
				/* 2026-11-18：强制两行条目默认透明。
				   用户反馈「默认就有底色」——即便内联样式写了 transparent，
				   仍可能被更外层/更高优先级的规则染上底色。这里用 !important
				   兜底，确保「平时透明、只在 hover 时变色」。 */
				"[data-buxu-reload='go'], [data-buxu-reload='restart'] {",
				'  background-color: transparent !important;',
				'  background-image: none !important;',
				'}',
				ROW + ',',
				BTN + ' {',
				'  border-radius: var(--dsw-radius-md, 6px) !important;',
				'  transition: background-color .12s var(--ds-ease-in-out, ease);',
				'}',
				/* 用户 2026-11-18 两次要求「不要这个白色框」：
				   第一次把实心白 outline 降为 1px 弱色，仍能看出是一圈框；
				   第二次改成 inset 阴影，看起来还是框。
				   结论：这些条目不需要任何焦点视觉 —— 弹窗本身已有明确的
				   两行选项 + 语义 role=dialog，键盘焦点靠浏览器默认行为即可。
				   注意：这里绝对不写 background，否则会覆盖后面的 :hover 底色
				   （同优先级时后声明者胜），导致「鼠标移上去没反应」。 */
				'  ' + ROW + ':focus-visible:not(:disabled),',
				'  ' + BTN + ':focus-visible:not(:disabled) {',
				'    outline: none !important;',
				'    box-shadow: none !important;',
				'  }',
				/* 2026-11-18：以下 hover 规则**不再包 @media (hover: hover)**。
				   该媒体查询在浏览器判定主指针不支持悬停时不生效
				   （触屏笔记本 / 远程桌面 / 部分驱动会把整个桌面判为 hover:none），
				   结果就是「鼠标移上去完全没反应」——用户实际遇到的正是这个。
				   去掉包裹后，鼠标设备体验不变，被误判的环境也能得到反馈。 */
				/* 右上角 × 的 hover：极淡底色 + 文字变亮 */
				"  [data-buxu-reload='cancel']:hover:not(:disabled) {",
				'    color: var(--dsw-alias-label-primary) !important;',
				'    background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent) !important;',
				'  }',
				/* 主按钮（确认重启）：实心强调色，hover 提亮 8%。
				   同时用 !important 锁住背景与前景 —— 否则上一条通用的
				   「hover 给 9% 白底」会把它盖成半透明白，
				   深色文字落在浅底上就看不清了（用户实测反馈）。 */
				"  [data-buxu-reload='restart-go']:hover:not(:disabled) {",
				'    filter: brightness(1.08);',
				'    background: var(--buxu-user-accent) !important;',
				'    color: var(--buxu-user-accent-contrast) !important;',
				'  }',
				/* 次按钮（再想想）：透明底，hover 给极淡底色 */
				"  [data-buxu-reload='restart-back']:hover:not(:disabled) {",
				'    background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent) !important;',
				'  }',
				/* hover 时右侧箭头右移 2px，给出「可点」的反馈 */
				'  ' + ROW + ':hover:not(:disabled) [data-buxu-reload-chevron] {',
				'    transform: translateX(2px);',
				'    color: var(--dsw-alias-label-primary);',
				'  }',
				'@media (prefers-reduced-motion: reduce) {',
				'  ' + ROW + ',',
				'  ' + BTN + ' { transition: none; }',
				'  ' + ROW + ':hover:not(:disabled) [data-buxu-reload-chevron] { transform: none; }',
				'}',
				/* hover 底色：放在最后声明，确保与 :focus-visible 同优先级时后者不覆盖它。
				   2026-11-18 修复「确认重启看不清」：
				   规则末尾用 :not([data-buxu-reload='restart-go']) 排除主按钮 ——
				   主按钮是强调色实心 + 深色文字，若被这条 9% 白底覆盖，
				   会变成「半透明白底 + 深色字」，看上去只剩一圈绿描边、字发灰。
				   主按钮的 hover 只做 brightness 提亮（见上方）。 */
				'  ' + ROW + ':hover:not(:disabled),',
				'  ' + BTN + ":hover:not(:disabled):not([data-buxu-reload='restart-go']) {",
				'    background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent) !important;',
				'  }'
			].join('\n') + '\n'
		}

		/**
		 * 总开关「关闭」时彻底卸载主题（2026-11-06）。
		 * 目标：界面回到 DSH 官方原生皮肤，零残留。
		 * 清理范围（与插件所有注入点一一对应）：
		 *   ① 我们注入的 style 节点
		 *   ② applyColorMode 对 body 属性方法的拦截（必须还原，否则官方
		 *      深浅切换被永久劫持）
		 *   ③ html 上的 ROOT_ATTR、colorScheme、data-ds-theme-source
		 *   ④ body 上的 avatars 属性
		 *   ⑤ 所有 [data-tn-avatar] 真实节点
		 *   ⑥ 设置页/弹窗注入的 --buxu-* CSS 变量（挂在行元素上，随节点走，
		 *      但 style 节点移除后这些内联变量已无对应规则，无需单独清）
		 * 不移除官方 DOM、不触碰 React 组件 —— 只是把「我们加的」全部撤掉。
		 */
		function teardownTheme() {
			/* 2026-11-26：清掉重绘指纹。
			   teardown 会删掉 <style> 节点并把根属性回滚到原生状态；
			   若不清指纹，用户「关掉主题 → 再打开」时输入指纹恰好与关闭前
			   相同（同一配色、同一配置），入口短路会误判「无需重绘」，
			   结果 style 节点永远建不回来 —— 主题关了就开不回来。
			   _qa_master_switch 的「重新开启后重新注入 style」正是抓的这个。 */
			themeInputPrint = ''
			/* 2026-11-27：瞬时换肤守卫一并解除（属性 + 兜底定时器 + 守卫 style 节点）。 */
			try { endInstantSwitch() } catch (e) { /* 忽略 */ }
			try {
				const guard = document.getElementById(SWITCH_GUARD_ID)
				if (guard && guard.parentNode) guard.parentNode.removeChild(guard)
			} catch (e) { /* 忽略 */ }
			try {
				const el = document.getElementById(STYLE_ID)
				if (el && el.parentNode) el.parentNode.removeChild(el)
			} catch (e) { /* 忽略 */ }

			try {
				if (typeof darkOverrideRestore === 'function') darkOverrideRestore()
				darkOverrideRestore = null
			} catch (e) { /* 忽略 */ }
			/* **统一回滚所有行内样式/属性**：--tn-sidebar-w / --tn-center-right /
			   color-scheme / ROOT_ATTR / data-ds-theme-source / avatars 属性 /
			   TARGET_VAR / 官方行容器的 position:relative /
			   todo 与 effort 的 --buxu-* 变量与 data-* 属性，全部按登记清掉。
			   这一步是「完全回到原生结构」的关键 —— 只删 <style> 不够。 */
			buxuRollbackInline()
			/* 玻璃档位属性一并清掉（2026-11-21）：回滚登记覆盖了「曾设置过」的
			   路径，这里兜底保证彻底回到原生。 */
			try { document.documentElement.removeAttribute('data-buxu-glass') } catch (e) { /* 忽略 */ }
			try {
				document.querySelectorAll('[data-tn-avatar][data-buxu-owned="1"]').forEach((n) => n.remove())
			} catch (e) { /* 忽略 */ }
			try {
				for (const slider of document.querySelectorAll('[data-buxu-effort-slider]')) slider.remove()
			} catch (e) { /* 忽略 */ }
			/* 2026-12-25：输入区触发器内的小预览条 + 中文档位由 JS 插入，属「我们加的」，
			   关闭主题时一并撤掉，官方英文原节点由 raw 属性解除隐藏。
			   （正常关主题时 effort 的 settings 监听会先清一遍；这里兜底所有
			   applyThemeTokens 直达 teardown 的路径，保证原生皮肤彻底回来。） */
			try {
				for (const node of document.querySelectorAll('[data-buxu-trigger-effort]')) {
					if (node.parentNode) node.parentNode.removeChild(node)
				}
				for (const raw of document.querySelectorAll('[data-buxu-trigger-raw-effort]')) raw.removeAttribute('data-buxu-trigger-raw-effort')
			} catch (e) { /* 忽略 */ }
		}

		/** 头像扫描入口，由 avatars effect 注册；applyThemeTokens 重绘时也会调。
		   为什么需要：effect 的 cleanup 会删光所有头像节点，若 cordis 只跑 cleanup
		   不重跑 effect（切会话/槽位重挂载），节点就永久没了 —— 光靠 body 属性自愈
		   只能救 CSS，救不了 DOM。暴露这个入口让每次主题重绘都主动补一次。 */
		let avatarsRescan = null
		/** 2026-11-27：applyThemeTokens 推迟重扫用的帧句柄（同帧多次重绘只排一次）。 */
		let avatarsRescanFrame = null

		/* ---------------------------------------------------------------
		 * 2026-12-05：契约探针 + 安全降级（CONTRACTS / probeContracts /
		 * shouldDegrade / conversationViewPresent / GROUP_DISABLED 判定）
		 * **已删除**。
		 *
		 * 原因（实测）：`CSS_GROUPS` 的 14 个 anchor 在模板里一个都不存在，
		 * `probeGroup` 永远返回 true → `GROUP_DISABLED` 恒 `[]` →
		 * `degradeMode` 恒 false。`probeContracts` / `shouldDegrade` 更是
		 * 从头到尾无人调用。整套机制是死代码，而设置页那个
		 * 「结构变化时自动降级布局定制」开关因此是无效开关（已一并移除）。
		 *
		 * **保留**：下面这个玻璃状态复查。它是 2026-11-21 修「重载后玻璃还是没有」
		 * 的真实修复 —— 启动首帧 React 未渲染时 sidebarCol 探针必失败，
		 * 玻璃按 off 上色；此后若无配置变更，主题不再重绘，玻璃就永远停在 off。
		 * --------------------------------------------------------------- */
		let contractTimer = null
		let contractObserver = null
		let contractCheckFrame = null
		/** 玻璃状态复查：只在 html[data-buxu-glass] 与 effectiveGlassMode() 不一致时重绘。 */
		function scheduleContractCheck() {
			if (contractTimer) return
			contractTimer = true
			const check = () => {
				const glassBefore = document.documentElement.getAttribute('data-buxu-glass') || 'off'
				const glassAfter = effectiveGlassMode(document.body ? document.body.hasAttribute('data-ds-dark-theme') : false)
				if (glassBefore !== glassAfter) applyThemeTokens('contract:glass-recover')
			}
			setTimeout(check, 900)
			setTimeout(check, 2200)
			if (!contractObserver && typeof subscribeBodyMutations === 'function') {
				/* 2026-11-15 轻量化组 A：并入 body 单一派发器 */
				contractObserver = subscribeBodyMutations(() => {
					if (contractCheckFrame !== null) cancelAnimationFrame(contractCheckFrame)
					contractCheckFrame = requestAnimationFrame(() => {
						contractCheckFrame = null
						check()
					})
				})
			}
		}
		function disposeContractCheck() {
			if (contractObserver) { contractObserver(); contractObserver = null }
			if (contractCheckFrame !== null) { cancelAnimationFrame(contractCheckFrame); contractCheckFrame = null }
			contractTimer = null
		}

		/* 主题色变化时重绘 CSS，并同步根属性 */
		/* ================================================================
		 * 外观模式 => 强制深浅色（2026-11-05 接通 colorMode）
		 *
		 * 背景：官方 `ui-layout` 的 ThemePresenter 每次 theme/change 都会写
		 * `body[data-ds-dark-theme]`（有=深色，无=浅色），而 `ctx.theme`
		 * 只有 getTheme()/theme-change 事件，**没有 setter**。
		 * 所以「强制深色/浅色」只能在官方写完后再覆盖它。
		 *
		 * 做法：接管 body 上那三个属性方法（set/remove/has）——
		 *   这正是 ThemePresenter 用的 API，拦截是**同步**的，
		 *   不会出现「先闪一下浅色再变深色」。
		 * 用 MutationObserver 做不到这点（回调异步，必然闪）。
		 *
		 * system 模式下完全还原原生方法并返回 null，之后一切交还官方。
		 * ================================================================ */
		let darkOverrideRestore = null
		/* **原生方法只捕获一次，永不重新捕获**（2026-11-05 严重 bug 修复）：
		   原实现每次进 applyColorMode 都从 body 上抓一次 setAttribute，
		   但那时 body.setAttribute 可能已经是**上一轮包装过的版本**。
		   于是 orig.set 套 orig.set 套 ... 层层嵌套，
		   多切几次深浅色后调用栈深到爆栈（Maximum call stack size exceeded），
		   body 的属性写入链被彻底破坏 → data-dsh-theme-buxu-avatars 写不进去
		   → 头像 CSS 全部失效 → 两个头像都消失。
		   因此这里在模块加载时抓一次「真正的原生方法」，之后永远复用。 */
		const BODY_NATIVE = { captured: null, owner: null }
		function bodyNative() {
			const body = document.body
			if (!body) return null
			/* body 被替换（极少见，但 SPA 重挂载时可能）→ 重新抓一次，
			   用 owner 判定，避免把「包装过的版本」当成原生方法。 */
			if (BODY_NATIVE.captured && BODY_NATIVE.owner === body) return BODY_NATIVE.captured
			BODY_NATIVE.owner = body
			BODY_NATIVE.captured = {
				set: body.setAttribute.bind(body),
				remove: body.removeAttribute.bind(body),
				has: body.hasAttribute.bind(body),
				/* 2026-11-27：toggleAttribute 也要拦 —— 官方 dsh-client-ui-theme
				   的启动脚本用 document.body.toggleAttribute(KEY, dark) 写深色属性，
				   这条路原先绕过了补丁。 */
				toggle: typeof body.toggleAttribute === 'function' ? body.toggleAttribute.bind(body) : null
			}
			return BODY_NATIVE.captured
		}

		/* ================================================================
		 * 深浅属性守卫（2026-11-27 浅色皮肤黑块根因修复）
		 * 现象：切到云白/宣纸后一切正常，约 1 秒后行内代码胶囊、代码块、
		 *       左上 HARNESS 药丸的文字集体变黑。
		 * 根因：官方 dsh-client-ui-layout 的 ThemePresenter.apply(snapshot) 在
		 *   启动时与 **每次 theme/change** 都按官方自己的偏好执行
		 *     document.documentElement.style.colorScheme = scheme
		 *     body.setAttribute('data-ds-dark-theme', '')  （scheme 为 dark 时）
		 *   而 applyColorMode 原先的 setAttribute 补丁在浅色模式下把这次写入
		 *   **原样放行**（orig.set(name, value)），属性被加回 body。
		 *   主题接管的 67 个 token 作用域是 html:not(...) body，仍命中 → 界面仍浅色；
		 *   未接管的 markdown 系列与 label-primary-inverted 吃到官方深色档 → 黑块。
		 * 方法补丁盖住 set/remove/has/toggle 四条路；这里再加一层
		 * MutationObserver 兜底（dataset 赋值、attributes.setNamedItem、
		 * 未来新增 API 都能绕过方法补丁）：一旦属性或 color-scheme 与主题期望
		 * 不一致，微任务内（绘制前）复位。
		 * 只在 applyColorMode 接管期间工作：buxuWantsDark 为 null（已还原原生、
		 * 主题关闭）时守卫静默，绝不与官方或 buxuRollbackInline 打架。
		 * ================================================================ */
		const DARK_ATTR_KEY = 'data-ds-dark-theme'
		let buxuWantsDark = null
		let buxuDarkGuard = null
		function ensureDarkAttrGuard(body, orig) {
			/* body 被 SPA 重挂载替换 → 旧观察器还盯着旧节点，断开重建 */
			if (buxuDarkGuard && buxuDarkGuard.body === body) return buxuDarkGuard
			if (buxuDarkGuard) { try { buxuDarkGuard.obs.disconnect() } catch (e) { /* 忽略 */ } }
			buxuDarkGuard = null
			const html = document.documentElement
			if (!html || typeof MutationObserver !== 'function') return null
			const wantScheme = () => (buxuWantsDark ? 'dark' : 'light')
			const inconsistent = () => {
				if (buxuWantsDark === null) return false
				/* 必须用原生 has：body.hasAttribute 此刻已被补丁成「永远返回主题期望」 */
				if (!!orig.has(DARK_ATTR_KEY) !== buxuWantsDark) return true
				const scheme = html.style ? html.style.colorScheme : ''
				return !!scheme && scheme !== wantScheme()
			}
			const obs = new MutationObserver(() => {
				if (!inconsistent()) return
				queueMicrotask(() => {
					if (!inconsistent()) return
					if (buxuWantsDark) orig.set(DARK_ATTR_KEY, '')
					else orig.remove(DARK_ATTR_KEY)
					buxuSetStyle(html, 'color-scheme', wantScheme())
				})
			})
			obs.observe(body, { attributes: true, attributeFilter: [DARK_ATTR_KEY] })
			obs.observe(html, { attributes: true, attributeFilter: ['style'] })
			buxuDarkGuard = { obs, body, html }
			return buxuDarkGuard
		}

		/**
		 * 强制深浅色（2026-11-05 改为由选中色板的 scheme 驱动）。
		 * @param {boolean} wantDark true=深色 false=浅色
		 */
		function applyColorMode(wantDark) {
			/* 先撤回上一轮接管（换色板时都要还原一次） */
			if (darkOverrideRestore) {
				try { darkOverrideRestore() } catch (e) { /* 忽略 */ }
				darkOverrideRestore = null
			}
			const body = document.body
			if (!body) return null

			const KEY = 'data-ds-dark-theme'
			/* **用缓存的真·原生方法**，不要在这里重新从 body 上抓 */
			const orig = bodyNative()
			if (!orig) return null
			const isKey = (name) => String(name).toLowerCase() === KEY

			body.setAttribute = function (name, value) {
				if (isKey(name)) {
					/* 2026-11-27 黑块根因：原实现是 orig.set(name, wantDark ? '' : value)，
					   浅色下把官方 ThemePresenter 的 setAttribute(KEY, '') 原样放行，
					   属性回流 → 未接管的官方 token 翻成深色档。
					   浅色必须吞掉这次写入，并保证属性不存在。 */
					if (wantDark) return orig.set(KEY, '')
					return orig.remove(KEY)
				}
				return orig.set(name, value)
			}
			body.removeAttribute = function (name) {
				if (isKey(name) && wantDark) return orig.set(KEY, '')
				return orig.remove(name)
			}
			body.hasAttribute = function (name) {
				if (isKey(name)) return wantDark
				return orig.has(name)
			}
			if (orig.toggle) {
				body.toggleAttribute = function (name, force) {
					if (isKey(name)) {
						if (wantDark) orig.set(KEY, '')
						else orig.remove(KEY)
						return wantDark
					}
					return orig.toggle(name, force)
				}
			}
			darkOverrideRestore = () => {
				/* 先让守卫静默，再还原 —— 否则还原/回滚写入会被守卫当成「不一致」复位 */
				buxuWantsDark = null
				try {
					body.setAttribute = orig.set
					body.removeAttribute = orig.remove
					body.hasAttribute = orig.has
					if (orig.toggle) body.toggleAttribute = orig.toggle
					if (wantDark) orig.set(KEY, '')
					else orig.remove(KEY)
				} catch (e) { /* 忽略 */ }
			}
			buxuWantsDark = wantDark
			ensureDarkAttrGuard(body, orig)

			/* 立刻生效，不等下一次 theme/change */
			try {
				const real = orig.has(KEY)
				if (wantDark && !real) orig.set(KEY, '')
				else if (!wantDark && real) orig.remove(KEY)
				/* 同步 color-scheme 与来源属性：否则原生滚动条、表单控件、
				   Electron 标题栏仍是旧的深浅色 */
				buxuSetStyle(document.documentElement, 'color-scheme', wantDark ? 'dark' : 'light')
				buxuSetAttr(document.documentElement, 'data-ds-theme-source', wantDark ? 'dark' : 'light')
			} catch (e) { /* 忽略 */ }
			return wantDark
		}

		/* 主题色变化时重绘 CSS，并同步根属性 */
		/* 2026-11-26：重绘「输入指纹」—— 一次换肤会经三条路径调用
		   applyThemeTokens（本地预览 / 持久化乐观预览 / Host 回读），
		   三者算出的 CSS 往往完全相同。这里在**生成 CSS 之前**先比指纹，
		   输入没变就直接返回，省掉一次 70KB 生成 + 一次整树重算。

		   为什么放在入口而不是靠 upsertStyle 的文本判等：
		   upsertStyle 的判等虽然能避免「重复写同一个字符串」，
		   但 **buildCss 本身要跑一遍**（实测 3.2ms/次），
		   而且中间态一旦与最终态不同（例如深浅族切换时会先写一版
		   再写另一版），文本判等拦不住 —— 那正是用户看到的「跳变」。
		   指纹把这种情况一并挡掉：只有输入真的变了才重绘。 */
		let themeInputPrint = ''
		/**
		 * 2026-12-05：移除 `tokenOnly` 形参（对产物零影响，见 buildCss 的说明）。
		 *
		 * 2026-12-05：补上 avatarRing / avatarShape / contractGuard 三个字段，
		 *   避免只改它们时指纹命中、提前 return 导致不重绘。
		 *   这三个字段现已废弃或仅兼容保留（见 lib/index.js），继续放进指纹无害。
		 */
		function themeInputSignature(cfg, chosen, colors, dark) {
			/* 取所有会影响 buildCss 产物或 applyThemeTokens 副作用的字段 */
			const parts = [
				chosen.id, dark ? 'D' : 'L',
				(chosen.label && (chosen.label.zh || chosen.label.en)) || '',
				cfg.customPalettes || '',
				colors.accent, colors.bgBase, colors.bg1, colors.bg2, colors.bg3,
				colors.sidebar, colors.composer, colors.bubble, colors.right,
				colors.select, colors.hover, colors.text, colors.text2, colors.text3,
				colors.caption, colors.dimmed, colors.project, colors.card,
				colors.border, colors.cardBorder, colors.warn, colors.hairline, colors.panelEdge,
				cfg.glassEffect, cfg.typography, cfg.effortGradient, cfg.effortUserSet,
				cfg.effortParticles, cfg.effortParticleFx, cfg.accentUserSet, cfg.tone,
				cfg.avatarsEnabled, cfg.avatarSize, cfg.avatarRadius,
				/* 2026-12-05 新增：这三个原先漏了，开关点了没反应 */
				cfg.avatarRing, cfg.avatarShape, cfg.contractGuard,
				cfg.sidebarRowHeight, cfg.contentMaxWidth, cfg.contentFollowWindow,
				cfg.assistantAvatar ? 'A1' : 'A0',
				cfg.userAvatar ? 'U1' : 'U0',
				JSON.stringify(cfg.effortCustomColors || '')
			]
			return parts.join('|')
		}

		function applyThemeTokens(where) {
			if (!document.body) return
			/* 重绘探针：记录每次重绘的 palette/深浅/降级/布局形态与入口来源。
			   探针只读状态、不干预任何行为；定位后删除。 */
			/* **总开关（2026-11-06）**：enabled=false 时彻底卸载，
			   界面回到 DSH 官方原生皮肤。每次重绘都先判，保证
			   切会话 / configForms 回调 / 系统深浅变化都不会把主题偷偷加回来。 */
			if (settingsValue().enabled === false) {
				teardownTheme()
				return
			}
			/* **2026-11-05 合并交互**：删掉独立的「外观模式」后，
			   深浅完全由**选中的色板**决定 —— 色板自带 scheme，
			   选石墨1/石墨2 就是深色，选云白1/云白2 就是浅色。
			   不再跟随系统、也不再有独立的 colorMode 字段。 */
			const cfg = settingsValue()
			try { syncCustomPalettes(cfg.customPalettes) } catch (e) { /* 忽略 */ }
			const wanted = hasPalette(cfg.palette) ? PALETTES[cfg.palette] : PALETTES[DEFAULT_PALETTE_ID]
			/* **2026-11-26 修复「跨深浅切换时闪一下 / 跳变」**：
			   这里原本先 applyColorMode（改 body[data-ds-dark-theme]）再写 CSS。
			   而主题的每条规则都以 body[data-ds-dark-theme] 为前提
			   （深色用 body[...]，浅色用 html:not([...]) body），
			   于是跨深浅切换时出现一个空窗期：
			     属性已换 → 旧 CSS 的规则整体失配 → 主题完全失效
			     → 界面露出官方原色（实测侧栏变 rgba(0,0,0,0) 全透明）
			     → 再写新 CSS → 才变成新皮肤
			   这就是用户看到的「变色过程中卡住 / 跳变」。
			   修法：**先写新 CSS，再切深浅属性**。
			   CSS 里的两套选择器同时存在，写进去的瞬间新版立刻生效
			   （因为新 CSS 同时含深/浅两个 scope，只是内容不同）；
			   属性随后切换时，命中的始终是「新配色」的对应分支。
			   实测对照：
			     先属性后 CSS → 中间态 side=rgba(0,0,0,0)（空窗）
			     先 CSS 后属性 → 中间态已有正确底色，无空窗 */
			/* 先把新 CSS 算好并写入（此时 body 属性还是旧的，但新 CSS
			   同时包含深浅两个 scope，写进去就已生效）。 */
			const wantedDark = wanted.scheme === 'dark'
			const cfgForPrint = settingsValue()
			const withPaletteAccentPre = (wanted && wanted.accent)
				? Object.assign({}, wanted.colors, { accent: wanted.accent })
				: wanted.colors
			const colorsPre = colorize(withPaletteAccentPre, cfgForPrint)
			const inputPrintPre = themeInputSignature(cfgForPrint, wanted, colorsPre, wantedDark)
			/* 指纹未变 → 说明配色/配置与上次完全相同，连属性都不用切。
			   但仍要保证根属性幂等（首次进入时可能还没写过）。 */
			if (inputPrintPre === themeInputPrint) {
				try { buxuSetAttr(document.documentElement, ROOT_ATTR, wanted.id) } catch (e) { /* 忽略 */ }
				return
			}
			/* ① 先写 CSS（新配色的完整产物）。写之前先挂瞬时守卫（beginInstantSwitch）：
			   官方 100~160ms 的颜色过渡在这一两帧被关掉，新配色一帧到位，
			   不再「慢慢淡过去」+ 几百元素逐帧重绘。 */
			if (instantSwitchWanted(where)) beginInstantSwitch()
			/* 2026-12-05：把当前配色 id 告诉 buildCss，供 shiki 字符色覆盖查表。
			   用模块级变量而不是加形参 —— buildCss 只有这一处调用，
			   加形参要同时改签名与 JSDoc，收益不抵噪音。 */
			shikiPaletteId = wanted.id
			upsertStyle(buildCss(colorsPre, wantedDark, colorsPre.accent))
			themeInputPrint = inputPrintPre
			/* ② 再切深浅属性（此时新 CSS 已就位，切换不会产生空窗） */
			applyColorMode(wantedDark)
			const dark = document.body.hasAttribute('data-ds-dark-theme')
			/* 2026-12-05：契约探针与 degradeMode 分支已删除（机制本就是死代码，
			   见 CSS_GROUPS 那段说明）。这里只保留玻璃状态复查的首次排程 ——
			   启动首帧 React 未渲染时 sidebarCol 探针必失败、玻璃按 off 上色，
			   900ms/2200ms 后复查一次把玻璃补回来。 */
			if (contractTimer === null) scheduleContractCheck()
			const chosen = wanted
			activePaletteId = chosen.id
			/* 通知徽标刷新文案与色块（切换配色后立即生效，不等 React 重挂载） */
			badgeEmit()
			/* 配色与 accent 的计算已上移到 applyColorMode 之前完成
			   （见本函数开头「先写 CSS 再切深浅」），这里只需复用结果，
			   避免同一份逻辑算两遍、也避免两次 buildCss。 */
			const colors = colorsPre
			/* 透视质感开关 → html[data-buxu-glass]（glassCss 的选择器前缀，2026-11-21）。
			   off = 移除属性，「玻璃开→关」即时干净；换档 = 直接改值。
			   回滚登记只在**首次设置**时做（原状=不存在）：重复换档不再登记，
			   否则 teardown 会把中间档值（soft/full）恢复回来而不是清掉。 */
			const glassNow = effectiveGlassMode(dark)
			try {
				if (glassNow === 'off') {
					document.documentElement.removeAttribute('data-buxu-glass')
				} else if (!document.documentElement.hasAttribute('data-buxu-glass')) {
					buxuSetAttr(document.documentElement, 'data-buxu-glass', glassNow)
				} else {
					document.documentElement.setAttribute('data-buxu-glass', glassNow)
				}
			} catch (e) { /* 元素不可写时忽略：glassCss 自身也判 off，双保险 */ }
			/* 透视档驱动（2026-11-21）：已随「放弃窗口透视」决定休眠 ——
			   raw acrylic 会先被 effectiveGlassMode 迁移为 soft，走不到这里。
			   若 DSH 未来暴露窗口材质 API，恢复这段 + effectiveGlassMode 的
			   acrylic 分支即可（sendAcrylicCommand / Host 命令都是现成的）。 */
			/* 2026-11-18 起切配色后会补刷用户头像；2026-12-22 改为用户头像全配色统一
			   一张（BUILTIN_AVATAR_USER），头像不再随配色变化 —— 指纹本就是内容哈希，
			   切配色时节点上的头像仍然正确，这里不需要再重写（也省掉一次全量遍历）。
			   用户上传的自定义头像同样与配色无关。 */
			/* 进度条配色已由 buildCss 追加进同一个 style 节点，无需独立节点。 */
			buxuSetAttr(document.documentElement, ROOT_ATTR, chosen.id)
			/* 纸纹背景开关（2026-12-14：改为全部配色启用）。
			   原设计只给声明了 paper: true 的配色（当时仅 tanjin / olive）
			   挂 on；用户 2026-12-14 要求「其他所有皮肤应用这套设计，
			   对不同颜色、深浅的背景做对应的设计优化」——
			   强度差异不再靠「开/关」，而是靠 PAPER_TILES 里每套配色
			   各自的零均值 tile + alpha（见 buildCss 顶部的说明）。
			   所以这里恒置 on，配色无关。

			   挂在 html 上而不是 body：选择器链是 html[data-buxu-paper='on']
			   [class*='centerCol']，与既有的 data-buxu-glass 同一层级习惯。 */
			buxuSetAttr(document.documentElement, 'data-buxu-paper', 'on')
			/* 头像开关写进 body 属性：CSS 靠它决定要不要留出头像位置。
			   为什么写 body 而不是 html：见 buildCss 里那段选择器注释
			   （scope 已含 html/body，前缀属性必须挂在 scope 的末端节点上）。
			   为什么不用 :has([data-tn-avatar])：关掉头像时节点已被移除，
			   永远匹配不到，留白就清不掉了。 */
			buxuSetAttr(document.body, 'data-dsh-theme-buxu-avatars', GEO.avatarsOn ? 'on' : 'off')
			/* 每次主题重绘都主动补一次头像节点。
			   拖滑块 / 切配色 / 切深浅都会走到这里；若 avatars effect 曾被
			   cleanup（节点删光且 observer 断开），这次重扫能把节点补回来。
			   用异步调度避免与当前渲染帧抢 DOM。 */
			/* 2026-11-27 换肤提速：重扫推迟到下一帧。它是「补漏」动作（稳态零写入，
			   但要做 6 次全文档 querySelectorAll），不必抢在换色上屏之前；首次进入 /
			   新节点插入仍由 avatars effect 自己的 scan() + MutationObserver 覆盖。
			   没有 rAF 的环境（离线桩）退回同步调用。 */
			if (typeof avatarsRescan === 'function') {
				if (typeof requestAnimationFrame === 'function') {
					if (avatarsRescanFrame === null) {
						avatarsRescanFrame = requestAnimationFrame(() => {
							avatarsRescanFrame = null
							try { if (typeof avatarsRescan === 'function') avatarsRescan() } catch (e) { /* 忽略 */ }
						})
					}
				} else {
					try { avatarsRescan() } catch (e) { /* 忽略 */ }
				}
			}
			/* 2026-12-05：原先这里是 `if (!degradeMode) { … }`。
			   degradeMode 恒 false（见 CSS_GROUPS 那段说明），所以这两个同步
			   一直在跑；去掉条件后行为不变。 */
			syncSidebarWidth()
			syncCenterRight()
		}

		const DEFAULT_SIDEBAR_WIDTH = GEO.sidebarW

		/* ---------------------------------------------------------------
		 * 侧栏宽度同步
		 *
		 * 官方 frame 会实时写 --dsh-windows-sidebar-width；优先消费它。
		 * 旧版无该变量时，ResizeObserver 读 sidebarCol 写 --tn-sidebar-w 兜底。
		 * 侧栏可拖宽，不能把某个宽度写死到标题栏位置计算里。
		 * --------------------------------------------------------------- */
		let sidebarObserver = null
		/* 2026-11-27 换肤提速：记住观测目标。观察器在位且目标仍在文档里 → 直接返回。
		   原先每次重绘都 getBoundingClientRect()：刚写完 75KB 样式表就强制一次
		   整树样式重算 + 布局，而换配色根本不会改侧栏宽度（宽度变化由下面的
		   ResizeObserver 覆盖）。现在只在「首次挂载 / 目标被替换」时才测量。 */
		let sidebarColEl = null
		function syncSidebarWidth() {
			if (sidebarObserver && sidebarColEl && sidebarColEl.isConnected !== false) return
			const col = document.querySelector("[class*='sidebarCol']")
			const root = document.documentElement
			if (!col) {
				buxuSetStyle(root, '--tn-sidebar-w', DEFAULT_SIDEBAR_WIDTH + 'px')
				return
			}
			/* 目标换了（布局重挂载）：旧观察器盯着已卸载节点永远不回调 → 重挂 */
			if (sidebarObserver && sidebarColEl !== col) {
				try { sidebarObserver.disconnect() } catch (e) { /* 忽略 */ }
				sidebarObserver = null
			}
			sidebarColEl = col
			const apply = () => {
				if (!themeEnabled()) return
				const w = Math.round(col.getBoundingClientRect().width)
				buxuSetStyle(root, '--tn-sidebar-w', (w || DEFAULT_SIDEBAR_WIDTH) + 'px')
			}
			apply()
			if (typeof ResizeObserver !== 'undefined' && !sidebarObserver) {
				sidebarObserver = new ResizeObserver(apply)
				sidebarObserver.observe(col)
			}
		}

		/* ---------------------------------------------------------------
		 * centerCol 右缘同步（titleRow 用，2026-11-04）
		 *
		 * titleRow 是 fixed 定位，右栏打开时不能横跨到右栏上（按钮叠在
		 * 右栏顶条上）。右栏宽度官方无 CSS 变量 —— ResizeObserver 观测
		 * centerCol，把右缘 x 写进 --tn-center-right；titleRow 的 right
		 * 用 calc(100vw - var(--tn-center-right) + 7px) 收进。
		 * 右栏开合 = centerCol 宽度变化，ResizeObserver 天然覆盖；
		 * 窗口缩放同理由（宽度不变则右缘不变，right 用 100vw 相对量自动跟随）。
		 * --------------------------------------------------------------- */
		let centerObserver = null
		/* 2026-11-27 换肤提速：同 syncSidebarWidth —— 观察器在位就不测量。
		   这里每次还多一次 "[class*='frame']:has([class*='centerCol'])" 全文档
		   查询（:has() 对每个候选元素都要做后代匹配，大 DOM 上不便宜），
		   换配色时右缘根本不会变，没必要每帧重查。 */
		let centerColEl = null
		function syncCenterRight() {
			if (centerObserver && centerColEl && centerColEl.isConnected !== false) return
			const col = document.querySelector("[class*='centerCol']")
			const root = document.documentElement
			if (!col) return
			if (centerObserver && centerColEl !== col) {
				try { centerObserver.disconnect() } catch (e) { /* 忽略 */ }
				centerObserver = null
			}
			centerColEl = col
			const frame = document.querySelector("[class*='frame']:has([class*='centerCol'])")
			const apply = () => {
				const r = Math.round(col.getBoundingClientRect().right)
				if (r > 0) buxuSetStyle(root, '--tn-center-right', r + 'px')
			}
			apply()
			/* 启动初期官方布局动画（右栏收起态的 0 宽列动画、侧栏宽度恢复）会让
			   首次读数偏小（实测 1279，稳定后 1282，titleRow 右缘缩进 3px）。
			   启动后 400ms/1200ms 各补测一次；ResizeObserver 覆盖后续变化。 */
			setTimeout(apply, 400)
			setTimeout(apply, 1200)
			if (typeof ResizeObserver !== 'undefined' && !centerObserver) {
				/* **2026-11-06 修复「右栏开合不丝滑」**：
				   官方对 frame[data-animating] 做 grid-template-columns 过渡
				   （--ds-transition-duration-slow，约 600ms），动画期间
				   centerCol 宽度逐帧变化 → ResizeObserver 每帧回调 →
				   每帧 getBoundingClientRect()（强制 layout）+ 写 CSS 变量
				   （触发 fixed titleRow 重算样式）= layout thrashing。
				   这正是「掉帧/顿挫」的主因。

				   修法：动画期间**只记录、不逐帧写**；等官方 transitionend
				   （或 600ms 兜底）后一次性 apply()。动画全程只有一次
				   强制布局，titleRow 在动画期间保持不动 —— 它本来就不该
				   跟着逐帧抖，官方动画结束再对齐即可。
				   frame 上 data-animating 由官方 React 挂载/移除，只读不写。 */
				let animating = false
				let settleTimer = null
				const onEnd = (e) => {
					if (e && e.target !== frame) return
					if (e && e.propertyName && e.propertyName !== 'grid-template-columns') return
					animating = false
					if (settleTimer) { clearTimeout(settleTimer); settleTimer = null }
					apply()
				}
				if (frame) {
					frame.addEventListener('transitionend', onEnd)
					/* 官方自己也有 600ms 兜底 settle，我们对齐这个量级 */
				}
				centerObserver = new ResizeObserver(() => {
					const now = !!(frame && frame.hasAttribute('data-animating'))
					if (now) {
						if (!animating) {
							animating = true
							/* 兜底：万一 transitionend 没来（被 reduce-motion 关掉等），
							   700ms 后强制对齐，避免 titleRow 永久错位 */
							settleTimer = setTimeout(() => {
								animating = false
								settleTimer = null
								apply()
							}, 700)
						}
						return
					}
					if (animating) return
					apply()
				})
				centerObserver.observe(col)
			}
		}

		/* ---------------------------------------------------------------
		 * 头部徽标组件（slots React 组件）
		 *
		 * 挂在 conversation.session.header.utilities —— 读源码确认它是
		 * 普通 renderSlot（不带 only 限制），可以叠加多个注册，
		 * 不像 conversation.chat.user.content 那样是 factory 单占位。
		 *
		 * 组件只渲染自己的元素，不碰宿主节点（practices.md:36）。
		 * React 来自浏览器模块表，用 require('react')，不额外安装。
		 * --------------------------------------------------------------- */
		const React = require('react')
		const h = React.createElement

		/* react-dom 只用于 createPortal（把换肤弹窗挂到 body，绕开工具行的
		   overflow / max-height / z-index 层叠困住）。官方包大量使用同一入口
		   （dsh-client-ui-conversation / -chat / -model-selection 等都 require
		   "react-dom" 后调 react_dom.createPortal），属于官方机制不是 hack。
		   拿不到时降级为内联渲染，插件其余功能不受影响。 */
		const ReactDOM2 = (() => {
			try { return require('react-dom') } catch (e) { return null }
		})()

		/** 有 createPortal 就 portal；否则原样返回（离线测试桩 / 老宿主）。 */
		function toBodyPortal(node) {
			if (ReactDOM2 && typeof ReactDOM2.createPortal === 'function' && document.body) {
				try { return ReactDOM2.createPortal(node, document.body) } catch (e) { /* 降级 */ }
			}
			return node
		}

		/* **必须定义在模块级**（2026-11-05 修复白屏）：
		   设置页组件 BuxuSettingsPage / ChoiceCard 等都是
		   模块级函数，但原先 React2/h2 定义在 apply() 内部，
		   渲染时抛 ReferenceError: React2 is not defined → 设置页空白。
		   这里提到模块级，所有组件都能看到。 */
		const React2 = React
		const h2 = React2.createElement

		/* 头像相关工具（全部模块级，2026-11-05 从 apply 内提出）：
		   AvatarRow / BuxuSettingsPage 会引用这些，
		   留在 apply() 里会导致 ReferenceError → 设置页白屏。 */
		const AVATAR_KEY = (kind) => 'dsh-theme-buxu.avatar.' + kind

		/** Host 配置是头像的唯一事实源；旧 localStorage 只做一次性迁移，不能复活已清空头像。 */
		const AVATAR_DATA_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
		function validAvatarData(url) {
			return typeof url === 'string' && url.length <= 512 * 1024 && AVATAR_DATA_RE.test(url)
		}
		function readAvatar(kind) {
			const s = settingsValue()
			const field = kind === 'assistant' ? 'assistantAvatar' : 'userAvatar'
			const fromConfig = s[field]
			if (configStatus().status === 'ready' || typeof fromConfig === 'string') {
				return validAvatarData(fromConfig) ? fromConfig : null
			}
			try {
				const legacy = window.localStorage.getItem(AVATAR_KEY(kind))
				return validAvatarData(legacy) ? legacy : null
			} catch (e) { return null }
		}
		function clearLegacyAvatar(kind) {
			try { window.localStorage.removeItem(AVATAR_KEY(kind)) } catch (e) { /* 降级存储不可用时忽略 */ }
		}
		/* ---- 头像「最近使用」历史（2026-11-13）----
		   各自最多 3 张、只记上传过的自定义图；存 JSON 字符串（Host schema
		   assistantAvatarHistory / userAvatarHistory，default '[]'）。
		   去重：新图若已在历史里，先移除再 unshift，保证最新排最前。 */
		const AVATAR_HISTORY_MAX = 3
		function avatarHistoryField(kind) {
			return kind === 'assistant' ? 'assistantAvatarHistory' : 'userAvatarHistory'
		}
		function readAvatarHistory(kind) {
			try {
				const raw = settingsValue()[avatarHistoryField(kind)]
				if (typeof raw !== 'string' || !raw) return []
				const arr = JSON.parse(raw)
				if (!Array.isArray(arr)) return []
				return arr.filter((u) => validAvatarData(u)).slice(0, AVATAR_HISTORY_MAX)
			} catch (e) { return [] }
		}
		/** 计算加入一张自定义图后的历史（最多 3 张、去重、最新在前）。 */
		function avatarHistoryWith(kind, url) {
			if (!validAvatarData(url)) return null
			const next = [url].concat(readAvatarHistory(kind).filter((u) => u !== url))
				.slice(0, AVATAR_HISTORY_MAX)
			return JSON.stringify(next)
		}
		/** 头像与历史一次写入：避免两次 persistSettings 的代次竞态
		    （persistSettings 用 settingsOperationSeq 裁决，连续两次独立写会互相
		    supersede）。恢复默认 url='' 时只写头像字段，不动历史。 */
		function persistAvatar(kind, url) {
			const field = kind === 'assistant' ? 'assistantAvatar' : 'userAvatar'
			if (!configWritable()) return Promise.resolve({ ok: false, unavailable: true })
			const kv = { [field]: url || '' }
			const history = url ? avatarHistoryWith(kind, url) : null
			if (history !== null) kv[avatarHistoryField(kind)] = history
			return persistSettings(kv, 'avatar:' + kind).then((result) => {
				if (result.ok) clearLegacyAvatar(kind)
				return result
			})
		}

		/* 「恢复默认」= 配置字段清空 → readAvatar 返回 null → 这里显式写回内置图。
		   旧写法是 removeProperty 让 CSS !important 兜底（隐式层叠，时序/层叠一变就
		   可能不稳）；现在 CSS 与 JS 共用 BUILTIN_AVATAR_* 常量，回落是显式、可验证的。 */
				/** 当前配色 id：复用模块里已有的 activePaletteId（由 applyThemeTokens 维护），
		    取不到再回落到配置快照 —— 不要再造一个同名函数（会 SyntaxError 重复声明）。 */
		function currentPaletteId() {
					if (activePaletteId && PALETTES[activePaletteId]) return activePaletteId
					let pid = DEFAULT_PALETTE_ID
					try {
						const st = settingsValue()
						if (st && typeof st.palette === 'string' && PALETTES[st.palette]) pid = st.palette
					} catch (e) { /* 取不到设置时用默认 */ }
					return pid
				}
		/* 2026-12-22：内置用户头像不再按配色取图，统一为 BUILTIN_AVATAR_USER。
		   原 userAvatarForPalette() / AVATAR_BY_PALETTE（18 套配色各一张太阳镜笑脸）已移除。 */
		function builtinAvatar(kind) {
			return kind === 'assistant' ? BUILTIN_AVATAR_ASSISTANT : BUILTIN_AVATAR_USER
		}
		function builtinAvatarUrl(kind) {
			return 'data:image/png;base64,' + builtinAvatar(kind)
		}
		/* 2026-11-15 闪动修复（第四轮 · 真因）：
		   第二轮用 `getPropertyValue('background-image') !== cssValue` 判等，
		   但浏览器会把 `url("data:...")` 序列化成 `url(data:...)` 或规范化
		   data URL 中的字符 → 返回值与写入值**永不逐字相等** → 判等形同虚设。
		   用户自定义头像 data URL 达 23KB，每次 hover（官方 Tooltip 插节点 →
		   body observer 触发）都重写 23KB inline style → 反复解码/重绘 →
		   复制按钮闪。A/B 实证：有用户头像的闪、还没插头像的不闪。
		   修法：改用节点上的自有标记 data-buxu-avatar-applied 记录已应用的
		   指纹（kind + 长度 + 首尾片段），只在指纹变化时才写，彻底绕开
		   CSS 序列化差异；稳态零写入。 */
		const AVATAR_APPLIED_ATTR = 'data-buxu-avatar-applied'
		/** 32 位 FNV-1a 字符串哈希（头像指纹用）。 */
		function hashString(str) {
			let h = 0x811c9dc5
			for (let i = 0; i < str.length; i++) {
				h ^= str.charCodeAt(i)
				h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0
			}
			return h.toString(36)
		}
		function avatarFingerprint(kind, url) {
			/* 2026-11-23 性能修复：指纹改为「内容哈希」。
			   原先把 activePaletteId 拼进指纹，保证切配色必重写，
			   但粒度错了 —— 连**不随配色变**的助手头像也被全量重写。
			   2026-12-22 起用户内置头像也固定为一张、不随配色变，连用户头像都不必在切皮肤时重写；
			   节点上只有真的换了自定义图 / 恢复默认，指纹才会变。
			   改用内容哈希：内容相同必跳过、内容不同必重写。 */
			return kind + ':' + url.length + ':' + hashString(url)
		}
		function applyAvatarOverrides(onlyKind) {
			const kinds = onlyKind ? [onlyKind] : ['assistant', 'user']
			for (const kind of kinds) {
				const url = readAvatar(kind)
				const finalUrl = url || builtinAvatarUrl(kind)
				const cssValue = 'url("' + finalUrl + '")'
				const fp = avatarFingerprint(kind, finalUrl)
				const nodes = document.querySelectorAll('[data-tn-avatar="' + kind + '"]')
				for (const el of nodes) {
					try {
						if (el.getAttribute(AVATAR_APPLIED_ATTR) === fp) continue
						el.style.setProperty('background-image', cssValue, 'important')
						el.setAttribute(AVATAR_APPLIED_ATTR, fp)
					} catch (e) { /* 忽略 */ }
				}
			}
		}

		const AVATAR_MAX_FILE_BYTES = 8 * 1024 * 1024
		const AVATAR_MAX_PIXELS = 16 * 1024 * 1024
		const AVATAR_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
		/* ---- 2026-11-09 头像上传改为「先裁剪再保存」----
		   readAvatarSource：只做文件校验 + 解码，把原图 Image 交给裁剪器；
		   renderCroppedAvatar：确认后按用户拖动的偏移裁出 128×128 正方形 PNG。
		   存储的仍是 128×128 dataURL —— AVATAR_DATA 校验 / persistAvatar /
		   applyAvatarOverrides / config schema 全部不动，零新增字段。 */
		function readAvatarSource(file, done, token) {
			let finished = false
			let reader = null
			let img = null
			const finish = (image, error) => {
				if (finished) return
				finished = true
				try { if (reader) reader.onload = reader.onerror = null } catch (e) {}
				try { if (img) img.onload = img.onerror = null } catch (e) {}
				done(image, error, token)
			}
			try {
				if (!file || !AVATAR_MIME_TYPES.has(file.type)) {
					finish(null, '仅支持 PNG、JPEG、WebP 静态图片。')
					return
				}
				if (file.size <= 0 || file.size > AVATAR_MAX_FILE_BYTES) {
					finish(null, '图片需大于 0 且不超过 8 MB。')
					return
				}
				reader = new FileReader()
				reader.onload = () => {
					try {
						img = new Image()
						img.onload = () => {
							try {
								if (!(img.naturalWidth > 0 && img.naturalHeight > 0) || img.naturalWidth * img.naturalHeight > AVATAR_MAX_PIXELS) {
									finish(null, '图片尺寸无效或超过 1600 万像素。')
									return
								}
								finish(img, null)
							} catch (e) { finish(null, '图片解码失败，请换一张图片。') }
						}
						img.onerror = () => finish(null, '图片内容无法解码，请确认文件没有损坏。')
						img.src = String(reader.result)
					} catch (e) { finish(null, '图片读取失败，请重试。') }
				}
				reader.onerror = () => finish(null, '图片读取失败，请重试。')
				reader.readAsDataURL(file)
			} catch (e) { finish(null, '图片读取失败，请重试。') }
			return () => {
				try { if (reader && !finished && typeof reader.abort === 'function') reader.abort() } catch (e) {}
				finished = true
			}
		}

		/* 2026-11-09 加缩放：zoom 是相对 cover 的倍数，范围 [1, AVATAR_ZOOM_MAX]。
		   zoom=1 就是 cover（刚好铺满正方形）；>1 放大后仍保证 w/h >= S，
		   因此**任何缩放档都永不露白** —— 这是上一轮定下的硬约束，不因加缩放破坏。
		   预览与导出共用 avatarCropGeometry，避免两处算出不同结果。 */
		const AVATAR_ZOOM_MAX = 3
		function avatarCropGeometry(img, S, zoom) {
			const z = Math.min(AVATAR_ZOOM_MAX, Math.max(1, Number(zoom) || 1))
			const r = Math.max(S / img.naturalWidth, S / img.naturalHeight) * z
			const w = Math.max(S, Math.round(img.naturalWidth * r))
			const h = Math.max(S, Math.round(img.naturalHeight * r))
			return { w: w, h: h, minX: S - w, minY: S - h, zoom: z }
		}
		function clampAvatarOffset(off, geo) {
			return {
				x: Math.min(0, Math.max(geo.minX, off.x)),
				y: Math.min(0, Math.max(geo.minY, off.y))
			}
		}
		/** 任意锚点缩放：让视口内 (anchorU, anchorV) 比例处盯着同一块图片内容。
		    anchorU/V 取 0..1（0.5/0.5 = 中心，滑块用；鼠标位置 = 滚轮用）。
		    在【输出坐标系】(边长 S) 里推导：
		      锚点对应的图片绝对坐标 c = anchorU*S - off.x
		      缩放后该点应保持不动 → newOff = anchorU*S - c*(newW/oldW)
		                                = ax - (ax - off.x)*(newW/oldW)
		    最后按新几何钳制，保证不露白。 */
		function zoomAvatarAt(off, oldGeo, newGeo, anchorU, anchorV, S) {
			const ax = anchorU * S, ay = anchorV * S
			return clampAvatarOffset({
				x: ax - (ax - off.x) * (newGeo.w / oldGeo.w),
				y: ay - (ay - off.y) * (newGeo.h / oldGeo.h)
			}, newGeo)
		}

		/** 按当前偏移与缩放裁出 128×128 PNG；失败返回 null。 */
		function renderCroppedAvatar(img, off, zoom) {
			try {
				const S = 128
				const cv = document.createElement('canvas')
				cv.width = S
				cv.height = S
				const g = cv.getContext('2d')
				if (!g) return null
				const geo = avatarCropGeometry(img, S, zoom)
				const o = clampAvatarOffset(off, geo)
				g.clearRect(0, 0, S, S)
				g.drawImage(img, o.x, o.y, geo.w, geo.h)
				return cv.toDataURL('image/png')
			} catch (e) { return null }
		}

		/* ---- 2026-11-09 头像裁剪器（拖动 + 滑块/滚轮缩放 / cover 铺满 / 弹窗）----
		   用户选图后可拖动定位、用滑块或鼠标滚轮放大缩小（1~3 倍，最小 = cover），
		   滚轮以鼠标位置为锚。确认才导出 128×128 PNG 写入 config。
		   任何缩放档都保证 w/h >= S，正方形永远铺满、不会留白。
		   偏移钳制在 [S-w, 0] / [S-h, 0]。纯插件自有 UI，不碰官方 DOM/几何契约。 */
		const AVATAR_CROP_VIEW = 240   // 弹窗里视口的显示边长（视觉放大便于拖动）
		const AVATAR_CROP_OUT = 128    // 导出的正方形边长（与既有存储一致）
		function AvatarCropper(props) {
			const img = props.image
			const [offset, setOffset] = React2.useState({ x: 0, y: 0 })
			const [zoom, setZoom] = React2.useState(1)
			const dragRef = React2.useRef(null)
			const canvasRef = React2.useRef(null)
			const viewportRef = React2.useRef(null)
			/* 原生 wheel 监听在挂载时注册，闭包会拿到旧 state；用 ref 镜像最新值 */
			const stateRef = React2.useRef({ offset: { x: 0, y: 0 }, zoom: 1 })
			/* 几何按「输出尺寸」算，绘制时再等比放大到显示尺寸；zoom 参与 w/h */
			const geo = avatarCropGeometry(img, AVATAR_CROP_OUT, zoom)
			stateRef.current = { offset: offset, zoom: zoom }
			const scale = AVATAR_CROP_VIEW / AVATAR_CROP_OUT
			const drawW = geo.w * scale, drawH = geo.h * scale

			/* 初始居中：cover 后把多出的部分两边均分。
			   offset 是【输出尺寸】坐标系（128），必须用 geo.minX/Y；
			   若误用显示尺寸（240）的偏移量，宽图初始会偏到边界。
			   只在换图时重置，缩放引起的几何变化由 onZoom 单独处理。 */
			React2.useEffect(() => {
				setZoom(1)
				const g = avatarCropGeometry(img, AVATAR_CROP_OUT, 1)
				const o = { x: g.minX / 2, y: g.minY / 2 }
				setOffset(o)
				stateRef.current = { offset: o, zoom: 1 }
			}, [img])

			/* offset / zoom 变化都重绘 canvas（显示尺寸），与导出的 128 版同源 */
			React2.useEffect(() => {
				const cv = canvasRef.current
				if (!cv) return
				try {
					const g = cv.getContext('2d')
					if (!g) return
					g.clearRect(0, 0, AVATAR_CROP_VIEW, AVATAR_CROP_VIEW)
					g.drawImage(img, offset.x * scale, offset.y * scale, drawW, drawH)
				} catch (e) { /* 画布不可用时忽略预览，导出仍可用 */ }
			}, [offset.x, offset.y, zoom])

			const onDown = (e) => {
				try { e.currentTarget.setPointerCapture(e.pointerId) } catch (err) {}
				dragRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y }
			}
			const onMove = (e) => {
				const d = dragRef.current
				if (!d) return
				/* 显示坐标 → 输出坐标（除以 scale）；geo 已含当前 zoom */
				const nx = d.ox + (e.clientX - d.px) / scale
				const ny = d.oy + (e.clientY - d.py) / scale
				setOffset({
					x: Math.min(0, Math.max(geo.minX, nx)),
					y: Math.min(0, Math.max(geo.minY, ny))
				})
			}
			const onUp = () => { dragRef.current = null }

			/* 统一缩放入口：anchorU/V 为锚点比例（滑块用中心 0.5，滚轮用鼠标位置）。 */
			const applyZoom = (next, anchorU, anchorV) => {
				const cur = stateRef.current
				const oldGeo = avatarCropGeometry(img, AVATAR_CROP_OUT, cur.zoom)
				const newGeo = avatarCropGeometry(img, AVATAR_CROP_OUT, next)
				if (newGeo.zoom === cur.zoom) return
				const no = zoomAvatarAt(cur.offset, oldGeo, newGeo, anchorU, anchorV, AVATAR_CROP_OUT)
				stateRef.current = { offset: no, zoom: newGeo.zoom }
				setOffset(no)
				setZoom(newGeo.zoom)
			}
			/* 滑块：中心锚 */
			const onZoom = (e) => applyZoom(Number(e.target.value), 0.5, 0.5)

			/* 鼠标滚轮：以指针位置为锚放大缩小。
			   React 的 onWheel 在 React 17+ 是被动监听，preventDefault 无效，
			   必须用原生 addEventListener(passive:false) 才能阻止背景页面滚动。 */
			React2.useEffect(() => {
				const vp = viewportRef.current
				if (!vp || typeof vp.addEventListener !== 'function') return
				/* 2026-11-09 丝滑度修复：旧版固定 ±0.12 忽略滚轮幅度，
				   鼠标一格(deltaY≈100) 与触屏板轻扫(deltaY≈3) 跳同样多 → 顿挫。
				   改为：① deltaMode 归一到像素 ② 按量取指数(乘法而非加法)，
				   任意倍率下每单位滚动的相对变化一致 ③ 小 delta 累积，触屏板也连续。 */
				let wheelAcc = 0
				const onWheel = (e) => {
					if (e && typeof e.preventDefault === 'function') e.preventDefault()
					const rect = vp.getBoundingClientRect()
					const u = rect.width ? (e.clientX - rect.left) / rect.width : 0.5
					const v = rect.height ? (e.clientY - rect.top) / rect.height : 0.5
					const au = Math.min(1, Math.max(0, u)), av = Math.min(1, Math.max(0, v))
					let dy = Number(e.deltaY) || 0
					/* deltaMode: 0=像素 1=行(≈16px) 2=页(≈视口高) */
					const mode = Number(e.deltaMode) || 0
					if (mode === 1) dy *= 16
					else if (mode === 2) dy *= rect.height || 240
					/* 累积微小增量：触屏板轻扫也逐帧响应，不丢帧 */
					wheelAcc += dy
					if (Math.abs(wheelAcc) < 1) return
					const total = wheelAcc
					wheelAcc = 0
					/* 指数缩放：120px ≈ ×1.15（向上滚放大）。
					   乘法保证 zoom=1 与 zoom=3 时每格相对变化一致。 */
					const factor = Math.exp(-total / 800)
					const cur = stateRef.current
					applyZoom(cur.zoom * factor, au, av)
				}
				try { vp.addEventListener('wheel', onWheel, { passive: false }) } catch (err) { return }
				return () => { try { vp.removeEventListener('wheel', onWheel) } catch (err) {} }
			}, [img])

			/* practices.md:35「keep the behavior that users rely on, such as Modal
			   focus and Escape handling」。与插件其他弹窗（换肤 / A2 浮层）同模式：
			   原生 keydown 挂 Esc、打开时把焦点移进对话框、卸载时归还给触发元素。 */
			const cardRef = React2.useRef(null)
			React2.useEffect(() => {
				const previous = (typeof document !== 'undefined' && document.activeElement) || null
				const onKey = (e) => { if (e && e.key === 'Escape') props.onCancel() }
				try { document.addEventListener('keydown', onKey) } catch (err) {}
				try {
					if (cardRef.current && typeof cardRef.current.focus === 'function') cardRef.current.focus()
				} catch (err) {}
				return () => {
					try { document.removeEventListener('keydown', onKey) } catch (err) {}
					try { if (previous && typeof previous.focus === 'function') previous.focus() } catch (err) {}
				}
			}, [])

			const confirm = () => {
				const url = renderCroppedAvatar(img, offset, zoom)
				if (!url || !validAvatarData(url)) { props.onError('图片裁剪失败，请重试。'); return }
				props.onConfirm(url)
			}

			const overlay = {
				position: 'fixed', inset: 0, zIndex: 1200,
				background: 'rgba(0,0,0,0.6)',
				display: 'flex', alignItems: 'center', justifyContent: 'center',
				padding: '16px', boxSizing: 'border-box'
			}
			const card = {
				background: 'var(--dsw-alias-bg-layer-2)',
				border: '1px solid var(--dsw-alias-border-l2)',
				borderRadius: '12px', padding: '18px',
				boxShadow: '0 16px 48px rgba(0,0,0,0.5)',
				display: 'flex', flexDirection: 'column', gap: '14px',
				alignItems: 'center', maxWidth: '100%'
			}
			const viewport = {
				width: AVATAR_CROP_VIEW + 'px', height: AVATAR_CROP_VIEW + 'px',
				position: 'relative', overflow: 'hidden',
				borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l2)',
				background: 'var(--dsw-alias-bg-layer-1)',
				cursor: 'grab', touchAction: 'none', flex: 'none'
			}
			const btn = {
				font: 'inherit', fontSize: '12px', padding: '6px 16px',
				borderRadius: '6px', cursor: 'pointer',
				border: '1px solid var(--dsw-alias-border-l2)',
				background: 'var(--dsw-alias-interactive-bg-hover)',
				color: 'var(--dsw-alias-label-primary)'
			}
			const btnPrimary = Object.assign({}, btn, {
				background: 'var(--buxu-user-accent)', color: '#FFFFFF', border: 'none'
			})

			return toBodyPortal(
				h2('div', { style: overlay, onPointerDown: (e) => { if (e.target === e.currentTarget) props.onCancel() } },
					h2('div', { style: card, role: 'dialog', 'aria-modal': 'true', 'aria-label': '调整头像', ref: cardRef, tabIndex: -1 },
						h2('div', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, '调整头像'),
						h2('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, '拖动图片定位；鼠标滚轮以指针处为中心缩放，也可用下方滑块调整'),
						h2('div', { style: viewport, ref: viewportRef,
							onPointerDown: onDown, onPointerMove: onMove,
							onPointerUp: onUp, onPointerCancel: onUp },
							h2('canvas', { ref: canvasRef, width: AVATAR_CROP_VIEW, height: AVATAR_CROP_VIEW,
								style: { display: 'block', width: '100%', height: '100%' } })
						),
						/* 缩放滑块：1 = 刚好铺满(cover)，3 = 放大 3 倍 */
						h2('label', { style: { display: 'flex', alignItems: 'center', gap: '10px', width: '100%', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } },
							h2('span', { style: { flex: 'none', width: '28px' } }, '缩放'),
							h2('input', {
								type: 'range', min: 1, max: AVATAR_ZOOM_MAX, step: 0.05, value: zoom,
								onChange: onZoom,
								'aria-label': '头像缩放',
								style: { flex: '1', accentColor: 'var(--buxu-user-accent)' }
							}),
							h2('span', { style: { flex: 'none', width: '34px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, zoom.toFixed(1) + '×')
						),
						h2('div', { style: { display: 'flex', gap: '10px' } },
							h2('button', { type: 'button', onClick: props.onCancel, style: btn }, '取消'),
							h2('button', { type: 'button', onClick: confirm, style: btnPrimary }, '使用这张')
						)
					)
				)
			)
		}

		function AvatarRow(props) {
			const kind = props.kind
			const label = kind === 'assistant' ? '助手头像' : '我的头像'
			const [custom, setCustom] = React2.useState(readAvatar(kind))
			const [avatarError, setAvatarError] = React2.useState(null)
			const [avatarBusy, setAvatarBusy] = React2.useState(false)
			/* 待裁剪的原图 Image（非 dataURL）：选完文件先弹裁剪器，确认才保存 */
			const [cropImage, setCropImage] = React2.useState(null)
			/* 历史缩略图随设置变化即时刷新（上传新图后要立刻出现）。 */
			const [history, setHistory] = React2.useState(() => readAvatarHistory(kind))
			const inputRef = React2.useRef(null)
			const operationRef = React2.useRef(0)
			const cancelRef = React2.useRef(null)
			React2.useEffect(() => {
				/* 一次订阅同时刷新当前头像与历史，避免两个 effect 重复挂载。 */
				const unsubscribe = subscribeSettings(() => {
					setCustom(readAvatar(kind))
					setHistory(readAvatarHistory(kind))
				})
				return () => {
					operationRef.current++
					if (typeof cancelRef.current === 'function') cancelRef.current()
					unsubscribe()
				}
			}, [kind])

			const pick = () => {
				if (inputRef.current) inputRef.current.click()
			}
			/* 图片处理与保存分离：预览要等 Host 接受后才替换，失败不伪装成功。 */
			const onFile = (e) => {
				const f = e.target.files && e.target.files[0]
				if (!f) return
				const token = ++operationRef.current
				setAvatarError(null)
				setAvatarBusy(true)
				/* 2026-11-09：先解码原图交给裁剪器，不再自动 contain 居中压缩。 */
				cancelRef.current = readAvatarSource(f, (image, error, requestToken) => {
					if (requestToken !== operationRef.current) return
					setAvatarBusy(false)
					if (error || !image) {
						setAvatarError(error || '图片处理失败，请重试。')
						return
					}
					setCropImage(image)
				}, token)
				e.target.value = ''
			}
			/* 裁剪确认：拿到 128×128 PNG 后才写 config（沿用原有保存链路）。 */
			const onCropConfirm = (url) => {
				const token = ++operationRef.current
				setCropImage(null)
				setAvatarBusy(true)
				persistAvatar(kind, url).then((result) => {
					if (operationRef.current !== token) return
					setAvatarBusy(false)
					if (!result.ok) {
						setAvatarError('头像未能保存，原有头像已保留。请检查配置服务后重试。')
						return
					}
					setCustom(url)
					applyAvatarOverrides()
				}).catch(() => {
					if (operationRef.current !== token) return
					setAvatarBusy(false)
					setAvatarError('头像保存失败，原有头像已保留，请重试。')
				})
			}
			/* 点历史缩略图：直接保存为当前头像，不弹裁剪器。 */
			const onPickHistory = (url) => {
				if (avatarBusy || !validAvatarData(url) || url === custom) return
				const token = ++operationRef.current
				setAvatarError(null)
				setAvatarBusy(true)
				persistAvatar(kind, url).then((result) => {
					if (operationRef.current !== token) return
					setAvatarBusy(false)
					if (!result.ok) { setAvatarError('头像未能切换，请重试。'); return }
					setCustom(url)
					applyAvatarOverrides()
				}).catch(() => {
					if (operationRef.current !== token) return
					setAvatarBusy(false)
					setAvatarError('头像切换失败，请重试。')
				})
			}
			const onCropCancel = () => {
				operationRef.current++
				setCropImage(null)
				setAvatarBusy(false)
			}
			const reset = () => {
				operationRef.current++
				setAvatarError(null)
				setAvatarBusy(true)
				persistAvatar(kind, '').then((result) => {
					setAvatarBusy(false)
					if (!result.ok) {
						setAvatarError('未能恢复默认头像，原有自定义头像已保留，请重试。')
						return
					}
					setCustom(null)
					applyAvatarOverrides()
				}).catch(() => {
					setAvatarBusy(false)
					setAvatarError('恢复默认头像失败，请重试。')
				})
			}

			const box = {
				display: 'flex',
				alignItems: 'center',
				gap: '12px',
				padding: '12px 0'
			}
			/* 默认态预览直接显示内置图：与 applyAvatarOverrides 的回落目标同一份数据，
			   让用户能一眼确认「恢复默认会回到哪张」，而不是一个灰底「默认」方块。
			   2026-11-12 加固：BUILTIN_AVATAR_* 已提取成模块级常量。 */
			const previewUrl = custom ? custom : builtinAvatarUrl(kind)
			const preview = {
				backgroundSize: 'contain',
				backgroundPosition: 'center',
				backgroundRepeat: 'no-repeat',
				flex: 'none',
				border: '1px solid var(--dsw-alias-border-l2)',
				backgroundColor: 'var(--dsw-alias-bg-layer-2)',
				backgroundImage: 'url("' + previewUrl + '")'
			}
			const btn = {
				font: 'inherit',
				fontSize: '12px',
				padding: '5px 12px',
				borderRadius: '6px',
				cursor: 'pointer',
				border: '1px solid var(--dsw-alias-border-l2)',
				background: 'var(--dsw-alias-interactive-bg-hover)',
				color: 'var(--dsw-alias-label-primary)'
			}
			const btnGhost = Object.assign({}, btn, { background: 'transparent' })

			return h2(
				'div',
				{ style: box },
				h2('span', { style: preview,
					'data-buxu-avatar-preview': custom ? 'custom' : 'builtin',
					'aria-hidden': 'true' }),
				h2(
					'div',
					{ style: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '0' } },
					h2('span', { style: { fontSize: '13px', fontWeight: 500 } }, label),
					h2(
						'div',
						{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
						h2('button', { type: 'button', onClick: pick, disabled: avatarBusy, style: btn }, avatarBusy ? '处理中…' : (custom ? '更换图片' : '上传图片')),
						custom ? h2('button', { type: 'button', onClick: reset, disabled: avatarBusy, style: btnGhost }, '恢复默认') : null,
						/* 最近使用：最多 3 张，点一下直接换；当前选中的带高亮描边。
						   与官方「小标不喧宾夺主」同调：小方块、低对比边框、无发光。 */
						history.length ? h2('span', {
							'data-buxu-avatar-history': kind,
							style: { display: 'inline-flex', gap: '6px', marginLeft: '4px' }
						}, history.map((u) => h2('button', {
							type: 'button', key: u.slice(-24),
							'data-buxu-avatar-history-item': '1',
							'data-buxu-avatar-history-active': u === custom ? '1' : '0',
							title: '使用这张头像',
							'aria-label': '使用这张头像',
							disabled: avatarBusy,
							onClick: () => onPickHistory(u),
							style: {
								width: '26px', height: '26px', flex: 'none', padding: '0',
								/* 2026-11-18：原来用 var(--dsw-alias-state-business-primary)，
								   那是**官方品牌蓝**，不跟随用户配色 —— 各配色下
								   这个选中框永远是蓝的，与主题脱节。
								   改走插件自己的强调色变量（随配色切换）。 */
								border: u === custom ? '2px solid var(--buxu-user-accent)' : '1px solid var(--dsw-alias-border-l2)',
								borderRadius: '6px', cursor: 'pointer',
								backgroundImage: 'url("' + u + '")',
								backgroundSize: 'cover', backgroundPosition: 'center',
								backgroundRepeat: 'no-repeat', opacity: avatarBusy ? 0.5 : 1
							}
						}))) : null
					),
					avatarError ? h2('div', { role: 'alert', style: { color: 'var(--dsw-alias-state-warn-label, #FF8A30)', fontSize: '11px', lineHeight: '1.5' } }, avatarError) : null
				),
				h2('input', {
					ref: inputRef,
					type: 'file',
					accept: 'image/png,image/jpeg,image/webp',
					onChange: onFile,
					style: { display: 'none' }
				}),
				cropImage ? h2(AvatarCropper, {
					image: cropImage,
					onConfirm: onCropConfirm,
					onCancel: onCropCancel,
					onError: (msg) => setAvatarError(msg)
				}) : null
			)
		}

		/* 主题标识徽标：显示当前主题名，配色跟随主题 token。
		   文案从根属性实时解析（不依赖闭包时序）：applyThemeTokens
		   已先写 data-dsh-theme-buxu='dark|light'，此处据此查注册表。
		   注册表缺项时兜底深色名，保证重载边界也不空。 */
		/* 当前生效的色板 id —— 由 applyThemeTokens 写入，徽标读它显示名字。 */
		let activePaletteId = null

		/**
		 * 当前配色以**配置快照为准**，activePaletteId 只作兜底。
		 * 这样无论是弹窗 switchPalette、设置页 patch，还是 configForms 外部同步
		 * （另一个会话改了设置），徽标文案与衣服填充色都能一致；
		 * 若只信 activePaletteId，配置被外部改写而未走 applyThemeTokens 时
		 * 徽标会滞后（_qa_tshirt.cjs 实测暴露）。
		 */
		function currentPalette() {
			const cfg = settingsValue()
			const fromCfg = hasPalette(cfg.palette) ? PALETTES[cfg.palette] : null
			if (fromCfg) return fromCfg
			return (activePaletteId && hasPalette(activePaletteId) ? PALETTES[activePaletteId] : null) || PALETTES[DEFAULT_PALETTE_ID]
		}


		/* 徽标需要随「换配色」立即改文字和色块，但 applyThemeTokens 只写 CSS/根属性，
		   不会触发 React 重渲染。这里做一个极小的外部订阅：applyThemeTokens 末尾
		   emit，ThemeBadge 用 useSyncExternalStore/useEffect 订阅后 setState。
		   不引入状态库，也不改设置页那条 configForms 订阅链路。 */
		const BADGE_LISTENERS = new Set()
		function badgeEmit() {
			for (const fn of BADGE_LISTENERS) {
				try { fn() } catch (e) { /* 单个订阅者异常不影响其他 */ }
			}
		}
		function badgeSubscribe(fn) {
			BADGE_LISTENERS.add(fn)
			return () => BADGE_LISTENERS.delete(fn)
		}

		/* **换肤弹窗开关提升到模块级**（2026-11-08 修复「点选一张皮肤后弹窗自己关了」）：
		   switchPalette 会经 applyThemeTokens → applyColorMode 改 body 的深浅属性，
		   官方 header 可能整棵重挂载，conversation.session.header.utilities 里注册的
		   ThemeBadge 随之卸载重建；组件内 useState 的 open / rect 会丢，表现就是
		   「点了一张卡片，弹窗没了」。模块级变量不随组件生命周期消失，重挂后
		   ThemeBadge 用它们作 useState 初值，弹窗继续开着、锚点也不丢。
		   这里只做状态保持，不改变「点选不关闭」本身的语义：PaletteOption.onPick
		   从第一版起就只调用 switchPalette，从不调用 onClose。 */
		let BADGE_OPEN = false
		let BADGE_RECT = null

		/* ================================================================
		 * 换肤弹窗（2026-11-05 新增）
		 *
		 * 需求（用户确认）：点顶栏当前配色名文字，在它下方弹出
		 * 固定 260×320 的浮层，里面是配色缩略图列表，点一张立即换肤，
		 * 超出可滚动 —— 这样今后配色加到十几套也不会一下铺开影响美观。
		 *
		 * 为什么独立实现而不跳设置页：设置页是整页表单，换肤是高频轻量
		 * 操作，不该让用户离开当前会话再回来。
		 *
		 * 结构（第四版）：ThemeBadge 是触发器（色块 + 名称 + 箭头），
		 * 弹窗经 ReactDOM.createPortal 挂到 document.body，用 position:fixed
		 * 按徽标 rect 定位。这样彻底绕开 header utilities 工具行的
		 * overflow / max-height:28px / z-index 层叠困住 —— 之前的 absolute
		 * 版本在这些祖先里会被裁掉，正是用户「按钮没做」的另一半原因。
		 * ================================================================ */

		/** 唯一的快照合并规则：有明确用户覆盖才覆盖本地；非法/缺失字段回退已确认值。 */
		function settingsFromSnapshot(snapshot, fallback) {
			if (!snapshot || snapshot.status !== 'ready') return Object.assign({}, fallback)
			const local = fallback && typeof fallback === 'object' ? fallback : settingsValue()
			const value = snapshot.value && typeof snapshot.value === 'object' ? snapshot.value : {}
			try { syncCustomPalettes(value.customPalettes) } catch (e) { /* 忽略 */ }
			const merged = Object.assign({}, DEFAULTS_FOR_UI(), value)
			const backup = readPaletteBackup()
			const hasUserPalette = snapshot.user && hasPalette(snapshot.user.palette)
			const hasBasePalette = snapshot.base && hasPalette(snapshot.base.palette)
			if (hasPalette(local.palette) && !hasUserPalette && !hasBasePalette && !hasPalette(value.palette)) {
				merged.palette = local.palette
			} else if (!hasUserPalette && !hasBasePalette && !hasPalette(value.palette) && hasPalette(backup)) {
				merged.palette = backup
			} else if (!hasPalette(merged.palette)) {
				merged.palette = hasPalette(local.palette) ? local.palette : (backup || DEFAULT_PALETTE_ID)
			}
			return merged
		}
		/** 未完成事务的旧订阅不能覆盖新输入；空闲时采用同一份权威快照。 */
		function settingsFromSubscription(snapshot) {
			if (configStatus().pending) return Object.assign({}, settingsValue())
			return settingsFromSnapshot(snapshot, settingsValue())
		}

		/** 单次设置写入：只有最新操作可以处理完成回调，失败回读权威快照。 */
		async function persistSettings(kv, source) {
			const seq = ++settingsOperationSeq
			const previous = Object.assign({}, settingsValue())
			const next = Object.assign({}, previous, kv)
			applySettings(next, source || 'settings:optimistic')
			buxuFormStatus = Object.assign({}, configStatus(), {
				pending: true, pendingOperation: seq, pendingKeys: Object.keys(kv), error: null
			})
			notifySettingsListeners()
			if (!configWritable()) {
				buxuFormStatus = Object.assign({}, configStatus(), {
					pending: false,
					error: 'Host 配置未连接或为只读，当前仅作临时预览，重启后可能不会保留。'
				})
				notifySettingsListeners()
				return { ok: false, unavailable: true, value: next }
			}
			try {
				const entries = Object.entries(kv)
				let results = []
				if (entries.length > 1 && typeof buxuForm.mutate === 'function') {
					const accepted = await Promise.resolve(buxuForm.mutate(entries.map(([field, value]) => ({
						op: 'set', path: [field], value
					}))))
					results = entries.map(([field]) => ({ field, accepted: accepted !== false }))
				} else {
					for (const [field, value] of entries) {
						const accepted = await Promise.resolve(buxuForm.set(field, value))
						results.push({ field, accepted: accepted !== false })
					}
				}
				const rejected = results.filter((r) => !r.accepted).map((r) => r.field)
				if (seq !== settingsOperationSeq) return { ok: false, superseded: true, value: settingsValue() }
				const latest = readFormSnapshot()
				const latestValue = latest && latest.value && typeof latest.value === 'object' ? latest.value : {}
				/* Host 的写队列可能在一个 Promise resolve 后才发布快照；
				   不能用最后一条 set 的返回值代表整组已经可见。 */
				const mismatched = entries.filter(([field, value]) =>
					!Object.is(latestValue[field], value) &&
					!(Array.isArray(value) && JSON.stringify(latestValue[field]) === JSON.stringify(value))
				).map(([field]) => field)
				const failed = [...new Set(rejected.concat(mismatched))]
				const accepted = latest && latest.status === 'ready' && latest.writable === true && failed.length === 0
				applySettings(accepted
					? settingsFromSnapshot(latest, next)
					: settingsFromSnapshot(latest, previous), accepted ? 'settings:accepted-snapshot' : 'settings:rollback')
				buxuFormStatus = Object.assign({}, configStatus(), {
					pending: false,
					error: failed.length ? '以下设置未能保存：' + failed.join('、') + '。已恢复 Host 最近确认的值，请重试。' : null,
					lastSavedAt: accepted ? Date.now() : configStatus().lastSavedAt
				})
				notifySettingsListeners()
				return { ok: accepted, failed, value: settingsValue() }
			} catch (error) {
				if (seq !== settingsOperationSeq) return { ok: false, superseded: true, value: settingsValue() }
				const latest = readFormSnapshot()
				applySettings(settingsFromSnapshot(latest, previous), 'settings:rollback')
				buxuFormStatus = Object.assign({}, configStatus(), {
					pending: false,
					error: '设置保存失败：' + (error && error.message ? error.message : String(error)) + '。已恢复 Host 最近确认的值，请重试。'
				})
				notifySettingsListeners()
				return { ok: false, error, value: settingsValue() }
			}
		}

		/** 模块级换肤入口：预览与 Host 写入使用同一事务，旧请求不覆盖新选择。
		    2026-11-21：接入 applyLocalVisualPatch —— Host 半未重载（schema 只有
		    旧配色 id）时点曜黑 / 栗木也能立即看到，不再「点了没反应」。

		    **2026-11-26 修复「变色过程中卡住 / 跳变」**：
		    这里原本同时调 persistSettings（内部先做乐观预览 → 重绘一次，
		    随后 Host 回读 → 订阅再重绘一次）和 applyLocalVisualPatch
		    （第三次重绘）。一次点击触发 3 次整树重算，中间态还会被绘制出来，
		    肉眼看到的就是「颜色变一半停住，然后突然跳到新色」。
		    现在：
		      · 本地预览只做一次（applyLocalVisualPatch），立刻上色；
		      · persistSettings 的乐观预览阶段跳过重绘（它算出来的 CSS
		        与刚才本地预览完全一致），只在 Host 回读后按需重绘。
		    最终一次点击 = 1 次上色（+ 回读后的一次内容判等，通常判等命中 → 0 写入）。 */
		let localPreviewStamp = 0
		/**
		 * 换配色时「强调色 / 推理条要不要跟着换」的统一判定（2026-12-05）。
		 *
		 * 原实现有两条互不一致的换配色路径：
		 *   · 设置页 ChoiceCard（onSelect）→ 写 palette + accent + effortGradient
		 *   · 头部徽标弹窗 switchPalette → **只写 palette**
		 * 于是从弹窗换配色后，accent 留着上一套的值；再被 accentOwnedByUser 的
		 * 「非默认橙 = 用户设过」推断一锁，就永久停在错配状态。
		 * 用户当前配置正是这个状态：palette=ricepaper + accent=#A5ADB6（石墨的强调色）。
		 *
		 * 现在两条路径都走这个函数，保证行为一致。
		 *
		 * @param {string} id 目标配色 id
		 * @param {object} s 当前配置快照
		 * @returns {object} 要 patch 的字段（只含需要改的）
		 */
		function paletteSwitchPatch(id, s) {
			const kv = { palette: id }
			const np = PALETTES[id]
			if (!np) return kv
			/* 只信显式标记 accentUserSet / effortUserSet（2026-12-05）：
			   不再用「值 ≠ 默认橙」推断 —— 那个推断与「恢复跟随配色」按钮自锁
			   （按钮把标记置 false、值却仍是非默认橙 → 推断立刻又判成用户设过）。 */
			/* 2026-12-07：强调色永远跟配色，不再看 accentUserSet */
			if (typeof np.accent === 'string') kv.accent = np.accent
			if (s && s.effortUserSet !== true && typeof np.effort === 'string') kv.effortGradient = np.effort
			return kv
		}
		function switchPalette(id) {
			if (!hasPalette(id)) return
			const kv = paletteSwitchPatch(id, settingsValue())
			/* 先本地立即上色（用户点下去就变），再走 Host 持久化。 */
			applyLocalVisualPatch(kv)
			localPreviewStamp = Date.now()
			persistSettings(kv, 'switchPalette:' + id).catch(() => {})
		}

		/**
		 * 弹窗网格几何（第八版 · 竖排卡片 + 4 列）。
		 * **2026-12-07 用户要求**：4 套配色一横排排完，且说明文字放在缩略图下方。
		 * 第七版试过横向卡（缩略图在左、文案在右，单卡 190×76），4 张并排要
		 * 814px —— 用户反馈「太宽了」，且「浅色 · 原生布局」被截断成「原生…」。
		 *
		 * 现在回到竖排（缩略图在上、名称与深浅在下），但列数上限放到 4：
		 *   4 套并排 = 152×4 + 10×3 + 24 = 662px（比横向版窄 152px）
		 *   单卡 152×138，文字占满卡宽 152px，不再被截断。
		 *
		 * 列数仍按可用宽度自适应（窄窗口自动降列），不硬撑。
		 */
		const POP = {
			/* 2026-12-17 紧凑重设计：无副标题单行卡 + 按「最大分组」定列数。
			   旧版固定 6 列（866px），只有 3 张深色卡时右侧空一大片，且高度按
			   ids 总数行数估算、没把组标题行算对 → 「浅色（4）」被裁掉。
			   新尺寸：112×74，色块 46 + 名称 15 + 上下 4/4 + 边框。
			   列数 = min(可用宽能放下的列, 最大分组数量, 6)。 */
			CARD_W: 112,
			/* 76 = 内容 65（色块 46 + gap 4 + 名称 15）+ padding 4×2 + 边框 1×2 + 1 余量；
			   74 时内容区只有 64 → overflow:hidden 会裁掉名称底部 1px。 */
			CARD_H: 76,
			SWATCH_H: 46,      // 卡片内色块高度（与旧 compact 46 对齐）
			GAP: 6,            // 卡片/组标题间距
			PAD: 8,            // 列表内边距
			HEAD_H: 34,        // 标题栏高度
			GROUP_H: 18,       // 组标题行高
			MAX_COLS: 6,
			MAX_PANEL_RATIO: 0.72
		}

		/**
		 * 配色色块（2026-12-14 重做：缩略图 → 纯色块）。
		 *
		 * 用户反馈「这些能否改成色块的方式，感觉会更干净、直观、整洁」。
		 * 原方案是每张卡拉一张完整界面缩略图（SVG 线框），
		 * 多套并排时每张都有侧栏/正文/输入卡的细小线条 —— 信息量大但**噪音也大**，
		 * 真正要比较的「底色 / 侧栏色 / 强调色」反而被淹没。
		 *
		 * 参考同类做法：omnigent 与 subwave 的调色板选择器都只抽 4 个代表色
		 * （--bg / --ink / --accent / --overlay）做成 swatch，不画界面；
		 * 因为「选配色」本质是选一组颜色关系，不是选功能布局。
		 * 本主题 16 套的 layout 全是 plain（见 PALETTES），缩略图里布局差异
		 * 本来就为零 —— 也就是说那张线框图**没有传递任何额外信息**。
		 *
		 * **2026-12-14 第二轮重做：三段色条 → 双色对撞。**
		 *
		 * 第一版用了 bg1 / sidebar / accent 三段色条，用户反馈
		 * 「不够直观，还有大片的黑白，用户不够明确」—— 问题出在取色：
		 * 本主题 16 套里 bg1 与 sidebar 本来就只差一档
		 * （石墨 #161616 / #2B2B2B、藏青 #0C1220 / #111828…），
		 * 两段并排看起来是**同一块深色**，于是整张卡 75% 是灰黑，
		 * 只有 25% 的强调色有辨识度 —— 确实「大片黑白」。
		 *
		 * 参考用户提供的一组「经典撞色」海报：每张只用两个高饱和色，
		 * 斜切成两半，对撞关系一眼可见。这提示了更本质的一点 ——
		 * **配色卡要传递的是「这套配色最高饱和的那一处是什么颜色」**，
		 * 而不是精确复刻界面面积。
		 *
		 * 新方案：**双色对撞**。
		 *   左下半 = accent（高饱和，主导辨识）
		 *   右上半 = bg1（这套配色的底）
		 *   分界是一条 62° 斜线（右下 → 左上），两个色块各占约一半。
		 * 16 套里 accent 覆盖蓝/青/橙/紫/绿/品红/薄荷等不同色相
		 * （2026-12-12 已调成鲜艳版），排成网格后是一组明确的色卡。
		 * 实测 16 套的 bg1 与 accent 对比度 3.20:1 ~ 7.97:1，撞色关系全部成立。
		 *
		 * 实现说明：用 CSS `clip-path` 在单个 div 上切出斜边，
		 * 不引入 SVG（16 张卡 × SVG 会让换肤弹窗的节点数翻倍，
		 * 而这个弹窗每次换肤会重渲染 4~5 次，见下方 memo 注释）。
		 *
		 * 2026-12-14 第三轮：叠加「纸感」材质（借鉴 Quiet Power 壁纸）。
		 *
		 * 用户又给了一组参考图（AURORA / QUIET POWER 莫兰迪壁纸），问
		 * 「这种配色能做出来吗，灰色比较有质感的」。观察那组图的共性：
		 * 质感不是来自颜色本身，而是三件事叠出来的：
		 *   ① 极细的纸纹噪点（feTurbulence，透明度 ~5%）
		 *   ② 一道 148° 的柔光（左上微亮 → 右下压暗，模拟纸张受光）
		 *   ③ 大圆角 + 阴影（卡片浮起感）
		 * 颜色反而很朴素：炭灰 #2F2F2F、芥末黄 #D4A43A、藏青 #233447。
		 *
		 * 实测（190×120 与 132×46 两档对比）：纸纹在大尺寸下清晰，
		 * 132×46 下仍能看出「不是死板纯色」，与无纹理的对照卡肉眼可分。
		 * 所以在本方案上叠加这两层，**不动已经成立的双色对撞结构**
		 * —— 对撞负责「直观」，纹理负责「质感」，两者不冲突。
		 *
		 * 继续用 CSS 伪元素，不引入 SVG 节点：纸纹走 background-image 的
		 * 内联 data URI，柔光走 linear-gradient，都只增加 2 个伪元素。
		 */
		function PaletteSwatch({ id, active, colors, size }) {
			const c = colors || {}
			const bg = c.bg1 || '#888888'
			/* accent 缺失时退回 card：至少不是同色，不会出现「整块纯色」。 */
			const acc = c.accent || c.card || bg
			/* 侧栏条取 sidebar（回退 bg）。2026-12-17：旧双色对撞只显示
			   bg + accent，自定义配色的侧栏色完全看不到、各浅色套的侧栏也
			   不区分；补一条 23% 侧栏竖条，三色关系一眼可读。 */
			const side = c.sidebar || bg
			const h = size === 'compact' ? POP.SWATCH_H : 62
			return h2('div', {
				'data-buxu-swatch': id,
				'aria-hidden': 'true',
				className: 'buxu-swatch',
				style: {
					position: 'relative', display: 'block', width: '100%', height: h + 'px',
					borderRadius: '6px', overflow: 'hidden',
					background: bg,
					border: '1px solid ' + (active ? 'var(--buxu-user-accent)' : 'var(--buxu-pop-border)'),
					boxShadow: active ? '0 0 0 2px color-mix(in srgb, var(--buxu-user-accent) 30%, transparent)' : 'none',
					boxSizing: 'border-box'
				}
			},
				/* 左侧 23% 侧栏竖条 + 右下方 accent 三角 + 剩余 bg。
				   三角形用右下标准半三角（50% 面积），各外推一点避免圆角缺口；
				   pointer-events 由外层控制。 */
				h2('span', {
					style: {
						position: 'absolute', top: '0', bottom: '0', left: '0', width: '23%',
						background: side,
						boxShadow: 'inset -1px 0 0 rgba(128,128,128,0.28)'
					}
				}),
				h2('span', {
					style: {
						position: 'absolute', top: '0', bottom: '0', left: '23%', right: '0',
						background: acc,
						clipPath: 'polygon(106% -6%, 100% 100%, 0% 100%)'
					}
				})
				/* 纸纹与柔光由 [data-buxu-swatch]::before / ::after 提供，
				   见 buildCss 里那段静态 CSS —— 不需要额外 DOM 节点。 */
			)
		}

		/** 一张配色卡片（竖排）：色块 + 名称 + 深浅/布局副标题 + 选中勾。
		    2026-12-14：缩略图换成 PaletteSwatch，卡片高度随之下降（见 POP.CARD_H）。 */
		function PaletteOption({ id, active, colors, layout, onPick }) {
			const p = PALETTES[id]
			return h2('button', {
				type: 'button',
				'data-buxu-palette': id,
				'data-buxu-active': active ? 'true' : 'false',
				'aria-pressed': active,
				onClick: onPick,
				style: {
					position: 'relative',
					display: 'flex', flexDirection: 'column', alignItems: 'stretch',
					gap: '4px',
					width: '100%', height: POP.CARD_H + 'px', boxSizing: 'border-box',
					padding: '4px', borderRadius: '8px', cursor: 'pointer', overflow: 'hidden',
					border: '1px solid ' + (active ? 'var(--buxu-user-accent)' : 'transparent'),
					background: active ? 'var(--buxu-pop-row-active)' : 'transparent',
					color: 'var(--dsw-alias-label-primary)', font: 'inherit', textAlign: 'left'
				}
			},
				h2(PaletteSwatch, { id, active, colors, size: 'compact' }),
				/* 2026-12-17：去掉每张卡重复的「深色 · 原生布局」副标题 ——
				   组标题已经写了深浅/自定义，避免噪音并让卡片变矮。 */
				h2('span', {
					style: {
						fontSize: '12px', fontWeight: active ? 600 : 500, lineHeight: '15px',
						padding: '0 1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
					}
				}, (p.label && (p.label.zh || p.label.en)) || id),
				/* 选中勾：浮在右上角 */
				active ? h2('span', {
					style: {
						position: 'absolute', top: '6px', right: '6px',
						width: '15px', height: '15px', borderRadius: '50%',
						background: 'var(--buxu-user-accent)', color: 'var(--buxu-user-accent-contrast)',
						fontSize: '10px', lineHeight: '15px', textAlign: 'center', fontWeight: 700,
						boxShadow: '0 1px 3px rgba(0,0,0,.35)'
					}
				}, '✓') : null
			)
		}

		/* 2026-11-27 换肤提速：memo 包装。换肤弹窗开着时，一次点选会让设置层
		   通知 4~5 次（本地预览 / 乐观更新 / pending / Host 回读 / 完成），
		   弹窗每次都重渲染 8 张卡 ≈ 700 个 SVG 节点。memo 后只有 props 变了的
		   卡（旧选中 + 新选中两张）才重渲染，其余 6 张整段跳过。
		   浅比较能命中的前提：colors 来自 resolvePaletteColors 的缓存（输入不变
		   → 同一对象），onPick 来自 palettePickHandler（按 id 固定引用）。
		   宿主 React 没有 memo（老版本 / 离线桩）时退化为原组件，行为不变。 */
		const PALETTE_PICK = new Map()
		function palettePickHandler(id) {
			let fn = PALETTE_PICK.get(id)
			if (!fn) {
				fn = () => switchPalette(id)
				PALETTE_PICK.set(id, fn)
			}
			return fn
		}
		const PaletteOptionMemo = (typeof React2.memo === 'function' ? React2.memo : (c) => c)(PaletteOption)

		/**
		 * 换肤浮层（第八版）：自适应尺寸 + 自适应网格，一排 2~4 张。
		 *
		 * 用户要求（2026-11-05 第六轮）：下边的小字不要；窗口可以再大一些；
		 * 里面自适应一行两个或一行三个；最小 2 列、最大 3 列。
		 *
		 * 尺寸推导：
		 *   cols = clamp(floor((可用宽 + GAP) / (CARD_W + GAP)), 2, 4)
		 *   W    = cols*CARD_W + (cols-1)*GAP + 2*PAD
		 *   rows = ceil(配色数 / cols)
		 *   H    = HEAD_H + rows*CARD_H + (rows-1)*GAP + 2*PAD
		 * **2026-12-07 第八版**：竖排卡 + 4 列上限，4 套配色时 662×203，
		 * 一次排完；说明文字在缩略图下方，占满卡宽不被截断。
		 * 第七版试过横向卡（814×141），用户反馈太宽，已回退。
		 * 窄窗口自动降到 3 列 / 2 列；今后加到 8 套仍是 4 列、2 行。
		 * 不再有深浅分组（信息与列数冲突），深浅/布局回到每张卡片副标题。
		 *
		 * 经 createPortal 挂 body，按 anchorRect 用 fixed 定位在徽标下方右对齐，
		 * 越界夹取：右缘/下缘不超出视口，空间不足时翻到徽标上方。
		 */
		function PalettePopover({ onClose, anchorRect }) {
			const [, forceUpdate] = React2.useState(0)
			/* 2026-11-27 换肤提速：一次换肤设置层会连发 4~5 次通知（见 persistSettings），
			   原先每次都同步 forceUpdate → 同一帧内 4~5 遍重渲染。现在合并到下一帧只
			   渲染一次；组件卸载时取消未执行的帧。没有 rAF 的环境退回直接更新。 */
			React2.useEffect(() => {
				let frame = null
				const flush = () => { frame = null; forceUpdate((n) => n + 1) }
				const schedule = () => {
					if (typeof requestAnimationFrame !== 'function') { flush(); return }
					if (frame === null) frame = requestAnimationFrame(flush)
				}
				const off = subscribeSettings(schedule)
				return () => {
					off()
					if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
				}
			}, [])
			const panelRef = React2.useRef(null)
			const s = settingsValue()
			const activeId = hasPalette(s.palette) ? s.palette : DEFAULT_PALETTE_ID
			const ids = paletteOrderVisible(s)
			const customIds = ids.filter((id) => isCustomPaletteId(id))
			/* 2026-12-07：按深浅分两组，各带组标题。paletteOrder() 保证
			   组内按色相排序（2026-12-22 起炭金固定为深色组第一）；2026-12-15 用户要求渲染时**深色组在上**。 */
			const lightIds = ids.filter((id) => PALETTES[id] && !isCustomPaletteId(id) && PALETTES[id].scheme !== 'dark')
			const darkIds = ids.filter((id) => PALETTES[id] && !isCustomPaletteId(id) && PALETTES[id].scheme === 'dark')
			const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280
			const vh = (typeof window !== 'undefined' && window.innerHeight) || 820
			/* 2026-12-17 重设计：按分组实际最大张数定列数。
			   旧版取 ids.length 定列数、按总数平铺算行数，有几个问题：
			     ① 只有少数套（或一个组 3 张、另一个组 4 张）时列数撑满
			        6 列，弹窗宽度还是 866px 但右侧空一大片；
			     ② 高估/低估行数：分组渲染时每组单独断行，旧公式按
			        ceil(总数/列数) 算会截掉最后一组的标题或卡片。
			   现在：cols = min(可用宽放得下的列, 最大分组的张数, 6)，
			   W/H 都按「每组 glyph 单独排」精确求和。 */
			const groups = []
			const customDefsForPop = parseCustomPalettes(s.customPalettes)
			const cids = customDefsForPop.map((x) => x.id).filter((x) => hasPalette(x))
			if (cids.length) groups.push({ key: 'grp-custom', title: '自定义（' + cids.length + '）', ids: cids })
			if (darkIds.length) groups.push({ key: 'grp-dark', title: '深色（' + darkIds.length + '）', ids: darkIds })
			if (lightIds.length) groups.push({ key: 'grp-light', title: '浅色（' + lightIds.length + '）', ids: lightIds })
			const rightEdge = anchorRect ? anchorRect.right : vw
			const avail = Math.max(0, Math.min(rightEdge, vw * POP.MAX_PANEL_RATIO) - 8 - 2 * POP.PAD)
			let cols = Math.floor((avail + POP.GAP) / (POP.CARD_W + POP.GAP))
			const maxGroup = groups.reduce((m, g) => Math.max(m, g.ids.length), 1)
			if (cols < 1) cols = 1
			if (cols > POP.MAX_COLS) cols = POP.MAX_COLS
			if (cols > maxGroup) cols = maxGroup
			if (cols < 1) cols = 1
			/* +2 是弹窗自身 border（box-sizing:border-box 下内容区 = W-2）。
			   2026-12-17 实测：不加这 2px，网格内容比容器宽 2px → 先出横向溢出、
			   再带出竖向滚动条（滚动条thumb 占满整条轨道）。 */
			const W = cols * POP.CARD_W + (cols - 1) * POP.GAP + 2 * POP.PAD + 2
			let bodyH = 0
			for (const g of groups) {
				const rows = Math.ceil(g.ids.length / cols)
				/* 组标题与卡片行之间有 4px 间距（渲染处 gap: '4px'），算高度必须计入，
				   否则内容比容器高 4px/组 → 出现本不该有的竖向滚动条 */
				bodyH += POP.GROUP_H + 4 + rows * POP.CARD_H + Math.max(0, rows - 1) * POP.GAP
			}
			if (groups.length > 1) bodyH += (groups.length - 1) * POP.GAP
			let H = POP.HEAD_H + bodyH + 2 * POP.PAD + 2
			/* 高度也要留出视口安全边距；超高时列表滚动而不是撑破屏幕 */
			if (H > vh - 16) H = Math.max(120, vh - 16)
			let left = (anchorRect ? anchorRect.right : vw - 16) - W
			let top = (anchorRect ? anchorRect.bottom : 48) + 8
			if (left + W > vw - 8) left = vw - 8 - W
			if (left < 8) left = 8
			if (top + H > vh - 8) top = Math.max(8, (anchorRect ? anchorRect.top : 48) - H - 8)
			/* Esc 关闭 + 点击浮层外部关闭。用 useEffect 挂原生监听，
			   避免依赖 React 合成事件的冒泡时序。 */
			React2.useEffect(() => {
				const onKey = (e) => { if (e.key === 'Escape') onClose() }
				const onDown = (e) => {
					try {
						if (e.target && e.target.closest && e.target.closest('[data-buxu-popover]')) return
						if (e.target && e.target.closest && e.target.closest('[data-buxu-badge]')) return
						onClose()
					} catch (err) { onClose() }
				}
				document.addEventListener('keydown', onKey)
				const current = panelRef.current && panelRef.current.querySelector('[aria-pressed="true"]')
				if (current && typeof current.focus === 'function') current.focus()
				/* 延迟一帧挂 pointerdown，避免打开弹窗的那次点击立刻把它关掉 */
				const t = setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0)
				return () => {
					clearTimeout(t)
					document.removeEventListener('keydown', onKey)
					document.removeEventListener('pointerdown', onDown, true)
				}
			}, [])

			const panel = h2('div', {
				ref: panelRef,
				'data-buxu-popover': '',
				'data-buxu-cols': cols,
				role: 'dialog',
				'aria-label': '切换配色',
				/* **2026-11-08 修复「点选一张皮肤后弹窗关闭」真根因**：
				   弹窗虽经 createPortal 挂到 document.body，但在 React 树里仍是
				   ThemeBadge 的 <button onClick={toggle}> 的子节点。React 官方规定
				   portal 里的事件沿 React 树冒泡、不沿 DOM 树，于是点卡片会冒泡到
				   徽标 button 的 toggle → setOpen(false) → 弹窗关闭。上轮把开关
				   提升到模块级无效，正是因为 toggle 主动把状态写成了 false。
				   在面板根节点截断 click 冒泡即可；不阻断 pointerdown（外部点击
				   关闭靠 document 上的捕获监听，本就在面板之外）。 */
				onClick: (e) => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation() },
				style: {
					position: 'fixed', left: left + 'px', top: top + 'px',
					width: W + 'px', height: H + 'px', boxSizing: 'border-box',
					display: 'flex', flexDirection: 'column',
					background: 'var(--buxu-pop-surface)',
					border: '1px solid var(--buxu-pop-border)',
					borderRadius: '10px',
					boxShadow: 'var(--buxu-pop-shadow)',
					zIndex: 1100, overflow: 'hidden',
					fontFamily: 'inherit'
				}
			},
				/* 头部：标题 + 数量，下面一条实线（唯一的水平分隔线） */
				h2('div', {
					style: {
						flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
						height: POP.HEAD_H + 'px', boxSizing: 'border-box', padding: '0 14px',
						fontSize: '12px', fontWeight: 600,
						color: 'var(--dsw-alias-label-primary)',
						background: 'var(--buxu-pop-head)',
						borderBottom: '1px solid var(--buxu-pop-border)'
					}
				},
					h2('span', null, '切换配色'),
					h2('span', {
						style: { fontSize: '10px', fontWeight: 500, color: 'var(--dsw-alias-label-tertiary)' }
					}, String(ids.length) + ' 套可选')
				),
				/* 网格：列数由 cols 决定；卡片之间的 GAP 露出弹窗底色，
				   配合卡片自身 1px 描边形成分隔线，不需要额外画 border。
				   2026-12-07：16 套配色按「浅色 / 深色」分两组，组标题占满整行
				   （grid-column: 1 / -1），这样 16 张卡不会糊成一片。 */
				h2('div', {
					'data-buxu-grid': '',
					style: {
						flex: '1', minHeight: '0', overflowY: 'auto',
						overflowX: 'hidden',
						display: 'flex', flexDirection: 'column', gap: POP.GAP + 'px',
						padding: POP.PAD + 'px'
					}
				},
					groups.map((g) => h2('div', { key: g.key, style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
						h2('div', {
							style: {
								fontSize: '11px', fontWeight: 600, lineHeight: POP.GROUP_H + 'px',
								color: 'var(--dsw-alias-label-secondary)'
							}
						}, g.title),
						h2('div', {
							style: {
								display: 'grid',
								gridTemplateColumns: 'repeat(' + cols + ', ' + POP.CARD_W + 'px)',
								gap: POP.GAP + 'px', justifyContent: 'start'
							}
						}, g.ids.map((id) => h2(PaletteOptionMemo, {
							key: id, id, active: activeId === id,
							colors: resolvePaletteColors(id, s),
							layout: PALETTES[id].layout,
							onPick: palettePickHandler(id)
						})))
					))
				)
			)
			return toBodyPortal(panel)
		}

		/**
		 * 头部配色按钮（2026-11-05 第四版）。
		 * 演变：胶囊 → 纯文字 → 纯文字可点 → 色块 + 名称 + 下拉箭头的明确按钮。
		 * 弹窗走 Portal，所以本组件只需提供 anchorRect，不再做定位包含块。
		 */
		function ThemeBadge() {
			/* 初值取模块级状态：官方 header 在换深浅时可能整棵重挂载，
			   组件内 useState 会丢，弹窗就"点一下自己关了"。 */
			const [open, setOpenState] = React2.useState(BADGE_OPEN)
			const [tick, setTick] = React2.useState(0)
			const [rect, setRectState] = React2.useState(BADGE_RECT)
			const setOpen = (v) => { BADGE_OPEN = !!v; setOpenState(!!v) }
			const setRect = (r) => { BADGE_RECT = r || null; setRectState(BADGE_RECT) }
			const ref = React2.useRef(null)
			/* 订阅配色变化：applyThemeTokens 不触发 React 重渲染，
			   靠它刷新文案与衣服内的当前配色 */
			React2.useEffect(() => badgeSubscribe(() => setTick((n) => n + 1)), [])
			/* 重挂载后锚点可能已经变了（窗口尺寸/侧栏宽度），重新量一次。
			   只在挂载时跑，不进依赖循环。 */
			React2.useEffect(() => {
				if (!BADGE_OPEN || !ref.current || !ref.current.getBoundingClientRect) return
				try { BADGE_RECT = ref.current.getBoundingClientRect(); setRectState(BADGE_RECT) } catch (e) { /* 忽略 */ }
			}, [])
			const p = currentPalette()
			const label = (p.label && (p.label.zh || p.label.en)) || '质肤'
			/* 2026-12-17 徽章重设计：固定黑底白 T 恤换为「当前配色」迷你色板
			   （侧栏条 + 内容底色 + 强调色三角），换肤时随 tick 重渲染。
			   颜色与弹窗 PaletteSwatch 同一来源 resolvePaletteColors。 */
			const badgeColors = resolvePaletteColors(currentPaletteId(), settingsValue())
			const badgeBg = badgeColors.bg1 || '#888888'
			const badgeSide = badgeColors.sidebar || badgeBg
			const badgeAcc = badgeColors.accent || badgeColors.card || badgeBg
			const toggle = () => {
				if (!open && ref.current && ref.current.getBoundingClientRect) {
					try { setRect(ref.current.getBoundingClientRect()) } catch (e) { setRect(null) }
				}
				setOpen(!open)
			}
			return h2(
				'button',
				{
					ref,
					type: 'button',
					className: 'tn-header-badge',
					'data-buxu-badge': '',
					'data-buxu-badge-open': open ? 'true' : 'false',
					title: '切换配色：' + label,
					'aria-label': '当前配色 ' + label + '，点击切换',
					'aria-haspopup': 'dialog',
					'aria-expanded': open,
					tabIndex: 0,
					onClick: toggle,
					onKeyDown: (e) => {
						if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() }
					}
				},
				h2('span', {
					className: 'tn-header-badge-swatch',
					'aria-hidden': 'true',
					style: { background: badgeBg }
				},
					h2('span', {
						style: {
							position: 'absolute', top: '0', bottom: '0', left: '0', width: '26%',
							background: badgeSide
						}
					}),
					h2('span', {
						style: {
							position: 'absolute', top: '0', bottom: '0', left: '26%', right: '0',
							background: badgeAcc,
							clipPath: 'polygon(100% 0, 100% 100%, 0 100%)'
						}
					})
				),
				h2('span', null, label),
				h2('svg', {
					className: 'tn-header-badge-chevron',
					viewBox: '0 0 10 10', fill: 'none', 'aria-hidden': 'true'
				}, h2('path', {
					d: 'M1.5 3.5 L5 7 L8.5 3.5', stroke: 'currentColor',
					'stroke-width': '1.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
				})),
				open ? h2(PalettePopover, {
					anchorRect: rect,
					onClose: () => {
						setOpen(false)
						if (ref.current && typeof ref.current.focus === 'function') ref.current.focus()
					}
				}) : null
			)
		}

		/* ================================================================
		 * 已归档（A2，2026-11-08）
		 *
		 * 全部走官方公开契约，零 DOM 注入、零非公开远程端点、零私有 store：
		 *   · 入口   sidebar.footer.action（list / replaceRisk:none）
		 *   · 浮层   shell.overlay（list / replaceRisk:none，默认 click-through）
		 *   · 取数   槽组件 standardProps 注入的 useSessions / useWorkspaces
		 *             （官方 provideRoot + useSyncExternalStore，uSES 自动重渲染）
		 *   · 操作   uiWorkspace.unarchiveSession / forkSession / openSession /
		 *             sessions.using + session.rename / navigator.clipboard
		 *   · 挂载   两个官方槽：sidebar.footer.action + shell.overlay
		 *             （2026-11-09 移除第三个「右键菜单加项」槽：重复且多余）
		 *
		 * 官方不提供「删除会话」，也不向插件开放「在文件夹显示」所需的
		 * ctx.remote.session.openWorkspacePath —— 这两项不做，不编、不绕。
		 * 归档态官方拒绝直接 openSession（guardedOpen），故「打开」= 先取消归档再打开。
		 * ================================================================ */

		/* 模块级开关：入口（footer.action）与浮层（shell.overlay）是两个槽、
		   两棵 React 树，靠这个极小的外部 store 同步 open 状态，不跨 DOM 查询。 */
		const ARCHIVE_LISTENERS = new Set()
		let ARCHIVE_OPEN = false
		function archiveEmit() { for (const fn of ARCHIVE_LISTENERS) { try { fn() } catch (e) {} } }
		function archiveSetOpen(v) { ARCHIVE_OPEN = !!v; archiveEmit() }
		function archiveSubscribe(fn) { ARCHIVE_LISTENERS.add(fn); return () => ARCHIVE_LISTENERS.delete(fn) }

		/* 归档集合 = useWorkspaces 快照的 archivedSessionIds；会话元数据 =
		   useSessions 的 byId（运行时含 displayTitle/title/updatedAt/cwd）；
		   工作区 = useWorkspaces 的 items（WorkspaceView.title/sessionIds）。
		   三份数据都来自官方 provideRoot 注入的 hook，与官方侧栏筛选同源。 */
		function archiveRows(useSessions, useWorkspaces) {
			/* 返回 null = 数据尚未就绪（hook 不可用 / 快照未到），渲染骨架屏；
			   返回 [] = 已就绪但确实没有归档会话，渲染空态。两者必须区分。 */
			let archivedIds, byId
			try { archivedIds = useWorkspaces((s) => s.archivedSessionIds) } catch (e) { return null }
			try { byId = useSessions((s) => s.byId) } catch (e) { return null }
			if (!archivedIds || !byId) return null
			let items = []
			try { items = useWorkspaces((s) => s.items) || [] } catch (e) {}
			const seen = new Set()
			const rows = []
			for (const id of archivedIds) {
				if (!id || seen.has(id)) continue
				seen.add(id)
				const s = byId[id]
				if (!s) continue
				const ws = items.find((w) => w && Array.isArray(w.sessionIds) && w.sessionIds.indexOf(id) >= 0)
				rows.push({
					id: id,
					title: s.displayTitle || s.title || String(id),
					updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : 0,
					cwd: s.cwd || '',
					workspace: (ws && (ws.title || ws.path)) || ''
				})
			}
			rows.sort((a, b) => b.updatedAt - a.updatedAt)
			return rows
		}

		function archiveRelTime(ts, now) {
			if (!ts) return ''
			const d = Math.max(0, now - ts)
			const day = 86400000
			if (d < 3600000) return '刚刚'
			if (d < day) return Math.floor(d / 3600000) + ' 小时前'
			if (d < 7 * day) return Math.floor(d / day) + ' 天前'
			if (d < 30 * day) return Math.floor(d / (7 * day)) + ' 周前'
			return Math.floor(d / (30 * day)) + ' 个月前'
		}

		/* 内联 SVG：官方 IconArchive* 在 primitives 包里，插件不能 require
		   （practices.md:35），按官方 archive box 线性形态自绘。 */
		function ArchiveIcon(size) {
			return h2('svg', {
				width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
				stroke: 'currentColor', 'stroke-width': '1.6',
				'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
			},
				h2('rect', { x: '3', y: '4', width: '18', height: '4', rx: '1' }),
				h2('path', { d: 'M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8' }),
				h2('path', { d: 'M10 12h4' })
			)
		}

		/* 调用官方服务。全部 try/catch：服务缺失/被拒时静默，不让浮层崩。
		   服务方法在对象上（ctx.get(service)[method]），不是把方法名当参数。 */
		function archiveAction(ctx, service, method, ...args) {
			try {
				const svc = ctx && typeof ctx.get === 'function' ? ctx.get(service) : null
				if (svc && typeof svc[method] === 'function') return Promise.resolve(svc[method](...args))
			} catch (e) { /* 忽略 */ }
			return Promise.resolve(null)
		}
		function archiveRename(ctx, id, title) {
			try {
				const svc = ctx && typeof ctx.get === 'function' ? ctx.get('sessions') : null
				if (!svc || typeof svc.using !== 'function') return Promise.resolve(null)
				return Promise.resolve(svc.using(id, { source: 'controllerOperation' },
					(ref) => ref.binding.session.rename(title)))
			} catch (e) { return Promise.resolve(null) }
		}
		function archiveCopyId(id) {
			try {
				if (navigator.clipboard && navigator.clipboard.writeText) {
					return Promise.resolve(navigator.clipboard.writeText(id)).catch(() => false)
				}
			} catch (e) { /* 忽略 */ }
			return Promise.resolve(false)
		}

		/* ---- 入口组件：sidebar.footer.action ----
		   ownerProps.wide：展开态 true / 收起成 56px rail 时 false → 退化成
		   36×36 圆钮（与官方 CordisPanel 同构）。视觉与官方 sectionHeader 一致：
		   36px 高、--dsh-sidebar-row-padding、--dsw-alias-label-tertiary。 */
		function ArchiveEntry({ wide, useSessions, useWorkspaces }) {
			const [, force] = React2.useState(0)
			React2.useEffect(() => archiveSubscribe(() => force((n) => n + 1)), [])
			let count = 0
			try { count = (useWorkspaces((s) => s.archivedSessionIds) || []).length } catch (e) {}
			const open = ARCHIVE_OPEN
			const toggle = (e) => { if (e && e.stopPropagation) e.stopPropagation(); archiveSetOpen(!open) }
			if (wide === false) {
				return h2('button', {
					type: 'button', 'data-buxu-archive-entry': 'rail',
					'aria-label': '已归档' + (count ? '（' + count + '）' : ''),
					title: '已归档' + (count ? ' · ' + count : ''),
					'aria-expanded': open, 'aria-haspopup': 'dialog',
					onClick: toggle,
					className: 'buxu-archive-rail' + (open ? ' is-open' : '')
				}, ArchiveIcon(18))
			}
			return h2('button', {
				type: 'button', 'data-buxu-archive-entry': 'wide',
				'aria-expanded': open, 'aria-haspopup': 'dialog',
				onClick: toggle,
				className: 'buxu-archive-entry' + (open ? ' is-open' : '')
			},
				h2('span', { className: 'buxu-archive-entry-label' },
					h2('span', { className: 'buxu-archive-entry-icon' }, ArchiveIcon(15)),
					'已归档'
				),
				h2('span', { className: 'buxu-archive-entry-count' }, String(count)),
				h2('span', { className: 'buxu-archive-entry-chevron' }, open ? '⌃' : '⌄')
			)
		}

		/* ---- 浮层组件：shell.overlay ----
		   position:fixed + z-index:30（与官方 CordisPanel 同级，不抢 1100）；
		   pointer-events:auto（shell.overlay 容器默认 click-through）。
		   三态：加载骨架 / 空态 / 列表。统计项拿不到就整列不渲染，不编数字。 */
		function ArchivedPanel({ ctx, useSessions, useWorkspaces, usePanelInfo }) {
			const [, force] = React2.useState(0)
			const [query, setQuery] = React2.useState('')
			const [menuId, setMenuId] = React2.useState('')
			const [renameId, setRenameId] = React2.useState('')
			const [renameText, setRenameText] = React2.useState('')
			const [busy, setBusy] = React2.useState('')
			const [notice, setNotice] = React2.useState('')
			React2.useEffect(() => archiveSubscribe(() => force((n) => n + 1)), [])
			const open = ARCHIVE_OPEN
			const ref = React2.useRef(null)
			/* 2026-11-09：用 ref 记住当前展开的 ⋯ 菜单，让 document 监听
			   能关它而不必把 menuId 塞进 effect 依赖（避免反复重挂监听）。 */
			const menuRef = React2.useRef('')
			menuRef.current = menuId
			React2.useEffect(() => {
				if (!open) return
				const onKey = (e) => {
					if (!e || e.key !== 'Escape') return
					/* Esc 先关 ⋯ 小窗，再关整个浮层 */
					if (menuRef.current) { setMenuId(''); return }
					archiveSetOpen(false)
				}
				const onDown = (e) => {
					try {
						const t = e.target
						const inPanel = t && t.closest && t.closest('[data-buxu-archive-panel]')
						const inEntry = t && t.closest && t.closest('[data-buxu-archive-entry]')
						const inMenu = t && t.closest && t.closest('[data-buxu-archive-row-menu]')
						const onMoreBtn = t && t.closest && t.closest('[data-buxu-archive-more]')
						/* 点面板内、但既不在 ⋯ 菜单也不在 ⋯ 按钮上 → 关掉 ⋯ 小窗 */
						if (inPanel && !inMenu && !onMoreBtn && menuRef.current) { setMenuId(''); return }
						if (inPanel || inEntry) return
						archiveSetOpen(false)
					} catch (err) { archiveSetOpen(false) }
				}
				document.addEventListener('keydown', onKey)
				const t = setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0)
				return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown, true) }
			}, [open])

			/* **2026-11-09 真机修复「浮层只有骨架屏、没有内容」**：
			   useSessions / useWorkspaces 是 React hook，必须**无条件、
			   每次渲染都按相同顺序调用**。旧版把它们放在 `if (!open) return null`
			   之后，关闭态不调、打开态才调 → hook 数量变化 → React 抛
			   "Rendered more hooks than during the previous render"，组件渲染中断，
			   永远停在骨架屏（截图实测：入口计数 28 正常，浮层统计却是「·」/加载中）。
			   现在把取数提到提前返回之前；open 只决定是否渲染 UI。 */
			let rows = []
			let ready = false
			try {
				const r = archiveRows(useSessions, useWorkspaces)
				if (r !== null) { rows = r; ready = true }
			} catch (e) { rows = [] }
			const now = Date.now()
			if (!open) return null
			const q = (query || '').trim().toLowerCase()
			const shown = q ? rows.filter((r) => (r.title + ' ' + r.workspace).toLowerCase().indexOf(q) >= 0) : rows
			const groups = []
			const week = 7 * 86400000
			for (const r of shown) {
				const key = (r.updatedAt && (now - r.updatedAt) < week) ? '本周' : '更早'
				let g = groups.find((x) => x.key === key)
				if (!g) { g = { key: key, items: [], recent: key === '本周' }; groups.push(g) }
				g.items.push(r)
			}

			const act = async (id, service, method, ...args) => {
				setBusy(id); setMenuId('')
				await archiveAction(ctx, service, method, ...args)
				setBusy('')
				force((n) => n + 1)
			}
			const onRename = async (id) => {
				const t = (renameText || '').trim()
				if (!t) { setRenameId(''); return }
				setBusy(id)
				await archiveRename(ctx, id, t)
				setBusy(''); setRenameId(''); setRenameText('')
				force((n) => n + 1)
			}
			const onCopy = async (id) => {
				const ok = await archiveCopyId(id)
				setMenuId('')
				setNotice(ok ? 'Session ID 已复制' : '复制失败，请重试')
				setTimeout(() => setNotice(''), 1800)
			}
			const onOpen = async (id) => {
				setBusy(id); setMenuId('')
				await archiveAction(ctx, 'uiWorkspace', 'unarchiveSession', id)
				await archiveAction(ctx, 'uiWorkspace', 'openSession', id)
				setBusy('')
				archiveSetOpen(false)
			}

			const body = !ready
				? h2('div', { className: 'buxu-archive-skeleton' },
					h2('div', { className: 'buxu-archive-skeleton-row' }),
					h2('div', { className: 'buxu-archive-skeleton-row' }),
					h2('div', { className: 'buxu-archive-skeleton-row' }))
				: rows.length === 0
					? h2('div', { className: 'buxu-archive-empty' },
						h2('div', { className: 'buxu-archive-empty-title' }, '暂无已归档会话'),
						h2('div', { className: 'buxu-archive-empty-desc' }, '归档的会话会出现在这里，随时可以恢复到工作区。'))
					: shown.length === 0
						? h2('div', { className: 'buxu-archive-empty' },
							h2('div', { className: 'buxu-archive-empty-title' }, '无匹配结果'))
						: h2('div', { className: 'buxu-archive-list' }, groups.map((g) =>
							h2('div', { key: g.key, className: 'buxu-archive-group' + (g.recent ? ' is-recent' : '') },
								/* 2026-11-09：分组标识重设计（方案③）。去掉橙色亮灯，
								   用 9px 灰阶方块（本周实心 / 更早空心）+ 数量。
								   分组行本身用淡底色带做色差（CSS），文字量不增。 */
								h2('div', { className: 'buxu-archive-group-label' },
									h2('span', { className: 'buxu-archive-group-sq' + (g.recent ? '' : ' is-dim') }),
									h2('span', { className: 'buxu-archive-group-name' }, g.key),
									h2('span', { className: 'buxu-archive-group-count' }, String(g.items.length))
								),
								g.items.map((r) => h2('div', {
									key: r.id, className: 'buxu-archive-row' + (busy === r.id ? ' is-busy' : '')
								},
									/* 2026-11-09 重设计：去掉图标盒与两行堆叠，
									   改成官方列表式一行 —— 标题左、工作区·时间右。 */
									h2('div', { className: 'buxu-archive-row-text' },
										renameId === r.id
											? h2('input', {
												className: 'buxu-archive-rename-input', value: renameText,
												autoFocus: true,
												onChange: (e) => setRenameText(e && e.target ? e.target.value : ''),
												onKeyDown: (e) => {
													if (e && e.key === 'Enter') onRename(r.id)
													if (e && e.key === 'Escape') { setRenameId(''); setRenameText('') }
												},
												onBlur: () => onRename(r.id)
											})
											: h2('span', {
												className: 'buxu-archive-row-title',
												title: (r.workspace ? r.workspace + ' · ' : '') + r.title
											}, r.title)
									),
									/* 方案 B：行内只留相对时间，工作区移到 title 提示，减少文字量 */
									h2('span', { className: 'buxu-archive-row-meta' }, archiveRelTime(r.updatedAt, now)),
									h2('div', { className: 'buxu-archive-row-actions' },
										h2('button', {
											type: 'button', className: 'buxu-archive-act is-primary',
											title: '恢复到工作区', 'aria-label': '恢复',
											disabled: busy === r.id,
											onClick: () => act(r.id, 'uiWorkspace', 'unarchiveSession', r.id)
										}, '↩'),
										h2('button', {
											type: 'button', className: 'buxu-archive-act',
											title: '重命名', 'aria-label': '重命名',
											onClick: () => { setRenameId(r.id); setRenameText(r.title); setMenuId('') }
										}, '✎'),
										h2('button', {
											type: 'button', className: 'buxu-archive-act',
											'data-buxu-archive-more': r.id,
											title: '更多', 'aria-label': '更多', 'aria-expanded': menuId === r.id,
											onClick: () => setMenuId(menuId === r.id ? '' : r.id)
										}, '⋯')
									),
									menuId === r.id ? h2('div', { className: 'buxu-archive-menu', 'data-buxu-archive-row-menu': r.id },
										h2('button', { type: 'button', role: 'menuitem', onClick: () => act(r.id, 'uiWorkspace', 'forkSession', r.id) }, '分叉会话'),
										h2('button', { type: 'button', role: 'menuitem', onClick: () => onCopy(r.id) }, '复制 Session ID'),
										h2('button', { type: 'button', role: 'menuitem', onClick: () => onOpen(r.id) }, '恢复并打开'),
										r.cwd ? h2('div', { className: 'buxu-archive-menu-path', title: r.cwd }, '路径：' + r.cwd) : null
									) : null
								))
							)
						))

			return h2('section', {
				ref: ref, 'data-buxu-archive-panel': '', role: 'dialog',
				'aria-label': '已归档', className: 'buxu-archive-panel'
			},
				/* 2026-11-09 方案 B：头部只「已归档 28 项」+ 关闭，无橙竖线、
				   无图标盒、无英文副标题、无独立统计行。强调色从此只在恢复按钮。 */
				h2('div', { className: 'buxu-archive-head' },
					h2('span', { className: 'buxu-archive-head-title' }, '已归档'),
					h2('span', { className: 'buxu-archive-head-count' }, ready ? (rows.length + ' 项') : '·'),
					h2('button', {
						type: 'button', className: 'buxu-archive-close', 'aria-label': '关闭',
						onClick: () => archiveSetOpen(false)
					}, '✕')
				),
				h2('div', { className: 'buxu-archive-tools' },
					h2('input', {
						className: 'buxu-archive-search', type: 'text', placeholder: '搜索归档会话…',
						value: query, 'aria-label': '搜索归档会话',
						onChange: (e) => setQuery(e && e.target ? e.target.value : '')
					})
				),
				body,
				h2('div', { className: 'buxu-archive-foot' },
					h2('span', null, '点击行打开 · hover 出操作'),
					h2('span', null, ready ? String(rows.length) : (notice || '·'))
				)
			)
		}

		/* 2026-11-09 移除「官方右键菜单加项」：真机截图确认官方菜单本来就有
		   复制 Session ID 一项，我们加的那项功能重复、无图标、样式不齐，
		   反而显外挂。官方菜单已有归档/取消归档，A2 浮层也自带全部操作，
		   这个 Legacy 槽没有需要补的东西，不留占位。 */


		/* ================================================================
		 * 标题栏「余笺」 —— 不虚 · 质肤自己的余额小笺（2026-12-21）
		 *
		 * 位置：shell.overlay，只在 Windows 桌面标题栏出现
		 *   （html[data-windows-titlebar]）；浏览器 / macOS 静默不显示。
		 *
		 * 形态刻意不套「通用药丸」：一枚钤印「余」+ 落款式两段读数，
		 * 收起态没有外框，hover / 展开时浮出一层极淡的墨底与笔锋下划线；
		 * 展开是一张带纸纹、印章水印与「不虚 · 质肤」落款的笺。
		 *
		 * 数据：同源 GET /dsh-theme-buxu/yujian.json（Host 半 lib/yujian-host.js）。
		 *   凭据只在 Host；浏览器只拿清洗后的数字与公开日历。
		 *   每 60 秒刷新、页面重新可见时刷新；点「刷新」强制 POST。
		 * ================================================================ */

		const YJ_ROUTE = '/dsh-theme-buxu/yujian.json'
		const YJ_REFRESH_MS = 60000
		const YJ_DAY_MS = 86400000
		const YJ_BJ_OFFSET = 8 * 3600000
		const YJ_PEAK_MIN = [[540, 720], [840, 1080]]
		const YJ_BOUNDARY_MIN = [[540, 'peak'], [720, 'valley'], [840, 'peak'], [1080, 'valley']]
		const YJ_WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

		function yjPad2(n) { return n < 10 ? '0' + n : String(n) }

		/** 「余笺」图标选择：未设 / 非法值回落默认钱袋（bag）。 */
		function yjIconKind(v) { return YJ_ICON_KINDS.indexOf(v) >= 0 ? v : 'bag' }

		/** epoch 毫秒 → 北京时间墙上时钟字段（不依赖机器时区）。 */
		function yjBeijing(ms) {
			const d = new Date(Number(ms) + YJ_BJ_OFFSET)
			const hour = d.getUTCHours()
			const minute = d.getUTCMinutes()
			const year = d.getUTCFullYear()
			const month = d.getUTCMonth() + 1
			const day = d.getUTCDate()
			return {
				year, month, day,
				weekday: d.getUTCDay(),
				hour, minute,
				minutes: hour * 60 + minute,
				dateKey: year + '-' + yjPad2(month) + '-' + yjPad2(day)
			}
		}

		function yjMidnight(ms) {
			return Math.floor((Number(ms) + YJ_BJ_OFFSET) / YJ_DAY_MS) * YJ_DAY_MS - YJ_BJ_OFFSET
		}

		function yjHolidaySet(data) {
			const cal = data && data.calendar
			return new Set(cal && Array.isArray(cal.holidays) ? cal.holidays : [])
		}

		function yjIsPeak(ms, holidays) {
			const p = yjBeijing(ms)
			if (p.weekday === 0 || p.weekday === 6 || holidays.has(p.dateKey)) return false
			for (const [from, to] of YJ_PEAK_MIN) {
				if (p.minutes >= from && p.minutes < to) return true
			}
			return false
		}

		function yjNextBoundary(ms, holidays) {
			const first = yjMidnight(ms)
			for (let off = 0; off <= 370; off++) {
				const dayStart = first + off * YJ_DAY_MS
				const day = yjBeijing(dayStart)
				if (day.weekday === 0 || day.weekday === 6 || holidays.has(day.dateKey)) continue
				for (const [minute, to] of YJ_BOUNDARY_MIN) {
					const at = dayStart + minute * 60000
					if (at > ms) return { at, to, dayOffset: off }
				}
			}
			return null
		}

		function yjNextText(next) {
			if (!next) return '暂无切换'
			const p = yjBeijing(next.at)
			const day = next.dayOffset === 0 ? '今天' : next.dayOffset === 1 ? '明天' : YJ_WEEKDAY[p.weekday]
			return day + ' ' + yjPad2(p.hour) + ':' + yjPad2(p.minute) + ' 转' + (next.to === 'peak' ? '峰期' : '谷期')
		}

		function yjCountdown(ms) {
			const sec = Math.max(0, Math.ceil(Number(ms) / 1000))
			if (sec >= 3600) {
				const mins = Math.ceil(sec / 60)
				const h = Math.floor(mins / 60)
				const m = mins % 60
				return h + ' 小时' + (m ? ' ' + m + ' 分钟' : '') + '后'
			}
			if (sec >= 60) return Math.ceil(sec / 60) + ' 分钟后'
			return sec + ' 秒后'
		}

		function yjPeriodAt(ms, holidays) {
			const p = yjBeijing(ms)
			const peak = yjIsPeak(ms, holidays)
			const next = yjNextBoundary(ms, holidays)
			const weekend = p.weekday === 0 || p.weekday === 6
			const holiday = holidays.has(p.dateKey)
			return {
				peak, weekend, holiday,
				label: peak ? '峰期' : '谷期',
				tone: peak ? 'peak' : 'valley',
				next,
				nextText: yjNextText(next),
				countdown: next ? yjCountdown(next.at - ms) : '',
				dayNote: holiday ? '法定节假日，全天谷价' : weekend ? '周末，全天谷价' : (peak ? '工作日峰时' : '工作日谷时'),
				minutes: p.minutes
			}
		}

		function yjSymbol(currency) {
			return currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '¥'
		}

		function yjMoney(value, currency) {
			if (value === null || value === undefined || value === '') return '--'
			const n = Number(value)
			if (!Number.isFinite(n)) return '--'
			const unit = yjSymbol(currency || 'CNY')
			if (n === 0) return unit + '0.00'
			if (n > 0 && n < 0.01) return '<' + unit + '0.01'
			if (n < 0 && n > -0.01) return '-' + unit + '0.01'
			/* 余额向下取整到分（不舍入），与 DSH「设置 → 账户」的 formatBalance 一致：
			   宁可少显示一分，也不让用户以为钱比实际多。 */
			const cents = Math.floor(Math.abs(n) * 100 + 1e-7) / 100
			return (n < 0 ? '-' : '') + unit + cents.toLocaleString('en-US', {
				minimumFractionDigits: 2, maximumFractionDigits: 2
			})
		}

		function yjSpend(value) {
			if (value === null || value === undefined || value === '') return '--'
			const n = Number(value)
			if (!Number.isFinite(n)) return '--'
			const v = Math.max(0, n)
			let body
			if (v === 0) body = '0.00'
			else if (v < 0.01) body = v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
			else if (v < 1) body = v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
			else body = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
			return '¥' + body
		}

		function yjCompact(value) {
			if (value === null || value === undefined || value === '') return '--'
			const n = Number(value)
			if (!Number.isFinite(n) || n < 0) return '--'
			const trim = (s) => s.replace(/\.0+$|(\.\d*?)0+$/, '$1')
			if (n >= 1e9) return trim((n / 1e9).toFixed(2)) + 'B'
			if (n >= 1e6) return trim((n / 1e6).toFixed(2)) + 'M'
			if (n >= 1e3) return trim((n / 1e3).toFixed(1)) + 'K'
			return String(Math.round(n))
		}

		function yjCount(value) {
			if (value === null || value === undefined || value === '') return '--'
			const n = Number(value)
			if (!Number.isFinite(n)) return '--'
			return Math.round(n).toLocaleString('en-US')
		}

		function yjUpdated(atMs, nowMs) {
			const d = new Date(Number(atMs))
			if (!Number.isFinite(d.getTime())) return '--'
			const now = new Date(Number(nowMs))
			const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
			const hhmmss = yjPad2(d.getHours()) + ':' + yjPad2(d.getMinutes()) + ':' + yjPad2(d.getSeconds())
			return sameDay ? hhmmss : yjPad2(d.getMonth() + 1) + '-' + yjPad2(d.getDate()) + ' ' + hhmmss
		}

		/* 标题栏「余笺」图标（2026-12-21）
		 * 默认「金色钱袋」来自用户提供的图片（bag-source.png）：原图自带透明底，去掉透明边后
		 * 按 96px 高重采样（Lanczos），内嵌为 data URI，不依赖外部文件，也不怕打包漏文件。
		 * 备选：
		 *   · 金币  Phosphor Icons `coins-fill`（MIT）  https://phosphoricons.com/
		 *   · 线袋  Tabler Icons `moneybag`（MIT）      https://tabler.io/icons
		 *   · 余印  不虚 · 质肤原版自绘「余」字印
		 * 风格提示：钱袋是彩色插画，原样保留暖金 + 墨线；其余符号类图标走 currentColor，
		 * 由 CSS 用配色强调色着色（浅色主题会向黑混 28% 以保证在浅标题栏上看得清）。 */
		const YJ_ICON_KINDS = ['bag', 'coins', 'line', 'seal']
		const YJ_BAG_SRC = 'data:image/png;base64,' +
			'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'

		/* Phosphor Icons `coins-fill`（MIT，© Phosphor Icons）—— viewBox 0 0 256 256，fill=currentColor。 */
		const YJ_PATH_COINS = 'M184,89.57V84c0-25.08-37.83-44-88-44S8,58.92,8,84v40c0,20.89,26.25,37.49,64,42.46V172c0,25.08,37.83,44,88,44s88-18.92,88-44V132C248,111.3,222.58,94.68,184,89.57ZM56,146.87C36.41,141.4,24,132.39,24,124V109.93c8.16,5.78,19.09,10.44,32,13.57Zm80-23.37c12.91-3.13,23.84-7.79,32-13.57V124c0,8.39-12.41,17.4-32,22.87Zm-16,71.37C100.41,189.4,88,180.39,88,172v-4.17c2.63.1,5.29.17,8,.17,3.88,0,7.67-.13,11.39-.35A121.92,121.92,0,0,0,120,171.41Zm0-44.62A163,163,0,0,1,96,152a163,163,0,0,1-24-1.75V126.46A183.74,183.74,0,0,0,96,128a183.74,183.74,0,0,0,24-1.54Zm64,48a165.45,165.45,0,0,1-48,0V174.4a179.48,179.48,0,0,0,24,1.6,183.74,183.74,0,0,0,24-1.54ZM232,172c0,8.39-12.41,17.4-32,22.87V171.5c12.91-3.13,23.84-7.79,32-13.57Z'

		/* Tabler Icons `moneybag`（MIT，© Tabler Icons）—— 24×24 线性，stroke=currentColor。 */
		const YJ_PATH_BAG_TOP = 'M9.5 3h5a1.5 1.5 0 0 1 1.5 1.5a3.5 3.5 0 0 1 -3.5 3.5h-1a3.5 3.5 0 0 1 -3.5 -3.5a1.5 1.5 0 0 1 1.5 -1.5'
		const YJ_PATH_BAG_BODY = 'M4 17v-1a8 8 0 1 1 16 0v1a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4'

		/** 余笺图标：bag=用户钱袋图（默认） / coins=金币 / line=线性钱袋 / seal=余印。纯展示，aria-hidden。 */
		function YujianIcon({ kind, size, large }) {
			const k = YJ_ICON_KINDS.indexOf(kind) >= 0 ? kind : 'bag'
			const cls = 'buxu-yj-ic buxu-yj-ic-' + k + (large ? ' is-lg' : '')
			if (k === 'bag') {
				return h2('span', { className: cls, 'aria-hidden': 'true' },
					h2('img', { className: 'buxu-yj-ic-img', src: YJ_BAG_SRC, alt: '', draggable: false }))
			}
			if (k === 'coins') {
				return h2('span', { className: cls, 'aria-hidden': 'true' },
					h2('svg', { className: 'buxu-yj-ic-svg', viewBox: '0 0 256 256', width: size || 19, height: size || 19, focusable: 'false' },
						h2('path', { d: YJ_PATH_COINS, fill: 'currentColor' })))
			}
			if (k === 'line') {
				return h2('span', { className: cls, 'aria-hidden': 'true' },
					h2('svg', { className: 'buxu-yj-ic-svg', viewBox: '0 0 24 24', width: size || 19, height: size || 19, fill: 'none', focusable: 'false' },
						h2('path', { d: YJ_PATH_BAG_TOP, stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
						h2('path', { d: YJ_PATH_BAG_BODY, stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })))
			}
			return h2('span', { className: cls, 'aria-hidden': 'true' }, h2('span', { className: 'buxu-yj-seal' + (large ? ' is-lg' : '') }, '余'))
		}

		function YujianCaret() {
			return h2('svg', {
				className: 'buxu-yj-caret', viewBox: '0 0 10 6', width: 9, height: 6, fill: 'none', 'aria-hidden': 'true'
			}, h2('path', {
				d: 'M1.2 1.5 5 4.8l3.8-3.3', stroke: 'currentColor', 'stroke-width': '1.35',
				'stroke-linecap': 'round', 'stroke-linejoin': 'round'
			}))
		}

		function YujianRefreshIcon({ spinning }) {
			return h2('svg', {
				className: 'buxu-yj-refresh-ico' + (spinning ? ' is-spin' : ''),
				viewBox: '0 0 16 16', width: 12, height: 12, fill: 'none', 'aria-hidden': 'true'
			},
				h2('path', { d: 'M13.1 8a5.1 5.1 0 1 1-1.4-3.5', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
				h2('path', { d: 'M13.3 2.4v3.1h-3.1', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
			)
		}

		const YJ_CSS = `
.buxu-yj-root{position:fixed;top:6px;right:146px;z-index:30;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;font-family:inherit;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-primary);-webkit-app-region:no-drag;user-select:none}
.buxu-yj-root>*{pointer-events:auto}
html[data-fullscreen] .buxu-yj-root{right:20px}
.buxu-yj-slip{appearance:none;position:relative;box-sizing:border-box;display:inline-flex;align-items:center;height:28px;margin:0;padding:0 7px 0 5px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;line-height:1;white-space:nowrap;cursor:pointer;-webkit-app-region:no-drag;transition:background-color .16s ease}
.buxu-yj-slip::after{content:'';position:absolute;left:8px;right:9px;bottom:2px;height:1px;border-radius:1px;background:linear-gradient(90deg,var(--buxu-user-accent),color-mix(in srgb,var(--buxu-user-accent) 30%,transparent) 72%,transparent);opacity:0;transform:scaleX(.5);transform-origin:left center;transition:opacity .18s ease,transform .24s ease;pointer-events:none}
.buxu-yj-slip:hover,.buxu-yj-slip[aria-expanded='true']{background:color-mix(in srgb,var(--buxu-user-accent) 10%,transparent)}
.buxu-yj-slip:hover::after,.buxu-yj-slip[aria-expanded='true']::after{opacity:.9;transform:scaleX(1)}
.buxu-yj-slip:focus-visible{outline:2px solid var(--buxu-user-accent);outline-offset:2px}
.buxu-yj-seal{flex:none;display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;margin-right:7px;border-radius:4px;background:var(--buxu-user-accent);color:var(--buxu-user-accent-contrast);font-family:"KaiTi","STKaiti","SimSun",serif;font-size:12px;font-weight:700;line-height:1;letter-spacing:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}
/* 图标槽（2026-12-21）：收起态 17×17 与旧「余」印同占位、同右边距，切换图标不改变标题栏布局。
   bag = 用户金色钱袋（彩色位图，自带透明底，保留原色）；coins / line / seal 走配色强调色。 */
.buxu-yj-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;margin-right:7px;color:var(--buxu-user-accent);line-height:0}
.buxu-yj-ic-img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;user-select:none;-webkit-user-drag:none;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}
.buxu-yj-ic-svg{display:block;flex:none}
.buxu-yj-ic .buxu-yj-seal{margin-right:0}
.buxu-yj-ic.is-lg{width:26px;height:26px;margin:0;background:transparent;color:var(--buxu-user-accent);border-radius:0}
.buxu-yj-ic.is-lg .buxu-yj-seal.is-lg{width:26px;height:26px;margin:0;border-radius:6px;font-size:16px}
.buxu-yj-ic.is-lg .buxu-yj-ic-img{width:28px;height:28px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
.buxu-yj-ic.is-lg.buxu-yj-ic-coins,.buxu-yj-ic.is-lg.buxu-yj-ic-line{padding:2px;border-radius:6px;background:color-mix(in srgb,var(--buxu-user-accent) 14%,transparent)}
.buxu-yj-pair{display:inline-flex;align-items:baseline;gap:5px}
.buxu-yj-k{font-size:10.5px;font-weight:500;letter-spacing:.05em;color:var(--dsw-alias-label-secondary)}
.buxu-yj-amount{font-size:13px;font-weight:650;letter-spacing:.01em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}
.buxu-yj-spend{font-size:12px;font-weight:550;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);opacity:.92}
.buxu-yj-divider{flex:none;width:1px;height:12px;margin:0 9px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 36%,transparent);transform:skewX(-14deg)}
.buxu-yj-period{display:inline-flex;align-items:center;gap:5px;margin-left:10px;font-size:11.5px;font-weight:600;letter-spacing:.04em}
/* 峰谷语义色：DSH 的 state-warn / state-success 在云白等浅色标题栏/纸面上的对比度不足
   （实测 #FF8A30 on #E2E2E6 仅 ~1.8:1）。这里按 host 深浅分档自定：
     深色主题（默认）→ 暖琥珀 #F8B975 / 亮绿 #62E393：炭金纸面 ~4.9 / 5.2:1，橄榄底也 ≥4.5:1；
     浅色主题 → 深琥珀 #9C4A08 / 沉绿 #17653E：云白标题栏 ~4.8 / 5.5:1，浅纸面 ~5.3 / 6.1:1。
   用 body:not([data-ds-dark-theme]) 判浅色，与质肤自身 token 的切入方式一致。 */
.buxu-yj-period.is-peak,.buxu-yj-state.is-peak{color:#F8B975}
.buxu-yj-period.is-valley,.buxu-yj-state.is-valley{color:#62E393}
body:not([data-ds-dark-theme]) .buxu-yj-period.is-peak,body:not([data-ds-dark-theme]) .buxu-yj-state.is-peak{color:#9C4A08}
body:not([data-ds-dark-theme]) .buxu-yj-period.is-valley,body:not([data-ds-dark-theme]) .buxu-yj-state.is-valley{color:#17653E}
body:not([data-ds-dark-theme]) .buxu-yj-ic-coins,body:not([data-ds-dark-theme]) .buxu-yj-ic-line,body:not([data-ds-dark-theme]) .buxu-yj-ic-seal{color:color-mix(in srgb,var(--buxu-user-accent) 72%,#000)}
.buxu-yj-dot{flex:none;width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 0 2.5px color-mix(in srgb,currentColor 14%,transparent)}
.buxu-yj-alert{display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;margin-left:5px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 18%,transparent);color:var(--dsw-alias-state-warn-primary);font-size:9px;font-weight:700;line-height:1}
.buxu-yj-slip[data-stale='true'] .buxu-yj-amount,.buxu-yj-slip[data-stale='true'] .buxu-yj-spend{opacity:.72}
.buxu-yj-caret{flex:none;width:9px;height:6px;margin-left:7px;color:var(--dsw-alias-label-tertiary);transition:transform .18s ease}
.buxu-yj-slip[aria-expanded='true'] .buxu-yj-caret{transform:rotate(180deg)}

/* 明细卡：一张带纸纹、落款与印章水印的「笺」 */
.buxu-yj-paper{position:relative;box-sizing:border-box;width:360px;max-width:calc(100vw - 168px);overflow:hidden;isolation:isolate;border:1px solid var(--buxu-pop-border,var(--dsw-alias-border-l2));border-radius:12px;background:var(--buxu-pop-surface,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);box-shadow:var(--buxu-elev-3,0 18px 44px rgba(0,0,0,.4));cursor:default;user-select:text;animation:buxu-yj-in .16s ease-out}
@keyframes buxu-yj-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.buxu-yj-paper::before{content:'';position:absolute;inset:0;z-index:0;border-radius:inherit;background-image:var(--buxu-paper-image);background-size:var(--buxu-paper-size,64px 64px);opacity:var(--buxu-paper-alpha,.28);pointer-events:none}
.buxu-yj-paper>*:not(.buxu-yj-mark){position:relative;z-index:1}
.buxu-yj-mark{position:absolute;z-index:0;right:2px;top:30px;font-family:"KaiTi","STKaiti","SimSun",serif;font-size:112px;font-weight:700;line-height:1;color:var(--buxu-user-accent);opacity:.055;pointer-events:none;user-select:none}
.buxu-yj-head{display:flex;align-items:center;gap:9px;padding:12px 14px 8px}
.buxu-yj-brand{display:flex;flex-direction:column;gap:1px;min-width:0}
.buxu-yj-title{font-size:15px;font-weight:650;letter-spacing:.10em;line-height:1.25}
.buxu-yj-sub{font-size:9.5px;font-weight:500;letter-spacing:.16em;line-height:1.3;color:var(--dsw-alias-label-tertiary)}
.buxu-yj-refresh{appearance:none;margin-left:auto;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 6px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;line-height:1;cursor:pointer;white-space:nowrap}
.buxu-yj-refresh:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1);background:var(--buxu-pop-row-hover,var(--dsw-alias-bg-layer-1))}
.buxu-yj-refresh:disabled{opacity:.6;cursor:default}
.buxu-yj-refresh svg{display:block;width:12px;height:12px}
.buxu-yj-refresh-ico.is-spin{animation:buxu-yj-spin .8s linear infinite}
@keyframes buxu-yj-spin{to{transform:rotate(360deg)}}

.buxu-yj-hero{padding:0 14px 13px}
.buxu-yj-kicker{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:500;letter-spacing:.05em;color:var(--dsw-alias-label-secondary)}
.buxu-yj-stale-tag{display:inline-flex;align-items:center;height:16px;padding:0 4px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 36%,transparent);border-radius:3px;color:var(--dsw-alias-state-warn-primary);font-size:9.5px;font-weight:600;letter-spacing:.04em}
.buxu-yj-hero-amount{margin:2px 0 3px;font-size:32px;font-weight:650;line-height:1.18;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}
.buxu-yj-wallets{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 7px;font-size:10.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.buxu-yj-wallets b{font-weight:600;color:var(--dsw-alias-label-primary)}
.buxu-yj-dotsep{opacity:.5}

.buxu-yj-block{padding:11px 14px 12px;border-top:1px solid var(--buxu-pop-divider,var(--dsw-alias-border-l1))}
.buxu-yj-blockhead{display:flex;align-items:center;flex-wrap:wrap;gap:5px 6px;margin-bottom:5px}
.buxu-yj-blocktitle{font-size:11px;font-weight:600;letter-spacing:.08em;color:var(--dsw-alias-label-secondary)}
.buxu-yj-chip{display:inline-flex;align-items:center;height:16px;padding:0 4px;border:1px solid var(--dsw-alias-border-l2);border-radius:3px;font-size:9.5px;font-weight:500;line-height:1;letter-spacing:.04em;color:var(--dsw-alias-label-tertiary)}
.buxu-yj-blockdate{margin-left:auto;font-size:10px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.buxu-yj-dayline{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.buxu-yj-dayamount{font-size:22px;font-weight:650;line-height:1.2;letter-spacing:-.015em;font-variant-numeric:tabular-nums}
.buxu-yj-dayreq{font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.buxu-yj-tokens{display:flex;flex-wrap:wrap;gap:2px 12px;margin-top:5px;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.buxu-yj-tokens b{font-weight:550;color:var(--dsw-alias-label-primary)}
.buxu-yj-muted{font-size:10.5px;color:var(--dsw-alias-label-tertiary)}
.buxu-yj-models{margin-top:7px}
.buxu-yj-models>summary{display:inline-flex;align-items:center;gap:4px;cursor:pointer;list-style:none;font-size:10.5px;color:var(--dsw-alias-label-secondary);user-select:none}
.buxu-yj-models>summary::-webkit-details-marker{display:none}
.buxu-yj-models>summary::before{content:'▸';display:inline-block;font-size:9px;line-height:1;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
.buxu-yj-models[open]>summary::before{transform:rotate(90deg)}
.buxu-yj-models>summary:hover{color:var(--dsw-alias-label-primary)}
.buxu-yj-models>summary:focus-visible{outline:2px solid var(--buxu-user-accent);outline-offset:2px;border-radius:3px}
.buxu-yj-model-list{margin-top:4px}
.buxu-yj-model-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:baseline;gap:10px;padding:4px 0;border-bottom:1px dashed color-mix(in srgb,var(--dsw-alias-border-l2) 70%,transparent);font-size:10.5px;font-variant-numeric:tabular-nums}
.buxu-yj-model-row:last-child{border-bottom:0}
.buxu-yj-model-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary)}
.buxu-yj-model-amt{font-weight:550;font-variant-numeric:tabular-nums}
.buxu-yj-model-tok{min-width:52px;text-align:right;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.buxu-yj-note{margin-top:5px;font-size:10px;line-height:1.55;color:var(--dsw-alias-label-tertiary)}
.buxu-yj-note-warn{color:var(--dsw-alias-state-warn-primary)}

.buxu-yj-state{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;letter-spacing:.04em}
.buxu-yj-next{margin-left:auto;font-size:10.5px;font-weight:500;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.buxu-yj-ruler{position:relative;height:27px;margin:6px 7px 0}
.buxu-yj-ruler-track{position:absolute;left:0;right:0;top:11px;height:7px;border-radius:3px;background:color-mix(in srgb,var(--dsw-alias-border-l2) 72%,transparent);overflow:hidden}
.buxu-yj-ruler-peak{position:absolute;top:0;bottom:0;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 66%,transparent)}
.buxu-yj-ruler.is-valley-day .buxu-yj-ruler-peak{background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 24%,transparent)}
.buxu-yj-tick{position:absolute;top:18px;width:1px;height:3px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 35%,transparent);transform:translateX(-.5px)}
.buxu-yj-tick.is-major{top:17px;height:5px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary) 62%,transparent)}
.buxu-yj-ruler-now{position:absolute;top:5px;width:2px;height:19px;border-radius:2px;background:var(--buxu-user-accent);transform:translateX(-1px);box-shadow:0 0 0 2px color-mix(in srgb,var(--buxu-user-accent) 16%,transparent)}
.buxu-yj-ruler-now::before{content:'';position:absolute;top:-2px;left:50%;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:var(--buxu-user-accent)}
.buxu-yj-axis{position:relative;height:13px;margin:2px 7px 0;font-size:9.5px;line-height:1;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.buxu-yj-axis-label{position:absolute;top:0;transform:translateX(-50%)}
.buxu-yj-axis-label.is-start{transform:none}
.buxu-yj-axis-label.is-end{transform:translateX(-100%)}
.buxu-yj-rule{margin-top:7px;font-size:10px;line-height:1.6;letter-spacing:-.01em;color:var(--dsw-alias-label-tertiary)}

.buxu-yj-issues{margin:0 14px 10px;padding:7px 9px;border-left:2px solid var(--dsw-alias-state-warn-primary);border-radius:0 5px 5px 0;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,transparent);font-size:10px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.buxu-yj-issue+.buxu-yj-issue{margin-top:2px}
.buxu-yj-foot{padding:9px 14px 11px;border-top:1px solid var(--buxu-pop-divider,var(--dsw-alias-border-l1))}
.buxu-yj-footrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.buxu-yj-links{margin-left:auto;display:inline-flex;gap:10px}
.buxu-yj-link{color:var(--buxu-user-accent);text-decoration:none;font-size:10.5px;font-weight:500}
.buxu-yj-link:hover{text-decoration:underline}
.buxu-yj-link:focus-visible{outline:2px solid var(--buxu-user-accent);outline-offset:2px;border-radius:3px}
.buxu-yj-footnote{margin-top:5px;font-size:10px;line-height:1.5;color:var(--dsw-alias-label-tertiary);opacity:.92}

@media (max-width:1120px){.buxu-yj-todaywrap{display:none}}
@media (max-width:960px){.buxu-yj-k{display:none}.buxu-yj-pair{gap:0}.buxu-yj-period{margin-left:7px}}
@media (max-width:760px){.buxu-yj-period{display:none}}
@media (prefers-reduced-motion:reduce){.buxu-yj-slip,.buxu-yj-caret{transition:none}.buxu-yj-paper{animation:none}.buxu-yj-refresh-ico.is-spin{animation:none}}
`

		/** 明细卡：纸纹底 + 钤印水印 + 五段内容（余额 / 今日用度 / 按模型 / 峰谷尺 / 落款）。 */
		function YujianPaper({ data, balance, usage, period, nowMs, refreshing, errorText, onRefresh, iconKind }) {
			const issues = data && Array.isArray(data.issues) ? data.issues.slice() : []
			if (errorText) issues.push({ scope: 'service', code: 'REQUEST_FAILED', message: errorText, stale: false })
			const currency = balance && balance.currency ? balance.currency : 'CNY'
			const balanceText = balance ? yjMoney(balance.total, currency) : '--'
			const usagePrefix = usage ? (usage.partial ? '≥ ' : '≈ ') : ''
			const usageText = usage ? usagePrefix + yjSpend(usage.amount) : '--'
			const dateLabel = usage && typeof usage.date === 'string' && usage.date.length >= 10
				? (Number(usage.date.slice(5, 7)) + ' 月 ' + Number(usage.date.slice(8, 10)) + ' 日')
				: ''
			const linkTopUp = data && data.links && typeof data.links.topUpUrl === 'string' ? data.links.topUpUrl : ''
			const linkUsage = data && data.links && typeof data.links.usageUrl === 'string' ? data.links.usageUrl : ''
			/* 「上次成功」用 Host 记录的真实成功时刻（fetchedAt 已改为最近一次取到新数据的时刻）；
			   老版本 Host 没有该字段时，退到钱包 / 用度各自的 at。 */
			const candidates = [
				data && data.fetchedAt,
				balance && balance.at,
				usage && usage.at,
			].map(Number).filter((n) => Number.isFinite(n) && n > 0)
			const updatedAt = candidates.length ? Math.max.apply(null, candidates) : null
			const stale = Boolean(errorText || (data && data.stale))
			const models = usage && Array.isArray(usage.byModel) ? usage.byModel : []
			const peakBlocks = [[540, 720], [840, 1080]]
			const marks = [[0, '00'], [540, '09'], [720, '12'], [840, '14'], [1080, '18'], [1440, '24']]
			const nowPct = Math.max(0, Math.min(100, (period.minutes / 1440) * 100))
			const ticks = []
			for (let h = 0; h <= 24; h++) ticks.push(h)

			const ruler = h2('div', {
				className: 'buxu-yj-ruler' + (period.weekend || period.holiday ? ' is-valley-day' : ''),
				'aria-hidden': 'true'
			},
				h2('div', { className: 'buxu-yj-ruler-track' },
					peakBlocks.map(([from, to], i) => h2('span', {
						key: i, className: 'buxu-yj-ruler-peak',
						style: { left: (from / 1440 * 100) + '%', width: ((to - from) / 1440 * 100) + '%' }
					}))
				),
				ticks.map((h) => h2('span', {
					key: h,
					className: 'buxu-yj-tick' + (marks.some((m) => m[0] === h * 60) ? ' is-major' : ''),
					style: { left: (h / 24 * 100) + '%' }
				})),
				h2('span', { className: 'buxu-yj-ruler-now', style: { left: nowPct + '%' } })
			)

			const axis = h2('div', { className: 'buxu-yj-axis', 'aria-hidden': 'true' },
				marks.map(([mins, label], i) => h2('span', {
					key: mins,
					className: 'buxu-yj-axis-label' + (i === 0 ? ' is-start' : i === marks.length - 1 ? ' is-end' : ''),
					style: { left: (mins / 1440 * 100) + '%' }
				}, label))
			)

			return h2('section', {
				id: 'buxu-yujian-paper', className: 'buxu-yj-paper', role: 'dialog',
				'aria-label': '余笺 · DeepSeek 余额与今日用度', 'data-buxu-yujian': 'paper'
			},
				h2('span', { className: 'buxu-yj-mark', 'aria-hidden': 'true' }, '余'),
				h2('div', { className: 'buxu-yj-head' },
					h2(YujianIcon, { kind: iconKind, size: 22, large: true }),
					h2('div', { className: 'buxu-yj-brand' },
						h2('span', { className: 'buxu-yj-title' }, '余笺'),
						h2('span', { className: 'buxu-yj-sub' }, '不虚 · 质肤')
					),
					h2('button', {
						type: 'button', className: 'buxu-yj-refresh', disabled: refreshing,
						title: '重新读取余额与今日用度', 'aria-label': refreshing ? '读账中' : '刷新余额与今日用度',
						onClick: onRefresh
					}, h2(YujianRefreshIcon, { spinning: refreshing }), h2('span', null, refreshing ? '读账中' : '刷新'))
				),
				h2('div', { className: 'buxu-yj-hero' },
					h2('div', { className: 'buxu-yj-kicker' },
						h2('span', null, balance && balance.source === 'apiKey' ? 'API Key 余额' : 'DeepSeek 账户余额'),
						stale ? h2('span', { className: 'buxu-yj-stale-tag' }, '未更新') : null
					),
					h2('div', { className: 'buxu-yj-hero-amount' }, balanceText),
					balance ? h2('div', { className: 'buxu-yj-wallets' },
						h2('span', null, '充值 ', h2('b', null, yjMoney(balance.toppedUp, currency))),
						h2('span', { className: 'buxu-yj-dotsep', 'aria-hidden': 'true' }, '·'),
						h2('span', null, '赠金 ', h2('b', null, yjMoney(balance.granted, currency)))
					) : null
				),
				h2('div', { className: 'buxu-yj-block' },
					h2('div', { className: 'buxu-yj-blockhead' },
						h2('span', { className: 'buxu-yj-blocktitle' }, '今日用度'),
						h2('span', { className: 'buxu-yj-chip' }, '估算'),
						h2('span', { className: 'buxu-yj-blockdate' }, dateLabel || '今天')
					),
					usage
						? h2('div', { className: 'buxu-yj-dayline' },
							h2('span', { className: 'buxu-yj-dayamount' }, usagePrefix + yjSpend(usage.amount)),
							h2('span', { className: 'buxu-yj-dayreq' }, yjCount(usage.requests) + ' 次请求')
						)
						: h2('div', { className: 'buxu-yj-muted' }, '今日用度暂不可用'),
					usage ? h2('div', { className: 'buxu-yj-tokens' },
						h2('span', null, '缓存命中 ', h2('b', null, yjCompact(usage.cacheHitTokens))),
						h2('span', null, '未命中 ', h2('b', null, yjCompact(usage.cacheMissTokens))),
						h2('span', null, '输出 ', h2('b', null, yjCompact(usage.outputTokens)))
					) : null,
					models.length ? h2('details', { className: 'buxu-yj-models' },
						h2('summary', null, '按模型明细 · ' + models.length),
						h2('div', { className: 'buxu-yj-model-list' },
							models.map((m, i) => h2('div', { key: i, className: 'buxu-yj-model-row' },
								h2('span', { className: 'buxu-yj-model-name', title: m.model }, m.model),
								h2('span', { className: 'buxu-yj-model-amt' }, m.priced && m.amount !== null ? yjSpend(m.amount) : '未定价'),
								h2('span', { className: 'buxu-yj-model-tok' }, yjCompact(m.tokens) + ' tok')
							))
						),
						usage && usage.partial
							? h2('div', { className: 'buxu-yj-note buxu-yj-note-warn' }, '未定价模型 ' + (usage.unknownModels || []).join('、') + ' 未计入金额，今日用度按「≥」显示。')
							: null
					) : null
				),
				h2('div', { className: 'buxu-yj-block buxu-yj-solar' },
					h2('div', { className: 'buxu-yj-blockhead' },
						h2('span', { className: 'buxu-yj-blocktitle' }, '峰谷尺'),
						h2('span', { className: 'buxu-yj-state is-' + period.tone },
							h2('span', { className: 'buxu-yj-dot', 'aria-hidden': 'true' }),
							h2('span', null, period.label)
						),
						h2('span', { className: 'buxu-yj-next' }, period.nextText + (period.countdown ? ' · ' + period.countdown : ''))
					),
					ruler,
					axis,
					h2('div', { className: 'buxu-yj-rule' }, '工作日 09:00–12:00、14:00–18:00 为峰价；周末与法定节假日全天谷价。')
				),
				issues.length ? h2('div', { className: 'buxu-yj-issues' },
					issues.map((it, i) => h2('div', { key: i, className: 'buxu-yj-issue' },
						(it.scope === 'balance' ? '余额：' : it.scope === 'usage' ? '用度：' : '刷新：') + it.message + (it.stale ? '（显示上次读数）' : '')
					))
				) : null,
				h2('div', { className: 'buxu-yj-foot' },
					h2('div', { className: 'buxu-yj-footrow' },
						h2('span', { className: 'buxu-yj-updated' },
							updatedAt
								? (stale ? '上次成功 ' : '更新于 ') + yjUpdated(updatedAt, nowMs)
								: (stale ? '尚未取得数据' : '读账中…')
						),
						h2('span', { className: 'buxu-yj-links' },
							linkUsage ? h2('a', { className: 'buxu-yj-link', href: linkUsage, target: '_blank', rel: 'noreferrer' }, '用量明细 ↗') : null,
							linkTopUp ? h2('a', { className: 'buxu-yj-link', href: linkTopUp, target: '_blank', rel: 'noreferrer' }, '去充值 ↗') : null
						)
					),
					h2('div', { className: 'buxu-yj-footnote' }, '今日用度为按官方价目表的估算，以平台账单为准 · 数据仅在本机处理')
				)
			)
		}

		/** 收起态：钤印「余」+ 余额 + 今日 + 峰/谷，落在标题栏右侧空白区。 */
		function YujianSlip() {
			const [open, setOpen] = React2.useState(false)
			const [nowMs, setNowMs] = React2.useState(() => Date.now())
			const [snap, setSnap] = React2.useState({ data: null, loading: true, error: null })
			const [refreshing, setRefreshing] = React2.useState(false)
			const rootRef = React2.useRef(null)
			const pullRef = React2.useRef(null)

			React2.useEffect(() => {
				let disposed = false
				let busy = false
				async function pull(force) {
					if (busy) return
					busy = true
					if (force && !disposed) setRefreshing(true)
					try {
						const response = await fetch(YJ_ROUTE, {
							method: force ? 'POST' : 'GET', cache: 'no-store', headers: { accept: 'application/json' }
						})
						let payload = null
						try { payload = await response.json() } catch (e) { payload = null }
						if (disposed) return
						if (response.ok && payload && payload.ok === true) {
							setSnap({ data: payload, loading: false, error: null })
						} else {
							const detail = payload && typeof payload.error === 'string' ? payload.error : '余笺暂时读不到账户数据'
							setSnap((prev) => ({ data: prev.data, loading: false, error: detail }))
						}
					} catch (e) {
						if (disposed) return
						setSnap((prev) => ({ data: prev.data, loading: false, error: '无法连接余笺服务' }))
					} finally {
						busy = false
						if (!disposed && force) setRefreshing(false)
					}
				}
				pullRef.current = pull
				pull(false)
				const timer = setInterval(() => {
					if (!busy && typeof document !== 'undefined' && document.visibilityState !== 'hidden') pull(false)
				}, YJ_REFRESH_MS)
				const onVisible = () => {
					if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !busy) {
						setNowMs(Date.now())
						pull(false)
					}
				}
				document.addEventListener('visibilitychange', onVisible)
				return () => {
					disposed = true
					clearInterval(timer)
					document.removeEventListener('visibilitychange', onVisible)
					if (pullRef.current === pull) pullRef.current = null
				}
			}, [])

			/* 时钟：展开时逐秒；收起时睡到下一个峰谷界点（最长 60 秒醒一次）。 */
			React2.useEffect(() => {
				let timer = null
				let stopped = false
				const tick = () => {
					if (stopped) return
					const now = Date.now()
					setNowMs(now)
					if (open) { timer = setTimeout(tick, 1000); return }
					const next = yjNextBoundary(now, yjHolidaySet(snap.data))
					const wait = next ? Math.max(1000, Math.min(60000, next.at - now + 120)) : 60000
					timer = setTimeout(tick, wait)
				}
				tick()
				return () => { stopped = true; if (timer) clearTimeout(timer) }
			}, [open, snap.data])

			React2.useEffect(() => {
				if (!open) return undefined
				const onPointerDown = (event) => {
					try {
						if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
					} catch (e) { setOpen(false) }
				}
				const onKeyDown = (event) => { if (event.key === 'Escape') setOpen(false) }
				document.addEventListener('pointerdown', onPointerDown, true)
				document.addEventListener('keydown', onKeyDown)
				return () => {
					document.removeEventListener('pointerdown', onPointerDown, true)
					document.removeEventListener('keydown', onKeyDown)
				}
			}, [open])

			const data = snap.data
			const loading = snap.loading && !data
			const errorText = snap.error ? String(snap.error) : ''
			const issues = data && Array.isArray(data.issues) ? data.issues : []
			const balance = data && data.balance ? data.balance : null
			const usage = data && data.usage ? data.usage : null
			const stale = Boolean(errorText || (data && data.stale))
			/* 「有毛病」比 stale 更宽：本次没取到、但也没有旧值可沿用（首读失败 / 只有一路失败）时
			   同样要让人看出来，而不是安安静静显示 `--`。 */
			const degraded = Boolean(stale || issues.length > 0)
			const onlySignedOut = Boolean(data && !balance && !usage && issues.length > 0 &&
				issues.every((it) => it && (it.code === 'SIGNED_OUT' || it.code === 'NO_API_KEY')))
			const holidays = React2.useMemo(() => yjHolidaySet(data), [data])
			const period = yjPeriodAt(nowMs, holidays)
			const iconKind = yjIconKind(settingsValue().yujianIcon)

			if (loading || onlySignedOut) return null
			if (!data && !errorText) return null

			const currency = balance && balance.currency ? balance.currency : 'CNY'
			const balanceText = balance ? yjMoney(balance.total, currency) : '--'
			const usagePrefix = usage ? (usage.partial ? '≥ ' : '≈ ') : ''
			const usageText = usage ? usagePrefix + yjSpend(usage.amount) : '--'
			const tip = [
				'余笺 · 点击展开明细',
				'余额：' + balanceText,
				'今日用度：' + usageText,
				'当前' + period.label + '：' + period.dayNote,
				period.next ? '下次切换：' + period.nextText + '（' + period.countdown + '）' : '暂无下次切换',
			]
			if (stale) tip.push('本次显示的是上次读数，点开看原因。')
			else if (degraded) tip.push('部分数据暂不可用，点开看原因。')
			const aria = '余笺：DeepSeek 余额 ' + balanceText + '，今日用度 ' + usageText + '，当前' + period.label + '。点击展开明细。'

			return h2(React2.Fragment, null,
				h2('style', null, YJ_CSS),
				h2('div', { className: 'buxu-yj-root', ref: rootRef, 'data-buxu-yujian': 'slip' },
					h2('button', {
						type: 'button', className: 'buxu-yj-slip', title: tip.join('\n'),
						'aria-label': aria, 'aria-haspopup': 'dialog', 'aria-expanded': open,
						'aria-controls': open ? 'buxu-yujian-paper' : undefined,
						'data-stale': stale ? 'true' : undefined,
						onClick: () => setOpen((value) => !value)
					},
						h2(YujianIcon, { kind: iconKind, size: 17 }),
						h2('span', { className: 'buxu-yj-pair' },
							h2('span', { className: 'buxu-yj-k' }, '余额'),
							h2('span', { className: 'buxu-yj-amount' }, balanceText)
						),
						h2('span', { className: 'buxu-yj-todaywrap' },
							h2('span', { className: 'buxu-yj-divider', 'aria-hidden': 'true' }),
							h2('span', { className: 'buxu-yj-pair buxu-yj-pair-today' },
								h2('span', { className: 'buxu-yj-k' }, '今日'),
								h2('span', { className: 'buxu-yj-spend' }, usageText)
							)
						),
						h2('span', { className: 'buxu-yj-period is-' + period.tone },
							h2('span', { className: 'buxu-yj-dot', 'aria-hidden': 'true' }),
							h2('span', null, period.label)
						),
						degraded ? h2('span', {
							className: 'buxu-yj-alert',
							title: stale ? '本次刷新未成功，显示上次读数' : '部分数据暂不可用，点开看原因'
						}, '!') : null,
						h2(YujianCaret)
					),
					open ? h2(YujianPaper, {
						data, balance, usage, period, nowMs, refreshing, errorText, iconKind,
						onRefresh: () => { if (pullRef.current) pullRef.current(true) }
					}) : null
				)
			)
		}

		/** 门：只在 Windows 标题栏 + 主题开启 + 余笺开关未关时挂载（否则零轮询）。 */
		function YujianGate() {
			const [, force] = React2.useState(0)
			React2.useEffect(() => {
				const off = subscribeSettings(() => force((n) => n + 1))
				let observer = null
				try {
					if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
						observer = new MutationObserver(() => force((n) => n + 1))
						observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-windows-titlebar'] })
					}
				} catch (e) { /* 忽略 */ }
				return () => {
					try { off() } catch (e) { /* 忽略 */ }
					if (observer) { try { observer.disconnect() } catch (e) { /* 忽略 */ } }
				}
			}, [])
			if (typeof document === 'undefined') return null
			if (!document.documentElement.hasAttribute('data-windows-titlebar')) return null
			if (!themeEnabled()) return null
			if (settingsValue().yujianEnabled === false) return null
			return h2(YujianSlip, null)
		}

		/* ================================================================
		 * 配置层（2026-11-05 引入 configForms）
		 *
		 * 值来自服务端 lib/index.js 的 Config schema，经 DSH 设置文档持久化。
		 * 拿不到服务（旧版/降级）时一律回落 GEO_DEFAULTS + 内置色板，
		 * 主题照常工作 —— 配置是增强，不是依赖。
		 * ================================================================ */
		/** Host 配置入口 ID：必须与 cordis.patch.yml 的 id 一致，不是 npm 包名。 */
		const SETTINGS_NS = 'ui-theme-buxu'

		/** 当前配置快照（字段见 lib/index.js 的 BuxuSettingsFields）。 */
		let buxuSettings = {}

		/**
		 * 当前配置表单（`ctx.configForms.get(ns)` 拿到的 scope）。
		 * 写设置必须经过它：`form.set(field, value)` 是官方唯一的持久化入口。
		 * 为 null 表示宿主没提供 form（旧版/降级）→ 设置只在内存里生效，不报错。
		 */
		let buxuForm = null

		/** 配置表单状态：对象存在不代表入口已服务、可写或已加载完成。 */
		let buxuFormStatus = { status: 'unavailable', writable: false, message: '配置服务尚未连接，当前改动仅作临时预览。' }
		const SETTINGS_LISTENERS = new Set()
		let settingsOperationSeq = 0

		function configStatus() { return buxuFormStatus }
		function configWritable() {
			const status = configStatus()
			return !!buxuForm && status.status === 'ready' && status.writable === true
		}
		function notifySettingsListeners() {
			for (const fn of SETTINGS_LISTENERS) {
				try { fn() } catch (e) { /* 单个订阅者不能阻断其他入口 */ }
			}
		}
		function subscribeSettings(fn) {
			SETTINGS_LISTENERS.add(fn)
			return () => SETTINGS_LISTENERS.delete(fn)
		}
		function readFormSnapshot() {
			if (!buxuForm || typeof buxuForm.getSnapshot !== 'function') return null
			try {
				const snapshot = buxuForm.getSnapshot()
				return snapshot && typeof snapshot === 'object' ? snapshot : null
			} catch (e) { return null }
		}

		/** 内容列宽度重算入口，由 'content width auto' effect 注册。 */
		let contentWidthReeval = null

		/** 取配置；拿不到就返回默认值。 */
		function settingsValue() {
			return buxuSettings && typeof buxuSettings === 'object' ? buxuSettings : {}
		}

		/** 纯视觉字段的「客户端即时生效」兜底（2026-11-21 用户反馈「点了没反应」）。
		    Host 半未重载（schema 还没有新字段 / 新配色 id）时 form.set 会被拒收、
		    store 不更新 —— 配色 / 强调色 / 推理条 / 玻璃档位这类纯视觉字段先在
		    本地生效并立即重绘，别让用户点了没反应。持久化在冷重启（Host 半重载
		    schema）后自然跟上；期间其它来源的 applySettings 若带来旧快照，
		    视觉回落到旧值 —— 与 schema 默认一致，不产生错误状态。
		    合法性兜底：palette 必须是已注册 id、glassEffect 必须是三档之一，
		    非法值直接忽略（不进本地 settings）。 */
		function applyLocalVisualPatch(kv) {
			if (!kv || typeof kv !== 'object') return
			const VISUAL = ['palette', 'accent', 'effortGradient', 'glassEffect', 'tone', 'customPalettes', 'effortParticles', 'effortParticleFx']
			const hit = VISUAL.filter((k) => Object.prototype.hasOwnProperty.call(kv, k))
			if (!hit.length) return
			if (hit.indexOf('customPalettes') >= 0) {
				try { syncCustomPalettes(kv.customPalettes) } catch (e) { /* 忽略 */ }
			}
			if (hit.indexOf('palette') >= 0 && !hasPalette(kv.palette)) return
			if (hit.indexOf('glassEffect') >= 0 && ['off', 'soft', 'full'].indexOf(kv.glassEffect) < 0) return
			buxuSettings = Object.assign({}, settingsValue(), kv)
			applyThemeTokens('local-visual:' + hit.join(','))
		}

		/* ---- 配色持久化双保险（2026-11-07）----
		   事故：冷启后 configForms 快照缺 palette 字段（探针实证
		   `effect:init palette=undefined`），read() 回落到 slate2 → 界面跳回石墨1。
		   根因是 form.set('palette', ...) 的写入未被持久化 / 服务端返回缺字段默认快照。
		   这里把用户**主动选择**的 palette 同步写一份 localStorage 兜底，
		   冷启 read() 时若服务端值非法/缺失，优先用这份备份填回。
		   只存 palette 一个字符串，不碰其它配置；所有读写都 try/catch。 */
		const PALETTE_BAK_KEY = 'dsh-theme-buxu.palette-backup'
		function readPaletteBackup() {
			try {
				const v = window.localStorage.getItem(PALETTE_BAK_KEY)
				return (v && hasPalette(v)) ? v : null
			} catch (e) { return null }
		}
		function writePaletteBackup(id) {
			if (!hasPalette(id)) return
			try { window.localStorage.setItem(PALETTE_BAK_KEY, id) } catch (e) { /* 忽略 */ }
		}
		/** 判断一次 applySettings 是否来自「用户主动换配色」，据此决定是否写备份。 */
		function isUserPaletteChoice(source) {
			return typeof source === 'string' && (
				source.indexOf('switchPalette:') === 0 ||
				source.indexOf('settings:patch:palette') >= 0
			)
		}

		/** 总开关快捷判定：关闭时所有 effect 都必须跳过工作，
		    否则 teardown 刚清掉的行内样式会被 observer 立刻写回来。 */
		function themeEnabled() {
			return settingsValue().enabled !== false
		}


		/**
		 * 应用一次配置：几何 + 色板 + 重绘。所有设置改动最终都汇到这里。
		 * @param {object} s 配置对象
		 * @param {string} source 调用来源（仅诊断用）
		 */
		function applySettings(s, source) {
			const previous = settingsValue()
			buxuSettings = s && typeof s === 'object' ? s : {}
			/* 2026-12-15：自定义配色随配置同步进 PALETTES / PAPER_TILES */
			try { syncCustomPalettes(buxuSettings.customPalettes) } catch (e) { /* 忽略 */ }
			/* 2026-12-05：老配置一次性迁移 —— accentOwnedByUser / effortOwnedByUser
			   改成「只信标记」后，老配置里「值已被用户改过、但没有 *UserSet 字段」
			   的状态需要固化成标记，否则会丢用户设置。
			   只在字段**缺失**（undefined）时推断一次并写回；字段一旦存在（true/false）
			   就完全尊重它，「恢复跟随配色」按钮因此能正常工作。 */
			try {
				const migration = Object.assign({},
					migrateLegacyAccentOwnership(buxuSettings) || {},
					migrateLegacyEffortOwnership(buxuSettings) || {})
				if (Object.keys(migration).length) {
					buxuSettings = Object.assign({}, buxuSettings, migration)
					/* 写回 Host 让迁移跨重启生效；失败不影响本次渲染（本地已生效）。 */
					if (typeof persistSettings === 'function') {
						persistSettings(migration, 'settings:migrate-userSet').catch(() => {})
					}
				}
			} catch (e) { /* 迁移失败不影响主题其余功能 */ }
			/* 用户主动选配色时立刻备份：不等 form.set 的异步结果，
			   即使服务端写入被拒/冷启丢字段，本地这份也能把选择找回来。 */
			if (isUserPaletteChoice(source)) {
				try { writePaletteBackup(buxuSettings.palette) } catch (e) { /* 忽略 */ }
			}
			applyGeometryFromSettings(buxuSettings)
			notifySettingsListeners()
			applyThemeTokens('applySettings:' + (source || '?'))
			/* 内容列宽度的上限/跟随开关不体现在 CSS 里，
			   必须让那个 effect 重新算一次（它是副作用式的，没有声明式依赖）。
			   2026-11-27 换肤提速：列宽只跟下面三个字段有关，原来每次 applySettings
			   都重算 —— 换配色也会在下一帧做一次 getComputedStyle +
			   getBoundingClientRect 强制测量。字段没变就不算（宿主尺寸变化由
			   resize / ResizeObserver 覆盖）。 */
			if (typeof contentWidthReeval === 'function' &&
				(previous.contentMaxWidth !== buxuSettings.contentMaxWidth ||
					previous.contentFollowWindow !== buxuSettings.contentFollowWindow ||
					previous.enabled !== buxuSettings.enabled)) {
				try { contentWidthReeval() } catch (e) { /* 忽略 */ }
			}
		}


		/**
		 * 色底上的前景色：取黑 / 白里对比度更高的那个。
		 *
		 * 2026-12-05 修复：原实现用魔法阈值 `luminance > 0.35 ? '#161616' : '#FFFFFF'`。
		 *   黑白等对比度的真实交叉点是 **L = 0.1791**
		 *   （由 (1.05)/(L+0.05) = (L+0.05)/0.05 解出），0.35 把 0.1791~0.35
		 *   这一整段都判成了白字。实测 8 套配色里有 4 套低于 4.5:1：
		 *     藏青   #5D8AC6 (L=0.2458) → 白 3.55:1 ❌（黑 5.10:1）
		 *     石墨紫 #9681CF (L=0.2669) → 白 3.31:1 ❌（黑 5.46:1）
		 *     曜黑   #D24B45 (L=0.1916) → 白 4.35:1 ❌（黑 4.16:1，两个都不过 4.5）
		 *     栗木   #D97E3F (L=0.3003) → 白 3.00:1 ❌（黑 6.04:1）
		 *   栗木最严重：3.00:1 恰好等于非文字下限，低于正文 4.5:1。
		 *
		 * 现在不再用阈值，**直接算两个候选的对比度取高者** —— 不会因为
		 * 调色板新增颜色而再次漂移。曜黑那种「两个都不过 4.5」的情况
		 * 取高者（黑 4.16:1）已是理论最优，要过 4.5 得改 accent 本身（见 M2）。
		 */
		function accentForeground(hex) {
			const match = typeof hex === 'string' && hex.match(/^#([0-9a-f]{6})$/i)
			if (!match) return '#FFFFFF'
			const n = parseInt(match[1], 16)
			const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
				const c = v / 255
				return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
			})
			const L = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
			/* 对比度 = (Lhi + 0.05) / (Llo + 0.05)。
			 * 白色 L=1 → 1.05/(L+0.05)；深灰 #161616 L≈0.008 → (L+0.05)/0.058。
			 * 取两者较大者，等价于比较 1.05/(L+0.05) 与 (L+0.05)/0.058。 */
			const white = 1.05 / (L + 0.05)
			const dark = (L + 0.05) / 0.058
			return dark > white ? '#161616' : '#FFFFFF'
		}

		/* ================================================================
		 * 色板后处理：在「基础色板」上叠加用户偏好
		 *
		 * 用户只调两个高层旋钮，不逐个改 46 个颜色：
		 *   accent  强调色 —— 直接替换 accent 键
		 *   tone    灰阶倾向 —— cool/warm 给中性灰加极轻微色偏
		 *
		 * 这样色板本身保持纯净（作者给什么就是什么），
		 * 用户偏好作为一层薄薄的覆盖，且随时可撤销回「原色」。
		 * ================================================================ */
		const TONE_TINT = {
			neutral: null,
			cool: { r: 0, g: 4, b: 12 },   // 偏冷：蓝多一点
			warm: { r: 10, g: 3, b: -6 }   // 偏暖：红多一点、蓝少一点
		}

		const TINTABLE = ['bgBase', 'bg1', 'bg2', 'bg3', 'sidebar', 'composer',
			'bubble', 'right', 'card', 'select', 'hover', 'panelEdge', 'cardBorder']

		/** 给 #RRGGBB 加偏移，保持饱和度和亮度不被压爆。 */
		function shiftHex(hex, d) {
			if (typeof hex !== 'string' || hex[0] !== '#' || hex.length !== 7) return hex
			const n = parseInt(hex.slice(1), 16)
			const clamp = (v) => Math.max(0, Math.min(255, v))
			const r = clamp(((n >> 16) & 255) + d.r)
			const g = clamp(((n >> 8) & 255) + d.g)
			const b = clamp((n & 255) + d.b)
			return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0').toUpperCase()
		}

		/**
		 * 在基础色板上应用 accent / tone。
		 *
		 * 2026-11-18（方案 B）：强调色改为**默认跟随配色方案**。
		 *   · s.accentUserSet !== true → 用色板自带的 accent（palette.accent）
		 *     没有自带值时退回 base.accent（色板 colors.accent）
		 *   · s.accentUserSet === true → 用用户自己设的 s.accent，永久不覆盖
		 * 这样切换配色时强调色会一起变，整体主题不会「只有底色变了」。
		 * @param {object} base 色板 colors（已含 palette.accent 的坑位由调用方注入）
		 * @param {object} s 配置
		 * @returns {object} 新色板（不改原对象）
		 */
		/** 用户是否「真正设过」强调色。
		 *
		 * 2026-12-05 修复「恢复跟随配色」自锁：
		 *   原实现在 `accentUserSet !== true` 时用「值 ≠ 默认橙 #F56619」推断用户设过。
		 *   这与设置页的「恢复跟随配色」按钮互相锁死 ——
		 *   按钮执行 `patch({ accentUserSet: false, accent: effectiveAccent({...s, accentUserSet:false}) })`，
		 *   而 effectiveAccent 在 accentUserSet=false 时**又**走推断分支，
		 *   把同一个非默认橙再判成「用户设过」→ 按钮写回原值 → 点了没反应。
		 *   实测（把函数抽出执行）：
		 *     用户色 #A5ADB6 → 按钮写入 #A5ADB6 → 点之后仍 #A5ADB6 ❌（宣纸自带应为 #8D5E35）
		 *     用户色 #22AA66 → 按钮写入 #22AA66 → 点之后仍 #22AA66 ❌
		 *     用户色 #D24B45 → 按钮写入 #D24B45 → 点之后仍 #D24B45 ❌
		 *
		 * 现在：只信显式标记 `accentUserSet`。老配置（没有该字段、但 accent 已被
		 * 用户改过）的兼容改由**一次性迁移**处理 —— 见 migrateLegacyAccentOwnership：
		 * 它在读到「accentUserSet 字段缺失」时把推断结果**写进配置**，之后一律看标记。
		 * 这样既不丢老用户设置，也不让推断继续锁死按钮。
		 */
		function accentOwnedByUser(s) {
			if (!s) return false
			return s.accentUserSet === true
		}
		/**
		 * 老配置迁移：只在「accentUserSet 字段根本不存在」时推断一次并写回配置。
		 * 2026-12-05：这是 accentOwnedByUser 改成「只信标记」后的老用户兜底。
		 *
		 * 判据：schema 的 `.default(false)` 会给老配置补上 `accentUserSet: false`，
		 * 所以「字段缺失」在客户端快照里表现为 `undefined`（settingsFromSnapshot 的
		 * Object.assign 用 DEFAULTS_FOR_UI 兜底，而 DEFAULTS_FOR_UI 里没有这个键）。
		 *
		 * @param {object} s 当前配置快照
		 * @returns {object|null} 需要写回的迁移字段；不需要迁移返回 null
		 */
		function migrateLegacyAccentOwnership(s) {
			if (!s || s.accentUserSet !== undefined) return null
			const looksUserSet = typeof s.accent === 'string' &&
				/^#[0-9A-Fa-f]{6}$/.test(s.accent) &&
				s.accent.toUpperCase() !== DEFAULT_ACCENT_FALLBACK
		 	/* 老配置里 accent 是用户改过的 → 固化标记，之后按钮能正常工作 */
			return looksUserSet ? { accentUserSet: true } : null
		}
		function colorize(base, s) {
			const out = Object.assign({}, base)
			const tone = s && s.tone
			const d = TONE_TINT[tone]
			if (d) {
				for (const k of TINTABLE) {
					if (out[k]) out[k] = shiftHex(out[k], d)
				}
			}
			/* 否则保留 base.accent —— 调用方已把 palette.accent 注进去 */
			return out
		}
		/** 取某套配色「实际生效」的颜色（2026-11-18 补）。
		 *
		 *  之前两处缩略图直接调 colorize(PALETTES[id].colors, s)，
		 *  没有注入顶层 palette.accent，导致设置页缩略图显示的是
		 *  colors.accent（旧值），而实际切换后用的是顶层 accent —— 两者不一致。
		 *  这里统一处理：注入顶层 accent → colorize（含 tone 与用户覆盖）。
		 *  2026-11-27 换肤提速：结果只取决于 id + tone + accent + accentUserSet，
		 *  输入不变就返回**同一个对象**，让 React.memo(PaletteOption) 的浅比较命中 ——
		 *  换肤弹窗一次点击只重渲染「选中态变了」的两张卡，其余 6 张（各 ~90 个
		 *  SVG 节点）整段跳过。返回值按只读对待；PALETTES 静态，缓存上限 =
		 *  配色数 × 偏好组合，无需淘汰。
		 *  @param {string} id 配色 id
		 *  @param {object} st 配置（默认取 settingsValue()）
		 */
		const _paletteColorCache = new Map()
		const PALETTE_COLOR_CACHE_MAX = 256
		function resolvePaletteColors(id, st) {
			const pal = PALETTES[id]
			if (!pal) return {}
			const cfg = st || settingsValue()
			const key = id + '|' + (cfg && cfg.tone || '') + '|' + (cfg && cfg.accent || '') +
				'|' + (cfg && cfg.accentUserSet ? 1 : 0) +
				/* 2026-12-15：自定义配色可原地改色（同 id 不同色），缓存键纳入底色与配色强调色 */
				'|' + ((pal.colors && pal.colors.bgBase) || '') + '|' + (pal.accent || '')
			const hit = _paletteColorCache.get(key)
			if (hit) {
				/* 命中时移到末尾（最近使用），超出上限时从最旧开始淘汰 */
				_paletteColorCache.delete(key)
				_paletteColorCache.set(key, hit)
				return hit
			}
			const base = pal.accent
				? Object.assign({}, pal.colors, { accent: pal.accent })
				: pal.colors
			const out = colorize(base, cfg)
			if (_paletteColorCache.size >= PALETTE_COLOR_CACHE_MAX) {
				const oldest = _paletteColorCache.keys().next().value
				if (oldest !== undefined) _paletteColorCache.delete(oldest)
			}
			_paletteColorCache.set(key, out)
			return out
		}



		/** 一张可选卡片（缩略图 + 标题 + 选中态）。 */
		function ChoiceCard(props) {
			const { selected, title, subtitle, onSelect, children, disabled, onRemove, removeDisabled, removeTitle } = props
			const [hover, setHover] = React2.useState(false)
			const style = {
				position: 'relative',
				display: 'flex',
				flexDirection: 'column',
				gap: '6px',
				padding: '6px',
				borderRadius: '8px',
				cursor: disabled ? 'default' : 'pointer',
				opacity: disabled ? 0.45 : 1,
				border: '2px solid ' + (selected
					? 'var(--buxu-user-accent)'
					: (hover ? 'var(--dsw-alias-border-l2)' : 'transparent')),
				background: hover && !disabled ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
				transition: 'border-color .12s, background .12s'
			}
			return h2(
				'div',
				{
					style,
					role: 'button',
					tabIndex: disabled ? -1 : 0,
					'aria-disabled': !!disabled,
					'aria-pressed': !!selected,
					onClick: disabled ? undefined : onSelect,
					onKeyDown: (e) => {
						if (disabled) return
						if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect && onSelect() }
					},
					onMouseEnter: () => setHover(true),
					onMouseLeave: () => setHover(false)
				},
				children,
				h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '1px', paddingLeft: '2px' } },
					h2('span', { style: { fontSize: '12px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)' } }, title),
					subtitle ? h2('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, subtitle) : null
				),
				selected
					? h2('span', {
						style: {
							/* 2026-12-15：选中勾移到左上 —— 右上让给「删除」按钮，
							   两颗圆钮分居两角才不会叠在一起。 */
							position: 'absolute', top: '10px', left: '10px',
							width: '16px', height: '16px', borderRadius: '50%',
							background: 'var(--buxu-user-accent)',
							color: 'var(--buxu-user-accent-contrast)', fontSize: '11px', lineHeight: '16px',
							textAlign: 'center', fontWeight: 700
						}
					}, '✓')
					: null
				, typeof onRemove === 'function'
					? h2('button', {
						type: 'button',
						'data-buxu-palette-remove': title || '',
						title: removeTitle || '从列表中删除',
						'aria-label': removeTitle || ('删除 ' + (title || '')),
						disabled: !!removeDisabled,
						onClick: (e) => {
							if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
							if (removeDisabled) return
							onRemove()
						},
						style: {
							position: 'absolute', top: '8px', right: '8px',
							width: '18px', height: '18px', borderRadius: '50%',
							border: '1px solid var(--dsw-alias-border-l2)',
							background: 'var(--dsw-alias-bg-layer-3)',
							color: 'var(--dsw-alias-label-secondary)',
							fontSize: '12px', lineHeight: '1', padding: '0',
							display: 'flex', alignItems: 'center', justifyContent: 'center',
							cursor: removeDisabled ? 'not-allowed' : 'pointer',
							opacity: removeDisabled ? 0.35 : 1
						}
					}, '×')
					: null
			)
		}

		/**
		 * 开关样式控件（2026-11-06）：替代原生 checkbox。
		 * 用真实 <button role="switch" aria-checked>，键盘可达、
		 * 点击整条轨道切换；视觉是「轨道 + 滑块」而非勾选框。
		 */
		function Toggle({ checked, onChange, label, dataAttr }) {
			const track = {
				position: 'relative', display: 'inline-flex', alignItems: 'center',
				width: '36px', height: '20px', flex: 'none',
				borderRadius: '10px', cursor: 'pointer', padding: '0',
				border: '1px solid ' + (checked
					? 'var(--buxu-user-accent)'
					: 'var(--dsw-alias-border-l2)'),
				background: checked
					? 'var(--buxu-user-accent)'
					: 'var(--dsw-alias-bg-layer-2)',
				transition: 'background-color 140ms ease, border-color 140ms ease',
				boxSizing: 'border-box'
			}
			const knob = {
				position: 'absolute', top: '2px',
				left: checked ? '18px' : '2px',
				width: '14px', height: '14px', borderRadius: '50%',
				background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
				transition: 'left 140ms ease', pointerEvents: 'none'
			}
			const btnProps = {
				type: 'button', role: 'switch', 'aria-checked': checked,
				'aria-label': label, style: track,
				onClick: () => onChange(!checked)
			}
			if (dataAttr) btnProps[dataAttr] = ''
			const toggle = h2('button', btnProps, h2('span', { style: knob }))
			return h2('label', {
				style: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', cursor: 'pointer' }
			}, toggle, h2('span', null, label))
		}

		/**
		 * 设置页分区容器（2026-11-07 用户要求「明确区域分区」）。
		 * 每个大区有编号 + 标题 + 一句作用说明，内容放在浅底卡片里，
		 * 大区之间有分隔线，用户一眼能看出各区块负责什么。
		 */
		/** 2026-11-14 重设计：去掉金色编号块（颜色杂乱、分不出主次），
		    标题前用一个中性灰小竖条做「区域标记」；卡片边框加强、
		    背景与边框拉开层次。强调色只留给激活态控件。 */
		/** 分区容器。
		    2026-12-10 布局重排：去掉「灰底大块 + 边框」，改为**无框 + 留白分层**。
		    原来六个 Section 各是一个圆角灰块，视觉上像六块补丁贴在一起，
		    而且块与块之间靠 gap 区分，层级很弱。现在：
		      · 分区之间只用留白 + 一条更弱的分隔线；
		      · 标题用 13px/600 + 左侧 2px 短竖条做锚点；
		      · 内容区不再套底色，控件直接贴在页面上（输入卡本身已有底色，
		        再套一层会形成「块中块」，灰上加灰）。
		    `bare` 为真时连分隔线也不画（用于紧跟组标题的第一个分区）。 */
		function Section({ number, title, desc, children, bare }) {
			return h2('section', {
				'aria-label': title,
				style: {
					display: 'flex', flexDirection: 'column', gap: '12px',
					paddingTop: bare ? '0' : '18px',
					borderTop: bare ? 'none' : '1px solid var(--dsw-alias-border-l1)'
				}
			},
				h2('div', { style: { display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' } },
					h2('span', {
						style: { width: '2px', height: '13px', borderRadius: '1px', flex: 'none',
							background: 'var(--buxu-user-accent)', opacity: '0.75',
							alignSelf: 'center' }
					}),
					h2('h3', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', margin: 0 } }, title),
					desc ? h2('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, desc) : null
				),
				h2('div', {
					style: { display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '0' }
				}, children)
			)
		}
		/** 分区内的子组标题（用于大区里再分小块）。 */
		function GroupTitle({ label, desc }) {
			return h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
				h2('div', { style: { fontSize: '12px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, label)
			)
		}

		/* ================================================================
		 * 会话手动标记（2026-11-12）
		 *
		 * 右键菜单两项走官方 sidebar.workspaces.session.menu.item 槽；
		 * 会话前小标走官方 sidebar.session.row.leading 槽（16px inline 单元格）。
		 * 两者都只消费官方传入的 props，不写组件外 DOM，符合 practices.md:36。
		 * 标记值从 settingsValue() 读（configForms 持久化），并通过
		 * subscribeSettings 订阅变化，切换后立即刷新。
		 * ================================================================ */

		/** 用订阅让函数组件随设置变化重渲染（与 BuxuSettingsPage 同构）。 */
		function useSessionMarks() {
			const [, setTick] = React2.useState(0)
			React2.useEffect(() => subscribeSettings(() => setTick((n) => n + 1)), [])
			return readSessionMarks()
		}

		/** 小标的公共容器：与官方状态圆点同量级，居中、不发光、不占位空白。 */
		function SessionMarkGlyph({ kind }) {
			const size = SESSION_MARK_SIZE + 'px'
			const color = sessionMarkColor(kind)
			const common = {
				width: size, height: size, flex: 'none',
				display: 'block', background: color,
				opacity: SESSION_MARK_OPACITY,
				/* 菱形用 45° 旋转，外接盒仍是 6px，视觉面积与官方 6px 圆点同量级 */
				transform: kind === 'important' ? 'rotate(45deg)' : 'none',
				borderRadius: '1px'
			}
			return h2('span', {
				'data-buxu-session-mark': kind,
				'aria-hidden': 'true',
				title: kind === 'important' ? '重要' : '待办',
				style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
					width: size, height: size, flex: 'none' }
			}, h2('span', { style: common }))
		}

		/** leading 槽组件：按当前会话标记渲染 ◆ / ■；无标记返回 null（前面什么都没有）。 */
		function SessionMarkLeading(props) {
			const id = props && props.sessionId
			useSessionMarks()
			if (!id) return null
			const mark = sessionMarkOf(id)
			if (!mark) return null
			const showImportant = mark === 'important' || mark === 'both'
			const showTodo = mark === 'todo' || mark === 'both'
			return h2('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '2px' } },
				showImportant ? h2(SessionMarkGlyph, { kind: 'important' }) : null,
				showTodo ? h2(SessionMarkGlyph, { kind: 'todo' }) : null
			)
		}

		/** 右键菜单项：切换「待办」或「重要」，文案随当前状态变化。 */
		function SessionMarkMenuItem(props) {
			const id = props && props.sessionId
			const bit = props && props.bit
			const useMenuOpenState = props && props.useMenuOpenState
			useSessionMarks()
			if (!id || (bit !== 'todo' && bit !== 'important')) return null
			const mark = sessionMarkOf(id)
			const active = bit === 'todo'
				? (mark === 'todo' || mark === 'both')
				: (mark === 'important' || mark === 'both')
			const label = bit === 'todo'
				? (active ? '取消待办' : '显示待办')
				: (active ? '取消重要' : '标记重要')
			const onClick = () => {
				toggleSessionMark(id, bit)
				/* 官方菜单要求点完关闭；useMenuOpenState 由槽位注入，可能缺失则静默 */
				try {
					if (typeof useMenuOpenState === 'function') {
						const [, setOpen] = useMenuOpenState()
						if (typeof setOpen === 'function') setOpen(false)
					}
				} catch (e) { /* 忽略 */ }
			}
			/* 与官方 primitives.Menu 一致：14px 图标 + 6px gap + 13px 字 + 34px 行高。
			   2026-11-12：删掉原先那个 6px 状态色实心块 —— 它既不是官方菜单样式，
			   又和新增的 16px 图标重复，两个图标并排显得乱。激活态改用图标描边色
			   表达（--dsw-alias-menu-icon 之外再叠一点强调色），不再画实心小标。 */
			const button = h2('button', {
				type: 'button', role: 'menuitem', 'data-buxu-menu-item': '1', onClick,
				style: { display: 'flex', alignItems: 'center', gap: '6px', width: '100%',
					padding: '6px 8px', minHeight: '34px', boxSizing: 'border-box',
					background: 'transparent', border: '0',
					color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '13px',
					lineHeight: '20px', cursor: 'pointer', textAlign: 'left' }
			},
				h2(MenuItemIconSlot, { kind: bit, active }),
				label
			)
			/* 官方在「复制 Session ID」前、以及「归档会话」前都有分隔线
			   （primitives Menu CSS：height .5px / margin 3px 8px /
			   background var(--dsw-alias-border-l2)）。插件三项是外部 legacy 行，
			   官方不会自动给加，所以在第一项「显示待办」前补一条同样的分隔线，
			   让官方项与插件项之间的边界和官方内部边界一致。
			   只挂在 todo（第一项）前，important / 复制两项不加，避免出现两条。 */
			if (bit !== 'todo') return button
			return h2('div', { 'data-buxu-menu-wrap': 'first' },
				h2('div', { role: 'separator', 'data-buxu-menu-separator': '1',
					style: { height: '0.5px', margin: '3px 8px',
						background: 'var(--dsw-alias-border-l2)' } }),
				button
			)
		}

		/* 会话右键菜单项的线性小图标（2026-11-12，2026-11-13 校正尺寸）
		   会话右键菜单用的是 primitives.Menu（不是账号菜单），实测 CSS：
		   ._itemIcon_1p5el_165 { width:14px;height:14px; svg 14×14 }，
		   ._item_1p5el_105 { gap:6px;min-height:34px;padding:6px 8px;
		   font-size:13px;line-height:20px }。
		   之前误用 AccountMenu 的 16/8/40/14，图标偏大、文字偏右、行距偏疏，
		   用户反馈「排整齐」后按此处真实数值统一。
		   插件不能 require 官方图标包（practices.md:35），按同一契约自绘。 */
		function MenuItemIcon({ kind, inheritColor }) {
			const common = {
				width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
				stroke: 'currentColor', 'stroke-width': '1.3',
				'stroke-linecap': 'round', 'stroke-linejoin': 'round',
				'aria-hidden': 'true', flex: 'none',
				style: { display: 'block', width: '14px', height: '14px',
					/* inheritColor=真时交给父 span 决定颜色（激活态染色），
					   否则用官方菜单图标色 */
					color: inheritColor ? 'inherit' : 'var(--dsw-alias-menu-icon, var(--dsw-alias-label-tertiary))' }
			}
			if (kind === 'todo') {
				return h2('svg', Object.assign({}, common, { 'data-buxu-menu-icon': 'todo' }),
					h2('rect', { x: 3.5, y: 3.5, width: 9, height: 9, rx: 1.5 }))
			}
			if (kind === 'important') {
				return h2('svg', Object.assign({}, common, { 'data-buxu-menu-icon': 'important' }),
					h2('path', { d: 'M8 2 L14 8 L8 14 L2 8 Z' }))
			}
			if (kind === 'copy') {
				/* 两个叠加圆角方框 = 复制到另一处，与官方 fork/copy 线性同构 */
				return h2('svg', Object.assign({}, common, { 'data-buxu-menu-icon': 'copy' }),
					h2('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.5 }),
					h2('path', { d: 'M10.5 3.5 H4 A1.5 1.5 0 0 0 2.5 5 V11.5' }))
			}
			if (kind === 'workspace') {
				/* 工作区：文件夹线性图标，与官方「在文件夹显示」同构 */
				return h2('svg', Object.assign({}, common, { 'data-buxu-menu-icon': 'workspace' }),
					h2('path', { d: 'M2.5 4.5 A1 1 0 0 1 3.5 3.5 H6.5 L8 5 H12.5 A1 1 0 0 1 13.5 6 V11.5 A1 1 0 0 1 12.5 12.5 H3.5 A1 1 0 0 1 2.5 11.5 Z' }))
			}
			if (kind === 'chevron') {
				/* 子菜单右箭头：官方 IconChevron* 同款细线 */
				return h2('svg', Object.assign({}, common, { 'data-buxu-menu-icon': 'chevron',
					width: 12, height: 12, viewBox: '0 0 16 16',
					style: Object.assign({}, common.style, { width: '12px', height: '12px',
						marginLeft: 'auto', opacity: 0.7 }) }),
					h2('path', { d: 'M6 3.5 L10.5 8 L6 12.5' }))
			}
			return null
		}
		
		/* 菜单项统一的「图标位」：14px 槽，和官方 primitives.Menu 对齐。
		   active 时只给线性图标染一点强调色（opacity 0.7，不画实心、不发光），
		   用于区分「已标记 / 未标记」，保持锦上添花不喧宾夺主。 */
		function MenuItemIconSlot({ kind, active }) {
			const tint = active ? sessionMarkColor(kind) : null
			return h2('span', { style: { width: '14px', height: '14px', flex: 'none',
				display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
				color: tint || undefined, opacity: tint ? 0.85 : undefined } },
				h2(MenuItemIcon, { kind, inheritColor: !!tint }))
		}

		/* ================================================================
		 * 回退对话：每条用户消息操作栏内联 ↶ 按钮（2026-12-15 迁官方槽）
		 *
		 * 位置：官方 0.3.0 新增公开槽 conversation.chat.user-actions
		 * （dsh-client-ui-chat 的 UserMessageNodeView：node.kind==='user' 且有
		 * messageId 时 renderSlot 该槽，输出作为 extraActions 放进
		 * MessageIconActions，位于 copy 与 branch 之间 —— 与旧 hack 落点一致）。
		 * 条目 ownerProps.messageId + 标准 props（sessionId/inputActions/useChat）。
		 *
		 * 旧实现（2026-11-14 ~ 2026-12-14）：扫描 conversation.chat.node 内部
		 * entry → 改写 entry.component → cloneElement 注入。依赖 5 个未公开
		 * 契约（StoredEntry.component、priority===0、row.props.actions、
		 * extraActions 形状、entries()/subscribe()），已全部移除。
		 *
		 * 行为差异（诚实记录）：
		 *   · steering（加塞消息）行不再有按钮 —— 官方槽只覆盖 user kind；
		 *     Host 半 planRewind 本就永远回退到最后一条真人消息，steering 按钮
		 *     的语义是错的。
		 *   · ↶ 只出现在最新一条 user 消息上 —— 旧行上每行都有按钮但行为都是
		 *     「回退到最后一条」，旧行按钮是误导。
		 *   · 回填输入框走条目收到的 inputActions.setDraft（公开契约），
		 *     文本经 useChat 按 messageId 取该 user 节点的 content text；
		 *     焦点恢复仍走 conversation.input.for(scope).focus 服务路径。
		 * ================================================================ */

		/** 按 messageId 在 ChatSnapshot（公开契约 order/nodes）里找 user 节点。 */
		function rewindNodeOf(snapshot, messageId) {
			try {
				if (!snapshot || !snapshot.nodes || typeof snapshot.nodes.get !== 'function' || !Array.isArray(snapshot.order)) return null
				for (const key of snapshot.order) {
					const n = snapshot.nodes.get(key)
					if (n && n.kind === 'user' && n.data && n.data.messageId === messageId) return n
				}
			} catch (e) { /* 忽略 */ }
			return null
		}

		/** 该 messageId 是否是最后一条 user 消息（快照不可用时按 true 处理）。 */
		function rewindIsLatestOf(snapshot, messageId) {
			try {
				if (!snapshot || !snapshot.nodes || typeof snapshot.nodes.get !== 'function' || !Array.isArray(snapshot.order)) return true
				for (let i = snapshot.order.length - 1; i >= 0; i--) {
					const n = snapshot.nodes.get(snapshot.order[i])
					if (n && n.kind === 'user' && n.data) return n.data.messageId === messageId
				}
			} catch (e) { /* 忽略 */ }
			return true
		}

		/** 节点文本：content 的 text block join（照官方 contentParts 的形状）。 */
		function rewindTextOf(node) {
			try {
				const content = node && node.data && Array.isArray(node.data.content) ? node.data.content : []
				return content.map((b) => b && b.type === 'text' && typeof b.text === 'string' ? b.text : '').join('')
			} catch (e) { return '' }
		}

		/** 恢复输入框焦点（官方服务路径；旧 rewindFillComposer 的 focus 部分）。 */
		function rewindFocusComposer(ctx, sessionId) {
			try {
				const conversation = ctx.get('conversation')
				const sessions = ctx.get('sessions')
				if (!conversation || !conversation.input || !sessions || typeof sessions.scope !== 'function') return
				const scope = sessions.scope(sessionId)
				if (!scope) return
				const input = conversation.input.for(scope)
				if (input && typeof input.focus === 'function') input.focus()
			} catch (e) { /* 忽略 */ }
		}

		/** ↶ 按钮（user-actions 槽条目）：自绘 15px 线性 SVG，不 require 官方 primitives。
		    hooks 必须无条件先调（useChat 是官方 seat 注入的标准 prop，恒为函数）。 */
		function BuxuRewindEntry(props) {
			const ctx = props && props.ctx
			const messageId = props && props.messageId
			const sessionId = props && props.sessionId
			const inputActions = props && props.inputActions
			const useChat = props && typeof props.useChat === 'function'
				? props.useChat
				: function () { return undefined }   /* 桩：standardProps 缺失时不让聊天区白屏 */
			const [busy, setBusy] = React2.useState(false)
			const node = useChat((s) => rewindNodeOf(s, messageId))
			const isLatest = useChat((s) => rewindIsLatestOf(s, messageId))
			if (!ctx || !messageId || !sessionId || !isLatest) return null
			/* 2026-11-15 真机反馈「点撤销没反应」：和冷启动按钮同款坑。
			   Client 半必须用 ctx.remote.commands.execute 属性链（官方 ui-plan
			   写法），ctx.get('remote') 取到的对象不带注入的嵌套属性，
			   .commands 访问会抛 without inject 并被下面的 catch 静默吞掉。
			   exports.inject 已声明 'remote' + 'remote.commands'。 */
			const onClick = async () => {
				if (busy) return
				setBusy(true)
				try {
					if (!ctx.remote || !ctx.remote.commands ||
						typeof ctx.remote.commands.execute !== 'function') return
					const result = await Promise.resolve(
						ctx.remote.commands.execute(sessionId, '/buxu-rewind', []))
					/* commands/execute 对未注册命令返回 value:undefined，别误判成功 */
					if (result && result.ok && result.value !== undefined) {
						const text = rewindTextOf(node)
						if (text && inputActions && typeof inputActions.setDraft === 'function') {
							inputActions.setDraft(text)
						}
						rewindFocusComposer(ctx, sessionId)
					}
				} catch (e) { /* 静默：命令不可用/失败不弹错、不动界面 */ }
				finally { setBusy(false) }
			}
			return h2('button', {
				type: 'button', 'data-buxu-rewind': 'action', onClick: onClick,
				/* 官方契约：条目带 data-action-ongoing 时，操作栏在动作运行期间保持可见 */
				'data-action-ongoing': busy ? '' : undefined,
				title: '回退这条消息（内容放回输入框）',
				'aria-label': '回退这条消息', disabled: busy,
				style: {
					display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
					width: '24px', height: '24px', padding: '0', flex: 'none',
					border: '0', borderRadius: '4px', cursor: busy ? 'default' : 'pointer',
					background: 'transparent', color: 'var(--dsw-alias-label-tertiary)',
					opacity: busy ? 0.5 : 1
				}
			}, h2('svg', {
				width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none',
				stroke: 'currentColor', 'stroke-width': '1.25',
				'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
			},
				h2('path', { d: 'M6.5 2.5 2.5 6.5l4 4' }),
				h2('path', { d: 'M2.5 6.5h7a4 4 0 0 1 4 4v1.5' })
			))
		}

		/* ================================================================
		 * 右上角「重载页面」按钮（2026-11-13）
		 *
		 * 槽 conversation.session.header.utilities：list / scope:session /
		 * replaceRisk:none，官方右上角日程/Forge/共享三个按钮都挂这里。
		 * 行为用官方同款 globalThis.location.reload()（settings-general 的
		 * reloadPage、liveshare 的 act('reload') 都这么写），重载整个 renderer
		 * 会重新执行全部 Client 插件代码，让刚部署的 client.js / 新配置生效。
		 *
		 * 诚实边界：app 级冷重启（换 Host 半、清 dsh-auth-* cookie）做不到 ——
		 * app.relaunch() 只在 development 菜单、ipcRenderer 未暴露、bat 在 DSH
		 * 运行时会 SKIP。故点击前弹确认，附完整冷重启指引 + 复制命令。
		 * 样式对齐官方 HeaderButton.module.css：28px 图标按钮、secondary 字色、
		 * hover 走 --dsw-alias-interactive-bg-hover。零官方 require。
		 * ================================================================ */
		/* 用户提供的重启图标（234.png）：红底白色回转箭头圆形，
		   214×214 原图 → LANCZOS 压成 28×28 PNG 内联 data URL（零外部资源依赖）。
		   放在右上角 28px 按钮里，替换原来的自绘线性 SVG。 */
		const RELOAD_ICON_DATA = 'data:image/png;base64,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'

		const HOT_RELOAD_ROUTE = '/dsh-theme-buxu/hot-reload'
		const HOT_RELOAD_STATUS_ROUTE = '/dsh-theme-buxu/hot-reload-status'

		function ReloadPageButton(props) {
			const ctx = props && props.ctx
			const sessionId = props && props.sessionId
			const [confirming, setConfirming] = React2.useState(false)
			const [anchorRect, setAnchorRect] = React2.useState(null)
			const [status, setStatus] = React2.useState('')
			/* 2026-11-18：二次确认态。点「重启应用」先跑前置检查，
			   通过才把 askingRestart 置 true 显示确认块。 */
			const [askingRestart, setAskingRestart] = React2.useState(false)
			/* 2026-12-25：热重载也有二次确认态，避免在生成回复时误点。 */
			const [askingHot, setAskingHot] = React2.useState(false)
			const [busy, setBusy] = React2.useState(false)
			const triggerRef = React2.useRef(null)
			/* 弹窗容器 ref：打开后把焦点移到这里，避免焦点落在第一个条目上。 */
			const dialogRef = React2.useRef(null)
			const doReload = () => {
				try { globalThis.location.reload() } catch (e) { /* 忽略 */ }
			}
			/* 调 Host 半命令（演练 / 真冷启动）。sessionId 由槽 standardProps 注入。
			   2026-11-14 真机报错「cannot get property ... without inject」：
			   Client 半不能用 get 方法取 remote 服务，必须按官方 ui-plan 的写法
			   用属性链访问命令服务，并在 exports.inject 声明对应依赖。 */
			const runRestart = async (dryRun) => {
				if (busy) return
				/* 2026-11-15 用户反馈「等这几秒不踏实」：点按钮后立刻给进度反馈，
				   不要等命令往返才更新状态行。真冷启动会强杀 DSH，之后界面会消失，
				   所以这一行是用户离开前唯一能看到的确认。 */
				setBusy(true)
				setStatus(dryRun ? '正在排程演练…' : '正在关闭并重启 DSH…（约 2 秒）')
				try {
					if (!ctx || !ctx.remote || !ctx.remote.commands ||
						typeof ctx.remote.commands.execute !== 'function' || !sessionId) {
						setStatus('重启不可用：会话信息缺失'); return
					}
					/* 2026-11-27：先向 Host 领一张一次性票据，再带着它执行。
					   Host 只在票据有效时才会真的排程重启 —— 这样「在会话里
					   手敲 /buxu-restart」拿不到票据，无法强杀进程。 */
					const ticketResult = await Promise.resolve(
						ctx.remote.commands.execute(sessionId, '/buxu-restart-ticket', []))
					if (ticketResult && ticketResult.ok && ticketResult.value === undefined) {
						setStatus('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件'); return
					}
					const ticket = ticketResult && ticketResult.ok && ticketResult.value &&
						ticketResult.value.result && typeof ticketResult.value.result.text === 'string'
						? ticketResult.value.result.text.trim() : ''
					if (!ticket) {
						const why = ticketResult && ticketResult.value && ticketResult.value.result &&
							typeof ticketResult.value.result.text === 'string'
							? ticketResult.value.result.text : '未取得票据'
						setStatus('重启不可用：' + why); return
					}
					const line = (dryRun ? '/buxu-restart-dry ' : '/buxu-restart ') + ticket
					const result = await Promise.resolve(ctx.remote.commands.execute(sessionId, line, []))
					/* commands/execute 对「命令未注册」返回 value:undefined（官方 plan 插件
					   就用这个判空）。冷重启前 Host 半还是旧代码、没注册这两个命令时，
					   必须明确提示，不能误报「已排程」。 */
					if (result && result.ok && result.value === undefined) {
						setStatus('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件'); return
					}
					if (result && result.ok) {
						/* 2026-11-16 上架修复：不再写死本机日志路径。
						   Host 半的 handler 会在 text 里给出真实日志位置
						   （restartLogPath() 动态解析，默认系统临时目录），
						   优先用它；拿不到就退回到不含路径的通用文案。 */
						const hostText = result.value && result.value.result && typeof result.value.result.text === 'string'
							? result.value.result.text : ''
						setStatus(hostText ||
							(dryRun ? '演练已排程：仅写日志，不会重启' : '已排程：DSH 正在关闭，稍后自动重新启动'))
					} else {
						const errText = result && result.value && result.value.result && typeof result.value.result.text === 'string'
							? result.value.result.text : ''
						setStatus(errText || ('重启排程失败：' + (result && result.error ? result.error.message : '未知错误')))
					}
				} catch (e) {
					setStatus('重启排程失败：' + (e && e.message ? e.message : '未知错误'))
				} finally { setBusy(false) }
			}
			/* 2026-11-18：点「重启应用」先静默跑一次前置检查（调 dry 命令）。
			   dry 在 Host 半会解析 DSH 可执行文件、排程一次「只写日志」的探针；
			   返回 error 说明真实重启会失败（找不到 exe 等），此时直接显示原因，
			   不进入二次确认 —— 用户不必先点「演练」才知道能不能重启。 */
			const prepareRestart = async () => {
				if (busy) return
				setBusy(true); setStatus('')
				try {
					if (!ctx.remote || !ctx.remote.commands ||
						typeof ctx.remote.commands.execute !== 'function' || !sessionId) {
						setStatus('现在无法重启：会话信息不可用'); setBusy(false); return
					}
					/* 2026-11-27：前置检查也要带票据（dry 同样会 spawn helper）。 */
					const tRes = await Promise.resolve(ctx.remote.commands.execute(sessionId, '/buxu-restart-ticket', []))
					/* 命令未注册（Host 半还是旧代码）：value 为 undefined。
					   必须先判这个，否则会误报成「未取得票据」，用户不知道该重启 DSH。 */
					if (tRes && tRes.ok && tRes.value === undefined) {
						setStatus('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件')
						setBusy(false)
						return
					}
					const ticket = tRes && tRes.ok && tRes.value && tRes.value.result &&
						typeof tRes.value.result.text === 'string' ? tRes.value.result.text.trim() : ''
					if (!ticket) {
						setStatus('现在无法重启：未取得票据（请重载页面后重试）')
						setBusy(false)
						return
					}
					const check = await Promise.resolve(ctx.remote.commands.execute(sessionId, '/buxu-restart-dry ' + ticket, []))
					const txt = check && check.value && check.value.result && typeof check.value.result.text === 'string'
						? check.value.result.text : ''
					if (!check || !check.ok || (check.value && check.value.result && check.value.result.kind === 'error')) {
						setStatus(txt || '现在无法重启：环境检查未通过')
						setBusy(false)
						return
					}
					if (check && check.ok && check.value === undefined) {
						setStatus('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件')
						setBusy(false)
						return
					}
					setAskingRestart(true)
				} catch (e) {
					setStatus('现在无法重启：' + (e && e.message ? e.message : '未知错误'))
				} finally { setBusy(false) }
			}
			/* 2026-12-25：热重载插件。POST 同源路由让 Host 用 DSH 自带 HMR 原地换掉
			   本插件模块，再刷新整个界面；不关进程。排队时轮询状态路由，等服务实例
			   换了再刷新。任何失败都留在弹窗里显示原因，不刷新页面。 */
			const waitForNewInstance = async (beforeId) => {
				const deadline = Date.now() + 20000
				while (Date.now() < deadline) {
					await new Promise((resolve) => setTimeout(resolve, 350))
					try {
						const res = await fetch(HOT_RELOAD_STATUS_ROUTE, {
							method: 'GET', credentials: 'same-origin', cache: 'no-store'
						})
						if (!res || !res.ok) continue
						const data = await res.json()
						if (data && data.ok && data.instance && data.instance !== beforeId) return true
					} catch (e) { /* 替换窗口期路由可能短暂不可用，继续等 */ }
				}
				return false
			}
			const runHotReload = async () => {
				if (busy) return
				setBusy(true)
				setStatus('正在热重载插件…（约 3–4 秒）')
				let timer = null
				const controller = typeof AbortController === 'function' ? new AbortController() : null
				if (controller) timer = setTimeout(() => { try { controller.abort() } catch (e) {} }, 12000)
				const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null } }
				try {
					const init = {
						method: 'POST', credentials: 'same-origin', cache: 'no-store',
						headers: { 'content-type': 'application/json', 'x-buxu-hot-reload': '1' },
						body: '{}'
					}
					if (controller) init.signal = controller.signal
					let res = null
					try {
						res = await fetch(HOT_RELOAD_ROUTE, init)
					} catch (e) {
						clearTimer()
						const why = e && e.name === 'AbortError' ? '等待超时'
							: (e && e.message ? e.message : '无法连接到 DSH')
						setStatus('热重载请求失败：' + why)
						setBusy(false)
						return
					}
					clearTimer()
					let data = null
					try { data = await res.json() } catch (e) { data = null }
					if (res.ok && data && data.ok) {
						if (data.outcome === 'queued') {
							setStatus('DSH 正忙，热重载已排队，完成后自动刷新…')
							const done = await waitForNewInstance(data.before)
							if (done) { setStatus('热重载完成，正在刷新界面…'); setTimeout(doReload, 250); return }
							setStatus('DSH 仍然繁忙：热重载已排队，完成后请点「刷新页面」')
							setBusy(false)
							return
						}
						setStatus(data.outcome === 'current'
							? '没有检测到新代码，正在刷新界面…'
							: data.outcome === 'refreshed'
								? '界面代码已更新，正在刷新界面…'
								: '热重载完成，正在刷新界面…')
						setTimeout(doReload, 250)
						return
					}
					const msg = data && typeof data.error === 'string' && data.error
						? data.error
						: ('热重载失败（HTTP ' + res.status + '）')
					setStatus(msg)
					setBusy(false)
				} catch (e) {
					clearTimer()
					setStatus('热重载失败：' + (e && e.message ? e.message : '未知错误'))
					setBusy(false)
				}
			}
			/* 弹窗挂载后把焦点移到容器：条目不再自动获得 :focus-visible，
			   只有用户按 Tab 主动进入时才出现焦点指示。 */
			React2.useEffect(() => {
				if (!confirming) return
				/* 必须等一帧：portal 刚挂载时 dialogRef.current 可能还是 null，
				   同步 focus 会静默失败，焦点留在第一个条目上 → 出现白框。
				   下一帧再取 ref；仍取不到就退回 trigger（不留在条目上）。 */
				let raf = 0, timer = 0
				const take = () => {
					try {
						const el = dialogRef.current
						if (el && typeof el.focus === 'function') { el.focus({ preventScroll: true }); return true }
					} catch (e) { /* 忽略 */ }
					return false
				}
				try {
					if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(() => { if (!take()) { try { triggerRef.current && triggerRef.current.focus({ preventScroll: true }) } catch (e) {} } })
					else timer = setTimeout(() => { if (!take()) { try { triggerRef.current && triggerRef.current.focus({ preventScroll: true }) } catch (e) {} } }, 0)
				} catch (e) { timer = setTimeout(take, 0) }
				return () => {
					try { if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf) } catch (e) {}
					try { if (timer) clearTimeout(timer) } catch (e) {}
				}
			}, [confirming])
			const openConfirm = () => {
				try {
					const r = triggerRef.current && triggerRef.current.getBoundingClientRect
						? triggerRef.current.getBoundingClientRect() : null
					if (r) setAnchorRect({ top: r.bottom, right: r.right, left: r.left, bottom: r.bottom })
				} catch (e) { setAnchorRect(null) }
				setStatus('')
				setAskingRestart(false)
				setAskingHot(false)
				setConfirming(true)
			}
			React2.useEffect(() => {
				if (!confirming) return
				const onKey = (e) => { if (e && e.key === 'Escape') setConfirming(false) }
				const onDown = (e) => {
					try {
						const t = e.target
						if (t && t.closest && (t.closest('[data-buxu-reload="confirm"]') || t.closest('[data-buxu-reload="trigger"]'))) return
						setConfirming(false)
					} catch (err) { setConfirming(false) }
				}
				document.addEventListener('keydown', onKey, true)
				const tm = setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0)
				return () => { clearTimeout(tm); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true) }
			}, [confirming])
			const trigger = h2('button', {
				type: 'button', 'data-buxu-reload': 'trigger', ref: triggerRef,
				title: '刷新页面 / 热重载插件 / 重启应用', 'aria-label': '刷新页面 / 热重载插件 / 重启应用',
				onClick: () => { if (confirming) { setConfirming(false); return } openConfirm() },
				style: {
					position: 'relative', flex: 'none', width: '28px', height: '28px',
					display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
					padding: '0', border: '0', borderRadius: '6px', cursor: 'pointer',
					background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
					overflow: 'visible'
				}
			}, h2('img', {
				src: RELOAD_ICON_DATA, width: 20, height: 20, alt: '',
				'aria-hidden': 'true', 'data-buxu-reload-icon': '1',
				/* 2026-11-15：石墨（深色）下图标中心偏下、云白（浅色）正常。
				   外部 headerUtilities 容器在两套皮肤下的行高/基线继承不同，
				   flex 居中会被容器的 inline 布局偏移带偏。改为相对按钮
				   （position:relative）绝对居中，不依赖外部容器，深浅一致。 */
				style: { display: 'block', position: 'absolute', top: '50%', left: '50%',
					transform: 'translate(-50%, -50%)',
					width: '20px', height: '20px', objectFit: 'contain',
					borderRadius: '50%', pointerEvents: 'none' }
			}))
			if (!confirming) return trigger
			const W = 288
			const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
			let left = anchorRect ? anchorRect.right - W : vw - W - 12
			if (left < 8) left = 8
			if (left + W > vw - 8) left = Math.max(8, vw - W - 8)
			const top = anchorRect ? anchorRect.bottom + 8 : 48
			/* ===== 2026-11-18 重设计；2026-12-25 增加「热重载插件」 =====
			   旧版是 4 个平级按钮（立即重载/演练/冷重启/取消）+ 3 行说明，
			   新人第一眼看不懂、且「演练」对用户无意义（那是维护者的自测手段）。
			   新版：
			     · 「刷新页面」「热重载插件」「重启应用」做成整块可点的卡片，各带一句人话说明
			     · 去掉演练；点「重启应用」时先静默跑一次前置检查，
			       通过才弹二次确认，不通过直接说原因
			     · 点「热重载插件」先弹一次风险确认（可能打断正在生成的回复），
			       确认后由 Host 走 DSH 自带 HMR 原地换模块再刷新页面，不关进程
			     · 文案里不出现 detached / cookie / Host 半 等内部术语 */
			/* 行式条目：对齐官方 primitives.Menu 的观感 —— 无边框、整行可点、
			   只有 hover 时的极淡底色。完全不使用强调色（旧版用 user-accent
			   导致整块发黄、两个大边框盒子显得笨重）。 */
			/* 行内左侧图标：刷新（逆时针圆弧 + 箭头）与电源（竖线 + 开口环）。
			   统一 14px、stroke 1.5、currentColor —— 与官方图标粗细一致，
			   不引入新配色，深浅主题自动跟随。 */
			const rowIcon = (kind) => {
				const base = {
					width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
					stroke: 'currentColor', 'stroke-width': '1.5',
					'stroke-linecap': 'round', 'stroke-linejoin': 'round',
					'aria-hidden': 'true', flex: 'none'
				}
				if (kind === 'bolt') {
					return h2('svg', base,
						h2('path', { d: 'M9.2 1.8 3.9 8.7h3.4L6.8 14.2l5.3-7.4H8.7l.5-5Z' })
					)
				}
				if (kind === 'power') {
					return h2('svg', base,
						h2('path', { d: 'M8 2v6' }),
						h2('path', { d: 'M11.6 4.2a5 5 0 1 1-7.2 0' })
					)
				}
				return h2('svg', base,
					h2('path', { d: 'M13.2 8a5.2 5.2 0 1 1-1.6-3.7' }),
					h2('path', { d: 'M13.2 2.6v3.2h-3.2' })
				)
			}
			/* 横向三栏：图标 + 文字块 + 右侧箭头。
			   之前是纯竖向两行文字、右侧全空，所以「呆」。
			   箭头给「可点击」的暗示；hover 时右移 2px（CSS 里做）。 */
			const optRow = (dataAttr, title, desc, iconKind, onClick, disabledNow) => h2('button', {
				type: 'button', 'data-buxu-reload': dataAttr, disabled: disabledNow,
				onClick,
				style: {
					display: 'flex', alignItems: 'center',
					gap: '9px', width: '100%', textAlign: 'left',
					font: 'inherit', padding: '7px 8px', borderRadius: '6px',
					cursor: disabledNow ? 'default' : 'pointer',
					border: '0',
					background: 'transparent',
					color: 'var(--dsw-alias-label-secondary)',
					opacity: disabledNow ? 0.55 : 1,
					transition: 'background-color .12s'
				}
			},
				h2('span', { style: { display: 'inline-flex', flex: 'none',
					color: 'var(--dsw-alias-label-tertiary)' } }, rowIcon(iconKind)),
				h2('span', { style: { display: 'flex', flexDirection: 'column',
					gap: '2px', minWidth: '0', flex: '1 1 auto', width: '100%',
					alignItems: 'flex-start', overflow: 'hidden' } },
					h2('span', { style: { fontSize: '12px', fontWeight: 600, lineHeight: '1.35',
						color: 'var(--dsw-alias-label-primary)' } }, title),
					h2('span', { style: { fontSize: '10.5px', lineHeight: '1.35',
						color: 'var(--dsw-alias-label-tertiary)' } }, desc)
				),
				h2('span', { 'data-buxu-reload-chevron': '1', 'aria-hidden': 'true',
					style: { flex: 'none', fontSize: '12px', lineHeight: '1',
						color: 'var(--dsw-alias-label-tertiary)',
						transition: 'transform .12s' } }, '›')
			)

			/* 关闭按钮：右上角 ×。比底部「取消」整行省约 32px 高，
			   也符合弹窗的通用关闭位置。保留 aria-label 供读屏与键盘使用。 */
			const cancelBtn = h2('button', {
				type: 'button', 'data-buxu-reload': 'cancel', disabled: busy,
				'aria-label': '取消', title: '取消',
				onClick: () => { setAskingRestart(false); setAskingHot(false); setConfirming(false) },
				style: {
					flex: 'none', width: '20px', height: '20px', padding: '0',
					display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
					border: '0', borderRadius: '5px', background: 'transparent',
					cursor: busy ? 'default' : 'pointer',
					color: 'var(--dsw-alias-label-tertiary)',
					font: 'inherit', fontSize: '14px', lineHeight: '1',
					marginLeft: '6px', marginTop: '-1px',
					transition: 'background-color .12s, color .12s'
				}
			}, '\u00d7')

			/* 顶部区：左「标题 + 提示」，右「×」并排。
			   之前标题/提示各自占一整行、取消在最底下，纵向白白多出两段。 */
			const headBlock = h2('div', {
				style: { display: 'flex', alignItems: 'flex-start', gap: '8px',
					marginBottom: '6px' }
			},
				h2('div', { style: { display: 'flex', flexDirection: 'column',
					gap: '1px', minWidth: '0', flex: '1 1 auto' } },
					h2('div', { style: { fontWeight: 600, fontSize: '12.5px',
						lineHeight: '1.3', color: 'var(--dsw-alias-label-primary)' } }, '刷新、热重载或重启'),
					h2('div', { style: { fontSize: '10.5px', lineHeight: '1.45',
						color: 'var(--dsw-alias-label-tertiary)' } }, '插件更新后让改动生效')
				),
				cancelBtn
			)

			/* 弹窗打开时不给任何条目焦点：列表容器加 tabIndex=-1 并在弹窗
			   挂载后由 card 自身持有焦点，避免第一行出现「像被选中」的底色。
			   键盘用户按 Tab 仍可正常进入条目。 */
			/* 主题色渐变分割线：两端淡出、中间最亮。
			   比纯灰 border 精致，且不用改结构。 */
			const divider = h2('div', {
				'data-buxu-reload': 'divider', 'aria-hidden': 'true',
				style: {
					height: '1px',
					margin: '5px 8px',
					flex: 'none',
					/* 透明 → 主题色 → 透明；用 55% 而非纯色，避免抢眼 */
					background: 'linear-gradient(90deg, transparent 0%, ' +
						'color-mix(in srgb, var(--buxu-user-accent, var(--dsw-alias-label-primary)) 55%, transparent) 22%, ' +
						'color-mix(in srgb, var(--buxu-user-accent, var(--dsw-alias-label-primary)) 55%, transparent) 78%, ' +
						'transparent 100%)'
				}
			})
			const listBlock = h2('div', { style: { display: 'flex', flexDirection: 'column' } },
				optRow('go', '刷新页面',
					'重新加载界面，对话不会丢失',
					'refresh', doReload, busy),
				divider,
				optRow('hot', '热重载插件',
					'原地重载并刷新界面，约 3–4 秒，不关 DSH',
					'bolt', () => { setStatus(''); setAskingRestart(false); setAskingHot(true) }, busy),
				divider,
				optRow('restart', '重启应用',
					'完全关闭后重新打开。热重载无效时再用',
					'power', () => { prepareRestart() }, busy)
			)

			/* 二次确认：点「重启应用」且前置检查通过后才出现。 */
			const confirmBlock = h2('div', { 'data-buxu-reload': 'restart-confirm',
				style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
				h2('div', { style: { fontSize: '11.5px', lineHeight: '1.55',
					color: 'var(--dsw-alias-label-secondary)' } },
					'应用会关闭几秒后自动重新打开，对话记录会保留。现在重启吗？'),
				h2('div', { style: { display: 'flex', gap: '8px' } },
					h2('button', { type: 'button', 'data-buxu-reload': 'restart-go', disabled: busy,
						onClick: () => { setAskingRestart(false); runRestart(false) },
						style: { font: 'inherit', fontSize: '12px', padding: '6px 14px', borderRadius: '6px',
							cursor: busy ? 'default' : 'pointer',
							/* 2026-11-18 修复「确认重启看不清」：
							   旧版用 label-primary 作背景（深色主题下是近白 #D9DDD9），
							   pop-surface 作文字（深灰），白底深灰字在深色弹窗里
							   既刺眼又发糊，各配色下都不够看。
							   改为：**当前配色的强调色实心** + 按亮度自动选前景。
							   内置配色实测对比度 5.12~7.88:1，全部达 AA。
							   颜色跟随当前配色的强调色，
							   不再是全局金黄；与「再想想」（透明描边）形成清晰主次。 */
							border: '1px solid var(--buxu-user-accent)',
							background: 'var(--buxu-user-accent)',
							color: 'var(--buxu-user-accent-contrast)',
							fontWeight: 600 } },
					busy ? '正在重启…' : '确认重启'),
					h2('button', { type: 'button', 'data-buxu-reload': 'restart-back', disabled: busy,
						onClick: () => { setAskingRestart(false); setStatus('') },
						style: { font: 'inherit', fontSize: '12px', padding: '6px 14px', borderRadius: '6px',
							cursor: busy ? 'default' : 'pointer',
							/* 次要按钮：透明底 + 描边，与主按钮的实心强调色形成主次 */
							border: '1px solid var(--buxu-pop-border, var(--dsw-alias-border-l2))',
							background: 'transparent',
							color: 'var(--dsw-alias-label-primary)' } }, '再想想')
				)
			)

			/* 2026-12-25：热重载二次确认。 */
			const hotConfirmBlock = h2('div', { 'data-buxu-reload': 'hot-confirm',
				style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
				h2('div', { style: { fontSize: '11.5px', lineHeight: '1.55',
					color: 'var(--dsw-alias-label-secondary)' } },
					'会在当前进程内重载本插件并刷新界面（约 3–4 秒，其中刷新界面本身约 2–3 秒；不关闭 DSH）。正在生成的回复或工具调用可能被中断。继续吗？'),
				h2('div', { style: { display: 'flex', gap: '8px' } },
					h2('button', { type: 'button', 'data-buxu-reload': 'hot-go', disabled: busy,
						onClick: () => { setAskingHot(false); runHotReload() },
						style: { font: 'inherit', fontSize: '12px', padding: '6px 14px', borderRadius: '6px',
							cursor: busy ? 'default' : 'pointer',
							border: '1px solid var(--buxu-user-accent)',
							background: 'var(--buxu-user-accent)',
							color: 'var(--buxu-user-accent-contrast)',
							fontWeight: 600 } },
					busy ? '正在热重载…' : '确认热重载'),
					h2('button', { type: 'button', 'data-buxu-reload': 'hot-back', disabled: busy,
						onClick: () => { setAskingHot(false); setStatus('') },
						style: { font: 'inherit', fontSize: '12px', padding: '6px 14px', borderRadius: '6px',
							cursor: busy ? 'default' : 'pointer',
							border: '1px solid var(--buxu-pop-border, var(--dsw-alias-border-l2))',
							background: 'transparent',
							color: 'var(--dsw-alias-label-primary)' } }, '再想想')
				)
			)

			/* 2026-11-18：容器可聚焦但不进 Tab 顺序（tabIndex=-1），
			   打开时由 effect 把焦点移到这里 —— 否则第一个 autoFocus 条目
			   会出现白色焦点框，看着像「默认选中」。 */
			const card = h2('div', {
				'data-buxu-reload': 'confirm', role: 'dialog', 'aria-label': '刷新、热重载或重启',
				ref: dialogRef, tabIndex: -1,
				style: {
					position: 'fixed', left: left + 'px', top: top + 'px', zIndex: 1200,
					width: W + 'px', maxWidth: 'calc(100vw - 16px)', padding: '10px 10px 8px',
					boxSizing: 'border-box',
					background: 'var(--buxu-pop-surface, var(--dsw-alias-bg-layer-2))',
					border: '1px solid var(--buxu-pop-border, var(--dsw-alias-border-l2))',
					borderRadius: '8px', boxShadow: 'var(--buxu-pop-shadow, 0 8px 24px rgba(0,0,0,.3))',
					color: 'var(--dsw-alias-label-primary)', fontSize: '12px', lineHeight: '1.6'
				}
			},
				headBlock,
				askingRestart ? confirmBlock : askingHot ? hotConfirmBlock : listBlock,
				status ? h2('div', { role: 'status', style: { marginTop: '6px', fontSize: '10.5px',
					lineHeight: '1.5', color: 'var(--dsw-alias-label-secondary)' } }, status) : null
			)
			/* 2026-11-18：重写渲染段时漏掉了这一行 return —— 会让组件返回 undefined
			   直接崩掉整个 header。补回（并加注释防复发）。 */
			return h2('div', { 'data-buxu-reload': 'root' }, trigger, toBodyPortal(card))
		}
		/* ================================================================
		 * 转移到工作区（真移动，2026-11-28 重写）
		 *
		 * 旧实现（2026-11-12）是「复制」：在目标工作区新建空白会话 + 改个名。
		 * 用户实际要的是「把这个会话搬过去」，旧的等于没实现 —— 已按用户
		 * 2026-11-28 的决定改成真移动。
		 *
		 * 为什么必须走 Host 的重启 helper：
		 *   会话归属的唯一真源是 SessionHeader.cwd 必须严格等于 workspace.path
		 *   （dsh-workspace/src/entity.ts 的 attachSession 校验），而 cwd 写在
		 *   日志第一帧、建会话时定死；WorkspaceRegistry 又在 Service.init 时
		 *   把 header 读进内存缓存，刷新缓存的方法是 private。所以运行期
		 *   「改文件 + 重新 attach」不可能成功，必须等进程退出后再改。
		 *
		 * 因此本项只做两件事：
		 *   1. 向 Host 领一张一次性票据；
		 *   2. 调 /buxu-move-session <ticket> <sessionId> <targetWorkspaceId>，
		 *      由 Host 排程「退出 → 迁移 → 清 cookie → 重新拉起」。
		 * 用户看到的是：DSH 关掉，几秒后打开，会话已在目标工作区下面，
		 * 聊天记录、会话 id、置顶与标记全部不变。
		 *
		 * 失败一律就地提示，不建脏数据、不改配置、不新增 schema 字段。
		 * ================================================================ */
		
		/** 当前会话归属哪个工作区：用官方快照反查（与官方侧栏同源）。 */
		function owningWorkspaceId(items, sessionId) {
			for (const w of items || []) {
				if (w && Array.isArray(w.sessionIds) && w.sessionIds.indexOf(sessionId) >= 0) return w.workspaceId
			}
			return ''
		}
		
		/** 右键菜单项：一级「转移到工作区…」→ 二级目标工作区列表。
		 *  排除当前归属工作区；点完关菜单；失败就地显示一行小字。 */
		function MoveToWorkspaceMenuItem(props) {
			const ctx = props && props.ctx
			const sessionId = props && props.sessionId
			const useMenuOpenState = props && props.useMenuOpenState
			const useWorkspaces = props && props.useWorkspaces
			const [submenu, setSubmenu] = React2.useState(null)  /* { x, y } 视口坐标 */
			const [busy, setBusy] = React2.useState('')
			const [error, setError] = React2.useState('')
			const toggleRef = React2.useRef(null)
			/* useWorkspaces 是真 hook，必须无条件调用（与 archiveRows 同构）。
			   下面的 useEffect 也必须放在任何提前 return 之前，保证 hook 数量稳定。
			   官方通过 slots.provideRoot({ hooks: { workspaces } }) 注入根级 hook，
			   回调拿到的是整个快照。这里对三种形状都做兜底
			   （数组 / {items} / null），避免目标列表被算成空。 */
			let items = []
			try {
				if (typeof useWorkspaces === 'function') {
					const snap = useWorkspaces((s) => s)
					if (Array.isArray(snap)) items = snap
					else if (snap && Array.isArray(snap.items)) items = snap.items
					else items = []
				}
			} catch (e) { items = [] }
			/* 子菜单 Escape / 点外部关闭；监听在打开期间挂载，卸载时清理。 */
			React2.useEffect(() => {
				if (!submenu) return
				const onKey = (e) => { if (e && e.key === 'Escape') { setSubmenu(null); e.stopPropagation() } }
				const onDown = (e) => {
					try {
						const t = e.target
						if (t && t.closest && (t.closest('[data-buxu-move-submenu]') || t.closest('[data-buxu-move-to-workspace=toggle]'))) return
						setSubmenu(null)
					} catch (err) { setSubmenu(null) }
				}
				document.addEventListener('keydown', onKey, true)
				const timer = setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0)
				return () => { clearTimeout(timer); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true) }
			}, [submenu])
			if (!sessionId) return null
			const current = owningWorkspaceId(items, sessionId)
			const targets = (items || []).filter((w) => w && w.workspaceId && w.workspaceId !== current)
			const closeMenu = () => {
				try {
					if (typeof useMenuOpenState === 'function') {
						const [, setOpen] = useMenuOpenState()
						if (typeof setOpen === 'function') setOpen(false)
					}
				} catch (e) { /* 忽略 */ }
			}
			/* 点一级项：取按钮右缘，弹出式子菜单（不就地撑高官方菜单）。 */
			const onToggle = (e) => {
				e.preventDefault(); e.stopPropagation()
				/* 官方菜单在 pointerdown / click 时会 dismiss 整份菜单；
				   我们的一级项要「弹出子菜单」而不是「执行动作并关菜单」，
				   所以必须拦住冒泡，否则刚 setSubmenu 组件就被卸载。 */
				setError('')
				if (submenu) { setSubmenu(null); return }
				try {
					const r = (toggleRef.current || e.currentTarget).getBoundingClientRect()
					/* 水平：靠屏幕右缘时往左翻（官方 anchored 菜单同思路）。 */
					let sx = Math.round(r.right + 4)
					if (typeof window !== 'undefined' && sx + 200 > window.innerWidth - 8) {
						sx = Math.max(8, Math.round(r.left - 204))
					}
					/* 垂直：估算列表高度（每项约 36px + 8px padding），底部放不下就
					   向上翻到「按钮底部往上」对齐，再由浮层 maxHeight + overflowY
					   兜底滚动。2026-11-12 真机反馈「超出窗口」即由此修复。 */
					const estH = Math.min(8 + Math.max(targets.length, 1) * 36 + (error ? 36 : 0), 320)
					const vh = typeof window !== 'undefined' ? window.innerHeight : 10000
					let sy = Math.round(r.top)
					if (sy + estH > vh - 8) {
						sy = Math.max(8, Math.round(r.bottom - estH))
					}
					setSubmenu({ x: sx, y: sy })
				} catch (err) { setSubmenu({ x: 0, y: 0 }) }
			}
			/* 取 Host 命令返回里的文本（成功/失败都走同一形状）。 */
			const resultText = (res) => (res && res.value && res.value.result &&
				typeof res.value.result.text === 'string') ? res.value.result.text : ''
			const onPick = async (w) => {
				if (busy) return
				setBusy(w.workspaceId); setError('')
				try {
					if (!ctx || !ctx.remote || !ctx.remote.commands ||
						typeof ctx.remote.commands.execute !== 'function') {
						setError('转移不可用：命令服务缺失'); return
					}
					/* 先领一次性票据：Host 只在票据有效时才肯排程，
					   这样「在会话里手敲 /buxu-move-session」搬不动任何会话。 */
					const tRes = await Promise.resolve(
						ctx.remote.commands.execute(sessionId, '/buxu-move-session-ticket', []))
					if (tRes && tRes.ok && tRes.value === undefined) {
						setError('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件'); return
					}
					const ticket = resultText(tRes).trim()
					if (!ticket) { setError('转移不可用：未取得票据'); return }
					const line = '/buxu-move-session ' + ticket + ' ' + sessionId + ' ' + w.workspaceId
					const res = await Promise.resolve(ctx.remote.commands.execute(sessionId, line, []))
					if (res && res.ok && res.value === undefined) {
						setError('命令未就绪：请完全退出 DSH 后重新启动，以加载新版插件'); return
					}
					const isError = !res || !res.ok ||
						(res.value && res.value.result && res.value.result.kind === 'error')
					if (isError) {
						/* 失败文案可能较长（路径冲突 / 找不到日志），保持菜单打开让用户看清。 */
						setError(resultText(res) || '转移失败：' + (res && res.error ? res.error.message : '未知错误'))
						return
					}
					/* 成功：Host 已排程，几秒后 DSH 会自己关掉再打开。
					   这里不再 setSubmenu(null)，进程即将消失，界面状态无所谓。 */
					setError('')
					setBusy('')
					closeMenu()
				} catch (err) {
					setError('转移失败：' + (err && err.message ? err.message : '未知错误'))
				} finally { setBusy('') }
			}
			const rowStyle = { display: 'flex', alignItems: 'center', gap: '6px', width: '100%',
				padding: '6px 8px', background: 'transparent', border: '0',
				color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '13px',
				lineHeight: '20px', minHeight: '34px', cursor: 'pointer', textAlign: 'left',
				boxSizing: 'border-box' }
			const subItemStyle = Object.assign({}, rowStyle, {})
			const panel = submenu ? h2('div', {
				'data-buxu-move-submenu': 'panel', role: 'menu',
				/* 子菜单挂在 body，pointerdown 冒泡到官方菜单会把它 dismiss 掉；
				   这里拦住冒泡，让点击目标工作区的 onClick 能正常执行。 */
				onPointerDown: (e) => { if (e && e.stopPropagation) e.stopPropagation() },
				/* 容器对齐官方 _list_/_submenu_ 的列表设计：border:0 + elevation 阴影，
				   padding 4px、flex column、gap 0。官方不写死背景色，靠 elevation token；
				   这里保留菜单底色兜底，避免旧宿主缺 token 时透明。 */
				style: { position: 'fixed', left: submenu.x + 'px', top: submenu.y + 'px',
					zIndex: 1100, minWidth: '180px', maxWidth: '280px',
					boxSizing: 'border-box', padding: '4px',
					display: 'flex', flexDirection: 'column', gap: '0',
					maxHeight: 'min(320px, calc(100vh - 16px))', overflowY: 'auto',
					background: 'var(--buxu-pop-surface)',
					border: '1px solid var(--buxu-pop-border)',
					borderRadius: 'var(--dsw-radius-md, 6px)',
					boxShadow: 'var(--buxu-pop-shadow)',
					color: 'var(--dsw-alias-label-primary)' } },
					targets.length === 0
						? h2('div', { style: Object.assign({}, subItemStyle, {
							color: 'var(--dsw-alias-label-tertiary)', cursor: 'default' }) },
							h2(MenuItemIconSlot, { kind: 'workspace' }), '没有其他工作区')
						: targets.map((w) => h2('button', {
							type: 'button', role: 'menuitem', 'data-buxu-menu-item': '1', key: w.workspaceId,
							'data-buxu-move-to-workspace': 'target',
							'data-buxu-workspace-id': w.workspaceId,
							disabled: !!busy, style: subItemStyle,
							onClick: () => onPick(w)
						  },
							h2(MenuItemIconSlot, { kind: 'workspace' }),
							busy === w.workspaceId ? '处理中…' : (w.title || w.path || w.workspaceId))),
					error ? h2('div', { role: 'alert', style: Object.assign({}, subItemStyle, {
						color: 'var(--dsw-alias-state-warn-label, #FF8A30)', cursor: 'default' }) }, error) : null
			) : null
			return h2('div', { 'data-buxu-move-to-workspace': 'root' },
				h2('button', {
					type: 'button', role: 'menuitem', 'data-buxu-menu-item': '1', ref: toggleRef,
					'aria-haspopup': 'menu', 'aria-expanded': submenu ? 'true' : 'false',
					'data-buxu-move-to-workspace': 'toggle',
					style: rowStyle, onClick: onToggle
				},
					h2(MenuItemIconSlot, { kind: 'copy' }),
					h2('span', { style: { flex: 1 } }, '转移到工作区…'),
					h2(MenuItemIcon, { kind: 'chevron' })
				),
				toBodyPortal(panel)
			)
		}
		function BuxuSettingsPage() {
			const [s, setS] = React2.useState(() => Object.assign({}, settingsValue()))
			const [status, setStatus] = React2.useState(configStatus)
			/* 所有配置入口共用同一份 store；外部修改也会更新当前页面。 */
			React2.useEffect(() => subscribeSettings(() => {
				setS(Object.assign({}, settingsValue()))
				setStatus(configStatus())
			}), [])

			/** 修改一组字段；异步结果由全局操作代次裁决，不让旧请求回滚新输入。 */
			const patch = (kv) => {
				persistSettings(kv, 'settings:patch:' + Object.keys(kv).join(',')).catch(() => {})
				/* 纯视觉字段即时生效（2026-11-21）：配色 / 强调色 / 推理条 / 玻璃档位
				   在 Host 半未重载（schema 缺新字段）时也能立即看到，见 applyLocalVisualPatch。 */
				applyLocalVisualPatch(kv)
			}

			const rows = []

			/* ================= 1. 主题总开关 ================= */
			rows.push(
				h2(Section, { key: 'sec-master', number: 1, title: '主题总开关', desc: '一键启用 / 停用整套个性化' },
					h2(Toggle, {
						checked: s.enabled !== false,
						onChange: (v) => patch({ enabled: v }),
						label: s.enabled === false ? '已关闭（原生皮肤）' : '已启用',
						dataAttr: 'data-buxu-enabled'
					})
				)
			)

			/* ================= 2. 整体配色 =================
			   色板自带深浅与布局；强调色/灰阶是局部旋钮。合并成一个大区，
			   避免和「进度条配色」混淆（后者只管那一根滑块）。 */
			const paletteKeys = paletteOrderVisible(s)
			const activePid = hasPalette(s.palette) ? s.palette : DEFAULT_PALETTE_ID
			const disabled = s.enabled === false
			const hiddenPaletteIds = parseHiddenPalettes(s.hiddenPalettes)
			const deletedPaletteIds = parseDeletedPalettes(s.deletedPalettes)
			const customDefs = parseCustomPalettes(s.customPalettes)
			/* 删除 = 隐藏（2026-12-15）。当前正在使用的配色不能删 —— 按钮置灰并提示
			   先切走；否则界面会立刻失去选中项、跳到默认配色，用户来不及看清发生了什么。 */
			const removePalette = (k) => {
				if (k === activePid) return
				if (isCustomPaletteId(k)) {
					const name = (PALETTES[k] && PALETTES[k].label && PALETTES[k].label.zh) || k
					if (typeof window.confirm === 'function' && !window.confirm('删除自定义配色「' + name + '」？')) return
					const nextCustom = customDefs.filter((x) => x.id !== k)
					patch({ customPalettes: JSON.stringify(nextCustom) })
					return
				}
				const next = hiddenPaletteIds.concat([k])
				patch({ hiddenPalettes: JSON.stringify(next) })
			}
			const restorePalette = (k) => {
				const next = hiddenPaletteIds.filter((x) => x !== k)
				patch({ hiddenPalettes: JSON.stringify(next) })
			}
			/* 彻底删除（2026-12-15）：从隐藏区移除并记入 deletedPalettes，不再提供
			   恢复按钮；要找回只能手改配置或「恢复全部默认」。当前配色同样禁止。
			   同时清理两个列表：hide 形态里可能还有它，彻底删后不该再出现在隐藏区。 */
			const hardDeletePalette = (k) => {
				if (k === activePid) return
				const nextHidden = hiddenPaletteIds.filter((x) => x !== k)
				const nextDeleted = deletedPaletteIds.concat([k])
				patch({
					hiddenPalettes: JSON.stringify(nextHidden),
					deletedPalettes: JSON.stringify(nextDeleted)
				})
			}
			/* 2026-12-07 用户要求「不要占位太多」：16 套平铺会拉得很长，
			   按深浅拆成两组，各带小标题。组内顺序由 paletteOrder() 给出
			   （炭金固定为深色组第一）；2026-12-15 起渲染顺序改为**深色在上、浅色在下**。 */
			const paletteCard = (k) =>
				h2(ChoiceCard, {
					key: k,
					selected: activePid === k,
					disabled,
					title: (PALETTES[k].label && PALETTES[k].label.zh) || k,
					subtitle: (PALETTES[k].scheme === 'dark' ? '深色' : '浅色') +
						(PALETTES[k].custom ? ' · 自定义' : (PALETTES[k].layout === 'plain' ? ' · 原生布局' : ' · 精修布局')),
					onSelect: () => {
						/* 2026-11-18：换配色时，若用户没手动设过强调色 / 推理条，
						   一并把这两个值切成新配色自带的（palette.accent / palette.effort）。
						   这样「换主题」是整体换，而不是只换底色。
						   用户手动设过的（*UserSet === true）不动。
						   2026-12-05：抽成 paletteSwitchPatch，与头部徽标弹窗共用同一判定
						   （原来两条路径不一致，弹窗那条只写 palette → accent 留着旧值）。
						   2026-12-07：强调色已改为永远跟配色，不再判断 accentUserSet。 */
						patch(paletteSwitchPatch(k, s))
					},
					onRemove: () => removePalette(k),
					removeDisabled: activePid === k || disabled,
					removeTitle: activePid === k
						? '当前正在使用的配色，先切到别的配色再删除'
						: '从列表中删除（可在「显示已隐藏的配色」里恢复）'
					/* 2026-12-14：缩略图 → 色块，与头部换肤弹窗共用 PaletteSwatch，
					   两处观感一致。设置页的卡片比弹窗宽，色块用默认（较高的）尺寸。 */
				}, h2(PaletteSwatch, { id: k, active: activePid === k, colors: resolvePaletteColors(k, s) }))
			const lightKeys = paletteKeys.filter((k) => PALETTES[k] && PALETTES[k].scheme !== 'dark' && !isCustomPaletteId(k))
			const darkKeys = paletteKeys.filter((k) => PALETTES[k] && PALETTES[k].scheme === 'dark' && !isCustomPaletteId(k))
			/* 2026-12-10 布局重排：配色卡从 flex 换行改为**等宽栅格**。
			   原来 flex + wrap，卡片是固定 152px，右边缘参差不齐（最后一列
			   可能只剩一两张、右侧留大片空白）。改成 auto-fill + minmax：
			   列数随可用宽度自动算，每张卡等宽、右缘对齐。
			   下限 132px 是色块仍可辨认的最小宽度；上限 1fr 让卡片
			   在宽栏里均分剩余空间。 */
			/* 下限 148px 的依据：容器 maxWidth 860、左右 padding 后可用约 852px。
			   852px 里 148×5 + 10×4 = 780 放得下，148×6 + 10×5 = 938 放不下
			   —— 于是稳定落在 **5 列 × 162px**。
			   用 132px 会排成 6 列 × 134px，缩略图里的侧栏/正文细节就糊了；
			   用 152px（原固定宽）则 5 列只剩 162px 但换行边界很脆，
			   窗口稍窄就掉成 4 列、右缘空一大块。148 是这两者之间的稳妥值。 */
			const paletteGrid = { display: 'grid', gap: '10px',
				gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))' }
			/* 「已隐藏」折叠区（2026-12-15）：点删除后配色进入这里，可一键恢复。
			   用原生 details 而不是受控 useState —— 不需要额外的组件状态，
			   且折叠态在设置页重渲染时会保留（由浏览器维护）。 */
			/* 已隐藏区只显示「只隐藏、没彻底删」的；彻底删过的不会再出现在这里。 */
			const hiddenList = hiddenPaletteIds.filter((k) =>
				PALETTES[k] && !isCustomPaletteId(k) && deletedPaletteIds.indexOf(k) < 0)
			const hiddenBlock = hiddenList.length ? h2('details', {
				style: { marginTop: '10px' }
			},
				h2('summary', {
					style: { cursor: 'pointer', fontSize: '11px', fontWeight: 600,
						color: 'var(--dsw-alias-label-tertiary)', userSelect: 'none' }
				}, '已隐藏（' + hiddenList.length + ' 套）'),
				h2('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' } },
					hiddenList.map((k) => h2('span', {
						key: k,
						style: {
							display: 'inline-flex', alignItems: 'center', gap: '6px',
							padding: '4px 8px', borderRadius: '6px',
							border: '1px solid var(--dsw-alias-border-l2)',
							background: 'var(--dsw-alias-bg-layer-2)',
							fontSize: '11px', color: 'var(--dsw-alias-label-secondary)'
						}
					},
						(PALETTES[k].label && PALETTES[k].label.zh) || k,
						h2('button', {
							type: 'button',
							'data-buxu-palette-restore': k,
							title: '恢复显示',
							onClick: () => restorePalette(k),
							style: {
								font: 'inherit', fontSize: '10px', padding: '0 6px',
								height: '18px', lineHeight: '16px', borderRadius: '4px',
								border: '1px solid var(--dsw-alias-border-l2)',
								background: 'var(--dsw-alias-bg-layer-3)',
								color: 'var(--dsw-alias-label-primary)', cursor: 'pointer'
							}
						}, '恢复')
						,
						h2('button', {
							type: 'button',
							'data-buxu-palette-hard-delete': k,
							title: activePid === k
								? '当前正在使用的配色，先切到别的配色再彻底删除'
								: '彻底删除（不可在本页恢复；只能手改配置或恢复全部默认找回）',
							onClick: () => {
								if (activePid === k) return
								hardDeletePalette(k)
							},
							style: {
								font: 'inherit', fontSize: '10px', padding: '0 6px',
								height: '18px', lineHeight: '16px', borderRadius: '4px',
								border: '1px solid var(--dsw-alias-state-error-primary, #B4232C)',
								background: 'var(--dsw-alias-bg-layer-3)',
								color: 'var(--dsw-alias-state-error-primary, #D9505A)',
								cursor: 'pointer'
							}
						}, '彻底删除')
					))
				)
			) : null
			/* ---- 自定义配色（2026-12-15）：用户只选底色 + 强调色 ---- */
			const customInputStyle = {
				height: '26px', padding: '0 8px', fontSize: '11px', borderRadius: '6px',
				border: '1px solid var(--dsw-alias-border-l2)',
				background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)'
			}
			const customColorStyle = {
				width: '34px', height: '26px', padding: '0', border: '1px solid var(--dsw-alias-border-l2)',
				borderRadius: '6px', background: 'transparent', cursor: 'pointer'
			}
			const saveCustom = (next, fallbackName) => {
				const list = next.map((it) => ({
					id: it.id,
					name: (it.name && String(it.name).trim() ? String(it.name).trim().slice(0, 24) : (fallbackName || '自定义配色')),
					sidebar: it.sidebar, bg: it.bg, accent: it.accent
				}))
				return list
			}
			const customEditRow = (it) => h2('div', {
				key: 'custom-' + it.id,
				style: {
					display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
					padding: '6px 8px', borderRadius: '7px',
					border: activePid === it.id ? '2px solid var(--buxu-user-accent)' : '1px solid var(--dsw-alias-border-l1)',
					background: 'var(--dsw-alias-bg-layer-1)'
				}
			},
				h2('input', {
					type: 'text', value: it.name || '', maxLength: 24,
					'aria-label': '自定义配色名称',
					onChange: (e) => {
						const v = e.target.value
						const next = customDefs.map((x) => x.id === it.id ? { id: x.id, name: v, sidebar: x.sidebar, bg: x.bg, accent: x.accent } : x)
						patch({ customPalettes: JSON.stringify(saveCustom(next)) })
					},
					style: Object.assign({}, customInputStyle, { width: '110px' })
				}),
				h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
					'左侧菜单栏',
					h2('input', {
						type: 'color', value: it.sidebar, 'data-buxu-custom-sidebar': it.id,
						onChange: (e) => {
							const v = e.target.value.toUpperCase()
							const next = customDefs.map((x) => x.id === it.id ? { id: x.id, name: x.name, sidebar: v, bg: x.bg, accent: x.accent } : x)
							patch({ customPalettes: JSON.stringify(saveCustom(next)) })
						},
						style: customColorStyle
					})
				),
				h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
					'内容区',
					h2('input', {
						type: 'color', value: it.bg, 'data-buxu-custom-bg': it.id,
						onChange: (e) => {
							const v = e.target.value.toUpperCase()
							const next = customDefs.map((x) => x.id === it.id ? { id: x.id, name: x.name, sidebar: x.sidebar, bg: v, accent: x.accent } : x)
							patch({ customPalettes: JSON.stringify(saveCustom(next)) })
						},
						style: customColorStyle
					})
				),
				h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
					'强调',
					h2('input', {
						type: 'color', value: it.accent, 'data-buxu-custom-accent': it.id,
						onChange: (e) => {
							const v = e.target.value.toUpperCase()
							const next = customDefs.map((x) => x.id === it.id ? { id: x.id, name: x.name, sidebar: x.sidebar, bg: x.bg, accent: v } : x)
							patch({ customPalettes: JSON.stringify(saveCustom(next)) })
						},
						style: customColorStyle
					})
				),
				h2('button', {
					type: 'button', 'data-buxu-custom-use': it.id,
					onClick: () => patch(paletteSwitchPatch(it.id, s)),
					style: {
						font: 'inherit', fontSize: '11px', height: '26px', padding: '0 10px',
						borderRadius: '6px', cursor: 'pointer',
						border: '1px solid var(--buxu-user-accent)',
						background: activePid === it.id ? 'var(--buxu-user-accent)' : 'transparent',
						color: activePid === it.id ? 'var(--buxu-user-accent-contrast)' : 'var(--buxu-user-accent)'
					}
				}, activePid === it.id ? '使用中' : '使用'),
				h2('button', {
					type: 'button', 'data-buxu-custom-del': it.id,
					onClick: () => removePalette(it.id),
					disabled: activePid === it.id,
					title: activePid === it.id ? '当前正在使用的配色，先切到别的配色再删除' : '删除这个自定义配色',
					style: {
						font: 'inherit', fontSize: '11px', height: '26px', padding: '0 8px',
						borderRadius: '6px', cursor: activePid === it.id ? 'not-allowed' : 'pointer',
						border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent',
						color: activePid === it.id ? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-alias-label-secondary)',
						opacity: activePid === it.id ? 0.5 : 1
					}
				}, '删除')
			)
			const customPaletteBlock = h2('div', { 'data-buxu-custom-block': '', style: { marginTop: '10px' } },
				h2(GroupTitle, { label: '自定义配色（' + customDefs.length + '/' + CUSTOM_PALETTES_MAX + '）' }),
				customDefs.length ? h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
					customDefs.map(customEditRow)
				) : h2('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '6px' } },
					'还没有自定义配色。分别选左侧菜单栏底色与内容区底色（再选强调色），其余颜色自动推导。'),
				h2('div', {
					style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' }
				},
					h2('input', {
						type: 'text', 'data-buxu-custom-new-name': '', placeholder: '名称（可选）', maxLength: 24,
						style: Object.assign({}, customInputStyle, { width: '110px' })
					}),
					h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
						'左侧菜单栏',
						h2('input', {
							type: 'color', 'data-buxu-custom-new-sidebar': '', defaultValue: '#2F2F2F',
							style: customColorStyle
						})
					),
					h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
						'内容区',
						h2('input', {
							type: 'color', 'data-buxu-custom-new-bg': '', defaultValue: '#2F2F2F',
							style: customColorStyle
						})
					),
					h2('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
						'强调',
						h2('input', {
							type: 'color', 'data-buxu-custom-new-accent': '', defaultValue: '#D4A43A',
							style: customColorStyle
						})
					),
					h2('button', {
						type: 'button',
						'data-buxu-custom-add': '',
						disabled: customDefs.length >= CUSTOM_PALETTES_MAX,
						title: customDefs.length >= CUSTOM_PALETTES_MAX
							? '最多 ' + CUSTOM_PALETTES_MAX + ' 套自定义配色，请先删除一套'
							: '按当前选的左侧菜单栏底色、内容区底色与强调色创建并切换',
						onClick: () => {
							if (customDefs.length >= CUSTOM_PALETTES_MAX) return
							const rowsEl = document.querySelectorAll('[data-buxu-custom-new-name]')
							const nameEl = rowsEl[rowsEl.length - 1]
							const sbEl = document.querySelector('[data-buxu-custom-new-sidebar]')
							const bgEl = document.querySelector('[data-buxu-custom-new-bg]')
							const acEl = document.querySelector('[data-buxu-custom-new-accent]')
							const name = (nameEl && nameEl.value ? String(nameEl.value) : '').trim().slice(0, 24) || '自定义配色'
							const sidebar = sbEl && normHex(sbEl.value) ? normHex(sbEl.value) : '#2F2F2F'
							const bg = bgEl && normHex(bgEl.value) ? normHex(bgEl.value) : '#2F2F2F'
							const accent = acEl && normHex(acEl.value) ? normHex(acEl.value) : '#D4A43A'
							const id = 'custom:' + Date.now()
							const next = customDefs.concat([{ id, name, sidebar, bg, accent }]).slice(-CUSTOM_PALETTES_MAX)
							const payload = JSON.stringify(next)
							syncCustomPalettes(payload)
							const kv = Object.assign({ customPalettes: payload },
								hasPalette(id) ? paletteSwitchPatch(id, s) : {})
							patch(kv)
						},
						style: {
							height: '26px', padding: '0 12px', fontSize: '11px', borderRadius: '6px',
							cursor: customDefs.length >= CUSTOM_PALETTES_MAX ? 'not-allowed' : 'pointer',
							border: '1px solid var(--dsw-alias-border-l2)',
							background: customDefs.length >= CUSTOM_PALETTES_MAX
								? 'var(--dsw-alias-bg-layer-1)' : 'var(--dsw-alias-bg-layer-3)',
							color: customDefs.length >= CUSTOM_PALETTES_MAX
								? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-alias-label-primary)'
						}
					}, '添加自定义配色')
				)
			)
			rows.push(
				h2(Section, { key: 'sec-palette', number: 2, title: '整体配色', desc: '决定整个界面的深浅与底色调' },
					h2(GroupTitle, { label: '深色配色（' + darkKeys.length + ' 套）' }),
					h2('div', { style: paletteGrid },
						darkKeys.map(paletteCard)
					),
					h2(GroupTitle, { label: '浅色配色（' + lightKeys.length + ' 套）' }),
					h2('div', { style: paletteGrid },
						lightKeys.map(paletteCard)
					),
					hiddenBlock,
					customPaletteBlock,
					h2(GroupTitle, { label: '灰阶与质感' }),
					h2('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' } },
						h2('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' } },
							'灰阶',
							h2('select', {
								value: s.tone || 'neutral',
								onChange: (e) => patch({ tone: e.target.value }),
								style: selectStyle
							},
								h2('option', { value: 'neutral' }, '中性'),
								h2('option', { value: 'cool' }, '偏冷'),
								h2('option', { value: 'warm' }, '偏暖')
							)
						),
						h2('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' } },
							'透视质感',
							h2('select', {
								/* 2026-11-21：玻璃三档开关（index.js GLASS_MODES）。
								   显示值与 effectiveGlassMode 的缺省口径一致：非 off/full
								   一律按 soft 显示（含存量 acrylic 值的迁移显示），
								   避免「显示纯色实际柔和」的反向错位。 */
								value: s.glassEffect === 'off' ? 'off' : (s.glassEffect === 'full' ? 'full' : 'soft'),
								onChange: (e) => patch({ glassEffect: e.target.value }),
								style: selectStyle,
								'data-buxu-glass-mode': 'select'
							},
								h2('option', { value: 'off' }, '关闭（纯色）'),
								h2('option', { value: 'soft' }, '柔和（推荐）'),
								h2('option', { value: 'full' }, '完整（加光带）')
							)
						)
					),
					h2('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '8px', lineHeight: 1.6 } },
						'玻璃只作用于侧栏、输入卡与右键菜单；正文气泡和代码块保持实色。浅色配色暂不开放（自动按纯色渲染）。感觉卡顿就切回「关闭」。窗口级透视（透出桌面）经实测插件拿不到窗口材质权限，暂不提供。'
					),
					h2('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px', flexWrap: 'wrap' } },
						h2('span', {
							style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', fontFamily: 'Consolas, monospace' },
							'data-buxu-glass-selfcheck': '1'
						}, glassSelfCheckText()),
						h2('button', {
							type: 'button',
							onClick: () => {
								applyThemeTokens('settings:glass-redraw')
								setS(Object.assign({}, settingsValue()))
							},
							style: { font: 'inherit', fontSize: '11px', padding: '2px 8px',
								border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '5px',
								background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' }
						}, '重绘')
					),
					h2(GroupTitle, { label: '排印' }),
					h2('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' } },
						h2(Toggle, {
							checked: s.typography !== false,
							onChange: (v) => patch({ typography: v }),
							label: '排印优化：等宽数字 · 字体栈 · 正文行高',
							dataAttr: 'data-buxu-typography'
						})
					)
				)
				)

			/* ================= 3. 进度条配色 =================
			   8 套预置分「经典 / 冷色自然」两组 + 自定义 4 色取色器。
			   只影响「推理等级」那一根滑块，与上面的整体配色互不干扰。 */
			/* 2026-11-18：当前生效的推理条改走 effectiveEffortId ——
			   用户没手动选过（effortUserSet !== true）时跟随配色方案自带的
			   effort 推荐值，所以这里显示的是「实际生效的那个」。
			   用户点选时同时置 effortUserSet = true，之后不再被配色覆盖。 */
			const activeGrad = effectiveEffortId(s)
			const effortFollowing = s.effortUserSet !== true
			const customColors = (Array.isArray(s.effortCustomColors) && s.effortCustomColors.length === 4)
				? s.effortCustomColors : DEFAULT_EFFORT_CUSTOM
			const gradCard = (g) =>
				h2('button', {
					key: g.id, type: 'button',
					'data-buxu-gradient': g.id,
					'aria-pressed': activeGrad === g.id,
					/* 2026-11-18：用户手动选推理条 → 置 effortUserSet，
					   之后切换配色不再覆盖这个选择。 */
					onClick: () => patch({ effortGradient: g.id, effortUserSet: true }),
					style: {
						display: 'flex', flexDirection: 'column', gap: '4px',
						/* 2026-12-10：原 width:104px 固定宽，放进栅格会撑破格子
						   （栅格列可能只有 96px）。改为撑满所在单元格。 */
						width: '100%', boxSizing: 'border-box', padding: '6px', borderRadius: '8px',
						border: '2px solid ' + (activeGrad === g.id
							? 'var(--buxu-user-accent)' : 'var(--dsw-alias-border-l2)'),
						background: 'var(--dsw-alias-bg-layer-2)',
						cursor: 'pointer', textAlign: 'left'
					}
				},
					h2('div', {
						style: {
							width: '100%', height: '14px', borderRadius: '7px',
							background: 'linear-gradient(90deg, ' + activeCssStops(g, s) + ')',
							/* 2026-11-18：原为写死 rgba(0,0,0,.12) ——
							   深色主题下这条描边几乎看不见，浅色下又偏重。
							   改用主题 token，各配色各自合适。 */
							border: '1px solid var(--dsw-alias-border-l1, rgba(0,0,0,.12))'
						}
					}),
					h2('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-primary)' } }, g.label)
				)
			/* 6 套内置预置（不同维度）+ 用户自存 + 自定义，平铺；
			   粒子是独立开关，不再绑在方案上。 */
			const userPresets = parseUserPresets(s.effortUserPresets)
			const userGradients = userPresets.map(userPresetToGradient)
			const allGradients = EFFORT_GRADIENTS.filter((g) => !g.custom).concat(userGradients)
			/* 2026-11-18：推理条默认跟随配色方案。这里显示跟随状态，
			   并给一个「恢复跟随配色」的入口（手动选过之后才会出现）。 */
			const effortFollowBar = h2('div', {
				style: { display: 'flex', alignItems: 'center', gap: '8px',
					marginBottom: '8px', fontSize: '11px' }
			},
				effortFollowing
					? h2('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } },
						'跟随当前配色（' + (PALETTES[activePid] && PALETTES[activePid].label
							? PALETTES[activePid].label.zh : activePid) + '）：' + effortGradientById(activeGrad).label)
					: h2('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, '已手动设定'),
				effortFollowing
					? null
					: h2('button', {
						type: 'button',
						/* 2026-12-05：直接写「当前配色自带的 effort」，不再走
						   effectiveEffortId —— 原来它对 custom / user:* 会无条件判成
						   「用户自选」，按钮把标记置 false 后又判回来，点了没反应。
						   现在 effortOwnedByUser 只信标记，按钮必然生效。 */
						onClick: () => {
							const np = PALETTES[activePid]
							const own = np && typeof np.effort === 'string'
								? np.effort
								: DEFAULT_EFFORT_GRADIENT
							patch({ effortUserSet: false, effortGradient: own })
						},
						style: { font: 'inherit', fontSize: '11px', padding: '3px 8px',
							border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '5px',
							background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer' }
					}, '恢复跟随配色')
			)
			const presetCards = h2('div', {
				/* 2026-12-10：预置卡也从 flex 换行改为等宽栅格。
				   下限 96px：卡片里只有一条 14px 高色带 + 一行 11px 标签，
				   再窄标签就会截断。 */
				style: { display: 'grid', gap: '8px',
					gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }
			},
				allGradients.map((g) => {
					const card = gradCard(g)
					/* 给用户预设挂删除按钮：直接包一层，不动 gradCard 本身 */
					if (!g.userPreset) return card
					return h2('div', { key: 'u-' + g.id, style: { position: 'relative' } },
						card,
						h2('button', {
							type: 'button',
							'data-buxu-preset-del': g.id,
							title: '删除这个预设',
							'aria-label': '删除预设 ' + g.label,
							onClick: (e) => {
								if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
								const next = userPresets.filter((p) => p.id !== g.id)
								const stillActive = activeGrad === g.id
								patch({
									effortUserPresets: JSON.stringify(next),
									/* 删掉正在用的预设 → 回落到默认，避免配置指向不存在的 id */
									...(stillActive ? { effortGradient: DEFAULT_EFFORT_GRADIENT } : {})
								})
							},
							style: {
								position: 'absolute', top: '-6px', right: '-6px',
								width: '18px', height: '18px', borderRadius: '50%',
								border: '1px solid var(--dsw-alias-border-l2)',
								background: 'var(--dsw-alias-bg-layer-3)',
								color: 'var(--dsw-alias-label-secondary)',
								fontSize: '11px', lineHeight: '1', cursor: 'pointer',
								display: 'flex', alignItems: 'center', justifyContent: 'center',
								padding: '0'
							}
						}, '×')
					)
				})
			)
			const stopsLabel = ['起点 0%', '中段 34%', '中段 67%', '终点 100%']
			const customBlock = h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
				h2(GroupTitle, { label: '自定义渐变' }),
				h2('div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' } },
					customColors.map((c, i) => {
						const isNone = c === ''
						const shownColor = /^#[0-9A-Fa-f]{6}$/.test(c) ? c : DEFAULT_EFFORT_CUSTOM[i]
						return h2('span', { key: i, style: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px' } },
							h2('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, stopsLabel[i].split(' ')[0]),
							h2('button', {
								type: 'button',
								'data-buxu-gradient-none': isNone ? '1' : '0',
								'data-buxu-gradient-stop': String(i),
								title: isNone ? '恢复颜色' : '设为无色',
								'aria-label': isNone ? '恢复颜色' : '设为无色',
								onClick: () => {
									const next = customColors.slice()
									next[i] = isNone ? shownColor : ''
									patch({ effortCustomColors: next, effortGradient: 'custom' })
								},
								style: { position: 'relative', width: '32px', height: '24px', padding: '0',
									border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '4px',
									background: isNone ? 'var(--dsw-alias-bg-layer-2)' : shownColor,
									cursor: 'pointer', flex: 'none', overflow: 'hidden' }
							}, isNone ? h2('span', { 'aria-hidden': 'true',
								style: { position: 'absolute', inset: '0', display: 'flex',
									alignItems: 'center', justifyContent: 'center', fontSize: '15px',
									color: 'var(--dsw-alias-label-secondary)',
									background: 'linear-gradient(45deg, transparent 44%, currentColor 44%, currentColor 56%, transparent 56%)' } }) : null),
							h2('input', {
								type: 'color',
								value: shownColor,
								onChange: (e) => {
									const next = customColors.slice()
									next[i] = e.target.value
									patch({ effortCustomColors: next, effortGradient: 'custom' })
								},
								style: { width: '22px', height: '22px', border: 'none', background: 'none', cursor: 'pointer', padding: '0' }
							})
						)
					}),
					gradCard(EFFORT_GRADIENTS.find((g) => g.id === 'custom'))
				),
				/* 「存为预设」行：把当前 4 个自定义色存成一个可复用的命名预设。
				   输入框 + 按钮内联排布，不用弹窗打断操作。
				   达到上限时按钮禁用并提示（HOST 端上限 EFFORT_USER_PRESETS_MAX）。 */
				h2('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
					h2('input', {
						type: 'text',
						'data-buxu-preset-name': '',
						placeholder: '预设名称',
						maxLength: 24,
						defaultValue: '',
						style: {
							width: '120px', height: '26px', padding: '0 8px',
							fontSize: '11px', borderRadius: '6px',
							border: '1px solid var(--dsw-alias-border-l2)',
							background: 'var(--dsw-alias-bg-layer-2)',
							color: 'var(--dsw-alias-label-primary)'
						}
					}),
					h2('button', {
						type: 'button',
						'data-buxu-preset-save': '',
						disabled: userPresets.length >= EFFORT_USER_PRESETS_MAX,
						title: userPresets.length >= EFFORT_USER_PRESETS_MAX
							? '最多 ' + EFFORT_USER_PRESETS_MAX + ' 个预设，请先删除一个'
							: '把当前自定义配色存为预设',
						onClick: (e) => {
							const btn = e && e.currentTarget
							const row = btn && btn.parentNode
							const input = row && row.querySelector('[data-buxu-preset-name]')
							const name = (input && input.value ? String(input.value) : '').trim().slice(0, 24)
							if (!name) {
								if (input && typeof input.focus === 'function') input.focus()
								return
							}
							const id = 'user:' + Date.now()
							const entry = { id, name, colors: customColors.slice() }
							const next = userPresets.concat([entry]).slice(-EFFORT_USER_PRESETS_MAX)
							patch({ effortUserPresets: JSON.stringify(next), effortGradient: id })
							if (input) input.value = ''
						},
						style: {
							height: '26px', padding: '0 12px', fontSize: '11px',
							borderRadius: '6px', cursor: 'pointer',
							border: '1px solid var(--dsw-alias-border-l2)',
							background: userPresets.length >= EFFORT_USER_PRESETS_MAX
								? 'var(--dsw-alias-bg-layer-1)' : 'var(--dsw-alias-bg-layer-3)',
							color: userPresets.length >= EFFORT_USER_PRESETS_MAX
								? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-alias-label-primary)'
						}
					}, '存为预设'),
					h2('span', { style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' } },
						userPresets.length + '/' + EFFORT_USER_PRESETS_MAX)
				)
			)
			rows.push(
				h2(Section, { key: 'sec-gradient', number: 3, title: '推理强度条配色', desc: '只影响模型菜单中的推理等级滑块' },
					h2(GroupTitle, { label: '预置方案' }),
					effortFollowBar,
					presetCards,
					/* 2026-12-07 用户要求「不要占位太多」：自定义渐变（4 个取色器 +
					   预设名 + 存为预设）默认收起，点开才显示。预置方案平铺可见，
					   自定义作为「高级」入口不占首屏。
					   用原生 details/summary：不引入状态、刷新不丢展开态。 */
					h2('details', {
						'data-buxu-custom-details': '',
						style: { marginTop: '10px' }
					},
						h2('summary', {
							style: {
								cursor: 'pointer', fontSize: '12px', fontWeight: 600,
								color: 'var(--dsw-alias-label-secondary)',
								padding: '4px 0', userSelect: 'none'
							}
						}, '自定义渐变与预设（高级）'),
						h2('div', { style: { paddingTop: '8px' } }, customBlock)
					),
					h2('div', { style: { paddingTop: '10px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
						h2(Toggle, {
							checked: s.effortParticles === true,
							onChange: (v) => patch({ effortParticles: v }),
							label: '推理条材质与刻度（顶部高光 + 档位小圆点，纯静态）',
							dataAttr: 'data-buxu-particles-toggle'
						}),
						h2(Toggle, {
							checked: s.effortParticleFx === true,
							onChange: (v) => patch({ effortParticleFx: v }),
							label: '星尘与扫光动效（轨道下星尘上浮，高档位起加扫光；可随时关）',
							dataAttr: 'data-buxu-pfx-toggle'
						}),
					)
				)
			)

			/* ---------- 几何调节 ---------- */
			const sliders = [
				['sidebarWidth', '侧栏宽度', 264, 420, 1, 'px'],
				['sidebarRowHeight', '侧栏行高', 24, 40, 1, 'px'],
				['avatarSize', '头像尺寸', 18, 56, 1, 'px'],
				['avatarRadius', '头像圆角', 0, 50, 1, '%'],
				['contentMaxWidth', '内容列最大宽度', 680, 1600, 10, 'px']
			]
			/* 设置字段名 → GEO 里的别名（名字不一致的几个） */
			const GEO_ALIAS = {
				sidebarWidth: 'sidebarW',
				sidebarRowHeight: 'rowH',
				avatarSize: 'avatarSize',
				avatarRadius: 'avatarR'
			}
			/* 有些滑块字段不属于 GEO（比如内容列最大宽度），
			   GEO_DEFAULTS 里没有它 —— 必须单独给默认值，
			   否则会显示成 undefinedpx（用户实测反馈）。 */
			const SLIDER_FALLBACK = {
				contentMaxWidth: 1400
			}
			const fallbackOf = (key) => {
				if (SLIDER_FALLBACK[key] !== undefined) return SLIDER_FALLBACK[key]
				const alias = GEO_ALIAS[key] || key
				return GEO_DEFAULTS[alias] !== undefined ? GEO_DEFAULTS[alias] : GEO_DEFAULTS[key]
			}
			const sliderValue = (key) => (typeof s[key] === 'number' ? s[key] : fallbackOf(key))
			rows.push(
				h2(Section, { key: 'sec-geometry', number: 4, title: '布局与尺寸', desc: '面板、侧栏、气泡与头像' },
					/* 2026-12-10：5 个滑块原来一条一行，竖向占掉近 200px，
					   而每一项只有「标签 + 轨道 + 数值」。改为两列紧凑栅格，
					   每格仍是完整一行（标签 / 轨道 / 数值）。 */
					h2('div', {
						style: { display: 'grid', gap: '8px 20px',
							gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }
					},
						sliders.map(([key, label, min, max, step, unit]) =>
						h2('label', { key, style: sliderRow },
							h2('span', { style: { width: '86px', flex: 'none', fontSize: '12px' } }, label),
							h2('input', {
								type: 'range', min, max, step,
								value: sliderValue(key),
								onChange: (e) => patch({ [key]: Number(e.target.value) }),
								style: { flex: '1', minWidth: '0', accentColor: 'var(--buxu-user-accent)' }
							}),
							h2('span', { style: { width: '48px', textAlign: 'right', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', flex: 'none' } },
								sliderValue(key) + unit)
						)
					)
					),
					/* 内容列是否跟随窗口（关掉 = 完全用官方默认 920 上限） */
					h2(Toggle, {
						checked: s.contentFollowWindow !== false,
						onChange: (v) => patch({ contentFollowWindow: v }),
						label: '内容列宽度跟随窗口缩放'
					})
				)
			)

			/* ================= 5. 对话头像 =================
			   与「启用主题」总开关分开：总开关关 = 全部回原生；
			   这里只控制对话头像，不影响配色/布局等其它主题功能。 */
			rows.push(
				h2(Section, { key: 'sec-avatars', number: 5, title: '对话头像', desc: '独立的头像开关与自定义图片' },
										h2('div', { style: { marginBottom: '4px' } },
						h2(Toggle, {
							checked: s.avatarsEnabled !== false,
							onChange: (v) => patch({ avatarsEnabled: v }),
							label: '显示对话头像',
							dataAttr: 'data-buxu-avatars-toggle'
						})
					),
					h2(AvatarRow, { kind: 'assistant' }),
					h2(AvatarRow, { kind: 'user' })
				)
			)

			/* ================= 6. 标题栏 · 余笺 =================
			   2026-12-21：Windows 桌面标题栏里的余额小笺。
			   总开关 + 图标四选（默认金色钱袋）；默认开 —— 不想露余额可关。
			   数据走 Host 同源路由（lib/yujian-host.js），不碰浏览器凭据。 */
			const yujianIconNow = yjIconKind(s.yujianIcon)
			const iconChoice = (kind, label, preview) => h2('button', {
				key: 'yj-icon-' + kind,
				type: 'button',
				'data-buxu-yujian-icon': kind,
				'aria-pressed': yujianIconNow === kind ? 'true' : 'false',
				title: '图标：' + label,
				onClick: () => patch({ yujianIcon: kind }),
				style: {
					display: 'inline-flex', alignItems: 'center', gap: '6px',
					height: '32px', padding: '0 10px 0 7px', borderRadius: '7px',
					cursor: 'pointer', font: 'inherit', fontSize: '11.5px', lineHeight: '1',
					border: yujianIconNow === kind
						? '1px solid var(--buxu-user-accent)'
						: '1px solid var(--dsw-alias-border-l1)',
					background: yujianIconNow === kind
						? 'color-mix(in srgb, var(--buxu-user-accent) 11%, transparent)'
						: 'transparent',
					color: yujianIconNow === kind
						? 'var(--dsw-alias-label-primary)'
						: 'var(--dsw-alias-label-secondary)',
					fontWeight: yujianIconNow === kind ? 600 : 500
				}
			}, preview, h2('span', null, label))
			rows.push(
				h2(Section, { key: 'sec-yujian', number: 6, title: '标题栏 · 余笺', desc: 'Windows 标题栏里的 DeepSeek 余额、今日用度与峰谷尺' },
					h2('div', { style: { marginBottom: '2px' } },
						h2(Toggle, {
							checked: s.yujianEnabled !== false,
							onChange: (v) => patch({ yujianEnabled: v }),
							label: '在 Windows 标题栏显示「余笺」',
							dataAttr: 'data-buxu-yujian-toggle'
						})
					),
					h2('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '8px' } },
						h2('span', { style: { fontSize: '11.5px', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)', marginRight: '2px' } }, '图标'),
						iconChoice('bag', '金色钱袋', h2(YujianIcon, { kind: 'bag', size: 22 })),
						iconChoice('coins', '金币', h2(YujianIcon, { kind: 'coins', size: 19 })),
						iconChoice('line', '线描钱袋', h2(YujianIcon, { kind: 'line', size: 19 })),
						iconChoice('seal', '余印', h2(YujianIcon, { kind: 'seal', size: 19 }))
					),
					h2('div', { style: { fontSize: '11px', lineHeight: '1.7', color: 'var(--dsw-alias-label-tertiary)' } },
						'一枚钱袋（或余印）+ 余额、今日用度与峰谷；点开是带纸纹的明细笺：充值 / 赠金拆分、按模型明细、峰谷尺。徽章与明细卡同步换图；只对 Windows 桌面标题栏生效；未登录 DeepSeek 账号且没有可用的 API Key 时自动隐藏。'
					)
				)
			)

			/* ================= 7. 高级 =================
			   2026-12-05：「兼容性」分组与「结构变化时自动降级布局定制」开关
			   **已删除**。该机制（CSS_GROUPS / probeGroup / degradeMode）实测是
			   死代码：14 个 anchor 在模板里全不存在 → probeGroup 恒 true →
			   degradeMode 恒 false，开关拨到哪边都没有任何效果。
			   留一个无效开关只会误导人以为有保护。
			   `contractGuard` 字段仍保留在 schema 里（老配置有值，避免解析失败），
			   只是设置页不再暴露；它仍进 themeInputSignature，改它会触发一次重绘。 */
			rows.push(
				h2(Section, { key: 'sec-advanced', number: 7, title: '高级', desc: '重置' },
					h2('div', { key: 'reset', style: { paddingTop: '4px' } },
						h2('button', {
							type: 'button',
							disabled: status.pending,
							title: '恢复主题、配色、几何、推理条、自定义头像和余笺开关的默认值',
							onClick: () => {
								if (status.pending) return
								if (window.confirm('恢复全部默认？这会重置主题设置、几何尺寸、推理条样式、自定义头像与余笺开关。')) {
									patch(DEFAULTS_FOR_UI())
								}
							},
							style: {
								font: 'inherit', fontSize: '12px', padding: '6px 14px', borderRadius: '6px',
								cursor: status.pending ? 'wait' : 'pointer', border: '1px solid var(--dsw-alias-border-l2)',
								background: 'transparent', color: 'var(--dsw-alias-label-primary)'
							}
						}, '恢复全部默认')
					)
				)
			)

			const statusNode = h2('div', {
				role: 'status',
				'aria-live': 'polite',
				style: {
					padding: '10px 12px', borderRadius: '7px', fontSize: '11px', lineHeight: '1.6',
					border: '1px solid var(--dsw-alias-border-l1)',
					background: status.pending ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
					color: status.error ? 'var(--dsw-alias-state-warn-label, #FF8A30)' : 'var(--dsw-alias-label-secondary)'
				}
			}, status.pending ? '正在保存设置…' : (status.error || (status.status === 'ready' && status.writable ? '设置会自动保存到 Host 配置。' : status.message || '配置尚未就绪，当前改动仅作临时预览。')))

			/* 2026-12-10 布局重排（整页重做，不是微调）：
			   旧结构把「整体配色」和「推理条配色」两栏并排 →
			   左栏塞 16 张 152px 卡片被撑到最宽，右栏被挤窄，
			   且两组高度差极大（配色区很高、推理条区很矮），
			   右下半屏留白一片。用户反馈「排列一下」正是这个观感。

			   新结构按「信息重要性 × 高度」重新分配：
			     · 整体配色 —— **独占整宽**。它是首屏视觉焦点，卡片栅格
			       在整宽下能排 5 列，16 套配色从「4 行」压到「3~4 行」，
			       且右缘对齐、不留锯齿。
			     · 外观与材质（推理条 + 排印） | 布局与内容（几何 + 关注窗口）
			       —— 两栏，左宽右窄（3:2），因为前者控件多。
			     · 对话头像 | 系统（总开关 + 余笺 + 高级）—— 两栏 1:1，高度接近。
			   组标题从「大写字母 + 长横线」改为更轻的小标签 + 细线，
			   避免每条长横线都在切割视线。 */
			const groupHeader = (label) => h2('div', {
				'data-buxu-settings-group': label,
				style: { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }
			},
				h2('span', { style: { fontSize: '11px', fontWeight: 600, letterSpacing: '.08em',
					color: 'var(--dsw-alias-label-tertiary)', flex: 'none' } }, label),
				h2('span', { style: { flex: '1', height: '1px',
					background: 'var(--dsw-alias-border-l1)' } })
			)
			/* 2026-11-14 真机白屏修复：React 的 key 是特殊属性，不会进 props，
			   用 r.props.key 查找会全部返回 null（只剩组标题横线、七个分区全空）。
			   rows 是按 1~7 顺序 push 的，直接按下标取：
			   0=总开关 1=整体配色 2=推理条配色 3=布局尺寸 4=对话头像 5=余笺 6=高级 */
			const master = rows[0]
			const palette = rows[1]
			const gradient = rows[2]
			const geometry = rows[3]
			const avatars = rows[4]
			const yujian = rows[5]
			const advanced = rows[6]

			/* 两栏容器：ratio 是左:右 的弹性比例。真正的最小宽度交给
			   flex-basis + minmax，窄窗口下自动折成一栏（flexWrap）。
			   注意不能用 width:% —— 官方容器最大 860px，百分比在窄窗口
			   会算出过窄的栏，控件被压扁。 */
			const twoCol = (a, b, ratio) => h2('div', {
				style: { display: 'flex', flexWrap: 'wrap', gap: '20px 24px', alignItems: 'flex-start' }
			},
				h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px',
					flex: ratio ? ratio[0] : '1 1 300px', minWidth: '260px' } }, a),
				h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px',
					flex: ratio ? ratio[1] : '1 1 300px', minWidth: '240px' } }, b)
			)
			const single = (x) => h2('div', {
				style: { display: 'flex', flexDirection: 'column', gap: '16px' }
			}, x)

			const groups = h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
				groupHeader('外观'),
				/* 配色独占整宽 —— 首屏视觉焦点，卡片栅格在这里才能排满 */
				single(palette),
				twoCol(gradient, geometry, ['3 1 320px', '2 1 240px']),
				groupHeader('内容与布局'),
				twoCol(avatars, h2('div', {
					style: { display: 'flex', flexDirection: 'column', gap: '16px' }
				}, master, yujian, advanced), ['1 1 300px', '1 1 300px'])
			)
			return h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' } },
				statusNode,
				groups
			)
		}

		const selectStyle = {
			font: 'inherit', fontSize: '12px', padding: '4px 8px', borderRadius: '6px',
			border: '1px solid var(--dsw-alias-border-l2)',
			background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)'
		}
		const sliderRow = { display: 'flex', alignItems: 'center', gap: '10px' }

		/**
		 * 错误边界：设置页/面板渲染抛错时，把错误信息**画在面板上**，
		 * 而不是让 React 卸载整棵子树变成白屏。
		 *
		 * 为什么要这个：2026-11-05 设置页白屏排查了很久，
		 * 因为 React 捕获渲染异常后什么都不显示，只能靠离线 harness 复现。
		 * 有了它，线上任何渲染异常都会自曝堆栈。
		 */
		class BuxuBoundary extends React2.Component {
			constructor(props) {
				super(props)
				this.state = { err: null }
			}
			static getDerivedStateFromError(err) {
				return { err }
			}
			componentDidCatch(err, info) {
				console.error('[dsh-theme-buxu] 渲染失败:', err, info)
			}
			render() {
				if (!this.state.err) return this.props.children
				const e = this.state.err
				/* 2026-11-18：崩溃兜底面板的颜色**刻意写死** ——
				   走到这里说明主题层可能已经不可用，不能再依赖 --dsw-* token。
				   2026-12-18：边框/底色固定红色，文字用 light-dark(#D9505A, #FF8A8A)
				   让深浅各自可读（Chromium 123+ 可用；不支持时退回深色档红）。 */
				return h2('div', {
					style: {
						padding: '14px 16px', margin: '8px 0', borderRadius: '6px',
						border: '1px solid #B4232C',
						background: 'rgba(180,35,44,0.08)',
						color: 'light-dark(#D9505A, #FF8A8A)',
						fontFamily: 'Consolas, monospace', fontSize: '11px',
						whiteSpace: 'pre-wrap', lineHeight: '1.6'
					}
				},
					h2('div', { style: { fontWeight: 600, marginBottom: '6px' } }, '不虚 · 质肤 渲染出错'),
					String(e && e.stack || e)
				)
			}
		}

		/**
		 * 设置页「恢复全部默认」用的默认值。
		 *
		 * 2026-12-05 修两处：
		 *   ① `palette` 从过期的 `'slate2'` 改成引用 `DEFAULT_PALETTE_ID`（= 'cloud2'）。
		 *      原值与 index.js:121 的 schema `.default('cloud2')`、client.js 的
		 *      DEFAULT_PALETTE_ID 都不一致 —— 点一次「恢复全部默认」就把配色写成石墨，
		 *      与 README「默认 质肤·云白」矛盾；settingsFromSnapshot（用这个函数兜底）
		 *      也会在快照缺字段时回落 slate2。
		 *      改成引用常量后不会再漂移。
		 *   ② 补齐 7 个原先漏掉的 schema 字段：accentUserSet / effortUserSet /
		 *      effortUserPresets / glassEffect / typography / avatarShape / avatarRing。
		 *      原先这 7 个不在返回对象里，而 patch() 只写 Object.keys(kv) 里有的键 →
		 *      点完「恢复全部默认」后头像形态、外框、玻璃档位、排印优化、跟随标志、
		 *      用户自存预设**全部保持用户当前值**，与按钮文案「恢复全部默认」不符。
		 */
		function DEFAULTS_FOR_UI() {
			return {
				/* 与 lib/index.js 的 BuxuSettingsFields 逐字段对齐（37 个键） */
				enabled: true,
				palette: DEFAULT_PALETTE_ID,
				accent: DEFAULT_ACCENT_FALLBACK,
				/* 跟随标志必须一并回默认 false —— 否则 #6 修的「恢复跟随配色」回不去 */
				accentUserSet: false,
				tone: 'neutral',
				glassEffect: 'soft',
				typography: true,
				/* 已废弃的 5 个几何字段保留（老配置有值，避免 schema 解析失败） */
				panelRadius: 6, panelGutter: 6, topStrip: 6, toolbarHeight: 48,
				sidebarWidth: 268, sidebarRowHeight: 30, bubbleRadius: 14,
				contentMaxWidth: 1400, contentFollowWindow: true,
				avatarsEnabled: true, avatarSize: 26, avatarRadius: 12,
				/* avatarShape 已废弃（印章已删），保留键只为兼容老配置；值固定 person。 */
				avatarShape: 'person',
				avatarRing: false,
				assistantAvatar: '', userAvatar: '',
				assistantAvatarHistory: '[]', userAvatarHistory: '[]', sessionMarks: '{}',
				effortGradient: DEFAULT_EFFORT_GRADIENT,
				effortUserSet: false,
				effortCustomColors: DEFAULT_EFFORT_CUSTOM.slice(),
				effortUserPresets: '[]',
				hiddenPalettes: '[]',
				deletedPalettes: '[]',
				customPalettes: '[]',
				effortParticles: false,
				/* 2026-12-18：推理条星尘粒子动效（Codex 风格），与「材质与刻度」独立；默认开 */
				effortParticleFx: true,
				/* 2026-12-05：降级机制已删（见 CSS_GROUPS 那段说明），字段保留仅为兼容老配置 */
				contractGuard: true,
				/* 2026-12-21：标题栏「余笺」（余额 / 今日用度 / 峰谷尺），默认开；
				   图标默认金色钱袋（用户选图），另有金币 / 线性钱袋 / 余印可选 */
				yujianEnabled: true,
				yujianIcon: 'bag'
			}
		}


		/* ================================================================
		 * 侧栏入口（2026-11-05，参照 dsh-xdpool 的实现）
		 *
		 * 官方两个 slot 配合：
		 *   sidebar.panellist  侧栏列表里的一行（带图标）
		 *   main               点开后占据主区域的内容（key 与行 id 对应）
		 *
		 * 为什么要做：设置页适合「调参数」，但配色/头像这种
		 * 「想边看边调」的东西，塞在设置对话框里每次都要进出。
		 * 侧栏入口给一个常驻的、占满主区的预览台。
		 *
		 * **图标**：官方 settings.section 不带 icon 字段，
		 * 而 sidebar.panellist 的渲染器会调用组件的 size 属性，
		 * 所以这里自己画一个 24x24 的 SVG（与 XD Pool 同构）。
		 * ================================================================ */

		/** 侧栏图标：一滴墨（呼应「质肤」= 质感 + 皮肤）。 */
		function BuxuIcon({ size }) {
			const edge = typeof size === 'number' && size > 0 ? size : 16
			return h2('svg', {
				xmlns: 'http://www.w3.org/2000/svg',
				viewBox: '0 0 24 24',
				width: edge,
				height: edge,
				'aria-hidden': 'true',
				focusable: 'false'
			},
				h2('path', { d: 'M12 2.6c3.6 4.2 6.4 7.6 6.4 11a6.4 6.4 0 1 1-12.8 0c0-3.4 2.8-6.8 6.4-11z', fill: 'currentColor' }),
				h2('circle', { cx: '10.1', cy: '13.4', r: '1.25', fill: 'var(--dsw-alias-bg-layer-1, #161616)' })
			)
		}

		/**
		 * 主区域页面：把设置页的组件包进一个可滚动容器。
		 *
		 * **必须自己管滚动**：官方 .centerCol 是
		 *   display:flex; flex-direction:column; overflow:hidden
		 * slot 渲染进去没有自己的滚动条，内容一多就直接裁掉。
		 * （xdpool 的注释里记了同一个坑）
		 */
		function BuxuPanelPage() {
			return h2('div', {
				'data-buxu-paper-host': '',
				/* 2026-12-14：插件页也要有纸纹。
				   原先只给 centerCol 加了纸纹，而插件页挂在 main 槽、
				   是 DSH 的独立主视图，不在 centerCol 内部 —— 所以那里是纯色。
				   这里给**自己组件的根节点**加一层纸纹背景：
				   · 用自己的 DOM，不碰官方节点，符合 practices.md 的约束
				   · 复用同一份 --buxu-paper-image 变量（见 buildCss 里的定义），
				     纹理与色块、会话区完全一致，不额外加载资源
				   · background-color 保持透明，让底下的 --dsw-alias-bg-base 透出来 */
				style: {
					flex: '1',
					minHeight: '0',
					overflowY: 'auto',
					overflowX: 'hidden',
					padding: '20px 24px 40px',
					display: 'flex',
					flexDirection: 'column',
					/* 2026-12-14 修正：background-blend-mode 在这里**不可用**。
					   它的混合对象是「同一个元素的 background-color」，
					   而这里 background-color 必须是 transparent（要让官方
					   bg-base 透出来），overlay 与透明混合 = 直接盖上去，
					   实测底色直接变成纹理的灰色 128.3（应为 66,75,57）。
					   改成与 centerCol 相同的做法：**::before 伪元素 + mix-blend-mode**，
					   mix-blend-mode 混合的是「伪元素与其背后的实际绘制内容」，
					   能正确压到官方底色上。
					   用 data 属性作选择器锚点（行内 style 写不了伪元素）。 */
					/* 不能用 isolation:isolate —— 它会建立新的层叠上下文，
					   mix-blend-mode 就只跟「隔离层内部的透明底」混合，
					   看不到背后 centerCol 的真实底色，结果整块变成纹理的灰。
					   只要 position:relative，伪元素的 mix-blend-mode 就能
					   混到祖先的真实绘制内容上。 */
					position: 'relative'
				}
			},
				h2('div', {
					style: {
						maxWidth: '860px',
						width: '100%',
						margin: '0 auto',
						display: 'flex',
						flexDirection: 'column',
						gap: '20px'
					}
				},
					h2('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
						h2('span', {
							style: {
								width: '28px',
								height: '28px',
								borderRadius: '8px',
								display: 'inline-flex',
								alignItems: 'center',
								justifyContent: 'center',
								background: 'var(--dsw-alias-bg-layer-2)',
								color: 'var(--dsw-alias-label-primary)',
								flex: 'none'
							}
						}, h2(BuxuIcon, { size: 18 })),
						h2('span', { style: { fontSize: '15px', fontWeight: 600 } }, '不虚 · 质肤'),
						h2('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, 'Buxu Skin')
					),
					h2(BuxuBoundary, null, h2(BuxuSettingsPage, null))
				)
			)
		}

		function apply(ctx) {
			/* 2026-11-23：原先这里把 ctx 存进 glassClientCtx，供透视档
			   （acrylic）发送窗口材质命令用。透视档已删除，该变量不再需要。 */
			let media = null

			/* 回退对话（2026-12-15）：注册进官方公开槽 conversation.chat.user-actions。
			   声明方 dsh-client-ui-chat；走 slots.inject 等声明就绪 + 退避重试，
			   卸载 dispose。旧版「扫描内部 entry 改写 component」已整体移除。 */
			ctx.effect(() => {
				if (!ctx.slots) return
				const bind = (Comp) => (props) => h2(Comp, Object.assign({ ctx: ctx }, props || {}))
				const def = { name: 'conversation.chat.user-actions', id: 'dsh-theme-buxu-rewind', order: 50 }
				const hasInject = typeof ctx.slots.inject === 'function'
				let dispose = null
				let tries = 0
				let timer = null
				let stopped = false
				const attempt = () => {
					if (stopped) return
					try {
						dispose = hasInject
							? ctx.slots.inject('conversation.chat.user-actions',
								() => ctx.slots.register(def, bind(BuxuRewindEntry)))
							: ctx.slots.register(def, bind(BuxuRewindEntry))
					} catch (e) {
						if (++tries < 100 && !stopped) timer = setTimeout(attempt, 100)
					}
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					if (typeof dispose === 'function') { try { dispose() } catch (e) { /* 忽略 */ } }
				}
			}, 'dsh-theme-buxu: rewind user action')

			/* ---- 配置接入（2026-11-05）----
			   服务端 lib/index.js 已用 schemastery 声明 Config；
			   这里通过 ctx.configForms 读快照并订阅变化。
			   拿不到 configForms（旧版 DSH / 降级）时静默跳过，
			   主题用内置默认值照常工作 —— 配置是增强，不是依赖。 */
			ctx.effect(() => {
				let form = null
				try {
					form = ctx.configForms && ctx.configForms.get
						? ctx.configForms.get(SETTINGS_NS)
						: null
				} catch (e) { form = null }
				if (!form) return
				buxuForm = form
				const syncFormStatus = () => {
					const snap = readFormSnapshot()
					/* P1-5：合并式更新，保留 degraded / degradeMessage / disabledGroups。
					   旧版整块覆盖会让契约检查写进去的降级提示闪一下就消失。 */
					buxuFormStatus = Object.assign({}, buxuFormStatus, {
						status: snap && snap.status ? snap.status : 'unavailable',
						writable: !!(snap && snap.writable === true),
						message: snap && snap.status === 'ready' && snap.writable === true
							? '设置会自动保存到 Host 配置。'
							: 'Host 配置未连接或为只读，当前仅作临时预览，重启后可能不会保留。'
					})
				}
				syncFormStatus()
				notifySettingsListeners()

				/**
				 * 读配置快照，**与本地已确认状态合并**（2026-11-06 修复
				 * 「任务中皮肤自己换成石墨」）。
				 *
				 * 旧版直接 return snap.value，而 applySettings 是整体替换
				 * buxuSettings。若服务端在写盘/重载/配置重连的瞬间返回
				 * 未合并用户值的默认快照（schema 里 palette 默认 slate），
				 * subscribe 回调就会把用户选的配色冲掉，界面自己跳回石墨。
				 *
				 * 修法：
				 *   ① Object.assign 以服务端值为准、本地值兜底，避免字段丢失；
				 *   ② palette 必须是 PALETTES 里的合法 id；服务端给了无效值
				 *      （空 / 未合并的默认）时，优先保留本地已确认的选择；
				 *   ③ 本地也没有有效值时，才回落到 schema 默认 slate2。
				 * 这样任何中间态都不会把用户的选择冲掉。
				 */
				let unsubscribe = null
				try {
					unsubscribe = form.subscribe(() => {
						const status = configStatus()
						if (status.pending) {
							/* 本次写事务的完成回调负责裁决；旧订阅值不得覆盖新操作。 */
							notifySettingsListeners()
							return
						}
						syncFormStatus()
						applySettings(settingsFromSubscription(readFormSnapshot()), 'configForms:subscribe')
						/* 色板 scheme 是本插件的显示意图；订阅回读后重绘一次，保证
						   与官方 ThemePresenter 的后续 body 属性投影保持一致。 */
						applyThemeTokens('configForms:repaint')
					})
				} catch (e) { unsubscribe = null }

				applySettings(settingsFromSnapshot(readFormSnapshot(), settingsValue()), 'configForms:initial')
				return () => {
					if (buxuForm === form) buxuForm = null
					/* P1-5：合并式重置，保留降级字段的结构一致性。 */
					buxuFormStatus = Object.assign({}, buxuFormStatus, {
						status: 'unavailable', writable: false,
						message: '配置服务尚未连接，当前改动仅作临时预览。'
					})
					if (typeof unsubscribe === 'function') unsubscribe()
					/* 2026-11-22 用户反馈修复：插件在 DSH 插件管理里被停用/卸载时，
					   此 disposer 就是客户端的清理点 —— 此前只退订配置，注入的
					   <style>、html/body 属性、头像节点全部残留，界面停在主题态
					   不回原生。teardownTheme 全量还原（样式/属性/头像/行内样式）。
					   若 DSH 停用开关不热卸载（需要重载页面才跑 disposer），此修复
					   同样保证重载后原生皮肤能回来。 */
					try { teardownTheme() } catch (e) { /* 忽略：清理失败不阻断卸载 */ }
					notifySettingsListeners()
				}
			}, 'dsh-theme-buxu: settings binding')
			ctx.effect(() => {
				/* 事件回调会收到 Event 对象，不能直接把 applyThemeTokens 当 handler
				   （否则 Event 被当成 where 字符串）。统一包一层写死来源，
				   同时保留同一引用供 removeEventListener 使用。 */
				const onDomReady = () => applyThemeTokens('domready')
				const onColorScheme = () => applyThemeTokens('media:prefers-color-scheme')
				if (!document.body) {
					document.addEventListener('DOMContentLoaded', onDomReady, { once: true })
				} else {
					applyThemeTokens('effect:init')
				}

				media = window.matchMedia('(prefers-color-scheme: dark)')
				media.addEventListener('change', onColorScheme)

				return () => {
					document.removeEventListener('DOMContentLoaded', onDomReady)
					if (media) media.removeEventListener('change', onColorScheme)
					disposeContractCheck()
					if (sidebarObserver) { sidebarObserver.disconnect(); sidebarObserver = null }
					if (centerObserver) { centerObserver.disconnect(); centerObserver = null }
					sidebarColEl = null
					centerColEl = null
					try { endInstantSwitch() } catch (e) { /* 忽略 */ }
					try {
						const guard = document.getElementById(SWITCH_GUARD_ID)
						if (guard) guard.remove()
					} catch (e) { /* 忽略 */ }
					document.documentElement.style.removeProperty('--tn-sidebar-w')
					document.documentElement.style.removeProperty('--tn-center-right')
					const el = document.getElementById(STYLE_ID)
					if (el) el.remove()
					document.documentElement.removeAttribute(ROOT_ATTR)
					if (document.body) document.body.removeAttribute('data-dsh-theme-buxu-avatars')
					/* 还原 body 上被接管的属性方法，别把官方蒙在鼓里 */
					if (darkOverrideRestore) {
						try { darkOverrideRestore() } catch (e) { /* 忽略 */ }
						darkOverrideRestore = null
					}
				}
			}, 'dsh-theme-buxu: css')

			/* 会话内容列宽度偏好 —— **已撤回**（2026-11-04，用户明确「我说的排版不是内容
			   输入区，把内容列宽复原」）。此前写入的 820px 偏好仍在用户 localStorage 里，
			   这里负责把它清掉，交还给官方默认 clamp(680, col*0.64, 920) 与拖宽把手。 */
			ctx.effect(() => {
				try {
					const KEY = 'dsh.conversation.contentWidth'
					if (window.localStorage.getItem(KEY) === '820') {
						window.localStorage.removeItem(KEY)
					}
				} catch (e) { /* localStorage 不可用时跳过 */ }
			}, 'dsh-theme-buxu: content width revert')

			/* ---------------------------------------------------------------
			 * 内容列宽度自适应（P1，2026-11-05）
			 *
			 * **问题**：窗口从 1296 放大到 2576，内容列宽一像素不变（恒 684px），
			 * 超大窗口右侧空出一大片。用户报告「放大窗口后内容对话区没有跟着自适应」。
			 *
			 * **官方机制**（读 dsh-client-ui-conversation 源码）：
			 *   resolveContentWidth(column, pref) =
			 *     pref 非空 → min(max(pref, 640), max(640, column - 176))
			 *     pref 为空 → max(680, min(column * .64, 920))     ← 920 死上限
			 *   结果被写成**行内** --dsh-chat-user-width 到 .an3WzG_body 上，
			 *   再由 CSS 读进 --dsh-chat-content-width。
			 *
			 * **为什么 CSS 改不动**（已排除三版方案，全部留证）：
			 *   ① body 作用域读不到后代元素上的 --dsh-conversation-column-width
			 *      → var() 回落 0 → clamp(680,0,1400) 恒等 680。
			 *   ② 命中 .body 本体重写 --dsh-chat-content-width 也不行：
			 *      官方表达式是 var(--dsh-chat-user-width, clamp(...))，
			 *      语义是"用户宽度优先"，而官方恰恰把像素值写在那里 → 取到同一个值。
			 *   ③ 行内声明优先级高于任何样式表规则，!important 也改变不了这个次序
			 *      （!important 只比较样式表之间）。
			 *
			 * **本方案**：JS 直接往会话容器写行内
			 *     --dsh-chat-content-width: <px> !important
			 *   行内 + !important 是级联最高优先，能压过官方那条读 user 值的表达式。
			 *   值 = clamp(680, column * .64, 1400)：完全沿用官方的 0.64 比例，
			 *   只把 920 放宽到 1400（超宽屏一行过长伤阅读）。
			 *   官方 --dsh-composer-card-max-width = content + 32px，输入卡自动跟随。
			 *
			 * **尊重用户拖宽**：官方宽度把手的 pointerdown 一旦触发，就把标记写进
			 *   localStorage，此后永久让位给官方 JS（清掉我们的行内值），
			 *   主题不再介入 —— 用户的手动偏好不会被覆盖。
			 *   不碰 dsh.conversation.contentWidth（那是用户数据）。
			 * --------------------------------------------------------------- */
			ctx.effect(() => {
				const COLUMN_VAR = '--dsh-conversation-column-width'
				const TARGET_VAR = '--dsh-chat-content-width'
				const DRAGGED_KEY = 'dsh-theme-buxu.contentWidthUserDragged'
				const MIN = 680
				const RATIO = 0.64
				/* 上限与「是否跟随窗口」来自设置（2026-11-05 接通）。
				   关闭跟随时不写行内变量，完全交还官方默认（上限 920）。 */
				const maxWidthOf = () => {
					const s = settingsValue()
					return typeof s.contentMaxWidth === 'number' ? s.contentMaxWidth : 1400
				}
				const followsWindow = () => {
					const s = settingsValue()
					return s.contentFollowWindow !== false
				}

				const read = (k) => {
					try { return window.localStorage.getItem(k) } catch (e) { return null }
				}
				const write = (k, v) => {
					try { window.localStorage.setItem(k, v) } catch (e) { /* 忽略 */ }
				}
				let userDragged = read(DRAGGED_KEY) === '1'

				const findHost = () =>
					document.querySelector('[data-conversation-content]') ||
					document.querySelector("[class*='_body']:has([data-composer-seat])") ||
					document.querySelector("[data-slot='conversation.chat.flow']")?.closest("[class*='_body']") ||
					null

				let applied = null
				const clear = (host) => {
					if (!host) return
					try { host.style.removeProperty(TARGET_VAR) } catch (e) { /* 忽略 */ }
					applied = null
				}
				const evalNow = () => {
					if (!themeEnabled()) return
					const host = findHost()
					if (!host) return
					/* 用户拖过 → 交还官方 JS 全权处理 */
					if (userDragged) { clear(host); return }
					/* 设置里关掉「跟随窗口」→ 撤掉行内变量，交还官方默认 */
					if (!followsWindow()) { clear(host); return }
					let column = 0
					try {
						column = Number.parseFloat(getComputedStyle(host).getPropertyValue(COLUMN_VAR)) || 0
					} catch (e) { column = 0 }
					if (!(column > 0)) column = host.getBoundingClientRect().width || 0
					if (!(column > 0)) return
					const wanted = Math.round(Math.min(maxWidthOf(), Math.max(MIN, column * RATIO)))
					if (applied === wanted) return
					applied = wanted
					buxuSetStyle(host, TARGET_VAR, wanted + 'px', 'important')
				}

				/* 2026-11-07 提速：resize 是低频事件，改用 rAF 下一帧即算，
				   去掉 100ms 防抖延迟。同一帧多次 resize 仍被合并。 */
				let frame = null
				const schedule = () => {
					if (frame !== null) return
					frame = requestAnimationFrame(() => { frame = null; evalNow() })
				}

				/* 用户拖宽把手 → 永久让位 */
				const onPointerDown = (event) => {
					const t = event.target
					if (!(t instanceof Element)) return
					if (t.closest("[class*='widthHandle']") === null) return
					userDragged = true
					write(DRAGGED_KEY, '1')
					clear(findHost())
				}
				document.addEventListener('pointerdown', onPointerDown, true)

				evalNow()
				/* 提速：兜底重算从 600/1600ms 缩到 250/800ms（首帧已算，这只是补漏） */
				setTimeout(evalNow, 250)
				setTimeout(evalNow, 800)
				window.addEventListener('resize', schedule)
				/* 设置改变后由 applySettings 调它重算（effect 只跑一次） */
				contentWidthReeval = schedule

				let observer = null
				const host = findHost()
				if (host && typeof ResizeObserver !== 'undefined') {
					observer = new ResizeObserver(schedule)
					observer.observe(host)
				}
				return () => {
					document.removeEventListener('pointerdown', onPointerDown, true)
					window.removeEventListener('resize', schedule)
					if (frame !== null) cancelAnimationFrame(frame)
					if (observer) observer.disconnect()
					contentWidthReeval = null
					const h = findHost()
					if (h) clear(h)
				}
			}, 'dsh-theme-buxu: content width auto')

			/* ---------------------------------------------------------------
			 * 对话头像（2026-11-05，真实 DOM 节点方案）
			 *
			 * **为什么不用 ::before**：官方滚动容器是
			 *   overflow-x: clip; overflow-y: visible
			 * `overflow-x: clip` 会把伪元素这类不参与布局的绘制内容一并裁掉。
			 * 实测该伪元素的计算样式全部正确（content:"" / 26px / 有背景图），
			 * 但屏幕上一个像素都不显示；同图用真实 fixed 节点画则正常。
			 * → 头像必须是**参与布局的真实节点**。
			 *
			 * 做法：MutationObserver 监听会话流，给
			 *   · 每个「助手回复段」（assistant-step 且非 reasoning）
			 *     插入 <span data-tn-avatar="assistant">
			 *   · 每个用户气泡（data-chat-flow-kind="user"）插入
			 *     <span data-tn-avatar="user">
			 * 节点样式全在 buildCss 里，这里只负责建节点 + 去重。
			 * 幂等：先查是否已有头像节点，有就跳过（避免重复插入）。
			 * 只在序列化层面加节点，不碰官方 React 的 DOM 结构语义
			 * （span 无子节点、pointer-events:none，不影响点击与文本选择）。
			 * --------------------------------------------------------------- */
			ctx.effect(() => {
				const AV = 'data-tn-avatar'
				let observer = null
				let frame = null
				let stopped = false

				const ensure = (host, kind) => {
					if (!host) return
					/* 已有就不重复插（含别处插入的） */
					for (const child of host.children) {
						if (child.getAttribute && child.getAttribute(AV)) return
					}
					const span = document.createElement('span')
					span.setAttribute(AV, kind)
					span.setAttribute('data-buxu-owned', '1')
					span.setAttribute('aria-hidden', 'true')
					/* 插到最前面，配合 CSS 的 absolute left:0 落进 padding 区 */
					host.insertBefore(span, host.firstChild)
				}

				/* scanDirect = 真正的扫描逻辑，**不检查 stopped**。
				   scan = effect 内部用的包装（cleanup 后停止）。
				   avatarsRescan 指向 scanDirect，因此即使本 effect 死了，
				   applyThemeTokens 仍能靠它把头像节点补回来。 */
				const scanDirect = () => {
					/* **总开关守卫**：关闭主题时彻底停手，否则 observer 会把
					   teardown 刚清掉的 avatars 属性 / 头像节点立刻写回来。 */
					if (!themeEnabled()) return
					/* **属性自愈（2026-11-05 修复「头像反复消失」）**：
					   css effect 的 cleanup 会 removeAttribute(avatars)，
					   而 applyThemeTokens 不一定会重跑（切会话 / 右栏开合 / 槽位重挂载时
					   cordis 可能只跑 cleanup）。结果属性永久缺失 →
					   所有头像 CSS（尺寸/背景图/留白）整段不生效 → 头像消失，
					   且只能靠重启恢复（用户多次反馈）。

					   头像扫描器由 MutationObserver 驱动，DOM 一变就跑，
					   所以在这里补写属性是最可靠的自愈点：
					   只要有人删，下一次扫描就补回来。
					   用 getAttribute 判等，避免每帧无谓写 DOM。 */
					try {
						if (GEO.avatarsOn && document.body.getAttribute('data-dsh-theme-buxu-avatars') !== 'on') {
							buxuSetAttr(document.body, 'data-dsh-theme-buxu-avatars', 'on')
						}
					} catch (e) { /* 忽略：属性写入失败不影响后续插入 */ }

					/* 设置里关掉「显示对话头像」→ 移除已有节点并停止插入。
					   （2026-11-05 接通设置项，此前该开关没有任何效果） */
					if (!GEO.avatarsOn) {
						try {
							for (const el of document.querySelectorAll('[' + AV + '][data-buxu-owned="1"]')) el.remove()
						} catch (e) { /* 忽略 */ }
						return
					}
					try {
						/* 助手头像插入条件**必须与 CSS 留白条件完全一致**：
						   [data-chat-flow-kind='assistant-step'][data-chat-group-part='response']
						   [data-chat-flow-kind='assistant-step']:not([data-chat-group-part])
						   官方 data-chat-group-part 只有 3 态：缺失 / response / reasoning
						   （2026-11-09 归档实证；旧注释写的 tool/file 是误记）。 */
						const EDGE = 'data-buxu-avatar-edge'
						/* 2026-11-10 四次修正（用户「我发出信息下面的第一个助手发言不是大头像」）：
						   全局首尾把「首」判到了滚过去的更早回复上，用户当前提问后的
						   第一段成了 mid。改为**按最近一条用户消息分界**：
						   · 取 flow 容器内按 DOM 顺序的全部 [data-chat-flow-kind] 行；
						   · 找到最后一条 user 行的位置，只把它**之后**的合格助手正文段
						     纳入本轮集合 → 用户当前提问下的第一段必然是 first（大）；
						   · 本轮集合的最后一个为 last（大，即「最后总结」），其余 mid；
						   · 找不到 user 行时回退到全部合格段（空会话 / 纯助手视图）；
						   · 每次重算，用户发新消息后大头像自然跟到新一轮；
						   · 不依赖 turn 粒度 / 相邻连续性 / 切会话序号；全部官方 data-* 属性，
						     零哈希；每次扫描先清后设幂等，流式尾段顺延时旧尾自动降 mid。 */
						const flowRoot = document.querySelector("[data-slot='conversation.chat.flow']") || document
						const allRows = flowRoot.querySelectorAll('[data-chat-flow-kind]')
						let lastUserIndex = -1
						for (let i = 0; i < allRows.length; i++) {
							if (allRows[i].getAttribute('data-chat-flow-kind') === 'user') lastUserIndex = i
						}
						/* 2026-11-10 修正（用户「助手头像只有最近的对话有显示」）：
						   旧逻辑跳过历史轮又清掉全部 EDGE 标记 → 历史轮头像整片消失。
						   改为两段式：全部合格段一律 ensure() 插节点、历史轮统一 mid（小头像）；
						   仅最后一轮参与 first/last/mid 首尾判定。
						   2026-11-11：壁纸功能整体回滚后，单独移植本修复回基线。 */
						const allEligible = []
						const eligible = []
						for (let i = 0; i < allRows.length; i++) {
							const el = allRows[i]
							if (el.getAttribute('data-chat-flow-kind') !== 'assistant-step') continue
							const part = el.getAttribute('data-chat-group-part')
							if (!(part === 'response' || part === null || part === '')) continue
							if (el.hidden || (el.closest && el.closest('[hidden]'))) continue
							ensure(el, 'assistant')
							allEligible.push(el)
							if (i > lastUserIndex) eligible.push(el)   /* 仅最后一轮参与首尾 */
						}
						/* 打标：历史轮一律 mid（小头像），最后一轮首尾大、其余 mid。
						   2026-11-12 闪动修复：改为「只在目标值与当前值不同时才写」。
						   旧写法每次扫描都无条件 removeAttribute 全部 + setAttribute 全部
						   （几十段 × 2 次 DOM 写入），body 级 MutationObserver 在发消息/
						   hover 重绘时高频触发 → 反复样式重算 → 官方带 transition:all 的
						   消息操作栏按钮（复制等 28×28 图标）跟着闪。A/B 实测关掉插件
						   样式后不闪，确认插件造成。稳态下目标值不变，写入次数降为 0。 */
						const target = new Map()
						for (const el of allEligible) target.set(el, 'mid')
						const n = eligible.length
						if (n > 0) {
							target.set(eligible[0], 'first')
							if (n > 1) target.set(eligible[n - 1], 'last')
							for (let i = 1; i < n - 1; i++) target.set(eligible[i], 'mid')
						}
						/* 先清理不再合格的旧标记（同样判等，避免无谓写入） */
						for (const el of flowRoot.querySelectorAll('[' + EDGE + ']')) {
							if (!target.has(el) && el.getAttribute(EDGE) !== null) el.removeAttribute(EDGE)
						}
						/* 再按目标值写：值没变就完全不碰 DOM */
						for (const [el, val] of target) {
							if (el.getAttribute(EDGE) !== val) el.setAttribute(EDGE, val)
						}
						/* 用户气泡：头像要挂在气泡**右侧**，不能挂在行容器上
						   （行容器是 flex + justify-content:flex-end，
						   absolute 会落到容器左上角被内容压住）。
						   官方结构：row(userRow) > userStack > bubble，
						   我们在 userRow 里气泡之后插一个静态流节点，
						   flex 布局会把它排在气泡右边。 */
						/* 2026-11-16：四种行容器都要插用户头像 ——
						   durable（user / steering）+ pending（本地回声 / 待处理 steering）。
						   pending 阶段气泡已上屏但没有 data-chat-flow-kind，
						   只认前两种会让头像「慢半拍」到 Host 回传后才出现。 */
						const users = document.querySelectorAll(
							"[data-chat-flow-kind='user'], [data-chat-flow-kind='steering'], [data-submission-echo], [data-pending-steering]"
						)
						for (const el of users) {
							if (el.querySelector('[data-tn-avatar]')) continue
							/* **2026-11-06 修复「这条发言没有头像」**：
							   提问气泡在「选中 / 带图片 / 卡片式」形态下，
							   内部可能没有类名含 bubble 的元素（用户第三张截图
							   就是会话选择后的提问卡）。旧代码 !bubble 直接
							   continue → 头像被静默跳过，且没有任何报错。
							   放宽为三级兜底：bubble → 任意子元素 → 行容器本身，
							   保证节点一定插入；定位统一锚到 el（行容器），
							   避免依赖内部结构。 */
							let host = el.querySelector('[data-message-bubble]') || el.querySelector("[class*='bubble']")
							if (!host) host = el.firstElementChild
							if (!host) host = el
							const span = document.createElement('span')
							span.setAttribute(AV, 'user')
							span.setAttribute('data-buxu-owned', '1')
							span.setAttribute('aria-hidden', 'true')
							/* 锚到行容器右侧：absolute + right 负值落在留白区。
							   行容器本身设 relative，不依赖内部 bubble 的定位。 */
							span.style.setProperty('position', 'absolute', 'important')
							span.style.setProperty('left', 'auto', 'important')
							span.style.setProperty('right', -(GEO.avatarSize + 8) + 'px', 'important')
							span.style.setProperty('top', '0', 'important')
							if (getComputedStyle(el).position === 'static') {
								buxuSetStyle(el, 'position', 'relative', 'important')
							}
							host.appendChild(span)
						}
						/* ---- 提问选择结果气泡（2026-11-06）----
						   dsh-client-ui-user-questions 的 QuestionReplyBubble
						   外层是 [data-question-reply]（官方自带属性，带 callId），
						   内部同样用 UserMessageBubble，但**没有**
						   data-chat-flow-kind='user'，所以上面的循环完全漏掉它。
						   用户反馈「因为是用户选择的执行方案，也要有用户头像」。

						   这个 row 是 flex column + align-items:flex-end，
						   气泡本身限宽且右对齐（[class*='bubbleWidth']），
						   row 右缘并不等于气泡右缘 —— 初版把头像锚在 row 上，
						   中间空出一大段（用户截图「和头像距离太远」）。

						   现在把头像 append 到冒泡宽容器里、relative 由 CSS 给，
						   right 固定 -(avatarSize+8)，紧贴气泡右缘。
						   找不到该容器时退回 row（此时不额外加 padding，
							   避免再把气泡推远）。 */
						const replies = document.querySelectorAll('[data-question-reply]')
						for (const el of replies) {
							if (el.querySelector('[data-tn-avatar]')) continue
							let host = el.querySelector("[class*='bubbleWidth']")
							if (!host) host = el
							const span = document.createElement('span')
							span.setAttribute(AV, 'user')
							span.setAttribute('data-buxu-owned', '1')
							span.setAttribute('aria-hidden', 'true')
							span.style.setProperty('position', 'absolute', 'important')
							span.style.setProperty('left', 'auto', 'important')
							span.style.setProperty('right', -(GEO.avatarSize + 8) + 'px', 'important')
							span.style.setProperty('top', '0', 'important')
							if (getComputedStyle(host).position === 'static') {
								buxuSetStyle(host, 'position', 'relative', 'important')
							}
							host.appendChild(span)
						}
					} catch (e) { /* 诊断失败不干扰界面 */ }
					/* 2026-11-15 闪动修复（第二轮）：同样判等，避免每帧无条件写 right。 */
					const userRight = -(GEO.avatarSize + 8) + 'px'
					for (const span of document.querySelectorAll('[' + AV + '][data-buxu-owned="1"]')) {
						if (span.getAttribute(AV) !== 'user') continue
						if (span.style.getPropertyValue('right') !== userRight ||
							span.style.getPropertyPriority('right') !== 'important') {
							span.style.setProperty('right', userRight, 'important')
						}
					}
				}

				const scan = () => {
					if (stopped) return
					scanDirect()
				}

				/* 2026-11-07 提速：会话切换/头像补扫改用 rAF，下一帧即执行，
				   去掉 150ms 防抖延迟；同一帧多次 DOM 变化仍合并。 */
				const schedule = () => {
					if (frame !== null) return
					frame = requestAnimationFrame(() => { frame = null; scan() })
				}

				/* 注册全局重扫入口（applyThemeTokens 会调）。
				   用一个**不检查 stopped 的独立闭包**：即使本 effect 被 cleanup
				   （stopped=true、observer 断开、节点删光），这个入口仍能被
				   applyThemeTokens 调用把节点补回来。这正是「头像反复消失」
				   在拖滑块/切配色后复现的根因路径。 */
				avatarsRescan = () => {
					if (stopped) return
					try { scanDirect() } catch (e) { /* 忽略 */ }
				}

				scan()
				/* 2026-11-15 轻量化（组 B）：原 200ms + 700ms 两次兜底补扫，
				   200ms 那次与首帧 scan() / observer 的 rAF 补扫高度重叠，且
				   scanDirect 已全面判等（稳态零写入），重复跑只是白耗一次
				   全量 querySelectorAll。合并为单次 700ms 兜底。 */
				setTimeout(scan, 700)

				/* **2026-11-06 根治「切会话发指令后头像消失」**：
				   原先观测的目标是 [data-conversation-content]（当前会话的内容容器）。
				   切会话时 React 会把这个容器**整个卸载并换成新节点**，
				   而 MutationObserver 一旦观测目标被移出 DOM 就永久静默
				   （规范行为）—— 于是新会话的消息渲染时没有任何回调，
				   头像节点从未被插入；若此刻 cordis 还跑了 cleanup，
				   更会把所有头像删光且无人重建。用户实测复现路径正是
				   「切会话 → 发指令 → 头像没了」。

				   修法：观测 document.body（永远不会被替换），subtree:true
				   覆盖所有会话切换；同时额外检测 [data-conversation-content]
				   的节点引用是否变化，变了就**立即**补扫一次（不等 150ms 防抖），
				   让新会话第一批消息就能带上头像。
				   body 级回调次数虽多，但 schedule 有 150ms 防抖且
				   scanDirect 幂等，开销可忽略。 */
				let lastContentRoot = document.querySelector('[data-conversation-content]')
				if (typeof subscribeBodyMutations === 'function' && document.body) {
					observer = subscribeBodyMutations(() => {
						const nowRoot = document.querySelector('[data-conversation-content]')
						/* 2026-11-15 闪动修复（第二轮）：旧写法 hasNewContent 几乎恒为
						   true（会话里总有 user/assistant 行），导致 body 上任何子节点
						   变化（含 hover Tooltip）都**跳过防抖立即全量 scanDirect**。
						   现在只在会话容器引用真的换了（切会话）时立即补扫，其余一律
						   走 rAF 防抖；配合下面各写入点的判等，稳态 hover 零 DOM 写入。 */
						if (nowRoot && nowRoot !== lastContentRoot) {
							lastContentRoot = nowRoot
							/* 会话容器换了：立即重扫，跳过防抖 */
							if (!stopped) {
								try { scanDirect() } catch (e) { /* 忽略 */ }
							}
							return
						}
						schedule()
					})
				}
				/* **body 属性观察器（自愈兜底）**：
				   上面那个 observer 只看会话子树，body 自身的属性变化不会触发它。
				   而 cleanup 删的正是 body 上的 avatars 属性 —— 若那一刻会话 DOM
				   恰好没变，就没有任何东西触发 scan 去补写。
				   这里单独观察 body 属性；发现 avatars 被改成 off/删掉且设置仍是
				   「开启」时，立即补回并扫一次。attributeFilter 限定，开销极小。 */
				let bodyAttrObserver = null
				if (typeof MutationObserver !== 'undefined' && document.body) {
					bodyAttrObserver = new MutationObserver(() => {
						if (stopped || !themeEnabled() || !GEO.avatarsOn) return
						try {
							if (document.body.getAttribute('data-dsh-theme-buxu-avatars') !== 'on') {
								buxuSetAttr(document.body, 'data-dsh-theme-buxu-avatars', 'on')
								schedule()
							}
						} catch (e) { /* 忽略 */ }
					})
					bodyAttrObserver.observe(document.body, {
						attributes: true,
						attributeFilter: ['data-dsh-theme-buxu-avatars']
					})
				}
				/* **折叠分组 hidden 属性补扫（2026-12-25 自查修复）**：
				   当 DSH 把「折叠时的回复」设为「仅最终回答」时，历史轮的中间回复
				   处于折叠分组内，带 hidden 属性 —— scanDirect 会跳过它们（正确），
				   不会给它们插头像/打首尾标记。但用户点开分组时，官方只移除 hidden
				   属性（React motion 直接改属性，不产生 childList / characterData
				   变更），上面的 body hub 收不到通知 → 展开后的中间段落没有头像，
				   原先已插入的也丢失了首尾标记、停在默认尺寸。
				   这里单独观察 hidden 属性（仅该属性，开销极小），展开/收起后
				   下一帧补扫。 */
				let hiddenAttrObserver = null
				if (typeof MutationObserver !== 'undefined' && document.body) {
					hiddenAttrObserver = new MutationObserver(() => { if (!stopped) schedule() })
					hiddenAttrObserver.observe(document.body, {
						attributes: true,
						attributeFilter: ['hidden'],
						subtree: true
					})
				}
				return () => {
					stopped = true
					avatarsRescan = null
					/* 2026-11-27：取消 applyThemeTokens 排下的那次推迟重扫（cleanup 后不得再插节点） */
					if (avatarsRescanFrame !== null && typeof cancelAnimationFrame === 'function') {
						try { cancelAnimationFrame(avatarsRescanFrame) } catch (e) { /* 忽略 */ }
					}
					avatarsRescanFrame = null
					if (frame !== null) cancelAnimationFrame(frame)
					if (observer) observer()   /* hub unsubscribe */
					if (bodyAttrObserver) bodyAttrObserver.disconnect() /* 属性观察保持独立 */
					if (hiddenAttrObserver) hiddenAttrObserver.disconnect()
					for (const el of document.querySelectorAll('[' + AV + ']')) {
						if (el.getAttribute('data-buxu-owned') === '1') el.remove()
					}
				}
			}, 'dsh-theme-buxu: avatars')

			/* 侧栏宽度偏好：官方展开时回到 280px，且 store 不持久化拖拽宽度。
			   主题记住用户拖到的宽度（默认 268），启动与展开时恢复。
			   layout 服务已在 exports.inject 声明；任何访问都 try/catch，
			   可选功能不允许再引发入口激活失败。 */
			ctx.effect(() => {
				const layout = ctx.layout
				if (!layout?.panels || typeof layout.panels.setSidebar !== 'function') return
				const STORE_KEY = 'dsh-theme-buxu.sidebar-width'
				const MIN = 264
				const MAX = 420
				let preferred = (() => {
					const configured = settingsValue().sidebarWidth
					if (typeof configured === 'number' && configured >= MIN && configured <= MAX) return configured
					try {
						const saved = Number.parseInt(window.localStorage.getItem(STORE_KEY) || '', 10)
						if (saved >= MIN && saved <= MAX) return saved
					} catch (e) { /* 旧偏好不可读时回默认值 */ }
					return DEFAULT_SIDEBAR_WIDTH
				})()
				const persist = (w) => {
					try { window.localStorage.setItem(STORE_KEY, String(w)) } catch (e) { /* 旧版降级偏好 */ }
					if (settingsValue().sidebarWidth !== w) persistSettings({ sidebarWidth: w }, 'sidebar:resize').catch(() => {})
				}
				const applyPreferred = () => {
					try { layout.panels.setSidebar(preferred) } catch (e) { /* 忽略 */ }
				}
				let applying = false
				let bootTimer = null
				let bootTries = 0
				let observer = null
				let resizeObserver = null
				let releaseTimer = null
				const releaseSoon = () => {
					if (releaseTimer) clearTimeout(releaseTimer)
					releaseTimer = setTimeout(() => { applying = false }, 300)
				}
				const boot = () => {
					const frame = document.querySelector("[class*='frame']:has([class*='centerCol'])")
					/* **重试有上限**（2026-11-05）：官方 DOM 契约缺失时（降级/视图未挂载）
					   原实现会每 200ms 无限重试，永不停止；虚拟 DOM 桩下甚至同步爆栈。
					   40 次 ≈ 8 秒足够等 React 首帧，之后安静放弃（不影响主题配色）。 */
					if (!frame) {
						if (++bootTries >= 40) return
						bootTimer = setTimeout(boot, 200)
						return
					}
					const col = frame.querySelector("[class*='sidebarCol']")
					if (!frame.hasAttribute('data-sidebar-collapsed')) {
						applying = true
						applyPreferred()
						releaseSoon()
					}
					if (col && typeof ResizeObserver !== 'undefined') {
						resizeObserver = new ResizeObserver(() => {
							if (applying) return
							const w = Math.round(col.getBoundingClientRect().width)
							if (w >= MIN && w <= MAX) { preferred = w; persist(w) }
						})
						resizeObserver.observe(col)
					}
					let wasCollapsed = frame.hasAttribute('data-sidebar-collapsed')
					observer = new MutationObserver(() => {
						const collapsed = frame.hasAttribute('data-sidebar-collapsed')
						if (collapsed) { wasCollapsed = true; return }
						if (!wasCollapsed) return
						wasCollapsed = false
						applying = true
						setTimeout(() => { applyPreferred(); releaseSoon() }, 0)
					})
					observer.observe(frame, { attributes: true, attributeFilter: ['data-sidebar-collapsed'] })
				}
				boot()
				const unsubscribeSettings = subscribeSettings(() => {
					const configured = settingsValue().sidebarWidth
					if (typeof configured !== 'number' || configured < MIN || configured > MAX || configured === preferred) return
					preferred = configured
					applying = true
					applyPreferred()
					releaseSoon()
				})
				return () => {
					unsubscribeSettings()
					if (bootTimer) clearTimeout(bootTimer)
					if (releaseTimer) clearTimeout(releaseTimer)
					if (observer) observer.disconnect()
					if (resizeObserver) resizeObserver.disconnect()
				}
			}, 'dsh-theme-buxu: sidebar width')

			/* ---- slots React 组件 ----
			   conversation.session.header.utilities 是普通 renderSlot
			   （读 dsh-client-ui-conversation 源码确认，不带 only 限制），
			   宿主已经用它渲染 open-in-app / schedule / session-log-export 的按钮，
			   说明可以叠加多个注册。

			   徽标放在这一带，位置由 headerUtilities 的 CSS 决定，
			   组件本身不写任何定位样式（practices.md:36）。

			   **F5 之后徽标消失的根因**（实测 document.title 诊断确认）：
			   ctx.slots.inject(ownerKey, cb) 的所有权回调在 F5 后的重载周期里
			   不执行（诊断显示：注册路径无异常 err=(none)、槽容器存在、
			   唯独徽标不在 DOM）。冷启动时插件树按依赖顺序装载，回调能跑到。
			   修法：不依赖 inject 的所有权回调，effect 内直接 register，
			   register 的返回值本身就是 dispose，正好当 effect cleanup。
			   带退避重试兜底：槽位声明（children 表）若晚于插件执行，
			   SlotCore.register 会抛 "slot is not declared"，重试直到宿主就绪。 */
			ctx.effect(() => {
				if (!ctx.slots) return
				let dispose = null
				let tries = 0
				let timer = null
				let stopped = false
				const attempt = () => {
					if (stopped) return
					try {
						dispose = ctx.slots.register(
							{
								name: 'conversation.session.header.utilities',
								id: 'dsh-theme-buxu-badge',
								order: 100
							},
							ThemeBadge
						)
					} catch (e) {
						if (++tries < 100 && !stopped) timer = setTimeout(attempt, 100)
					}
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					if (dispose) dispose()
				}
			}, 'dsh-theme-buxu: badge')

			/* ---------------------------------------------------------------
			 * 头像自定义（2026-11-05）
			 *
			 * 用户反馈：不该让每个用户自己去改代码换头像，应该在设置页里换。
			 *
			 * **存储**：localStorage，键 dsh-theme-buxu.avatar.{assistant|user}
			 *   值是 dataURL 字符串（上传时由 canvas 压到 128px 再编码）。
			 *   选 localStorage 而不是文件：实测桌面端插件读不到外部文件
			 *   （require.asset 返回原始字符串、/plugins/.../assets/ 路由 404），
			 *   base64 走 localStorage 是唯一在 desktop 上可靠的路。
			 *
			 * **应用**：CSS 里头像用 background-image 内联默认图；
			 *   自定义图存在时，本 effect 把 background-image 覆盖成用户的图
			 *   （行内 style + !important，压过样式表）。清空自定义则移除行内。
			 * --------------------------------------------------------------- */
			/* 注意：AVATAR_KEY / readAvatar / applyAvatarOverrides 三个
			   **必须留在模块级**（2026-11-05 修复）。
			   它们原先在这里（apply 内部），却被模块级的 AvatarRow 引用
			   → 渲染设置页时抛 ReferenceError: readAvatar is not defined
			   → React 卸载整子树 → 设置页白屏。
			   同样的坑这是第二次（第一次是 React2/h2/AvatarRow 本身）。
			   规矩：凡是「组件会引用」的东西，一律放模块级。 */

			/* 头像节点是动态插入的 → 用 MutationObserver 在插入后再套自定义图。
			   2026-11-15 闪动修复（第二轮）：旧写法对 body 的**任何**子节点变化
			   都无条件跑 applyAvatarOverrides()；hover 复制按钮时官方 Tooltip
			   插节点就会触发全量 background-image 写入，配合官方 transition:all
			   让 28×28 操作按钮闪。改为只在「新增节点里真的有头像」时才跑；
			   稳态 hover 不再触发本 observer 的回调工作。 */
			ctx.effect(() => {
				applyAvatarOverrides()
				let obs = null
				if (typeof subscribeBodyMutations === 'function') {
					obs = subscribeBodyMutations((records) => {
						let hasAvatar = false
						for (const r of records) {
							if (r.type !== 'childList' || !r.addedNodes) continue
							for (const n of r.addedNodes) {
								if (!n || n.nodeType !== 1) continue
								if (n.matches && n.matches('[data-tn-avatar]')) { hasAvatar = true; break }
								if (n.querySelector && n.querySelector('[data-tn-avatar]')) { hasAvatar = true; break }
							}
							if (hasAvatar) break
						}
						if (hasAvatar) applyAvatarOverrides()
					})
				}
				const onStorage = (e) => {
					if (e && e.key && e.key.indexOf('dsh-theme-buxu.avatar.') !== 0) return
					applyAvatarOverrides()
				}
				window.addEventListener('storage', onStorage)
				return () => {
					if (obs) obs()   /* hub unsubscribe */
					window.removeEventListener('storage', onStorage)
				}
			}, 'dsh-theme-buxu: avatar overrides')

			/* ---- 任务条进度（2026-11-06 新增；2026-12-24 改为三态分段 + 已完成计数）----
			   官方 TodoPanel 的 progress span 文本形如（零计数的段官方不输出）：
			     中文「2 已完成 · 1 进行中 · 3 待处理」
			     英文「2 completed · 1 in progress · 3 pending」
			     另有日/西/法/德/俄/葡等 locale（统一从官方 locales.ts 抄词表）。
			   官方只有 completed / in_progress / pending 三种状态，整表 last-write-wins。
			   2026-12-24 用户反馈「显示的进度和真实进度不匹配，上次看着 0% 然后直接到
			   100%」：旧版只算 completed/total 的百分比 —— 进行中完全不计、整项任务
			   没有「部分完成」的中间量，且任务列表在长任务里往往到最后才批量标完成，
			   于是长时间 0% 再跳 80%/100%。现在不再伪造连续百分比：
			     · 分段条 --buxu-todo-bar：每项一格，已完成=强调色实心、进行中=强调色
			       42% 淡染、待处理=灰（p.select），格间留细缝；条宽不再表示完成率。
			     · 文案只写「已完成 d/n」（d = completed 数，n = d + 进行中 + 待处理）；
			       进行中由官方正文的「N 进行中」和淡染格表达，不当作已完成。
			   数据完全来自官方渲染出的文本；**只读 DOM、只写 CSS 变量与 data 属性**，
			   不改官方结构、不持有节点引用；cleanup 仅 disconnect observer。
			   2026-12-24 顺带修：旧版只在 panel 的 label 变化时才把 data-buxu-todo-label
			   写到 spans[2]；若官方同文案下替换了 span 节点（重挂，label 不变）→ 新
			   span 没属性、::after 后缀消失，且 panel 属性相同导致再也不补写。现在
			   label 去重看 panel/分段 key，而 span 自身的属性和 label 逐次核对补齐。 */
			ctx.effect(() => {
				let obs = null
				let raf = null
				const TODO_SEL = "[data-testid='todo-panel']"
				/* 官方 locales.ts 的 todo.progress.done/active/pending 全量词表（8 种语言：
				   zh / en / ja / es / fr / de / ru / pt）。长词在前，避免「完了」抢先吃掉「件完了」。 */
				const TODO_STATUS_RE = /(\d+)\s*(已完成|completed|件完了|完了|completado|terminé|abgeschlossen|завершено|concluído|进行中|in progress|件進行中|進行中|en progreso|en cours|in Bearbeitung|в процессе|em andamento|待处理|pending|件保留中|保留中|pendiente|en attente|ausstehend|в ожидании|pendente)/gi
				const DONE_WORD_RE = /^(已完成|completed|件完了|完了|completado|terminé|abgeschlossen|завершено|concluído)$/i
				const ACTIVE_WORD_RE = /^(进行中|in progress|件進行中|進行中|en progreso|en cours|in Bearbeitung|в процессе|em andamento)$/i
				/** 文本 → 三态计数；解析不出任何状态词时返回 null（不写任何东西，保持原生外观）。 */
				const parseTodoProgress = (txt) => {
					let done = 0, active = 0, pending = 0, matched = 0
					for (const m of txt.matchAll(TODO_STATUS_RE)) {
						const n = Number(m[1]) || 0
						const w = m[2]
						if (DONE_WORD_RE.test(w)) { done += n; matched++ }
						else if (ACTIVE_WORD_RE.test(w)) { active += n; matched++ }
						else { pending += n; matched++ }
					}
					const total = done + active + pending
					if (matched === 0 || total <= 0) return null
					return { done, active, pending, total }
				}
				/** 分段进度条 CSS（单个 linear-gradient，硬边 + 0.35% 半缝）：按官方摘要
				   的三类计数依次铺：done 实心格 → active 淡染格 → pending 灰格。
				   总数 1 或格宽很小时不需要缝。 */
				const buildTodoBar = (done, active, pending) => {
					const total = done + active + pending
					if (total <= 0) return null
					const gap = total > 1 ? 0.35 : 0
					const kinds = []
					for (let i = 0; i < done; i++) kinds.push('var(--buxu-todo-done)')
					for (let i = 0; i < active; i++) kinds.push('var(--buxu-todo-doing)')
					for (let i = 0; i < pending; i++) kinds.push('var(--buxu-todo-rest)')
					const stops = []
					let pos = 0
					for (let i = 0; i < total; i++) {
						const lo = i / total * 100 + gap
						const hi = (i + 1) / total * 100 - gap
						if (lo > pos) {
							stops.push('transparent ' + pos.toFixed(3) + '%', 'transparent ' + lo.toFixed(3) + '%')
						} else {
							stops.push('transparent ' + lo.toFixed(3) + '%')
						}
						stops.push(kinds[i] + ' ' + lo.toFixed(3) + '%', kinds[i] + ' ' + hi.toFixed(3) + '%')
						pos = hi
					}
					stops.push('transparent ' + pos.toFixed(3) + '%', 'transparent 100%')
					return 'linear-gradient(90deg, ' + stops.join(', ') + ')'
				}
				/** 后缀文案：只数已标完成的项，绝不把进行中算成完成。locale 跟官方正文走。 */
				const formatTodoLabel = (txt, done, total) => {
					if (/已完成|进行中|待处理/.test(txt) && !/件/.test(txt)) return '已完成 ' + done + '/' + total
					if (/件完了|件進行中|件保留中/.test(txt) || (/(?:^|[^\d已])完了/.test(txt) && !/completed/i.test(txt))) return '完了 ' + done + '/' + total
					if (/completed|\bin progress\b|\bpending\b/i.test(txt)) return done + '/' + total + ' completed'
					if (/completado/i.test(txt) && !/completed/i.test(txt)) return 'completado ' + done + '/' + total
					if (/terminé/i.test(txt)) return 'terminé ' + done + '/' + total
					if (/abgeschlossen/i.test(txt)) return 'abgeschlossen ' + done + '/' + total
					if (/завершено/i.test(txt)) return 'завершено ' + done + '/' + total
					if (/concluído/i.test(txt)) return 'concluído ' + done + '/' + total
					return done + '/' + total
				}
				const apply = () => {
					if (!themeEnabled()) return
					const panel = document.querySelector(TODO_SEL)
					if (!panel) return
					const spans = panel.querySelectorAll('button > span')
					if (spans.length < 3) return
					const txt = (spans[2].textContent || '').trim()
					const prog = parseTodoProgress(txt)
					if (!prog) return
					const { done, active, pending, total } = prog
					const label = formatTodoLabel(txt, done, total)
					const key = done + '|' + active + '|' + pending
					/* 2026-11-15：稳态零写入。仅当三态计数/文案真的变了才写变量；
					   梯度与 label 都由 key 唯一决定。 */
					if (panel.getAttribute('data-buxu-todo-key') !== key ||
						panel.getAttribute('data-buxu-todo-label') !== label) {
						const bar = buildTodoBar(done, active, pending)
						if (bar) {
							buxuSetStyle(panel, '--buxu-todo-bar', bar)
							buxuSetStyle(panel, '--buxu-todo-fill', '100%')
							buxuSetStyle(panel, '--buxu-todo-track', '0%')
						}
						/* 兼容旧变量：ratio = 已完成占比（只是数值，不用于显示）；pct 同义。 */
						const ratio = Math.round(done / total * 100)
						buxuSetStyle(panel, '--buxu-todo-ratio', String(done / total))
						buxuSetStyle(panel, '--buxu-todo-pct', ratio + '%')
						buxuSetAttr(panel, 'data-buxu-todo-key', key)
						buxuSetAttr(panel, 'data-buxu-todo-label', label)
					}
					/* 关键：写到 span 自身（::after 的 attr() 只读所属元素）；即使文案不变，
					   官方若重建了 header span，也要把后缀重新挂上。 */
					if (spans[2].getAttribute('data-buxu-todo-label') !== label) {
						buxuSetAttr(spans[2], 'data-buxu-todo-label', label)
					}
				}
				const schedule = () => {
					if (raf !== null) return
					raf = requestAnimationFrame(() => { raf = null; apply() })
				}
				apply()
				if (typeof MutationObserver !== 'undefined') {
					/* 2026-11-15：只关心 todo-panel 自身的变化。旧写法观测整个 body
					   的 characterData，后台任务/流式输出任何文字都会每帧调度一次，
					   即便 apply 判等不写也白白产生 rAF 风暴。 */
					const inTodo = (node) => {
						if (!node) return false
						if (node.nodeType === 1) {
							if (node.matches && node.matches(TODO_SEL)) return true
							if (node.closest && node.closest(TODO_SEL)) return true
						} else if (node.parentElement && node.parentElement.closest) {
							return !!node.parentElement.closest(TODO_SEL)
						}
						return false
					}
					const shouldSchedule = (records) => {
						for (const r of records) {
							if (inTodo(r.target)) return true
							if (r.addedNodes) {
								for (const n of r.addedNodes) if (inTodo(n)) return true
							}
						}
						return false
					}
					obs = subscribeBodyMutations((records) => {
						if (shouldSchedule(records)) schedule()
					})
				}
				return () => {
					if (raf !== null) cancelAnimationFrame(raf)
					if (obs) obs()   /* hub unsubscribe */
				}
			}, 'dsh-theme-buxu: todo progress')

			/* ---- 推理等级强度条（2026-11-06）----
			   官方模型菜单里「推理等级」与「模型」是同构的两个 menuitem，
			   DOM 无 data-effort 属性、类名是哈希。这里只读不写官方结构：
			   找出标签为「推理等级」的那一行，读它的 cellValue 文本，
			   稳定 hash 出 0..1 的位置写进 --buxu-effort-pos，
			   并打上 data-buxu-effort 让 CSS 画渐变轨与圆点。

			   定位用三重保险（跨语言 + 结构兜底）：
			     ① cellLabel 文本命中 4 种本地化「推理等级」；
			     ② 菜单根页恰有 2 个 menuitem 时，第二个即推理行；
			     ③ 都不满足就跳过，绝不误伤「模型」行。
			   MutationObserver 观测 body（菜单是 portal 挂到 body 的），
			   防抖 120ms；只写同一行的属性/变量，不触碰交互。 */
			ctx.effect(() => {
				let obs = null
				let timer = null
				const EFFORT_LABELS = ['推理等级', 'Effort', '強度', 'Effort']
				/* 真实档位数据（2026-11-07 精确复刻官方 effortChoices）：
				   官方 model-selection client.js L1223-1231 的列表是
				     [ ...(reasoning.defaultEffort === undefined
				          ? [{ key:'provider-default', effort:undefined, label:t('effort.providerDefault') }]
				          : []),
				       ...reasoning.efforts.map(e => ({ key:`effort:${e.id}`, effort:e.id, label:e.name })) ]
				   zh/en 的 effort.providerDefault 都是 "Default"（L1755/L1781）。
				   HY4 无 defaultEffort 且 efforts 只有 High → 恰好 2 项 [Default, High]。
				   之前只读 reasoning.efforts 漏了 Default，档数/映射都错位。 */
				/* 2026-12-24 用户要求「档位用中文」：
				   官方 DSH 自带 adapter 的 effort.name 是英文（Off/Low/High/Max），
				   另一些 provider（xdpool 等）自己给了中文 name（低/中/高/极高/最高/自动）。
				   这里把显示文案统一成本地中文；name 留给界面显示，rawName 保留官方原名，
				   仅在降级去点官方子页 radio 时用 rawName 对文本（官方 radio 仍显示它自己的文本）。
				   已中文的直接透传；不认识的档名原样显示，绝不猜。 */
				/* 显示用中文映射：key 已归一（小写、去空格/连字符、去 reasoning 前缀）。 */
				const effortZhName = (raw) => {
					const s = String(raw == null ? '' : raw).trim()
					if (!s) return s
					const k = s.toLowerCase().replace(/^reasoning[-_ ]?/, '').replace(/[\s_-]+/g, '')
					const map = { off: '关闭', none: '关闭', minimal: '最低', low: '低', medium: '中', mid: '中', high: '高', xhigh: '极高', extrahigh: '极高', veryhigh: '极高', max: '最高', maximum: '最高', ultra: '最高', auto: '自动', default: '默认', providerdefault: '默认', standard: '标准' }
					if (Object.prototype.hasOwnProperty.call(map, k)) return map[k]
					return s
				}
				let efforts = []          // [{ id, name（中文显示）, rawName（官方原名）, effort }]，effort 为提交给 select 的值
				let currentModel = null   // { provider, model }，select 需要
				let defaultEffort = undefined  // 当前模型 reasoning.defaultEffort
				let currentIndex = 0
				let unsubCatalog = null
				let rpcCatalog = null     // ctx.get('remote') 异步兜底
				let lastCatalog = null    // 最近一次目录快照的 value（catalog 刷新期间兜底）
				let unsubDirectory = null
				let boundDirStore = null
				let pendingChoice = null  // { idx, effort, label }：选档在途/刚落地的目标档
				let pendingTimer = null
				let capturedOptions = []  // 根页其它 options 行（如「智能体协作」）的 key/label/value
				let drilledMenu = null    // 已经自动展开过模型列表的 [data-model-menu] 节点
				let dock = null           // 模型页底部 dock（团队行 + 内嵌思考强度滑条）
				let dockDisposer = null
				let hoverOutTimer = null
				/* 智能体团队协作浮层开关（2026-12-24）：不点 trigger、不关菜单。
				   状态真源为官方会话投影 agentTeam.enabled；写入走
				   ctx.remote.agentTeams.setEnabled(sessionId, enabled)（官方同款 RPC）。
				   teamState: { menuId, sid, enabled, pending, confirming, error, disposed, unsubTimer, unsubList } */
				let teamState = null
				/* remote.agentTeams 是官方 dsh-api-gateway 的命名空间服务（服务名 remote.agentTeams）；
				   插件 exports.inject 不能直接列出它——没有该服务的宿主会让整个主题永不激活。
				   改用官方 agent-team 同款做法：在本地 ctx.inject 子作用域拿到带该依赖的
				   scope，拿到后调用 scope.remote.agentTeams.setEnabled。拿不到则开关报错、主题照常。 */
				let teamScope = null
				let teamScopeFiber = null
				const TEAM_TEXT = {
					zh: {
						rowLabel: '智能体团队协作', on: '开启', off: '关闭',
						popTitle: '智能体团队协作', toggleLabel: '开启智能体团队协作',
						desc: '通过共享任务板协调多个智能体的分工与进度，复杂任务表现更佳，token 开销也相应更高。',
						failed: '无法确认智能体团队协作设置已保存，请重试：{message}',
						disableTitle: '确认关闭智能体团队协作？',
						disableDesc: '对话过程中关闭智能体团队协作，将停止共享任务工具和团队协调指令。',
						disableWarn: '关闭后可能影响缓存复用、增加后续 token 用量与开销，并影响当前任务的协作效果。',
						disableCancel: '取消', disableConfirm: '确认关闭', disableClose: '关闭',
						unknown: '状态未知'
					},
					en: {
						rowLabel: 'Agent teamwork', on: 'On', off: 'Off',
						popTitle: 'Agent teamwork', toggleLabel: 'Enable agent teamwork',
						desc: 'Coordinate work and progress across agents with a shared task board for better results on complex tasks, with correspondingly higher token costs.',
						failed: 'Could not confirm the agent teamwork setting was saved. Try again: {message}',
						disableTitle: 'Disable agent teamwork?',
						disableDesc: 'Disabling agent teamwork during a conversation stops the use of shared task tools and team coordination instructions.',
						disableWarn: 'Disabling it may affect cache reuse, increase subsequent token usage and costs, and affect collaboration on the current task.',
						disableCancel: 'Cancel', disableConfirm: 'Disable', disableClose: 'Close',
						unknown: 'Unknown'
					},
					ja: {
						rowLabel: 'エージェント連携', on: 'オン', off: 'オフ',
						popTitle: 'エージェント連携', toggleLabel: 'エージェント連携を有効にする',
						desc: '共有タスクボードで複数のエージェントの分担と進捗を調整します。複雑なタスクでより良い結果が得られますが、その分トークンのコストも高くなります。',
						failed: 'エージェント連携の設定が保存されたことを確認できませんでした。再試行してください: {message}',
						disableTitle: 'エージェント連携を無効にしますか？',
						disableDesc: '会話中にエージェント連携を無効にすると、共有タスクツールとチーム調整用の指示の使用が停止されます。',
						disableWarn: '無効にすると、キャッシュの再利用に影響し、その後のトークン使用量や費用が増加する可能性があります。また、現在のタスクでの連携に影響する可能性があります。',
						disableCancel: 'キャンセル', disableConfirm: '無効にする', disableClose: '閉じる',
						unknown: '不明'
					}
				}
				/** 当前界面语言：官方 locale 快照（只读探测，取不到按中文）。
				   不改 inject、不注册词典——官方 TeamModeToggle 在 slot 里翻译，
				   但我们的浮层不在槽里，只能按快照选词。 */
				const pickTeamDict = () => {
					let active = 'zh'
					try {
						const loc = ctx.get('locale')
						const snap = loc && typeof loc.getSnapshot === 'function' ? loc.getSnapshot() : (loc && loc.getLocale ? loc.getLocale() : null)
						const a = snap && (snap.active || snap.locale || snap.language)
						if (typeof a === 'string' && a) active = a.toLowerCase()
					} catch (e) { /* 使用中文 */ }
					const base = active.split(/[-_]/)[0]
					return { active: base, dict: TEAM_TEXT[base] || TEAM_TEXT.en }
				}
				/** 读官方会话投影里的 agentTeam（兼容多种快照形态）与当前会话 id。 */
				const readTeamSnapshot = () => {
					let sid = null
					try { sid = resolveSessionId() } catch (e) { sid = null }
					let enabled
					try {
						const svc = ctx.get('sessions')
						const list = svc && svc.list
						if (list && typeof list.getSnapshot === 'function') {
							const snap = list.getSnapshot()
							const map = snap && snap.projectionsBySession
							const ent = map && sid ? map[sid] : null
							const vals = ent && ent.values
							const team = vals && vals.agentTeam
							if (team && typeof team.enabled === 'boolean') enabled = team.enabled
						}
					} catch (e) { /* 投影暂不可读 */ }
					return { sid, enabled }
				}
				/** 官方 setEnabled：返回 null 表示成功，字符串为失败原因（同官方 selectTeamMode）。 */
				const callTeamSetEnabled = async (sid, enabled) => {
					try {
						let r = null
						try { r = teamScope && teamScope.remote && teamScope.remote.agentTeams } catch (e) { r = null }
						if (!r) { try { r = ctx.remote && ctx.remote.agentTeams } catch (e) { r = null } }
						if (!r || typeof r.setEnabled !== 'function') return 'agentTeams remote unavailable'
						const response = await r.setEnabled(sid, enabled)
						return response && response.ok === true ? null : ((response && response.error && response.error.message) || 'unknown error')
					} catch (e) {
						return (e && e.message) || String(e)
					}
				}
				/** 控制浮层面板内的全部可访问状态文字（单源：teamState + 字典）。 */
				const teamDictNow = () => pickTeamDict()
				const paintTeamPopover = () => {
					if (!dock || !dock.teamPop || !teamState) return
					const { dict } = teamDictNow()
					const pop = dock.teamPop
					const en = teamState.enabled
					const val = en === true ? dict.on : (en === false ? dict.off : dict.unknown)
					const setText = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt }
					setText(dock.teamPopCur, val)
					if (dock.teamCur && dock.teamCur.textContent !== val) dock.teamCur.textContent = val
					if (dock.teamRow) {
						const aria = dict.rowLabel + '：' + val
						if (dock.teamRow.getAttribute('aria-label') !== aria) buxuSetAttr(dock.teamRow, 'aria-label', aria)
					}
					const sw = dock.teamSwitch
					if (sw) {
						const checked = en === true
						if (sw.getAttribute('aria-checked') !== (checked ? 'true' : 'false')) buxuSetAttr(sw, 'aria-checked', checked ? 'true' : 'false')
						const disabled = en === undefined || teamState.pending === true
						/* 不用原生 disabled：按钮在焦点上时被 disable 会立刻 blur，relatedTarget=null，
						   官方 ModelSelect 的 onBlur 会判定焦点离开菜单而 close()（实测点开关菜单就关）。
						   改用 aria-disabled + 点击守卫；按钮保持可聚焦，焦点留在菜单里，菜单不关。 */
						if (sw.disabled) sw.disabled = false
						if (disabled) { if (sw.getAttribute('aria-disabled') !== 'true') buxuSetAttr(sw, 'aria-disabled', 'true') }
						else if (sw.hasAttribute('aria-disabled')) sw.removeAttribute('aria-disabled')
						const al = dict.toggleLabel || dict.popTitle
						if (sw.getAttribute('aria-label') !== al) buxuSetAttr(sw, 'aria-label', al)
					}
					if (dock.teamDesc) setText(dock.teamDesc, dict.desc)
					if (dock.teamTitle) setText(dock.teamTitle, dict.popTitle)
					if (dock.teamToggleLabel) setText(dock.teamToggleLabel, dict.toggleLabel || dict.popTitle)
					/* 只在官方确实有 agentTeam 能力（投影已到达或有官方选项行）时显示团队行，
					   对齐官方 RootTeamModeSummary 的 `mode === undefined → null`。 */
					if (dock.teamItem) {
						const known = en === true || en === false
						if (known) { if (dock.teamItem.hidden) dock.teamItem.hidden = false }
						else if (!dock.teamItem.hidden) dock.teamItem.hidden = true
					}
					const confirming = teamState.confirming === true
					if (confirming) { buxuSetAttr(pop, 'data-buxu-team-confirming', '') } else if (pop.hasAttribute('data-buxu-team-confirming')) { pop.removeAttribute('data-buxu-team-confirming') }
					if (dock.teamConfirm) { if (confirming) dock.teamConfirm.removeAttribute('hidden'); else dock.teamConfirm.setAttribute('hidden', '') }
					if (dock.teamConfirmTitle) setText(dock.teamConfirmTitle, dict.disableTitle)
					if (dock.teamConfirmDesc) setText(dock.teamConfirmDesc, dict.disableDesc)
					if (dock.teamConfirmWarn) setText(dock.teamConfirmWarn, dict.disableWarn)
					if (dock.teamConfirmCancel) setText(dock.teamConfirmCancel, dict.disableCancel)
					if (dock.teamConfirmOk) setText(dock.teamConfirmOk, dict.disableConfirm)
					const err = dock.teamErr
					if (err) {
						const msg = teamState.error
						if (msg) {
							const text = dict.failed.replace('{message}', msg)
							if (err.textContent !== text) err.textContent = text
							if (err.hasAttribute('hidden')) err.removeAttribute('hidden')
						} else if (!err.hasAttribute('hidden')) err.setAttribute('hidden', '')
					}
					buxuSetAttr(pop, 'data-buxu-team-enabled', en === true ? 'true' : (en === false ? 'false' : 'unknown'))
				}
				/** 订阅列表投影变化：官方 agentTeam 投影更新 → 同步浮层/行状态（微任务批量）。
				   注意 sessions 服务是类实例，订阅入口是 list 快照 store。 */
				const ensureTeamSub = () => {
					if (teamState && teamState.unsubList) return
					try {
						const svc = ctx.get('sessions')
						const list = svc && svc.list
						if (list && typeof list.subscribe === 'function' && !(teamState && teamState.unsubList)) {
							const un = list.subscribe(() => { try { syncTeamFromSnapshot() } catch (e) {} })
							if (teamState) teamState.unsubList = un
						}
					} catch (e) { /* 忽略，靠轮询补偿 */ }
				}
				const syncTeamFromSnapshot = () => {
					if (!teamState || teamState.disposed) return
					const snap = readTeamSnapshot()
					if (snap.enabled !== teamState.enabled) {
						teamState.enabled = snap.enabled
						paintTeamPopover()
					}
				}
				const disposeTeamState = (st) => {
					const s = st || teamState
					if (!s) return
					s.disposed = true
					if (s.pollTimer) { clearInterval(s.pollTimer); s.pollTimer = null }
					if (typeof s.unsubList === 'function') { try { s.unsubList() } catch (e) {} s.unsubList = null }
				}
				/** 点浮层开关：开 → 直接 setEnabled(true)；关 → 若官方 modelSelection.lastUsed
				   非空（对话已用过模型），照官方先弹面板内确认，再 setEnabled(false)。 */
				const toggleTeam = (next) => {
					if (!teamState || teamState.disposed || teamState.pending) return
					if (next === false) {
						let lastUsed
						try {
							const svc = ctx.get('sessions')
							const list = svc && svc.list
							const snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null
							const ent = snap && snap.projectionsBySession && teamState.sid ? snap.projectionsBySession[teamState.sid] : null
							lastUsed = ent && ent.values && ent.values.modelSelection ? ent.values.modelSelection.lastUsed : undefined
						} catch (e) { lastUsed = undefined }
						/* 官方判定：modelSelection !== undefined && modelSelection.lastUsed !== null 才弹确认。
						   投影暂不可读（undefined）时与官方一致：直接提交。 */
						if (lastUsed !== undefined && lastUsed !== null) {
							teamState.confirming = true
							teamState.error = null
							paintTeamPopover()
							return
						}
					}
					commitTeam(next)
				}
				const commitTeam = async (next) => {
					const st = teamState
					if (!st || st.disposed || st.pending) return
					const { sid } = readTeamSnapshot()
					const useSid = sid || st.sid
					if (!useSid) { st.error = 'no session'; paintTeamPopover(); return }
					st.sid = useSid
					st.pending = true
					st.error = null
					st.confirming = false
					paintTeamPopover()
					const failure = await callTeamSetEnabled(useSid, next)
					if (st.disposed || teamState !== st) return
					st.pending = false
					if (failure !== null) st.error = failure
					paintTeamPopover()
					/* 投影经 control frame 推回（通常几十毫秒）；先读一次，没变再短暂轮询兜底。 */
					syncTeamFromSnapshot()
					if (failure === null && st.enabled !== next) {
						let tries = 0
						const t = setInterval(() => {
							if (st.disposed || teamState !== st || ++tries > 30) { clearInterval(t); if (st.pollTimer === t) st.pollTimer = null; return }
							syncTeamFromSnapshot()
							if (st.enabled === next) { clearInterval(t); if (st.pollTimer === t) st.pollTimer = null }
						}, 120)
						st.pollTimer = t
					}
				}
				let effectStopped = false
				let effortGeneration = 0
				const ownedSliders = new Set()
				const sliderDisposers = new Map()
				const SLIDER_ATTR = 'data-buxu-effort-slider'
				const clearPending = () => {
					pendingChoice = null
					if (pendingTimer !== null) { clearTimeout(pendingTimer); pendingTimer = null }
				}
				const armPending = (idx, want) => {
					clearPending()
					pendingChoice = { idx, effort: want ? want.effort : undefined, label: want ? want.name : '' }
					/* 触发器小预览条立即切到目标档（不依赖 directory.store 是否先推 pending 事件）。 */
					try { syncTriggerEffort() } catch (e) { /* 忽略 */ }
					pendingTimer = setTimeout(() => {
						pendingTimer = null
						if (effectStopped || !pendingChoice || pendingChoice.idx !== idx) return
						clearPending()
						try { apply() } catch (e) { /* 忽略 */ }
					}, 4000)
				}
				/** 提交在途标记：给 [data-model-menu] 挂 data-buxu-effort-busy，
				   仅用于「模型列表稳定层」CSS（压掉官方 busy/loading 过渡态造成的
				   行变灰、转圈替换对勾、顶部状态行顶动列表）。保存失败/成功都会被
				   commit 的 finally 清掉；菜单被 React 重建时由 apply 重新兜底清理。 */
				const menuBusySet = (on) => {
					try {
						const menu = document.querySelector('[data-model-menu]')
						if (!menu) return
						/* 以「菜单里是否还有 aria-busy=true 的滑条」为准：commit 结束会先把滑条置回 false。 */
						const active = !!menu.querySelector('[' + SLIDER_ATTR + '][aria-busy="true"]')
						if (on || active) buxuSetAttr(menu, 'data-buxu-effort-busy', '')
						else menu.removeAttribute('data-buxu-effort-busy')
					} catch (e) { /* 忽略 */ }
				}
				/** 当前会话的 ModelDirectory（用于读取真实的 current/pending 与订阅变化）。 */
				const getDirectory = () => {
					try {
						let dirs = null
						try { dirs = ctx.get('modelDirectories') } catch (e) { dirs = null }
						if (!dirs) { try { dirs = ctx.modelDirectories } catch (e) { dirs = null } }
						const sid = resolveSessionId()
						if (dirs && sid && typeof dirs.directoryFor === 'function') {
							const d = dirs.directoryFor(sid)
							if (d && d.store) return d
						}
					} catch (e) { /* 目录不可用 */ }
					return null
				}
				/** 官方 directory.store 快照：{ current, pending, retainedEffort, status }。
				   current 是 projected.next（当前会话选择），pending 是提交中的选择。 */
				const readDirectoryState = () => {
					const d = getDirectory()
					if (!d || !d.store || typeof d.store.getSnapshot !== 'function') return null
					try { return d.store.getSnapshot() || null } catch (e) { return null }
				}

				/** 根页「模型」行 cellValue 上的 data-provider-id / data-model-id
				   （官方 model-selection client.js L1442-1444）。 */
				const readModelKeys = () => {
					const items = document.querySelectorAll("[role='menuitem'][class*='_cell']")
					for (const it of items) {
						const val = it.querySelector("[class*='_cellValue']")
						if (!val) continue
						const p = val.querySelector('[data-provider-id]')
						const m = val.querySelector('[data-model-id]')
						if (p && m) return {
							provider: p.getAttribute('data-provider-id'),
							model: m.getAttribute('data-model-id')
						}
					}
					/* 模型子页（打开即展开模型列表）：当前选中行带 aria-checked=true，
					   renderModelLabel 同样输出 data-provider-id / data-model-id。 */
					const picked = document.querySelector("[role='menuitemradio'][aria-checked='true'] [data-provider-id][data-model-id]")
					if (picked) {
						const p = picked.closest('[data-provider-id]')
						const m = picked.closest('[data-model-id]')
						if (p && m) return {
							provider: p.getAttribute('data-provider-id'),
							model: m.getAttribute('data-model-id')
						}
					}
					/* 目录快照兜底（当前会话真实选择）。 */
					const st = readDirectoryState()
					if (st && st.current && st.current.provider && st.current.model)
						return { provider: st.current.provider, model: st.current.model }
					return null
				}

				/** 取 catalog：优先 ctx.get('modelDirectories').catalog.store 的
				   同步快照（服务构造时已 load()，与菜单开关无关）；
				   拿不到时用 remote.session.modelCatalog() 的异步结果兜底。 */
				const getCatalog = () => {
					let dirs = null
					try { dirs = ctx.get('modelDirectories') } catch (e) { dirs = null }
					if (!dirs) { try { dirs = ctx.modelDirectories } catch (e) { dirs = null } }
					let snap = null
					try {
						const store = dirs && dirs.catalog && dirs.catalog.store
						if (store && typeof store.getSnapshot === 'function') snap = store.getSnapshot()
					} catch (e) { snap = null }
					/* 2026-12-24 回弹修复：catalog.refresh()/invalidate() 期间 status 会短暂
					   变成 idle/loading，但 value 仍保留上一次有效目录。此前这里只在
					   status==='ready' 时取 value，刷新瞬间返回 null → efforts=[] →
					   滑条被重算回 0%（向左回弹），ready 后再跳回新档。现在只要
					   snapshot 里还有 groups 就继续用（并记忆 lastCatalog）。 */
					if (snap && snap.value && Array.isArray(snap.value.groups) && snap.value.groups.length > 0) {
						lastCatalog = snap.value
						return snap.value
					}
					return lastCatalog || rpcCatalog
				}

				/** 从 catalog 精确复刻官方 effortChoices（含 provider-default 项）。 */
				const readEfforts = () => {
					const catalog = getCatalog()
					if (!catalog || !Array.isArray(catalog.groups)) { efforts = []; currentModel = null; return efforts }
					const keys = readModelKeys()
					let model = null
					let groupId = null
					const all = []
					for (const g of catalog.groups) {
						if (!g || !Array.isArray(g.models)) continue
						for (const m of g.models) {
							if (!m) continue
							all.push({ g, m })
							if (!model && keys && g.id === keys.provider && m.id === keys.model) { model = m; groupId = g.id }
							if (!model && !keys && catalog.default &&
								g.id === catalog.default.provider && m.id === catalog.default.model) { model = m; groupId = g.id }
						}
					}
					if (!model && all.length === 1) { model = all[0].m; groupId = all[0].g.id }
					currentModel = model ? { provider: groupId, model: model.id } : (keys || null)
					const r = model && model.reasoning
					defaultEffort = r ? r.defaultEffort : undefined
					if (!r || !Array.isArray(r.efforts)) { efforts = []; currentModel = null; return efforts }
					const list = []
					/* 官方 L1223-1226：defaultEffort 缺失时前置 provider-default 项。
					   effort: undefined 表示"清除显式档位、回落 adapter 默认"。 */
					if (r.defaultEffort === undefined) {
						list.push({ id: '__default__', name: effortZhName('Default'), rawName: 'Default', effort: undefined })
					}
					for (const x of r.efforts) {
						const rawName = String(x.name)
						list.push({ id: String(x.id), name: effortZhName(rawName), rawName, effort: String(x.id) })
					}
					efforts = list
					return efforts
				}

				/** 子页 radio：commit 时点目标档位用。
				   模型子页的 menuitemradio 带 [data-provider-id]，跳过，
				   避免把模型列表误缓存成档位列表。 */
				const readSubpageRadios = () => {
					const radios = document.querySelectorAll("[role='menuitemradio']")
					const arr = []
					for (const r of radios) {
						if (r.querySelector('[data-provider-id]')) continue
						const nameEl = r.querySelector("[class*='_modelName']") || r
						arr.push({
							el: r,
							label: (nameEl.textContent || '').trim(),
							checked: r.getAttribute('aria-checked') === 'true'
						})
					}
					return arr
				}

				/** 当前档位索引：用 cellValue 文本匹配 efforts 的 name / id。
				   官方 cellValue 在"未指定档位"时显示 "Default"（zh/en 都如此），
				   对应我们复刻的 provider-default 项（id '__default__'）。 */
				const indexFromText = (text) => {
					if (!efforts.length) return 0
					const t = (text || '').trim().toLowerCase()
					const keys = (x) => [x.name, x.rawName || '', x.id].map((s) => String(s).toLowerCase())
					let i = efforts.findIndex((x) => keys(x).some((k) => k === t))
					if (i < 0) i = efforts.findIndex((x) =>
						keys(x).some((k) => k && (k.indexOf(t) >= 0 || t.indexOf(k) >= 0)))
					if (i < 0 && /default|默认|デフォルト|predeterminado|standard/i.test(t)) {
						i = efforts.findIndex((x) => x.id === '__default__')
					}
					return i >= 0 ? i : Math.max(0, Math.min(efforts.length - 1, currentIndex))
				}
				/** 档数 = 真实 efforts 长度；目录不可用时为 0（不画假刻度）。 */
				const effectiveCount = (text) => efforts.length
				/** 档位索引 → 滑块位置（槽位中心均分，照豆包 (i+1)/n × 100%：
				    5 档 = 20/40/60/80/100；最低档也有一小段填充，不再贴在 0%。） */
				const posForIndex = (idx, count) => {
					if (count <= 0) return 0
					if (count === 1) return 100
					return Math.round((idx + 1) / count * 1000) / 10
				}
				/** 滑块位置 → 最近档位槽索引（与 posForIndex 互为反算）。 */
				const indexForPos = (pos, count) => {
					if (count <= 1) return 0
					const raw = Math.round(pos / 100 * count - 1)
					return Math.max(0, Math.min(count - 1, raw))
				}

				/** 当前会话 id：优先 sessions 服务，再退 localStorage。
				   官方 ModelDirectory.select 需要 sessionId；拿不到时整条直写通道
				   降级为点子页 radio（功能不丢，但会走官方关闭链）。 */
				const resolveSessionId = () => {
					/* 优先官方 uiWorkspace.selection / uiSession.current：
					   sessions 服务是命令式 API，未必有 currentSessionId 字段；
					   取错会话会让 directory.select 抛 "resolved no scope"。 */
					try {
						const uiw = ctx.get('uiWorkspace')
						const sel = uiw && uiw.selection
						if (sel && typeof sel.getSnapshot === 'function') {
							const v = sel.getSnapshot()
							if (v && v.sessionId && v.subagentAddress === undefined) return v.sessionId
						}
					} catch (e) { /* 忽略 */ }
					try {
						const us = ctx.get('uiSession')
						const cur = us && us.current
						if (cur && typeof cur.getSnapshot === 'function') {
							const k = cur.getSnapshot()
							if (k && k.key) return k.key
						}
					} catch (e) { /* 忽略 */ }
					try {
						const s = ctx.get('sessions')
						if (s) {
							if (typeof s.currentSessionId === 'function') return s.currentSessionId() || null
							if (s.currentSessionId) return s.currentSessionId
							if (s.current && s.current.id) return s.current.id
							if (typeof s.current === 'function') {
								const c = s.current()
								if (c && c.id) return c.id
							}
						}
					} catch (e) { /* 忽略，走兜底 */ }
					try {
						const raw = window.localStorage.getItem('dsh.sessions.current')
						if (raw) {
							const o = JSON.parse(raw)
							if (o && o.sessionId) return o.sessionId
						}
					} catch (e) { /* 忽略 */ }
					return null
				}

				/** 直接写官方服务改当前会话推理档位（需求3：菜单不关 + cellValue 自动同步）。
				   官方 model-selection client.js L869-918 / L946-979 / L1161：
				   directoryFor(sessionId).select({provider,model,reasoningEffort}) 绕开
				   chooseEffort→submit→settleSelection→closeAfterSelection→close 关闭链，
				   modelSelection 投影经 syncInputs 触发 useSyncExternalStore 重渲染 cellValue。
				   effort 为 undefined 时省略 reasoningEffort = 回落 adapter 默认(Default)。
				   返回 true 表示已走直写通道，调用方不必再点 radio。 */
				const selectEffort = async (effort) => {
					if (effectStopped || !currentModel || !currentModel.provider || !currentModel.model) return false
					const sel = { provider: currentModel.provider, model: currentModel.model }
					if (effort !== undefined) sel.reasoningEffort = effort
					try {
						const dirs = ctx.get('modelDirectories')
						const sid = resolveSessionId()
						if (dirs && sid && typeof dirs.directoryFor === 'function') {
							const d = dirs.directoryFor(sid)
							if (d && typeof d.select === 'function') {
								const result = await Promise.resolve(d.select(sel))
								return !!(result && result.ok === true)
							}
						}
					} catch (e) { /* 尝试官方 remote 通道 */ }
					try {
						const remote = ctx.get('remote')
						const sid = resolveSessionId()
						if (remote && sid && remote.session && typeof remote.session.selectModel === 'function') {
							const result = await Promise.resolve(remote.session.selectModel(Object.assign({ sessionId: sid }, sel)))
							return !!(result && result.ok === true)
						}
					} catch (e) { /* 最后使用官方 radio */ }
					return false
				}

				/** 松手：优先直写官方服务（菜单不关、根页文本自动同步）；
				   服务通道不可用时，降级为打开子页点目标 radio（官方会关闭菜单）。 */
				const commit = async (idx, targetRow, srcCount, slider, previousIndex) => {
					const generation = ++effortGeneration
					const want = efforts[idx]
					if (!want || !slider) return false
					/* 选档发出即锁定目标档：官方 store 从 selecting→ready 的中间渲染
					   可能短暂仍是旧 cellValue；在文本未变成新档名前，apply() 不得
					   按旧文本把滑条拉回去（否则先向左回弹再弹回）。 */
					armPending(idx, want)
					buxuSetAttr(slider, 'aria-busy', 'true')
					/* 重试时先收起上一次失败文案（旧的警示浮字只代表上次提交的结果）。 */
					if (slider.getAttribute('data-buxu-effort-error')) buxuSetAttr(slider, 'data-buxu-effort-error', '')
					/* 列表稳定层：见「模型列表『不闪不动』稳定层」CSS。
					   aria-busy 只在直写 directory.select 期间为 true；官方自己进入 loading 时
					   不属此期间（不屏蔽官方首次加载提示）。 */
					menuBusySet(true)
					try {
						if (await selectEffort(want.effort)) {
							if (!effectStopped && generation === effortGeneration) {
								currentIndex = idx
								buxuSetAttr(slider, 'data-buxu-effort-error', '')
								buxuSetAttr(slider, 'aria-valuenow', String(Math.round(posForIndex(idx, srcCount))))
								buxuSetAttr(slider, 'aria-valuetext', want.name)
							}
							return true
						}
						if (effectStopped || generation !== effortGeneration) return false
								/* 仅在直写明确失败后使用官方列表，不把发出请求当成成功。 */
								if (targetRow && typeof targetRow.click === 'function') targetRow.click()
								const clicked = await new Promise((resolve) => {
									requestAnimationFrame(() => {
										if (effectStopped || generation !== effortGeneration) { resolve(false); return }
										const lv = readSubpageRadios()
										const pick = want ? lv.find((r) => {
											const l = r.label.toLowerCase()
											return l === String(want.rawName || want.name).toLowerCase() || l === String(want.name).toLowerCase()
										}) : null
										if (pick && pick.el && typeof pick.el.click === 'function') {
									pick.el.click()
									resolve(true)
								} else resolve(false)
							})
						})
						if (!clicked && !effectStopped && generation === effortGeneration) {
							currentIndex = previousIndex
							clearPending()
							buxuSetAttr(slider, 'data-buxu-effort-error', '未能保存推理档位，请使用官方列表重试。')
						}
						return clicked
					} catch (e) {
						if (!effectStopped && generation === effortGeneration) {
							currentIndex = previousIndex
							clearPending()
							buxuSetAttr(slider, 'data-buxu-effort-error', '推理档位未能保存，请使用官方列表重试。')
						}
						return false
					} finally {
						if (slider.isConnected !== false) buxuSetAttr(slider, 'aria-busy', 'false')
						menuBusySet(false)
					}
				}

				/** 按真实档位数动态生成刻度点与档位文字标签（自适应模型 / 档名）。
				   count=0 表示 catalog 不可用 → 清空，绝不画猜测的假档位。
				   档名取 efforts[i].name（已中文化，含 provider-default 的「默认」），不写死五档；
				   槽位与滑条一致：(i+1)/count × 100%（5 档 = 20/40/60/80/100%，同豆包）。 */
				const refreshTicks = (slider, count) => {
					const ticks = slider.querySelector('[data-buxu-effort-ticks]')
					const labels = slider.querySelector('[data-buxu-effort-labels]')
					const n = count > 0 ? Math.max(1, count) : 0
					const posOf = (i) => ((i + 1) / n * 100).toFixed(1) + '%'
					const fillSlots = (host, isLabel) => {
						if (!host) return
						if (n <= 0) {
							while (host.firstChild) host.removeChild(host.firstChild)
							return
						}
						const same = host.children.length === n &&
							(!isLabel || Array.prototype.every.call(host.children, (c, i) => c.textContent === (efforts[i] ? efforts[i].name : '')))
						if (same) {
							for (let i = 0; i < n; i++) buxuSetStyle(host.children[i], '--buxu-tick-pos', posOf(i))
							return
						}
						while (host.firstChild) host.removeChild(host.firstChild)
						for (let i = 0; i < n; i++) {
							const el = document.createElement('span')
							if (isLabel) {
								buxuSetAttr(el, 'data-buxu-effort-label', '')
								buxuSetAttr(el, 'data-on', 'false')
								el.textContent = efforts[i] ? efforts[i].name : ''
							} else {
								buxuSetAttr(el, 'data-buxu-effort-tick', '')
							}
							buxuSetStyle(el, '--buxu-tick-pos', posOf(i))
							host.appendChild(el)
						}
					}
					fillSlots(ticks, false)
					fillSlots(labels, true)
					if (labels) buxuSetStyle(labels, '--buxu-effort-label-count', String(n > 0 ? n : 1))
				}

				/** 在推理等级行内插入/更新滑块 DOM（2026-12-23 豆包同款布局）。 */
				const buildSlider = (target, text, override) => {
					let slider = target.querySelector('[' + SLIDER_ATTR + ']')
					let sliderDisposer = slider ? sliderDisposers.get(slider) : null
					if (slider && !sliderDisposer) {
						/* 外来或未注册的旧节点只读取，不重复注册事件；重挂由统一清理负责。 */
						ownedSliders.add(slider)
					}
					/* 拖动吸附状态：dragIdx 记住当前吸附到的档位，lastHi 避免重复写 DOM。 */
					let dragIdx = 0
					let lastHi = -1
					/** 当前档位数：每次 apply 写入 view（官方目录/选择优先，其次 cellValue）。
					   挂在节点上共享，已有 slider 复用时旧事件闭包也能读到最新档数。 */
					const view = slider ? (slider.__buxuEffortView || (slider.__buxuEffortView = { count: 0, idx: 0 }))
						: (target.__buxuEffortView || (target.__buxuEffortView = { count: 0, idx: 0 }))
					const currentCount = () => {
						if (view.count > 0) return view.count
						const cv = target.querySelector("[class*='_cellValue']")
						return effectiveCount(cv ? (cv.textContent || '').trim() : '')
					}
					/** 高亮第 idx 档（刻度点 + 标签 data-on='true'），其余清除。
					   只在 idx 变化时写 DOM，避免拖动时刷屏 / 撑大 tracker。 */
					const highlightTick = (idx) => {
						if (idx === lastHi) return
						lastHi = idx
						if (!slider) return
						const syncOn = (host) => {
							if (!host) return
							for (let i = 0; i < host.children.length; i++) {
								const t = host.children[i]
								if (i === idx) {
									if (t.getAttribute('data-on') !== 'true') buxuSetAttr(t, 'data-on', 'true')
								} else if (t.getAttribute('data-on') === 'true') {
									buxuSetAttr(t, 'data-on', 'false')
								}
							}
						}
						syncOn(slider.querySelector('[data-buxu-effort-ticks]'))
						syncOn(slider.querySelector('[data-buxu-effort-labels]'))
					}
					/* 动效层状态：开关 + 档级。只写 2 个属性，不逐帧改样式、不读回动画。
					   data-buxu-fx：设置项 effortParticleFx 总开关；
					   data-buxu-fx-e：0 无 / 1 上浮星尘（第 2 档起）/ 2 星尘 + 扫光（第 3 档起，与豆包 lv>=3 同义）。 */
					let fxApplied = { on: null, stage: -1 }
					/* 位置挂在 DOM 节点上共享：多次 apply 重新进入 buildSlider 时，
					   旧监听闭包与新 __buxuFxSync 读的是同一份位置。 */
					let state = null
					const updateFx = (pct) => {
						const on = settingsValue().effortParticleFx === true
						const count = currentCount()
						const idx = count > 0 ? indexForPos(pct, count) : -1
						const stage = on ? effortFxStageForIndex(idx) : 0
						if (fxApplied.on !== on) {
							fxApplied.on = on
							buxuSetAttr(slider, 'data-buxu-fx', on ? '1' : '0')
						}
						if (fxApplied.stage !== stage) {
							fxApplied.stage = stage
							buxuSetAttr(slider, 'data-buxu-fx-e', String(stage))
						}
					}
					if (!slider) {
						slider = document.createElement('div')
						slider.__buxuEffortView = view
						buxuSetAttr(slider, SLIDER_ATTR, '')
						buxuSetAttr(slider, 'role', 'slider')
						buxuSetAttr(slider, 'tabindex', '0')
						buxuSetAttr(slider, 'aria-label', '推理等级')
						buxuSetAttr(slider, 'aria-valuemin', '0')
						buxuSetAttr(slider, 'aria-valuemax', '100')
						buxuSetAttr(slider, 'aria-busy', 'false')
						buxuSetAttr(slider, 'data-buxu-effort-error', '')
						ownedSliders.add(slider)
						state = slider.__buxuState || (slider.__buxuState = { pos: 0 })
						const bar = document.createElement('div')
						buxuSetAttr(bar, 'data-buxu-effort-bar', '')
						const track = document.createElement('div')
						buxuSetAttr(track, 'data-buxu-effort-track', '')
						const fill = document.createElement('div')
						buxuSetAttr(fill, 'data-buxu-effort-fill', '')
						/* 扫光放在填充内（裁在已填充段里）；高档位 data-buxu-fx-e=2 时运行 */
						const sweep = document.createElement('span')
						sweep.className = 'buxu-fx-sweep'
						fill.appendChild(sweep)
						track.appendChild(fill)
						/* 星尘容器：宽=填充宽、高=bar 24px；22 颗小圆点从轨道下缘上浮 24px */
						const fx = document.createElement('div')
						buxuSetAttr(fx, 'data-buxu-effort-fx', '')
						fx.innerHTML = EFFORT_FX_DUST_MARKUP
						/* 档位刻度点（材质开关打开时才显示），容器在轨道下方 top:20px */
						const ticks = document.createElement('div')
						buxuSetAttr(ticks, 'data-buxu-effort-ticks', '')
						/* 白圆旋钮（16px）放 bar 内而非 track 内：允许探出轨道两端不被裁 */
						const knob = document.createElement('div')
						buxuSetAttr(knob, 'data-buxu-effort-knob', '')
						bar.appendChild(track)
						bar.appendChild(fx)
						bar.appendChild(ticks)
						bar.appendChild(knob)
						/* 档位文字标签行（按钮；位置与文案由 refreshTicks 按 efforts 动态生成） */
						const labels = document.createElement('div')
						buxuSetAttr(labels, 'data-buxu-effort-labels', '')
						slider.appendChild(bar)
						slider.appendChild(labels)
						target.appendChild(slider)

						/* 内嵌块标题行的当前档文案由 syncExisting 跟随 pending 目标档；提交失败回滚时
						   也要把它退回真实档位，否则会出现「滑条/标签已经回到最高，标题仍写着刚才失败的高」。 */
						const rollbackHead = (idx) => {
							/* 触发器内的小预览条同样要退回真实档位（无论失败发生在内嵌条还是根页条）。 */
							try { syncTriggerEffort() } catch (e) {}
							try {
								if (!target || !target.hasAttribute || !target.hasAttribute('data-buxu-effort-item')) return
								const cur = target.querySelector('.buxu-effort-head-cur')
								const name = efforts[idx] ? efforts[idx].name : ''
								if (cur && name && cur.textContent !== name) cur.textContent = name
							} catch (e) { /* 忽略 */ }
						}
						/* ---- 连续拖动 ---- */
						let dragging = false
						let pointerId = null
						let dragStartIndex = currentIndex
						let submitting = false
						const setPos = (v) => {
							state.pos = Math.max(0, Math.min(100, v))
							buxuSetStyle(slider, '--buxu-effort-pos', state.pos.toFixed(1) + '%')
							try { updateFx(state.pos) } catch (e) { /* 动效层失败不影响拖动 */ }
						}
						const posFromEvent = (e) => {
							const r = slider.getBoundingClientRect()
							if (!r.width) return state.pos
							return (e.clientX - r.left) / r.width * 100
						}
						/* 拖动中就近吸附到档位槽 + 高亮该档（需求1）。
						   滑块是连续的，但只在各档位槽之间跳，带明显磁感；
						   松手即选中当前吸附档位（需求2）。 */
						const snapMove = (raw) => {
							const count = currentCount()
							if (count <= 0) { setPos(0); highlightTick(-1); return }
							const idx = indexForPos(Math.max(0, Math.min(100, raw)), count)
							dragIdx = idx
							setPos(posForIndex(idx, count))
							highlightTick(idx)
						}
						const onDown = (e) => {
							if (effectStopped || submitting || dragging || currentCount() <= 1 || (e.button !== undefined && e.button !== 0) || e.isPrimary === false) return
							dragging = true
							pointerId = e.pointerId
							dragStartIndex = currentIndex
							snapMove(posFromEvent(e))
							try { slider.setPointerCapture && slider.setPointerCapture(e.pointerId) } catch (err) {}
							e.preventDefault()
							e.stopPropagation()
						}
						const onMove = (e) => {
							if (!dragging) return
							snapMove(posFromEvent(e))
							e.preventDefault()
						}
						const onUp = (e) => {
							if (!dragging || e.pointerId !== pointerId) return
							dragging = false
							pointerId = null
							try { slider.releasePointerCapture && slider.releasePointerCapture(e.pointerId) } catch (err) {}
							const count = currentCount()
							if (count > 0 && !effectStopped) {
								const idx = Math.max(0, Math.min(count - 1, dragIdx))
								setPos(posForIndex(idx, count))
								highlightTick(idx)
								submitting = true
								Promise.resolve(commit(idx, target, count, slider, dragStartIndex)).then((ok) => {
									submitting = false
									if (!ok && !effectStopped) {
										currentIndex = dragStartIndex
										setPos(posForIndex(dragStartIndex, currentCount()))
										highlightTick(dragStartIndex)
										rollbackHead(dragStartIndex)
										buxuSetAttr(slider, 'data-buxu-effort-error', '未能保存推理档位，请使用官方列表重试。')
									}
								}).catch(() => { submitting = false })
							}
							e.preventDefault()
							e.stopPropagation()
						}
						const onCancel = (e) => {
							if (!dragging || (e.pointerId !== undefined && e.pointerId !== pointerId)) return
							dragging = false
							pointerId = null
							currentIndex = dragStartIndex
							setPos(posForIndex(dragStartIndex, currentCount()))
							highlightTick(dragStartIndex)
							e.preventDefault()
							e.stopPropagation()
						}
						/** 选中第 next 档并提交（键盘方向键 / 点击档位标签共用）。 */
						const choose = (next) => {
							if (effectStopped || submitting) return
							const count = currentCount()
							if (count <= 0) return
							next = Math.max(0, Math.min(count - 1, next))
							if (next === currentIndex) {
								setPos(posForIndex(currentIndex, count))
								highlightTick(currentIndex)
								return
							}
							setPos(posForIndex(next, count))
							highlightTick(next)
							const beforeIndex = currentIndex
							submitting = true
							Promise.resolve(commit(next, target, count, slider, beforeIndex)).then((ok) => {
								submitting = false
								if (!ok && !effectStopped) {
									currentIndex = beforeIndex
									setPos(posForIndex(beforeIndex, currentCount()))
									highlightTick(beforeIndex)
									rollbackHead(beforeIndex)
								}
							}).catch(() => { submitting = false })
						}
						const onKeyDown = (e) => {
							if (effectStopped || submitting) return
							const count = currentCount()
							if (count <= 0) return
							let next = currentIndex
							if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next--
							else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next++
							else if (e.key === 'Home') next = 0
							else if (e.key === 'End') next = count - 1
							else if (e.key === 'Escape') {
								setPos(posForIndex(currentIndex, count))
								highlightTick(currentIndex)
								/* 不拦截 Escape：交给官方菜单返回上一页/关闭（模型页 → 根页）。 */
								return
							} else return
							next = Math.max(0, Math.min(count - 1, next))
							e.preventDefault()
							e.stopPropagation()
							choose(next)
						}
						/* 点击档位文字标签直接切档（走同一 commit；标签不参与拖动）。 */
						const onLabelDown = (e) => { e.stopPropagation() }
						const onLabelClick = (e) => {
							e.preventDefault()
							e.stopPropagation()
							if (effectStopped || submitting) return
							const label = e.target && e.target.closest ? e.target.closest('[data-buxu-effort-label]') : null
							if (!label || !labels) return
							const idx = Array.prototype.indexOf.call(labels.children, label)
							if (idx >= 0) choose(idx)
						}
						const stopBubble = (e) => { e.stopPropagation() }
						const onBlur = () => {
							if (dragging) {
								dragging = false
								pointerId = null
								setPos(posForIndex(dragStartIndex, currentCount()))
								highlightTick(dragStartIndex)
							}
						}
						sliderDisposer = () => {
							onBlur()
							for (const [type, fn] of [
								['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp],
								['pointercancel', onCancel], ['lostpointercapture', onCancel],
								['keydown', onKeyDown], ['blur', onBlur],
								['click', stopBubble]
							]) slider.removeEventListener(type, fn)
							labels.removeEventListener('pointerdown', onLabelDown)
							labels.removeEventListener('click', onLabelClick)
						}
						sliderDisposers.set(slider, sliderDisposer)
						slider.addEventListener('pointerdown', onDown)
						slider.addEventListener('pointermove', onMove)
						slider.addEventListener('pointerup', onUp)
						slider.addEventListener('pointercancel', onCancel)
						slider.addEventListener('lostpointercapture', onCancel)
						slider.addEventListener('keydown', onKeyDown)
						slider.addEventListener('blur', onBlur)
						/* 阻止冒泡到官方行（否则点滑块会触发 drill 打开子页） */
						slider.addEventListener('click', stopBubble)
						labels.addEventListener('pointerdown', onLabelDown)
						labels.addEventListener('click', onLabelClick)
					}
					/* 同步当前档位到滑块位置：按真实档位数动态生成刻度与标签。
					   目录不可用（count=0）时清空，位置归零，绝不用猜测值。 */
					if (!state) state = slider.__buxuState || (slider.__buxuState = { pos: 0 })
					const count = override && override.count > 0 ? override.count : effectiveCount(text)
					view.count = count
					refreshTicks(slider, count)
					const idx = override ? Math.max(0, Math.min(Math.max(0, count - 1), override.idx)) : indexFromText(text)
					view.idx = idx
					/* 以官方 cellValue 为准同步 currentIndex：键盘方向键、拖动取消回退
					   都从真实当前档出发，否则菜单刚打开时 currentIndex=0 会让 ↑/↓ 跳错档。 */
					if (count > 0) currentIndex = idx
					const syncedPos = count > 0 ? posForIndex(idx, count) : 0
					state.pos = syncedPos
					const idxLabel = override && override.label ? override.label : (efforts[idx] ? efforts[idx].name : '')
					buxuSetAttr(slider, 'aria-valuemin', '0')
					buxuSetAttr(slider, 'aria-valuemax', '100')
					buxuSetAttr(slider, 'aria-valuenow', count > 0 ? String(Math.round(syncedPos)) : '0')
					buxuSetAttr(slider, 'aria-valuetext', count > 0 ? (idxLabel || '未知档位') : '目录不可用')
					buxuSetAttr(slider, 'aria-disabled', count <= 1 ? 'true' : 'false')
					buxuSetAttr(slider, 'tabindex', count > 1 && !effectStopped ? '0' : '-1')
					buxuSetStyle(slider, '--buxu-effort-pos', syncedPos.toFixed(1) + '%')
					/* 刻度/标签可能刚被 refreshTicks 重建，强制重算高亮。 */
					lastHi = -1
					highlightTick(count > 0 ? idx : -1)
					fxApplied.stage = -1
					updateFx(syncedPos)
					slider.__buxuFxSync = () => { updateFx(state.pos) }
					return slider
				}

				/** 绑定 catalog：同步 store 订阅 + remote RPC 异步兜底。
				   目录刷新（模型/适配器/凭据变更）时重读档位并重画刻度。 */
				const bindCatalog = () => {
					let dirs = null
					try { dirs = ctx.get('modelDirectories') } catch (e) { dirs = null }
					if (!dirs) { try { dirs = ctx.modelDirectories } catch (e) { dirs = null } }
					try {
						const store = dirs && dirs.catalog && dirs.catalog.store
						if (store && typeof store.subscribe === 'function') {
							unsubCatalog = store.subscribe(() => {
								/* catalog 刷新（refresh/invalidate 保留旧 value）时只做轻量同步：
								   不要用旧 cellValue 文本重跑 buildSlider（那是回弹来源）。 */
								readEfforts()
								if (document.querySelector('[' + SLIDER_ATTR + ']')) { try { syncExisting() } catch (e) {} }
								else apply()
							})
						}
					} catch (e) { unsubCatalog = null }
					/* 即便同步 store 暂未 ready，也用官方 RPC 拉一次（异步兜底）。 */
					try {
						const remote = ctx.get('remote')
						if (remote && remote.session && typeof remote.session.modelCatalog === 'function') {
							const r = remote.session.modelCatalog()
							if (r && typeof r.then === 'function') r.then((resp) => {
								if (resp && resp.value) { rpcCatalog = resp.value; readEfforts(); apply() }
							}).catch(() => {})
						}
					} catch (e) { /* 无 remote 通道时忽略 */ }
				}

				/** 订阅当前会话 ModelDirectory.store（official directory store）：
				   选择落地/投影更新/开始提交都会通知，我们据此同步滑条与 dock 行。
				   会话切换时 directory 可能变化 → apply 里每次核对并重绑。 */
				const ensureDirectorySub = () => {
					const d = getDirectory()
					const store = d && d.store
					if (store === boundDirStore) return
					if (typeof unsubDirectory === 'function') { try { unsubDirectory() } catch (e) {} }
					unsubDirectory = null
					boundDirStore = store || null
					if (store && typeof store.subscribe === 'function') {
						try {
							unsubDirectory = store.subscribe(() => {
								readEfforts()
								if (document.querySelector('[' + SLIDER_ATTR + ']')) { try { syncExisting() } catch (e) {} }
								else apply()
							})
						} catch (e) { unsubDirectory = null }
					}
				}

				/** 官方目录/当前会话状态 → 档位索引。
				   优先级：pendingChoice（提交在途的目标档）> directory.store.current
				   （官方当前选择）> 根页 cellValue 文本。返回 authoritative 表示
				   是否来自官方状态（是则可压过旧文本，避免回弹）。 */
				const effortState = (fallbackText) => {
					if (efforts.length === 0) return { count: 0, idx: -1, label: '', authoritative: false, pending: false }
					const st = readDirectoryState()
					let idx = -1
					let authoritative = false
					if (st && st.current && currentModel &&
						st.current.provider === currentModel.provider && st.current.model === currentModel.model) {
						const explicit = st.current.reasoningEffort
						const eff = explicit !== undefined ? explicit : defaultEffort
						if (eff !== undefined) idx = efforts.findIndex((x) => x.id === String(eff))
						else idx = efforts.findIndex((x) => x.id === '__default__')
						if (idx < 0 && explicit === undefined) idx = 0
						if (idx >= 0) authoritative = true
					}
					let pending = false
					if (pendingChoice) {
						if (authoritative && idx === pendingChoice.idx) {
							clearPending()
						} else {
							idx = pendingChoice.idx
							authoritative = true
							pending = true
						}
					}
					if (idx < 0) {
						if (fallbackText) idx = indexFromText(fallbackText)
						else if (currentIndex >= 0 && currentIndex < efforts.length) idx = currentIndex
						else idx = 0
					}
					const safe = Math.max(0, Math.min(efforts.length - 1, idx))
					const name = pending && pendingChoice && pendingChoice.label
						? pendingChoice.label
						: (efforts[safe] ? efforts[safe].name : (fallbackText || ''))
					return { count: efforts.length, idx: safe, label: name, authoritative, pending }
				}

				const disposeSliderNode = (sl) => {
					if (!sl) return
					try { if (sliderDisposers.has(sl)) sliderDisposers.get(sl)() } catch (e) {}
					sliderDisposers.delete(sl)
					ownedSliders.delete(sl)
					try { if (sl.parentNode) sl.parentNode.removeChild(sl) } catch (e) {}
				}
				/* ---- 输入区模型触发器内：思考强度小预览条 + 中文档位（2026-12-25）----
				   只读官方触发器结构：raw = 官方 [class*='_triggerEffort']（DSH ≤0.3）/ [class*='_triggerCaption']（DSH 0.4+，同一节点改名；英文档名，如 Max/High）。
				   不删、不改写官方节点文本，只给它打 data-buxu-trigger-raw-effort 用 CSS 隐藏；
				   紧挨它后面插入我们自己的 [data-buxu-trigger-effort]（小条 + 中文档位）。
				   这样：
				     · React 仍照常更新官方 raw 节点（换模型/换档），title / aria-label 原样；
				     · xdpool 读 trigger.title + textContent 解析倍率（· x0.11）不受影响；
				     · 主题关闭 / effect 卸载时整块移除并解除 raw 隐藏，官方英文原样回来。 */
				const findModelTrigger = () => {
					try {
						const cands = []
						const push = (el) => { if (el && cands.indexOf(el) < 0) cands.push(el) }
						const labels = document.querySelectorAll("[class*='_triggerLabel'], .trig-name")
						for (const lab of labels) {
							const host = lab.closest ? lab.closest("button[aria-haspopup='menu'], [aria-haspopup='menu'], #trigger") : null
							if (host) push(host)
						}
						for (const btn of document.querySelectorAll("button[class*='_trigger'][aria-haspopup='menu'], #trigger[aria-haspopup='menu']")) push(btn)
						/* 多会话/过渡态时 DOM 里可能同时挂着一个隐藏的旧 composer 触发器：
						   优先有布局盒子的可见触发器，避免把徽标画到隐藏节点上。 */
						for (const el of cands) {
							try { if (el.getClientRects && el.getClientRects().length > 0) return el } catch (e) {}
						}
						return cands[0] || null
					} catch (e) { return null }
				}
				const cleanupTriggerEffort = () => {
					try {
						for (const node of document.querySelectorAll('[data-buxu-trigger-effort]')) {
							if (node.parentNode) node.parentNode.removeChild(node)
						}
						for (const raw of document.querySelectorAll('[data-buxu-trigger-raw-effort]')) raw.removeAttribute('data-buxu-trigger-raw-effort')
					} catch (e) { /* 忽略 */ }
				}
				/** 移除单个触发器上的徽标并恢复官方 raw 节点可见。 */
				const dropTriggerBadge = (trigger, raw, badge) => {
					try {
						if (badge && badge.parentNode) badge.parentNode.removeChild(badge)
						if (trigger) {
							const stale = trigger.querySelectorAll('[data-buxu-trigger-effort]')
							for (let i = 0; i < stale.length; i++) { if (stale[i].parentNode) stale[i].parentNode.removeChild(stale[i]) }
						}
						if (raw && raw.getAttribute('data-buxu-trigger-raw-effort') !== null) raw.removeAttribute('data-buxu-trigger-raw-effort')
					} catch (e) { /* 忽略 */ }
				}
				const ensureTriggerBadge = (trigger, raw) => {
					let badge = trigger.querySelector(':scope > [data-buxu-trigger-effort]')
					if (!badge) {
						/* 清掉触发器里任何残留（热更新/React 重排后可能留下旧节点）。 */
						const stale = trigger.querySelectorAll('[data-buxu-trigger-effort]')
						for (let i = 0; i < stale.length; i++) { try { stale[i].parentNode && stale[i].parentNode.removeChild(stale[i]) } catch (e) {} }
						badge = document.createElement('span')
						/* 徽标是插件自有节点：直接写原生属性/样式，不走 buxuSetAttr/buxuSetStyle
						   （避免官方节点回滚登记表 _inlineTracked 长期持有已卸载的徽标）。 */
						badge.setAttribute('data-buxu-trigger-effort', '')
						badge.setAttribute('aria-hidden', 'true')
						const pill = document.createElement('span')
						pill.setAttribute('data-buxu-trigger-effort-pill', '')
						const fill = document.createElement('span')
						fill.setAttribute('data-buxu-trigger-effort-fill', '')
						pill.appendChild(fill)
						const label = document.createElement('span')
						label.setAttribute('data-buxu-trigger-effort-label', '')
						badge.appendChild(pill)
						badge.appendChild(label)
						if (raw && raw.parentNode) raw.parentNode.insertBefore(badge, raw.nextSibling)
						else trigger.appendChild(badge)
					}
					return badge
				}
				/** 把触发器预览同步到当前真实档位（含 pending 目标档；失败回滚后回到真实档）。 */
				const syncTriggerEffort = () => {
					if (effectStopped) return
					if (!themeEnabled()) { cleanupTriggerEffort(); return }
					const trigger = findModelTrigger()
					if (!trigger) return
					const raw = trigger.querySelector("[class*='_triggerEffort'], [class*='_triggerCaption'], .trig-eff")
					/* 只保留当前触发器的徽标 / raw 隐藏标记（切会话或重建后清掉别处的残留）。 */
					try {
						for (const node of document.querySelectorAll('[data-buxu-trigger-effort]')) {
							if (trigger.contains(node)) continue
							if (node.parentNode) node.parentNode.removeChild(node)
						}
						for (const other of document.querySelectorAll('[data-buxu-trigger-raw-effort]')) {
							if (other === raw) continue
							other.removeAttribute('data-buxu-trigger-raw-effort')
						}
					} catch (e) { /* 忽略 */ }
					let badge = trigger.querySelector(':scope > [data-buxu-trigger-effort]')
					if (!raw) {
						/* 无档位节点的模型 / 加载前空触发器：不显示预览条，清掉我们的节点。 */
						dropTriggerBadge(trigger, raw, badge)
						return
					}
					const rawText = (raw.textContent || '').trim()
					/* 先判断是否有真实目录可画小条。 */
					let ov = null
					try { if (efforts.length > 0) ov = effortState(rawText) } catch (e) { ov = null }
					let zh = ''
					let withPill = false
					let pct = '100.0%'
					if (ov && ov.count > 0 && ov.idx >= 0) {
						zh = ov.label || (efforts[ov.idx] ? efforts[ov.idx].name : '')
						withPill = true
						pct = posForIndex(ov.idx, ov.count).toFixed(1) + '%'
					}
					if (!zh) {
						/* 目录未就绪 / 无 reasoning（官方仅保留 retainedEffort）：
						   仅当官方档名是已知英文档名（可映射成中文）时做中文映射；未知档名不伪装。 */
						const mapped = effortZhName(rawText)
						if (mapped && mapped !== rawText) zh = mapped
					}
					if (!zh) {
						/* 未知档名或本来就是中文：保持官方原样，不伪装。 */
						dropTriggerBadge(trigger, raw, badge)
						return
					}
					/* 官方 raw 节点只打我们自己的隐藏标记（原生 setAttribute，不进官方行内样式回滚表；
					   清理统一走 dropTriggerBadge / cleanupTriggerEffort / teardownTheme）。 */
					if (raw.getAttribute('data-buxu-trigger-raw-effort') === null) raw.setAttribute('data-buxu-trigger-raw-effort', '')
					badge = ensureTriggerBadge(trigger, raw)
					const labelEl = badge.querySelector('[data-buxu-trigger-effort-label]')
					if (labelEl && labelEl.textContent !== zh) labelEl.textContent = zh
					if (withPill) {
						if (badge.hasAttribute('data-buxu-trigger-effort-nopill')) badge.removeAttribute('data-buxu-trigger-effort-nopill')
						if (badge.__buxuTriggerPos !== pct) {
							badge.__buxuTriggerPos = pct
							badge.style.setProperty('--buxu-effort-pos', pct)
						}
					} else if (!badge.hasAttribute('data-buxu-trigger-effort-nopill')) {
						badge.setAttribute('data-buxu-trigger-effort-nopill', '')
					}
					if (badge.getAttribute('data-buxu-trigger-effort-cur') !== zh) badge.setAttribute('data-buxu-trigger-effort-cur', zh)
				}
				const cleanupDock = () => {
					if (hoverOutTimer !== null) { clearTimeout(hoverOutTimer); hoverOutTimer = null }
					if (dock) {
						try { dockDisposer && dockDisposer() } catch (e) {}
						dockDisposer = null
						try { if (dock.item) disposeSliderNode(dock.item.querySelector('[' + SLIDER_ATTR + ']')) } catch (e) {}
						try { if (dock.root && dock.root.parentNode) dock.root.parentNode.removeChild(dock.root) } catch (e) {}
					}
					if (teamState) { disposeTeamState(teamState); teamState = null }
					dock = null
				}

				const EFFORT_ROW_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.6c.5 3.3 1.9 4.9 5.6 6.4-3.7 1.5-5.1 3.1-5.6 6.4-.5-3.3-1.9-4.9-5.6-6.4 3.7-1.5 5.1-3.1 5.6-6.4Z"/></svg>'
				const TEAM_ROW_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="5.6" cy="5.4" r="2.1"/><path d="M1.9 12.9c.3-2.1 1.6-3.3 3.7-3.3s3.4 1.2 3.7 3.3"/><circle cx="11.1" cy="6.3" r="1.7"/><path d="M10.8 9.6c1.8 0 3 1.1 3.3 3"/></svg>'
				const CHEVRON_RIGHT_ICON = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2l4 4-4 4"/></svg>'

				const buildDock = (menu) => {
					cleanupDock()
					const root = document.createElement('div')
					buxuSetAttr(root, 'data-buxu-effort-dock', '')
					/* 模型列表内嵌的「思考强度」块：小标题行 + 48px 滑条（不再悬停弹左侧浮层）。 */
					const item = document.createElement('div')
					buxuSetAttr(item, 'data-buxu-effort-item', '')
					const head = document.createElement('div')
					buxuSetAttr(head, 'data-buxu-effort-head', '')
					head.innerHTML = '<span class="buxu-effort-head-ico">' + EFFORT_ROW_ICON + '</span>' +
						'<span class="buxu-effort-head-label">思考强度</span>' +
						'<span class="buxu-effort-head-cur"></span>'
					item.appendChild(head)
					root.appendChild(item)
					menu.appendChild(root)

					dock = {
						menu, root, item,
						cur: head.querySelector('.buxu-effort-head-cur'),
						teamRow: null, teamCur: null
					}

					/* 内嵌块整块吃掉点击/拖动的冒泡，避免触发官方菜单的其它处理：
					   · pointerdown 且 preventDefault：点击标题/空白处不把焦点从滑条挪到 body
					     （官方 ModelSelect.onBlur 看到 relatedTarget=null 会关菜单）；
					   · click / mousedown 兜底 stopPropagation。
					   滑条自身的拖动/标签点击由 buildSlider 里更具体的事件负责（先于此处冒泡执行）。 */
					const stopEffortEvent = (e) => {
						e.stopPropagation()
						if (e.type === 'pointerdown' || e.type === 'mousedown') e.preventDefault()
					}
					item.addEventListener('pointerdown', stopEffortEvent)
					item.addEventListener('mousedown', stopEffortEvent)
					item.addEventListener('click', stopEffortEvent)
					dockDisposer = () => {
						item.removeEventListener('pointerdown', stopEffortEvent)
						item.removeEventListener('mousedown', stopEffortEvent)
						item.removeEventListener('click', stopEffortEvent)
					}
					/* 智能体协作行：官方有 agentTeam 能力时显示。选项行（capturedOptions）只是
					   label/value 的兜底来源；首开根页时投影可能尚未到达、根页一闪即被自动
					   点进模型列表，所以不能以 capturedOptions 是否为空作为显示条件。
					   paintTeamPopover 会按投影是否可读控制本行显隐。 */
					{
						const opt = capturedOptions.find((o) => o.key === 'agent-team') || capturedOptions[0]
						const tItem = document.createElement('div')
						buxuSetAttr(tItem, 'data-buxu-team-item', '')
						tItem.hidden = true
						const tRow = document.createElement('button')
						tRow.type = 'button'
						buxuSetAttr(tRow, 'data-buxu-effort-row', '')
						buxuSetAttr(tRow, 'role', 'menuitem')
						buxuSetAttr(tRow, 'aria-haspopup', 'true')
						buxuSetAttr(tRow, 'aria-expanded', 'false')
						const tDict0 = pickTeamDict().dict
						buxuSetAttr(tRow, 'aria-label', tDict0.rowLabel)
						tRow.innerHTML = '<span class="buxu-effort-row-ico">' + TEAM_ROW_ICON + '</span>' +
							'<span class="buxu-effort-row-label"></span>' +
							'<span class="buxu-effort-row-cur"></span>' +
							'<span class="buxu-effort-row-chev">' + CHEVRON_RIGHT_ICON + '</span>'
						tRow.querySelector('.buxu-effort-row-label').textContent = tDict0.rowLabel
						tRow.querySelector('.buxu-effort-row-cur').textContent = opt.value || tDict0.unknown
						const tPop = document.createElement('div')
						buxuSetAttr(tPop, 'data-buxu-team-popover', '')
						buxuSetAttr(tPop, 'role', 'group')
						buxuSetAttr(tPop, 'aria-label', tDict0.popTitle)
						tPop.innerHTML =
							'<div class="buxu-team-pop-head"><span class="buxu-team-pop-title"></span><span class="buxu-team-pop-cur"></span></div>' +
							'<div class="buxu-team-toggle-row"><span class="buxu-team-toggle-label"></span>' +
							'<button type="button" role="switch" data-buxu-team-switch aria-checked="false" aria-label=""><span class="buxu-team-thumb"></span></button></div>' +
							'<p class="buxu-team-desc"></p>' +
							'<div class="buxu-team-confirm" hidden><p class="buxu-team-confirm-title"></p>' +
							'<p class="buxu-team-confirm-text"></p><p class="buxu-team-confirm-warn"></p>' +
							'<div class="buxu-team-confirm-actions"><button type="button" class="buxu-team-btn buxu-team-confirm-cancel"></button>' +
							'<button type="button" class="buxu-team-btn buxu-team-btn-primary buxu-team-confirm-ok"></button></div></div>' +
							'<p class="buxu-team-err" role="alert" hidden></p>'
						tItem.appendChild(tRow)
						tItem.appendChild(tPop)
						root.insertBefore(tItem, item)
						dock.teamItem = tItem
						dock.teamRow = tRow; dock.teamCur = tRow.querySelector('.buxu-effort-row-cur')
						dock.teamPop = tPop
						dock.teamPort = tPop
						dock.teamTitle = tPop.querySelector('.buxu-team-pop-title')
						dock.teamPopCur = tPop.querySelector('.buxu-team-pop-cur')
						dock.teamToggleLabel = tPop.querySelector('.buxu-team-toggle-label')
						dock.teamSwitch = tPop.querySelector('[data-buxu-team-switch]')
						dock.teamDesc = tPop.querySelector('.buxu-team-desc')
						dock.teamConfirm = tPop.querySelector('.buxu-team-confirm')
						dock.teamConfirmTitle = tPop.querySelector('.buxu-team-confirm-title')
						dock.teamConfirmDesc = tPop.querySelector('.buxu-team-confirm-text')
						dock.teamConfirmWarn = tPop.querySelector('.buxu-team-confirm-warn')
						dock.teamConfirmCancel = tPop.querySelector('.buxu-team-confirm-cancel')
						dock.teamConfirmOk = tPop.querySelector('.buxu-team-confirm-ok')
						dock.teamErr = tPop.querySelector('.buxu-team-err')
						let teamHoverOutTimer = null
						const placeTeam = () => {
							try {
								buxuSetAttr(tPop, 'data-buxu-team-pop-side', '')
								const rr = tRow.getBoundingClientRect()
								const pr = tPop.getBoundingClientRect()
								if (rr.left - pr.width - 10 < 8) buxuSetAttr(tPop, 'data-buxu-team-pop-side', 'right')
								if (pr.top < 8) {
									const shift = 8 - (rr.bottom - pr.height)
									if (shift > 0) buxuSetStyle(tPop, 'bottom', (-shift).toFixed(0) + 'px')
								} else {
									buxuSetStyle(tPop, 'bottom', '0px')
								}
							} catch (e) { /* 忽略 */ }
						}
						const onTeamEnter = () => {
							if (teamHoverOutTimer !== null) { clearTimeout(teamHoverOutTimer); teamHoverOutTimer = null }
							buxuSetAttr(tRow, 'aria-expanded', 'true')
							placeTeam()
						}
						const onTeamLeave = () => {
							if (teamHoverOutTimer !== null) clearTimeout(teamHoverOutTimer)
							teamHoverOutTimer = setTimeout(() => {
								teamHoverOutTimer = null
								/* 鼠标离开浮层/行：不自动提交确认态，仅复位侧向避让；确认态保留在浮层内待用户选择。 */
								try { buxuSetStyle(tPop, 'bottom', '0px') } catch (e) {}
								try {
									if (!tItem.matches(':hover') && !tItem.matches(':focus-within')) buxuSetAttr(tRow, 'aria-expanded', 'false')
								} catch (e) {}
							}, 250)
						}
						tItem.addEventListener('mouseenter', onTeamEnter)
						tItem.addEventListener('mouseleave', onTeamLeave)
						tItem.addEventListener('focusin', onTeamEnter)
						const onTeamFocusOut = () => {
							setTimeout(() => {
								try {
									if (!tItem.matches(':hover') && !tItem.matches(':focus-within')) buxuSetAttr(tRow, 'aria-expanded', 'false')
								} catch (e) {}
							}, 0)
						}
						tItem.addEventListener('focusout', onTeamFocusOut)
						const onTeamRowClick = (e) => {
							e.preventDefault()
							e.stopPropagation()
							if (effectStopped) return
							/* 行点击不再代理官方 detail、不关菜单。鼠标点行只保持悬停浮层
							   （随后鼠标移开即收起）；键盘 Enter 激活行时 focus-within
							   让浮层保持展开，下一步 Tab 就能到开关。 */
							buxuSetAttr(tRow, 'aria-expanded', 'true')
							/* 鼠标点行前焦点若在浮层里的开关/按钮上（例如刚点过开关又去点行），
							   行 mousedown 被 preventDefault 不会移走焦点，:focus-within 会让浮层
							   在鼠标移开后还钉着。鼠标点击（detail>0）时把焦点移到菜单里浮层外的
							   稳定控件（搜索框/模型行/推理行）；不能直接 blur()——焦点丢到 body 时
							   relatedTarget=null，官方 onBlur 会把菜单关掉。键盘 Enter（detail=0）
							   保留焦点，Tab 仍能到开关。 */
							if (e.detail > 0) {
								try {
									const ae = document.activeElement
									if (ae && ae !== tRow && tItem.contains(ae)) {
										let safe = null
										const menuEl = dock && dock.menu
										const firstRow = menuEl && menuEl.querySelector("[role='menuitemradio']:not([disabled])")
										const input = menuEl && menuEl.querySelector('input')
										if (input && typeof input.focus === 'function') safe = input
										else if (firstRow && typeof firstRow.focus === 'function') safe = firstRow
										if (safe) safe.focus({ preventScroll: true })
									}
								} catch (err) {}
							}
						}
						const stopTeamPop = (e) => { e.stopPropagation() }
						/* 官方根容器 onMouseDown 会对按钮 preventDefault（不抢焦点），实测真实鼠标点
						   浮层内按钮时焦点不会自动落到开关：若原焦点在行上/被状态改动移走，官方
						   onBlur 看到 relatedTarget=null 直接把菜单关了。pointerdown 先把焦点收进
						   仍可见的开关（在菜单内），随后 mousedown/click 焦点不离开菜单。 */
						const onTeamPopDown = (e) => {
							e.stopPropagation()
							try {
								const sw = dock && dock.teamSwitch
								if (sw && document.activeElement !== sw && typeof sw.focus === 'function') sw.focus({ preventScroll: true })
							} catch (err) {}
						}
						const onTeamSwitchClick = (e) => {
							e.preventDefault()
							e.stopPropagation()
							if (effectStopped || !teamState) return
							if (teamState.pending) return
							if (teamState.confirming) return
							const next = teamState.enabled !== true
							toggleTeam(next)
						}
						const onTeamConfirmCancel = (e) => {
							e.preventDefault()
							e.stopPropagation()
							if (!teamState || teamState.pending) return
							/* 先把焦点移到开关，再隐藏确认面板：否则焦点所在的取消按钮被 display:none
							   会触发官方 onBlur（relatedTarget=null）把菜单关掉。 */
							try { if (dock.teamSwitch) dock.teamSwitch.focus() } catch (err) {}
							teamState.confirming = false
							paintTeamPopover()
						}
						const onTeamConfirmOk = (e) => {
							e.preventDefault()
							e.stopPropagation()
							if (!teamState || teamState.pending) return
							/* 确认按钮马上会被 hidden（display:none）。若焦点留在它上面，浏览器会把焦点
							   移到 body，官方 ModelSelect 的 onBlur 看到 relatedTarget=null 就会关菜单。
							   提交前先把焦点移到浮层里的开关（保持可见），焦点始终留在菜单内。 */
							try { if (dock.teamSwitch) dock.teamSwitch.focus() } catch (err) {}
							commitTeam(false)
						}
						const onTeamPopKey = (e) => {
							if (e.key === 'Escape' && teamState && teamState.confirming && !teamState.pending) {
								e.preventDefault()
								e.stopPropagation()
								try { if (dock.teamSwitch) dock.teamSwitch.focus() } catch (err) {}
								teamState.confirming = false
								paintTeamPopover()
							}
						}
						tRow.addEventListener('click', onTeamRowClick)
						/* 行本身不接鼠标焦点（对齐官方菜单：按钮 mousedown 默认被 preventDefault）。
						   否则点行后焦点留在行上，:focus-within 会让浮层在鼠标移开后一直钉着；
						   键盘 Tab 聚焦/Enter 激活不受影响。 */
						const onTeamRowDown = (e) => { e.preventDefault() }
						tRow.addEventListener('mousedown', onTeamRowDown)
						tPop.addEventListener('click', stopTeamPop)
						tPop.addEventListener('pointerdown', onTeamPopDown)
						tPop.addEventListener('keydown', onTeamPopKey)
						dock.teamSwitch.addEventListener('click', onTeamSwitchClick)
						dock.teamConfirmCancel.addEventListener('click', onTeamConfirmCancel)
						dock.teamConfirmOk.addEventListener('click', onTeamConfirmOk)
						/* 初始化状态：读官方投影；订阅 sessions 列表投影变化。 */
						const ts = readTeamSnapshot()
						buxuSetAttr(tPop, 'aria-label', tDict0.popTitle)
						teamState = {
							sid: ts.sid, enabled: ts.enabled, pending: false, confirming: false, error: null,
							disposed: false, pollTimer: null, unsubList: null
						}
						ensureTeamSub()
						paintTeamPopover()
						const prevDisposer = dockDisposer
						const baseDisposer = prevDisposer
						dockDisposer = () => {
							if (teamHoverOutTimer !== null) { clearTimeout(teamHoverOutTimer); teamHoverOutTimer = null }
							tItem.removeEventListener('mouseenter', onTeamEnter)
							tItem.removeEventListener('mouseleave', onTeamLeave)
							tItem.removeEventListener('focusin', onTeamEnter)
							tItem.removeEventListener('focusout', onTeamFocusOut)
							tRow.removeEventListener('click', onTeamRowClick)
							tRow.removeEventListener('mousedown', onTeamRowDown)
							tPop.removeEventListener('click', stopTeamPop)
							tPop.removeEventListener('pointerdown', onTeamPopDown)
							tPop.removeEventListener('keydown', onTeamPopKey)
							dock.teamSwitch.removeEventListener('click', onTeamSwitchClick)
							dock.teamConfirmCancel.removeEventListener('click', onTeamConfirmCancel)
							dock.teamConfirmOk.removeEventListener('click', onTeamConfirmOk)
							if (baseDisposer) baseDisposer()
						}
					}
					return dock
				}

				const updateDock = (menu) => {
					if (!dock || dock.menu !== menu || !menu.contains(dock.root)) {
						/* 防重挂：插件热更新/旧 effect 残留时，先清掉同菜单里的旧 dock 节点，
						   否则新闭包里 dock=null 看不到旧 root，会越叠越多（实测热更新叠出 4 份）。 */
						const stale = menu.querySelectorAll('[data-buxu-effort-dock]')
						for (let i = 0; i < stale.length; i++) { try { stale[i].parentNode && stale[i].parentNode.removeChild(stale[i]) } catch (e) {} }
						buildDock(menu)
					} else {
						const all = menu.querySelectorAll('[data-buxu-effort-dock]')
						for (let i = 0; i < all.length; i++) { if (all[i] !== dock.root) { try { all[i].parentNode && all[i].parentNode.removeChild(all[i]) } catch (e) {} } }
					}
					/* 提交在途时官方可能替换菜单节点/重绘；把稳定层标记按滑条真实状态续上。 */
					menuBusySet(false)
					const ov = effortState(lastKnownText)
					if (!ov || ov.count <= 0) {
						if (dock.cur) dock.cur.textContent = '—'
						const sl0 = dock.item.querySelector('[' + SLIDER_ATTR + ']')
						if (sl0) buxuSetAttr(sl0, 'aria-disabled', 'true')
						return
					}
					if (dock.cur && dock.cur.textContent !== ov.label) dock.cur.textContent = ov.label
					buxuSetAttr(dock.item, 'data-buxu-effort-cur', ov.label)
					buxuSetAttr(dock.item, 'aria-label', '思考强度：' + ov.label)
					buxuSetAttr(dock.item, 'role', 'group')
					/* 内嵌滑条复用同一套 buildSlider（标题行由上方 head 渲染）。 */
					buildSlider(dock.item, ov.label, { count: ov.count, idx: ov.idx, label: ov.label })
				}

				/** 轻量同步（2026-12-24 回弹修复）：catalog 刷新 / directory.store 通知时
				   只更新已有滑条的位置、文案、动效档，**不**按官方旧 cellValue 文本重建
				   滑条。官方 select 后 catalogs/document 事件会先于新投影到达，旧文本
				   若被当作当前档重算，滑条会先向左弹回旧档再跳回新档。 */
				const syncExisting = () => {
					if (effectStopped) return
					if (!themeEnabled()) { cleanupTriggerEffort(); return }
					readEfforts()
					try { syncTriggerEffort() } catch (e) {}
					const ov = effortState(lastKnownText)
					if (ov.count <= 0) return
					const idx = Math.max(0, Math.min(ov.count - 1, ov.idx))
					const pos = posForIndex(idx, ov.count)
					const label = ov.label || (efforts[idx] ? efforts[idx].name : '')
					const syncOne = (sl) => {
						if (!sl || !sl.isConnected) return
						const cur = sl.__buxuState || (sl.__buxuState = { pos: 0 })
						const changed = Math.abs(cur.pos - pos) > 0.05
						if (changed) {
							cur.pos = pos
							buxuSetStyle(sl, '--buxu-effort-pos', pos.toFixed(1) + '%')
							const v = sl.__buxuEffortView
							if (v) v.idx = idx
							try { if (sl.__buxuFxSync) sl.__buxuFxSync() } catch (e) {}
							const labels = sl.querySelector('[data-buxu-effort-labels]')
							if (labels) {
								for (let i = 0; i < labels.children.length; i++) {
									const t = labels.children[i]
									const on = i === idx ? 'true' : 'false'
									if (t.getAttribute('data-on') !== on) buxuSetAttr(t, 'data-on', on)
								}
							}
						}
						const vt = label || '未知档位'
						if (sl.getAttribute('aria-valuetext') !== vt) buxuSetAttr(sl, 'aria-valuetext', vt)
						const now = String(Math.round(pos))
						if (sl.getAttribute('aria-valuenow') !== now) buxuSetAttr(sl, 'aria-valuenow', now)
					}
					try {
						const rootT = document.querySelector("[role='menuitem'][data-buxu-effort]")
						if (rootT) {
							const sl = rootT.querySelector('[' + SLIDER_ATTR + ']')
							if (sl) { syncOne(sl); if (ov.count > 0) currentIndex = idx }
						}
					} catch (e) {}
					if (dock && dock.menu && dock.menu.contains(dock.root)) {
						if (dock.cur && dock.cur.textContent !== label) dock.cur.textContent = label
						buxuSetAttr(dock.item, 'aria-label', '思考强度：' + label)
						buxuSetAttr(dock.item, 'data-buxu-effort-cur', label)
						const sl = dock.item.querySelector('[' + SLIDER_ATTR + ']')
						if (sl) { syncOne(sl); currentIndex = idx }
					}
				}

				let lastKnownText = ''
				const apply = () => {
					if (effectStopped) return
					if (!themeEnabled()) { cleanupTriggerEffort(); return }
					/* 从 catalog 读当前模型真实档位（根页同步，无需子页） */
					readEfforts()
					ensureDirectorySub()
					/* 输入区触发器里的小预览条 + 中文档位：不依赖菜单，始终跟随真实档位。 */
					try { syncTriggerEffort() } catch (e) {}
					const menu = document.querySelector('[data-model-menu]')
					if (!menu) {
						drilledMenu = null
						/* 推理强度行已改为列表内嵌滑条：不再有「关菜单→重开进官方子页」的代理流程。 */
						cleanupDock()
						return
					}
					const cells = Array.prototype.slice.call(menu.querySelectorAll("[role='menuitem'][class*='_cell']"))
					if (cells.length > 0) {
						/* 根页：捕获 root options 行（如「智能体团队协作 开启/关闭」），
						   供模型列表底部 dock 显示与代点。 */
						const opts = []
						const optBtns = menu.querySelectorAll('[data-model-menu-pane]')
						for (const b of optBtns) {
							const key = b.getAttribute('data-model-menu-pane')
							if (!key) continue
							const spans = b.querySelectorAll('span')
							const label = spans[0] ? (spans[0].textContent || '').trim() : key
							const value = spans[1] ? (spans[1].textContent || '').trim() : ''
							opts.push({ key, label, value })
						}
						if (opts.length > 0) capturedOptions = opts
						let target = null
						for (const it of cells) {
							const label = it.querySelector("[class*='_cellLabel']")
							if (label && EFFORT_LABELS.indexOf((label.textContent || '').trim()) >= 0) { target = it; break }
						}
						if (!target && cells.length === 2) {
							const l2 = cells[1].querySelector("[class*='_cellLabel']")
							const t2 = l2 ? (l2.textContent || '').trim() : ''
							if (!/^(模型|Model|モデル|modelo)$/i.test(t2)) target = cells[1]
						}
						/* 需求：点开模型菜单直接展开模型列表 → root 出现时自动点「模型」行。 */
						if (drilledMenu !== menu) {
							const modelCell = cells.find((it) => {
								const l = it.querySelector("[class*='_cellLabel']")
								return l && /^(模型|Model|モデル|modelo)$/i.test((l.textContent || '').trim())
							}) || cells[0]
							drilledMenu = menu
							cleanupDock()
							if (modelCell && typeof modelCell.click === 'function') {
								try { modelCell.click() } catch (e) {}
								/* 兜底：若点击没有切到模型子页（如官方结构变化/离线桩），
								   稍后再 apply 一次让根页滑条照常出现，不把功能卡死。 */
								setTimeout(() => { if (!effectStopped) { try { apply() } catch (e) {} } }, 90)
								return
							}
						}
						cleanupDock()
						if (!target) return
						const val = target.querySelector("[class*='_cellValue']")
						const text = val ? (val.textContent || '').trim() : ''
						if (!text) return
						lastKnownText = text
						buxuSetAttr(target, 'data-buxu-effort', '')
						const ov = effortState(text)
						if (ov.count > 0 && ov.authoritative) buildSlider(target, text, { count: ov.count, idx: ov.idx, label: ov.label })
						else buildSlider(target, text)
						return
					}
					/* 模型子页（打开即展开的模型列表）：底部 dock（团队行 + 内嵌思考强度滑条）。 */
					const inModelPane = !!menu.querySelector("[role='menuitemradio'] [data-provider-id]")
					if (inModelPane) {
						updateDock(menu)
						return
					}
					cleanupDock()
				}
				/* 2026-11-07 提速：菜单弹出后滑块要"跟手"出现。
				   原来是 120ms setTimeout 防抖，菜单 DOM 就绪后还要等 120ms 才插入，
				   肉眼就是慢半拍。改用 requestAnimationFrame：下一帧（~16ms）即执行，
				   同一帧内多次 MutationObserver 回调仍被合并（防抖语义保留）。
				   并对回调做特征过滤：只有新增节点里含 menuitem 才真正调度，
				   避免打字/流式输出等无关 DOM 变化反复唤醒。 */
				const schedule = () => {
					if (timer !== null) return
					timer = requestAnimationFrame(() => { timer = null; apply() })
				}
				const shouldSchedule = (records) => {
					for (const rec of records) {
						/* 官方根页 cellValue 文本更新（React 改 textNode）→ 同步 root 滑条文案。 */
						if (rec.type === 'characterData' && rec.target && rec.target.parentElement &&
							rec.target.parentElement.closest && rec.target.parentElement.closest("[class*='_cellValue']")) return true
						/* 输入区模型触发器重绘（换模型/换档/加载完成）→ 同步预览条与中文档位。 */
						const inTrigger = (n) => {
							if (!n) return false
							if (n.nodeType === 1 && n.closest) {
								/* 我们自己的徽标节点造成的变更无需反复调度。 */
								if (n.closest('[data-buxu-trigger-effort]')) return false
								return !!n.closest("[class*='_triggerLabel'], [class*='_triggerEffort'], [class*='_triggerCaption'], .trig-name, .trig-eff, button[class*='_trigger'], #trigger")
							}
							if (n.parentElement && n.parentElement.closest) {
								if (n.parentElement.closest('[data-buxu-trigger-effort]')) return false
								return !!n.parentElement.closest("[class*='_triggerLabel'], [class*='_triggerEffort'], [class*='_triggerCaption'], .trig-name, .trig-eff, button[class*='_trigger'], #trigger")
							}
							return false
						}
						if (rec.type === 'characterData' && inTrigger(rec.target)) return true
						const nodes = rec.addedNodes || []
						for (const n of nodes) {
							if (inTrigger(n)) return true
							if (n.nodeType !== 1) continue
							/* 整个 composer / 触发器祖先被替换时，新 trigger 是 addedNode 的后代。 */
							if (n.querySelector && n.querySelector("[class*='_triggerLabel'], [class*='_triggerEffort'], [class*='_triggerCaption'], .trig-name, .trig-eff, button[class*='_trigger'], #trigger")) return true
							if (n.matches && n.matches("[role='menuitem']")) return true
							if (n.querySelector && n.querySelector("[role='menuitem']")) return true
						}
						/* 官方子页切换：模型列表（menuitemradio）/ detail pane 重新渲染时
						   addedNodes 是 radio/div，也需重跑 apply 来挂 dock 或清理。 */
						for (const n of nodes) {
							if (n.nodeType !== 1) continue
							if (n.matches && n.matches("[data-model-menu], [role='menuitemradio'], [data-model-menu-pane]")) return true
							if (n.querySelector && n.querySelector("[data-model-menu], [role='menuitemradio'], [data-model-menu-pane]")) return true
						}
					}
					return false
				}
				bindCatalog()
				/* 订阅官方 remote.agentTeams（可选依赖，缺失不阻塞主题）：官方 agent-team
				   的 registerAgentTeamUi 同样用 ctx.inject([...]) 拿 scope 后再调 setEnabled。 */
				try {
					if (typeof ctx.inject === 'function') {
						teamScopeFiber = ctx.inject(['remote', 'remote.agentTeams'], (scope) => {
							teamScope = scope
							scope.effect(() => () => { if (teamScope === scope) teamScope = null })
						})
					}
				} catch (e) { teamScope = null; teamScopeFiber = null }
				apply()
				let unsubEffortSettings = null
				try {
					unsubEffortSettings = subscribeSettings(() => {
						if (effectStopped) return
						/* 启动时主题若处于关闭态，apply() 会提前 return，efforts 还没从目录读过；
						   重新开启主题时先补读一次，预览条才会立即带上宽度（否则只剩中文、无小条）。 */
						if (themeEnabled()) { try { readEfforts() } catch (e) { /* 忽略 */ } }
						try { syncTriggerEffort() } catch (e) {}
						for (const sl of ownedSliders) {
							try { sl.__buxuFxSync && sl.__buxuFxSync() } catch (e) { /* 忽略 */ }
						}
					})
				} catch (e) { unsubEffortSettings = null }
				if (typeof subscribeBodyMutations === 'function' && document.body) {
					obs = subscribeBodyMutations((records) => { if (shouldSchedule(records)) schedule() })
				}
				return () => {
					effectStopped = true
					effortGeneration++
					if (timer !== null) cancelAnimationFrame(timer)
					if (obs) obs()   /* hub unsubscribe */
					if (typeof unsubCatalog === 'function') { try { unsubCatalog() } catch (e) {} }
					unsubCatalog = null
					if (typeof unsubDirectory === 'function') { try { unsubDirectory() } catch (e) {} }
					unsubDirectory = null
					boundDirStore = null
					clearPending()
					cleanupDock()
					cleanupTriggerEffort()
					try { if (teamScopeFiber && typeof teamScopeFiber.dispose === 'function') teamScopeFiber.dispose() } catch (e) {}
					teamScope = null; teamScopeFiber = null
					if (typeof unsubEffortSettings === 'function') { try { unsubEffortSettings() } catch (e) {} }
					unsubEffortSettings = null
					for (const slider of ownedSliders) {
						try { if (sliderDisposers.has(slider)) sliderDisposers.get(slider)() } catch (e) {}
						try { if (slider.parentNode) slider.parentNode.removeChild(slider) } catch (e) {}
					}
					ownedSliders.clear()
					sliderDisposers.clear()
				}
			}, 'dsh-theme-buxu: effort bar')

			/* ---- 头像设置页 ----
			   注册到 settings.section（官方设置页的左侧区块，dshmarket 同款做法）。
			   内容：两个头像的预览 + 选择文件 + 恢复默认。
			   选图用浏览器原生 <input type=file>（不依赖 desktop API），
			   读成 dataURL 后用 canvas 压到 128px，减小 localStorage 占用。 */


			function AvatarSettings() {
				return h2(
					'div',
					{ style: { display: 'flex', flexDirection: 'column', fontSize: '13px' } },
					h2('p', { style: { margin: '0 0 4px', color: 'var(--dsw-alias-label-secondary)' } },
						'自定义对话头像。图片会自动压缩到 128×128，仅保存在本地。'),
					h2(AvatarRow, { kind: 'assistant' }),
					h2(AvatarRow, { kind: 'user' })
				)
			}

			ctx.effect(() => {
				if (!ctx.slots) return
				let dispose = null
				let tries = 0
				let timer = null
				let stopped = false
				const attempt = () => {
					if (stopped) return
					try {
						dispose = ctx.slots.register(
							{
								name: 'settings.section',
								id: 'dsh-theme-buxu',
								order: 60,
								label: () => '不虚 · 质肤'
							},
							() => h2(BuxuBoundary, null, h2(BuxuSettingsPage, null))
						)
					} catch (e) {
						if (++tries < 100 && !stopped) timer = setTimeout(attempt, 100)
					}
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					if (dispose) dispose()
				}
			}, 'dsh-theme-buxu: settings section')



			/* ---- 侧栏入口注册（主侧栏那一行 + 点开后的主区页面）----
			   **踩过的坑（2026-11-05）**：一开始仿 xdpool 写成
			     ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(...))
			   结果侧栏没出现入口。原因两点：
			     ① inject 的回调是「槽声明就绪时」才触发，而且它的返回值
			        不是 dispose，我把它丢了 → 注册了也没法清理，更可能是
			        回调压根没触发（槽声明在插件之后才登记）。
			     ② register 抛错被 catch 静默吞掉，界面无提示。
			   改法：跟徽标那处一样，**直接 register + 退避重试**，
			   把 dispose 存进 disposers 供 cleanup 用，失败打日志不静默。 */
			ctx.effect(() => {
				if (!ctx.slots) return
				const disposers = []
				let tries = 0
				let timer = null
				let stopped = false
				/* 官方契约（读 dsh-client-ui-sidebar 的 slots.ts 得到）：
				     sidebar.panellist  kind=list scope=root
				     「Each list id addresses the matching main panel;
				       the sidebar owns the button and resolves its label from list metadata」
				   即：panellist 的 id 必须与 main 的 key 完全一致，
				   label 走 locale 元数据而非硬编码字符串。
				   并且**必须经 ctx.slots.inject 包一层** —— 这是框架的
				   「槽声明就绪后再登记」机制，直接 register 会成功但不上屏。 */
				const hasInject = typeof ctx.slots.inject === 'function'
				const attempt = () => {
					if (stopped) return
					let ok = true
					const regPanel = () => ctx.slots.register({
						name: 'sidebar.panellist',
						id: 'buxu',
						order: 30,
						label: () => '不虚 · 质肤'
					}, BuxuIcon)
					const regMain = () => ctx.slots.register({ name: 'main', key: 'buxu' }, BuxuPanelPage)
					try {
						const d = hasInject ? ctx.slots.inject('sidebar.panellist', regPanel) : regPanel()
						if (typeof d === 'function') disposers.push(d)
					} catch (e) {
						ok = false
						console.warn('[dsh-theme-buxu] sidebar.panellist 登记失败: ' + e)
					}
					try {
						const d = hasInject ? ctx.slots.inject('main', regMain) : regMain()
						if (typeof d === 'function') disposers.push(d)
					} catch (e) {
						ok = false
						console.warn('[dsh-theme-buxu] main 登记失败: ' + e)
					}
					if (!ok && ++tries < 40 && !stopped) {
						for (const d of disposers.splice(0)) { try { d() } catch (e) { /* 忽略 */ } }
						timer = setTimeout(attempt, 150)
					}
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					for (const d of disposers) { try { d() } catch (e) { /* 忽略 */ } }
				}
			}, 'dsh-theme-buxu: sidebar entry')

			/* ---- 已归档 A2：两个官方槽 ----
			   全部走 ctx.slots.inject（等待声明/卸载 dispose/恢复重注册 = 抗升级）。
			   ① sidebar.footer.action  入口（list / none，ownerProps.wide）
			   ② shell.overlay          浮层（list / none，默认 click-through）
			   2026-11-09 移除第三个「官方右键菜单加项」槽：真机确认官方菜单
			   本来就有「复制 Session ID」，重复且无图标显外挂，用户拍板删掉。
			   两个组件用闭包绑 ctx（服务调用需要），其余 props 由官方 standardKit 注入。
			   每个槽独立 disposer，失败互不牵连；退避重试上限 40 次。 */
			ctx.effect(() => {
				if (!ctx.slots) return
				const disposers = []
				let tries = 0
				let timer = null
				let stopped = false
				const hasInject = typeof ctx.slots.inject === 'function'
				const bind = (Comp) => (props) => h2(Comp, Object.assign({ ctx: ctx }, props || {}))
				const attempt = () => {
					if (stopped) return
					let ok = true
					const reg = (slot, def, Comp) => {
						try {
							const d = hasInject
								? ctx.slots.inject(slot, () => ctx.slots.register(def, bind(Comp)))
								: ctx.slots.register(def, bind(Comp))
							if (typeof d === 'function') disposers.push(d)
						} catch (e) { ok = false; console.warn('[dsh-theme-buxu] ' + slot + ' 登记失败: ' + e) }
					}
					reg('sidebar.footer.action',
						{ name: 'sidebar.footer.action', id: 'dsh-theme-buxu-archive', order: 90, label: () => '已归档' },
						ArchiveEntry)
					reg('shell.overlay',
						{ name: 'shell.overlay', id: 'dsh-theme-buxu-archive-panel', order: 90 },
						ArchivedPanel)
					/* 会话手动标记：两个右键菜单项 + 一个 leading 小标，全部走官方 list 槽。
					   bit 通过包装组件绑定，不改动 bind() 的通用透传逻辑。 */
					const TodoMenuItem = (p) => h2(SessionMarkMenuItem, Object.assign({ bit: 'todo' }, p || {}))
					const ImportantMenuItem = (p) => h2(SessionMarkMenuItem, Object.assign({ bit: 'important' }, p || {}))
					reg('sidebar.workspaces.session.menu.item',
						{ name: 'sidebar.workspaces.session.menu.item', id: 'dsh-theme-buxu-mark-todo', order: 480 },
						TodoMenuItem)
					reg('sidebar.workspaces.session.menu.item',
						{ name: 'sidebar.workspaces.session.menu.item', id: 'dsh-theme-buxu-mark-important', order: 490 },
						ImportantMenuItem)
					reg('sidebar.workspaces.session.menu.item',
						{ name: 'sidebar.workspaces.session.menu.item', id: 'dsh-theme-buxu-move-to-workspace', order: 500 },
						MoveToWorkspaceMenuItem),
					/* 右上角「重载页面」：官方 utilities 槽，加自有 id 并列，不替换内置项。 */
					reg('conversation.session.header.utilities',
						{ name: 'conversation.session.header.utilities', id: 'dsh-theme-buxu-reload-page', order: 900 },
						ReloadPageButton),
					reg('sidebar.session.row.leading',
						{ name: 'sidebar.session.row.leading', id: 'dsh-theme-buxu-session-marks', order: 100 },
						SessionMarkLeading)
					if (!ok && ++tries < 40 && !stopped) {
						for (const d of disposers.splice(0)) { try { d() } catch (e) {} }
						timer = setTimeout(attempt, 150)
					}
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					for (const d of disposers) { try { d() } catch (e) {} }
					archiveSetOpen(false)
				}
			}, 'dsh-theme-buxu: archived A2')

			/* ---- 标题栏「余笺」：shell.overlay，独立注册、独立退避 ----
			   与「已归档」面板共用同一个浮层位，但各管各的 disposer，
			   不进已归档那条注册链，避免一处失败互相连坐。 */
			ctx.effect(() => {
				if (!ctx.slots) return
				let dispose = null
				let tries = 0
				let timer = null
				let stopped = false
				const hasInject = typeof ctx.slots.inject === 'function'
				const attempt = () => {
					if (stopped) return
					let ok = true
					try {
						const def = { name: 'shell.overlay', id: 'dsh-theme-buxu-yujian', order: 40 }
						const d = hasInject
							? ctx.slots.inject('shell.overlay', () => ctx.slots.register(def, YujianGate))
							: ctx.slots.register(def, YujianGate)
						if (typeof d === 'function') dispose = d
					} catch (e) {
						ok = false
						console.warn('[dsh-theme-buxu] shell.overlay 余笺登记失败: ' + e)
					}
					if (!ok && ++tries < 40 && !stopped) timer = setTimeout(attempt, 150)
				}
				attempt()
				return () => {
					stopped = true
					if (timer) clearTimeout(timer)
					if (dispose) { try { dispose() } catch (e) { /* 忽略 */ } }
				}
			}, 'dsh-theme-buxu: yujian slot')

		}
		exports.apply = apply
		/* inject 声明很关键：**locale 必须列进来**，否则 ctx.slots 拿到的是简化版，
		   ctx.slots.inject 为 undefined，侧栏入口注册会抛 TypeError 而不上屏。
		   这是实测踩到的坑（2026-11-05）：xdpool 与官方 schedule 都声明了 locale。
		   layout 用于侧栏宽度；configForms 必须显式声明，确保配置服务就绪后再绑定。 */
		/* A2 归档浮层需要 sessions / uiWorkspace / workspaces 三个服务
		   （ctx.get 取用），一并声明以便宿主按依赖顺序装载。 */
		/* 冷启动按钮要用 remote 命令服务的属性链访问（官方 ui-plan 同款），
		   必须显式声明对应依赖，否则 Cordis Proxy 抛「without inject」。 */
		exports.inject = ['slots', 'locale', 'layout', 'configForms', 'sessions', 'uiWorkspace', 'workspaces', 'conversation', 'remote', 'remote.commands']
		return module.exports
	}
})
