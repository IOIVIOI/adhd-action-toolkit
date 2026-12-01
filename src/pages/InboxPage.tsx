import {
  CalendarPlus,
  Check,
  Inbox,
  ListFilter,
  Mic,
  MicOff,
  Pencil,
  Send,
  Trash2,
  Timer
} from "lucide-react";
import {
  type FormEvent,
  useMemo,
  useRef,
  useState
} from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { taskStatusLabel, useApp } from "../context/AppContext";
import { detectReferral, type ReferralResult } from "../lib/safety";
import { useRouter } from "../router";
import type { Task, TaskStatus } from "../types";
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
  const { tasks, createTask, markToday, updateTask, deleteTask, restoreTask, deferTask } = useApp();
  const [text, setText] = useState("");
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
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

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
        title="任务列表"
        description={`${inboxTasks.length} 条任务。原始文字默认保留，你可以随时修改状态或删除。`}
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
                    className="button button--ghost button--compact"
                    onClick={() => beginEdit(task)}
                  >
                    <Pencil size={15} />
                    编辑
                  </button>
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
                    onClick={() =>
                      navigate(
                        task.task_tree?.length
                          ? `/task?taskId=${task.id}`
                          : `/clarify?taskId=${task.id}`
                      )
                    }
                  >
                    <ListFilter size={15} />
                    {task.task_tree?.length ? "查看任务树" : "去澄清"}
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
                  <button
                    type="button"
                    className="button button--danger button--compact"
                    onClick={() => removeTask(task)}
                  >
                    <Trash2 size={15} />
                    删除
                  </button>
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
                      <span>澄清标题</span>
                      <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
                    </label>
                    <label className="field">
                      <span>当前动作</span>
                      <textarea
                        value={editAction}
                        rows={2}
                        onChange={(event) => setEditAction(event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>状态</span>
                      <select
                        value={editStatus}
                        onChange={(event) => setEditStatus(event.target.value as TaskStatus)}
                      >
                        <option value="inbox">待处理</option>
                        <option value="clarified">已澄清</option>
                        <option value="ready">可启动</option>
                        <option value="in_progress">进行中</option>
                        <option value="done">已完成</option>
                        <option value="deferred">稍后</option>
                      </select>
                    </label>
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
