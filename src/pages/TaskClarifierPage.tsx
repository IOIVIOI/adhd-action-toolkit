import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ListFilter,
  Minus,
  Plus,
  Scissors,
  Sparkles
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { useApp } from "../context/AppContext";
import { createId } from "../lib/id";
import { useRouter } from "../router";
import type { ClarificationStep } from "../types";

export function TaskClarifierPage() {
  const { location, navigate, setNavigationGuard } = useRouter();
  const { tasks, saveClarification, startSession, finishSession } = useApp();
  const taskId = location.params.get("taskId");
  const selectedTask = tasks.find((task) => task.id === taskId);
  const candidates = useMemo(
    () =>
      tasks.filter((task) =>
        ["inbox", "clarified", "deferred"].includes(task.status)
      ),
    [tasks]
  );

  const [title, setTitle] = useState("");
  const [action, setAction] = useState("");
  const [steps, setSteps] = useState<ClarificationStep[]>([]);
  const [smallStepFor, setSmallStepFor] = useState<string | null>(null);
  const [smallStepText, setSmallStepText] = useState("");
  const [error, setError] = useState("");
  const dirtyRef = useRef(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!selectedTask) return;
    setTitle(selectedTask.clarified_title || selectedTask.raw_text);
    setAction(selectedTask.clarified_action);
    setSteps(selectedTask.steps);
    dirtyRef.current = false;
    setDirty(false);
  }, [selectedTask]);

  useEffect(() => {
    const guard = () => {
      if (!dirtyRef.current) return true;
      return window.confirm("这次澄清还没有保存。要离开并保留未保存内容吗？");
    };
    setNavigationGuard(guard);
    return () => setNavigationGuard(null);
  }, [setNavigationGuard]);

  const markDirty = () => {
    dirtyRef.current = true;
    setDirty(true);
  };

  const updateStep = (stepId: string, text: string) => {
    setSteps((current) =>
      current.map((step) => (step.id === stepId ? { ...step, text } : step))
    );
    markDirty();
  };

  const removeStep = (stepId: string) => {
    setSteps((current) => current.filter((step) => step.id !== stepId));
    markDirty();
  };

  const addStep = () => {
    setSteps((current) => [
      ...current,
      { id: createId("step"), text: "", done: false }
    ]);
    markDirty();
  };

  const addSmallerStep = () => {
    const text = smallStepText.trim();
    if (!smallStepFor || !text) return;
    setSteps((current) => {
      const index = current.findIndex((step) => step.id === smallStepFor);
      const next = {
        id: createId("step"),
        text,
        done: false
      };
      if (index < 0) return [...current, next];
      return [...current.slice(0, index), next, ...current.slice(index)];
    });
    setSmallStepFor(null);
    setSmallStepText("");
    markDirty();
  };

  const save = (startNow = false) => {
    if (!selectedTask) return;
    if (!action.trim()) {
      setError("请先写下一个动词开头的下一步动作。");
      return;
    }
    const sessionId = startSession(selectedTask.id, "clarify", "B01");
    saveClarification(
      selectedTask.id,
      title,
      action,
      steps.filter((step) => step.text.trim())
    );
    finishSession(sessionId, "completed", 0);
    dirtyRef.current = false;
    setDirty(false);
    navigate(
      startNow
        ? `/start?taskId=${selectedTask.id}&saved=1`
        : selectedTask.task_tree?.length
          ? `/task?taskId=${selectedTask.id}`
          : "/inbox?clarified=1"
    );
  };

  if (!selectedTask) {
    return (
      <>
        <PageHeader
          eyebrow="任务澄清"
          title="把大任务变成下一步"
          description="选一条任务，把它改写成一个现在能执行的动作。"
        />
        {candidates.length === 0 ? (
          <EmptyState
            title="先有一条要澄清的任务"
            description="去任务收集页选一条模糊或过大的任务，再回来把它改写成具体动作。"
            actionLabel="去任务收集页"
            onAction={() => navigate("/inbox")}
            icon={<ListFilter size={22} />}
          />
        ) : (
          <Section title="选择要澄清的任务" description="原始文字不会改变。">
            <ul className="picker-list">
              {candidates.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        task.task_tree?.length
                          ? `/task?taskId=${task.id}`
                          : `/clarify?taskId=${task.id}`
                      )
                    }
                  >
                    <span>
                      {task.raw_text}
                      {task.task_tree?.length ? " · 查看任务树" : ""}
                    </span>
                    <ArrowRight size={17} />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="任务澄清 · 方法 B01 + B02"
        title="小到可以现在开始"
        description="不是把任务美化，而是把动作说清楚。第一小步越朴素越好。"
        actions={
          <>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => navigate(`/ai-clarify?taskId=${selectedTask.id}`)}
            >
              <Sparkles size={16} />
              AI 访谈澄清
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => navigate("/inbox")}
            >
              <ArrowLeft size={16} />
              回任务收集
            </button>
          </>
        }
      />

      <div className="clarifier-grid">
        <aside className="source-task">
          <span className="status-label">原始任务</span>
          <p>{selectedTask.raw_text}</p>
          <small>这段文字会原样保留。</small>
        </aside>

        <div className="clarifier-main">
          <Section
            title="1. 先改写：说清楚要做什么"
            description="把一个名词目标改写成动词开头的一句话，写到你看见就知道手该做什么。这一步是「定义」，不是「拆分」。"
          >
            <label className="field">
              <span>澄清后的任务名</span>
              <input
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  markDirty();
                }}
                placeholder="例如：写季度报告"
              />
            </label>
            <label className="field">
              <span>下一步动作</span>
              <textarea
                value={action}
                onChange={(event) => {
                  setAction(event.target.value);
                  markDirty();
                }}
                placeholder="例如：打开上季度报告，重读最后一段"
                rows={3}
              />
            </label>
            <div className="example-box">
              <Sparkles size={16} />
              <p>
                从“写季度报告”改成“打开上季度报告，翻到最后一页，重读最后一段”。
              </p>
            </div>
          </Section>

          <Section
            title="2. 再缩小：小到能开始"
            description="如果还是不想动，就把第一步缩到 2 分钟就能开始。它和上面不同：这一步是「降低启动门槛」，只压第一步，不用拆完整。"
            action={
              <button
                type="button"
                className="button button--secondary button--compact"
                onClick={addStep}
              >
                <Plus size={15} />
                加一步
              </button>
            }
          >
            {steps.length === 0 ? (
              <p className="inline-empty">
                从“打开文件”这样的动作开始。每一步都能单独完成。
              </p>
            ) : (
              <ol className="step-editor">
                {steps.map((step, index) => (
                  <li key={step.id}>
                    <span className="step-editor__index">{index + 1}</span>
                    <input
                      value={step.text}
                      onChange={(event) => updateStep(step.id, event.target.value)}
                      placeholder="写下这一步"
                      aria-label={`第 ${index + 1} 步`}
                    />
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setSmallStepFor(step.id)}
                      title="再小一步"
                      aria-label="再小一步"
                    >
                      <Scissors size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => removeStep(step.id)}
                      title="删除这一步"
                      aria-label="删除这一步"
                    >
                      <Minus size={16} />
                    </button>
                    {smallStepFor === step.id ? (
                      <div className="small-step-form">
                        <p>如果这一步仍然不想碰，能小到只做 2 分钟吗？</p>
                        <input
                          value={smallStepText}
                          onChange={(event) => setSmallStepText(event.target.value)}
                          placeholder="例如：只打开文件，不做修改"
                          autoFocus
                        />
                        <button
                          type="button"
                          className="button button--primary button--compact"
                          onClick={addSmallerStep}
                        >
                          插入更小一步
                        </button>
                        <ChevronDown size={16} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Section>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="save-bar">
            <div>
              <strong>{dirty ? "有改动尚未保存" : "澄清结果已准备好"}</strong>
              <span>保存后会进入启动模式，不会自动开始计时。</span>
            </div>
            <div className="save-bar__actions">
              <button type="button" className="button button--primary" onClick={() => save(false)}>
                <Check size={16} />
                保存任务树
              </button>
              <button type="button" className="button button--secondary" onClick={() => save(true)}>
                保存并现在启动
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
