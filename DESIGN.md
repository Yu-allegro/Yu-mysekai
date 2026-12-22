# 国服烤森资源工具 · 设计系统规范（DESIGN.md）

> 确立基线：2026-12-22 · 视觉路线：**通透玻璃 × 田园探索台（Liquid Glass Atelier）**（Operate 模式）

---

## 1. 视觉主题与氛围（Visual Theme & Atmosphere）

- **产品形态**：覆盖 Web（`/map/`）、Windows 桌面端（Electron）与 Android 移动端（Capacitor 7）的国服烤森资源地图、角色对话摆放推荐与家具蓝图管理工具。
- **设计模式（Operate）**：以「看地图找材料 → 查对话摆家具 → 看蓝图补素材 → 同步数据」为核心效率流——空气背景轻盈退后，实心高对比卡片承载数据，悬浮玻璃控台只用于浮在画布之上的导航与操作簇。
- **气质关键词**：通透、清爽、温润、高可读、支持 26 位角色动态代表色微染而不喧宾夺主。

---

## 2. 色彩与语义角色（Color Palette & Roles）

| 语义角色 | 浅色默认（Light） | 深色默认（Dark） | 用途 |
| :--- | :--- | :--- | :--- |
| 空气底色 (`--lg-air`) | `#f3f4f6`（叠加冰蓝/银暖/薄荷光晕） | 由 MD3 动态暗色生成 | 底层画布 Layer 0 |
| 实心卡片 (`--lg-surface`) | `rgba(255, 255, 255, 0.92)` | 深暖灰实心表面 | 数据卡、列表容器 Layer 1 |
| 抬升浮层 (`--lg-surface-elevated`) | `rgba(255, 255, 255, 0.97)` | 深层抬升表面 | 弹窗、筛选面板、点位详情 |
| 凹槽瓷片 (`--lg-tile`) | `#f4f4f6` | 低明度凹槽层 | 统计块、材料行、次级底色 |
| 发丝描边 (`--lg-hair`) | `rgba(17, 17, 20, 0.07)` | `rgba(255, 255, 255, 0.08)` | 极细轮廓分隔 |
| 主文字 (`--lg-ink`) | `#111114` | `#f5f5f7` | 标题、核心数字、主操作标签 |
| 次文字 (`--lg-titanium`) | `#63636a` | 暗色高可读次级灰 | 辅助说明、未激活导航 |
| 弱文字 (`--lg-titanium-2`) | `#9c9ca3` | 暗色占位灰 | 搜索占位、弱提示 |
| 动态强调色 (`--lg-accent`) | 默认薄荷 `#1a9e6f`（可切 26 角色） | 暗色高对比提亮版 | 主行动按钮、进度条、激活指示 |
| 语义 · 翠绿 (`--lg-jade`) | `#1a9e6f` | 同系亮绿 | 已摆放、材料充足、大门可升级 |
| 语义 · 琥珀 (`--lg-amber`) | `#a86018` | 同系亮琥珀 | 已解锁未读、已制作未摆、缺少材料 |
| 语义 · 炽橙 (`--lg-ember`) | `#d9480f` | 同系亮橙红 | 异常告警、移动端未读角标 |

---

## 3. 排版规则（Typography Rules）

