import {
  CalendarPlus,
  Check,
  Inbox,
  ListFilter,
  Mic,
  MicOff,
  Pencil,
  Play,
  Send,
  Sparkles,
  Trash2,
  Timer
} from "lucide-react";
import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  EmptyState,
  PageHeader,
  Section,
  StatusPills,
  type StatusPillOption
} from "../components/ui";
import { taskStatusLabel, useApp } from "../context/AppContext";
import { detectReferral, type ReferralResult } from "../lib/safety";
import {
  normalizeCapturedTasks,
  type CaptureNormalization
} from "../lib/interview";
import { useRouter } from "../router";
import type { Task, TaskStatus } from "../types";
import { ReferralNotice } from "../components/ui";

const taskStatusOptions: StatusPillOption<TaskStatus>[] = [
  { value: "inbox", label: "还没拆", tone: "neutral" },
  { value: "clarified", label: "已有下一步", tone: "blue" },
  { value: "ready", label: "可以开始", tone: "blue" },
  { value: "in_progress", label: "进行中", tone: "blue" },
  { value: "done", label: "已完成", tone: "green" },
  { value: "deferred", label: "先放着", tone: "amber" }
];

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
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
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function InboxPage({
  onClarifyTask,
  embedded = false,
  initialText = ""
}: {
  onClarifyTask?: (taskId: string, rawText: string) => void;
  embedded?: boolean;
  initialText?: string;
} = {}) {
  const { navigate } = useRouter();
  const { tasks, createTask, markToday, updateTask, deleteTask, restoreTask, deferTask } = useApp();
  const [text, setText] = useState(initialText);
  const [feedback, setFeedback] = useState("");
  const [limitMessage, setLimitMessage] = useState("");
  const [listening, setListening] = useState(false);
  const [referral, setReferral] = useState<ReferralResult | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editRawText, setEditRawText] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editAction, setEditAction] = useState("");
  const [editStatus, setEditStatus] = useState<TaskStatus>("inbox");
  const [deletedTask, setDeletedTask] = useState<Task | null>(null);
  const [normalizing, setNormalizing] = useState(false);
  const [captureReview, setCaptureReview] =
    useState<CaptureNormalization | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const listeningRef = useRef(false);
  const autoNormalizeOnEndRef = useRef(false);
  const textRef = useRef(initialText);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(
    () => () => {
      if (recordingTimerRef.current !== null) {
        window.clearInterval(recordingTimerRef.current);
      }
      recognitionRef.current?.stop();
    },
    []
  );

  const inboxTasks = useMemo(
    () => tasks.slice().sort((a, b) => {
      const statusOrder: Record<TaskStatus, number> = {
        inbox: 0,
        deferred: 1,
        clarified: 2,
        ready: 3,
        in_progress: 4,
        done: 5
      };
      return statusOrder[a.status] - statusOrder[b.status] || b.created_at.localeCompare(a.created_at);
    }),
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
    textRef.current = "";
    setCaptureReview(null);
    setReferral(null);
    setFeedback("已记下来，原始文字保持原样。");
    window.setTimeout(() => setFeedback(""), 2400);
    inputRef.current?.focus();
  };

  const normalizeInput = async (overrideText?: string) => {
    const value = (overrideText ?? text).trim();
    if (!value || normalizing) return;
    const safety = detectReferral(value);
    if (safety) {
      setReferral(safety);
      return;
    }
    setNormalizing(true);
    setFeedback("");
    setReferral(null);
    try {
      const result = await normalizeCapturedTasks({ text: value });
      setCaptureReview(result);
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "暂时没有整理好，可以直接添加任务。"
      );
    } finally {
      setNormalizing(false);
    }
  };

  const confirmReviewedTasks = (continueFirst = false) => {
    if (!captureReview?.tasks.length) return;
    let createdCount = 0;
    let firstCreated: Task | null = null;
    for (const candidate of captureReview.tasks) {
      const task = createTask(candidate.raw_text, "inbox");
      if (!task) continue;
      if (!firstCreated) firstCreated = task;
      createdCount += 1;
      if (
        candidate.title ||
        candidate.deliverable ||
        candidate.constraints?.length ||
        candidate.unknowns.length
      ) {
        updateTask(task.id, {
          clarified_title: candidate.title,
          completion_criteria: candidate.deliverable,
          ai_meta: {
            generated_at: new Date().toISOString(),
            model: "deepseek-chat",
            transcript_turns: 1,
            assumptions: captureReview.assumptions,
            unknowns: candidate.unknowns
          }
        });
      }
    }
    setCaptureReview(null);
    setText("");
    textRef.current = "";
    setFeedback(`已添加 ${createdCount} 个任务。`);
    window.setTimeout(() => setFeedback(""), 2600);
    if (continueFirst && firstCreated) {
      if (onClarifyTask) {
        onClarifyTask(firstCreated.id, firstCreated.raw_text);
      } else {
        navigate(`/ai-clarify?taskId=${firstCreated.id}`);
      }
    }
  };

  const addToday = (task: Task) => {
    const result = markToday(task.id);
    if (!result.ok) {
      setLimitMessage(result.message ?? "今天清单暂时不能添加。");
      window.setTimeout(() => setLimitMessage(""), 3200);
      return;
    }
    setFeedback("已放到今天。");
    window.setTimeout(() => setFeedback(""), 2200);
  };

  const beginEdit = (task: Task) => {
    setEditingTask(task);
    setEditRawText(task.raw_text);
    setEditTitle(task.clarified_title);
    setEditAction(task.clarified_action);
    setEditStatus(task.status);
  };

  const saveEdit = () => {
    if (!editingTask || !editRawText.trim()) return;
    updateTask(editingTask.id, {
      raw_text: editRawText.trim(),
      clarified_title: editTitle.trim(),
      clarified_action: editAction.trim(),
      status: editStatus
    });
    setEditingTask(null);
    setFeedback("任务已更新。");
    window.setTimeout(() => setFeedback(""), 2200);
  };

  const removeTask = (task: Task) => {
    deleteTask(task.id);
    setDeletedTask(task);
    setFeedback("");
  };

  const undoDelete = () => {
    if (!deletedTask) return;
    restoreTask(deletedTask);
    setDeletedTask(null);
  };

  const endVoiceSession = (normalizeAfterStop: boolean) => {
    if (!listeningRef.current) return;
    listeningRef.current = false;
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setListening(false);
    setRecordingSeconds(0);
    if (normalizeAfterStop) {
      window.setTimeout(() => void normalizeInput(textRef.current), 250);
    }
  };

  const stopVoice = (normalizeAfterStop = true) => {
    autoNormalizeOnEndRef.current = normalizeAfterStop;
    recognitionRef.current?.stop();
  };

  const startVoice = () => {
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
      setText((current) => {
        const next = `${current}${current ? " " : ""}${transcript}`;
        textRef.current = next;
        return next;
      });
    };
    recognition.onend = () => {
      const shouldNormalize = autoNormalizeOnEndRef.current;
      autoNormalizeOnEndRef.current = false;
      endVoiceSession(shouldNormalize);
    };
    recognitionRef.current = recognition;
    recognition.start();
    listeningRef.current = true;
    setListening(true);
    setRecordingSeconds(0);
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
    }
    recordingTimerRef.current = window.setInterval(() => {
      setRecordingSeconds((current) => {
        const next = current + 1;
        if (next >= 60) {
          autoNormalizeOnEndRef.current = true;
          recognition.stop();
          return 60;
        }
        return next;
      });
    }, 1000);
  };

  const toggleVoice = () => {
    if (listening) stopVoice(true);
    else startVoice();
  };

  return (
    <>
      {!embedded ? (
        <PageHeader
          eyebrow="记一件事"
          title="先把事情倒出来"
          description="不用排序，不用写完整，也不用决定什么时候做。原始文字会保留下来。"
        />
      ) : null}

      <section className="capture-panel">
        <form onSubmit={submit}>
          <label htmlFor="inbox-input">现在脑子里有什么？</label>
          <textarea
            id="inbox-input"
            ref={inputRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              textRef.current = event.target.value;
            }}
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
              {listening
                ? `停止录音 ${String(recordingSeconds).padStart(2, "0")}/60`
                : "语音输入"}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => void normalizeInput()}
              disabled={!text.trim() || normalizing}
            >
              <Sparkles size={16} />
              {normalizing ? "整理中…" : "AI 帮我整理"}
            </button>
            <button
              type="submit"
              className="button button--primary"
              disabled={!text.trim()}
            >
              <Send size={16} />
              记下来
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
        {captureReview ? (
          <div className="capture-review">
            <div className="capture-review__head">
              <div>
                <span className="status-label">AI 整理结果</span>
                <strong>{captureReview.summary}</strong>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setCaptureReview(null)}
              >
                返回编辑
              </button>
            </div>
            <ul>
              {captureReview.tasks.map((candidate, index) => (
                <li key={`${candidate.title}-${index}`}>
                  <strong>{candidate.title}</strong>
                  <p>{candidate.raw_text}</p>
                  {candidate.deliverable ? (
                    <small>要交的东西：{candidate.deliverable}</small>
                  ) : null}
                  {candidate.unknowns.length ? (
                    <small>待确认：{candidate.unknowns.join("；")}</small>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="capture-review__actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => confirmReviewedTasks(false)}
              >
                添加这些任务
              </button>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => confirmReviewedTasks(true)}
              >
                添加并拆第一个任务
              </button>
            </div>
          </div>
        ) : null}
      {deletedTask ? (
        <div className="toast toast--undo" role="status">
          <span>已删除：{deletedTask.raw_text}</span>
          <button type="button" className="text-button" onClick={undoDelete}>
            撤销
          </button>
        </div>
      ) : null}
        {referral ? <ReferralNotice referral={referral} compact /> : null}
      </section>

      <Section
        title="已经记下的事"
        description={`${inboxTasks.length} 条。现在不用全部处理，先决定哪一件需要下一步。`}
      >
        {inboxTasks.length === 0 ? (
          <EmptyState
            title="还没有记下任何事"
            description="把想做的事、怕忘的事放到这里，不用现在整理。"
            icon={<Inbox size={22} />}
          />
        ) : (
          <ul className="inbox-list">
            {inboxTasks.map((task) => (
              <li key={task.id} className={`inbox-item${task.status === "done" ? " is-done" : ""}`}>
                <div className="inbox-item__copy">
                  <p>{task.clarified_title || task.raw_text}</p>
                  {task.clarified_action ? <small>下一步：{task.clarified_action}</small> : null}
                  <span>
                    {taskStatusLabel(task.status)} ·{" "}
                    {formatCapturedAt(task.created_at)}
                  </span>
                </div>
                <div className="inbox-item__actions">
                  <button
                    type="button"
                    className="button button--primary button--compact"
                    onClick={() => {
                      if (task.clarified_action) {
                        navigate(`/start?taskId=${task.id}`);
                      } else if (task.task_tree?.length) {
                        navigate(`/task?taskId=${task.id}`);
                      } else if (onClarifyTask) {
                        onClarifyTask(task.id, task.raw_text);
                      } else {
                        navigate(`/ai-clarify?taskId=${task.id}`);
                      }
                    }}
                  >
                    {task.clarified_action ? (
                      <>
                        <Play size={15} /> 开始这一小步
                      </>
                    ) : (
                      <>
                        <ListFilter size={15} />
                        {task.task_tree?.length ? "查看任务步骤" : "拆成下一步"}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--compact"
                    onClick={() => addToday(task)}
                    disabled={task.is_today}
                  >
                    <CalendarPlus size={15} />
                    {task.is_today ? "已放到今天" : "放到今天"}
                  </button>
                  <details className="action-more">
                    <summary>更多</summary>
                    <div>
                      <button
                        type="button"
                        className="button button--ghost button--compact"
                        onClick={() => beginEdit(task)}
                      >
                        <Pencil size={15} />
                        编辑
                      </button>
                      {task.task_tree?.length ? (
                        <button
                          type="button"
                          className="button button--ghost button--compact"
                          onClick={() => navigate(`/task?taskId=${task.id}`)}
                        >
                          查看任务步骤
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="button button--ghost button--compact"
                        onClick={() => deferTask(task.id)}
                        disabled={task.status === "deferred"}
                      >
                        <Timer size={15} />
                        先放着
                      </button>
                      <button
                        type="button"
                        className="button button--danger button--compact"
                        onClick={() => removeTask(task)}
                      >
                        <Trash2 size={15} />
                        删除
                      </button>
                    </div>
                  </details>
                </div>
                {editingTask?.id === task.id ? (
                  <div className="inbox-editor">
                    <label className="field">
                      <span>原始任务</span>
                      <textarea
                        value={editRawText}
                        rows={2}
                        onChange={(event) => setEditRawText(event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>任务名称</span>
                      <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
                    </label>
                    <label className="field">
                      <span>下一步动作</span>
                      <textarea
                        value={editAction}
                        rows={2}
                        onChange={(event) => setEditAction(event.target.value)}
                      />
                    </label>
                    <StatusPills
                      value={editStatus}
                      options={taskStatusOptions}
                      onChange={setEditStatus}
                      label="做到哪一步"
                    />
                    <div className="inbox-editor__actions">
                      <button type="button" className="button button--primary button--compact" onClick={saveEdit}>
                        保存修改
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--compact"
                        onClick={() => setEditingTask(null)}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : null}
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
