import {
  CalendarPlus,
  Check,
  Inbox,
  ListFilter,
  Mic,
  MicOff,
  Send,
  Timer
} from "lucide-react";
import {
  type FormEvent,
  useMemo,
  useRef,
  useState
} from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { useApp } from "../context/AppContext";
import { detectReferral, type ReferralResult } from "../lib/safety";
import { useRouter } from "../router";
import type { Task } from "../types";
import { ReferralNotice } from "../components/ui";

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function InboxPage() {
  const { navigate } = useRouter();
  const { tasks, createTask, markToday, deferTask } = useApp();
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState("");
  const [limitMessage, setLimitMessage] = useState("");
  const [listening, setListening] = useState(false);
  const [referral, setReferral] = useState<ReferralResult | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const inboxTasks = useMemo(
    () =>
      tasks.filter((task) =>
        ["inbox", "deferred"].includes(task.status)
      ),
    [tasks]
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    const safety = detectReferral(value);
    if (safety) {
      setReferral(safety);
      return;
    }
    const task = createTask(value, "inbox");
    if (!task) {
      setFeedback("保存没有完成，输入内容已保留。可以再试一次。");
      return;
    }
    setText("");
    setReferral(null);
    setFeedback("已放进任务收集，原始文字保持不变。");
    window.setTimeout(() => setFeedback(""), 2400);
    inputRef.current?.focus();
  };

  const addToday = (task: Task) => {
    const result = markToday(task.id);
    if (!result.ok) {
      setLimitMessage(result.message ?? "今日清单暂时不能添加。");
      window.setTimeout(() => setLimitMessage(""), 3200);
      return;
    }
    setFeedback("已放进今日清单。");
    window.setTimeout(() => setFeedback(""), 2200);
  };

  const toggleVoice = () => {
    const SpeechRecognitionConstructor = (
      window as unknown as {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
      }
    ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionConstructor) {
      setFeedback("这个浏览器暂时没有语音输入。文字输入照常可用。");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognitionConstructor();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(
        { length: event.results.length },
        (_, index) => event.results[index][0].transcript
      ).join("");
      setText((current) => `${current}${current ? " " : ""}${transcript}`);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  return (
    <>
      <PageHeader
        eyebrow="任务收集"
        title="先把事情倒出来"
        description="不用排序，不用写完整，也不用决定什么时候做。原始文字会保留下来。"
      />

      <section className="capture-panel">
        <form onSubmit={submit}>
          <label htmlFor="inbox-input">现在脑子里有什么？</label>
          <textarea
            id="inbox-input"
            ref={inputRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="例如：写季度报告、给妈妈回电话、整理书桌……"
            rows={3}
            autoFocus
          />
          <div className="capture-panel__actions">
            <button
              type="button"
              className={`button button--secondary${listening ? " button--active" : ""}`}
              onClick={toggleVoice}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}
              {listening ? "停止语音" : "语音输入"}
            </button>
            <button
              type="submit"
              className="button button--primary"
              disabled={!text.trim()}
            >
              <Send size={16} />
              放进任务收集
            </button>
          </div>
        </form>
        {feedback ? (
          <p className="form-feedback" role="status">
            <Check size={15} />
            {feedback}
          </p>
        ) : null}
        {limitMessage ? (
          <p className="form-feedback form-feedback--warning" role="alert">
            {limitMessage}
          </p>
        ) : null}
        {referral ? <ReferralNotice referral={referral} compact /> : null}
      </section>

      <Section
        title="待处理"
        description={`${inboxTasks.length} 条任务保持原样，等你决定下一步。`}
      >
        {inboxTasks.length === 0 ? (
          <EmptyState
            title="任务收集是空的"
            description="把想做的事、怕忘的事都倒进来，不用现在做。"
            icon={<Inbox size={22} />}
          />
        ) : (
          <ul className="inbox-list">
            {inboxTasks.map((task) => (
              <li key={task.id} className="inbox-item">
                <div className="inbox-item__copy">
                  <p>{task.raw_text}</p>
                  <span>
                    {task.status === "deferred" ? "稍后" : "待处理"} ·{" "}
                    {formatCapturedAt(task.created_at)}
                  </span>
                </div>
                <div className="inbox-item__actions">
                  <button
                    type="button"
                    className="button button--compact"
                    onClick={() => addToday(task)}
                    disabled={task.is_today}
                  >
                    <CalendarPlus size={15} />
                    {task.is_today ? "已在今日" : "标记今日"}
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--compact"
                    onClick={() => navigate(`/clarify?taskId=${task.id}`)}
                  >
                    <ListFilter size={15} />
                    去澄清
                  </button>
                  <button
                    type="button"
                    className="button button--ghost button--compact"
                    onClick={() => deferTask(task.id)}
                    disabled={task.status === "deferred"}
                  >
                    <Timer size={15} />
                    稍后
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function formatCapturedAt(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
