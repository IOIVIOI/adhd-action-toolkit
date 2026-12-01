import {
  CalendarPlus,
  Check,
  Circle,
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
import { storageKey } from "../lib/storage";
import type { Quadrant, Task } from "../types";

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
    title: "稍后或放下",
    shortTitle: "稍后",
    description: "不紧急也不重要",
    guidance: "可以放下"
  }
];

const WELCOME_KEY = storageKey("welcome_seen");
const ACTIVE_TODAY_KEY = storageKey("active_today");

export function HomePage() {
  const { location, navigate } = useRouter();
  const {
    tasks,
    dailyPlan,
    clearDailyPlan,
    markToday,
    removeToday,
    completeTask,
    undoComplete,
    updateTask
  } = useApp();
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
    () =>
      tasks
        .filter((task) => task.is_today && task.status !== "done")
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [tasks]
  );
  const activeTodayTask =
    todayTasks.find((task) => task.id === activeTodayId) ??
    todayTasks[0] ??
    null;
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

  const addToToday = (task: Task) => {
    const result = markToday(task.id);
    if (!result.ok) {
      setLimitMessage(result.message ?? "今日清单暂时不能添加。");
      window.setTimeout(() => setLimitMessage(""), 3200);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={formatToday()}
        title="今天只看下一步"
        description="清单替你记住，页面替你把任务缩小。今日清单最多 5 条。"
        actions={
          <>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => navigate("/ai-plan")}
            >
              <Sparkles size={16} />
              AI 规划今天
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => navigate("/inbox")}
            >
              <CalendarPlus size={16} />
              捕获任务
            </button>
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
              开始下一步
            </button>
          </>
        }
      />

      {showWelcome ? (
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
            <li><strong>收集</strong><span>把脑子里的事倒进来，不用现在做</span></li>
            <li><strong>澄清</strong><span>把一件事写成“现在就能做的具体动作”</span></li>
            <li><strong>启动</strong><span>先做 10 分钟，或只做 2 分钟</span></li>
            <li><strong>救援</strong><span>卡住了就回来，从这里重新接上</span></li>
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
          <span>已从今日移出</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              const result = markToday(removedToday.task.id);
              if (!result.ok) {
                setLimitMessage(result.message ?? "今日清单已满，无法撤销。");
              }
              setRemovedToday(null);
            }}
          >
            撤销
          </button>
        </div>
      ) : null}

      {dailyPlan ? (
        <section className="daily-plan-banner">
          <div>
            <span className="status-label">AI 今日计划</span>
            <strong>{dailyPlan.start_time}–{dailyPlan.end_time}</strong>
            <p>{dailyPlan.summary}</p>
          </div>
          <button
            type="button"
            className="button button--ghost button--compact"
            onClick={clearDailyPlan}
          >
            清除计划
          </button>
        </section>
      ) : null}

      {openTasks.length === 0 ? (
        <EmptyState
          title="今天还没有任务"
          description="先把脑子里的事倒进任务收集，不用现在整理，也不用立刻做。"
          actionLabel="去任务收集页倾倒任务"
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
                  aria-label="切换今日任务"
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
                    这条还不够具体。先用一小步把它变成现在能执行的动作。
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
                      {activeTodayTask.task_tree?.length ? "查看任务树" : "先澄清"}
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
              </>
            ) : (
              <>
                <h2>今日清单还是空的</h2>
                <p>从待处理任务里挑一件放进今天，或者先捕获新任务。</p>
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
            title="今日清单"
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
                        {task.clarified_action ? "已澄清" : "待澄清"} ·{" "}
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
                      aria-label="从今日移除"
                      title="从今日移除"
                    >
                      <X size={17} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inline-empty">
                还没有标记“今日”的任务。去任务收集页选择一件，今日清单最多保留 5 条。
              </p>
            )}
          </Section>
        </div>
      )}

      {doneTasks.length > 0 ? (
        <Section
          title={`已完成 ${doneTasks.length} 件`}
          description="做完划掉，沉到这里。可以回看，也可以撤销回到今日。"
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
                              放今日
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

      <section className="mode-strip" aria-label="模式入口">
        <button type="button" onClick={() => navigate("/inbox")}>
          <Inbox size={18} />
          <span>
            <strong>捕获</strong>
            <small>先卸下脑子里的事</small>
          </span>
        </button>
        <button type="button" onClick={() => navigate("/clarify")}>
          <ListFilter size={18} />
          <span>
            <strong>澄清</strong>
            <small>变成一个动作</small>
          </span>
        </button>
        <button type="button" onClick={() => navigate("/start")}>
          <Play size={18} />
          <span>
            <strong>启动</strong>
            <small>先做 10 或 2 分钟</small>
          </span>
        </button>
        <button type="button" onClick={() => navigate("/rescue")}>
          <LifeBuoy size={18} />
          <span>
            <strong>救援</strong>
            <small>偏移了就回来</small>
          </span>
        </button>
      </section>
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
