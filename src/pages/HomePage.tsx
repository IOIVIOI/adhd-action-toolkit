import {
  CalendarPlus,
  Check,
  Circle,
  Clock3,
  Grid2X2,
  Inbox,
  LifeBuoy,
  ListFilter,
  Play,
  Sparkles,
  TimerReset,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { taskActionLabel, useApp } from "../context/AppContext";
import { useRouter } from "../router";
import { addDays, formatChineseDate, localDateKey } from "../lib/date";
import {
  nextWorkPackage,
  parentWorkPackage
} from "../lib/task-tree";
import { storageKey } from "../lib/storage";
import type { Quadrant, Task, TaskNode } from "../types";

const quadrantMeta: Array<{
  id: Quadrant;
  title: string;
  shortTitle: string;
  description: string;
  guidance: string;
}> = [
  {
    id: "urgent_important",
    title: "马上处理",
    shortTitle: "马上",
    description: "紧急且重要",
    guidance: "立刻做"
  },
  {
    id: "important",
    title: "安排时间",
    shortTitle: "安排",
    description: "重要，不紧急",
    guidance: "优先投入这里"
  },
  {
    id: "urgent",
    title: "快速处理",
    shortTitle: "快速",
    description: "紧急，不最重要",
    guidance: "尽量少放"
  },
  {
    id: "later",
    title: "先放着或放下",
    shortTitle: "先放",
    description: "不紧急也不重要",
    guidance: "可以放下"
  }
];

const WELCOME_KEY = storageKey("welcome_seen");
const ACTIVE_TODAY_KEY = storageKey("active_today");

export function HomePage({ embedded = false }: { embedded?: boolean } = {}) {
  const { location, navigate } = useRouter();
  const {
    tasks,
    sessions,
    dailyPlans,
    getDailyPlan,
    clearDailyPlan,
    markToday,
    removeToday,
    completeTask,
    undoComplete,
    updateTask
  } = useApp();
  const todayKey = localDateKey();
  const todayPlan = getDailyPlan(todayKey);
  const tomorrowKey = addDays(todayKey, 1);
  const tomorrowPlan = dailyPlans[tomorrowKey] ?? null;
  const tomorrowAnchor = tomorrowPlan?.anchor_task_id
    ? tasks.find((task) => task.id === tomorrowPlan.anchor_task_id) ?? null
    : null;
  const todayFocusSessions = sessions.filter((session) =>
    session.ended_at?.startsWith(todayKey)
  );
  const todayFocusMinutes = Math.round(
    todayFocusSessions.reduce(
      (total, session) => total + session.timer_seconds,
      0
    ) / 60
  );
  const [feedback, setFeedback] = useState("");
  const [limitMessage, setLimitMessage] = useState("");
  const [removedToday, setRemovedToday] = useState<{
    task: Task;
    timer: number;
  } | null>(null);
  const [activeTodayId, setActiveTodayId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_TODAY_KEY);
    } catch {
      return null;
    }
  });
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return !window.localStorage.getItem(WELCOME_KEY);
    } catch {
      return true;
    }
  });
  const [showCompleted, setShowCompleted] = useState(false);

  const dismissWelcome = () => {
    try {
      window.localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // 忽略，下次进入仍显示欢迎
    }
    setShowWelcome(false);
  };

  const todayTasks = useMemo(
    () => {
      const plannedIds = new Set(
        todayPlan
          ? [
              todayPlan.anchor_task_id,
              ...todayPlan.optional_task_ids
            ].filter((id): id is string => Boolean(id))
          : []
      );
      return tasks
        .filter(
          (task) =>
            task.status !== "done" &&
            (task.is_today || plannedIds.has(task.id))
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    [tasks, todayPlan]
  );
  const activeTodayTask =
    todayTasks.find((task) => task.id === activeTodayId) ??
    todayTasks[0] ??
    null;
  const activeTree = activeTodayTask?.task_tree ?? [];
  const activeSelectedNode = activeTree.find(
    (node) => node.id === activeTodayTask?.selected_node_id
  );
  const activePart =
    parentWorkPackage(activeSelectedNode ?? null, activeTree) ??
    activeSelectedNode ??
    activeTree.find((node) => node.level === "work_package") ??
    null;
  const activePartActions = activePart
    ? activeTree.filter(
        (node) =>
          node.parent_id === activePart.id && node.level === "action"
      )
    : [];
  const activeIndex = todayTasks.findIndex(
    (task) => task.id === activeTodayTask?.id
  );

  useEffect(() => {
    if (activeTodayId && !todayTasks.some((task) => task.id === activeTodayId)) {
      setActiveTodayId(null);
    }
  }, [todayTasks, activeTodayId]);

  useEffect(() => {
    try {
      if (activeTodayId) {
        window.localStorage.setItem(ACTIVE_TODAY_KEY, activeTodayId);
      } else {
        window.localStorage.removeItem(ACTIVE_TODAY_KEY);
      }
    } catch {
      // 忽略，本地记忆失效不影响主流程
    }
  }, [activeTodayId]);

  const openTasks = tasks.filter((task) => task.status !== "done");
  const doneTasks = tasks
    .filter((task) => task.status === "done")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const showQuadrants = location.params.get("view") === "quadrants";
  const todayCount = todayTasks.length;
  const unassignedTasks = openTasks.filter((task) => !task.quadrant);

  const switchTodayTask = (direction: -1 | 1) => {
    if (todayTasks.length <= 1) return;
    const nextIndex =
      (activeIndex + direction + todayTasks.length) % todayTasks.length;
    setActiveTodayId(todayTasks[nextIndex].id);
  };

  const finishTask = (task: Task) => {
    completeTask(task.id);
    setFeedback(`又完成一件：${taskActionLabel(task)}`);
    window.setTimeout(() => setFeedback(""), 2800);
  };

  const toggleHomeAction = (node: TaskNode) => {
    if (!activeTodayTask || !activePart) return;
    const nextStatus: TaskNode["status"] =
      node.status === "done" ? "todo" : "done";
    let nextTree: TaskNode[] = activeTree.map((item) =>
      item.id === node.id ? { ...item, status: nextStatus } : item
    );
    const partActions = nextTree.filter(
      (item) =>
        item.parent_id === activePart.id && item.level === "action"
    );
    const allDone =
      partActions.length > 0 &&
      partActions.every((item) => item.status === "done");
    nextTree = nextTree.map((item): TaskNode =>
      item.id === activePart.id
        ? {
            ...item,
            status: allDone
              ? "done"
              : nextStatus === "done"
                ? "in_progress"
                : "todo",
            clarification_state: "ready"
          }
        : item
    );
    const remainingAction = nextTree.find(
      (item) =>
        item.parent_id === activePart.id &&
        item.level === "action" &&
        item.status !== "done"
    );
    const nextPart = nextWorkPackage(nextTree, activePart.id);
    const nextSelectedId =
      remainingAction?.id ?? nextPart?.id ?? node.id;
    updateTask(activeTodayTask.id, {
      task_tree: nextTree,
      selected_node_id: nextSelectedId,
      clarified_action:
        remainingAction?.action ||
        remainingAction?.title ||
        activeTodayTask.clarified_action,
      status: "clarified"
    });
    setFeedback(
      nextStatus === "done" && !remainingAction && nextPart
        ? `这一部分完成。下一步：${nextPart.title}`
        : nextStatus === "done"
          ? "完成一步。"
          : "已恢复为未完成。"
    );
  };

  const addToToday = (task: Task) => {
    const result = markToday(task.id);
    if (!result.ok) {
      setLimitMessage(result.message ?? "今天清单暂时不能添加。");
      window.setTimeout(() => setLimitMessage(""), 3200);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={formatToday()}
        title="今天只看下一步"
        description="先选现在最需要的事，页面只帮你处理下一步。"
        actions={
          <button
            type="button"
            className="button button--primary"
            onClick={() =>
              activeTodayTask
                ? navigate(`/start?taskId=${activeTodayTask.id}`)
                : navigate("/inbox")
            }
          >
            <Play size={16} />
            {activeTodayTask ? "开始这一小步" : "记一件事"}
          </button>
        }
      />

      {!embedded ? <section className="home-choice" aria-label="你现在最需要什么">
        <div className="home-choice__head">
          <span className="status-label">现在从这里选</span>
          <h2>你现在最需要什么？</h2>
        </div>
        <div className="home-choice__grid">
          <button type="button" onClick={() => navigate("/inbox")}>
            <Inbox size={20} />
            <strong>我有件事怕忘</strong>
            <span>先记下来，不用现在整理</span>
          </button>
          <button type="button" onClick={() => navigate("/ai-clarify")}>
            <Sparkles size={20} />
            <strong>不知道怎么开始</strong>
            <span>和 AI 一起拆成下一步</span>
          </button>
          <button type="button" onClick={() => navigate("/ai-plan")}>
            <CalendarPlus size={20} />
            <strong>想安排某一天</strong>
            <span>今天、明天或其他日期</span>
          </button>
          <button type="button" onClick={() => navigate("/rescue")}>
            <LifeBuoy size={20} />
            <strong>我卡住了</strong>
            <span>先看看怎么重新接上</span>
          </button>
        </div>
      </section> : null}

      <section className="focus-summary" aria-label="今天的专注统计">
        <Clock3 size={18} />
        <div>
          <strong>今天专注 {todayFocusMinutes} 分钟</strong>
          <span>完成 {todayFocusSessions.length} 段专注</span>
        </div>
      </section>

      {!embedded && showWelcome ? (
        <section className="welcome-card">
          <div className="welcome-card__head">
            <div>
              <h2>欢迎。这个工具帮你把脑子里的负担搬到页面上</h2>
              <p>四步就能上手，每步只做一点：</p>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={dismissWelcome}
              aria-label="关闭欢迎说明"
            >
              <X size={18} />
            </button>
          </div>
          <ol className="welcome-steps">
            <li><strong>记下来</strong><span>把怕忘的事放到页面上</span></li>
            <li><strong>拆一步</strong><span>不清楚怎么做时，和 AI 拆成下一步</span></li>
            <li><strong>开始做</strong><span>先做 10 分钟，或只做 2 分钟</span></li>
            <li><strong>卡住了</strong><span>偏移了就回来，不从头责备自己</span></li>
          </ol>
          <button
            type="button"
            className="button button--primary"
            onClick={dismissWelcome}
          >
            知道了，开始
          </button>
        </section>
      ) : null}

      {feedback ? (
        <div className="toast toast--success" role="status">
          <Check size={17} />
          {feedback}
        </div>
      ) : null}
      {limitMessage ? (
        <div className="toast" role="alert">
          {limitMessage}
        </div>
      ) : null}
      {removedToday ? (
        <div className="toast" role="status">
          <span>已从今天移出</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              const result = markToday(removedToday.task.id);
              if (!result.ok) {
                setLimitMessage(result.message ?? "今天清单已满，无法撤销。");
              }
              setRemovedToday(null);
            }}
          >
            撤销
          </button>
        </div>
      ) : null}

      {tomorrowPlan ? (
        <section className="daily-plan-banner daily-plan-banner--future">
          <div>
            <span className="status-label">明天已有计划</span>
            <strong>{formatChineseDate(tomorrowKey)}</strong>
            <p>
              {[
                tomorrowPlan.anchor_task_id,
                ...tomorrowPlan.optional_task_ids
              ].filter(Boolean).length}{" "}
              件事，先保证
              {tomorrowAnchor
                ? `“${taskActionLabel(tomorrowAnchor)}”`
                : "一件重点"}
              。
            </p>
          </div>
          <button
            type="button"
            className="button button--ghost button--compact"
            onClick={() => navigate(`/ai-plan?date=${tomorrowKey}`)}
          >
            查看或调整
          </button>
        </section>
      ) : null}

      {todayPlan ? (
        <section className="daily-plan-banner">
          <div>
            <span className="status-label">今天的计划</span>
            <strong>{todayPlan.start_time}–{todayPlan.end_time}</strong>
            <p>{todayPlan.summary}</p>
          </div>
          <button
            type="button"
            className="button button--ghost button--compact"
            onClick={() => clearDailyPlan(todayKey)}
          >
            清除计划
          </button>
        </section>
      ) : null}

      {openTasks.length === 0 ? (
        <EmptyState
          title="今天还没有安排"
          description="先把怕忘的事记下来，不用现在整理，也不用立刻做。"
          actionLabel="去记一件事"
          onAction={() => navigate("/inbox")}
          icon={<Inbox size={22} />}
        />
      ) : (
        <div className="home-grid">
          <section className="next-task">
            <div className="next-task__topline">
              <span className="status-label">
                <Sparkles size={14} />
                下一个任务
              </span>
              {todayTasks.length > 1 ? (
                <div
                  className="next-task__switch"
                  role="group"
                  aria-label="切换今天任务"
                >
                  <button
                    type="button"
                    onClick={() => switchTodayTask(-1)}
                    aria-label="上一个任务"
                  >
                    ←
                  </button>
                  <span>
                    {activeIndex + 1}/{todayTasks.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchTodayTask(1)}
                    aria-label="下一个任务"
                  >
                    →
                  </button>
                </div>
              ) : null}
              <span className="limit-counter">{todayCount}/5</span>
            </div>
            {activeTodayTask ? (
              <>
                <h2>{taskActionLabel(activeTodayTask)}</h2>
                {activeTodayTask.clarified_action ? (
                  <>
                    <p className="next-task__hint">
                      下一步：{activeTodayTask.clarified_action}
                    </p>
                    {activeTodayTask.resume_action &&
                    activeTodayTask.resume_action !==
                      activeTodayTask.clarified_action ? (
                      <p className="next-task__resume">
                        上次停在这：{activeTodayTask.resume_action}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p>
                    这条还不够具体。先用一小步把它变成现在能执行的下一步动作。
                  </p>
                )}
                <div className="action-row">
                  {activeTodayTask.clarified_action ? (
                    <>
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={() =>
                          navigate(
                            `/start?taskId=${activeTodayTask.id}&method=timer`
                          )
                        }
                      >
                        <Play size={16} />
                        开始 10 分钟
                      </button>
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() =>
                          navigate(
                            `/start?taskId=${activeTodayTask.id}&method=lower&autostart=1`
                          )
                        }
                      >
                        <TimerReset size={16} />
                        只做 2 分钟
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button button--primary"
                      onClick={() =>
                        navigate(
                          activeTodayTask.task_tree?.length
                            ? `/task?taskId=${activeTodayTask.id}`
                            : `/clarify?taskId=${activeTodayTask.id}`
                        )
                      }
                    >
                      <ListFilter size={16} />
                      {activeTodayTask.task_tree?.length ? "查看任务步骤" : "先拆这一步"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() =>
                      navigate(`/rescue?taskId=${activeTodayTask.id}`)
                    }
                  >
                    <LifeBuoy size={16} />
                    卡住了
                  </button>
                </div>
                {activePart && activePartActions.length ? (
                  <details className="home-task-breakdown">
                    <summary>查看当前部分步骤</summary>
                    <div>
                      <strong>{activePart.title}</strong>
                      <ul>
                        {activePartActions.map((action) => (
                          <li
                            key={action.id}
                            className={action.status === "done" ? "is-done" : ""}
                          >
                            <button
                              type="button"
                              className="home-action-check"
                              onClick={() => toggleHomeAction(action)}
                              aria-label={
                                action.status === "done"
                                  ? `恢复未完成：${action.title}`
                                  : `完成这一步：${action.title}`
                              }
                            >
                              {action.status === "done" ? (
                                <Check size={15} />
                              ) : (
                                <Circle size={15} />
                              )}
                            </button>
                            <span>{action.title}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                ) : null}
              </>
            ) : (
              <>
                <h2>今天清单还是空的</h2>
                <p>从待处理任务里挑一件放进今天，或者先记一件事。</p>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => navigate("/inbox")}
                >
                  <Inbox size={16} />
                  去选一件
                </button>
              </>
            )}
          </section>

          <Section
            title="今天清单"
            description="每次完成一条，页面会自动聚焦剩下的事。"
            className="today-section"
            action={
              <button
                type="button"
                className="button button--ghost button--compact"
                onClick={() =>
                  navigate(showQuadrants ? "/" : "/?view=quadrants")
                }
              >
                <Grid2X2 size={15} />
                {showQuadrants ? "收起视图" : "四象限"}
              </button>
            }
          >
            {todayTasks.length > 0 ? (
              <ul className="task-list">
                {todayTasks.map((task) => (
                  <li key={task.id} className="task-row">
                    <button
                      type="button"
                      className="task-check"
                      onClick={() => finishTask(task)}
                      aria-label={`完成 ${taskActionLabel(task)}`}
                    >
                      <Circle size={20} />
                    </button>
                    <div className="task-row__body">
                      <button
                        type="button"
                        className="task-row__title"
                        onClick={() => {
                          setActiveTodayId(task.id);
                          if (task.task_tree?.length) {
                            navigate(`/task?taskId=${task.id}`);
                          } else if (task.clarified_action) {
                            navigate(`/start?taskId=${task.id}`);
                          } else {
                            navigate(`/clarify?taskId=${task.id}`);
                          }
                        }}
                      >
                        {taskActionLabel(task)}
                      </button>
                      <span className="task-row__meta">
                        {task.clarified_action ? "有下一步" : "还没拆"} ·{" "}
                        {task.priority === "high"
                          ? "高优先"
                          : task.priority === "low"
                            ? "低优先"
                            : "中优先"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => {
                        removeToday(task.id);
                        if (removedToday) {
                          window.clearTimeout(removedToday.timer);
                        }
                        const timer = window.setTimeout(
                          () => setRemovedToday(null),
                          5000
                        );
                        setRemovedToday({ task, timer });
                      }}
                      aria-label="从今天移除"
                      title="从今天移除"
                    >
                      <X size={17} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inline-empty">
                还没有放到今天的任务。去“记一件事”里选择一件，今天最多保留 5 条。
              </p>
            )}
          </Section>
        </div>
      )}

      {doneTasks.length > 0 ? (
        <Section
          title={`已完成 ${doneTasks.length} 件`}
          description="做完划掉，沉到这里。可以回看，也可以撤销回到今天。"
          action={
            <button
              type="button"
              className="button button--ghost button--compact"
              onClick={() => setShowCompleted((current) => !current)}
              aria-expanded={showCompleted}
            >
              {showCompleted ? "收起" : "展开"}
            </button>
          }
        >
          {showCompleted ? (
            <ul className="task-list">
              {doneTasks.map((task) => (
                <li key={task.id} className="task-row">
                  <span className="done-mark" aria-hidden="true">
                    <Check size={18} />
                  </span>
                  <div className="task-row__body">
                    <span className="done-title">{taskActionLabel(task)}</span>
                    <span className="task-row__meta">已完成</span>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => undoComplete(task.id)}
                  >
                    撤销完成
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      {showQuadrants && openTasks.length > 0 ? (
        <Section
          title="四象限视图"
          description="先决定任务属于哪个象限，再聚焦最需要处理的一类。"
          className="quadrant-section"
        >
          {unassignedTasks.length > 0 ? (
            <div className="quadrant-unassigned">
              <div className="quadrant-unassigned__header">
                <strong>待分配任务</strong>
                <span>{unassignedTasks.length} 条</span>
              </div>
              <ul className="quadrant-picker-list">
                {unassignedTasks.map((task) => (
                  <li className="quadrant-picker-item" key={task.id}>
                    <span>{taskActionLabel(task)}</span>
                    <div
                      className="quadrant-assignment"
                      role="group"
                      aria-label={`为 ${taskActionLabel(task)} 选择象限`}
                    >
                      {quadrantMeta.map((quadrant) => (
                        <button
                          type="button"
                          key={quadrant.id}
                          onClick={() =>
                            updateTask(task.id, { quadrant: quadrant.id })
                          }
                          title={`${quadrant.title}：${quadrant.description}`}
                        >
                          {quadrant.shortTitle}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="quadrant-all-assigned">全部任务已经分配到象限。</p>
          )}

          <div className="quadrant-grid">
            {quadrantMeta.map((quadrant) => {
              const quadrantTasks = openTasks.filter(
                (task) => task.quadrant === quadrant.id
              );
              return (
                <article className="quadrant" key={quadrant.id}>
                  <div className="quadrant__header">
                    <div>
                      <h3>{quadrant.title}</h3>
                      <p>{quadrant.description}</p>
                      <small className="quadrant__guidance">
                        {quadrant.guidance}
                      </small>
                    </div>
                    <span>{quadrantTasks.length}</span>
                  </div>
                  <ul>
                    {quadrantTasks.map((task) => (
                      <li className="quadrant-task" key={task.id}>
                        <span className="quadrant-task__title">
                          {taskActionLabel(task)}
                        </span>
                        <div className="quadrant-task__actions">
                          <select
                            value={task.quadrant}
                            onChange={(event) =>
                              updateTask(task.id, {
                                quadrant: event.target.value as Quadrant
                              })
                            }
                            aria-label={`调整 ${taskActionLabel(task)} 的象限`}
                          >
                            {quadrantMeta.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.title}
                              </option>
                            ))}
                          </select>
                          {!task.is_today ? (
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => addToToday(task)}
                            >
                              放到今天
                            </button>
                          ) : null}
                        </div>
                      </li>
                    ))}
                    {quadrantTasks.length === 0 ? <li className="quadrant__empty">暂无</li> : null}
                  </ul>
                </article>
              );
            })}
          </div>
        </Section>
      ) : null}

    </>
  );
}

function formatToday() {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long"
  }).format(new Date());
}
