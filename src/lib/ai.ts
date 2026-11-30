import { methods } from "../data/methods";
import { detectReferral, type ReferralResult } from "./safety";
import type {
  Page,
  ProblemState,
  RouteAction,
  RouteResult,
  Intent
} from "../types";

const intents: Intent[] = [
  "capture",
  "clarify",
  "start",
  "rescue",
  "plan",
  "focus",
  "learn"
];

const problemStates: ProblemState[] = [
  "task_vague",
  "task_too_large",
  "cant_start",
  "low_motivation",
  "overwhelmed",
  "distracted",
  "derailed",
  "low_energy",
  "decision_paralysis",
  "forgot"
];

const actions: RouteAction[] = [
  "open_inbox",
  "open_task_clarifier",
  "open_start_mode",
  "open_rescue_mode",
  "open_method_library",
  "open_four_quadrant",
  "start_timer",
  "create_task",
  "show_method"
];

export interface RouteInput {
  text: string;
  currentPage: Page;
  activeTaskId?: string;
}

export type RouteAttempt =
  | { status: "routed"; result: RouteResult }
  | { status: "referral"; referral: ReferralResult }
  | { status: "unavailable" }
  | { status: "invalid" };

export function aiConfigured() {
  return __DEEPSEEK_ENABLED__;
}

export async function route(input: RouteInput): Promise<RouteAttempt> {
  const referral = detectReferral(input.text);
  if (referral) return { status: "referral", referral };
  if (!aiConfigured()) return { status: "unavailable" };

  const requestBody = {
    model: "deepseek-chat",
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "你是 ADHD 自助工具的路由器。只返回 JSON，不要解释。无法判断 intent 时 intent 和 problemState 返回 null。"
      },
      {
        role: "user",
        content: buildPrompt(input)
      }
    ]
  };
  const apiBase = (
    import.meta.env.VITE_DEEPSEEK_API_BASE || "/api/deepseek"
  ).replace(/\/+$/, "");
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${apiBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    if (!response.ok) return { status: "unavailable" };
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return { status: "invalid" };

    const parsed = JSON.parse(raw) as Partial<RouteResult>;
    const validated = validateRouteResult(parsed, input);
    return validated
      ? { status: "routed", result: validated }
      : { status: "invalid" };
  } catch {
    return { status: "invalid" };
  } finally {
    window.clearTimeout(timeout);
  }
}

function buildPrompt(input: RouteInput) {
  return [
    `用户原话：${input.text}`,
    `当前页面：${input.currentPage}`,
    `当前任务：${input.activeTaskId ?? "无"}`,
    "可用 intent: capture | clarify | start | rescue | plan | focus | learn",
    `可用 problem_state: ${problemStates.join(" | ")}`,
    `可用 action: ${actions.join(" | ")}`,
    '只输出 {"intent":..., "problem_state":..., "methodId":..., "action":..., "payload":...}'
  ].join("\n");
}

function validateRouteResult(
  value: Partial<RouteResult>,
  input: RouteInput
): RouteResult | null {
  if (!value.action || !actions.includes(value.action)) return null;
  if (value.intent && !intents.includes(value.intent)) return null;
  if (value.problemState && !problemStates.includes(value.problemState)) return null;
  if (value.methodId && !methods.some((method) => method.id === value.methodId)) {
    return null;
  }

  return {
    input: input.text,
    intent: value.intent ?? null,
    problemState: value.problemState ?? null,
    methodId: value.methodId ?? null,
    action: value.action,
    payload: value.payload
  };
}
