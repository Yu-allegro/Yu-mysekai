# 国服烤森资源工具 · 设计系统规范（DESIGN.md）

> 设计基线：2026-12-30 · 第 1–3 批升级 · 视觉路线：**通透玻璃 × 田园探索台（Liquid Glass Atelier）**（Operate 模式）

---

## 1. 视觉主题与氛围（Visual Theme & Atmosphere）

- **产品形态**：覆盖 Web（`/map/`）、Windows 桌面端（Electron）与 Android 移动端（Capacitor 7）的国服烤森资源地图、角色对话摆放推荐与家具蓝图管理工具。
- **设计模式（Operate）**：以「看地图找材料 → 查对话摆家具 → 看蓝图补素材 → 同步数据」为核心效率流——空气背景轻盈退后，实心高对比卡片承载数据，悬浮玻璃控台只用于浮在画布之上的导航与操作簇。
- **气质关键词**：通透、清爽、温润、高可读、支持 26 位角色动态代表色微染而不喧宾夺主。

---

## 2. 色彩与语义角色（Color Palette & Roles）

| 语义角色 | 浅色默认（Light） | 深色默认（Dark） | 用途 |
| :--- | :--- | :--- | :--- |
| 画布 `--lg-air` | `#f3f4f6` | `#0b0c10` | Layer 0 |
| 内容 `--lg-surface` | `rgba(255, 255, 255, 0.90)` | `rgba(25, 26, 31, 0.88)` | 卡片、列表 |
| 抬升 `--lg-surface-elevated` | `rgba(255, 255, 255, 0.96)` | `rgba(31, 32, 38, 0.95)` | 弹窗、抽屉、点位详情 |
| 瓷片 `--lg-tile` | `#f4f4f6` | `rgba(255, 255, 255, 0.055)` | 统计块、材料行 |
| `--lg-tile-hover` | `#ebebf0` | `rgba(255, 255, 255, 0.09)` | 悬停 |
| `--lg-tile-strong` | `#e4e4ea` | `rgba(255, 255, 255, 0.13)` | 强调底色 |
| `--lg-hair` | `rgba(17, 17, 20, 0.07)` | `rgba(255, 255, 255, 0.08)` | 发丝分隔线 |
| `--lg-ink` | `#111114` | `#f4f4f7` | 标题、正文、核心数字 |
| `--lg-titanium` | `#63636a` | `#b5b6c0` | 辅助说明、未激活导航 |
| `--lg-titanium-2` | `#9c9ca3` | `#8f919c` | 占位、弱提示 |
| `--lg-jade` | `#1a9e6f` | `#34c48b` | 已摆放、材料充足、大门可升级 |
| `--lg-amber` | `#a86018` | `#e5a04c` | 解锁未读、已制作未摆、缺料 |
| `--lg-ember` | `#d9480f` | `#f06a3e` | 告警、移动端未读角标 |

- **背景光晕**按浅色 / 深色列出默认主题值。`--lg-air-ice` 为 `#e4ecf4` / `#111822`，`--lg-air-silver` 为 `#f1eeea` / `#171513`，`--lg-air-mint` 为 `#dceee6` / `#0d1916`（CSS 初值 `#e3f0ea`）。后两项随角色色微染。
- **状态底色**用同色 `--lg-jade-wash`、`--lg-amber-wash`、`--lg-ember-wash`，浅色不透明度均为 11%，深色依次为 14%、15%、16%。
- **动态强调色**由 `app/src/theme/md3.ts` 按主题色和对比度生成。`--lg-accent` 用于主操作、进度与激活态，`--lg-on-accent` 用于其上文字（浅色按底色选白或 `#111114`，深色用 `#111114`）。`--lg-accent-text` 用于强调文字，`--lg-accent-soft` 和 `--lg-accent-ring` 分别用于浅底与描边（浅色 14% / 32%，深色 20% / 36%）。
- `app/src/index.css` 声明原生 `color-scheme: light` / `dark`。已移除 31 个旧 `--md-*` 别名，仅保留 `--md-primary` 供 `verify-app-v2.cjs` 兼容。

---

## 3. 排版、图标与圆角（Typography, Icon & Radius Rules）

