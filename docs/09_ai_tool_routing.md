# 09 — AI → Tool 路由说明

> AI 只做**一步结构化路由**，不做自由对话。核心流程必须能在无 AI 时跑通（确定性工具层独立工作）。
>
> 管道固定为：
>
> **用户自然语言 → intent（意图）→ problem_state（问题状态）→ method（方法）→ tool/action（工具/动作）**

---

## 一、固定枚举

### intent（意图）

| intent | 含义 |
|--------|------|
| `capture` | 想记下一件事 / 倾倒任务 |
| `clarify` | 任务太模糊/太大，想搞清楚 |
| `start` | 想开始一个任务 |
| `rescue` | 卡住了 / 在逃避 / 偏离轨道 |
| `plan` | 想安排/排序一天 |
| `focus` | 老分心，想专注 |
| `learn` | 想了解某个应对方法 |

### problem_state（问题状态）

| problem_state | 含义 |
|---------------|------|
| `task_vague` | 任务描述抽象、不知道具体做什么 |
| `task_too_large` | 任务太大，无从下手 |
| `cant_start` | 就是迈不出第一步 |
| `low_motivation` | 没动力、没兴致 |
| `overwhelmed` | 事情太多，压力大 |
| `distracted` | 分心 / 在逃避（刷手机等） |
| `derailed` | 中途卡住 / 偏离原计划 |
| `low_energy` | 太累、能量不足 |
| `decision_paralysis` | 在两个选项间纠结、怕选错 |
| `forgot` | 忘了要做 / 怕忘 |

### method（方法，method_id 来自方法库）

| problem_state | 候选 method（按优先级） |
|---------------|------------------------|
| `task_vague` | `B01` 行为化定义 → `B02` 最小第一步 |
| `task_too_large` | `C01` 大任务拆解 → `B03` 倒推 → `B02` 最小第一步 |
| `cant_start` | `D01` 10分钟规则 → `D02` 降低门槛 → `B02` 最小第一步 |
| `low_motivation` | `D03` 制造动机 → `D02` 降低门槛 |
| `overwhelmed` | `G02` 四象限 → `G01` 优先级 → `A02` 今日清单≤5 |
| `distracted` | `F03` 如果-就 → `F04` 刺激控制 → `F01` 带计划进房间 |
| `derailed` | `I03` 应对偏移 → `I01` 更新计划 → `F05` 逃避觉察 |
| `low_energy` | `E07` 规划休息 → `G04` 任务编排 → `J05` 情绪管理 |
| `decision_paralysis` | `G06` 决策模板 |
| `forgot` | `H04` 自动付款 → `H05` 自动提醒 → `A03` 立即记录 |

### tool/action（确定性程序动作）

| action | 含义 |
|--------|------|
| `open_inbox` | 跳转 Inbox |
| `open_task_clarifier` | 跳转 Task Clarifier |
| `open_start_mode` | 跳转 Start Mode |
| `open_rescue_mode` | 跳转 Rescue Mode |
| `open_method_library` | 跳转 Method Library |
| `open_four_quadrant` | 打开四象限视图 |
| `start_timer` | 启动 10 分钟计时器 |
| `create_task` | 创建任务 |
| `show_method` | 展示某方法详情 |

---

## 二、JSON 契约与示例

统一结构：

```json
{
  "input": "用户原话",
  "intent": "...",
  "problem_state": "...",
  "method": "B01",
  "action": "open_task_clarifier",
  "payload": { "task_id": "..." }
}
```

具体示例：

