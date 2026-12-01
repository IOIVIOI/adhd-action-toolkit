import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { createId } from "../lib/id";
import { localDateKey } from "../lib/date";
import { storageKey } from "../lib/storage";
import type {
  ClarificationStep,
  DailyPlan,
  Page,
  Session,
  SessionMode,
  SessionOutcome,
  Task,
  TaskStatus
} from "../types";

const STORAGE_KEY = storageKey("v1");

interface StoredState {
  tasks: Task[];
  sessions: Session[];
  dailyPlans: Record<string, DailyPlan>;
}

interface AppContextValue extends StoredState {
  storageError: string | null;
  retryStorage: () => void;
  createTask: (rawText: string, pageOrigin?: Page) => Task | null;
  updateTask: (taskId: string, patch: Partial<Task>) => void;
  deleteTask: (taskId: string) => void;
  restoreTask: (task: Task) => void;
  markToday: (taskId: string) => { ok: boolean; message?: string };
  removeToday: (taskId: string) => void;
  completeTask: (taskId: string) => void;
  undoComplete: (taskId: string) => void;
  deferTask: (taskId: string) => void;
  saveClarification: (
    taskId: string,
    title: string,
    action: string,
    steps: ClarificationStep[]
  ) => void;
  saveDailyPlan: (plan: DailyPlan) => void;
  getDailyPlan: (date?: string) => DailyPlan | null;
  clearDailyPlan: (date?: string) => void;
  startSession: (taskId: string, mode: SessionMode, methodId: string) => string;
  finishSession: (
    sessionId: string,
    outcome: SessionOutcome,
    timerSeconds?: number
  ) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function emptyState(): StoredState {
  return { tasks: [], sessions: [], dailyPlans: {} };
}

function readState(): StoredState {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return emptyState();
  const parsed = JSON.parse(raw) as Partial<StoredState> & {
    dailyPlan?: DailyPlan | null;
  };
  const dailyPlans =
    parsed.dailyPlans && typeof parsed.dailyPlans === "object"
      ? parsed.dailyPlans
      : {};
  if (parsed.dailyPlan?.date && !dailyPlans[parsed.dailyPlan.date]) {
    dailyPlans[parsed.dailyPlan.date] = parsed.dailyPlan;
  }
  return {
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    dailyPlans
  };
}

function removeTaskFromPlan(plan: DailyPlan, taskId: string): DailyPlan {
  return {
    ...plan,
    anchor_task_id:
      plan.anchor_task_id === taskId ? null : plan.anchor_task_id,
    anchor_node_id:
      plan.anchor_task_id === taskId ? null : plan.anchor_node_id,
    optional_task_ids: plan.optional_task_ids.filter((id) => id !== taskId)
  };
}

export function AppProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<StoredState>(emptyState);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageAttempt, setStorageAttempt] = useState(0);

  useEffect(() => {
    try {
      setState(readState());
      setStorageError(null);
    } catch {
      setStorageError("本地数据加载失败，可以使用重试继续。");
    } finally {
      setStorageReady(true);
    }
  }, [storageAttempt]);

  useEffect(() => {
    if (!storageReady || storageError) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setStorageError("保存没有完成，当前页面内容仍在。可以重试。");
    }
  }, [state, storageError, storageReady]);

  const value = useMemo<AppContextValue>(() => {
    const updateTask = (taskId: string, patch: Partial<Task>) => {
      setState((current) => ({
        ...current,
        tasks: current.tasks.map((task) =>
          task.id === taskId
            ? { ...task, ...patch, updated_at: new Date().toISOString() }
            : task
        )
      }));
    };

    return {
      ...state,
      storageError,
      retryStorage: () => {
        setStorageReady(false);
        setStorageAttempt((attempt) => attempt + 1);
      },
      createTask: (rawText, pageOrigin = "inbox") => {
        const text = rawText.trim();
        if (!text) return null;
        const now = new Date().toISOString();
        const task: Task = {
          id: createId("task"),
          raw_text: text,
          clarified_title: "",
          clarified_action: "",
          status: "inbox",
          priority: "medium",
          is_today: false,
          time_box: {},
          created_at: now,
          updated_at: now,
          linked_method_ids: [],
          page_origin: pageOrigin,
          steps: []
        };
        setState((current) => ({
          ...current,
          tasks: [task, ...current.tasks]
        }));
        return task;
      },
      updateTask,
      deleteTask: (taskId) => {
        setState((current) => ({
          ...current,
          tasks: current.tasks.filter((task) => task.id !== taskId),
          sessions: current.sessions.filter((session) => session.task_id !== taskId)
        }));
      },
      restoreTask: (task) => {
        setState((current) => ({
          ...current,
          tasks: current.tasks.some((item) => item.id === task.id)
            ? current.tasks
            : [task, ...current.tasks]
        }));
      },
      markToday: (taskId) => {
        const task = state.tasks.find((item) => item.id === taskId);
        if (!task) return { ok: false, message: "没有找到这条任务。" };
        if (task.is_today) return { ok: true };
        const todayPlan = state.dailyPlans[localDateKey()];
        const plannedIds = new Set(
          todayPlan
            ? [
                todayPlan.anchor_task_id,
                ...todayPlan.optional_task_ids
              ].filter((id): id is string => Boolean(id))
            : []
        );
        if (plannedIds.has(taskId)) return { ok: true };
        const todayCount = state.tasks.filter(
          (item) => item.is_today || plannedIds.has(item.id)
        ).length;
        if (todayCount >= 5) {
          return {
            ok: false,
            message: "今天清单已经满 5 条。先完成或移出一条，再添加新的。"
          };
        }
        updateTask(taskId, { is_today: true });
        return { ok: true };
      },
      removeToday: (taskId) => {
        updateTask(taskId, { is_today: false });
        const date = localDateKey();
        setState((current) => ({
          ...current,
          dailyPlans: {
            ...current.dailyPlans,
            ...(current.dailyPlans[date]
              ? {
                  [date]: removeTaskFromPlan(
                    current.dailyPlans[date],
                    taskId
                  )
                }
              : {})
          }
        }));
      },
      completeTask: (taskId) => {
        updateTask(taskId, { status: "done", is_today: false });
        const date = localDateKey();
        setState((current) => ({
          ...current,
          dailyPlans: {
            ...current.dailyPlans,
            ...(current.dailyPlans[date]
              ? {
                  [date]: removeTaskFromPlan(
                    current.dailyPlans[date],
                    taskId
                  )
                }
              : {})
          }
        }));
      },
      undoComplete: (taskId) => {
        const task = state.tasks.find((item) => item.id === taskId);
        updateTask(taskId, {
          status: task?.clarified_action ? "clarified" : "inbox",
          is_today: true
        });
      },
      deferTask: (taskId) =>
        updateTask(taskId, { status: "deferred", is_today: false }),
      saveClarification: (taskId, title, action, steps) => {
        const task = state.tasks.find((item) => item.id === taskId);
        const nextMethods = Array.from(
          new Set([...(task?.linked_method_ids ?? []), "B01", "B02"])
        );
        updateTask(taskId, {
          clarified_title: title.trim() || task?.raw_text || "",
          clarified_action: action.trim(),
          steps,
          status: "clarified",
          resume_action: undefined,
          linked_method_ids: nextMethods
        });
      },
      saveDailyPlan: (plan) => {
        setState((current) => ({
          ...current,
          dailyPlans: { ...current.dailyPlans, [plan.date]: plan }
        }));
      },
      getDailyPlan: (date = localDateKey()) => state.dailyPlans[date] ?? null,
      clearDailyPlan: (date = localDateKey()) => {
        setState((current) => {
          const dailyPlans = { ...current.dailyPlans };
          delete dailyPlans[date];
          return { ...current, dailyPlans };
        });
      },
      startSession: (taskId, mode, methodId) => {
        const sessionId = createId("session");
        const session: Session = {
          id: sessionId,
          task_id: taskId,
          mode,
          method_id: methodId,
          started_at: new Date().toISOString(),
          timer_seconds: 0,
          outcome: null
        };
        setState((current) => ({
          ...current,
          sessions: [session, ...current.sessions]
        }));
        return sessionId;
      },
      finishSession: (sessionId, outcome, timerSeconds = 0) => {
        setState((current) => ({
          ...current,
          sessions: current.sessions.map((session) =>
            session.id === sessionId
              ? {
                  ...session,
                  outcome,
                  timer_seconds: timerSeconds,
                  ended_at: new Date().toISOString()
                }
              : session
          )
        }));
      }
    };
  }, [state, storageError]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}

export function taskActionLabel(task: Task) {
  return task.clarified_title || task.clarified_action || task.raw_text;
}

export function taskStatusLabel(status: TaskStatus) {
  const labels: Record<TaskStatus, string> = {
    inbox: "还没拆",
    clarified: "已有下一步",
    ready: "可以开始",
    in_progress: "进行中",
    done: "已完成",
    deferred: "先放着"
  };
  return labels[status];
}
