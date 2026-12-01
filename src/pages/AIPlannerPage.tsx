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
import {
  addDays,
  formatChineseDate,
  localDateKey
} from "../lib/date";
import { useRouter } from "../router";

export function AIPlannerPage() {
  const { location, navigate } = useRouter();
  const { tasks, markToday, saveDailyPlan, updateTask } = useApp();
  const todayKey = localDateKey();
  const [planDate, setPlanDate] = useState(
    () => location.params.get("date") || todayKey
  );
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
      setError("先去“记一件事”里添加任务。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await planDayWithAI({
        tasks: candidates,
        planDate,
        availableTime,
        fixedCommitments,
        energy,
        reviewTime
      });
      setPlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "暂时没有排出计划");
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
    if (planDate === todayKey) {
      for (const id of ids) {
        const result = markToday(id);
        if (!result.ok) {
          setFeedback(result.message ?? "今天的清单不能继续添加。");
          return;
        }
      }
    }
    if (plan.anchor_task_id && planDate === todayKey) {
      updateTask(plan.anchor_task_id, {
        time_box: { start: plan.start_time, end: plan.end_time }
      });
    }
    saveDailyPlan(toDailyPlan(plan, planDate));
    if (planDate === todayKey) {
      navigate("/?planned=1");
    } else {
      setFeedback(`已保存为 ${formatChineseDate(planDate)} 的计划。`);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="安排一天"
        title="AI 帮我排一天"
        description="选一天，告诉 AI 你有哪些时间和固定安排。AI 只选少量重点，不把一天排满。"
        actions={
          <button type="button" className="button button--ghost" onClick={() => navigate("/")}>
            <ArrowLeft size={16} />
            回首页
          </button>
        }
      />

      <div className="planner-layout">
        <Section title="先确定哪一天" description="今天、明天和其他日期都可以安排。">
          <div className="planner-date-presets" role="group" aria-label="选择计划日期">
            <button
              type="button"
              className={planDate === todayKey ? "is-selected" : ""}
              onClick={() => setPlanDate(todayKey)}
            >
              今天
            </button>
            <button
              type="button"
              className={planDate === addDays(todayKey, 1) ? "is-selected" : ""}
              onClick={() => setPlanDate(addDays(todayKey, 1))}
            >
              明天
            </button>
          </div>
          <label className="field">
            <span>选择其他日期</span>
            <input
              type="date"
              value={planDate}
              min={todayKey}
              onChange={(event) => setPlanDate(event.target.value || todayKey)}
            />
          </label>
          <div className="planner-date-summary">
            <CalendarCheck size={16} />
            正在安排：{formatChineseDate(planDate)}
          </div>
          {new Date().getHours() >= 20 && planDate === todayKey ? (
            <div className="planner-date-hint">
              现在较晚，要顺便安排明天吗？
              <button
                type="button"
                className="text-button"
                onClick={() => setPlanDate(addDays(todayKey, 1))}
              >
                改成明天
              </button>
            </div>
          ) : null}
          <label className="field">
            <span>这一天大概有哪些可用时间</span>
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
              <span>什么时候回来看完成情况</span>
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
            {loading ? "正在安排…" : "帮我排这一天"}
          </button>
          {error ? <p className="form-error">{error}</p> : null}
        </Section>

        <aside className="planner-tasks">
          <span className="status-label">AI 可以安排的任务</span>
          {candidates.length ? (
            <ul>
              {candidates.map((task) => (
                <li key={task.id}>
                  <strong>{taskActionLabel(task)}</strong>
                  <small>{task.clarified_action || "还没拆出下一步，只作为待整理任务"}</small>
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
          title="这一天的计划"
          description={plan.summary}
          action={<span className="status-label"><CalendarCheck size={14} /> 可调整后再采用</span>}
        >
          <div className="plan-card">
            <div className="plan-anchor">
              <span>这一天最重要的一件事</span>
              <h2>{anchorNode?.title || (anchor ? taskActionLabel(anchor) : "这一天先不安排重点")}</h2>
              <p>{anchorNode?.action || anchor?.clarified_action || "先给这件事拆出下一步。"}</p>
            </div>
            <div className="plan-time">
              <strong>{plan.start_time}–{plan.end_time}</strong>
              <span>之后留 {plan.buffer_minutes} 分钟缓冲</span>
            </div>
            {optionalNodes.length || optionalTasks.length ? (
              <div className="plan-optional">
                <span>有余力再做的事</span>
                {optionalNodes.length
                  ? optionalNodes.map((node) => <p key={node.id}>{node.title}</p>)
                  : optionalTasks.map((task) => <p key={task.id}>{taskActionLabel(task)}</p>)}
              </div>
            ) : null}
            <div className="plan-fallback">
              <span>状态不好时做这个</span>
              <p>{plan.fallback_action}</p>
            </div>
            <div className="plan-review">
              <span>复盘</span>
              <p>{plan.review_time} 回来看实际完成，不补写解释。</p>
            </div>
          </div>
          {feedback ? <p className="form-error">{feedback}</p> : null}
          <button type="button" className="button button--primary button--large" onClick={applyPlan}>
            采用为这一天的计划 <ArrowRight size={17} />
          </button>
        </Section>
      ) : null}
    </>
  );
}
