import { ArrowRight, CheckCircle2, Clock3, ListFilter, Play, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { taskActionLabel, useApp } from "../context/AppContext";
import { localDateKey } from "../lib/date";
import {
  inferClarificationState,
  recommendedWorkPackage,
  workPackageStats
} from "../lib/task-tree";
import { useRouter } from "../router";
import type { Task } from "../types";

type TaskView = "today" | "library";

export function MyTasksPage() {
  const { location, navigate } = useRouter();
  const { tasks, getDailyPlan } = useApp();
  const requested = location.params.get("view");
  const view: TaskView = requested === "library" ? "library" : "today";
  const [search, setSearch] = useState("");

  const todayPlan = getDailyPlan(localDateKey());
  const plannedIds = new Set(
    todayPlan
      ? [todayPlan.anchor_task_id, ...todayPlan.optional_task_ids].filter(
          (id): id is string => Boolean(id)
        )
      : []
  );

  const visibleTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (view === "today") {
        return (
          task.status !== "done" &&
          (task.is_today || plannedIds.has(task.id))
        );
      }
      const query = search.trim().toLowerCase();
      return (
        !query ||
        taskActionLabel(task).toLowerCase().includes(query) ||
        task.raw_text.toLowerCase().includes(query)
      );
    });
    return filtered.sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (a.status !== "done" && b.status === "done") return -1;
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [plannedIds, search, tasks, view]);

  const openTask = (task: Task) => {
    if (task.clarified_action) {
      navigate(`/start?taskId=${task.id}`);
    } else if (task.task_tree?.length) {
      navigate(`/task?taskId=${task.id}`);
    } else {
      navigate(`/assistant?mode=clarify&taskId=${task.id}`);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="我的任务"
        title={view === "today" ? "今天要做的事" : "任务库"}
        description={
          view === "today"
            ? "从今天清单进入当前动作、计时和结束反思。"
            : "查看所有任务、进度和拆解状态。"
        }
        actions={
          view === "library" ? (
            <div className="task-library-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="搜索任务"
                aria-label="搜索任务"
              />
            </div>
          ) : null
        }
      />

      <nav className="task-view-tabs" aria-label="任务视图">
        <button
          type="button"
          className={view === "today" ? "is-selected" : ""}
          onClick={() => navigate("/tasks?view=today")}
        >
          今天
        </button>
        <button
          type="button"
          className={view === "library" ? "is-selected" : ""}
          onClick={() => navigate("/tasks?view=library")}
        >
          任务库
        </button>
      </nav>

      <Section
        title={view === "today" ? "今日任务" : "全部任务"}
        description={`${visibleTasks.length} 条`}
      >
        {visibleTasks.length ? (
          <ul className="my-task-list">
            {visibleTasks.map((task) => {
              const stats = workPackageStats(task.task_tree ?? []);
              const recommended = recommendedWorkPackage(task.task_tree ?? []);
              const clarification = recommended
                ? inferClarificationState(recommended, task.task_tree ?? [])
                : undefined;
              return (
                <li key={task.id} className={`my-task-card${task.status === "done" ? " is-done" : ""}`}>
                  <div className="my-task-card__main">
                    <span className="status-label">
                      {task.status === "done"
                        ? "已完成"
                        : clarification === "ready"
                          ? "可以开始"
                          : task.task_tree?.length
                            ? "正在拆分"
                            : "还没拆"}
                    </span>
                    <h2>{taskActionLabel(task)}</h2>
                    <p>{task.clarified_action || "还没有具体下一步"}</p>
                    <div className="my-task-card__meta">
                      <span><Clock3 size={13} /> {stats.ready}/{stats.total || 0} 个部分可开始</span>
                      <span><ListFilter size={13} /> {task.task_tree?.length ?? 0} 个步骤节点</span>
                    </div>
                  </div>
                  <div className="my-task-card__actions">
                    <button type="button" className="button button--primary" onClick={() => openTask(task)}>
                      {task.clarified_action ? <Play size={16} /> : <ArrowRight size={16} />}
                      {task.clarified_action ? "开始" : task.task_tree?.length ? "查看步骤" : "拆成下一步"}
                    </button>
                    {task.task_tree?.length ? (
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => navigate(`/task?taskId=${task.id}`)}
                      >
                        <CheckCircle2 size={16} />
                        查看结构
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title={view === "today" ? "今天还没有任务" : "任务库还是空的"}
            description={view === "today" ? "从任务库或助理把一件事放到今天。" : "先用芽芽记下一件事。"}
            actionLabel="去记一件事"
            onAction={() => navigate("/assistant?mode=capture")}
          />
        )}
      </Section>
    </>
  );
}
