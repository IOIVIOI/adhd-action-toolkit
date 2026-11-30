import type { DailyPlan, Task } from "../types";

export interface InterviewMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ClarifyQuestion {
  status: "question";
  message: string;
  options: string[];
  slot: string;
}

export interface ClarifyReady {
  status: "ready";
  summary: string;
  clarified_title: string;
  clarified_action: string;
  minutes: number;
  criteria: string;
  materials: string[];
  start_cue: string;
  stop_point: string;
  steps: string[];
  assumptions: string[];
  unknowns: string[];
}

export type ClarifyTurn = ClarifyQuestion | ClarifyReady;

export interface PlanInterviewInput {
  tasks: Task[];
  availableTime: string;
  fixedCommitments: string;
  energy: "low" | "medium" | "high";
  reviewTime: string;
}

export interface PlanInterviewResult {
  anchor_task_id: string | null;
  optional_task_ids: string[];
  start_time: string;
  end_time: string;
  buffer_minutes: number;
  review_time: string;
  fallback_action: string;
  summary: string;
}

function apiBase() {
  return (import.meta.env.VITE_DEEPSEEK_API_BASE || "/api/deepseek").replace(
    /\/+$/,
    ""
  );
}

async function callJson<T>(system: string, user: string): Promise<T> {
  if (!__DEEPSEEK_ENABLED__) {
    throw new Error("AI 未配置，请先使用手动流程。");
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${apiBase()}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "deepseek-chat",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ]
      })
    });
    if (!response.ok) throw new Error("AI 请求失败");
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error("AI 没有返回结果");
    return JSON.parse(raw) as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function clarifyInterviewTurn(input: {
  taskText: string;
  location: string;
  materials: string;
  messages: InterviewMessage[];
  turn: number;
}): Promise<ClarifyTurn> {
  const transcript = input.messages
    .map((message) => `${message.role === "user" ? "用户" : "AI"}：${message.content}`)
    .join("\n");
  const forcedReady = input.turn >= 4;
  const result = await callJson<ClarifyTurn>(
    [
      "你是 ADHD 自助网站中的任务澄清访谈器，不是开放聊天机器人。",
      "目标：通过最少的问题，收集足够信息，生成一个现在能开始的当前动作。",
      "每次只问一个问题，并提供 2–4 个可直接点选的回答。",
      "最多 4 轮；第 4 轮必须给最终动作。",
      "不诊断 ADHD，不评价自律或人格，不编造课程要求。",
      "不确定的信息写入 unknowns。",
      "只返回 JSON，不返回 Markdown。"
    ].join("\n"),
    [
      `任务原话：${input.taskText}`,
      `当前地点：${input.location}`,
      `手边材料：${input.materials}`,
      `当前轮数：${input.turn}`,
      forcedReady ? "现在必须输出 status=ready。" : "信息不足则输出 status=question。",
      "对话记录：",
      transcript || "（还没有）",
      "",
      "question 结构：",
      '{"status":"question","message":"只问一个问题","options":["选项1","选项2"],"slot":"deliverable|criteria|context|blocker|energy"}',
      "ready 结构：",
      '{"status":"ready","summary":"我理解的是……","clarified_title":"","clarified_action":"","minutes":5,"criteria":"","materials":[],"start_cue":"","stop_point":"","steps":[],"assumptions":[],"unknowns":[]}',
      "动作必须是动词开头；criteria 必须可见；minutes 2–10。"
    ].join("\n")
  );
  validateClarifyTurn(result);
  return result;
}

function validateClarifyTurn(result: ClarifyTurn) {
  if (result.status === "question") {
    if (
      !result.message ||
      !Array.isArray(result.options) ||
      result.options.length < 2
    ) {
      throw new Error("AI 提问格式不完整");
    }
    return;
  }
  if (
    !result.clarified_title ||
    !result.clarified_action ||
    !result.criteria ||
    !Array.isArray(result.steps)
  ) {
    throw new Error("AI 澄清结果格式不完整");
  }
  const rawSteps: unknown[] = result.steps;
  result.steps = rawSteps
    .map((step: unknown) =>
      typeof step === "string"
        ? step
        : typeof step === "object" &&
            step !== null &&
            "text" in step
          ? String((step as { text?: unknown }).text ?? "")
          : ""
    )
    .filter(Boolean);
  result.materials = Array.isArray(result.materials) ? result.materials.map(String) : [];
  result.assumptions = Array.isArray(result.assumptions)
    ? result.assumptions.map(String)
    : [];
  result.unknowns = Array.isArray(result.unknowns)
    ? result.unknowns.map(String)
    : [];
}

export async function planDayWithAI(
  input: PlanInterviewInput
): Promise<PlanInterviewResult> {
  const taskSummary = input.tasks.slice(0, 12).map((task) => ({
    id: task.id,
    raw_text: task.raw_text,
    clarified_action: task.clarified_action,
    status: task.status,
    priority: task.priority,
    is_today: task.is_today
  }));
  const result = await callJson<PlanInterviewResult>(
    [
      "你是 ADHD 自助网站中的每日计划访谈器。",
      "只从用户已有任务中选择，不创建新任务，不编造截止日期。",
      "默认 1 个锚点任务、最多 3 个主任务、硬上限 5 个。",
      "必须留缓冲，必须有低能量备用动作和复盘点。",
      "只返回 JSON，不返回 Markdown。"
    ].join("\n"),
    [
      `可用时间：${input.availableTime}`,
      `固定安排：${input.fixedCommitments || "未填写"}`,
      `当前能量：${input.energy}`,
      `期望复盘时间：${input.reviewTime}`,
      "候选任务：",
      JSON.stringify(taskSummary, null, 2),
      "",
      "返回结构：",
      '{"anchor_task_id":"任务id或null","optional_task_ids":[],"start_time":"10:00","end_time":"10:25","buffer_minutes":15,"review_time":"20:00","fallback_action":"只做2分钟的动作","summary":"今天的安排原则"}'
    ].join("\n")
  );
  const validIds = new Set(input.tasks.map((task) => task.id));
  result.anchor_task_id =
    result.anchor_task_id && validIds.has(result.anchor_task_id)
      ? result.anchor_task_id
      : null;
  result.optional_task_ids = Array.isArray(result.optional_task_ids)
    ? result.optional_task_ids.filter((id) => validIds.has(id)).slice(0, 4)
    : [];
  result.buffer_minutes = Math.max(5, Number(result.buffer_minutes) || 15);
  result.summary = result.summary || "今天只保证一个锚点，其余留有余量。";
  return result;
}

export function toDailyPlan(result: PlanInterviewResult): DailyPlan {
  return {
    date: new Date().toISOString().slice(0, 10),
    anchor_task_id: result.anchor_task_id,
    optional_task_ids: result.optional_task_ids,
    start_time: result.start_time,
    end_time: result.end_time,
    buffer_minutes: result.buffer_minutes,
    review_time: result.review_time,
    fallback_action: result.fallback_action,
    summary: result.summary,
    created_at: new Date().toISOString()
  };
}