```json
// 1. 任务太大 → 拆解
{ "input": "我要写季度报告，完全不知道从哪开始",
  "intent": "clarify", "problem_state": "task_too_large",
  "method": "C01", "action": "open_task_clarifier" }

// 2. 任务太模糊 → 行为化 + 最小第一步
{ "input": "整理一下房间",
  "intent": "clarify", "problem_state": "task_vague",
  "method": "B01", "action": "open_task_clarifier" }

// 3. 不想开始 → 10 分钟规则
{ "input": "这个报告我不想做，拖了一下午",
  "intent": "start", "problem_state": "cant_start",
  "method": "D01", "action": "open_start_mode" }

// 4. 没动力 → 降门槛
{ "input": "我完全没有力气去锻炼",
  "intent": "start", "problem_state": "low_motivation",
  "method": "D02", "action": "open_start_mode" }

// 5. 分心 → 如果-就预案
{ "input": "我一坐下来就想刷手机",
  "intent": "focus", "problem_state": "distracted",
  "method": "F03", "action": "open_start_mode", "payload": { "setup": "if_then" } }

// 6. 事情太多 → 四象限
{ "input": "我今天有十件事要做，要疯了",
  "intent": "plan", "problem_state": "overwhelmed",
  "method": "G02", "action": "open_four_quadrant" }

// 7. 卡住/逃避 → 救援
{ "input": "我做到一半又跑去刷网页了",
  "intent": "rescue", "problem_state": "derailed",
  "method": "I03", "action": "open_rescue_mode" }

// 8. 怕忘 → 立即记录
{ "input": "记得提醒我周五还信用卡",
  "intent": "capture", "problem_state": "forgot",
  "method": "A03", "action": "create_task" }

// 9. 想了解方法 → 方法库
{ "input": "有什么办法对付拖延？",
  "intent": "learn", "problem_state": null,
  "method": null, "action": "open_method_library" }
```

---

## 三、AI 判断 vs 程序确定性处理（边界）

### 由 AI 判断（语义/个性化，可缺失）

1. **intent 识别**：自然语言 → 意图（capture/clarify/start/rescue/plan/focus/learn）。
2. **problem_state 分类**：在 intent 下判断具体问题状态。
3. **任务语义拆解建议**：模糊任务 → 建议"更小的下一步"（B01/B02/C01 的内容生成）。
4. **自动想法识别**：Rescue 中识别用户写的消极自动想法，标记思维错误类型（J02）。
5. **话术生成**：拒绝/求助/XYZ 表达模板（J06/J07/J13）。

> AI 输出**必须**落入上面的固定枚举与固定动作。AI 不能自行发明新页面、新动作或自由对话。

### 由程序确定性处理（不依赖 AI，必须始终可用）

1. **导航/页面跳转**：所有 `open_*` 动作。
2. **计时器**：600 秒倒计时、继续/停（D01）。
3. **清单操作**：创建/编辑/删除/标记今日/≤5 条硬上限（A02）。
4. **四象限排序**：按紧急×重要坐标拖拽分类（G02）。
5. **提醒/闹钟**：定时触发（H05）。
6. **数据持久化**：Task/Method/Session 的读写（docs/07 模型）。
7. **Session 记录**：计时/模式的起止与结果。
8. **转介提示**：检测到医疗/危机/深层心理信号时，**程序无条件**展示转介提示（不允许 AI 给建议）。

### 关键规则

- **AI 不可用时**：`intent/problem_state/method` 由用户在界面上点选（Start Mode 已有启动方式选择、Rescue Mode 已有"卡在哪"多选），流程照常。AI 只是把"点选"提前成"理解"。
- **AI 输出必须被程序校验**：`action` 不在枚举内 → 丢弃并回退到页面默认流程。
- **转介优先于建议**：任何医疗/危机信号，程序直接转介，AI 不参与。

---

## 四、AI 函数契约（已定 DeepSeek，契约本身 provider 无关）

## 受控多轮访谈扩展

路由之外新增两个受控访谈能力：

- **任务澄清访谈**：最多 4 轮，每轮只问一个问题；结束时返回 `clarified_title / clarified_action / criteria / start_cue / stop_point / steps`。
- **每日计划访谈**：默认 1 个锚点、最多 3 个主任务、硬上限 5 个；返回时间块、缓冲、备用动作和复盘点。

