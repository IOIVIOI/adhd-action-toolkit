import {
  ArrowRight,
  Bot,
  ListChecks,
  Mic,
  MicOff,
  Send,
  Sparkles
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../context/AppContext";
import {
  routeAssistantMessage,
  type AssistantRouteResult
} from "../lib/interview";
import { localDateKey } from "../lib/date";
import { useRouter } from "../router";
import { AIClarifierPage } from "./AIClarifierPage";
import { HomePage } from "./HomePage";
import { InboxPage } from "./InboxPage";

type AssistantMode = "today" | "capture" | "clarify";
type AssistantState =
  | "idle"
  | "listening"
  | "thinking"
  | "ready"
  | "success"
  | "error";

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

interface QuickTurn {
  user: string;
  response?: AssistantRouteResult;
  error?: string;
}

const quickSuggestions = [
  "我有一件事要记",
  "我不知道怎么开始",
  "帮我安排明天",
  "我现在卡住了"
];

function assistantStateCopy(state: AssistantState) {
  if (state === "listening") return "我在听，你慢慢说";
  if (state === "thinking") return "我在整理，不用你一次想清楚";
  if (state === "ready") return "我把下一步整理好了";
  if (state === "success") return "已经向前走了一步";
  if (state === "error") return "这一步没接上，可以重试或自己改";
  return "芽芽 · AI 助理";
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
      message: "我先按你的原话记下这件事，再决定要不要拆。",
      support_message: "先放到页面上，不用现在把所有细节想明白。",
      capture_text: text,
      suggested_replies: ["直接记下来", "记下并拆第一个任务", "稍后再处理"]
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

export function AssistantPage() {
  const { location, navigate } = useRouter();
  const { tasks } = useApp();
  const requested = location.params.get("mode");
  const mode: AssistantMode =
    requested === "capture" || requested === "clarify" ? requested : "today";
  const taskId = location.params.get("taskId");
  const [clarifyTaskId, setClarifyTaskId] = useState<string | undefined>(
    taskId ?? undefined
  );
  const [assistantState, setAssistantState] =
    useState<AssistantState>("idle");
  const [quickText, setQuickText] = useState("");
  const [quickTurn, setQuickTurn] = useState<QuickTurn | null>(null);
  const [quickLoading, setQuickLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [captureDraft, setCaptureDraft] = useState("");
  const [captureVersion, setCaptureVersion] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (taskId) setClarifyTaskId(taskId);
  }, [taskId]);

  useEffect(
    () => () => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
      }
      recognitionRef.current?.stop();
    },
    []
  );

  const openMode = (nextMode: AssistantMode, nextTaskId?: string) => {
    const query = new URLSearchParams({ mode: nextMode });
    if (nextTaskId) query.set("taskId", nextTaskId);
    navigate(`/assistant?${query.toString()}`);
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
      setQuickTurn({
        user: "",
        error: "当前浏览器不支持语音输入，可以直接打字。"
      });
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
      setQuickTurn({
        user: "",
        error: "语音识别没有完成，可以直接打字。"
      });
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

  const runQuickRoute = async (value: string) => {
    const text = value.trim();
    if (!text || quickLoading) return;
    setQuickLoading(true);
    setAssistantState("thinking");
    setQuickTurn({ user: text });
    setQuickText("");
    try {
      const response = await routeAssistantMessage({
        text,
        currentDate: localDateKey(),
        currentPage: mode,
        tasks
      });
      setQuickTurn({ user: text, response });
      setAssistantState(response.action === "answer" ? "ready" : "success");
    } catch {
      const response = fallbackRoute(text);
      setQuickTurn({
        user: text,
        response
      });
      setAssistantState("error");
    } finally {
      setQuickLoading(false);
    }
  };

  const runQuickAction = (response: AssistantRouteResult) => {
    if (response.action === "capture") {
      const nextText = response.capture_text || quickTurn?.user || "";
      setCaptureDraft(nextText);
      setCaptureVersion((version) => version + 1);
      openMode("capture");
      return;
    }
    if (response.action === "clarify_task" && response.task_id) {
      setClarifyTaskId(response.task_id);
      openMode("clarify", response.task_id);
      return;
    }
    if (response.action === "open_tasks") {
      navigate("/tasks");
      return;
    }
    if (response.action === "open_schedule") {
      const query = response.plan_date
        ? `?date=${encodeURIComponent(response.plan_date)}`
        : "";
      navigate(`/schedule${query}`);
      return;
    }
    if (response.action === "open_rescue") {
      navigate("/rescue");
    }
  };

  const actionLabel =
    quickTurn?.response?.action === "capture"
      ? "按这句话记下"
      : quickTurn?.response?.action === "clarify_task"
        ? "去拆这个任务"
        : quickTurn?.response?.action === "open_schedule"
          ? "去安排这一天"
          : quickTurn?.response?.action === "open_rescue"
            ? "带我去重新接上"
            : quickTurn?.response?.action === "open_tasks"
              ? "去看当前下一步"
              : "";

  return (
    <>
      <section
        className={`assistant-hero assistant-hero--${assistantState}${mode === "today" ? "" : " is-compact"}`}
      >
        <div className="assistant-hero__avatar" aria-hidden="true">
          <img
            src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
            alt=""
          />
          <span className="assistant-hero__pulse" />
          <span className="assistant-hero__listening">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div>
          <span className="status-label">
            <Bot size={14} /> {assistantStateCopy(assistantState)}
          </span>
          <h1>{mode === "today" ? "今天想完成什么？" : "我在这里，慢慢说"}</h1>
          <p>说出来就行。我会先整理你的意思，再把你带到正确的位置。</p>
        </div>
      </section>

      <section className="assistant-command" aria-label="直接和芽芽说">
        <div className="assistant-command__head">
          <div>
            <span className="status-label">
              <Sparkles size={14} /> 直接告诉芽芽
            </span>
            <strong>不用学习网页怎么用，说你现在想做什么。</strong>
          </div>
          <small>先理解，再让你确认</small>
        </div>
        <div className="assistant-command__input">
          <input
            value={quickText}
            onChange={(event) => setQuickText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void runQuickRoute(quickText);
            }}
            placeholder="例如：明天下午两小时整理访谈，但我不知道怎么开始"
            aria-label="告诉 AI 你现在想做什么"
          />
          <button
            type="button"
            className={`icon-button${listening ? " is-listening" : ""}`}
            onClick={listening ? stopVoice : startVoice}
            aria-label={listening ? "停止语音输入" : "语音输入"}
          >
            {listening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button
            type="button"
            className="button button--primary button--compact"
            onClick={() => void runQuickRoute(quickText)}
            disabled={!quickText.trim() || quickLoading}
          >
            <Send size={15} />
            {quickLoading ? "整理中" : "发送"}
          </button>
        </div>
        {listening ? (
          <p className="assistant-command__listening">
            正在听 · {recordingSeconds}/60 秒 · 说完后自己点停止
          </p>
        ) : null}
        {!quickTurn ? (
          <div className="assistant-command__suggestions">
            {quickSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void runQuickRoute(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
        {quickTurn ? (
          <div className="assistant-turn" aria-live="polite">
            {quickTurn.user ? (
              <p className="assistant-turn__user">{quickTurn.user}</p>
            ) : null}
            {quickTurn.response ? (
              <div className="assistant-turn__reply">
                <strong>{quickTurn.response.message}</strong>
                {quickTurn.response.support_message ? (
                  <p className="ai-support-note">
                    {quickTurn.response.support_message}
                  </p>
                ) : null}
                {actionLabel ? (
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => runQuickAction(quickTurn.response!)}
                  >
                    {actionLabel}
                    <ArrowRight size={16} />
                  </button>
                ) : null}
                {quickTurn.response.suggested_replies.length ? (
                  <div className="assistant-command__suggestions">
                    {quickTurn.response.suggested_replies.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => void runQuickRoute(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            {quickTurn.error ? (
              <p className="form-error">{quickTurn.error}</p>
            ) : null}
          </div>
        ) : null}
      </section>

      <nav className="assistant-mode-tabs" aria-label="助理功能">
        <button
          type="button"
          className={mode === "today" ? "is-selected" : ""}
          onClick={() => openMode("today")}
        >
          <Sparkles size={16} />
          今天
        </button>
        <button
          type="button"
          className={mode === "capture" ? "is-selected" : ""}
          onClick={() => openMode("capture")}
        >
          <ListChecks size={16} />
          记下
        </button>
        <button
          type="button"
          className={mode === "clarify" ? "is-selected" : ""}
          onClick={() => openMode("clarify", clarifyTaskId)}
        >
          <Sparkles size={16} />
          拆任务
        </button>
      </nav>

      <div hidden={mode !== "today"}>
        <HomePage embedded />
      </div>
      <div hidden={mode !== "capture"}>
        <InboxPage
          key={`capture-${captureVersion}`}
          embedded
          initialText={captureDraft}
          onClarifyTask={(nextTaskId) => {
            setClarifyTaskId(nextTaskId);
            openMode("clarify", nextTaskId);
          }}
        />
      </div>
      <div hidden={mode !== "clarify"}>
        <AIClarifierPage
          key={clarifyTaskId ?? "clarify"}
          embedded
          onAssistantStateChange={setAssistantState}
        />
      </div>
    </>
  );
}
