export type Page =
  | "assistant"
  | "tasks"
  | "home"
  | "inbox"
  | "task_clarifier"
  | "task_detail"
  | "ai_clarifier"
  | "ai_planner"
  | "start_mode"
  | "rescue_mode"
  | "method_library";

export type TaskStatus =
  | "inbox"
  | "clarified"
  | "ready"
  | "in_progress"
  | "done"
  | "deferred";

export type Priority = "high" | "medium" | "low";

export type Quadrant =
  | "urgent_important"
  | "important"
  | "urgent"
  | "later";

export interface ClarificationStep {
  id: string;
  text: string;
  done: boolean;
}

export type ClarificationState = "draft" | "clarifying" | "ready";

export interface TaskNode {
  id: string;
  parent_id: string | null;
  level: "goal" | "deliverable" | "work_package" | "action";
  title: string;
  action?: string;
  criteria?: string;
  minutes?: number;
  materials: string[];
  start_cue?: string;
  stop_point?: string;
  dependencies: string[];
  clarification_state?: ClarificationState;
  status: "todo" | "in_progress" | "done" | "deferred";
  order: number;
}

export interface TaskAttachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  excerpt: string;
  truncated: boolean;
}

export interface TaskContractItem {
  id: string;
  label: string;
  value: string;
  state: "confirmed" | "inferred" | "unknown";
}

export interface DistractionEvent {
  id: string;
  task_id: string;
  node_id?: string;
  session_id?: string;
  trigger: string;
  behavior: string;
  next_plan: string;
  created_at: string;
}

export interface Task {
  id: string;
  raw_text: string;
  clarified_title: string;
  clarified_action: string;
  status: TaskStatus;
  priority: Priority;
  quadrant?: Quadrant;
  is_today: boolean;
  time_box: {
    start?: string;
    end?: string;
  };
  created_at: string;
  updated_at: string;
  linked_method_ids: string[];
  page_origin: Page;
  steps: ClarificationStep[];
  resume_action?: string;
  completion_criteria?: string;
  start_cue?: string;
  stop_point?: string;
  task_tree?: TaskNode[];
  selected_node_id?: string;
  attachments?: TaskAttachment[];
  distraction_events?: DistractionEvent[];
  ai_meta?: {
    generated_at: string;
    model: string;
    transcript_turns: number;
    assumptions: string[];
    unknowns: string[];
    contract_items?: TaskContractItem[];
    skeleton_confirmed?: boolean;
    support_message?: string;
  };
}

export interface DailyPlan {
  date: string;
  anchor_task_id: string | null;
  anchor_node_id?: string | null;
  optional_task_ids: string[];
  optional_node_ids?: string[];
  start_time: string;
  end_time: string;
  buffer_minutes: number;
  review_time: string;
  fallback_action: string;
  summary: string;
  created_at: string;
}

export type SessionMode = "clarify" | "start" | "rescue";
export type SessionOutcome = "completed" | "stopped" | "continued";

export interface Session {
  id: string;
  task_id: string;
  mode: SessionMode;
  method_id: string;
  started_at: string;
  ended_at?: string;
  timer_seconds: number;
  outcome: SessionOutcome | null;
}

export type MethodCategory = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J";

export interface Method {
  id: string;
  name: string;
  category: MethodCategory;
  category_label: string;
  one_liner: string;
  problem_states: string[];
  when_to_use: string;
  trigger_signals: string[];
  steps: string[];
  page: Page;
  tool: string;
  referral: boolean;
  confidence: "high" | "medium";
  source_chapter: string;
  source_page: string;
}

export type Intent =
  | "capture"
  | "clarify"
  | "start"
  | "rescue"
  | "plan"
  | "focus"
  | "learn";

export type ProblemState =
  | "task_vague"
  | "task_too_large"
  | "cant_start"
  | "low_motivation"
  | "overwhelmed"
  | "distracted"
  | "derailed"
  | "low_energy"
  | "decision_paralysis"
  | "forgot";

export type RouteAction =
  | "open_inbox"
  | "open_task_clarifier"
  | "open_start_mode"
  | "open_rescue_mode"
  | "open_method_library"
  | "open_four_quadrant"
  | "start_timer"
  | "create_task"
  | "show_method"
  | "open_ai_clarifier"
  | "open_ai_planner";

export interface RouteResult {
  input: string;
  intent: Intent | null;
  problemState: ProblemState | null;
  methodId: string | null;
  action: RouteAction;
  payload?: Record<string, unknown>;
}
