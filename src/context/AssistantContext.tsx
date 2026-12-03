import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";
import { createId } from "../lib/id";
import {
  routeAssistantMessage,
  type AssistantRouteResult
} from "../lib/interview";
import { localDateKey } from "../lib/date";
import { storageKey } from "../lib/storage";
import { useRouter } from "../router";
import type { Task } from "../types";
import { useApp } from "./AppContext";

export type AssistantUiState =
  | "idle"
  | "listening"
  | "thinking"
  | "ready"
  | "success"
  | "error";

export type AssistantActionStatus =
  | "idle"
  | "running"
  | "done"
  | "undone"
  | "error";

export interface AssistantTurn {
  id: string;
  user: string;
  response?: AssistantRouteResult;
  error?: string;
  actionStatus: AssistantActionStatus;
  actionError?: string;
  createdTaskId?: string;
  createdTaskTitle?: string;
  createdTaskSnapshot?: Task;
  createdAt: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string; isFinal?: boolean }>
        >;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

interface AssistantContextValue {
  assistantState: AssistantUiState;
  reportAssistantState: (state: AssistantUiState) => void;
  quickText: string;
  setQuickText: (value: string) => void;
  turns: AssistantTurn[];
  quickLoading: boolean;
  listening: boolean;
  recordingSeconds: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  transitionMessage: string;
  hintVisible: boolean;
  dismissHint: () => void;
  startVoice: () => void;
  stopVoice: () => void;
  sendMessage: (value: string) => Promise<void>;
  runAction: (turnId: string) => Promise<void>;
  undoAction: (turnId: string) => void;
  continueClarify: (turnId: string) => void;
  openTasks: (turnId?: string) => void;
  navigateWithTransition: (path: string, message: string) => void;
}

const HINT_KEY = storageKey("assistant_hint_seen");
const TURNS_KEY = storageKey("assistant_turns");
const AssistantContext = createContext<AssistantContextValue | null>(null);

const quickSuggestions = [
  "我有一件事要记",
  "我不知道怎么开始",
  "帮我安排明天",
  "我现在卡住了"
];

