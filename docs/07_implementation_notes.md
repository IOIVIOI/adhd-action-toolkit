# 07 — 实现笔记：Product → Code 的缺口与解决方案

> 只记录"会直接影响开发"的缺口。不是产品分析，是给 Codex 的实现备注。

## 一、数据模型（当前最大缺口，已在此定义）

方法库和页面都提到了 Task / Method / Session，但三者关系从未定义。以下为最小数据模型，MVP 按此实现。

```
Task（任务）  1 ──── n   Session（一次应对尝试）  n ──── 1   Method（方法）
```

### Task

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 唯一标识 |
| raw_text | string | 用户原始输入（Inbox 倾倒的原话，永不覆盖） |
| clarified_title | string | 澄清后的任务名（可为空） |
| clarified_action | string | 行为化的"下一步动作"（Task Clarifier 产出，动词开头） |
| status | enum | `inbox` → `clarified` → `ready` → `in_progress` → `done` / `deferred` |
| priority | enum | `high` / `medium` / `low`（或四象限坐标） |
| time_box | {start?, end?} | 可选起止时间（E03） |
| created_at / updated_at | datetime | 时间戳 |
| linked_method_ids | string[] | 关联使用过的方法 id |
| page_origin | enum | 从哪个页面创建（inbox / clarifier / …） |

### Method

只读参考数据，来自 `ADHD方法库.md`（含方法→页面/工具映射）。

| 字段 | 类型 | 说明 |
|------|------|------|
| method_id | string | 如 `D01` |
| name | string | 方法名 |
| category | enum | A–J |
| problem_states | string[] | 该方法对应的 problem_state（供 AI 路由匹配，见 docs/09） |
| steps | string[] | 核心步骤 |
| page_tool | enum | 对应页面/工具（Home/Inbox/TaskClarifier/StartMode/RescueMode/MethodLibrary，或 `none`） |

### Session

记录"某次应对尝试"（非临床档案，是产品行为记录）。

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 唯一标识 |
| task_id | string | 关联任务 |
| mode | enum | `clarify` / `start` / `rescue` |
| method_id | string | 本次用的主方法 |
| started_at / ended_at | datetime | 起止 |
| timer_seconds | int | 若用了 10 分钟计时器，记录秒数 |
| outcome | enum | `completed` / `stopped` / `continued` |

**关系**：Task ↔ Method 是多对多（通过 Session 落地）；Session 是连接表，不要用 Task.method_id 单字段。

---

## 二、缺口清单与解决方案

### 缺口 1：方法库缺"对应页面/工具"字段
- **影响**：Codex 无法把方法落到具体页面/工具。
- **解决**：已在 `ADHD方法库.md` 末尾补"方法→页面/工具映射"。docs/08、docs/09 都依赖它。**开发时以该映射为准。**

### 缺口 2：6 个页面的用户流程/状态未定义
- **影响**：Codex 需自行猜测页面行为。
- **解决**：docs/08 逐页定义了目的/入口/组件/动作/状态/空态/错误态/下一步/连接。**照 08 实现。**

### 缺口 3：AI 的输入/输出未定义
- **影响**：Codex 会把 AI 做成泛聊天。
- **解决**：docs/09 定义了 `自然语言 → intent → problem_state → method → tool/action` 的固定管道 + JSON 契约。**AI 只做这一步，不做自由对话。**

### 缺口 4：功能命名不统一
- **影响**：文档间名词漂移（如"启动模式"vs"Start Mode"）。
- **解决**：全项目统一用英文页面名：`Home`、`Inbox`、`Task Clarifier`、`Start Mode`、`Rescue Mode`、`Method Library`。代码中路由/枚举也用此拼写。方法用 `method_id`（A01–J13）引用，不要用中文名当键。

### 缺口 5：方法 ↔ problem_state ↔ intent 的映射未定义
- **影响**：AI 无法路由。
- **解决**：docs/09 给出映射表与 JSON 示例。

### 缺口 6：docs/01–05 缺失
- **影响**：Codex 可能寻找不存在的文件。
- **解决**：**不要寻找/等待 01–05**。以 README + 06–09 + `ADHD方法库.md` 为准（README 已声明）。

### 缺口 7：错误/恢复路径缺统一口径
- **影响**：各页错误态文案不一致，可能冒犯用户。
- **解决**：统一用"应对偏移可恢复"框架，禁用指责口吻。具体错误态文案见 docs/08 各页。

---

## 三、实现顺序建议（给 Codex）

1. 数据层：按上文 Task/Method/Session 建模型（本地存储，Method 为静态 JSON）。
2. Inbox + Home（捕获→今日清单闭环）。
3. Task Clarifier（确定性引导）。
4. Start Mode（计时器 + 降门槛）。
5. Method Library（只读展示）。
6. Rescue Mode（恢复流程）。
7. AI 层（按 docs/09 的路由接，核心流程须在无 AI 时可用）。

---

## 四、技术栈（已确定，Codex 直接用，不要自行改选型）

| 项 | 选择 | 说明 |
|----|------|------|
| 框架 | Vite + React + TypeScript | 最小、无后端 |
| 状态 | React Context（不引 Redux） | 够用；嫌啰嗦可用 Zustand |
| 持久化 | localStorage（JSON 序列化） | MVP 够用；数据量大再换 IndexedDB |
| 方法数据 | `methods/methods.json` 静态 import | 只读，不打进数据库 |
| 样式 | Tailwind CSS 或普通 CSS | 二选一，别上重型组件库 |
| 路由 | React Router 或简单 hash 路由 | 6 页 + 方法详情 |

**红线**：不引入后端、不做账号、不上 Next.js/SSR、不做复杂状态库、不做移动端原生。这是**单用户本地工具**。
