import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Sparkles
} from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader, Section } from "../components/ui";
import { taskActionLabel, useApp } from "../context/AppContext";
import {
  planDayWithAI,
  toDailyPlan,
  type PlanInterviewResult
} from "../lib/interview";
import { useRouter } from "../router";

export function AIPlannerPage() {
  const { navigate } = useRouter();
  const { tasks, markToday, saveDailyPlan, updateTask } = useApp();
  const [availableTime, setAvailableTime] = useState("上午 2 小时，下午上课，晚上 1 小时");
  const [fixedCommitments, setFixedCommitments] = useState("下午 2:00 上课");
  const [energy, setEnergy] = useState<"low" | "medium" | "high">("medium");
  const [reviewTime, setReviewTime] = useState("20:00");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<PlanInterviewResult | null>(null);
  const [feedback, setFeedback] = useState("");

  const candidates = useMemo(
    () => tasks.filter((task) => task.status !== "done" && task.status !== "deferred").slice(0, 12),
    [tasks]
  );
  const anchor = plan?.anchor_task_id
    ? tasks.find((task) => task.id === plan.anchor_task_id)
    : null;
  const optionalTasks = (plan?.optional_task_ids ?? [])
    .map((id) => tasks.find((task) => task.id === id))
    .filter((task): task is NonNullable<typeof task> => Boolean(task));
  const nodeMap = new Map(
    tasks.flatMap((task) =>
      (task.task_tree ?? []).map((node) => [node.id, node] as const)
    )
  );
  const anchorNode = plan?.anchor_node_id
    ? nodeMap.get(plan.anchor_node_id)
    : null;
  const optionalNodes = (plan?.optional_node_ids ?? [])
    .map((id) => nodeMap.get(id))
    .filter((node): node is NonNullable<typeof node> => Boolean(node));

  const generate = async () => {
    if (!candidates.length) {
      setError("先去任务收集页添加任务。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await planDayWithAI({
        tasks: candidates,
        availableTime,
        fixedCommitments,
        energy,
        reviewTime
      });
      setPlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI 规划失败");
    } finally {
      setLoading(false);
    }
  };

  const applyPlan = () => {
    if (!plan) return;
    const ids = [
      plan.anchor_task_id,
      ...plan.optional_task_ids
    ].filter((id): id is string => Boolean(id));
    for (const id of ids) {
      const result = markToday(id);
      if (!result.ok) {
        setFeedback(result.message ?? "今日清单不能继续添加。");
        return;
      }
    }
    if (plan.anchor_task_id) {
      updateTask(plan.anchor_task_id, {
        time_box: { start: plan.start_time, end: plan.end_time }
      });
    }
    saveDailyPlan(toDailyPlan(plan));
    navigate("/?planned=1");
  };

  return (
    <>
      <PageHeader
        eyebrow="AI 今日规划 · A02 + E01–E07 + G03/G04"
        title="今天只保证一个锚点"
        description="AI 从已经捕获的任务中选少量安排，不把一天排满。"
        actions={
          <button type="button" className="button button--ghost" onClick={() => navigate("/")}>
            <ArrowLeft size={16} />
            回首页
          </button>
        }
      />

      <div className="planner-layout">
        <Section title="先问几个必要问题" description="默认最多 3 个主任务，5 个是硬上限。">
          <label className="field">
            <span>今天大概有哪些可用时间</span>
            <textarea
              rows={2}
              value={availableTime}
              onChange={(event) => setAvailableTime(event.target.value)}
            />
          </label>
          <label className="field">
            <span>固定安排</span>
            <textarea
              rows={2}
              value={fixedCommitments}
              onChange={(event) => setFixedCommitments(event.target.value)}
            />
          </label>
          <div className="planner-row">
            <label className="field">
              <span>当前能量</span>
              <select
                value={energy}
                onChange={(event) => setEnergy(event.target.value as typeof energy)}
              >
                <option value="low">低：先做接触版</option>
                <option value="medium">中：可以做一小段</option>
                <option value="high">高：可以推进重点任务</option>
              </select>
            </label>
            <label className="field">
              <span>复盘点</span>
              <input value={reviewTime} onChange={(event) => setReviewTime(event.target.value)} />
            </label>
          </div>
          <button
            type="button"
            className="button button--primary button--large"
            onClick={generate}
            disabled={loading}
          >
            <Sparkles size={17} />
            {loading ? "正在安排…" : "让 AI 安排今天"}
          </button>
          {error ? <p className="form-error">{error}</p> : null}
        </Section>

        <aside className="planner-tasks">
          <span className="status-label">AI 可选择的已有任务</span>
          {candidates.length ? (
            <ul>
              {candidates.map((task) => (
                <li key={task.id}>
                  <strong>{taskActionLabel(task)}</strong>
                  <small>{task.clarified_action || "还没澄清，只作为待整理任务"}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>还没有任务。</p>
          )}
        </aside>
      </div>

      {plan ? (
        <Section
          title="今日计划建议"
          description={plan.summary}
          action={<span className="status-label"><CalendarCheck size={14} /> 可调整后再采用</span>}
        >
          <div className="plan-card">
            <div className="plan-anchor">
              <span>今日锚点</span>
              <h2>{anchorNode?.title || (anchor ? taskActionLabel(anchor) : "今天先不安排锚点")}</h2>
              <p>{anchorNode?.action || anchor?.clarified_action || "先给锚点任务做一次澄清。"}</p>
            </div>
            <div className="plan-time">
              <strong>{plan.start_time}–{plan.end_time}</strong>
              <span>之后留 {plan.buffer_minutes} 分钟缓冲</span>
            </div>
            {optionalNodes.length || optionalTasks.length ? (
              <div className="plan-optional">
                <span>可选任务</span>
                {optionalNodes.length
                  ? optionalNodes.map((node) => <p key={node.id}>{node.title}</p>)
                  : optionalTasks.map((task) => <p key={task.id}>{taskActionLabel(task)}</p>)}
              </div>
            ) : null}
            <div className="plan-fallback">
              <span>低能量备用</span>
              <p>{plan.fallback_action}</p>
            </div>
            <div className="plan-review">
              <span>复盘</span>
              <p>{plan.review_time} 回来看实际完成，不补写解释。</p>
            </div>
          </div>
          {feedback ? <p className="form-error">{feedback}</p> : null}
          <button type="button" className="button button--primary button--large" onClick={applyPlan}>
            采用为今日清单 <ArrowRight size={17} />
          </button>
        </Section>
      ) : null}
    </>
  );
}
