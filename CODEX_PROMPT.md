# 开发任务：成人 ADHD 自助网站（ADHD Action Toolkit）

你是开发这个网站的 coding agent。项目的产品文档已经全部备好，**先读文档，再动手写代码**。

## 第 1 步：按顺序读这些文件

1. `README.md` —— 先读这个，重点看 "# Codex Start Here"
2. `docs/06_mvp_scope.md` —— 做什么 / 不做什么
3. `docs/07_implementation_notes.md` —— 数据模型（Task/Method/Session）+ 技术栈 + 实现顺序
4. `docs/08_screen_spec.md` —— 6 个页面的页面规格 + 末尾的端到端验收脚本
5. `docs/09_ai_tool_routing.md` —— AI 路由 + DeepSeek 接入契约
6. `methods/methods.json` —— 63 个方法的结构化数据，App 直接 import
7. `ADHD方法库.md` —— 方法完整原文（核对用，不必全读）

## 第 2 步：产品是什么

成人 ADHD 自助网站。核心**不是聊天机器人**，而是把认知行为疗法（CBT）的应对方法做成**确定性交互工具**（清单、计时器、四象限、情绪温度计、问题向导等），AI 只做一层"把用户一句话路由到对应工具"的判断。

6 个页面：**Home / Inbox / Task Clarifier / Start Mode / Rescue Mode / Method Library**。主流程：捕获 → 澄清 → 启动 →（卡住）→ 救援 →（随时查）方法库。

## 第 3 步：技术栈（已定死，不要自行改选型）

- Vite + React + TypeScript
- 状态：React Context（不引 Redux）
- 持久化：localStorage（JSON 序列化）
- 方法数据：`methods/methods.json` 静态 import
- 样式：Tailwind 或普通 CSS
- 路由：React Router 或简单 hash 路由

**红线**：不引后端、不做账号、不上 Next.js/SSR、不引重型状态库/组件库。这是单用户本地工具。

## 第 4 步：第一开发阶段做什么（按此顺序）

1. 数据层：按 docs/07 建 Task / Method / Session 模型（Method 直接读 `methods.json`）
2. **Inbox + Home**（任务捕获 → 今日清单 ≤5 条 的闭环）
3. **Task Clarifier**（行为化改写 + 最小第一步分解）
4. **Start Mode**（10 分钟计时器 + 降门槛）
5. **Method Library**（只读展示 63 个方法，按 A–J 分类）
6. **Rescue Mode**（恢复流程：识别卡住 → 回溯 → 自动想法 → 恢复动作）
7. 最后接 AI 层（docs/09 的路由，DeepSeek `deepseek-chat`；**核心流程必须无 AI 也能跑通**）

每个页面先跑通"空状态 → 正常 → 完成"的主流程，再考虑视觉。

## 第 5 步：硬约束（必须遵守，不要违反）

1. **不做聊天机器人**：AI 只返回结构化 JSON（`intent / problem_state / method / action`），不自由对话、不生成大段文本。
2. **医疗红线**：诊断 / 用药 / 剂量 / 副作用一律只显示"建议咨询医师"的转介提示，绝不给出建议。
3. **危机/深层心理信号** → 只转介，不给建议。
4. **文案无羞耻口吻**：错误/恢复路径不得用指责式文案（如"你又失败了"→ 用"应对偏移了，可以恢复"）。
5. **今日清单 ≤5 条**，硬上限。
6. **不要增加需求里没有的功能**，不要做账号/社交/游戏化/推送轰炸。

## 第 6 步：完成标准

跑通 `docs/08` 末尾的 **9 步端到端验收脚本**（空状态 → 倾倒 → 标记今日 → 澄清 → 600 秒计时 → 卡住救援 → 方法库），且每一步**无 AI 也能走通**；刷新页面后数据仍在（localStorage）。

## 最后

先完成第 1 步读文档，然后用几句话告诉我你理解的产品和实现计划，再开始写代码。遇到文档没写清楚的，按 README 里的"文档冲突优先级"处理（临床方法内容 > MVP 范围 > 页面规格 > 路由 > 实现备注），不要自己凭空发明。