两者仍然只接受结构化 JSON。不开放自由聊天，不新增医疗建议，不编造任务或课程要求。

> AI 供应商已定：**DeepSeek（`deepseek-chat`）**。API 是 OpenAI 兼容格式，`callModel` 走 DeepSeek 端点；之后想换供应商也只改 `callModel` 一行，不改调用方。

### 唯一 AI 入口函数

```ts
interface RouteInput {
  text: string;                 // 用户原话
  currentPage: Page;            // 当前页面
  activeTaskId?: string;        // 当前任务（可选）
}

interface RouteResult {
  intent: Intent | null;            // 7 种之一；null = 识别不出
  problemState: ProblemState | null; // 10 种之一；null = 无匹配
  methodId: string | null;          // 方法库 id（A01–J13）；null = 不需要
  action: Action;                   // 固定枚举；AI 不能自造
  payload?: Record<string, unknown>; // 附加参数（如 task_id、message）
}
```

### 硬约束

1. `action` 只能是第一节的 9 个枚举值，否则程序**丢弃并回退**到默认流程。
2. `methodId` 只能取 `methods/methods.json` 里存在的 id。
3. AI 只返回结构化 JSON，**不做自由文本对话**；要对用户说的一句话放 `payload.message`（程序渲染，AI 不控制导航）。
4. AI 不可用（未配置 / 超时 / 报错）时 `route()` 返回 `null`，页面走默认点选流程。

### 调用方骨架

```ts
async function route(input: RouteInput): Promise<RouteResult | null> {
  if (!aiConfigured()) return null;          // 降级：无 AI
  try {
    const raw = await callModel(buildPrompt(input)); // 换供应商只改这一行
    const parsed = JSON.parse(raw);
    return validate(parsed) ? parsed : null;  // 校验失败回退
  } catch { return null; }
}
```

### prompt 骨架（占位，换供应商再细化）

```
你是 ADHD 自助工具的路由器。用户说了一句话，判断其意图与问题状态。只返回 JSON，不要解释。

可用 intent: capture | clarify | start | rescue | plan | focus | learn
可用 problem_state: task_vague | task_too_large | cant_start | low_motivation | overwhelmed | distracted | derailed | low_energy | decision_paralysis | forgot
可用 action: open_inbox | open_task_clarifier | open_start_mode | open_rescue_mode | open_method_library | open_four_quadrant | start_timer | create_task | show_method

规则：无法判断 intent 时返回 null。只输出 {"intent":..., "problem_state":..., "methodId":..., "action":...}
```

### DeepSeek 接入（已确定）

- **模型**：`deepseek-chat`（通用对话模型，路由判断够用且最便宜；不用 `deepseek-reasoner` 推理模型，更贵更慢）。
- **端点**：`https://api.deepseek.com`，OpenAI 兼容，可直接用 OpenAI SDK 指向该 base_url。
- **鉴权**：环境变量 `DEEPSEEK_API_KEY`，只放在服务端环境文件 `.env`，不要使用 `VITE_` 前缀。
- **本地请求路径**：浏览器请求同源 `/api/deepseek/*`，由 `vite.config.ts` 代理到 DeepSeek，密钥不会进入浏览器代码。
- **成本**：DeepSeek 单价极低；路由调用每次输入几百 token、输出几十 token，实际费用可忽略。
- **降级**：`aiConfigured()` 由 Vite 在构建时判断是否配置了 `DEEPSEEK_API_KEY`；超时/报错走 `route()` 的 try/catch 返回 null，页面默认点选流程。

```ts
// callModel 的 DeepSeek 实现（OpenAI 兼容，示意）
import OpenAI from 'openai';
const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: 'https://api.deepseek.com',
});
async function callModel(prompt: string): Promise<string> {
  const r = await client.chat.completions.create({
    model: 'deepseek-chat',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0,
    response_format: { type: 'json_object' }, // 若该版本支持则用，否则靠 prompt 约束 JSON
  });
  return r.choices[0].message.content ?? '';
}
```