- **主界面字体栈**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif`（Windows 强制清晰渲染，绝不使用发虚细体）。
**六档字阶**

1. `11px` Semibold 用于中文微徽章和弱提示。仅纯数字红点角标可用 `10px`，禁用 `9px` 和 `10px` 中文。
2. `12px`（`text-xs`）用于表单标签、卡片副文和辅助说明。
3. `14px`（`text-sm`）统一正文、按钮、输入、开关与下拉控件，不设 `13px` 或 `15px` 中间档。
4. `16px`（`text-base`）用于卡片主标题和弹窗标题。
5. `20px`（`text-xl`）Semibold 用于章节标题。
6. 页面大标题用 `24px–28px` Bold（`tracking-tight`，字距不小于 `-0.02em`）。Hero 核心进度数字单独放大至 `40px–44px` Semibold，使用 `tabular-nums`。

- **行高**：短标签用 `leading-tight`（1.25），说明段落用 `leading-normal`（1.5）。
- **图标四档**：Lucide 徽章与小按钮用 `14px`，标准按钮、输入和折叠箭头用 `16px`，桌面与移动主导航统一用 `18px`，主卡片、空态和点位详情用 `20px`。Lucide 默认描边 `2.0`，`FixtureSvgIcon` 用 `1.9`。
- **圆角五档**：用 Tailwind 原生 `rounded-lg`（8px）、`rounded-xl`（12px）、`rounded-2xl`（16px）、`rounded-3xl`（24px，Layer 1 卡片、弹窗和抽屉统一使用）、`rounded-full`（胶囊与圆形按钮）。禁止新增 `rounded-[…px]`。

- **数字对齐**：坐标、材料数量、未读角标、进度百分比与同步时间一律启用 `tabular-nums`。

---

## 4. 组件样式与状态（Component Stylings）

- **Layer 1 内容操作**：卡片、弹窗、抽屉内的主次按钮必须用原生 `<button>`，组合 `.lg-btn-primary` 或 `.lg-btn-secondary` 与 `.lg-interactive`。按压缩至 `scale(0.965)`，以 `160ms var(--ease-out)` 回弹。内部禁止挂载 WebGL `<GlassLayer>`。
- **Layer 2 悬浮操作**：`<GlassButton>` / `<GlassButtonGroup>` 仅用于 `AppShell` 页头操作簇、`MapView` 顶栏与缩放组。
- **一级视图切换**用 `<GlassTabs>`（地图、对话与家具子视图、外观模式）。自动保留调用方的 `grid` / `flex` 布局。暗色下随页面亮度降低衰减 `uGlow`，切换后稳定时间目标为 ≤ 220ms。
- **二级筛选**用 `<FilterPills>`，允许换行。当前筛选标签用 `text-xs`，是标准按钮字号的例外。
- **可访问性**：`Checkbox`、`Switch` 与 `SecretInput` 的显隐按钮按实际命中区验收。桌面至少 24×24px（WCAG 2.5.8），移动端至少 44×44px，可用伪元素扩展。键盘焦点环统一用 `var(--lg-accent)`。保留视口双指缩放，禁止 `user-scalable=no`。

- **输入与筛选控件（`SearchPillInput` / `GlassSelect`）**：全圆角胶囊、统一 `caret-color: var(--lg-accent)` 与清晰的聚焦描边。
- **地图点位（`.map-node`）**：半透明高光水滴玻璃点位，按资源类型微着色；筛选命中显示琥珀金圈，查看态与悬浮态平滑放大并上浮名称胶囊。
- **弹窗与抽屉**：主题色选择器、新手引导弹窗、地图筛选面板与点位详情卡片均从 `scale(0.96)` / 轻偏移柔和进场，绝不从 `scale(0)` 弹出。

---

## 5. 布局与留白节奏（Layout Principles）

- **桌面端**：左侧可折叠导航栏（`w-56` / `w-20`）+ 右侧全高内容画布，顶部仅悬浮紧凑标题/状态与右侧圆形操作簇。
- **移动端**：全屏边到边画布 + 底部重磨砂浮岛导航（`.lg-dock`）与渐隐护底（`.lg-bottom-scrim`），完整适配刘海/手势安全区（`--safe-top` / `--safe-bottom`）。
- **地图页**：底图占满全视口，顶部地图切换与筛选按钮、左下缩放控制组、右侧可收起筛选面板，校准入口 `#calibToggle` 采用紧凑的纯图标按钮。

---

## 6. 深度与层级（Depth & Elevation）

严格执行四层分离，按钮按第 4 节选型，禁止「卡片套玻璃」。

- **Layer 0 · 空气背景（`.lg-air-bg`）**：柔和三向径向光晕，承载底层氛围。
- **Layer 1 · 内容表面（`.lg-card` / `.lg-card-elevated`）**：卡片、弹窗与抽屉使用高不透明度表面 + 极细顶边高光 + 柔和位移阴影（无粗边框）。
- **Layer 2 · 悬浮玻璃控台（`.lg-glass` / `.lg-dock`）**：仅用于浮在地图或滚动内容上方的胶囊头、底部导航与浮动按钮组。
- **Layer 3 · 地图玻璃点位（`.map-node`）**：独立于底图的小尺度玻璃节点。

---

## 7. 克制微交互与禁止事项（Do's and Don'ts）

- **要做**：
  - 使用统一物理曲线：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`、`--ease-spring: cubic-bezier(0.22, 1, 0.36, 1)`、`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`。
  - 进场与位移动画仅操作 `transform` 与 `opacity`。`prefers-reduced-motion: reduce` 下关闭装饰动效，保留加载反馈 `.animate-spin`，每圈 `1.8s`。
  - 主题色切换、选区 `::selection`、光标与滚动条均与当前强调色联动。
- **禁止**：
  - 禁止引入重型第三方动画或组件库（保护轻量 Web OTA 包体）。
  - 禁止在界面文案中出现配置键名、后端英文状态枚举（如 `spawned`、`userMysekaiFixtures`）、裸路径或未解释缩写。
  - 禁止修改地图仿射校准参数（`BG_CAL`）或打乱 `verify-app-v2.cjs` 的选择器契约。

---

## 8. 响应式与视口底线（Responsive Behavior / Viewport Floors）

- **桌面端**：地图筛选抽屉仅在初始宽度 ≥ 1200px 时自动展开，`1024×768` 起始收起，保留中央地图视野。`1280×900` 与 `1280×720` 下侧栏、四张地图、筛选面板与对话/家具列表均完整可用、无重叠遮挡。
- **移动端**：`390×844` 等窄屏下底部浮岛导航与地图筛选抽屉避开安全区，按钮触控舒适，无水平滚动条溢出。

---

## 9. Agent 提示词速查（Agent Prompt Guide）

- 常规前端改动优先 Web OTA，保持客户端版本不变，不重打 EXE/APK。未经授权不推送、不发布。
- 从根目录运行 `npm run check:ui-copy` 单查文案，`npm test` 覆盖文案守卫与单测，`npm run verify:fast` 增加类型检查和 Web 构建。涉及界面交互、跨页流程或发版前运行 `npm run verify`，增加 Chrome 端到端检查。