- **主界面字体栈**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif`（Windows 强制清晰渲染，绝不使用发虚细体）。
- **字阶规范**：
  - 页面大标题：`22px–28px` Bold（`tracking-tight`，不压过 `-0.02em`）；
  - 英雄进度数字：`40px–44px` Semibold（`tabular-nums`）；
  - 章节标题：`18px–20px` Semibold；
  - 卡片正文 / 按钮：`13px–14px` Medium；
  - 角标 / 辅助信息：`11px–12px`。
- **数字对齐**：坐标、材料数量、未读角标、进度百分比与同步时间一律启用 `tabular-nums`。

---

## 4. 组件样式与状态（Component Stylings）

- **主/次/玻璃按钮（`GlassButton` / `.lg-interactive`）**：按压统一微缩 `scale(0.965)`，`160ms var(--ease-out)` 回弹。
- **胶囊页签（`GlassTabs`）**：用于四张采集地图切换、对话/家具子视图与外观模式切换。
- **输入与筛选控件（`SearchPillInput` / `GlassSelect`）**：全圆角胶囊、统一 `caret-color: var(--lg-accent)` 与清晰的聚焦描边。
- **地图点位（`.map-node`）**：半透明高光水滴玻璃点位，按资源类型微着色；筛选命中显示琥珀金圈，查看态与悬浮态平滑放大并上浮名称胶囊。
- **弹窗与抽屉**：主题色选择器、新手引导弹窗、地图筛选面板与点位详情卡片均从 `scale(0.96)` / 轻偏移柔和进场，绝不从 `scale(0)` 弹出。

---

## 5. 布局与留白节奏（Layout Principles）

- **桌面端**：左侧可折叠导航栏（`w-56` / `w-20`）+ 右侧全高内容画布，顶部仅悬浮紧凑标题/状态与右侧圆形操作簇。
- **移动端**：全屏边到边画布 + 底部重磨砂浮岛导航（`.lg-dock`）与渐隐护底（`.lg-bottom-scrim`），完整适配刘海/手势安全区（`--safe-top` / `--safe-bottom`）。
- **地图页**：底图占满全视口，顶部地图切换与筛选按钮、左下缩放控制组、右侧可收起筛选面板，尽量保留中央探索视野。

---

## 6. 深度与层级（Depth & Elevation）

严格执行四层分离，禁止「卡片套玻璃」：
- **Layer 0 · 空气背景（`.lg-air-bg`）**：柔和三向径向光晕，承载底层氛围。
- **Layer 1 · 内容表面（`.lg-card` / `.lg-card-elevated`）**：高不透明度实心表面 + 极细顶边高光 + 柔和位移阴影（无粗边框）。
- **Layer 2 · 悬浮玻璃控台（`.lg-glass` / `.lg-dock`）**：仅用于浮在地图或滚动内容上方的胶囊头、底部导航与浮动按钮组。
- **Layer 3 · 地图玻璃点位（`.map-node`）**：独立于底图的小尺度玻璃节点。

---

## 7. 克制微交互与禁止事项（Do's and Don'ts）

- **要做**：
  - 使用统一物理曲线：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`、`--ease-spring: cubic-bezier(0.22, 1, 0.36, 1)`、`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`。
  - 所有进场与微动画仅操作 `transform` 与 `opacity`，并严格受 `@media (prefers-reduced-motion: reduce)` 控制。
  - 主题色切换、选区 `::selection`、光标与滚动条均与当前强调色联动。
- **禁止**：
  - 禁止引入重型第三方动画或组件库（保护轻量 Web OTA 包体）。
  - 禁止在界面文案中出现配置键名、后端英文状态枚举（如 `spawned`、`userMysekaiFixtures`）、裸路径或未解释缩写。
  - 禁止修改地图仿射校准参数（`BG_CAL`）或打乱 `verify-app-v2.cjs` 的选择器契约。

---

## 8. 响应式与视口底线（Responsive Behavior / Viewport Floors）

- **桌面端**：`1280×900` 与 `1280×720` 下侧栏、四张地图、筛选面板与对话/家具列表均完整可用、无重叠遮挡。
- **移动端**：`390×844` 等窄屏下底部浮岛导航与地图筛选抽屉避开安全区，按钮触控舒适，无水平滚动条溢出。

---

## 9. Agent 提示词速查（Agent Prompt Guide）

- 常规前端改动仅走轻量 Web OTA，不重打 EXE/APK；本任务未获授权不自动推线上。
- 每次改动后必跑根目录统一验证入口（含 UI 文案 AST 守卫、Vitest、`node:test`、构建与 Chrome 无头 E2E）：
  ```powershell
  npm run verify
  ```
- 若仅检查文案守卫：`npm run check:ui-copy`。
