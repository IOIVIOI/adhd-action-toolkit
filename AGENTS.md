# 项目开发说明（Codex 自动读取本文件）

本目录是「成人 ADHD 自助网站（ADHD Action Toolkit）」——把 CBT 应对方法做成**确定性交互工具**，AI 只做一层路由判断，**不是聊天机器人**。

## 开发前必读（按顺序）
1. `README.md`（重点 "# Codex Start Here"）
2. `docs/06_mvp_scope.md`（做什么 / 不做什么）
3. `docs/07_implementation_notes.md`（数据模型 + 技术栈 + 实现顺序）
4. `docs/08_screen_spec.md`（6 页规格 + 末尾 9 步验收脚本）
5. `docs/09_ai_tool_routing.md`（AI 路由 + DeepSeek 契约）
6. `methods/methods.json`（63 个方法数据，直接 import）
7. `ADHD方法库.md`（方法原文，核对用）

## 技术栈（已定，勿自行改选型）
Vite + React + TypeScript；状态 React Context；持久化 localStorage；方法数据 `methods/methods.json` 静态 import；样式 Tailwind 或普通 CSS；路由 React Router 或 hash。
**红线**：不引后端、不做账号、不上 Next.js/SSR、不引重型状态库/组件库。

## 硬约束（必须遵守）
- **不做聊天机器人**：AI 只返回结构化 JSON（`intent / problem_state / method / action`）。
- **医疗红线**：诊断 / 用药 / 剂量 / 副作用 → 只显示"建议咨询医师"转介，绝不给建议。
- **危机 / 深层心理信号** → 只转介，不给建议。
- **文案无羞耻口吻**（"应对偏移了，可以恢复"，不用"你又失败了"）。
- **今日清单 ≤5 条**硬上限。
- **不新增需求外功能**（不做账号/社交/游戏化/推送轰炸）。

## 开发顺序
数据层（Task/Method/Session）→ Inbox + Home → Task Clarifier → Start Mode → Method Library → Rescue Mode → 最后接 AI（DeepSeek `deepseek-chat`，核心流程无 AI 也要能跑）。

## 完成标准
跑通 docs/08 末尾 9 步验收脚本；每步无 AI 也能走通；刷新后数据仍在（localStorage）。

## 遇到文档冲突
按 README 的"文档冲突优先级"处理（临床方法内容 > MVP 范围 > 页面规格 > 路由 > 实现备注），不要凭空发明。