function readTurns(): AssistantTurn[] {
  try {
    const raw = window.localStorage.getItem(TURNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AssistantTurn[];
    return Array.isArray(parsed)
      ? parsed
          .filter(
            (turn) =>
              turn &&
              typeof turn === "object" &&
              typeof turn.id === "string" &&
              typeof turn.user === "string"
          )
          .slice(-8)
      : [];
  } catch {
    return [];
  }
}

function fallbackRoute(text: string): AssistantRouteResult {
  if (/安排|明天|后天|日程|几点|有空/.test(text)) {
    return {
      action: "open_schedule",
      message: "我先带你去安排这一天，只选少量重点。",
      support_message: "不用先把整天想清楚，先确定哪一段时间最值得保住。",
      suggested_replies: ["安排今天", "安排明天", "先看已有任务"]
    };
  }
  if (/卡住|不想|烦|崩|动不了|拖延/.test(text)) {
    return {
      action: "open_rescue",
      message: "先不从头责备自己，我带你去重新接上。",
      support_message: "卡住不代表你做不到，可能只是现在这一步还不够小。",
      suggested_replies: ["我分心了", "我不知道从哪开始", "先做两分钟"]
    };
  }
  if (/记|别忘了|要做|完成|准备|提交/.test(text)) {
    return {
      action: "capture",
      message: "我先按你的原话整理成一条任务。",
      support_message: "先放到页面上，不用现在把所有细节想明白。",
      capture_text: text,
      capture_title: text,
      suggested_replies: ["确认记到任务", "记下后继续拆", "稍后再处理"]
    };
  }
  if (/开始|下一步|任务|做/.test(text)) {
    return {
      action: "open_tasks",
      message: "我去任务里找当前最合适的一小步。",
      support_message: "现在只看一个动作，不需要同时处理整项任务。",
      suggested_replies: ["看今天的任务", "看任务库", "回到助理"]
    };
  }
  return {
    action: "answer",
    message: "你可以直接告诉我现在想做什么，我会把它变成下一步。",
    support_message: "说不完整也没关系，我会先帮你收成一个能处理的意思。",
    suggested_replies: quickSuggestions.slice(0, 3)
  };
}

export function AssistantProvider({ children }: PropsWithChildren) {
  const { location, navigate } = useRouter();
  const { tasks, createTask, updateTask, deleteTask } = useApp();
  const [assistantState, setAssistantState] =
    useState<AssistantUiState>("idle");
  const [quickText, setQuickText] = useState("");
  const [turns, setTurns] = useState<AssistantTurn[]>(readTurns);
  const [quickLoading, setQuickLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [transitionMessage, setTransitionMessage] = useState("");
  const [hintVisible, setHintVisible] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(TURNS_KEY, JSON.stringify(turns.slice(-8)));
    } catch {
      // 本地记录失败不影响主流程
    }
  }, [turns]);

  useEffect(() => {
    if (
      location.path === "/" ||
      location.path === "/assistant" ||
      location.path === "/start"
    ) {
      return;
    }
    let seen = false;
    try {
      seen = Boolean(window.localStorage.getItem(HINT_KEY));
    } catch {
      seen = false;
    }
    if (seen) return;
    const timer = window.setTimeout(() => setHintVisible(true), 2200);
    return () => window.clearTimeout(timer);
  }, [location.path]);

  useEffect(
    () => () => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      recognitionRef.current?.stop();
    },
    []
  );

  const dismissHint = () => {
    setHintVisible(false);
    try {
      window.localStorage.setItem(HINT_KEY, "1");
    } catch {
      // 忽略
    }
  };

  const finishVoice = () => {
    setListening(false);
    setAssistantState("idle");
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setRecordingSeconds(0);
  };

  const stopVoice = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.stop();
    finishVoice();
  };

  const startVoice = () => {
    const SpeechRecognitionConstructor =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecognitionLike;
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) {
      setTurns((current) => [
        ...current,
        {
          id: createId("assistant-turn"),
          user: "",
          error: "当前浏览器不支持语音输入，可以直接打字。",
          actionStatus: "idle",
          createdAt: new Date().toISOString()
        }
      ]);
      return;
    }
    const recognition = new SpeechRecognitionConstructor();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(
        { length: event.results.length - event.resultIndex },
        (_, index) => event.results[event.resultIndex + index][0]
      )
        .filter((result) => result.isFinal !== false)
        .map((result) => result.transcript)
        .join("");
      if (!transcript) return;
      setQuickText((current) => `${current}${current ? " " : ""}${transcript}`);
    };
    recognition.onend = finishVoice;
    recognition.onerror = () => {
      stopVoice();
      setTurns((current) => [
        ...current,
        {
          id: createId("assistant-turn"),
          user: "",
          error: "语音识别没有完成，可以直接打字。",
          actionStatus: "idle",
          createdAt: new Date().toISOString()
        }
      ]);
    };
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
    setAssistantState("listening");
    setRecordingSeconds(0);
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
    }
    recordingTimerRef.current = window.setInterval(() => {
      setRecordingSeconds((current) => {
        const next = current + 1;
        if (next >= 60) {
          recognition.stop();
          return 60;
        }
        return next;
      });
    }, 1000);
  };

  const updateTurn = (
    turnId: string,
    patch: Partial<AssistantTurn>
  ) => {
    setTurns((current) =>
      current.map((turn) =>
        turn.id === turnId ? { ...turn, ...patch } : turn
      )
    );
  };

  const sendMessage = async (value: string) => {
    const text = value.trim();
    if (!text || quickLoading) return;
    const turnId = createId("assistant-turn");
    setQuickLoading(true);
    setAssistantState("thinking");
    setQuickText("");
    setTurns((current) => [
      ...current.slice(-7),
      {
        id: turnId,
        user: text,
        actionStatus: "idle",
        createdAt: new Date().toISOString()
      }
    ]);
    try {
      const response = await routeAssistantMessage({
        text,
        currentDate: localDateKey(),
        currentPage: location.path,
        tasks
      });
      updateTurn(turnId, { response });
      setAssistantState(response.action === "answer" ? "ready" : "success");
    } catch {
      updateTurn(turnId, { response: fallbackRoute(text) });
      setAssistantState("error");
    } finally {
      setQuickLoading(false);
    }
  };

  const navigateWithTransition = (path: string, message: string) => {
    setTransitionMessage(message);
    setDrawerOpen(false);
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      navigate(path);
      window.setTimeout(() => setTransitionMessage(""), 700);
    }, 420);
  };

  const runAction = async (turnId: string) => {
    const turn = turns.find((item) => item.id === turnId);
    const response = turn?.response;
    if (!turn || !response) return;

    if (response.action === "capture") {
      updateTurn(turnId, {
        actionStatus: "running",
        actionError: undefined
      });
      setAssistantState("thinking");
      const rawText = (response.capture_text || turn.user).trim();
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      const task = createTask(rawText, "assistant");
      if (!task) {
        updateTurn(turnId, {
          actionStatus: "error",
          actionError: "没有保存成功，请重试。"
        });
        setAssistantState("error");
        return;
      }
      const taskTitle = response.capture_title || rawText;
      updateTask(task.id, {
        clarified_title: taskTitle,
        ai_meta: {
          generated_at: new Date().toISOString(),
          model: "deepseek-chat",
          transcript_turns: 1,
          assumptions: [],
          unknowns: ["下一步动作尚未确认"]
        }
      });
      updateTurn(turnId, {
        actionStatus: "done",
        createdTaskId: task.id,
        createdTaskTitle: taskTitle,
        createdTaskSnapshot: task
      });
      setAssistantState("success");
      return;
    }

    if (response.action === "clarify_task" && response.task_id) {
      navigateWithTransition(
        `/assistant?mode=clarify&taskId=${response.task_id}`,
        "正在带你去拆解这个任务"
      );
      return;
    }
    if (response.action === "open_tasks") {
      navigateWithTransition("/tasks", "正在带你去查看当前下一步");
      return;
    }
    if (response.action === "open_schedule") {
      const query = response.plan_date
        ? `?date=${encodeURIComponent(response.plan_date)}`
        : "";
      navigateWithTransition(`/schedule${query}`, "正在带你去安排这一天");
      return;
    }
    if (response.action === "open_rescue") {
      navigateWithTransition("/rescue", "正在带你去重新接上");
    }
  };

  const undoAction = (turnId: string) => {
    const turn = turns.find((item) => item.id === turnId);
    if (!turn?.createdTaskId) return;
    deleteTask(turn.createdTaskId);
    updateTurn(turnId, {
      actionStatus: "undone",
      actionError: undefined
    });
    setAssistantState("ready");
  };

  const continueClarify = (turnId: string) => {
    const turn = turns.find((item) => item.id === turnId);
    if (!turn?.createdTaskId) return;
    navigateWithTransition(
      `/assistant?mode=clarify&taskId=${turn.createdTaskId}`,
      `正在带你去拆“${turn.createdTaskTitle ?? "这条任务"}”`
    );
  };

  const openTasks = (turnId?: string) => {
    const turn = turnId
      ? turns.find((item) => item.id === turnId)
      : undefined;
    navigateWithTransition(
      "/tasks",
      turn?.createdTaskTitle
        ? `“${turn.createdTaskTitle}”已放进我的任务`
        : "正在带你去我的任务"
    );
  };

  return (
    <AssistantContext.Provider
      value={{
        assistantState,
        reportAssistantState: setAssistantState,
        quickText,
        setQuickText,
        turns,
        quickLoading,
        listening,
        recordingSeconds,
        drawerOpen,
        setDrawerOpen,
        transitionMessage,
        hintVisible,
        dismissHint,
        startVoice,
        stopVoice,
        sendMessage,
        runAction,
        undoAction,
        continueClarify,
        openTasks,
        navigateWithTransition
      }}
    >
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant() {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside AssistantProvider");
  return value;
}
