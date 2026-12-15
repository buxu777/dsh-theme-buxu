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
		   六套实测 vs 侧栏与 vs hover 均 >= 3:1（最差 3.67:1）。 */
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

		/* 头像资源说明（内置默认图 = 「恢复默认」回落到这两张）
		   2026-11-12：把两张内置图提取成模块级常量，CSS 与 JS 共用同一数据源，
		   并在 applyAvatarOverrides 里显式写回，不再依赖 removeProperty 的隐式层叠。
		   用户在设置里上传的头像走 configForms 持久化到 cordis.patch.yml，
		   由 applyAvatarOverrides() 覆写，与这里的内置默认图互不影响。 */
		/* 两张内置默认图 = 「恢复默认」的唯一目标，CSS 与 JS 共用同一份数据。
		   助手：透明底鲸鱼（原内联在 CSS 里，现提取成常量）；
		   用户：「我」字标，八套配色各一张（2026-11-28 重做，见下）。
		   用户自定义头像走 configForms 存 cordis.patch.yml，与本常量互不影响。 */
		const BUILTIN_AVATAR_ASSISTANT = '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'

		/* ---- 用户「我」头像：人形符号（2026-12-10 删掉印章形态后的定稿）----
				   历史上试过：深色块+白字 → 无底中性字+细框 → 印章/人形双形态。
				   印章已删除（用户 2026-12-10 明确要求）：它的印泥色锁在朱红带，
				   与多数冷色皮肤（石墨/藏青/云白/紫系）色相差 150° 以上，
				   「配色匹配」这件事在印章上基本不成立；且它自带印面，
				   再叠容器圆角会出现双层圆角。
		
				   现在只有一种形态：
				     · 图形：用户 2026-12-10 提供的参考形状（头略扁、肩更饱满、底部收圆），
				       直接用参考图的高分辨率 alpha 当蒙版，不矢量化
				       （矢量化试过：轮廓点序自交，SVG 非零环绕把右半边判成外部，填充失败）。
				     · **满出血色块底 + 反白剪影**（2026-12-10 用户反馈「翻页时认不出自己」）：
				       旧版无底时图形只占容器 36%，余光捕捉不到。色块底让面积到 100%，
				       底色 = 该配色强调色（对页面 >=3.0:1），剪影取近白/近黑（对底 >=4.7:1）。
				       没用白底（参考图原样）：白底在浅色皮肤上对页面只有 1.11:1，
				       色块与页面融在一起，等于没有锚点。
				     · 剪影占色块 62%，四周留白避免顶到圆角；
				       色块满出血、圆角交给容器，26% / 50% 都成立；底色不是描边。
				     · 颜色 = 该配色强调色的色相，饱和统一 0.88、明度调到对底 >=4.5。
				       饱和统一而不按深浅分档：实测 high 档在四套配色上醒目指数都更高。
				     · 96×96、满出血透明底、无任何外框 —— 圆角 100% 交给容器。
				   生成脚本：E:\DSH\_tmp_v14\final\gen.py。 */

		/* slate2：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_SLATE2 =
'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' +
'8NLGiCgAAAAASUVORK5CYII='

		/* cloud2：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_CLOUD2 =
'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' +
'/D+Lueg21pgRUAAAAABJRU5ErkJggg=='

		/* cangqing：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_CANGQING =
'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' +
'QmCC'

		/* ricepaper：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_RICEPAPER =
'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'

		/* lavender：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_LAVENDER =
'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'

		/* rose：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_ROSE =
'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAwFBMVEXxX23pXWvoX23oX2zoXmzoXmvoXWzoXWvoXWrsXGvoXGvo' +
'XGrsW2noW2roW2noWWfnX2znXmznXmvmXmznXWvnXGrnXGnlXGrnW2rnW2nnW2jmW2nmW2jlW2nnWmjmWmnmWmjmWWflWWfkWWfk' +
'WGbjV2XhV2XfVGLdU2HYUV/TUF3JTlq+SFRiVlWPPUBCR0o1OTtdJic0IyEmJCcZGx4SEBEUCgcFCAkPAwIJAgICBAUCAQEFAAAC' +
'AAEAAAEAAAB7nke/AAALs0lEQVR42o1aCWOiyBIGgeG5RHfMwCqPl4hHNB4xIpfiwf//V6+quptuDme21ngNfl9dXV1drGaOUAzD' +
'xDcmE3wVHyx4a1uWLb63bZuehOjwnxDXdhx4cPE8D540IjAZAT0UkkpereotMlkcuilOQ5BBMwjLYC+kdg26LrZt4cOq4+rPCBzP' +
'mWgIaBjMKaNXBj6S3qoJc1TlI11vEth1dHzSRswzEnfU4SL0jG26timg2yboHRYM4E8D/c2fRj0GXY4CvenRFP03MUDRDJRer2ea' +
'ItJVqAUHRdi22Js6uK7rKj581UHQA3x4Vgk6gmAzEnwoWjMC+dlpWaH1GD4yIIkp8EeNSNiUn6Ya3I5otLIICZChx0gUgtdqAViS' +
'guWnqTLYeh3eblnA4BkF9/1ILmSRm8oaNsU60KWjnuKTBQIfIj0yni8ERmCplULX/5xFiv49g2qSWQO36nHmhcJUAqHr/4rAYDEw' +
'WGRfX7sMsEzuH6m53gixV4ef1FxkmD2jljsjaYwtSoRp6hW+Xo+0Y//WRRCDKsidpQi8/0O3qWpwCv1P5VQSGD9N8s9IMNRcRHGw' +
'+ILmuLreXBK/J4AQjygCI7YOXruyiD93bATcUX9wkVho5qiRSaYry51lP13Gf0jTHkVYbJ1ya0MH2axgc1C9SeBwE35HQAUJ650h' +
'tB915CnPe6tpBEH9lsAwhItERe2qpawQqWusck0X+GDSIpArrSEu4ltNvRXftwkGA5WA1MdyXVW71mbc3B9bwfWcjk1fLRUme3Tg' +
'Y/6YhGt2JajsUVQS2JD9isCgOtHr3PCVfbJjS5a54zUt8Cee7/talUKGhH+SQB1pzyscgHueyjCZDBwfHpyAGESB69iMn6guID0u' +
'5CD2buKBhyZ+jcCo3MM5IG0s84dJPafZwqYmwqvAQSbeBMXz6ZPP8AWBURUK2YqKhvaZ4yv0AOAmDC6gZzBh4Hv0zbCyoKcQWJbU' +
'2RXeoBdyO/lCKo+4KAjPCBQZiCCzIIzEnugirssC59WFfQ4C/As8BA2CkCQIp4JIyHCoyc2G4f8wXZDxePzGBZDGAXPEGKwfM3xy' +
'B0IvUJYrepmHXKaSo4oB22d+jceurff7fY0JvPMRIwyY+KQhgr/R177ery58eZktVygL5HiHB1z4TgRsLxv1enTtcLHZ7fb7w+Gw' +
'3+932xVCvCzYz4jl7Q2wh/i1vtru6Uq8dL9dvRDdy3I2n824MUBgshL0q+d8bnf7w9fX1/f38XiM4wQkTU+n6LDfvgDxO/NHOBzA' +
'pxVcGp2StChJHo/yesZro8NhN/tYLpfz+YwTgHsg83/1NhwZwZM0z/OieFwfIPDz7BTtt5vl34Dc99fbHWLnHLss7/drqUi2Wa0+' +
'PohiPiMX4R421vYMPk7ya54mcUwmAFFxvdHv0u+vryg6nZIsAXCgveR5ioKqXO/wxRXldj3v1p/rNXLMkYA6RnM01nZM+SI7fqMt' +
'zE1AkqJ612tZxEBO7sjz8prG4t/Bjek5y7LzBUnQgv1ms/n8ZBTkIgNM4ARxkX591fG5J/IyOcY56pinZUIXCPz8fEaGLLs9GMF2' +
'uwUKYgALcBMgAtKp/FYJ4PfC00Weg/fQmPSRfHECws/OJGgEGHsFgt1uxxmAwDQxyK+/RnqUHI8JGfAlDcir2KVFHOeM6VsmGuh/' +
'uQiGMwT+kbH03jIvoYsM6rRcU4uOxzypDGAOenD4awmujovyDr6K1Qvy20UwAAdE57BDgp0k4J2cS1HIY4VAcRASJHnyuGAwjsoF' +
'gK8wpGl5wjWnELBOC1tFy1xwAhmBXEnvNCkLWA9ZUR4V/PsN5CIogCDa7aWL1mCBAY0vGQEmHBQCsl/Co4vKLIu2hxQJhAKEXzFc' +
'4JqDSkAu6v1kRtgKAf99USPIrxmk+C4uY5ECOSziu2AAghtE5CA8JGPAvYSL+ZjGigGqg8oyQQftth9RkXIFCsS/Kk66p0W2Vz2E' +
'BLIXcnvr7ySROZrW8IukPJ0O2+3f+/Sq4N+xOnCGyz19nOoeWmrUUPCTx1j7wnXAU7CGjyE4R1DxPtezCNd0HDP8uzACCW4JizFf' +
'Z3yhGWzgMkKCQ5wLguRaJ0gKKMXbzXrdP+Q5XJBX+BXB7ZLclRBADqEFysnbhSAUR0ZQx4fsT86wrYABq+XiVCbJ5XarEwDFHcrG' +
'vuYhJKgGCBSEY3pCgji5tQ2ArWQL+CvtAIhnUFjAi1y9J3m06yBgRgABJmqSfX0dT1B7b/daBJLzHgzYrD8W80X/VFLWoxXX6/16' +
'43KJy5qHIARAUI27KMr7OD/BppIRw0MyxA/YOHcbdFC46O/O13NGFEgiFsI9bntoCTO7n6IppShESRZVDEL/Emj34KDP9RJbE3AS' +
'mJCxMn0RckuFAdsqxLjhcPWxVqAJOygQnAF9QJHI4xRLGDpoSa3CSovKK20xoowCQZawQidXMW7LmqI+d9IpzxMkyJgTYN9NCvwl' +
'dxA1cguwoUYB1z3KiOCrOgetxWymyQEOoxpri8MJdvFcSnaiLWTzuQIHUXc4DZfaPspqeZZFWOYQnuOzvkIbmfVjsT3WNR3aEvDS' +
'CQzBRgecimavET8MeDO61PrbA7uMdUOwEe8YfBVg7Fs0Mc+U5w7rLaBm7mPNFFlvWNA+UP8ptdDAMF2s5tAlzVZwFVz2udkSOoMX' +
'+Nh4AbbRGDPa9nhBTSb87hN+QCm9ouunoumFrneurQ47umLDkDfUraD6K9baMYLmlI5Ow44HXpgv4LKP1bb/8gEdLYfHvnkKPeSL' +
'1t+fyoO2ZnpwWa/XHB7xZ9ChavUkkicbx0NHYMpn0X6oae/zhZA5Nr4bSIXytHqfz5cfIGQwmf3BtQf9Z9xFo66TMZ5nQN+wvy/K' +
'HNJoJTp66E5XkARpkRfRoo+rAjhIPugh4HmDrXUeLfnx6S843oTaPn1A1mKTfaBWPYqg28M0jvp66Id4vJnN5g2R7XvX7QJ2NmNz' +
'OCfUthGsBVgaiFrQC7RIRXrQ/HBIUWFQgMl4QlW0rgGdzQcHLBaLPqxuhsoFeNJooy0CwB+Is1LYJe9EUB+f4VDLrM2CglAL0OlC' +
'cGlvNX3h+3QwnuBZj7I3DH04OYVwcPLpDSdQ79zUR08in7wQ0ojWbcSOMH2tv3gDfBgZTHBuwA7Jvjga4gMZ3t//+64R9Gs1iLVM' +
'u0lg40n2LZRZpPVDOP6R+nCeRwK/JVSwAriKWSCnmDYfgVv1gRauClgBb1M8/y3+56Pi8CUaQDzciEAl8ANcmBof47eGlzUCWxl5' +
'EJjne9WtsknAI1G3gP5Cn1XT1/qAsRUFWhIKiyNmAPQGFIcZyKTDTRBtrXPU3j0Zrc1uCJx/cvymCTS1CN6n6KLX5nTR7B6yuNX0' +
'u8EAMwYGHzQFM1brGoJ3jW/Um0DKpEVOGFrg01DWIuU+RHP2pLeZFIqgpffU53y8glQEVnWjzOweoMmbZdWMzvMrx8DLtD7JIXmX' +
'LrLlfPoJg6tOp4kBZ1t+oGAOsWowoQ++GgNLFLk/GKDEOfDJiAqxKYzANtV7P6qYvx2S8ih7/tBxhkOHYw5aBD8IWqwxdITburvU' +
'mvI6clzn+YOhQtCyQeP3oAFZrICnBDxLPUlA7meUT/CHmunCeJQT8Fi6jTtkrkT32BMnmGD6UNkbPMEHAquVK67bXMbuX60xPhH8' +
'QxkE2ncYUA0F3XpdqMDdVvbXR+1stokQEyRwhk8oNNUl+K570us5vKTWiiqfQg47CYQFtXXU8T8aePhw/yPvtapDWmTwB60g+9JD' +
'nAA1l55XqRCf1dGqksoge1Qj/DaBIhrDdRUKvVEfPJ6cnshQRwyc/Qkr/K1ErREQMj13+d/1ZJH2HM9R9ecbC9ufnS71BQEz4FmA' +
'G7eYqq3A43Nmb1LXn1c9GQMlM/UnBJ7j1UsQq9S+yNMK3/ebJlQEbneBdpQAiGH/hPDFvqISNDaDd+wqhG/qBF6V/1Vk2RbgeOwW' +
'iq/elnjGAP1q8H9d+QuaDUN1pQAAAABJRU5ErkJggg=='

		/* sage：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_SAGE =
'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'

		/* milktea：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_MILKTEA =
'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'

		/* mist：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_MIST =
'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' +
'AElFTkSuQmCC'

		/* smokeviolet：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_SMOKEVIOLET =
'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'

		/* tanjin：太阳镜笑脸，底色取该配色的芥末黄强调色 #D4A43A。 */
		const AVATAR_SUN_TANJIN =
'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'

		/* olive：太阳镜笑脸，底色取该配色的杏色强调 #E8C9AF。 */
		const AVATAR_SUN_OLIVE =
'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' +
'AAAASUVORK5CYII='



		/* nightviolet：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_NIGHTVIOLET =
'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'

		/* scarletnight：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_SCARLETNIGHT =
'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'

		/* mossnight：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_MOSSNIGHT =
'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'

		/* lotus：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_LOTUS =
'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'

		/* apricot：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_APRICOT =
'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAAwFBMVEXqfCfleSfheSnheCnheCjheCfhdyXgeSrgeSngeCrgeCng' +
'eCjgeCfgdyjgdyfgdybfeSnfeCnfeCjeeCnfdyjfdyffdybedyfhdiXfdibfdiXgdSLedifedibediXedSXddibddSXddCTcdSbc' +
'dCTbcyPaciLXcSLVbyHSbSDNbCDIaB+6Yh6OXTaRUSBwPBVMQjk2Oz4qKy0qHhcXGBsbCwMSCggOBwYHCAoFBAYJAQECAQIFAAAC' +
'AAEAAAIAAACIcOIdAAAMI0lEQVR42oVai2KiyBJtHRO5wGIkAdfZkEg00aijiSBC8PH/f3Xr0d00iLs1xpEJntP17OpihD1EsSwb' +
'P9i2ZVuWhZd4IWXoOLaDP/h7+NBzDOnpS9d5cj3P8ZQEQQBvgggQFSHxBZ+JxDYELhyLaSr8Gg+J57qe63kGheeJvoVfJw1sXvYQ' +
'CBjXMklsRXAlPVq+g+gmPDKgBgDI6x2yLoBLRrOZVknXbkDCe8+4ct3a8l1ERwoxfBhajMvGQkWuTATLt51ffoOgdnnntmgAIoZW' +
'33ro9/u29oFNfhhWBnII37ltH14/28htkIi+FACSLIpGKdEldzgtLoAIUmZy8Q9ocec1lNAEfYokBCcXkNVYh67jdOtLrizEBMoJ' +
'jnttIyCwFAOpIZ0tCaQSv2qL7/WcNm9I69Ti1NRA2qkikAmA9ukC1w2GioLhXR1FTRMRgUxpmRFkNNvpdsHNdu8KsdcgNAm8mwRa' +
'CaoaRhy1maXXMxX4bwIsQlKDZhorhl4VP1cGq4G7HuedQUDgRs2w2giaKze94VL6Eotyd1DXwO5zaA51jVM1tRn9DNyrl6OGBm0m' +
'orpn6xiqPGBYiMCZol4xiMC9RfBgWZbeBWoMlMNEAKBdvfBez4wfV+aBToTrMLX6Q+kAMw84TiWBXHTveiPgJHbuvNZMNrwss3do' +
'mZEEAL5jX1WJygcuKdDIZLeVwJIGkiyWqtRGoeu1ZJpHFC2F6CpMmUI6QqWZw0a6VSgQ2uNK7TVKUZOgT4mABOZ+Y9VTuVvLMakB' +
'7wNN7EFYI7AsjFO7r2uoZTDQZmY3jO9V+eVeFTlvMLgisCgRZLB2rfYkdnrVNqYJaPnBtQOCJoEtfWAs3jEIevUgclkLmV/Yo5gk' +
'A88LDQJA1sXOloVIWv/2fuxKD1QEpoRBEIahMEJIxs3Q1pXOqRmomWC4cnrHHi4ITIYgGKA2BkHfjFHKOPm6rYALkC6vnYUMJD8F' +
'A4I3CFS5HmofVIHjXy0eoHH9gQY3JOR3L7gmsFUuG5bxW02P0Ri4EnHEiCDjKAzhA6gwCBl/YEaREZcV7JNccUB/0V5CtqgWH47D' +
'CAXg4Q/ShCzjOkHf0jsNrBsZ/ICs3LAAX49g2aMI3iJGjyaRkjHQjMMxyaAi4DoK3Ynt+/7T6Pl5ijKZTJ4BCX6CiG0xUlYJnxE6' +
'nk5nWuL49fX1hUiisRRRLR/L6OPj6NHpdjodQQIfOuEEiGL40miEXwRToK3Hkxj5x3fVnff3r+8os+kLyPglqgh4Lxv2Cbfz93S5' +
'Wq/Xm80G3ter+R384z2uT1lhgpQDvPduvqIb1a33RHc/eyVVSKh15EaiO1gs13/+/Pn6+vr+/t7tdilJkmy36+W96Nz/TfaIXwaA' +
'05mvNtttkmTF+XwBOZ/Px8Me7wWy1/e3tzey1ysT/O9haD92l4xM4Gme50VRnsszS5ZsN6vPt38AuRPOl+vNNknzgqBRTuXFkP3n' +
'xwdYCl0Sv5KJcAd+FGuJnhZlnqU7ViHL87I80RpTWACsOUn2KYMXeZ6hwFKKsoR/OJ3KsjyeDqv5Yj4HktmbJIAqNFQEuzLbfX1p' +
'MwFJhss7HS/lDshx0ec8vxxhBfL3cEd2OMDPz4lVOqw/l5+LxRzUeIslwVAR7Irsy8DHrxeseHEBzPxUnk6An9IdCv8AsgfJjsSQ' +
'rVerJVAgw4zPBxBDj53VDkEvXw0CiY8G2dFFmaO1jDg4/BwkxQGUPQEBRJRkAALcZ1CDYW+bfn+nTQVy7bus3O0KYipqGh5+UIjh' +
'JweGbEsxK60kpIWAoSu2u+88bRCoSCkvKXgeCfLLTt2A+PlR4oP8ZOCdzUoSfEoC2ckNR2INBDuDwDAQEGRpkZ5/wMWXb1PD489R' +
'qQAE2SVZr9eGjURfH/pse/b1XexqCuRGeGfppdgn26zQBIh/OoIoBiTYMr6hQf+B21F/JLZKA7W+Ch41uOz32+UWTaQWUBA+E/z8' +
'CwH30yOxkQT6+yZBmpf7/Wa53p01QQG5dTIYjll+3FQWWnywDyCQJMH6O0sMBUwDXS5pCQZaLT+2RWbimwyntNjXXIAEFm1m6IPH' +
'7uIrTSuCrIZfppck2SyX/6zTkj0g8Q2GU3pOtIUWMg/6mgDq0ZbzgAlq8OCCA5bVz/nb1znF32t8pkCCY3reXhFYVOsojMAJu4II' +
'EL+sE8B3oaIuF/POJi8a+JLgWKSnTd1CM0EdlzxxYCYogjo+pFf6syEFoA4nlzQpjkcNX8pYOmVp3QXvXCrksQN6aHBCnvxBgvTY' +
'VKCArQQUeJ+9i835RAs2FSCCNDdd8KEI+nyyhG5iKp2Q7PHrDQ/AVrVCBeJZJ7lATCLF0cA/HovdpWkhIHh4kBpAR4E2yhPYVaAw' +
'AsO5Ytidt4C/XHzMkGB1KH/2B65yEhxjKJEW0lkGWw744EHPJ9ALoMJWMvyc1PovQLsmBWawDUYzMBLswIpCSZaoNNYemMVCNizy' +
'bDzqrJI0ZQakYE/ku3yvDYR9xbvYXkrcYkyO7DoJYFsWlpoH8nQUjJTkeZowA377kEFKJ2Db1ScYiDqkKJ6J7elSZrSNcaEuYJdu' +
'5AAQvL6KIU9t5ETT+TUR000C23heCbQUa4kfx7I1msFCDufLWUu539JGsDIcgH2FoKGmPnSgo7vibk09TwJ9DjY68CXaoCR+yDp0' +
'OtwZkeBd2K6taDdW+NBUoIlslcikAgwAp88dbPDeFxTLH4tPUhrtH2PzGFIDGcH6oEt6+1jgbYvFcrUidISv1g8mwvhUO46lDh6T' +
'6fs7QM/ni0+4n1cE9yM+9s5spFi8b1ZzuOFzyfJJspAJgPcjgU6C2mjIC6JJHMNd7+/zZafzjviv2M6GIbbn8Jt7cbdJzhsxp3Vo' +
'mc8l/Ez2jqLKgfrsyQvGHJCbw3Y9EOJ3PJuyzGJsfJcQCudk/vstnmFL/aEFswvRuZd/ofG+8bDAquYSeEIK4866OENyr+eyT8f+' +
'GxvfPXQvyawTv7y8kqqoLb148YT/QgR08lCTaqs2xMfjeyzW+zNELTfOKNRTYxhvO3cxhtQLLDVuiOreUQNz6FEpwCdLOOzFAvb5' +
'nDpcTg7ueYv9RoyjAZ7FiOMFaSSPAieCoYpQeQisJjdyIh1MO2KTAHimBUiy7VJMo8E4BAo+K0UvLfKbCeSUl8dntdkT6fAci2iD' +
'ZkEd8AdSeyXupuFYHjPDwUBG7/j3SySPZxWBGufTCdC+PtfDsXIywLDZUuLixnknOtMJnIflgyA+EtPpknjGnC/R7/H4txjqMLUb' +
'ky1jJBEE0wlHEb13JlM8cfN5ngnw3BqOK9FHWqErNc9uHHPyVA39AOSZTrV4bgV0HnzoY3NI53HzgBwpPYQa41u6TrQQOMbIQwFW' +
'j8pG6sQ/Vmf8kMDpuCy0CyxLPq2xW8eiPJA2T/s0IqLLSI0U1EtpMWYT6ScFPB8yGXrGBITHfrWZgmdOF3AOQhYid0fyTQyH5uMy' +
'7WX/asDi60dxDQY9bImuBQjMKbilZtVtRlLDXdc1xkTh6Hn0zBOGGyKM9VttDuhdz6jdapgDq39uLlryjU0Cp/VRSrsq7GpJMA5C' +
'DVtNcjjt2NeiGoH/F7jv6BGmOY+i8QtHDhamgRT4xATOjfnrTQVoiFmbpWnEprAG/HSgDb93PaxTD1wDYxw4uCmh0sAxEszXEVqb' +
'sv9VPSBQRUJH622GARKo2qBw/VYCWfZcOT5W88YxE3g38QcCge0aQZVkkuJJlm2HnmKBA3TJgCFb+C8EOBUU9lWs+H5zVvokSwU/' +
'J/Cqae8IZplhO0GowtSv1wXfbxnIcnq5KpGrKIL1h+jlVg04dIVpEvzkt4ZnoJ5216rRM08h2wlCReC0zZB71X6JL/8vPcWvBRBm' +
'MPmgzhAOdCsgCXDlleVNKsR/QiN5bHw5ZNcE0AoH1wShxgcf+Mr0iqIWnb4HA2va0NxARagXGBRAECKB1zC/ohCMTO9t9vcDcrLK' +
'Xs9cfwBT8TCiTPAqHeSeOTYJWIFbDtZPJ91mEuOsmYuRaSOa6msjiVpk9m4QBJhcjRLEPpDVzqtq6CA09+WKwG8v0C79dxttGEOB' +
'UYQ+jqix84zQ58Kt9n0iaDFPIEscetWX/88mMDYa2oRpj4FdE59mGfXT6MCiKPo/adtSf/PNFYIAAAAASUVORK5CYII='

		/* bamboo：太阳镜笑脸，底色为该配色的鲜艳强调色（见 TARGETS 表）。 */
		const AVATAR_SUN_BAMBOO =
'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' +
'6wAAAABJRU5ErkJggg=='



		const AVATAR_PERSON_SLATE2 =
			'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAALs0lEQVR42u2caWxc1RXHz7n3zZs3+4zHu2PjJU0cO0sTZwECaRI2' +
			'pVRAKiqhFiSoSqFSi6pWohKlKt3UD+2HikpVv9AWQaEtqBVFagtpEaEO2SCQOMTBiZfYjh3PeBnP4tnevacfxg8G45BE8Yxnyj1S' +
			'PmTivOc5v3vPOfee/73ofuB1AmXLZky5QAFQAJQpAAqAMgVAAVCmACgAyhQABUCZAqAAKFMAFABlCoACoKywppX6L8gZCiGJW39v' +
			'COhjLVVGqD6gJzwGFwAAs0mTj81k3EPhdPVYJFN3sf+rAFyBIQIBAAhJ3Ofgs59b4zt1c6dfbGhy1tT59WaXnbs0hhoAQFZQNpEW' +
			'8fFIZvLYucTZV3si+oG+aEcsJTzWc4gAS/J7lmJP2Bq5iECf3xA4/NCuWueWVncnZ/jBaCYCIgBCyDkW8UMHm5LMg2diPb997YK5' +
			'72RkCwAAQ5CSSi/klhwAy/kBlzbznT31J+6/oXqb3cYMSSCJiBAx53D46IgmACIiyjkbGSJgPCXiv3sj9NaTr45tiiaFFxGo1GZC' +
			'SQGwHFTttYV+cU/z4J4NgW2SQEoiyREvO5YTAAlJQmOoIQK+eGTqwPdfPNcxkzADpTYTWKnFfLfB4z+5u+nsng2BbUKSAAC4Eudb' +
			's0NjqBEAZQVl794a3P7E3sb3nDpLEABa71IAPuo0QgD61i11b+3tCl5vSjIxF2/wKp6JDIEJSeKea6u2P7ir9igRIEOUpQKhJABY' +
			'YWH7Ku/xr+2s6SICYojsapz/4bORISISAD28u3bdllZ3j5DEERSAD0KPJGCGjSUf3FmT8RjcI4nkUjg/fyYISSLo1oJf3VETs3HM' +
			'0hI+v6wBMEQJALC5xf3+Dau8nZJAWpXOEldXnAhod4dvzdoVzjO5UATyUw+AiBAAYNca36zb4G7KfbDkABAAJZEMuLTAzjW+kErC' +
			'eeHHZeeJTS0uX7He29Xidtk4ZiUBW+5kzJa78gEACLq16cYKezAHBQsem5sq7IGAS5tROWDeAi4t7jG4q/AzLgfX6+Quv1OL5w+C' +
			'TzUAh86yNo56sd5naMzu0FlazYB5MwUxQSCK9T5BJLKiNLapSwJALCUcc2mRLNr7kiIRTQrX/L4RfmoBWF8+HMsGwrFsZL4sLVhM' +
			'tp4dimaj0/Gs/1M/A4hyG2ORhOnvG09NWTuZhX7v6fFkZC4jXaWwPV0SK2FJwA73xyQRFGQRlr8vJCSJw/0xrRQqoJJaCXf3RRtH' +
			'p9PnGSIrxCyQRBIRcDCcHj50NtZcCvG/JABYq9GBcOqafScjA4iAhcwD/zw+M3x+JlPPEGQpdMdYqfQCiACfPzRZFYpmQwyRSSK5' +
			'lKOfM+QjU+nRPx+ebARQuqCPzQKGIE+MJNqf7g6dQgSUtDQ7lfnh7Kn9E/19F5KtnKEolbZkyXTECACJAJ/aP7G+uy/6ro2jTRCJ' +
			'JVjkmZwhf6UncuTZN8MbcxuApHrCi5WkDEFOx82KH/512BgMp85pDLWrgSCIhK6h/t75ub4f/224MpoUXivcKQAXCUWcoegZmWv/' +
			'7nNDM6PT6fMaQ00SySupjKxmvMZQGwilhh7901D6zESqtRS1QSUnVJJETGNodvdFP/vQ7/unT4wkTnOGnCEwQSQIcoKsi8pRiARD' +
			'YLqG+tGBeM83/tA/d3Qgvk4Jsy6zQZO/OJIE7JpK+8i3b6sf2rs5uMmpM5eliltYJSEiMsw5OJYSsRcOT77z633jK62Sc2GuUQAW' +
			'cXr+CGUIkiFKU5KmMTR3tHvf/dLWysz2VZ62Wp9es0gOobFIZrz7/ejAX45Mug70RTdIAqYxNAURz3e6BaQUYCwrgIVhwWPwWFu1' +
			'MSoJ8MRIoh0AQNcwkxVkIwLUGJqfqXUMdq5whFqqjGzQpTEAgMm4KQfDKb1nZK6270KydSFAAID1ja7TBAQDoXRjIp3bCWUIEhFp' +
			'ORXUywIg3/F2G0ttbXX33tTpj25tdQfbqo36tCmzT+0P9T57ILRuKm4GAQBsHLNEgJZDL2YaQ5NyMhQOAFDjs008sKOm977tVZ0I' +
			'gGcmUuePDsRnXjsVCbw1GG/PmGS3ZuFy5IiiA7DEt7qG6d0d/nfv217FrlvpWeM2uHvhz749GD/5/KHJmddORdpGpzP1VxLWGivs' +
			'ozev9Q9++brK6vWNrvaFPxNNimh3X7T32QNh9nrv7EYr1F0KcNkCyB9lHQ3OvkdurZu8fUNgk93GDKJc9YK5XIrW3r0lR+8PpYYO' +
			'no2NvD0YhzMXkv5wzPQmM9KQ8xt5nKF06ixV7bXNrqwxoptb3LitzbOitdpotuTqDJHl9wQsBXUyI+f+fmz62K9eGVvRH0o1MwRZ' +
			'zNxQVABEgHd1VRx87I7GhuZKe5NVzVxMA2r9m1XdWCM3lhLxRFqkpMwlU8aAuezc8Dq4x2NwT14VJYmILOcvJme3IPddSA789KXR' +
			'8L9OzGxbLHGXLYD8Kufru2r/+70vNGx22bkrKyjLGfLL2f+3FmIIgPmHNBZd/crcWuFytaUEuUGgMdRmk2L2Zy+NHH+6O3Qj5tYb' +
			'BZ8JWnEaLsQe3l37xuN3Nl6vMdQs7f6VNFLyR/VirUsrdC022i+lmOOIXEgSPgf3/eiLTZuFpO5nDoRv1BiaJhU2J7BCVztCEt/b' +
			'FTz46O0NmzlDnlupIrsaiWFOdo4s/4/1+dV2yxw6cz5+Z+PaW9f6j5qStELrR1mhS83OBmffY3esaHTZuYuI6EoPWxS5PcqEJBFw' +
			'aYEf3NVY0VJlnCu0fJEVLOECoN3GUo/cVjfZFLQ3ZgVlr2bkFxvC6jpH2zdvqRvWGJr5J3jKA8D8lu9NHb7je9YHNkoCeankWVpH' +
			'ZBElgdzbVbHxhtXe40SAhWrgs0JtKzt0Nnfv9ipm2JijUJLzArZIURJJt8HdX7m+KqNrmClUA79gIaGr2d133UpPR6EOXBQjFBEB' +
			'7VjtXd1R7+wvVDlaMAA72r0RK/GW0+hf5EBHxc41vomySsIeg8e2tLr98H9i29o8bsPGkmUDoCloH2+tMmqLdeCi0NZWY1TXB/SJ' +
			'8gFQaZ/xOzVvuTveGjxBtxZYUaFPlw2AGq8tbe1ylmP8X2iGjRnVHlv5hCC3wSl/B7OcjQiIM+Su+buJymUdAESlcx/D1SrriIig' +
			'nMrQnpGEdzZpzhZL71/IAx0IgJMxc/LESCJYNgAOnY2tfeHI1HHE3BUBSym0hSKeI7MugnrmQKj3+HCivWwACEn8l/84v+65g+Fu' +
			'jaHGGfIrVbctZ8gRlOtXMET2u/0Tb/zmPxc2F2orgusb739iyakylHMZ6Xq9N1o1mzTfXFXr0H1OzYcI+IHWM3fHGJZSnCfIJVyG' +
			'yIYm08M/f3n0xJP7xq9NZqRjfjWDZdOStBoZkoCtqXeeuXd71die9f6VKyrsDfntw/yau1hA8q83W9hzHp5Kj7z8zvTAH98MN52d' +
			'SLXk97PLrieMCMQQpaXRWVXrGLhtvX9kd4fP19ngbPY7Nf+C6ulj7caFK+lLQVoY5qxnWT3lhQ4HAJhJmDM9I3OD/34vEtt3MnJN' +
			'fyjVbA2iQveFi6KKWPhF3AaPt9c5hra0uqe6mt366jpHdX1Ar85XNHxSXZ7v0PybExfenngxiyZFdGwmE+odnwsdG0xkjw7GKk+P' +
			'JZvnMtJVLMcvizArPyzlf1bt1cNNQT3UVuOYbamym01Bu17n110VLs3tcXCnU2cOu8Z0jaPNauYv5miinCzdlJTNmDKbSMu5eErM' +
			'Tcaz8fFINjE8lc4OhlNa/0TKf24yXTMZz1bmOzl3coZYMe8ZXRZp4sUEufmOcNlZwuvgca9DiwfdWsJl5xmvg5tugwtDQ7JpjBh+' +
			'uPDLCsJUVmI8JXg0KWzRpGmfSQhnNGm6oknhiaeFezGnLrdQV1uu0zCfVNYJSTyaFN5oUngBMlDoQyGgDmiAuj1dmQKgAChTABQA' +
			'ZQqAAqBMAVAAlCkACoAyBUABUKYAKADKFAAFQFlh7H91Gwk16i4sAQAAAABJRU5ErkJggg=='

		/* 墨玉 —— 印章 #BE4F36 · 人形 #0C8F4D（饱和 0.92，对底 4.51:1） */

		const AVATAR_PERSON_CANGQING =
			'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'

		/* 石墨紫 —— 印章 #B95334 · 人形 #8861F2（饱和 0.6，对底 4.51:1） */

		const AVATAR_PERSON_CLOUD2 =
			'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' +
			'zBX7H7exjwnkDJDeAAAAAElFTkSuQmCC'

		const AVATAR_PERSON_RICEPAPER =
			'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'


		const AVATAR_PERSON_LAVENDER =
			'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'


		const AVATAR_PERSON_ROSE =
			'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'


		const AVATAR_PERSON_SAGE =
			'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'


		const AVATAR_PERSON_MILKTEA =
			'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'


		const AVATAR_PERSON_MIST =
			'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'


		const AVATAR_PERSON_NIGHTVIOLET =
			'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' +
			'RU5ErkJggg=='


		const AVATAR_PERSON_SCARLETNIGHT =
			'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' +
			'RU5ErkJggg=='


		const AVATAR_PERSON_MOSSNIGHT =
			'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'


		const AVATAR_PERSON_LOTUS =
			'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' +
			'AABJRU5ErkJggg=='


		const AVATAR_PERSON_APRICOT =
			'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'


		const AVATAR_PERSON_BAMBOO =
			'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'


		const AVATAR_PERSON_SMOKEVIOLET =
			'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'


		/* 曜黑 —— 印章 #C04D36 · 人形 #ED2920（饱和 0.86，对底 4.51:1） */

		/* 栗木 —— 印章 #B65633 · 人形 #C85C10（饱和 0.92，对底 4.5:1） */

		/* ---- 默认用户头像：「我」字标（2026-11-29 第三次改版）----
		   演进：鲜亮块+深色字（11-18）→ 深调块+白字（11-28）→ **无底纯字+同色框**（今天）。

		   为什么放弃「实心色块」：
		     用户反馈「看着不舒服」。实测真实 30px 截图：整块色是界面上最重的一笔，
		     紧挨浅色气泡时反差被放大；且色块 + 气泡 + 正文三层色挤在一行里，
		     头像抢了正文的视觉优先级 —— 头像只是身份标记，不该是焦点。

		   现在的做法：
		     · 图片**只有字，透明底**，什么都不铺；
		     · 字色 = 该皮肤强调色调到「对页面底色 ≥4.7:1」的明度 ——
		       深色皮肤往亮处调、浅色皮肤往暗处调，八套实测 4.72~8.14:1；
		     · 字占画布 57%（按**墨迹宽**标定，不是按字号拍脑袋），
		       上一版 62% 几乎顶满、四周只剩 38% 留白，30px 下发闷；
		     · 字重 Bold —— 96px 源图缩到 30px 后笔画只剩 1~1.5px，
		       Medium 的细笔画在这一步会被抗锯齿吃掉，糊成灰边。
		   96×96、256 色量化，单张约 5.5KB，八套合计约 44KB（base64 约 58KB）。
		   生成脚本：E:\DSH\_tmp_v6\gen.py。

		   外框为什么用 CSS 而不是烘进图片（见下面 [data-tn-avatar] 的 outline）：
		     图片里画的是方框，用户把 avatarRadius 调到 50% 时容器裁成圆形、
		     方框却还在 → 圆里套一个方框。outline 由浏览器按节点 border-radius
		     绘制，圆角变它就跟着变，50% 时自动变正圆框，零维护。 */
		/* 石墨 —— 字 #A5ADB6（对页面底 7.97:1） */
		/* 墨玉 —— 字 #62BC8F（对页面底 8.14:1） */
		/* 藏青 —— 字 #5D8AC6（对页面底 5.27:1） */
		/* 石墨紫 —— 字 #9681CF（对页面底 5.67:1） */
		/* 云白 —— 字 #465F72（对页面底 5.98:1） */
		/* 宣纸 —— 字 #8D5E35（对页面底 5.02:1） */

		/* 曜黑 —— 字 #D4544E（对页面底 4.72:1） */

		/* 栗木 —— 字 #D97E3F（对页面底 6.32:1） */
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
				effort: 'inferno',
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

		/** 默认配色 id：与 lib/index.js schema 的 default 保持一致。
		    2026-11-06 起为深色原生布局方案 slate2；
		    2026-11-09 起显示名「质肤·石墨」（2 系列已剥离）。
		    所有「palette 无效/缺失」的兜底统一走它，不再散落。 */
		/* 2026-11-18：默认配色从石墨（slate2）改为云白（cloud2）。
		   主题插件装完应立刻看出效果，浅色的切换感比「几乎等于官方深色」更明确。
		   配置里显式写了 palette 的用户不受影响（这里只是兜底值）。 */
		const DEFAULT_PALETTE_ID = 'cloud2'

		/**
		 * 配色展示顺序（2026-11-09 起）：石墨 → 云白。
		 * 2 系列（石墨2/云白2）已剥离，定义存于维护者的本地归档，
		 * 恢复时把 preferred 改回 ['slate2','cloud2','slate','cloud'] 即可。
		 * 未列入的新配色自动追加在末尾，不会丢失。
		 * 弹窗与设置页**统一**用这个数组，今后加配色只改一处。
		 */
		function hasPalette(id) {
			if (typeof id !== 'string') return false
			if (typeof Object.hasOwn === 'function') return Object.hasOwn(PALETTES, id)
			return Object.prototype.hasOwnProperty.call(PALETTES, id)
		}
		function paletteOrder() {
			/* 配色展示顺序：云白（默认）→ 石墨 → 藏青 → 宣纸。
			   2026-12-07 精简为 4 套：删掉的曜黑/栗木/墨玉/石墨紫，底色与石墨
			   ΔE 仅 3.0~3.8（肉眼难辨），切换时只有强调色变 —— 等于「换了个
			   强调色」而非换主题。藏青是唯一底色真正不同的深色（ΔE=10.6），保留。
			   未列入的新配色自动追加在末尾，不会丢失。
			   弹窗与设置页统一用这个数组，加配色只改这一处。 */
			/* 2026-12-07：16 套配色按「浅色组 → 深色组，组内按色相角」排序，
			   插件页与快捷弹窗共用同一顺序。浅色 11 套在前（11° → 316°），
			   深色 5 套在后。rest 兜底：万一 PALETTES 出现 preferred 之外的 id，
			   仍能显示在末尾而不是消失。 */
			/* 2026-12-14：tanjin 插在深色组末尾。它是深色（scheme: 'dark'），
			   放在 slate2 / scarletnight / mossnight / cangqing / nightviolet
			   之后，保持「浅色 11 套 → 深色 6 套」的分组顺序不乱。 */
			const preferred = ['rose', 'apricot', 'milktea', 'ricepaper', 'bamboo', 'sage', 'mist', 'cloud2', 'lavender', 'smokeviolet', 'lotus', 'slate2', 'scarletnight', 'mossnight', 'cangqing', 'nightviolet', 'tanjin', 'olive']
			const rest = Object.keys(PALETTES).filter((k) => preferred.indexOf(k) < 0)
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
			const hidden = parseHiddenPalettes(s && s.hiddenPalettes)
			const deleted = parseDeletedPalettes(s && s.deletedPalettes)
			if (!hidden.length && !deleted.length) return paletteOrder()
			const active = s && hasPalette(s.palette) ? s.palette : null
			return paletteOrder().filter((k) =>
				k === active || (hidden.indexOf(k) < 0 && deleted.indexOf(k) < 0))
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
		/** 强调色的 schema 默认值（兜底用）。
		 *  2026-12-05：定义必须放在 effectiveAccent 之前 —— const 不提升，
		 *  原来它声明在 6184 行而 effectiveAccent 在 1575 行引用它，
		 *  改成引用常量后若不前移，调用时会 ReferenceError。 */
		const DEFAULT_ACCENT_FALLBACK = '#F56619'
		/** 当前生效的强调色（2026-11-18；2026-12-05 简化）。
		    用户手动设过（accentUserSet === true）→ 用 s.accent；
		    否则用当前配色自带的 palette.accent，再退回色板 colors.accent。 */
		/**
		 * 当前实际生效的强调色。
		 *
		 * **2026-12-07 用户要求**：强调色不再允许用户自定义 ——
		 * 换皮肤就自动切换成该配色设计好的强调色，整套主题保持一致。
		 * 因此这里**永远**返回配色自带的 accent，不再看 accentUserSet
		 * （字段仍保留在 schema 里，避免老配置解析失败，只是不再被消费）。
		 * @param {object} s 配置
		 * @returns {string} #RRGGBB
		 */
		function effectiveAccent(s2) {
			const st = s2 || settingsValue()
			const pid = (st && st.palette) || DEFAULT_PALETTE_ID
			const pal = PALETTES[pid]
			if (pal && typeof pal.accent === 'string') return pal.accent
			if (pal && pal.colors && typeof pal.colors.accent === 'string') return pal.colors.accent
			return DEFAULT_ACCENT_FALLBACK
		}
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

		/* 按 scheme 找色板；找不到就回落到该 scheme 的第一套。
		   这是「配色方案」与「DSH 深浅状态」之间的唯一桥接点。 */
		function paletteForScheme(scheme) {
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
			shimmerDecoration: "[class*='_decoration_']",
			shimmerSweep: "[class*='_sweep_']",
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
		 *      切掉的只是一句注释 —— 八套配色的 CSS 产物完全相同。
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
		/* ---- 纸纹 tile 表（2026-12-14：18 套配色各一份）----
		   **颗粒形态沿用的是用户已经认可的那版（v1，1px 纯白噪）**，
		   实测：adj/sd = 1.117、lag1 = -0.01 —— 细密沙粒感、像纸。

		   **v7 曾误判过一次**：参考图（小红书网页截图）里量到 adj/sd=0.45、
		   lag1=0.65，于是改成 sigma=1.2 高斯模糊噪声，产出变成成团的软斑。
		   复盘结论：那个模糊是**网页缩放 + 压缩的产物**，不是颗粒本身的
		   特征 —— 把截图当原始素材分析，就会把渲染链条上的平滑误当设计依据。
		   用户实机对比后指出「没有上一版好」，故恢复 1px 白噪。

		   **为什么每套一张，而不是共用一张再调 opacity**：
		   纹理走默认的 normal 混合，输出 = 底色 x (1-a) + tile x a。
		   要让颗粒只增加方差、**不改变底色亮度**，tile 均值必须精确
		   等于底色亮度 L（零均值噪声）。18 套底色从 #0C1220（L=17.7）
		   到 #F7F3EC（L=243.3），共用一张必然整体提亮或压暗 ——
		   实测共用 50% 白噪声：浅色底被压暗 4.6 级、深色底被提亮 2.1 级。

		   **实现**：对称均匀噪声 u in [-A, +A]，A = 0.98 x min(L, 255-L)
		   （留 2% 余量不撞 0/255 边界），8 级对称量化（以 L 为中心），
		   均值精确等于 L。实测：最大亮度偏移 0.18 级、最大 sd 偏差 0.001。

		   **alpha 与 sd**：normal 混合下 sd_out = a x sd(tile)，
		   sd(tile) = A/sqrt(3)，故 a = 目标sd / sd(tile)。

		   **目标 sd 分档**（沿用用户已接受的实机表现）：
		     L < 40   深色中性底  -> 2.30（上一版炭金实机 2.20，用户认可）
		     L < 120  中亮深底    -> 2.30（炭金）/ 3.10（橄榄，上一版实机 3.18）
		     L >= 120 浅色纸底    -> 5.00

		   **体积**：64x64、8 级量化、PNG optimize —— 18 张合计 47.4KB，
		   base64 63.2KB。CSS 侧 --buxu-paper-size 必须同步写 64px，
		   否则浏览器会插值放大、高频被平滑（实测 sd 掉 34%）。 */
		const PAPER_TILES = {
			/* slate2  L=22.0  alpha=0.1805  sd=2.3  adj/sd=1.141 */
			slate2: { alpha: 0.1805, img:
				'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' +
				'/wNx+JKU89bp6gAAAABJRU5ErkJggg=='
			},
			/* cloud2  L=242.1  alpha=0.6789  sd=5.0  adj/sd=1.138 */
			cloud2: { alpha: 0.6789, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAJUUlEQVR42iXXYQr0OK4F0FulICPjkFCGwLf/vU3R4bk6aXui' +
				'ichl5sc7uzivv6MMlSjAdA1st2A67PwMG4sTK/raGaJ5Nx1YpttZmIWXw8ZnKN9RsQHrmX7gtlwOPwrLtAbAguNh44yCYxPZ' +
				'Ci8XuAsf3zjkR9jrP2dtxTUEUe98zK1eDtTH3ey0qDxEk+wqw0LN4YuARL7Uw+TE668lQvWE6lAl4eZS8dBVBoRQlVMs9/mr' +
				'tRWeSjWmVhjq9aG8/iWmU59xOyw1yw1FnCoCMN8/UcN0UMQ3dJVTjBoSEqLiitNef1XcGY2UkqSDYW6M7UAIVhwlyPVhasW5' +
				'XZShCFUwX5gPol6vf2fikJDKPjexvNcDFC4UngWhsWJXRVBDJBZfm6w8QgHVtGN5/RddfwsYdi5h+P3pXntoaJgD2168MN0x' +
				'46jd60POTX0hdRTGfNj73nWYy7AkQ8+p9FFuq77Ni8Okw9czkG1H7LI8CGWNcnJQz7xexd9nRdFC8wcqvDxr8Ozb3qdNZEVZ' +
				'RdAA3IWDPnQ6CJprUv1eA/H6S8IMPl+SboSCyJ0EzGvXgIW4zJcMFQrGZ2jumo5Q2viETu29cNHkKzJbGs7MsatULa6YaQFN' +
				'GrcPGGaZbRRtACBU+Uzhj05UztfKg2V5IHpguyGXkXpTfQEZdf9zpVtk0MbPYPHEwpBhDLN3Cr/ZoTJwlupqLZF6YoPMk5wn' +
				'pRyyo2FcSwQ32Akgsoae1cj3vvFEvocqNO+UqTbGb4kb03WpGUlbkISLT8jlnimzb6tk0QUQvj9dRJsvw09cED4dsG2EU4ZM' +
				'czAPpHKVDO7lRjyKWy7endP5zI7Xg8ftt6Q79bkVIDS1JbLcP1GsN8CIun8InAKaInQUL6Okb8l38H23mMOksSkwHBgPIbKn' +
				'ZdP5+A3Eqvfn5wlmUDtDaKJDJkrsYevrH65sUkY5pUyX185Qygq5fcYlGRQ0oPh6aLokjCFwUw5TIvAePNqGhAHxw3E5Nyh6' +
				'hwvuGd/vs1O1DGUMEKSv4QuYxCdn8PXIQUvCZ3rCpYy1AzoWt3O70gWRxGN9pkPdqEO4NVpQwxh11xLvnTOjE/Ek35TSZjPY' +
				'T2BMLQd+/TYZjwyJcBNp1LyaGr0eGzHe5XmMInD/SsuD6E7g45xb2w4RieDXqJ+qZPgK2nOFA3i0L5DXP6QBHAoxYGqG/MBX' +
				'HLAhCF0PG5YgbCinii8uM1pJz08lKuT1b84tICJhEiyJh7rpz+YmKwS7OT9DlQ4ooB6qmc9pISpD1uP1n9NyKwkHRPNNUCnT' +
				'g3SlS6dOAeYDouGmMgy+3sF6BBSBAklvF14lrrYG5fBE0nFgUETjCjGXVkx9hmEiozSHNdtMsOgYZ58oQEq7NBSGNClDf4Vy' +
				'Z0z0ek+aZ+zUW5G5NQoMYjGBQiyJx4QZTQSW7xPbPd0nUDREDoDWaOU5TOqRExoFzPOVDpbOwnSCbq+nlWBgGcv0DHOd2Uq+' +
				'MXX4kp6zds3NZDpkRrcTCxHzM3XJcntYvl7/RGGEcu3QgDFW9rXnC/keZRQkXFmasB4zDgsqCDeKl7nr1PBmGQJReWIWSAjv' +
				'HsdAxC414KPv47gqjHi6JmgeIhpVP3o7sOmklGlt5CnPFFKAn1bM4IKhM+Se5gdnSGqc56agLBKGJjMuTdzlPTLlKA4qLoBh' +
				'EEjrBggf7GdvPmHWW5b7qe7yZWhOhuuhfh/EG8A+T8qFHAuBsdm+1zV+EE73BjFrQISmlHZZ8FFOvbvxZyyEvP4WCWNoelyy' +
				'3D8zh0DEwcpnuuT8uIK06cHQga3riUXSfZYARV//9kJhut0CLorQuZWADhSHUnODxJIO2NAoqVOdlm9yPijrxXeOKZjbaSdC' +
				'xFj0KGKatdIir+lbRAwMmzA4LgW0Rj9lRixri3hf1ma5FYBh0wSJOs7h+yo6Pne/AGT4o0NEpTjUA8qSj/0z+qLlnaO0SGLj' +
				'M9UrLiKusmhdrmOiD6WeaIqYdRcDLUAiiAtlKhZzev2t5zLE5DQIzpJbiSgcYgKB+3ZpuBpIR0mHOfnBdOcedQeXYRMJl4Jh' +
				'+QYRkDRKaNEY/Jw14C6Fv0JDRidoMuESOm6KxXa/gU+p6Vz5uGeBB9QdwKzLyUebiLj/gVHvS5RQtq6CrfAjK74xIbKwFQlV' +
				'dsvX3C3K7zOSCEqsTV3JBlf/ID3BCcMcAq6H3rPwHbiIZXwVCIsWBxCxuH7VRee9ckPRQNE/k9w/1SdhInK2S3VCnl//5AsK' +
				'BKPeThgD9Zkuano86kOOD4YNic+5TLIvg2pOmp4L0hd45+aDiAFcyZYqusk9etYBl+UeYwYYZ+XnVx13pSko5EyBfzdskyxM' +
				't3N7An3Fd3v2irBLF8xoFQHFUO3C5eYzqIh6AbobfvoHKq/nhivyk7iLSn6mHuZVrqGgyHzMwgNcXFznJ+1YzrovwCmLa+7g' +
				'6z+k1zvAFa3ilmFj6wLBdMRn2guVtJ8B8y5GmxpE9SfG2K5QGe+IqDtN9bmxt3RGkjYix9TD2EQ11LFQAkXzGk2lKmG05R4R' +
				'P7z+JeZFpgZYxgVhrPsmdwglRMNR+8rDkO7QmO9RkLrLEoiw9Sv1rerGALDJfkgEdS/HThHPMoANPXYYosMHexaXyzaFRNFo' +
				'0OP1lzKk9lm+qlGmZ4LsJukJdaIeKnCbsKvOXXLPOESpIakVMF8Yb1W12uPpUihxxf4cFnlnhK7WJLk7pVkllHv0buHqMy44' +
				'tM0hr/+DQCj5EteASvgHY23YrhAvqUe9GcLy/92aLsi5PRFCiXoPi9d/O9QtHQijBuaDNt9IbNsuK3YF6xXcvlKvfEVFo+mE' +
				'Z1Swi4xlavVr5pBAhKz9Wu9oXL5SO7XD5i5A/NkBwZVJKGS6XO1KrTAYb+GfOA2jEPDD4/CoGks5YlO1wIxLt+9SpCM/IYfK' +
				'gMAz+oKYF7yerkNWYP+QmrBbvhxqp0btNJBz244wCl2W6U7dodCwhG5DxV//CKkU5nuYQ4y50zAWYtQn8oNz25fp9sLU1Ve5' +
				'whzQ1C2UvrbX32uTFVd6iNyUUGRcwdpiEQ9IiCEKgdTnPj8cJTADT+Q+P4nH26Bra/keTgKzOXsXVWAZ8CJFMIR+ZrT5QYuo' +
				'I7ThCO8G8ND3D96K7Cg1Q2WP1ecMkR5RxxZ6LrINEdnBZ4i5i20BMIqckoT6P3BjDcVLpYMwAAAAAElFTkSuQmCC'
			},
			/* cangqing  L=17.7  alpha=0.227  sd=2.3  adj/sd=1.148 */
			cangqing: { alpha: 0.227, img:
				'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' +
				'AABJRU5ErkJggg=='
			},
			/* ricepaper  L=243.3  alpha=0.7453  sd=5.0  adj/sd=1.141 */
			ricepaper: { alpha: 0.7453, img:
				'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'
			},
			/* lavender  L=230.1  alpha=0.3529  sd=5.0  adj/sd=1.142 */
			lavender: { alpha: 0.3529, img:
				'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'
			},
			/* rose  L=231.5  alpha=0.3715  sd=4.999  adj/sd=1.144 */
			rose: { alpha: 0.3715, img:
				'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'
			},
			/* sage  L=234.6  alpha=0.4251  sd=5.0  adj/sd=1.135 */
			sage: { alpha: 0.4251, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAI8klEQVR42iXXsYps2ZEF0F11e0MSkAQkAcWB4oJIp75pzHHk' +
				'jC1nnHHamR/UM+aCdODpQHVAKuB2QPaG1Bj6i7Xe/mr74UZ1G2Wy6b5gNZbMkwrYgvVQssfa2xKkMa28is5633nIbbEcaVIN' +
				'lkKW5DCLPZc4PFqM+xyZiC7V9C4EVY53qxjziFJxn1aO5g7TMFTVIkij1Cv0g933mrZ79fRhc7ch2/7746cF1Hes2/WJvjyJ' +
				'PoW86bydXtHXp/QE8oN2Ps/weg0743HB+cJle8eMFJJJE+BeXXJTEQyyYbWY6SMk0WMooWPZimmKPurtX9PRZgv7wb1EsYhY' +
				'hrwfHEiDg2L5cpVJoTako8I6o/pdsWjWPg7EJNwwgDUqh0hMsapnJZoswqTuZex2tEbbePuj2hWLiCon2OpQwSA0XI41QCYV' +
				'+IG9Ey6TrZGUd8h+KbbZNOMc7Yuy7uxhwLyv4Jo7sUhb9+Qd3R7lCTAhQBPjvRG2wIVxDAmRMnOfoFXwh7O7fBCjffXBvdNl' +
				'4cEAymja/gc38LJujxtUz2ufr6HzfN62V9Z2Pf3c8fr+3Obn6ySvj8/XotXpD/QHr1fwvdlgkTHBjgSj2oj+IR+kYHJnlgsg' +
				'xOq7p0dZ28Ik9YtleyiEZgVQ98Q+Owoudg91ygdKByUUvXBYtZmwa1B4l6xXABYQ2nx6TJr8PlPlBzlQamuam1XNloWcJggU' +
				'6t3lsdtqEiwDHBVN11SYw4DD91QjCtV3jb0ooA+zKsj87ff2A44olDF+3NEEi/JuDXQBcu9EeKN7iG0pQCFEsv29Q193j2oL' +
				'i3Uv+OoFSyEcy5zcBQUy0c4DsKzhohE/BMt3/OCRs2ipPryqJlJaEBelTkYaQ7SAFvaeh7HFfRZYEN/+uUKhMu850qLoWMDQ' +
				'NEOaGElaegO52/LUntYwAMSM9ne/A93IzHu5ylOJEZohS3dywdRKed2FEPeEIbC65tpLePsr4aaCd+2LITIDWsRoiCZijtRd' +
				'U2MRpJe3QLEhjuXv1ODMnWrLPYSE8ph302xYYU2oml070zGsl1XDkjA5Ab79S5OmorMNy2NSArWzKrxRDVrJHJ7lhcEsG9Sx' +
				'c/X9GNj+8/LAR1+vT8/uD3GDPzfG9vP28teLbdfbaeNpV5288Pl4XvyVl2/pAlkj3v5Yzb1bDkgxXW1mJSOswKLo0vLgYZSD' +
				'k0CIDVuMZL/9A7AeEuZdi6NMNr0tBGpFt/eYoHdbKK01MEe1y0B0yd6Jgq1ZAAt7pXGyRx9ANWBYOODV3qgcRixpjb2cpa7h' +
				'vv3XC91CGPoSr41g5Mvw0UuvC+vS1+sr9LzxKduYY3tAzGvl+D5f0Gv739dz3Ipt3+fn44nrU+cHL9tPf1h/fH9sDrPveLzO' +
				'jzoBvKpvtt3O66V1AWJ7+787en4tI7gwqntn+RySPA3lDbcV8yvhXCijVQNe5jDq8Le/j2Y1BW8jYMusjVNfk9E5KNiqfZp2' +
				'KGFmc3RFt0ttQmx/Pu3C27l9vi6Xb98e22bn+X0hC1f6+ezH1a765At14RZ4nZfzwgUWtpt/430Ma5awUHQwYAflVO4Auqqo' +
				'2Wh2u6kbsElP3vveww7W229WY47DKEPuAqe3MASi1V4DHdkYlGyOtgZyNEX5iiK3Pz+u608PfdzwvG11svZ1uePxcebrpk97' +
				'Udvj8ro887pttSWbzW3L15MPXhWXd3wFClHZjYJg+rIOVNtYgYpVgA86kh12r8F2inB3lqd+sdmDttoi5tBeWZQVWjajjdMj' +
				'R8GaSBjaBLMmBDajUO9ss5YClZQd8l1cDLmsPBcsbZqWYVhkC60dDouEV8vt3WJAEz28m2W05WMo0T50uO0EbEUolk0U2mx1' +
				'VRMtmpXeJ2rGYAAWpiGhehbug8JecQCmu3LJGuFSgSK1RoYt0bZfTz8ptnJPbbykfV78vOonklu3d5Qz/ekJu54eTFH24vV8' +
				'XesTfPsna6zaG6LNu2CL0ZwhtLHoglezO2iTUaJ305VAlHP52+8FeJeNRUVSnoMH6IZpiDZKi01olDFhptYdWI4GM+zt76bI' +
				'aLWBFd0BwFLBH+7THA2NwxETiG7sbZgGREuxArX9ZXu+Lku44XZh3bafY2628LzGFbfL48bra4u6vDBo6RusXpF2wfn4POz5' +
				'1NtfaUJU3w94wVXwvgM/XIJnFF2ofSLW14quWEF0i4xp6uAvI9V7S9grCXor8nBCeyoHDek10kWu7twnhQ5nIRVJ4u2PNoFz' +
				'QGsHsXx9JdvRGZ4t7pPYDxpZZqsDZodHCkIIK7b/uE6c5zO+r3051+Xlr4c/N/u2Vz1ff8LlYuk4r7gUqnn172dt/b3/vD32' +
				'n8Hz+vYPaczdsDSmmx1uTJf8GMxdFahy2AprU0l9h7AUkDWFkW+/eRFimRczKphOdbTN/dBdxIwFa9Kim93DpmO5JcKbGe8o' +
				'/ducR5TUEjthk7OFYGJGgiMgHQLcOD3zy6How6rXe4ZISBPSvYeZV3T60n15z8BojV3cLdhtiTLAj3KQkga2v/QLul5d29ZW' +
				'3Vbn5SQ/nsvrQ9vscdHle/ven/Ec35ct44WbPZ/wJx48++33xFhDwrK915AJa8+GA2wKJPwAxhpdxva2Hj+8vGgmWr9PDqGn' +
				'RPzIfVk2JAS9vczgAVtj97VX79EAGfOrvzAsIJu5/ep45SegnbjKX4+Pk5s97PuzL/IH+rWd8axbscnn1vF98vSfdm4JbdC7' +
				'YTaLlJY8qeioYpgV0pbYTcFU7jC6YsaQyWPUIDjsPUFStZgDzZnijK4JVAEYCVvoA1pp69+lRcAlUlQhfhH2HsivhbWvkK0S' +
				'9ga85WpyPxAr0GhRdZ9CRk/ngRQjuf36Nz5/bn7ZnnZeH7d5veHj9G0ZtPXr5i/q4+l9Dr2iL5fL9XFRf9jPTzJufe33tRvv' +
				'rRRANc2XZF1uMspnqmx6m1bIoLXyLlFCA5nZ/vabsVqAEJFeUI9klKwUbF9ED5X7GskanCZaF3ak51jGtz+Wc7m3TO3T22Ip' +
				'crRj9SBKst7ZKEhRCqa1eavh/sOG/h+Cagxb/sbPYQAAAABJRU5ErkJggg=='
			},
			/* milktea  L=230.9  alpha=0.3551  sd=5.0  adj/sd=1.133 */
			milktea: { alpha: 0.3551, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAJcklEQVR42gXBUacuS5IG4Het3IIkKIIi+UgWxaYY9n8ZhmFo' +
				'msPQV4e+bebqMFf919bVx9bFMsnnBGWCcoLSL2nmed7+eXRnR7ShhAQ2DEU2GUJRZh8J7RmCaNEdKkrl0NiQkLF5+dMs/HiF' +
				'OeIjUvuoqaVeIrHaoSrLjcf8svuebS2TPOf08+Ne7zz1ZaW8a6MJlIZ2KNszyVQR8R004gjb6D8g2iUPIiWdG9SppkDqe0sE' +
				'VemMruD+I1UxAvh0t0aEQTjQyEOE+oPYO1PSSOwi+fYH0w7LTSKI/XOnQ6GERjQE0cRbqNIVMInsnubbUyV2eRrtm47kJgMO' +
				'Gg9Jt2hM+K4WAePQlhKaWyBDlJFQpjZphzRv+f5M1UjLJKwno6cNqOyfQ4gezQBqG/jUYa7PVJqb9UBY983l7R8bxZGbNzIR' +
				'0AYJO8gOyVDo6Ey2VHtuCAUzOu3YGZCgxtv/sDGbJALGaKNn+1RAaUGC+5BGHN1hNtj1yRabG7wB0d3397QhMSKRKd6B0QgK' +
				'2ZKKzWg6RNU7GEQc3dgOoXQ5qM/c81v3/VM60juE9JaOXT43ETQIVcAcInqAXWX0Q8Q1uR2bCaEp5b/msfuELzn5qDyT69el' +
				'xbPWq2rx+iX3R2AuNZWCemmtpZZSA3O5Tit/kavkGkXVbo9sV8WK++Z2I+uBm8u9YKaavmSKaEWt13VS1ted6+Pnu8amGuwx' +
				'yM4tVEj0bRsG8Z1UqtIUDgURn0IZue9wqu7Aj7ffvbsxwWakb24iIy3VfxzsKQJBGAVPM46eQuR2iEEdJgP6LU2lRe54irKn' +
				'ZWbbAEU2juY7g40DtsNNTIGUwW0AoBKWb/8XerSgimTuR3b1FmkBkJu3ATS6UgBI7EDKIS1zIzXsaNnLf6wJLnxcYjEFZ1ll' +
				'fMTjag8uFeVjvS+Ujxrz8dL1nL5e6JfesY64a158Z1pKdhDHhuTenqO5RaMnAzgo0jmCOjaJjOaGA5HmMFp2flMZkJbDVJPC' +
				'o6lEC4GIEK4tAaXIToj4JjS6dpexjewigXcEIYcIvJFiXTQazFQ8oBIRIU9VcyGkMT2x6VCTEOhg6+Uvy2ysiLv73e+oRQpN' +
				'Xuf58FmuBmF26Ml7/fkYJXV51a95c0HWc70yy39KLfdy3XZejQWQzLy8X7dA7ilRZZl3vbZZ2qizl5lnnXdPEei5VpRfMM8y' +
				'crm1owYWkPcWye/XusbHBb0uuROQwXXRF7xOa8tXUZfJMtu7iu2hvYsCg5nJLkeDPhOHQsXRg10dhoEhwRRnNqMqTNrxTgo3' +
				'i9GCzg0JuNhQNaOBQXT0HtoPU4NZChUENBQICSt/P305JhYCl0hdK3hJsXLBQOF83PPLBNCwuyzXPaE8qRev7Ki5fjv68B/h' +
				'GFtaC0AQJuomnQ6qMtAzNMVGE9LsQPaAW8MB9FH+/tU1WazgnB7rXauJvO61HnLu53qc1r8e7fw4ccl5Zb2wcME5ZwFvHb38' +
				'qUQ51yUXkdmyZsmjnb0E1tf3OZeyzKHhd+Wjrjg/WIzri99R7uvj5prlN1Qhddiojo7ly+QuNytU513lunITkVYi1/L1mFP9' +
				'Aq2OXvptVy1v/4wGDvZUiXY0CZGhytDcJOAmFIwt2Z8dmhg7nuijkwIdkPwGz9wVIvIURTZ6ZzSIpTzZYZ5bthCMLfRAGlxl' +
				'WApDfH82Lf+qqa8+UQPrl+Blt2yBl8jXOs0h+jjv2vzBInDM29t595CbRe/XlKv8ds0O15dMm2XWIhI3oJh43QqTdF73fS3U' +
				'S/pSH8uwu8Q2b7kXVtzv0ZpYi+6IAWVIawGYeBMBUpqo9YYEJI7II3aDgdkgqS22d7gNzQ0NsVvoFrBNLLOxW3Y9nmmJoYmR' +
				'ubGJAIYOgiZdNi9/FcPP+rpyha85FzkqrZDtkESZ8nEtUYvepgWvXKtfF1gnop/iU5a3P+SwpEUbOyI1uQNH882JaIr0pqMl' +
				'2hBpYEB0iKrAEx0H8C5PEQq7Sh5q2fEZRAKitpm4CZIwo4rkEeYQC3GnQlI29PLrhX4vdp0z9wwSKnKfrXidr7yYD503OUez' +
				'l6pc3aXOU3XGI+YcYuVvshSZcnaTqyzV98mKIjoeXmC4eLL0XGd5bXQpiHuRub58Kezz7qP8maXOrxLl0lGWbKNg8q4TRhT/' +
				'Lpf1BCHR6FQmv/+8TEq5o79eVmf5s4Xdj7nU8vooILGMshaD39VE6Fjmeofd7WsukFNX1pTpG9eftz3O9m6kG5ySLWWoSW42' +
				'4oiuClUYhg7ZGBRTUYgM39QtqR05wPLfeHi9c87LJNejrkiv91pFPAif94+8Aif1jOsxSrnY5/Ev8HIWbjql/CKoX/e2XJrT' +
				'zhl26VIfZ32thZcssxa0siSyyqNcfIyPMWdluZPqNqT8omXe25GPyeV1Tcs7pUQtOvzxGEjFVUcaC+v84kMKWCB6rWhnE9zv' +
				'XSBK6Uk7RHuISjBUYwNhbddsaT3YYam7EJIkaU5SRujbP0BqcwuAKpkwEdf2FIjq0DQd3JSDSkvVgzueHdnc0lJD336HBkXs' +
				'QPMOZktA6DBNMAFzbJBji0yDoB2U5k1dx35AGW9/HGoC0Ab6AfOuB80bKbE/RVu4iAlD2PSpCGGzAMzNBWrx9r/eM6yBT8tN' +
				'ntZCjg6HAIKWAHw7jLmlA7KFq7rmliIOWvZ3kUMFz/RdhId4cjSjbCBaHES6ZPOGw3axRtUMaT0YIirJUf5t18y5jMdLmH1Z' +
				'L33Ida5j1bM+ElSd+vXjkjKvXANjq6zz9eGPIgLOR/ntrCnTCBSLvHGpe2qrlzY5ljVKLUusU5ZYdRDq0nBZqV/Lc6n+EeXf' +
				'a/HSX1JtyXzUm8G+3IUymY9LbF58YZnHtV1l9VnlhaiF5YoPnzfi7Xc9DJDU6EHVEKGO7qquNEeTkTD2QyDdAXvuSYgrDBhb' +
				'4t1Go2mK7mJMDUAgEAVTqXag7Xt2bwoeYZKSbOnsQgxNYflVr4YinMzc8MK63Nckzqvdqye+v+ZZz5mdhfrIuB+vx+verhWv' +
				'Mj/qk29/IEUGjOo7SSDSUmASJp6iIpHoEBc7gE7fGKAhu1sas/z19YDXDWezryuyT7us6zLKEsBlXtWK8SVWE8LZruVnDalj' +
				'cd52RZRfF8V8jGv1VediwpOMezyW4jaa3Qgr82vRL60QRRSBSLGb/aREXd9+B8iGsKTa0alM359KUIXZIGML2lBBptkQsWOD' +
				'OClpYpn/D7H/DySkhu74AAAAAElFTkSuQmCC'
			},
			/* mist  L=233.2  alpha=0.3948  sd=5.0  adj/sd=1.139 */
			mist: { alpha: 0.3948, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAKqUlEQVR42gXB0WosSXIG4L+7FEmp4qiJoqcSidwVLdatm/M8' +
				'Bt8Z5saLYcHXfgGbBb+dz4UlZlTscY51spA6rJ4oShl02d+3+RHyUS0MM5EKQjF4lFxjRhqPE4VTwhirOJtBxkctyRSeCGUW' +
				'o4e6+RzFaxpjl6PCksUn+GCBc4cEd6CbyPpCQQpPUj1SmbuUH9T0UGZ02wBHGGOXYzYIR4s0BE+WQlQ3nEih4SQ+EPsRgYhi' +
				'hwyrBEsd9c3f3023b+x81VyDJp7eKK55r9LOF+iMdtp/XA9Xl3Z5bde53k+71cKXHTy0w1rSdN4CByXhiQpgVCiZnw5KBdV4' +
				'FgvMD+rgIBKAoEnNYarRWK3Xr7Q9Qqm3PGQ+MaIL9Tqrx+icKAWHFXTosgCnNEiBoAZTMuSJTQuaf7h/20R63zXeNivvvuOj' +
				'TQHrufXzLHS3iI9x+d7c4PW6HXc72zSrR9yu7SXZcr3sNp8aaDzmaIpoFis4M6njOCFVzzQLiXuFEiOUpCxP3kXCeMgMm2mr' +
				'XPMRgSylkx4sRAgE0j0PXKdymBMMVGwiF86kg0G6VMLonoyD+Oa/K5Jn5tPDCxCzcOGpmxM6PFPMx1C9IKSX6KbEQ8g0HVUT' +
				'19yfglH0K+YT+KCdaV/hwsSBcHzGwTpGF7JxdCoRhiMmmFAYHxXFkntkKv2WujQWuCfLwTvNkHron+mrhgdF/yQioMwOrphT' +
				'HlW7WIhC/4xIBTM2/8WWaBaYkkB9cEMoCeSkohbdJEug4smUWaykiSskvLD1BeK4AkXj3KkL8tzNlhCrq+RZhvxQwRg7QWBw' +
				'YTZIjyG8xGl4sNBFco3Nf6xdo9sfvP9sd9fnP5nv33bim/05/spvP663RWYP+Q/+Pz439R3L5Lt+oibjjXcj7Urz83LtYb/T' +
				'9XLWu2Xz3vK5OfP3PXtT01m+X7/fv/Ldy/6T0+Z8r7uBX5vmw3ev+/mt+UJr89er3VsAb5q2nZSX22XD9J2bzdJMEL+x5rK2' +
				'wLTsWT+ul0Xvlla9qYt4mu523m61M+rKUxX2BKWi8CAYqtkAFQ9gTUD3UBQYiL4W48H4IWKwWAqXze9mbDH7cT75o54A1pgx' +
				'KA4j9bAayWkungjKpKlOXDF1oXososSh+efr93St6X21vs7m99eT34ODNMvtVcdvvny25/1y0451kTyrta/hvGtolhtMdzv/' +
				'uOLTcYaBak9RcXD1r1k7czYBauirqBWEMoAL4TB3U3riTIKJv774wZt/9++34765cLP05/3niv6XLRrctct5uXK8Xd6X9XJu' +
				'mvfQRg78t+jN0vB+sxi3v92/7jY/2LuRa4BRUvUuIOWUB52OzrDiwqCcFAFUmA2uIhmsA6t5krqFnabHAQyB2kHiILlWeRbS' +
				'XJ9yD3f2MMaJCruYGh8FCZLcJR7xNG5+t9BBOT8+xVM05ZqUCzATRZqgMswgsFIW5yx88sNcQP0pYUykgq1H8mcDGYzzxJRg' +
				'1qc+SVTHQAPIcjHJBxNgyLPkjmWGz4iUBXPzl7c4N+18lru30MbmzTfXN+TNeUfTaqJYX3l33Uwpx7JLb7H2aDc3K99tn3f5' +
				'Oly/XSl9w8DMXN05H3wYmZw05QoZRjKLJwPXAE1eQomwiRCVkORklbGFQGJ+KhVpoKjDyJw7pm81HfIYezwIeg/hpbdM2j1k' +
				'CohAmsfyNCePtvkdpoKQB2MDIkbydGLlIbNzeTQ4aUUgwTNx9diFl2AHuFd7MHLdKoxUT1999sReDNSdOJIqYB0Z5ZPVPkpQ' +
				'PfqQhCbjwRE8M+Dq1vzbii/DJDqsCOF6bfol7V4vgfHlcj7fv/70Gpdzsyy+7jX+ul9332la0vtr9YrwvT/dN3/hpdH9Utfd' +
				'sn++tNj3v+De2Lnh8+PlJ1jTpNkedrtlOjeqbLfn+080rd+FdWf7c/Mvzs1N7nchY7Nbl0178bvCpYeTvi5Tc7239rd7nJeV' +
				'690dpoPuP8utq2w6xSJvWwslK6o6h2Lmwzwmc41FDaCQcgU/i6LU7pT8xdKoXh6zyFTBnNBv/q/OkG+DRsC4UyeZhgyWUcRN' +
				'5i6nqaLvZjKGcueOqocJdnAdMJk0/zrxa3MJDT6ac30///Ftt6Hdyq/NF33lFSV++u16WU9TRLnf5vjx8YVWjau6/LrK8qX5' +
				'ec8f79w0smsWbv70y+fSNNegz8vKt8v+I2y6yTZ3H6FvP5eZr7bntp2nZtmdw9JW/G/b/PUa0/3yzku76v4jLHE3f8wf6/nz' +
				'5ib3Pjdvdv/uH334vmvcFHoO7QV/t6FV2stmveHN6RQzD7OByQleKAw5eheqCmZQYeulKJhxYjBlVkqeYzcm0HyKtAUjDnMh' +
				'WDmZZultfhiBb4FVT0Yc+qoMSDmBJ9eIBDc6TSDMBpo3n5PAHGIBnYMm8dPDC+DMZBa4UN9NpKIydUkFz4Lq/tVKLGwP9Tlt' +
				'Z9ExVKVYZHSMphUlJX6kMjJqSShBIk2PSHES4FjFIaZhdKQC0OY/By6sMSMVPz53fZEpFeqrQGGRn8CgaQA0lljhJCEnK/6I' +
				'lzTZYZTN756lJs9JlXCYa6iaCMjBAOqJ5m4iMApDfVBx46Sn+YAREK6hNP9IHhoVk1B3bdOw+YO+XZ9jf2NNbw1W1f4jnFtZ' +
				'9rhbznG3NItLH+zQvC/3H7srDxG5Qw9AwSUMuSgyRIugcpddjqP3UCjqt4MVQFm8TmF2QTW56gqYglcaE6oGjBwY9lhJYAju' +
				'iVyUhMREnokB2ODFExdiGg/zVV9lTCMjH8NLmgscNoC+ddF6J3k64Jl88JNjnjNlDqg+VQaUaQYpNp9qzkm7nEIdQbE8aDUE' +
				'E32seT6MqZtPMRMHclTHoJpcXvpuNvHqkrcuDq7APGYFHhy1M35IEDyNOOIIlWicUIgQEs3OfLIeYzYikRK3rswCyQewPFLu' +
				'Yp6g+UXGA6d5LshiY7AJPNKpU6GqAEr1gfP4bNGan3cBOp9bDiWWP7TjO+2nHfZ+WZu5xaafzutts6LZy7gKv76tTQu2wIrQ' +
				'3m6WuyuxwbQLaiAE4IBciDv4Q3GmgkKsNJFTyKlTPZAAykFxAACqto1wogdCeEAu5nPo06FDhiqj9A+RRJiYpAyikRQaEFWd' +
				'dPJ5hGDzQ6MlvCAAlsxYMnOJXEMdufY2PA9O0wFaQ+3JNBoBAIOQAyF0m08o89NjTt8Gmynxt3RykJMfngdBDqnO+Tif3IXN' +
				'KNSIjMPcYfSBS99p8+epnT6a327zo+9XyGtrfKs/Yb9cK59/k7Vp6O5vi/N2//2PlvgHbQaNvzTNur9pdm52xSZRSwevtTzW' +
				'ach9DXIKJRrCJEGriyd1PfBxnkfuQBPVQZlOBWzwza+seMQLhw5Bafyqp1D7U/KcaHz8doAXHiYYEGs0OKj0FawECJ6PyptP' +
				'H4+qhxwswowCuJuqS8hdggMlqQ8KcaiMAyRYQRieU8bx+atKtubPzeWqoTfvZT21F9697hsPt21efdmdnc/ncI70OtHkS3Kf' +
				'9rlfMW/XdvuT6eLXQ/NP/N5eYn9p+a1Z+rdd8s9l92tzSeTvy2Lh0i+z3u9X49v3ff/hfk5Tf9d6AHqE2mxOhYeQmWiyWChN' +
				'FARmesj9yQ/KOqgLqWB8fOkrwqkvFJGJzSmp6/D/Ns4AQ7ipA3cAAAAASUVORK5CYII='
			},
			/* nightviolet  L=20.7  alpha=0.1909  sd=2.3  adj/sd=1.161 */
			nightviolet: { alpha: 0.1909, img:
				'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'
			},
			/* scarletnight  L=22.3  alpha=0.1788  sd=2.3  adj/sd=1.147 */
			scarletnight: { alpha: 0.1788, img:
				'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' +
				'AABJRU5ErkJggg=='
			},
			/* mossnight  L=24.0  alpha=0.1638  sd=2.3  adj/sd=1.145 */
			mossnight: { alpha: 0.1638, img:
				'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'
			},
			/* lotus  L=228.9  alpha=0.3372  sd=5.001  adj/sd=1.15 */
			lotus: { alpha: 0.3372, img:
				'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'
			},
			/* apricot  L=233.2  alpha=0.3907  sd=5.0  adj/sd=1.147 */
			apricot: { alpha: 0.3907, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAKZklEQVR42iXQ0YojS3IG4F+qiURdcVZEoVPJNLk7lNiVbuaF' +
				'Ft/4yhgMvjR+B4PB4FfzwK6Et4szzrN9stAoPDqRqDNorS/8PcK3+rXsT5EyRGpJDqIZ8INrq4eKK1iqkQVjJlMJos3TC7uO' +
				'AoeSTuvs8EbxaHo96pVmp0SHszFjpmtwdWsaE1oh5lhOcC5u1MNnK+bHefW3bKChkDO3cB2oDOV4ov2JR8+J4DlRKFYpmY/z' +
				'hIxgsV9Sq0UkD2bd379/8k5ieIy2bJ/XX98++m14ugy+unz65o/L0yUivx10113sxyy3/QP85g+7pCX+fPu4/VCpwmjpgy5y' +
				'7edYYGjuMO1zZGVploUDlnQsPc+xRHIjKckmI+K2+tWUWBaT2DKSm2FosqTMppJewMpcEmnoF9DSp/MYjEL+nNE8mrGuyTnK' +
				'GUlelB0K7PuQqahRTwoWcBPAr3NroXcfpTenwxcT0HVMQusZzWoSyikwKYeY58zsB/YoGOScCLFAmfZehikHZBhlORp7gmLq' +
				'/vO1W+G1PX7w8nQPm023HO1/2/sHw8Uett3mLnxfrbpt2HSIl92Nt9Ztf9z8Kb1yeFy+Pa/zkVkkLr0crUpWR/MEzyoETUok' +
				'vRpI+5xH45LqMqCe6uTJwHHE6hfl0TOxThn7l0C2L7Y/Jb8iMK6RnFs1UXA5tpkGaYuYeu9+gGdOpzWYvMgQUb1mF05fEE6R' +
				'yH0sqDO81Z5ttJ4tS6RTBQRjdKkBzC2uDWaQ/oUk9kzZ0QtNV7Ukixj1c59lplCP2coe5FySZ3A5tNzKCNDqz2CSCvRLKhHa' +
				'NKIwbMppgUXSEaHlyCeR+Whzn5wUTgokcoXKB5CJ4xp6LhpMem86OXGtte1fylEXnqladg/pJdAwTxkIlrghnA+BvPvnTxZv' +
				'3S58szq5id7et13Zev9kO4/3h8bLH+pu09Xd5d7Jzt5/XG3VuyX+6b7qVn+Nq9WvBhc1P5xJELWIVPnSx5wKYzmoLExU8+Hc' +
				'Rx0XnUypjpynnFx1KhWrP0czwTKaRwKdJ0UbIKbk/x8xZp8WkMUsy8SZS+xR0Ye2cB4RW/fvpI/te7hje+8e+feP1999oNvm' +
				'1sXuvv+Ju64MJjXlTsJ997iYsSre7575Qun1hvvqf5SOX0jCtfZ1NBeL2pLrODtwQG3OxsaWTpigTPUaSMEmFiSLg1e/IhOi' +
				'qjQkhJfBMKpyKgg2YgbEsC/BjGHESzIuopSypzL0OdWyzoi18kjkcdGMHiPEJQcvWABOnmKxRtJsSpoKXcE8KJhYUOf+uHpz' +
				'lJTdD8sY8rgYkmm8gpfDLDJTHWWOZIyZQAPI3Kj2tU85QPvhWle/aMQ1zRRR6mFmkIXRwWrQg6uOMXOPkFtNuNaDArKAlPVw' +
				'7vcvrLL6rz6dD5mjqSg0oSTPqSlYclKhDATjlqq0et0XOYuCJJBffZrZptr9k3dD7uJPuD3kO8z4+1MX8e3xvpNv/OCh3vH8' +
				'mh6bP20fz7rpHvhI99t2o58uy+6+vXzr/s22vX+szy73nX7CZve2rIPvDLjviNtPXfr2zCXk7ib5GeDlvgrr+9Pl7p/4Vp9l' +
				'9ctyyIOZaOJsPumo4coBYppyA1gpVdPUlDD0bouM8MIWSLwknPvV9cqLtKSaKEeAT/G6NxULRs4Ebsp0HjWZwj+32uAsRlBW' +
				'/WwmYd3cxlQz84yUVTVZgo4FV/Mx+9zUaUl2hDNTyxSQepvPzkX7Yjzn7h/itm794+3O+su2dbHy183u/RHu29uSWtAfcIP5' +
				'vXPGxzMJVhe+RVpub6P/FnkKa8DGInkB80SxlSsfucya2Y5kgevVJIVJe2kW+lRVSMGIfLBUXKqt6SoLgORFZzEsg+VTSDwZ' +
				'vkzc44BIL6ziOaQClAZhbpbHM2YnQD4gOYVMhMSnmSEFJMCoGJADmQ1eQhExvjaBs2AhaLI5wYSMl9VbRpDMbSCq131RhlFQ' +
				'ileXkA9BrdV+6DVkSqagoBPMyZLC2IYyrdXdkBJnylc3IYzsTMmYrUFPlBLtLVjfH8GTgA95XngZFIEtZNTVr6bHE6Zz6t1s' +
				'6F11NLAhCAUgt/0XUaGofcZe5QQaQAVgmUGImdeFjwbo4erO3Ga0aeHI7NBqL4VSTvgsoZDDW3+CeH8ljtA5SXUCuv+Yu0v3' +
				'vCrDJnfh+4+PTtPy1IXd8CqQ22353bx5dJcfNm/ffp/fBv7+3N2eVo8n6ZaP96fQ3VZv4QRAmLWwpgaNZFzA4iWWoYAGoIX+' +
				'PFFtwQRmgMdrwLhQKInXtQn5pKWU2NDcGbbYkHzGAM5AMCrBllQUTAwXxODwlhbRcrTT6moGgtNeDS0qN/N4BYciUiWLt9DE' +
				'SUMPFQUktMUw1cLcV+TJP1w5QVH9hMmLcR4dUiIaL1LQvOkE1xZgElQTHPPUHHa0zAYqvnbR0kBjihl7s8/BPUtfmKRSji3E' +
				'uZDtBawNBPYl5gqIEROYkdbQlnxMgfrolqiUAzXBpEJXEKEIKMsJsW9hwfxihpRShp7FBQRau2CW6kDGda4QZKRZc/MYawwW' +
				'85EReC6+J+IxgvqlcPWR1AIv+/pBHMciX4j25gmyIDKmORIUMKScDAOlBMuNmRbjzCgkxkiZqZXV20LO6GtfScfaqw1iJdJi' +
				'VIW8YX/yvh409DMFprJvMxjiJTmKuPEaIlpobrPNUCiGa9a9KiT2EA5uGCOdtVSGXjm+BE9CuQfZNQkirXOuQkqB0ZvD3cB0' +
				'gjRQaN5bMmjhkY9XrlNshkbMSudplgi1Xj84moBb3udY2FLzTBRtljDLiCA8H8LJ/XPmluAkDjIWDOoFATL7mlkcJ+eTeSyp' +
				'1QzOp0yCGOvczGQ5Jfp8SvCC4pXP0LY4fGJvZmns/nWnr0h/CUN7XKafPly33W3f2UNN8f0Pd70F2eqGoLekz989/lWibwMu' +
				'Q7ca38LGdW2B0xhECG2Cl7iArScICVfLydms8ew2LZMNyBGzvxSP2UkFwWL3L4/u6+37u9/fPWhCoO3rY3mq2N9+s+tYP37l' +
				'+PPIXXvc5Ktsuq9D2253y3iz7YBwH7ruH+nnqfvtUjeb3X23bPXRYQyGboUH6eK7zvipoLsP3WPsHrf35srkbJ/+gjtfYl4T' +
				'C8NIZGEOjU0IS64SaelnF3LhGXvpkcN1ASWpTP251SEgBh0srP6WOZNTLD5pi5SdqjTs2yIFSKE5wM1ZC1hMFtEWhJEbYp5C' +
				'tvgBxpMtMHK2Rg5KcApaoGPo52hjKMXFmzgbqhgZl0CWkOEOWPd3wGt4p3f2Td3cl+f435zlcg/D/c78fsFt2UT7oXQ33FdP' +
				'9pvN5VMnA2+0a5+6181us05H9ORDkARzARVRclX0wlfVyCkho6d25Mg9XGum3Ar4iuXsjvJBnZt4a2ckGBGUEYq4cQgmRObw' +
				'oEBUs+QqbI60KACvhIawegOWsWaasPAVYZyTo0XkBpdAmoy8ROUWkFNzo5AKZwrEXmJh0e6PN9u9bmX7+tjebrR5jZv5fXD/' +
				'zdtHf4Svm8uye9Ll4+1hXe22u/s9vN6Mb++39gjLZsM//x/wfx84fielZAAAAABJRU5ErkJggg=='
			},
			/* bamboo  L=234.9  alpha=0.4244  sd=5.0  adj/sd=1.152 */
			bamboo: { alpha: 0.4244, img:
				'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'
			},
			/* smokeviolet  L=227.6  alpha=0.3158  sd=4.999  adj/sd=1.148 */
			smokeviolet: { alpha: 0.3158, img:
				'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'
			},
			/* tanjin  L=47.0  alpha=0.0854  sd=2.3  adj/sd=1.14 */
			tanjin: { alpha: 0.0854, img:
				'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'
			},
			/* olive  L=71.8  alpha=0.0752  sd=3.099  adj/sd=1.144 */
			olive: { alpha: 0.0752, img:
				'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAALcElEQVR42gXBIWDjuLYA0Os1GYVZy6zHpM9kVoVVy6zHkscc' +
				'mLLJsumymc+mcApT2EIPWy+LoA1lqLDesugx6TNp2D+nPvwyv7aiqv4qG/Prd/Of/27VHx9PH+Zf1Z9/lI3ZbEy30b/E/ve0' +
				'/3XY/p94rIT6lbaduv750T2mTf0vEC4w7JEoJnOgLqixv3IhqWegR6Fykt7vAUDEiXuD3ZIDk0Tom+vieqtpiiZ7xaDYhkfz' +
				'An3mmLfOBdkyr2BKdCUP+SzpJKqQPY874tskyHuqVHY/6o62r4FxyexN/5w/dm26enP17kG0L4L6kAgnM7GymjRC7wG25UZl' +
				'GXOSTQZCarMSdVzlinikn5i5iYXvfwABp56P56YEEqEtQ8mB0oHaG9tDZCE1hUlg2I28/n3gm7dGI/dBjsHhhbf84yj7BQia' +
				'V5UDqJGiZE0bJp1NVIHGMXEvg+2tj6T6n0gb2iSM9PNLDxye4DT29IKDbcx5oOCAQ1yHixrjtzF+Te5i3AngDPEUwQKtE+OE' +
				'h7iPgbQyWa+U55ln7sMhtmFy7ELRiHhtMOubqVzc0PJ3trR9uFnHdqresotiWXjCyIpLJa0UZy+8uO5+AJ20xx+ceYD4Ic0r' +
				'LflaIiEbyTUCKq3Ie63LIeJkXhMxY+nbdPx5v+aBTe+0OgYGh93oU0mrBte6cvynYYTK+OE5Y1bBvPr6V/LkYghChewwJvNM' +
				'1rwrt1yYSpPsRltJ0gXzyoIJrRSjsopRzPrmREoynupv44m13U1Jp6pXGTBnWTJBqBKPapG3gwQ57SYVUDr1z8y8vn4iSn2X' +
				'H1iALVNdKe5XGQMqW2gY3NcpSZ9Yqz+9yuUzyXyxZd4Ky1Kmad+n4yhDsL14/brsGEhVC21J8N4/BiA6hwoCBM4umgBUpkzV' +
				'2UjsJjDhOFH12k0L18LyV2BLJoo+8RpTXnecUHbWW2Kp9kgGEvYxZgG0Yb5oojhLk/ynTTG53nUhgyGypMxgNUv97x0JsTRp' +
				'HMS54Wk5zJrm7Y16KjejVeMjnLsp+F5ZJReaByEY7p73GTSnYAnW6Rr3mBMes0PW2dN5F8rVt2Qx4ZZP3xSdq0xCpmNPedfK' +
				'dcy2WE4jWARK8Fj/664KQReGW5o4VeMuEM5RWkmcmOyQrnsPev5qidc+5leTiPKxg9V/QRm7T7wWSQcKVzyMQKfQOoKYQ3Gt' +
				'n1kojxiGCyNe8LXXZ1oYEnUlpBTJCZBwnc1SFwwmw5z9jerQW3nhyRBS/JFvhYIFPtmkC5whj2w4Y19ow8IhixsDsoKcSv1X' +
				'q+Ec8kln5TF7g4JZI/Fh/rgPnrgdSbktyn8lCSwZGJutoV69W32bdrFNsf6vd1Ej8XyR6sqME8gBQ5C0T8SHw49B9AUiSAwD' +
				'lIa+V4I4z1/Z/dsAV6J2tUlZsNY0E3Wd51KeVbcSCZNEOx8QH1P8Gdekky8ZuIheJsTTrPVUxUDICvXGfwe+pM59IeOXsFmQ' +
				'rp8DapfXXTuqrbfAk8p6zUSmDibCVKZyAqTAVxGlrTv84KtMmdKIwfrjWg1BwPn7624he750Miv/obETq9s3oRG0OB0kW/zG' +
				'x2QCqw/+mEVeAzrOKSMZ5UQYVqDzzkofVh+SRGz5G3whTzMpIfiGRJJDT9Mpr+63hl/smd7dDScACw6gARV7vsb15e47YhwA' +
				'4P0OXnhjXxTlrncRzuKMBiFG/Cxqw6zU2X/gJ1yHVM3fr8HJJyUDEr9LgsB8+CE0/cSuSi1yUY4WSnEjL5qUJhCsK+KDRC19' +
				'mwyANL7sm0UtPqh0n2TyvMhWkuZN8ohcM6Saj/rjLhRu74WdhzppbJnlE2j1xK1X2JxLLxoqC6LHMBA1tnKSGj0N9oN3Gcas' +
				'I7XHIOlskNR/gd/PAomk04OjIpfr6VOO4lWWMFCdu+m2x1jRqZLSd5z4bjruLCpg1C80oKk3pBlPcD3+8/fjswlZ2Hb0ZPv9' +
				'NAUapeOoSl5SkhDYz6Bz7sb+daFIJY6PHUIJddVQH67DW6M3kFrqRSsJ2Jx2+jb83Ls2d5FnSSmQPpSrbtaGp8CoAsrJdOBQ' +
				'/06EAjmBBBdoZ/dyWSnyAK0ttBkTgkUjMFvtR7W0aTxSDoPwAXfpm1RPpv4zsEsl/h6WDAwC2M5yJ6lSuc2B0tI6mVzMHwN4' +
				'QWhQ+t2qhb1bQSKaEvfkt4gX4M03+66QowOIPRgDlq6IZuU8nRTlaO7eL4mPADZa/gSwiqa3zin7HuvfeYKCXoMmU+ZAJ0b4' +
				'K5PIk/HqXPEVI1VOkKLcgw/ZR+U6Nh/jBjMVTcKafviHPDFNXhK539KrQkOcnvZIxEQq3oTBmUmMPITkCUrDxx+RBwvjCdpz' +
				'obta5y5cTzYsfdZkvkaGDRLiZtVd1LJTm7/b1LN04CHwpHklgF+vllIoijAtma+77QKM6JH5Q+bBAIREZ52o9J7DFagkaNtA' +
				'k/3i2EjCrTufFLGdvoSYvI20/s/4mbGcucxiJmnSiZCgwN9cJRnZPctI+O5ZTySEgc5aTm24pmJW6YlOsv3wddEv/Zu6QfAY' +
				'iAK4Eu4DpO/JU/1sPpzxCWjXLHGzykyXPsmW0ZHk0jBLWEPrjob1XU4qMSXBedVY/8ivxyWXk00kV/lCmTgjhSxDIEA7CDZI' +
				'JDIVon+wpkbljsGBLwrHYLznstyunwtbW0Zk2OFs9CvPVfx6NQTc6Q0s288600VcNvN3Z+r/9fvxjhKRXCBfn3bGZplIYGNM' +
				'auIrJYQQovzehf2opp51rGGvygouQfrBuo+6yOwM0U7SY3EP1r+z5HSZyE0m3NlctV3rJgytI6otwaegKcPKzMEsaiGhrx9t' +
				'EF47ka80tdBkNixfr9gW1RZZiEwBcxIn2HoSiKAlZs9m2F9geCGiEZjqhAdGK4DpPhPrk6TL/hv24lK1jOU1zpvA10LzqGYW' +
				'1hiYXjPxEcxi1kvh86neZzpP8kz1BFve7pbEuVWChjvxGgtQA3qRw9qB0rbqu9kTrqPqkCLM9Dj1WG/DYhSYQGXX/NSB6edt' +
				'5my8U0GWOFAfSdu9AQVkvMlAaNAeQv5Apk0Yac6/jRTAje84UnjpIVKkgNT1YqRwgRSVUTACRsHPVqxUqQFQgB1iMyYcBoD6' +
				'CQgaKAbY+DkRK2dB2knTZoLxh1fpB6GuQDbjZefdPbIfZDk+71E6xJkoYqvaOjNJNaJxlLbPRNpjhV75iOSBhDGcltzKhrJZ' +
				'T4/QTdwQXCXz99f86E8kZl1vH+YNChi+iYu0FWeYGAuXSuq0pAvJTas304xyF7WHTJVfGpKTsvvGCQZTib+l0UTeAAj45hQ0' +
				'DeD7+bPiZ6f6qOLXFV6+D8MAL+l8UcgtABhEmwCQNw6GVB+w3eGoq/tog/ZzIp6Yda5gfyleBcaXzysswxNVuHMQJGlWvG/D' +
				'cFZkRX90pt7GQmXn8yaGe9uUdJDLzvLjEpEcnJr8/T+3Qz92fDnStMvMX7+kzu2dpjmU3U1P9b9tcMTlD0/UJGWuPuW09sV+' +
				'IeFYhKOn55NXS5aBLjd/3U0S4doGe0wEqXmlUdQstae3k0yKYpBs5Wy529mdKHO4fop0DQ9Ov5biSuLzsblmoi1ArmyGqcoM' +
				'Z1P/gaFzy1IuVMVVzaHVI2M/Z5RULXqEwyUA0RdNIT9kRoL59lVIH+je9jtsvEy18LQl+8spuF04Pg+tbXiw5DZkbffnIa+F' +
				'Y9ByRbNczDuZBH/jPyXsx2b7HCAdcv0fbIqL3ZTlwt96L/I6OOWPI3bqjUCrP12BtNQfb84smSUgitPQ2vdHUkK1891v0HAE' +
				'g0NErjgYDv0TtRSAR+R3cWwoxOhi8118izxRDglfziDiCR97FXmEuqigdLyYXEHQ9DIdsGAfIJwsYX5YO++0Dh34FpZ9nkh7' +
				'TfwQAhuVmVq8lvn/AdjNeKgj87CSAAAAAElFTkSuQmCC'
			},
		}
		/** 当前配色的纸纹（tile + alpha）。未知 id 回落到默认配色，保证永不 undefined。 */
		function paperTileFor(pid) {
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
			const ov = SHIKI_TOKEN_OVERRIDE[shikiPaletteId]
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
   45% 是实测最优（六套全测）：
     · 文字可读 >= 4.5:1（最差 4.69，石墨）
     · 选中区辨识 >= 1.6:1（最差 1.88，宣纸）
   50% 会让石墨掉到 4.15:1 不合格；35% 则辨识偏弱（1.61）。
   用 color-mix 而非计算好的 hex —— 六套配色与用户自定义强调色都自动适配，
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
 *   [class*='_header_']    flex, space-between, padding:10px 18px 8px 22px
 *   [class*='_language_']  color:tertiary, 等宽字, 无底色
 *   [class*='_actions_']   flex, gap:4px
 *   [class*='_action_']    24x24, transparent, hover 才出底
 *
 * 设计：语言标签只保留小号等宽浅色文字，靠字重/字距/颜色与
 *   正文区分；按钮保持官方的透明裸图标，仅补一点间距、
 *   hover 淡底和焦点环。全部走 --dsw-alias-* token，深浅自动跟随。
 * --------------------------------------------------------------- */
/* 语言标签：纯文字，无底色无描边无圆角 */
${scope} [class*='_language_'] {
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
   （见上面 720-724 的官方结构注释），但 [class*='_actions_'] 通配会误伤
   用户消息下方的 MessageIconActions 操作栏（复制等 28×28 按钮，官方自带
   transition: all）。质肤的 background/transition !important 与官方 hover
   打架 → 鼠标放上去就闪。
   代码块头部必有 [class*='_language_'] 语言标签，消息操作栏没有，
   用 :has() 把 6 条规则全部收窄到代码块头部，彻底不碰消息操作栏。
   :has() 在本文件 356 行起已大量使用，宿主支持。 */
/* 右侧按钮组：只拉开一点间距 */
${scope} [class*='_header_']:has([class*='_language_']) [class*='_actions_'] {
  gap: 6px !important;
}
/* 单个操作按钮：官方的透明裸图标，只补 hover 与焦点环 */
${scope} [class*='_header_']:has([class*='_language_']) [class*='_actions_'] [class*='_action_'] {
  border: 0 !important;
  border-radius: var(--dsw-radius-sm) !important;
  background: transparent !important;
  color: var(--dsw-alias-label-tertiary) !important;
  transition: background-color 120ms ease, color 120ms ease !important;
}
${scope} [class*='_header_']:has([class*='_language_']) [class*='_actions_'] [class*='_action_']:hover {
  background: var(--dsw-alias-interactive-bg-hover) !important;
  color: var(--dsw-alias-label-primary) !important;
}
${scope} [class*='_header_']:has([class*='_language_']) [class*='_actions_'] [class*='_action_']:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--buxu-user-accent)) !important;
  outline-offset: 2px !important;
}
@media (prefers-reduced-motion: reduce) {
  ${scope} [class*='_header_']:has([class*='_language_']) [class*='_actions_'] [class*='_action_'] {
    transition: none !important;
  }
}
/* 消息操作栏（MessageIconActions，按钮带 data-clock）不匹配上面的
   :has([class*='_language_']) 限定，因此完全不被质肤接管，交还官方
   自己的 hover / transition: all —— 这是「不闪」的根本。 */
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
  background-image: url("data:image/png;base64,${userAvatarForPalette()}") !important;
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
${scope} :is([data-chat-flow-kind='user'], [data-chat-flow-kind='steering'], [data-submission-echo], [data-pending-steering]) [class*='bubble'] {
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
  gap: 6px !important;
  height: 24px !important;
  padding: 0 8px !important;
  margin-right: 8px !important;
  border: 1px solid var(--dsw-alias-border-l2) !important;
  border-radius: 4px !important;
  background: var(--dsw-alias-interactive-bg-hover) !important;
  color: var(--dsw-alias-label-secondary) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: 0.01em !important;
  line-height: 22px !important;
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
/* 换装徽章：深色底 + 亮色 T 恤剪影 + 45 度长投影（用户参考图指定）。
   演变：12px 方块 → 14px 描边 T 恤 → 18px 结构线版 → 现在这版。
   用户 2026-11-05 给参考图：白色实心衣服、圆润 U 领、向右下的 45°
   长投影、深色背景。之前几版都在「描边 + 结构线」上使劲，方向就错了 ——
   参考图的力量来自**体块与投影**，不是线条细节。

   实现：SVG 内三层 —— 深色圆角底片、12 层同路径偏移副本叠出实心斜影、
   最上层亮色衣服剪影；SVG 根元素默认 overflow:hidden，投影越界自然裁切。
   颜色刻意固定、不随深浅主题变：这是一枚「徽章」（像 app 图标），
   两种主题下都要保持「深色底 + 亮衣服」的立体观感；若跟着主题反色，
   浅色主题下深色底片消失，长投影也就无从谈起。
   三层明度递进：底片 #262626 → 影 #0D0D0D（更深）→ 衣服 #F2F2F3（更亮）。 */
${scope} .tn-header-badge-swatch {
  width: 18px !important;
  height: 18px !important;
  flex: none !important;
  display: block !important;
  border: 0 !important;
  border-radius: 4px !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
  pointer-events: none !important;
}
${scope} .tn-header-badge-swatch [data-buxu-shirt='plate'] {
  fill: #262626 !important;
}
${scope} .tn-header-badge-swatch [data-buxu-shirt='shadow'] {
  fill: #000000 !important;
}
${scope} .tn-header-badge-swatch [data-buxu-shirt='body'] {
  fill: #F2F2F3 !important;
}
/* 悬停时底片微微提亮，给按钮一个轻微反馈，不改变剪影与投影 */
@media (hover: hover) {
  ${scope} .tn-header-badge:hover .tn-header-badge-swatch [data-buxu-shirt='plate'] {
    fill: #303030 !important;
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
   ⑤ 深浅差异不靠换混合模式，靠**目标 sd 分档**（详见 PAPER_TILES 上方注释）：
      L<40 深色取 2.3；L<120（炭金/橄榄）取 2.3~3.1；浅色取 5.0
      （对齐参考图米白纸面实测相对幅度 2.59%，这里取 2.07% 略保守）。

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
${scope} [class*='_sweep_'] * {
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
[class*='_decoration_'],
[class*='_sweep_'],
[class*='_highlight_'] {
  display: none !important;
}
/* 装饰层后代文字透明作为第二道保险（历史规则保留，与上面不冲突）。 */
[class*='_sweep_'] *,
[class*='_decoration_'] * {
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
/* ---- 推理等级强度条（2026-11-06）----
   官方 dsh-client-ui-model-selection 的模型菜单里，「推理等级」是
   role=menuitem 的 button.cell，内含 cellLabel / cellValue / cellChevron。
   用户给参考图（思考强度：渐变滑块 + 白圆点 + 快捷键），希望借鉴
   「强度可视化」但做成另一种设计、且**不要快捷键**。

   这里做成与滑块完全不同的形态：一条**细的静态渐变刻度轨**，
   位于菜单行下方，配一个按当前档位定位的小圆点；档位文本仍在右侧。
   档位是模型目录动态提供的（名称可本地化/自定义），所以不假设
   Off/Low/Medium/High，由 JS 读 cellValue 文本稳定 hash 出 0-100%
   写入 --buxu-effort-pos，CSS 据此放圆点。纯装饰性区分，不声称精确档位。
   类名用 key 通配 [class*='_cell']，不依赖 _9r0rkG_ 哈希前缀。 */
/* ---- 推理强度滑块（2026-11-06 v2，按用户四张参考图重做）----
   连续可拖的宽滑块：绿→蓝渐变填充 + 4 个均分档位刻度 +
   白色大圆点；最右端=最高档。松手时 JS 转发到官方档位按钮。
   真实 DOM 节点（不是伪元素），才能接收 pointer 拖动。
   **不做快捷键**（用户明确要求）。 */
/* 2026-11-07 二调：用户反馈「模型行 / 推理等级行 / 滑动条」三行都离得近。
   三段分别拉开：① 模型行下留白 ② 推理等级行上留白 ③ 文字行到滑块留白。 */
/* 模型行：推理等级行的紧邻前一个兄弟（:has 已在右栏规则里实证可用）。 */
[role='menuitem'][class*='_cell']:has(+ [role='menuitem'][data-buxu-effort]) {
  padding-bottom: 10px !important;
}
[role='menuitem'][data-buxu-effort] {
  position: relative !important;
  /* padding-top 拉开与上方「模型」行；padding-bottom 拉开与下方滑块。
     滑块 bottom:8px + 高 22px = 贴底 30px，故文字底到滑块顶约 56-30=26px。 */
  padding-top: 12px !important;
  padding-bottom: 56px !important;
}
[data-buxu-effort-slider] {
  position: absolute !important;
  left: 14px !important;
  right: 14px !important;
  bottom: 4px !important;
  height: 32px !important;
  display: flex !important;
  align-items: center !important;
  cursor: pointer !important;
  touch-action: none !important;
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
  bottom: -15px !important;
  color: var(--dsw-alias-state-warn-label, #FF8A30) !important;
  font-size: 10px !important;
  line-height: 14px !important;
  white-space: nowrap !important;
}
/* 轨道底（未填充部分） */
[data-buxu-effort-track] {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  /* 2026-11-07：用户要求进度条再宽些（12px → 18px）。 */
  height: 18px !important;
  border-radius: 9px !important;
  background: var(--dsw-alias-bg-layer-2) !important;
  border: 1px solid var(--dsw-alias-border-l2) !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
/* 渐变填充：宽度由 --buxu-effort-pos 驱动，JS 直接写百分比字符串。
   具体色标由「设置页 → 进度条配色」决定，由 buildCss 追加覆盖；
   这里只留默认「单色蓝阶」作为兜底，保证尚未注入时轨道也不是空白。 */
[data-buxu-effort-fill] {
  position: absolute !important;
  left: 0 !important;
  top: 0 !important;
  bottom: 0 !important;
  width: var(--buxu-effort-pos, 0%) !important;
  border-radius: 9px 0 0 9px !important;
  background: linear-gradient(90deg, #8FB6E8 0%, #6B9BE0 34%, #4A7FD0 67%, #2E5FB8 100%) !important;
  overflow: hidden !important;   /* 气泡粒子的伪元素裁切在填充区内 */
  pointer-events: none !important;
}
/* 档位刻度点：JS 按真实档位数动态生成，每个用 --buxu-tick-pos 绝对定位
   （支持任意档数，不再写死 4 个 / space-between）。 */
[data-buxu-effort-ticks] {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  top: 0 !important;
  bottom: 0 !important;
  pointer-events: none !important;
}
[data-buxu-effort-tick] {
  position: absolute !important;
  top: 50% !important;
  left: var(--buxu-tick-pos, 50%) !important;
  transform: translate(-50%, -50%) !important;
  width: 4px !important;
  height: 4px !important;
  border-radius: 50% !important;
  background: var(--dsw-alias-label-tertiary) !important;
  opacity: 0.55 !important;
}
[data-buxu-effort-tick][data-on='true'] {
  background: var(--buxu-effort-on-fg, #FFFFFF) !important;
  opacity: 0.95 !important;
}
/* 档位指示圆点（knob）
   2026-12-05 修复：原来 knob 与激活刻度都硬编码 #FFFFFF / #fff，
   实测 8 套渐变里 7 套低于非文字元素的 3:1 下限（最差石墨灰 1.59:1 ——
   灰底白点基本看不见，而石墨灰正是默认推荐档）。
   现在：
     · 激活刻度用 --buxu-effort-on-fg（由 effortGradientCss 按当前渐变的
       最差色标算出，见那里的 pickOnFg）；
     · knob 靠**形状与描边**而不是颜色区分 —— 2px 深色描边 + 阴影，
       在任何渐变与轨道底上都自带边界，不再依赖对比度。
     · knob 填充改用 --buxu-effort-on-fg，同样按最差色标选黑/白。 */
[data-buxu-effort-knob] {
  position: absolute !important;
  top: 50% !important;
  left: var(--buxu-effort-pos, 0%) !important;
  transform: translate(-50%, -50%) !important;
  width: 20px !important;
  height: 20px !important;
  border-radius: 50% !important;
  background: var(--buxu-effort-on-fg, #FFFFFF) !important;
  /* 描边用半透明黑：浅色渐变上足够深，深色渐变上也不会变成一圈亮线 */
  border: 2px solid rgba(0, 0, 0, 0.42) !important;
  box-sizing: border-box !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.16) !important;
  pointer-events: none !important;
  z-index: 1 !important;
}
@media (hover: hover) {
  [data-buxu-effort-slider]:hover [data-buxu-effort-knob] {
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35), 0 0 0 4px rgba(255, 255, 255, 0.12) !important;
  }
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
${scope} [class*='_remove_']:has(> svg) {
  background: color-mix(in srgb, ${p.bgBase} 72%, transparent) !important;
  color: ${p.text} !important;
  border-radius: 50% !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, .35) !important;
}
${scope} [aria-label*='删除']:has(> svg):hover,
${scope} [aria-label*='移除']:has(> svg):hover,
${scope} [aria-label*='Remove']:has(> svg):hover,
${scope} [aria-label*='remove']:has(> svg):hover,
${scope} [class*='_remove_']:has(> svg):hover {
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
}
/* 2026-11-07 v6：进度条从「section 贴底」移到「header 行下方的独立留白区」。
   用户真机反馈：贴底时收起态压在胶囊下沿、展开态压在任务列表最后一行下面。
   做法：给 button 底部留出 10px 空间（见下方 padding: 6px 12px 10px），
   用两层 background-image 画在这段留白里，与上方胶囊文字、下方任务列表分开。
   ① 上层完成段 --buxu-todo-fill 定宽、跟随用户强调色 ② 下层全宽淡灰轨道（p.select）。
   background 相对 padding-box，left bottom 即从内容区左缘贴底，天然带 12px 内边距。
   仍是纯背景层、零绝对定位、零 DOM 改动，不会被 overflow:hidden 裁文字。 */
${scope} [data-testid='todo-panel'] button {
  /* 2026-11-09：进度条完成段跟随用户强调色（一贯偏好，纠正上一轮"去发光"的扩大化）；
     轨道保持 p.select 淡灰、条高 3px、百分比文字保持中性灰（不发光）。 */
  background-image:
    linear-gradient(var(--buxu-user-accent), var(--buxu-user-accent)),
    linear-gradient(${p.select}, ${p.select}) !important;
  background-repeat: no-repeat, no-repeat !important;
  background-size: var(--buxu-todo-fill, 0%) 3px, 100% 3px !important;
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
   ::after 显示 JS 写入的百分比（data-buxu-todo-label），把进度语义显性化。 */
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

/* ---- 2026-11-23 修复「推荐」标签看不见（八套配色全中）----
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
			return css + effortGradientCss() + menuHoverCss() + reloadBtnHoverCss() + glassCss(p, dark, baseAccent) + typographyCss()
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

		/**
		 * 推理条上「压在渐变里的前景色」（激活刻度 + knob 填充）。
		 *
		 * 2026-12-05：原来硬编码 #FFFFFF / #fff，实测 8 套渐变里 7 套低于
		 * 非文字元素的 3:1 下限（最差石墨灰 1.59:1 —— 灰底白点基本看不见）。
		 * 现在按**当前渐变的全部色标**逐个算黑/白对比度，取「最差色标下
		 * 仍然更好」的那个前景，保证 knob 无论滑到哪一档都可辨。
		 *
		 * **诚实说明残留限制**：4 套渐变即使取到最优前景仍低于 3:1 ——
		 *   blueramp 2.97 / graphite 2.09 / crimson 2.42 / walnut 2.82
		 * 原因是这些渐变自身的明度跨度过大（浅端与深端都存在），
		 * 任何单一前景色都无法同时压住两端。这不是 pickOnFg 能解决的，
		 * 要彻底过线得改渐变色标本身（缩小明度跨度）。
		 * knob 因此额外加了 2px 深色描边 —— 靠**形状**而不是颜色区分，
		 * 见 [data-buxu-effort-knob] 那段注释。
		 *
		 * @param {string} stops activeCssStops() 的产物，形如
		 *   "#8FB6E8 0%, #6B9BE0 34%, #4A7FD0 67%, #2E5FB8 100%"
		 * @returns {string} '#161616' 或 '#FFFFFF'
		 */
		function pickOnFg(stops) {
			const colors = String(stops || '').match(/#[0-9a-fA-F]{6}/g) || []
			if (!colors.length) return '#FFFFFF'
			const relLum = (hex) => {
				const n = parseInt(hex.slice(1), 16)
				const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
					const c = v / 255
					return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
				})
				return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
			}
			/* 对每个色标算「白字对比度 - 黑字对比度」，取最保守（最小）的那个差值：
			   若连最差色标上白字都占优，才用白；否则一律用黑。 */
			let minAdvantage = Infinity
			for (const hex of colors) {
				const L = relLum(hex)
				const white = 1.05 / (L + 0.05)
				const dark = (L + 0.05) / 0.058
				minAdvantage = Math.min(minAdvantage, white - dark)
			}
			return minAdvantage > 0 ? '#FFFFFF' : '#161616'
		}

		/** 推理等级进度条渐变 CSS（按设置生成，由 buildCss 追加到同一个 style 节点）。
		    配色由 effortGradient 决定；材质与刻度由**独立开关** effortParticles 决定，
		    任意配色都能叠加（不再绑在某套方案上）。
		    动画只用 CSS 伪元素 / @keyframes，不新建 DOM 节点、不触发 MutationObserver。

		    **2026-12-08 重做：粒子 → 静态材质 + 舱壁刻度。**
		    为什么不再用粒子动画（实测确认，不是推测）：
		      1. 本机 Windows「动画效果」关闭（SPI_GETCLIENTAREAANIMATION=False，
		         HKCU MinAnimate=0），Chromium 因此判定 prefers-reduced-motion=reduce，
		         命中本函数原有的兜底，animation-name 实测为 none、duration 为 0s。
		         粒子于是冻结成 46/54/60/72px 的机械点阵 —— 静止那一帧并不好看。
		      2. 更根本的是**语义错位**：这条条显示的是「用户设定给模型的推理档位」，
		         不是推理进度，没有任何「正在流动」的状态需要动效去表达。
		      3. 粒子走 background-position，属重绘型动画，每帧重新光栅化，
		         进不了 GPU 合成层。
		    所以改成：**静止的那一帧本身就是完整设计，不依赖任何动画。**
		      · 管内镜面高光（顶 1px 亮线 + 底 1px 暗线）给 18px 的管子体积感；
		      · 轨道内阴影让它「陷」进槽里；
		      · 刻度从 4px 白点改成 1px 贯通舱壁 —— 当前档位那道点亮。
		    顺带修掉一个真实缺陷：**激活刻度在静止时被 knob 完全遮住**。
		      posForIndex() 给 knob 的位置与 refreshTicks() 给刻度的位置算的是同一个数，
		      knob 半径 10px、刻度半径 2px、圆心重合，且 knob 是 slider 的最后一个子节点，
		      绘制在上 —— 那个 data-on 高亮在静止态从来没有真正可见过。
		      这里把激活刻度加粗到 2px，至少让它「不在 knob 正下方」时（拖动吸附过程中
		      knob 连续跟随、刻度按档位吸附，两者会错开）能被看见。
		      诚实说明：静止时光靠加宽解决不了遮挡，要彻底解决得偏移刻度或在 knob 上
		      叠反向对比标记，但那会改动既有视觉口径，留待单独决策。
		    几何（18px 轨道 / 9px 圆角 / knob 20px）与既有口径一致，未改动。 */
		function effortGradientCss() {
			const s = settingsValue()
			const g = effectiveEffort(s)
			const stops = activeCssStops(g, s)
			/* 2026-12-05：把「压在渐变里的前景色」写成变量，供激活刻度与 knob 消费
			   （原来两处硬编码白色，7/8 套渐变低于 3:1）。 */
			const onFg = pickOnFg(stops)
			/* knob 中心「压在档位刻度上」那道标记的颜色。
			   必须与 knob 填充（= onFg）相反，而不是与主题深浅相反：
			   onFg 是按**渐变亮度**算的（pickOnFg），与主题无关 ——
			   深色主题下渐变仍可能偏亮、knob 因此仍是深色。
			   onFg 为浅色时标记取深，反之取浅。对比度按 4.5:1 量级给足。 */
			const knobMark = (onFg === '#FFFFFF') ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.78)'
			let css = '\n/* ---- 推理等级进度条配色：' + g.label + ' ---- */\n' +
				'[data-buxu-effort-fill] {\n' +
				'  background: linear-gradient(90deg, ' + stops + ') !important;\n' +
				'}\n' +
				'[data-buxu-effort-slider] {\n' +
				'  --buxu-effort-on-fg: ' + onFg + ';\n' +
				'  --buxu-effort-knob-mark: ' + knobMark + ';\n' +
				'}\n'
			if (s.effortParticles === true) {
				css += [
					'/* 推理条材质：纯静态，无任何动画，系统减动开关对它零影响。',
					'   管内镜面高光给 18px 的管子一点厚度，不冲淡渐变末端（不用径向白光，',
					'   那会把「越高越燃」最深的那一段洗成浅粉）。 */',
					'[data-buxu-effort-fill] {',
					'  box-shadow: inset 0 1px 0 rgba(255,255,255,.55), inset 0 -1px 0 rgba(0,0,0,.20) !important;',
					'}',
					'[data-buxu-effort-fill]::after {',
					'  content: ""; position: absolute; inset: 0; pointer-events: none;',
					'  background: linear-gradient(180deg,',
					'    rgba(255,255,255,.42) 0%,',
					'    rgba(255,255,255,.10) 42%,',
					'    rgba(255,255,255,0) 62%) !important;',
					'}',
					'[data-buxu-effort-track] {',
					'  box-shadow: inset 0 1px 2px rgba(0,0,0,.10) !important;',
					'}',
					'/* 刻度：1px 贯通舱壁，读作「第几档」而不是装饰噪点。',
					'   激活档位加粗到 2px。',
					'',
					'   **2026-12-08 修遮挡（原实现的两个真实缺陷）：**',
					'   缺陷 A —— 刻度颜色写死 rgba(0,0,0,.22)：浅色底上勉强可见，',
					'     深色主题（藏青 / 栗木 / 曜黑等）下黑线压在深底上几乎不可见。',
					'     改为跟随主题：浅色用 22% 黑，深色用 24% 白。',
					'     用 body[data-ds-dark-theme] 作用域前缀而不是 JS 判深浅 ——',
					'     与本文件 glassCss 同一惯例，主题切换时立即重算，不会写错。',
					'   缺陷 B —— 激活档位的舱壁与 knob 圆心重合（posForIndex 与',
					'     refreshTicks 算的是同一个数），knob 半径 10px、刻度半径 1px，',
					'     静止时恒被遮住，那个 data-on 高亮从来没真正可见过。',
					'     单纯加宽解决不了（无论多宽都在 knob 的 20px 直径内）。',
					'     **修法：不去移动刻度，而是让 knob 自己表达「正压在刻度上」**',
					'     —— 在 knob 中心画一道与所在档位严格对齐的细线，',
					'     颜色取 knob 填充的反向（--buxu-effort-knob-mark），',
					'     深底浅线 / 浅底深线，任何渐变上都可辨。',
					'     这比「把刻度偏移出 knob」更正确 —— 偏移会让视觉位置与真实档位不一致，',
					'     而 knob 本身就停在该档位的坐标上，画在中心是精确的。 */',
					'[data-buxu-effort-tick] {',
					'  width: 1px !important; height: 100% !important; border-radius: 0 !important;',
					'  opacity: 1 !important; background: rgba(0,0,0,.22) !important;',
					'  top: 0 !important; transform: translateX(-50%) !important;',
					'}',
					'body[data-ds-dark-theme] [data-buxu-effort-tick] {',
					'  background: rgba(255,255,255,.24) !important;',
					'}',
					'[data-buxu-effort-tick][data-on="true"] {',
					'  width: 2px !important; background: var(--buxu-effort-on-fg, #FFFFFF) !important;',
					'  opacity: 1 !important;',
					'}',
					'/* knob 几何保持既定 20px 不变，只补一层内部高光与管道呼应；',
					'   ::after 是「正压在档位刻度上」的标记，见上方缺陷 B 的说明。',
					'   注意 knob 需要 position:relative 才能让 ::after 以它定位 ——',
					'   knob 原本就是 absolute，已构成包含块，无需改动。 */',
					'[data-buxu-effort-knob] {',
					'  box-shadow: 0 1px 4px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.16),',
					'    inset 0 1px 0 rgba(255,255,255,.22) !important;',
					'}',
					'[data-buxu-effort-knob]::after {',
					'  content: ""; position: absolute; left: 50%; top: 3px; bottom: 3px;',
					'  width: 2px; transform: translateX(-50%); border-radius: 1px;',
					'  background: var(--buxu-effort-knob-mark) !important;',
					'  pointer-events: none;',
					'}',
					'/* 标记色必须与 knob 的**填充色**相反，而不是与主题深浅相反 ——',
					'   knob 填充走 --buxu-effort-on-fg（由 pickOnFg 按渐变亮度算出，',
					'   与主题无关：深色主题下渐变仍可能偏亮、knob 仍是深色）。',
					'   所以这里由 JS 直接按 onFg 决定，见函数开头的 knobMark 计算。 */',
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
		 * 2026-12-05：补上 avatarRing / avatarShape / contractGuard 三个字段。
		 *   原来指纹不含它们，而 applyThemeTokens 在指纹命中时**提前 return**，
		 *   跳过 applyColorMode / 写 data-buxu-glass / applyAvatarOverrides('user') /
		 *   写 data-dsh-theme-buxu-avatars / 写 data-buxu-avatar-ring /
		 *   syncSidebarWidth / syncCenterRight。
		 *   实测（把指纹函数抽出执行）：只改 avatarRing / avatarShape / contractGuard
		 *   时指纹**不变** → 开关点了没反应；改 avatarRadius / glassEffect 则正常重绘。
		 *   avatarRing 与 avatarShape 现在真的会改 CSS 产物与头像图，必须进指纹。
		 *   contractGuard 虽已随降级机制删除，但保留在指纹里无害且能触发一次重绘。
		 */
		function themeInputSignature(cfg, chosen, colors, dark) {
			/* 取所有会影响 buildCss 产物或 applyThemeTokens 副作用的字段 */
			const parts = [
				chosen.id, dark ? 'D' : 'L',
				colors.accent, colors.bgBase, colors.bg1, colors.bg2, colors.bg3,
				colors.sidebar, colors.composer, colors.bubble, colors.right,
				colors.select, colors.hover, colors.text, colors.text2, colors.text3,
				colors.caption, colors.dimmed, colors.project, colors.card,
				colors.border, colors.cardBorder, colors.warn, colors.hairline, colors.panelEdge,
				cfg.glassEffect, cfg.typography, cfg.effortGradient, cfg.effortUserSet,
				cfg.effortParticles, cfg.accentUserSet, cfg.tone,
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
			/* 2026-11-18：切配色后必须刷新头像的行内图。
			   applyAvatarOverrides 写的是行内 !important，会压过样式表；
			   而它只在「插件加载」和「新头像节点插入」时跑。切配色只重建 CSS、
			   不重插节点 → 节点上留着旧配色的头像 → 表现为「换皮肤头像不变色」。
			   2026-11-23 性能修复：指纹改为内容哈希后，只刷 user 头像即可 ——
			   user 头像随配色变（内容变→指纹变→必重写）；
			   assistant 头像是单一常量，内容不变→指纹不变→整个跳过，
			   省掉「每轮 AI 回复 × 一次 5.6KB 图片解码」。
			   注意：显式 setProperty 是 2026-11-12 的刻意设计（不依赖
			   removeProperty 的隐式层叠），本次是补调用时机，不是改回落策略。 */
			try { applyAvatarOverrides('user') } catch (e) { /* 忽略 */ }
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
		   设置页组件 BuxuSettingsPage / PalettePreview / ChoiceCard 等都是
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
		/** 取当前配色对应的「我」头像 base64（2026-12-10 起只有人形一种形态）。 */
		function userAvatarForPalette() {
					const map = AVATAR_PERSON_BY_PALETTE
					return map[currentPaletteId()] || map[DEFAULT_PALETTE_ID]
				}
				
		const AVATAR_PERSON_BY_PALETTE = {
			slate2: AVATAR_SUN_SLATE2,
			cangqing: AVATAR_SUN_CANGQING,
			cloud2: AVATAR_SUN_CLOUD2,
			ricepaper: AVATAR_SUN_RICEPAPER,
lavender: AVATAR_SUN_LAVENDER,
			rose: AVATAR_SUN_ROSE,
			sage: AVATAR_SUN_SAGE,
			milktea: AVATAR_SUN_MILKTEA,
			mist: AVATAR_SUN_MIST,
			nightviolet: AVATAR_SUN_NIGHTVIOLET,
			scarletnight: AVATAR_SUN_SCARLETNIGHT,
			mossnight: AVATAR_SUN_MOSSNIGHT,
			lotus: AVATAR_SUN_LOTUS,
			apricot: AVATAR_SUN_APRICOT,
			bamboo: AVATAR_SUN_BAMBOO,
			smokeviolet: AVATAR_SUN_SMOKEVIOLET,
			tanjin: AVATAR_SUN_TANJIN,
			olive: AVATAR_SUN_OLIVE,
		}
		function builtinAvatar(kind) {
			return kind === 'assistant' ? BUILTIN_AVATAR_ASSISTANT : userAvatarForPalette()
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
			   但粒度错了 —— 连**不随配色变**的助手头像也被全量重写，
			   每次切皮肤等于「节点数 × 5.6KB」的图片解码。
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
								   那是**官方品牌蓝**，不跟随用户配色 —— 六套配色下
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

		function currentLabel() {
			const p = currentPalette()
			return (p.label && (p.label.zh || p.label.en)) || '质肤'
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
		 *
		 * PREVIEW_W/H 也在本模块更靠后处声明（设置页缩略图共用），
		 * 这里不引用它，避免 const 的 TDZ 报错 —— 数值保持一致即可。
		 */
		const POP = {
			CARD_W: 132,       // 单卡宽度：色块方案不再受缩略图 152px 原生尺寸约束，收窄到 132
			CARD_H: 108,       // 色块 46 + 文案区 ~50 + 上下 padding 12
			GAP: 10,           // 卡片间距（同时充当分隔线留白）
			PAD: 12,           // 列表内边距
			HEAD_H: 41,        // 标题栏高度
			MIN_COLS: 2,
			/* 2026-12-14：色块方案卡片变窄变矮，列数上限 4 → 6。
			   16 套配色 6 列只需 3 行（原 4 列要 4 行），整块高度从约 620px
			   降到约 430px，一屏基本能看全，符合「整洁」的诉求。
			   6 列 × 132 + 5 × 10 + 2 × 12 = 866px，1280 窗口的 60% = 768
			   —— 放不下，所以下面 MAX_PANEL_RATIO 同步放宽到 0.72。 */
			MAX_COLS: 6,
			MAX_PANEL_RATIO: 0.72
		}
		/* POP_THUMB_W/H/SCALE 已于 2026-12-14 删除 —— 色块方案不再缩放缩略图。
		   设置页仍用 PalettePreview（那里卡片较大、看完整界面有意义），
		   它有自己的 PREVIEW_W/H，不受影响。 */

		/**
		 * 配色色块（2026-12-14 重做：缩略图 → 纯色块）。
		 *
		 * 用户反馈「这些能否改成色块的方式，感觉会更干净、直观、整洁」。
		 * 原方案是每张卡拉一张完整界面缩略图（PalettePreview 画的 SVG 线框），
		 * 16 套并排时每张都有侧栏/正文/输入卡的细小线条 —— 信息量大但**噪音也大**，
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
			const h = size === 'compact' ? 46 : 62
			return h2('div', {
				'data-buxu-swatch': id,
				'aria-hidden': 'true',
				className: 'buxu-swatch',
				style: {
					position: 'relative', display: 'block', width: '100%', height: h + 'px',
					borderRadius: '6px', overflow: 'hidden',
					background: bg,
					border: '1px solid ' + (active ? 'var(--buxu-user-accent)' : 'var(--buxu-pop-divider)'),
					boxShadow: active ? '0 0 0 2px color-mix(in srgb, var(--buxu-user-accent) 30%, transparent)' : 'none',
					boxSizing: 'border-box'
				}
			},
				/* accent 色块：**右下半三角**，从左上角方向斜切下来，占整卡约 50%。
				   第一版写 polygon(38% 100%, 100% 22%, 100% 100%) ——
				   那个三角形在任何尺寸下都只有约 20% 面积，强调色被压得太小，
				   实测预览里 16 张卡仍以大块底色为主，没解决「不够直观」。
				   现在取对角线 (0,0)→(100%,100%) 的右下侧：
				   polygon(100% 0, 100% 100%, 0 100%) = 标准半三角（50% 面积）。
				   再各外推一点（100% 0 → 105% -8%）让斜边略微越过角点，
				   在圆角处不会露出底色缺口。 */
				h2('span', {
					style: {
						position: 'absolute', inset: '0',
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
					width: '100%', height: POP.CARD_H + 'px', boxSizing: 'border-box',
					padding: '6px', borderRadius: '7px', cursor: 'pointer', overflow: 'hidden',
					border: (active ? '2px solid var(--buxu-user-accent)'
						: '1px solid var(--buxu-pop-divider)'),
					background: active ? 'var(--buxu-pop-row-active)' : 'var(--buxu-pop-surface)',
					color: 'var(--dsw-alias-label-primary)', font: 'inherit', textAlign: 'left'
				}
			},
				h2(PaletteSwatch, { id, active, colors, size: 'compact' }),
				/* 文案区：名称 + 深浅·布局 */
				h2('div', {
					style: {
						flex: '1', minWidth: '0', minHeight: '0', display: 'flex', flexDirection: 'column',
						justifyContent: 'center', gap: '1px', padding: '0 3px'
					}
				},
					h2('span', {
						style: {
							fontSize: '12px', fontWeight: active ? 600 : 500, lineHeight: '15px',
							whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
						}
					}, (p.label && (p.label.zh || p.label.en)) || id),
					h2('span', {
						style: {
							fontSize: '10px', lineHeight: '13px', color: 'var(--dsw-alias-label-tertiary)',
							whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
						}
					}, (p.scheme === 'dark' ? '深色' : '浅色') + ' · ' +
						(p.layout === 'plain' ? '原生布局' : '精修布局'))
				),
				/* 选中勾：浮在右上角 */
				active ? h2('span', {
					style: {
						position: 'absolute', top: '8px', right: '8px',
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
			/* 2026-12-07：按深浅分两组，各带组标题。paletteOrder() 已保证
			   浅色在前、深色在后，组内按色相排序。 */
			const lightIds = ids.filter((id) => PALETTES[id] && PALETTES[id].scheme !== 'dark')
			const darkIds = ids.filter((id) => PALETTES[id] && PALETTES[id].scheme === 'dark')
			const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280
			const vh = (typeof window !== 'undefined' && window.innerHeight) || 820
			/* 列数：取「可用宽度能放下几列」与「皮肤数量」的较小值。
			   **2026-11-16 修复「2 个皮肤占 3 格」**：原先只按可用宽度算，
			   再夹到 MIN_COLS..MAX_COLS，与 ids.length 无关 ——
			   于是只有两套皮肤时也算出 3 列，右侧空出一格难看。
			   现在先按数量封顶（不超过 ids.length），再保证至少 1 列。
			   **2026-12-07**：MAX_COLS 3 → 4，让 4 套配色一横排排完。
			   竖排 4 列需 662px，0.6×1280=768 足够，无需放宽可用宽上限。
			   可用宽同时受两件事约束：
			     ① 徽标右缘（弹窗右对齐，不能越过窗口右边界）
			     ② 视口宽度的 60%
			   取两者较小值，再减去安全边距与内边距。
			   1280 宽 → 736 足够 4 列；1024 宽 → 582 只够 3 列，自动降列。 */
			const rightEdge = anchorRect ? anchorRect.right : vw
			const avail = Math.max(0, Math.min(rightEdge, vw * POP.MAX_PANEL_RATIO) - 8 - 2 * POP.PAD)
			let cols = Math.floor((avail + POP.GAP) / (POP.CARD_W + POP.GAP))
			const minCols = vw < 360 ? 1 : POP.MIN_COLS
			/* 数量上限优先于 MIN_COLS：只有 1 套皮肤时不该硬撑成 2 列。 */
			const byCount = Math.max(1, Math.min(ids.length, POP.MAX_COLS))
			if (cols < minCols) cols = minCols
			if (cols > POP.MAX_COLS) cols = POP.MAX_COLS
			if (cols > byCount) cols = byCount
			if (cols < 1) cols = 1
			/* 2026-12-07：组标题各占一行（浅色 / 深色），算高度时要计入。
			   只在对应组非空时才加标题行，避免空组留白。 */
			const GROUP_LABEL_H = 24
			const labelRows = (lightIds.length > 0 ? 1 : 0) + (darkIds.length > 0 ? 1 : 0)
			const rows = Math.ceil(ids.length / cols)
			const W = cols * POP.CARD_W + (cols - 1) * POP.GAP + 2 * POP.PAD
			let H = POP.HEAD_H + rows * POP.CARD_H + (rows - 1) * POP.GAP + 2 * POP.PAD
				+ labelRows * GROUP_LABEL_H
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
						display: 'grid',
						gridTemplateColumns: 'repeat(' + cols + ', ' + POP.CARD_W + 'px)',
						gap: POP.GAP + 'px', padding: POP.PAD + 'px',
						justifyContent: 'center', alignContent: 'start'
					}
				},
					[].concat(
						/* 浅色组标题 + 卡片 */
						[h2('div', {
							key: 'grp-light',
							style: {
								gridColumn: '1 / -1', fontSize: '11px', fontWeight: 600,
								color: 'var(--dsw-alias-label-tertiary)',
								padding: '2px 0 0'
							}
						}, '浅色（' + lightIds.length + '）')],
						lightIds.map((id) => h2(PaletteOptionMemo, {
							key: id, id, active: activeId === id,
							colors: resolvePaletteColors(id, s),
							layout: PALETTES[id].layout,
							onPick: palettePickHandler(id)
						})),
						/* 深色组标题 + 卡片 */
						[h2('div', {
							key: 'grp-dark',
							style: {
								gridColumn: '1 / -1', fontSize: '11px', fontWeight: 600,
								color: 'var(--dsw-alias-label-tertiary)',
								padding: '6px 0 0'
							}
						}, '深色（' + darkIds.length + '）')],
						darkIds.map((id) => h2(PaletteOptionMemo, {
							key: id, id, active: activeId === id,
							colors: resolvePaletteColors(id, s),
							layout: PALETTES[id].layout,
							onPick: palettePickHandler(id)
						}))
					)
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
			/* 衣服剪影按参考图固定亮色，不再随配色变：
			   深色底片 + 亮衣服 + 长投影的立体关系必须稳定，
			   反色后浅色主题下投影就无从谈起。 */
			const SHIRT_PATH = 'M8.6 3.4 Q9.2 3.1 9.9 3.35 Q12 5.0 14.1 3.35 Q14.8 3.1 15.4 3.4 ' +
				'L20.9 6.1 Q21.5 6.4 21.2 7.0 L18.8 11.0 Q18.5 11.5 17.95 11.2 L16.3 10.3 ' +
				'L16.3 19.6 Q16.3 20.8 15.1 20.8 L8.9 20.8 Q7.7 20.8 7.7 19.6 L7.7 10.3 ' +
				'L6.05 11.2 Q5.5 11.5 5.2 11.0 L2.8 7.0 Q2.5 6.4 3.1 6.1 Z'
			/* 45° 长投影：沿 (0.42, 0.42) 每格平移，12 层叠出实心斜影。
			   总长约 5 网格，与参考图里「向右下拖出一条长影」一致。 */
			const SHIRT_SHADOWS = []
			for (let k = 16; k >= 1; k--) {
				const o = (k * 0.62).toFixed(2)
				SHIRT_SHADOWS.push(h2('path', {
					'data-buxu-shirt': 'shadow',
					d: SHIRT_PATH,
					transform: 'translate(' + o + ' ' + o + ')',
					fill: 'none'
				}))
			}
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
				/* 参考图版（2026-11-05 第八版）：深色底 + 45° 长投影 + 实心亮衣服。
				   三层顺序：底片 → 12 层偏移副本（叠成斜向长影）→ 顶层亮剪影。
				   SVG 根 overflow:hidden（CSS 给）让投影越界自然裁切，
				   像参考图里投影被圆形容器截断那样收住。 */
				h2('svg', {
					className: 'tn-header-badge-swatch',
					viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true'
				},
					h2('rect', {
						'data-buxu-shirt': 'plate',
						x: '0', y: '0', width: '24', height: '24', rx: '4', fill: 'none'
					}),
					/* 衣服整体缩到 82% 并居中，给右下的长投影留出画布空间 */
					h2('g', { transform: 'translate(2.2 1.4) scale(0.82)' },
						SHIRT_SHADOWS,
						h2('path', {
							'data-buxu-shirt': 'body',
							d: SHIRT_PATH,
							fill: 'none'
						})
					)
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
			const VISUAL = ['palette', 'accent', 'effortGradient', 'glassEffect', 'tone']
			const hit = VISUAL.filter((k) => Object.prototype.hasOwnProperty.call(kv, k))
			if (!hit.length) return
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
		function resolvePaletteColors(id, st) {
			const pal = PALETTES[id]
			if (!pal) return {}
			const cfg = st || settingsValue()
			const key = id + '|' + (cfg && cfg.tone || '') + '|' + (cfg && cfg.accent || '') +
				'|' + (cfg && cfg.accentUserSet ? 1 : 0)
			const hit = _paletteColorCache.get(key)
			if (hit) return hit
			const base = pal.accent
				? Object.assign({}, pal.colors, { accent: pal.accent })
				: pal.colors
			const out = colorize(base, cfg)
			_paletteColorCache.set(key, out)
			return out
		}


		/* ================================================================
		 * 设置页 UI（2026-11-05）
		 *
		 * 两大类可选项都带**缩略图**，让用户「看到再选」而不是猜：
		 *   · 配色方案：每套色板一张 SVG 线框图（用该色板的真实颜色画）
		 *   · 深浅模式：跟随系统 / 深色 / 浅色，每项用当前色板的对应 scheme 预览
		 *
		 * 缩略图为什么用 SVG 而不是图片文件：
		 *   桌面端插件读不到外部资源（require.asset 返回原串、
		 *   /plugins/.../assets/ 路由 404，均已实测），
		 *   而 SVG 线框图是代码画的，零资源依赖、改色板即改预览。
		 * 参考官方 skin 系统的 preview/*.svg 做法（同一套几何比例）。
		 * ================================================================ */

		const PREVIEW_W = 152
		const PREVIEW_H = 96

		/**
		 * 画一张**完整真实页面**缩略图（2026-11-06 重做）。
		 *
		 * 用户要求：不要抽象线框，要像一张缩放后的真实窗口截图：
		 *   · 顶栏（logo + 会话标题 + 右侧工具）
		 *   · 左侧栏有真实数据：logo 行、新会话按钮、工作区分组、
		 *     多条会话列表（图标 + 标题 + 时间）、底部用户行
		 *   · 主内容区 = 新建会话初始页（居中欢迎标题 + 说明 + 输入卡）
		 *   · **不画右侧栏、不留右侧空白**，主区一直铺到右边缘
		 *   · 全部用该色板的真实颜色；full/plain 布局差异也体现
		 *
		 * 2026-12-10 布局重排：第三个参数 responsive 为真时，SVG 改为
		 * width:100% + height:auto + aspect-ratio 锁 152:96，随容器等比缩放。
		 * 原来写死 width:152 height:96，放进 grid 后列宽大于 152 会在卡片
		 * 右侧留一块空白（栅格对齐了、卡片内部却没对齐）。
		 * 不传时保持原行为（快捷弹窗那边是固定尺寸纵向排列，不能动）。
		 *
		 * @param {object} colors 色板 colors
		 * @param {string} layout 'full' | 'plain'
		 * @param {boolean} responsive 是否随容器宽度拉伸
		 */
		function PalettePreview(colors, layout, responsive) {
			const c = colors || {}
			const plain = layout === 'plain'
			const col = (k, fb) => c[k] || fb
			/* 内部用 480x300 坐标系画，靠 viewBox 等比缩到 152x96 */
			const W = 480, H = 300
			const SIDE = 132          // 左侧栏宽
			const TOP = 28            // 顶栏高
			const rect = (x, y, w, h, fill, extra) =>
				h2('rect', Object.assign({ x, y, width: w, height: h, fill }, extra || {}))
			const line = (x, y, w, h, fill, extra) => rect(x, y, w, h, fill, Object.assign({ rx: 3 }, extra || {}))
			const dot = (cx, cy, r0, fill) => h2('circle', { cx, cy, r: r0, fill })
			const edge = col('panelEdge', '#3A3A3A')
			const border = col('cardBorder', '#414141')
			const txt = col('text', '#D4D4D4')
			const txt2 = col('text2', '#B4B4B4')
			const txt3 = col('text3', '#939393')
			const proj = col('project', '#A0A0A0')
			const sel = col('select', '#414141')
			const hover = col('hover', '#333333')
			const accent = col('accent', '#68798C')

			/* ---- 会话列表行（有数据的左侧栏）---- */
			const listRows = []
			const rowDefs = [
				{ y: 96, active: true, w1: 70, w2: 30 },
				{ y: 122, active: false, w1: 58, w2: 24 },
				{ y: 148, active: false, w1: 76, w2: 30 },
				{ y: 174, active: false, w1: 52, w2: 26 },
				{ y: 200, active: false, w1: 66, w2: 22 },
				{ y: 226, active: false, w1: 60, w2: 28 }
			]
			for (const d of rowDefs) {
				listRows.push(
					/* 行底（选中行用 select 色） */
					rect(10, d.y - 3, SIDE - 20, 22,
						d.active ? sel : 'transparent', { rx: 4 }),
					/* 行首小图标（会话菱形/文件） */
					rect(16, d.y + 3, 7, 7, d.active ? accent : txt3, { rx: 1.5, transform: 'rotate(45 19.5 ' + (d.y + 6.5) + ')' }),
					/* 主标题 */
					line(28, d.y, d.w1, 6, d.active ? txt : txt2, { rx: 3 }),
					/* 右侧时间 */
					line(SIDE - 12 - d.w2, d.y + 9, d.w2, 4, txt3, { rx: 2 }),
					/* 副标题 */
					line(28, d.y + 9, d.w1 - 14, 4, txt3, { rx: 2 })
				)
			}

			/* ---- 主内容区：新建会话初始页（铺满到右边，无右栏）---- */
			const mainX = SIDE
			const mainW = W - SIDE
			const mainCenter = mainX + mainW / 2
			const welcome = [
				/* 居中品牌小标记 */
				dot(mainCenter, 96, 7, accent),
				/* 欢迎大标题（两条） */
				line(mainCenter - 62, 112, 124, 9, txt, { rx: 4 }),
				line(mainCenter - 40, 126, 80, 7, txt2, { rx: 3 }),
				/* 说明文字 */
				line(mainCenter - 70, 142, 140, 5, txt3, { rx: 2 }),
				/* 三个快捷入口卡片 */
				rect(mainCenter - 96, 160, 58, 30, col('card', '#1E1E1E'), { rx: 5, stroke: border, strokeWidth: 1 }),
				rect(mainCenter - 29, 160, 58, 30, col('card', '#1E1E1E'), { rx: 5, stroke: border, strokeWidth: 1 }),
				rect(mainCenter + 38, 160, 58, 30, col('card', '#1E1E1E'), { rx: 5, stroke: border, strokeWidth: 1 }),
				line(mainCenter - 88, 170, 38, 4, txt2, { rx: 2 }),
				line(mainCenter - 21, 170, 38, 4, txt2, { rx: 2 }),
				line(mainCenter + 46, 170, 38, 4, txt2, { rx: 2 }),
				line(mainCenter - 88, 178, 26, 3, txt3, { rx: 1.5 }),
				line(mainCenter - 21, 178, 26, 3, txt3, { rx: 1.5 }),
				line(mainCenter + 46, 178, 26, 3, txt3, { rx: 1.5 }),
				/* 底部输入卡 */
				rect(mainX + 24, H - 60, mainW - 48, 38, col('composer', '#2B2B2B'),
					Object.assign({ rx: 9 }, plain ? {} : { stroke: border, strokeWidth: 1 })),
				line(mainX + 38, H - 44, 120, 5, txt3, { rx: 2.5 }),
				/* 输入卡右侧发送按钮 */
				rect(mainX + mainW - 62, H - 48, 26, 20, accent, { rx: 6 })
			]

			/* ---- 组装完整窗口 ---- */
			/* responsive: 宽 100%、高 auto、aspect-ratio 锁 152:96（见上方常量处说明）；
			   固定档（快捷弹窗）保持原来的 152×96。 */
			const svgStyle = { display: 'block', borderRadius: '4px' }
			if (responsive) {
				svgStyle.width = '100%'
				svgStyle.height = 'auto'
				svgStyle.aspectRatio = String(PREVIEW_W) + ' / ' + String(PREVIEW_H)
			}
			return h2('svg', {
				width: responsive ? undefined : PREVIEW_W,
				height: responsive ? undefined : PREVIEW_H,
				viewBox: '0 0 ' + W + ' ' + H,
				preserveAspectRatio: 'xMidYMid meet',
				style: svgStyle
			},
				/* 整窗底：侧栏色（窗口四角楔形） */
				rect(0, 0, W, H, col('sidebar', '#2B2B2B')),
				/* 顶栏 */
				rect(0, 0, W, TOP, col('sidebar', '#2B2B2B')),
				/* 顶栏分隔线 */
				rect(0, TOP - 1, W, 1, edge),
				/* 顶栏左侧 logo 小方块 */
				rect(10, 8, 12, 12, accent, { rx: 3 }),
				/* 顶栏会话标题 */
				line(30, 11, 52, 6, txt, { rx: 3 }),
				/* 顶栏右侧工具按钮 */
				rect(W - 56, 8, 18, 12, hover, { rx: 3 }),
				rect(W - 34, 8, 18, 12, hover, { rx: 3 }),
				rect(W - 14, 8, 8, 12, hover, { rx: 2 }),

				/* 左侧栏底色 */
				rect(0, TOP, SIDE, H - TOP, col('sidebar', '#2B2B2B')),
				/* 左栏右缘细线 */
				rect(SIDE - 1, TOP, 1, H - TOP, edge),
				/* 新会话按钮 */
				rect(10, TOP + 8, SIDE - 20, 20, col('composer', '#2B2B2B'), { rx: 5, stroke: border, strokeWidth: 1 }),
				line(24, TOP + 15, 46, 5, txt, { rx: 2.5 }),
				/* 工作区分组标题 + 右侧小图标 */
				line(12, TOP + 40, 34, 5, proj, { rx: 2.5 }),
				rect(SIDE - 22, TOP + 39, 8, 6, txt3, { rx: 1.5 }),
				/* 会话列表（有数据） */
				listRows,
				/* 左栏底部用户行 */
				rect(0, H - 24, SIDE, 24, col('sidebar', '#2B2B2B')),
				rect(10, H - 19, 12, 12, col('select', '#414141'), { rx: 6 }),
				line(28, H - 16, 44, 5, txt2, { rx: 2.5 }),

				/* 主内容区底：plain 大圆角铺满 / full 小圆角 + 6px 留边 + 描边 */
				rect(mainX + (plain ? 0 : 2), TOP + (plain ? 0 : 2),
					mainW - (plain ? 0 : 4), H - TOP - (plain ? 0 : 4),
					col('bg1', '#161616'),
					Object.assign({ rx: plain ? 12 : 4 }, plain ? {} : { stroke: edge, strokeWidth: 1 })),
				/* full 布局顶部 6px 结构条 */
				plain ? null : rect(mainX + 2, TOP + 2, mainW - 4, 3, edge),
				/* 主区工具行（会话标题 + 模式） */
				line(mainX + 16, TOP + 12, 46, 5, txt, { rx: 2.5 }),
				line(mainX + 68, TOP + 12, 30, 4, txt3, { rx: 2 }),

				/* 新建会话初始页内容 */
				welcome
			)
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

		function ReloadPageButton(props) {
			const ctx = props && props.ctx
			const sessionId = props && props.sessionId
			const [confirming, setConfirming] = React2.useState(false)
			const [anchorRect, setAnchorRect] = React2.useState(null)
			const [status, setStatus] = React2.useState('')
			/* 2026-11-18：二次确认态。点「重启应用」先跑前置检查，
			   通过才把 askingRestart 置 true 显示确认块。 */
			const [askingRestart, setAskingRestart] = React2.useState(false)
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
				title: '重载页面 / 冷重启 DSH', 'aria-label': '重载页面 / 冷重启 DSH',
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
			/* ===== 2026-11-18 重设计：两个卡片式选项 + 取消 =====
			   旧版是 4 个平级按钮（立即重载/演练/冷重启/取消）+ 3 行说明，
			   新人第一眼看不懂、且「演练」对用户无意义（那是维护者的自测手段）。
			   新版：
			     · 「刷新页面」「重启应用」做成整块可点的卡片，各带一句人话说明
			     · 去掉演练；点「重启应用」时先静默跑一次前置检查，
			       通过才弹二次确认，不通过直接说原因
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
				onClick: () => { setAskingRestart(false); setConfirming(false) },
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
						lineHeight: '1.3', color: 'var(--dsw-alias-label-primary)' } }, '刷新或重启'),
					h2('div', { style: { fontSize: '10.5px', lineHeight: '1.45',
						color: 'var(--dsw-alias-label-tertiary)' } }, '界面没更新时用')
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
				optRow('restart', '重启应用',
					'完全关闭后重新打开。刷新无效时再用',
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
							   既刺眼又发糊，六套配色下都不够看。
							   改为：**当前配色的强调色实心** + 按亮度自动选前景。
							   六套实测对比度 5.12~7.88:1，全部达 AA。
							   颜色跟随主题（墨玉=青绿、藏青=蓝、石墨紫=紫、宣纸=棕褐），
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

			/* 2026-11-18：容器可聚焦但不进 Tab 顺序（tabIndex=-1），
			   打开时由 effect 把焦点移到这里 —— 否则第一个 autoFocus 条目
			   会出现白色焦点框，看着像「默认选中」。 */
			const card = h2('div', {
				'data-buxu-reload': 'confirm', role: 'dialog', 'aria-label': '刷新或重启',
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
				askingRestart ? confirmBlock : listBlock,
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
			/* 删除 = 隐藏（2026-12-15）。当前正在使用的配色不能删 —— 按钮置灰并提示
			   先切走；否则界面会立刻失去选中项、跳到默认配色，用户来不及看清发生了什么。 */
			const removePalette = (k) => {
				if (k === activePid) return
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
			   按深浅拆成两组，各带小标题。paletteOrder() 已保证浅色在前、
			   深色在后且组内按色相排序，这里只负责分组渲染。 */
			const paletteCard = (k) =>
				h2(ChoiceCard, {
					key: k,
					selected: activePid === k,
					disabled,
					title: (PALETTES[k].label && PALETTES[k].label.zh) || k,
					subtitle: (PALETTES[k].scheme === 'dark' ? '深色' : '浅色') +
						(PALETTES[k].layout === 'plain' ? ' · 原生布局' : ' · 精修布局'),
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
			const lightKeys = paletteKeys.filter((k) => PALETTES[k] && PALETTES[k].scheme !== 'dark')
			const darkKeys = paletteKeys.filter((k) => PALETTES[k] && PALETTES[k].scheme === 'dark')
			/* 2026-12-10 布局重排：配色卡从 flex 换行改为**等宽栅格**。
			   原来 flex + wrap，卡片是固定 152px，右边缘参差不齐（最后一列
			   可能只剩一两张、右侧留大片空白）。改成 auto-fill + minmax：
			   列数随可用宽度自动算，每张卡等宽、右缘对齐。
			   下限 132px 是「缩略图仍可辨认」的最小宽度；上限 1fr 让卡片
			   在宽栏里均分剩余空间。预览图同步改为可拉伸（PalettePreview
			   第三个参数 responsive=true），卡片内部不留白。 */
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
				PALETTES[k] && deletedPaletteIds.indexOf(k) < 0)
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
								border: '1px solid var(--dsw-alias-state-error-border, #B4232C)',
								background: 'var(--dsw-alias-bg-layer-3)',
								color: 'var(--dsw-alias-state-error-label, #D9505A)',
								cursor: 'pointer'
							}
						}, '彻底删除')
					))
				)
			) : null
			rows.push(
				h2(Section, { key: 'sec-palette', number: 2, title: '整体配色', desc: '决定整个界面的深浅与底色调' },
					h2(GroupTitle, { label: '浅色配色（' + lightKeys.length + ' 套）' }),
					h2('div', { style: paletteGrid },
						lightKeys.map(paletteCard)
					),
					h2(GroupTitle, { label: '深色配色（' + darkKeys.length + ' 套）' }),
					h2('div', { style: paletteGrid },
						darkKeys.map(paletteCard)
					),
					hiddenBlock,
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
							   改用主题 token，六套配色各自合适。 */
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
							label: '推理条材质与刻度（镜面高光 + 档位舱壁，不依赖动画）',
							dataAttr: 'data-buxu-particles-toggle'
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

			/* ================= 6. 高级 =================
			   2026-12-05：「兼容性」分组与「结构变化时自动降级布局定制」开关
			   **已删除**。该机制（CSS_GROUPS / probeGroup / degradeMode）实测是
			   死代码：14 个 anchor 在模板里全不存在 → probeGroup 恒 true →
			   degradeMode 恒 false，开关拨到哪边都没有任何效果。
			   留一个无效开关只会误导人以为有保护。
			   `contractGuard` 字段仍保留在 schema 里（老配置有值，避免解析失败），
			   只是设置页不再暴露；它仍进 themeInputSignature，改它会触发一次重绘。 */
			rows.push(
				h2(Section, { key: 'sec-advanced', number: 6, title: '高级', desc: '重置' },
					h2('div', { key: 'reset', style: { paddingTop: '4px' } },
						h2('button', {
							type: 'button',
							disabled: status.pending,
							title: '恢复主题、配色、几何、推理条和自定义头像的默认值',
							onClick: () => {
								if (status.pending) return
								if (window.confirm('恢复全部默认？这会重置主题设置、几何尺寸、推理条样式和自定义头像。')) {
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
			     · 对话头像 | 系统（总开关 + 高级）—— 两栏 1:1，高度接近。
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
			   用 r.props.key 查找会全部返回 null（只剩组标题横线、六个分区全空）。
			   rows 是按 1~6 顺序 push 的，直接按下标取：
			   0=总开关 1=整体配色 2=推理条配色 3=布局尺寸 4=对话头像 5=高级 */
			const master = rows[0]
			const palette = rows[1]
			const gradient = rows[2]
			const geometry = rows[3]
			const avatars = rows[4]
			const advanced = rows[5]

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
				}, master, advanced), ['1 1 300px', '1 1 300px'])
			)
			return h2('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' } },
				statusNode,
				groups
			)
		}

		const sectionStyle = { display: 'flex', flexDirection: 'column', gap: '8px' }
		const titleStyle = { fontSize: '13px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' }
		const subtitleStyle = { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '2px' }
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
				   但必须同时适配深浅两套：优先用官方 token（正常可用时跟随主题），
				   token 缺失时用写死的红；文字色用 light-dark() 让深浅各自可读。
				   light-dark() 在 Chromium 123+ 可用（DSH 桌面版满足），
				   不支持时退回原红色，不影响可读性。 */
				return h2('div', {
					style: {
						padding: '14px 16px', margin: '8px 0', borderRadius: '6px',
						border: '1px solid var(--dsw-alias-state-error-border, #B4232C)',
						background: 'var(--dsw-alias-state-error-bg, rgba(180,35,44,0.08))',
						color: 'var(--dsw-alias-state-error-label, #D9505A)',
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
				/* 与 lib/index.js 的 BuxuSettingsFields 逐字段对齐（32 个键） */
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
				effortParticles: false,
				/* 2026-12-05：降级机制已删（见 CSS_GROUPS 那段说明），字段保留仅为兼容老配置 */
				contractGuard: true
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

			/* ---- 任务条真实进度（2026-11-06 新增）----
			   官方 TodoPanel 的 progress span 文本形如：
			     中文「2 已完成 · 1 进行中 · 3 待处理」
			     英文「2 completed · 1 in progress · 3 pending」
			   只按「N + 状态词」提取数字，与语言无关；算出完成率写进
			   --buxu-todo-pct，由 CSS 画底部进度条。
			   **只读 DOM、只写 CSS 变量**，不改官方结构、不持有节点引用；
			   cleanup 仅 disconnect observer，不删除变量 —— 避免 F5 后
			   旧 effect 与 DOM 状态打架（这是之前布局错乱的教训）。 */
			ctx.effect(() => {
				let obs = null
				let raf = null
				const TODO_SEL = "[data-testid='todo-panel']"
				const apply = () => {
					if (!themeEnabled()) return
					const panel = document.querySelector(TODO_SEL)
					if (!panel) return
					const spans = panel.querySelectorAll('button > span')
					if (spans.length < 3) return
					const txt = (spans[2].textContent || '').trim()
					/* 匹配「数字 + 空格 + 状态词」：中/英/日三种文案都能命中 */
					const nums = [...txt.matchAll(/(\d+)\s*(?:已完成|进行中|待处理|completed|in progress|pending|完了|件完了|件進行中|件保留中|保留中|進行中)/gi)]
						.map((m) => Number(m[1]))
					if (nums.length === 0) return
					const total = nums.reduce((a, b) => a + b, 0)
					if (total <= 0) return
					/* 第一段是「已完成」；若文案里没有已完成，完成率记 0 */
					const doneM = txt.match(/(\d+)\s*(?:已完成|completed|件完了|完了)/i)
					const done = doneM ? Number(doneM[1]) : 0
					const pct = Math.max(0, Math.min(100, Math.round(done / total * 100)))
					/* 2026-11-07 修复「百分比不显示」：
					   attr() 求的是**伪元素所属元素自身**的属性，不会读祖先。
					   旧版把 data-buxu-todo-label 只写在 section 上，而 ::after
					   挂在 button > span:nth-child(3) 上 → 永远读到空串。
					   现在把同一个标签也写到 span 自身，数字才真正显示。
					   三个输出共用同一个 pct，保证蓝条宽度与百分比文字完全一致。 */
					const label = pct + '%'
					/* 2026-11-15：后台任务持续输出文字时，body 的 characterData
					   observer 会高频触发本 apply()。旧写法每次都无条件写 5 个
					   属性（3 个 CSS 变量 + 2 个 data 属性，且 buxuSetStyle/Attr
					   不判等还做 tracking），造成周期性样式失效/重绘。
					   实测探针里那些 0% 写入就是这里。现在值没变就一个字都不写：
					   稳态下后台任务再怎么跑，这里零 DOM 写入。 */
					if (panel.getAttribute('data-buxu-todo-label') !== label) {
						buxuSetStyle(panel, '--buxu-todo-fill', label)
						buxuSetStyle(panel, '--buxu-todo-ratio', String(pct / 100))
						buxuSetStyle(panel, '--buxu-todo-pct', label)
						buxuSetAttr(panel, 'data-buxu-todo-label', label)
						/* 关键：写到 span 自身，供 ::after 的 attr() 读取。 */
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
				let efforts = []          // [{ id, name, effort }]，effort 为提交给 select 的值
				let currentModel = null   // { provider, model }，select 需要
				let currentIndex = 0
				let unsubCatalog = null
				let rpcCatalog = null     // ctx.get('remote') 异步兜底
				let effectStopped = false
				let effortGeneration = 0
				const ownedSliders = new Set()
				const sliderDisposers = new Map()
				const SLIDER_ATTR = 'data-buxu-effort-slider'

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
					if (snap && snap.status === 'ready' && snap.value && Array.isArray(snap.value.groups))
						return snap.value
					return rpcCatalog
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
					if (!r || !Array.isArray(r.efforts)) { efforts = []; currentModel = null; return efforts }
					const list = []
					/* 官方 L1223-1226：defaultEffort 缺失时前置 provider-default 项。
					   effort: undefined 表示"清除显式档位、回落 adapter 默认"。 */
					if (r.defaultEffort === undefined) {
						list.push({ id: '__default__', name: 'Default', effort: undefined })
					}
					for (const x of r.efforts) {
						list.push({ id: String(x.id), name: String(x.name), effort: String(x.id) })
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
					let i = efforts.findIndex((x) => x.name.toLowerCase() === t || x.id.toLowerCase() === t)
					if (i < 0) i = efforts.findIndex((x) =>
						x.name.toLowerCase().indexOf(t) >= 0 || t.indexOf(x.name.toLowerCase()) >= 0)
					if (i < 0 && /default|默认|デフォルト|predeterminado|standard/i.test(t)) {
						i = efforts.findIndex((x) => x.id === '__default__')
					}
					return i >= 0 ? i : Math.max(0, Math.min(efforts.length - 1, currentIndex))
				}
				/** 档数 = 真实 efforts 长度；目录不可用时为 0（不画假刻度）。 */
				const effectiveCount = (text) => efforts.length
				/** 档位索引 → 滑块位置（均分；最右=最高档）。 */
				const posForIndex = (idx, count) => {
					if (count <= 1) return 50
					return Math.round(idx / (count - 1) * 100)
				}
				/** 滑块位置 → 最近档位索引。 */
				const indexForPos = (pos, count) => {
					if (count <= 1) return 0
					return Math.max(0, Math.min(count - 1, Math.round(pos / 100 * (count - 1))))
				}

				/** 当前会话 id：优先 sessions 服务，再退 localStorage。
				   官方 ModelDirectory.select 需要 sessionId；拿不到时整条直写通道
				   降级为点子页 radio（功能不丢，但会走官方关闭链）。 */
				const resolveSessionId = () => {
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
					buxuSetAttr(slider, 'aria-busy', 'true')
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
								const pick = want ? lv.find((r) => r.label.toLowerCase() === want.name.toLowerCase()) : null
								if (pick && pick.el && typeof pick.el.click === 'function') {
									pick.el.click()
									resolve(true)
								} else resolve(false)
							})
						})
						if (!clicked && !effectStopped && generation === effortGeneration) {
							currentIndex = previousIndex
							buxuSetAttr(slider, 'data-buxu-effort-error', '未能保存推理档位，请使用官方列表重试。')
						}
						return clicked
					} catch (e) {
						if (!effectStopped && generation === effortGeneration) {
							currentIndex = previousIndex
							buxuSetAttr(slider, 'data-buxu-effort-error', '推理档位未能保存，请使用官方列表重试。')
						}
						return false
					} finally {
						if (slider.isConnected !== false) buxuSetAttr(slider, 'aria-busy', 'false')
					}
				}

				/** 按真实档位数动态生成刻度点（自适应模型）。
				   count=0 表示 catalog 不可用 → 清空刻度，绝不画猜测的假档位。 */
				const refreshTicks = (slider, count) => {
					const ticks = slider.querySelector('[data-buxu-effort-ticks]')
					if (!ticks) return
					if (count <= 0) { while (ticks.firstChild) ticks.removeChild(ticks.firstChild); return }
					const n = Math.max(1, count)
					/* 数量不变就不重建，避免每次拖动都动 DOM */
					if (ticks.children.length === n) {
						for (let i = 0; i < n; i++) {
							const t = ticks.children[i]
							buxuSetStyle(t, '--buxu-tick-pos', (n <= 1 ? 50 : i / (n - 1) * 100).toFixed(1) + '%')
						}
						return
					}
					while (ticks.firstChild) ticks.removeChild(ticks.firstChild)
					for (let i = 0; i < n; i++) {
						const t = document.createElement('span')
						buxuSetAttr(t, 'data-buxu-effort-tick', '')
						buxuSetStyle(t, '--buxu-tick-pos', (n <= 1 ? 50 : i / (n - 1) * 100).toFixed(1) + '%')
						ticks.appendChild(t)
					}
				}

				/** 在推理等级行内插入/更新滑块 DOM。 */
				const buildSlider = (target, text) => {
					let slider = target.querySelector('[' + SLIDER_ATTR + ']')
					let sliderDisposer = slider ? sliderDisposers.get(slider) : null
					if (slider && !sliderDisposer) {
						/* 外来或未注册的旧节点只读取，不重复注册事件；重挂由统一清理负责。 */
						ownedSliders.add(slider)
					}
					/* 拖动吸附状态：dragIdx 记住当前吸附到的档位，lastHi 避免重复写 DOM。 */
					let dragIdx = 0
					let lastHi = -1
					/** 高亮第 idx 个刻度（data-on='true'），其余清除。
					   只在 idx 变化时写 DOM，避免拖动时刷屏 / 撑大 tracker。 */
					const highlightTick = (idx) => {
						if (idx === lastHi) return
						lastHi = idx
						if (!slider) return
						const ticks = slider.querySelector('[data-buxu-effort-ticks]')
						if (!ticks) return
						for (let i = 0; i < ticks.children.length; i++) {
							const t = ticks.children[i]
							if (i === idx) {
								if (t.getAttribute('data-on') !== 'true') buxuSetAttr(t, 'data-on', 'true')
							} else if (t.getAttribute('data-on') === 'true') {
								buxuSetAttr(t, 'data-on', 'false')
							}
						}
					}
					if (!slider) {
						slider = document.createElement('div')
						buxuSetAttr(slider, SLIDER_ATTR, '')
						buxuSetAttr(slider, 'role', 'slider')
						buxuSetAttr(slider, 'tabindex', '0')
						buxuSetAttr(slider, 'aria-label', '推理等级')
						buxuSetAttr(slider, 'aria-valuemin', '0')
						buxuSetAttr(slider, 'aria-valuemax', '100')
						buxuSetAttr(slider, 'aria-busy', 'false')
						buxuSetAttr(slider, 'data-buxu-effort-error', '')
						ownedSliders.add(slider)
						const track = document.createElement('div')
						buxuSetAttr(track, 'data-buxu-effort-track', '')
						const fill = document.createElement('div')
						buxuSetAttr(fill, 'data-buxu-effort-fill', '')
						const ticks = document.createElement('div')
						buxuSetAttr(ticks, 'data-buxu-effort-ticks', '')
						/* 刻度点由 refreshTicks 按真实档位数动态生成（自适应模型） */
						const knob = document.createElement('div')
						buxuSetAttr(knob, 'data-buxu-effort-knob', '')
						track.appendChild(fill)
						track.appendChild(ticks)
						slider.appendChild(track)
						slider.appendChild(knob)
						target.appendChild(slider)

						/* ---- 连续拖动 ---- */
						let dragging = false
						let pointerId = null
						let pos = 0
						let dragStartIndex = currentIndex
						let submitting = false
						const setPos = (v) => {
							pos = Math.max(0, Math.min(100, v))
							buxuSetStyle(slider, '--buxu-effort-pos', pos.toFixed(1) + '%')
						}
						const currentCount = () => {
							const cv = target.querySelector("[class*='_cellValue']")
							return effectiveCount(cv ? (cv.textContent || '').trim() : '')
						}
						const posFromEvent = (e) => {
							const r = slider.getBoundingClientRect()
							if (!r.width) return pos
							return (e.clientX - r.left) / r.width * 100
						}
						/* 拖动中就近吸附到档位点 + 高亮该刻度（需求1）。
						   滑块是连续的，但只在各档位点之间跳，带明显磁感；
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
								e.preventDefault()
								e.stopPropagation()
								return
							} else return
							next = Math.max(0, Math.min(count - 1, next))
							if (next === currentIndex) { e.preventDefault(); return }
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
								}
							}).catch(() => { submitting = false })
							e.preventDefault()
							e.stopPropagation()
						}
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
								['click', (e) => e.stopPropagation()]
							]) slider.removeEventListener(type, fn)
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
						slider.addEventListener('click', (e) => { e.stopPropagation() })
					}
					/* 同步当前档位到滑块位置：按真实档位数动态生成刻度。
					   目录不可用（count=0）时清空刻度、位置归零，绝不用猜测值。 */
					const count = effectiveCount(text)
					refreshTicks(slider, count)
					const idx = indexFromText(text)
					buxuSetAttr(slider, 'aria-valuenow', count > 0 ? String(Math.round(posForIndex(idx, count))) : '0')
					buxuSetAttr(slider, 'aria-valuetext', count > 0 ? (efforts[idx] ? efforts[idx].name : '未知档位') : '目录不可用')
					buxuSetAttr(slider, 'aria-disabled', count <= 1 ? 'true' : 'false')
					buxuSetAttr(slider, 'tabindex', count > 1 && !effectStopped ? '0' : '-1')
					buxuSetStyle(slider, '--buxu-effort-pos', count > 0 ? posForIndex(idx, count) + '%' : '0%')
					/* 刻度可能刚被 refreshTicks 重建，强制重算高亮。 */
					lastHi = -1
					highlightTick(count > 0 ? idx : -1)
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
							unsubCatalog = store.subscribe(() => { readEfforts(); apply() })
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

				const apply = () => {
					if (effectStopped || !themeEnabled()) return
					/* 从 catalog 读当前模型真实档位（根页同步，无需子页） */
					readEfforts()
					const items = document.querySelectorAll("[role='menuitem'][class*='_cell']")
					if (items.length === 0) return
					let target = null
					for (const it of items) {
						const label = it.querySelector("[class*='_cellLabel']")
						if (label && EFFORT_LABELS.indexOf((label.textContent || '').trim()) >= 0) {
							target = it
							break
						}
					}
					if (!target && items.length === 2) {
						const l2 = items[1].querySelector("[class*='_cellLabel']")
						const t2 = l2 ? (l2.textContent || '').trim() : ''
						if (!/^(模型|Model|モデル|modelo)$/i.test(t2)) target = items[1]
					}
					if (!target) return
					const val = target.querySelector("[class*='_cellValue']")
					const text = val ? (val.textContent || '').trim() : ''
					if (!text) return
					buxuSetAttr(target, 'data-buxu-effort', '')
					buildSlider(target, text)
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
						const nodes = rec.addedNodes || []
						for (const n of nodes) {
							if (n.nodeType !== 1) continue
							if (n.matches && n.matches("[role='menuitem']")) return true
							if (n.querySelector && n.querySelector("[role='menuitem']")) return true
						}
					}
					return false
				}
				bindCatalog()
				apply()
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
