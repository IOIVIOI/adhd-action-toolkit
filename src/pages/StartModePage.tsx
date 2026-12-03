import {
  ArrowLeft,
  Check,
  ChevronRight,
  Circle,
  Clock3,
  LifeBuoy,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TimerReset,
  Waves
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, PageHeader, Section } from "../components/ui";
import { taskActionLabel, useApp } from "../context/AppContext";
import { useRouter } from "../router";
import { storageKey } from "../lib/storage";
import { createId } from "../lib/id";
import { suggestDistractionPlan } from "../lib/interview";
import type { SessionOutcome } from "../types";

type StartMethod = "timer" | "lower" | "free";

interface TimerSnapshot {
  taskId: string;
  sessionId: string;
  startedAt: number;
  durationSeconds: number;
  methodId: string;
  freeMode?: boolean;
}

const TIMER_STORAGE_KEY = storageKey("start_timer");

export function StartModePage() {
  const { location, navigate } = useRouter();
  const {
    tasks,
    sessions,
    updateTask,
    startSession,
    finishSession
  } = useApp();
  const taskId = location.params.get("taskId");
  const selectedTask =
    tasks.find((task) => task.id === taskId) ??
    tasks.find((task) => task.status === "in_progress") ??
    tasks.find((task) => task.is_today && task.status !== "done") ??
    tasks.find((task) => task.clarified_action && task.status !== "done");

  const [method, setMethod] = useState<StartMethod>(() => {
    const requested = location.params.get("method");
    return requested === "lower" || requested === "free"
      ? requested
      : "timer";
  });
  const autostart = location.params.get("autostart") === "1";
  const [timer, setTimer] = useState<TimerSnapshot | null>(readTimerSnapshot);
  const [remaining, setRemaining] = useState(() =>
    timer
      ? timer.freeMode
        ? timerElapsedSeconds(timer)
        : secondsLeft(timer)
      : 600
  );
  const [finished, setFinished] = useState(() =>
    Boolean(timer && !timer.freeMode && secondsLeft(timer) <= 0)
  );
  const [discomfort, setDiscomfort] = useState(35);
  const [lowStep, setLowStep] = useState("");
  const [notice, setNotice] = useState("");
  const [distractionOpen, setDistractionOpen] = useState(false);
  const [distractionTrigger, setDistractionTrigger] = useState("");
  const [distractionBehavior, setDistractionBehavior] = useState("");
  const [distractionPlan, setDistractionPlan] = useState("");
  const [distractionLoading, setDistractionLoading] = useState(false);

  // URL 明确指向另一个任务时，忽略本机残留的计时（避免回到上一次结束的画面）
  const effectiveTimer =
    timer && taskId && timer.taskId !== taskId ? null : timer;

  const activeTimerTask = effectiveTimer
    ? tasks.find((task) => task.id === effectiveTimer.taskId)
    : undefined;
  const activeTask = effectiveTimer
    ? activeTimerTask ?? selectedTask
    : selectedTask;
  const displayTask = activeTask || selectedTask;
  const taskFocusMinutes = displayTask
    ? Math.round(
        sessions
          .filter(
            (session) =>
              session.task_id === displayTask.id &&
              session.timer_seconds > 0
          )
          .reduce((total, session) => total + session.timer_seconds, 0) / 60
      )
    : 0;

  const candidates = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.status !== "done" &&
          task.status !== "deferred" &&
          task.status !== "inbox"
      ),
    [tasks]
  );

  useEffect(() => {
    if (!timer) return;
    const updateRemaining = () => {
      const next = timer.freeMode
        ? timerElapsedSeconds(timer)
        : secondsLeft(timer);
      setRemaining(next);
      if (!timer.freeMode && next <= 0) setFinished(true);
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [timer]);

  useEffect(() => {
    if (!selectedTask || !method) return;
    if (method === "lower" && !lowStep) {
      setLowStep(`只做 2 分钟：${taskActionLabel(selectedTask)}`);
    }
  }, [method, selectedTask, lowStep]);

  useEffect(() => {
    if (timer && taskId && timer.taskId !== taskId) {
      persistTimer(null);
      setTimer(null);
      setFinished(false);
    }
  }, [timer, taskId]);

  useEffect(() => {
    if (!autostart || method !== "lower" || !displayTask) return;
    if (effectiveTimer && secondsLeft(effectiveTimer) > 0) return;
    beginTimedRun(120, "D02");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autostart, method, displayTask, effectiveTimer]);

  if (!displayTask) {
    return (
      <>
        <PageHeader
          eyebrow="开始做"
          title="先迈出第一步"
          description="选择一条已有下一步的任务，再决定怎么开始。"
        />
        {candidates.length > 0 ? (
          <Section title="选择要启动的任务">
            <ul className="picker-list">
              {candidates.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/start?taskId=${task.id}`)}
                  >
                    <span>{taskActionLabel(task)}</span>
                    <ChevronRight size={17} />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : (
          <EmptyState
            title="还没有可以开始的任务"
            description="先去“记一件事”里添加任务，或者和 AI 拆出一个下一步。"
            actionLabel="去记一件事"
            onAction={() => navigate("/inbox")}
            icon={<Play size={22} />}
          />
        )}
      </>
    );
  }

  const beginTimedRun = (durationSeconds: number, methodId: string) => {
    const sessionId = startSession(displayTask.id, "start", methodId);
    const snapshot: TimerSnapshot = {
      taskId: displayTask.id,
      sessionId,
      startedAt: Date.now(),
      durationSeconds,
      methodId,
      freeMode: durationSeconds === 0
    };
    persistTimer(snapshot);
    setTimer(snapshot);
    setRemaining(durationSeconds === 0 ? 0 : durationSeconds);
    setFinished(false);
    setNotice("");
    updateTask(displayTask.id, {
      status: "in_progress",
      linked_method_ids: Array.from(
        new Set([...displayTask.linked_method_ids, methodId])
      )
    });
  };

  const chooseEnding = (outcome: SessionOutcome) => {
    if (!timer) return;
    const sessionSeconds = timer.freeMode
      ? timerElapsedSeconds(timer)
      : timer.durationSeconds;
    finishSession(timer.sessionId, outcome, sessionSeconds);
    if (outcome === "continued") {
      const nextSessionId = startSession(displayTask.id, "start", "D01");
      const next: TimerSnapshot = {
        taskId: displayTask.id,
        sessionId: nextSessionId,
        startedAt: Date.now(),
        durationSeconds: 600,
        methodId: "D01"
      };
      persistTimer(next);
      setTimer(next);
      setRemaining(600);
      setFinished(false);
      setNotice("已记录“继续”，重新开始 10 分钟。");
      return;
    }
    persistTimer(null);
    setTimer(null);
    updateTask(displayTask.id, {
      status: "in_progress",
      resume_action: displayTask.steps.find((step) => !step.done)?.text
    });
    navigate("/?returned=1");
  };

  const beginLowerThreshold = () => {
    if (!lowStep.trim()) return;
    updateTask(displayTask.id, {
      resume_action: lowStep.trim(),
      linked_method_ids: Array.from(
        new Set([...displayTask.linked_method_ids, "D02"])
      )
    });
    beginTimedRun(120, "D02");
    setNotice("已切到 2 分钟够低版本，降低启动要求。");
  };

  const toggleStep = (stepId: string) => {
    if (!displayTask) return;
    const steps = displayTask.steps.map((step) =>
      step.id === stepId ? { ...step, done: !step.done } : step
    );
    updateTask(displayTask.id, { steps });
  };

  const saveDistraction = () => {
    if (!distractionTrigger.trim() && !distractionBehavior.trim()) return;
    updateTask(displayTask.id, {
      distraction_events: [
        ...(displayTask.distraction_events ?? []),
        {
          id: createId("distraction"),
          task_id: displayTask.id,
          node_id: displayTask.selected_node_id,
          session_id: effectiveTimer?.sessionId,
          trigger: distractionTrigger.trim(),
          behavior: distractionBehavior.trim(),
          next_plan: distractionPlan.trim(),
          created_at: new Date().toISOString()
        }
      ]
    });
    setDistractionTrigger("");
    setDistractionBehavior("");
    setDistractionPlan("");
    setDistractionOpen(false);
    setNotice("已记录这次分心，下次开始时会提醒你。");
  };

  const generateDistractionPlan = async () => {
    if (!distractionTrigger.trim() && !distractionBehavior.trim()) return;
    setDistractionLoading(true);
    try {
      const plan = await suggestDistractionPlan({
        taskTitle: taskActionLabel(displayTask),
        trigger: distractionTrigger.trim() || "不清楚触发点",
        behavior: distractionBehavior.trim() || "分心"
      });
      setDistractionPlan(plan);
    } catch {
      setNotice("AI 暂时没有生成方案，可以先自己写一句。");
    } finally {
      setDistractionLoading(false);
    }
  };

  const timerActive = Boolean(effectiveTimer);
  const latestDistraction =
    displayTask.distraction_events?.slice(-1)[0] ?? null;
  const progress = effectiveTimer
    ? effectiveTimer.freeMode
      ? 0
      : Math.max(
          0,
          Math.min(
            100,
            ((effectiveTimer.durationSeconds - remaining) /
              effectiveTimer.durationSeconds) *
              100
          )
        )
    : 0;

  return (
    <>
      <PageHeader
        eyebrow="开始做"
        title={
          timerActive
            ? effectiveTimer?.freeMode
              ? "自由计时进行中"
              : effectiveTimer?.methodId === "D02"
                ? "只处理这 2 分钟"
                : "只处理这 10 分钟"
            : "先同意开始一小段"
        }
        description={
          timerActive
            ? "不用承诺做完，只承诺把这一段投入进去。"
            : "行动通常先于动机。选择一种启动方式，把要求降到能迈出去。"
        }
        actions={
          <button
            type="button"
            className="button button--secondary"
            onClick={() => navigate(`/rescue?taskId=${displayTask.id}`)}
          >
            <LifeBuoy size={16} />
            卡住了
          </button>
        }
      />

      {notice ? (
        <div className="toast toast--success" role="status">
          <Check size={16} />
          {notice}
        </div>
      ) : null}

      <div className="start-grid">
        <section className="start-task">
          <span className="status-label">当前任务</span>
          <h2>{taskActionLabel(displayTask)}</h2>
          <p className="task-focus-total">
            这个任务累计专注 {taskFocusMinutes} 分钟
          </p>
          {displayTask.clarified_action ? (
            <p>下一步：{displayTask.clarified_action}</p>
          ) : (
            <p>这条任务还没有具体动作，执行时从最小的一步开始即可。</p>
          )}
          {displayTask.steps.length > 0 ? (
            <ol className="step-progress">
              {displayTask.steps.map((step) => {
                const nextIndex = displayTask.steps.findIndex(
                  (item) => !item.done
                );
                const index = displayTask.steps.findIndex(
                  (item) => item.id === step.id
                );
                const isNext = !step.done && index === nextIndex;
                return (
                  <li
                    key={step.id}
                    className={step.done ? "is-done" : isNext ? "is-next" : ""}
                  >
                    <button
                      type="button"
                      className="task-check"
                      onClick={() => toggleStep(step.id)}
                      aria-label={
                        step.done
                          ? `标记未完成：${step.text}`
                          : `完成步骤：${step.text}`
                      }
                    >
                      {step.done ? <Check size={16} /> : <Circle size={16} />}
                    </button>
                    <span className="step-progress__text">
                      {isNext ? (
                        <em className="step-progress__next">下一步</em>
                      ) : null}
                      {step.text}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
          {displayTask.steps.length > 0 &&
          displayTask.steps.every((step) => step.done) ? (
            <p className="step-progress__done">
              步骤已走完，可以结束这一段或继续打磨。
            </p>
          ) : null}
          {latestDistraction && !timerActive ? (
            <div className="distraction-recall">
              <span>上次分心点</span>
              <p>{latestDistraction.trigger || "未记录触发点"}</p>
              {latestDistraction.next_plan ? (
                <>
                  <span>这次可以试试</span>
                  <p>{latestDistraction.next_plan}</p>
                </>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="start-main">
          {!timerActive ? (
            <>
              <Section
                title="选择启动方式"
                description="默认从 10 分钟规则开始；不想做完整件事时，用够低版本。"
              >
                <div className="method-choices">
                  <button
                    type="button"
                    className={method === "timer" ? "is-selected" : ""}
                    onClick={() => setMethod("timer")}
                  >
                    <Clock3 size={18} />
                    <strong>10 分钟计时器</strong>
                    <span>先做 600 秒，再决定继续或停</span>
                  </button>
                  <button
                    type="button"
                    className={method === "lower" ? "is-selected" : ""}
                    onClick={() => setMethod("lower")}
                  >
                    <TimerReset size={18} />
                    <strong>降低门槛</strong>
                    <span>只做 2 分钟版本</span>
                  </button>
                  <button
                    type="button"
                    className={method === "free" ? "is-selected" : ""}
                    onClick={() => setMethod("free")}
                  >
                    <Clock3 size={18} />
                    <strong>自由计时</strong>
                    <span>不限时长，自己决定什么时候停</span>
                  </button>
                </div>
              </Section>

              {method === "timer" ? (
                <Section title="开始前的状态" description="不用先预演所有分心情况，真实发生后再记录。">
                  <label className="range-field">
                    <span>
                      现在的不适感
                      <strong>{discomfort}</strong>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={discomfort}
                      onChange={(event) => setDiscomfort(Number(event.target.value))}
                    />
                    <small>带着一点不适开始也可以，不必等它降到零。</small>
                  </label>
                  <button
                    type="button"
                    className="button button--primary button--large"
                    onClick={() => beginTimedRun(600, "D01")}
                  >
                    <Play size={18} />
                    开始 600 秒
                  </button>
                </Section>
              ) : null}

              {method === "lower" ? (
                <Section
                  title="写一个够低版本"
                  description="降低的是要求，不是价值。先匹配今天的精力。"
                >
                  <label className="field">
                    <span>我现在愿意做的版本</span>
                    <textarea
                      value={lowStep}
                      onChange={(event) => setLowStep(event.target.value)}
                      rows={3}
                    />
                  </label>
                  <button
                    type="button"
                    className="button button--primary button--large"
                    onClick={beginLowerThreshold}
                    disabled={!lowStep.trim()}
                  >
                    <Play size={18} />
                    用 2 分钟版本开始
                  </button>
                </Section>
              ) : null}

              {method === "free" ? (
                <Section
                  title="自由计时"
                  description="计时会一直向上累计，由你决定什么时候结束。"
                >
                  <button
                    type="button"
                    className="button button--primary button--large"
                    onClick={() => beginTimedRun(0, "FREE")}
                  >
                    <Play size={18} />
                    开始自由计时
                  </button>
                </Section>
              ) : null}
            </>
          ) : (
            <section className="timer-panel">
              <div className="timer-ring" style={{ "--progress": `${progress}%` } as React.CSSProperties}>
                <div>
                  <span>{formatSeconds(remaining)}</span>
                  <small>{finished ? "这一段结束" : "保持善意努力"}</small>
                </div>
              </div>
              <div className="timer-copy">
                <h2>{finished ? "继续，还是先停？" : "你只需要待在这一段里"}</h2>
                <p>
                  {finished
                    ? "两种情况都不是失败。选择继续会重新开始 10 分钟；选择停会记录本次结果并回到首页。"
                    : effectiveTimer?.methodId === "D02"
                      ? "只做 2 分钟，做完就停。"
                      : effectiveTimer?.freeMode
                        ? "自由计时中，由你决定什么时候结束。"
                        : "保持当前动作，计时结束后再决定继续或停。"}
                </p>
              </div>
              {finished ? (
                <div className="timer-actions">
                  <button
                    type="button"
                    className="button button--primary button--large"
                    onClick={() => chooseEnding("continued")}
                  >
                    <RotateCcw size={18} />
                    再继续 10 分钟
                  </button>
                  <button
                    type="button"
                    className="button button--secondary button--large"
                    onClick={() => chooseEnding("stopped")}
                  >
                    <Pause size={18} />
                    停，记录这次
                  </button>
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => setDistractionOpen(true)}
                  >
                    记录这次分心
                  </button>
                </div>
              ) : (
                <div className="timer-actions timer-actions--single">
                  {effectiveTimer?.freeMode ? (
                    <button
                      type="button"
                      className="button button--primary button--large"
                      onClick={() => chooseEnding("stopped")}
                    >
                      <Pause size={18} />
                      结束自由计时
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => setDistractionOpen(true)}
                  >
                    <Sparkles size={17} />
                    我分心了
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => navigate(`/rescue?taskId=${displayTask.id}`)}
                  >
                    <Waves size={17} />
                    现在卡住了
                  </button>
                  <span>计时会保存在本机；分心事件会保存到当前任务。</span>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {distractionOpen ? (
        <section className="distraction-sheet">
          <div className="distraction-sheet__head">
            <div>
              <span className="status-label">记录一次分心</span>
              <h2>刚才发生了什么？</h2>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => setDistractionOpen(false)}
            >
              暂时不记录
            </button>
          </div>
          <div className="distraction-trigger-grid">
            {[
              "手机通知",
              "想查资料",
              "突然想起别的事",
              "情绪或身体不舒服",
              "环境干扰",
              "其他"
            ].map((trigger) => (
              <button
                key={trigger}
                type="button"
                className={distractionTrigger === trigger ? "is-selected" : ""}
                onClick={() => setDistractionTrigger(trigger)}
              >
                {trigger}
              </button>
            ))}
          </div>
          <label className="field">
            <span>当时做了什么</span>
            <textarea
              rows={2}
              value={distractionBehavior}
              onChange={(event) => setDistractionBehavior(event.target.value)}
              placeholder="例如：打开浏览器查资料，结果刷了十分钟视频"
            />
          </label>
          <label className="field">
            <span>下次可以怎样提前应对</span>
            <textarea
              rows={2}
              value={distractionPlan}
              onChange={(event) => setDistractionPlan(event.target.value)}
              placeholder="例如：如果想到要查资料，就先写到纸上，计时结束后再查"
            />
          </label>
          <div className="distraction-sheet__actions">
            <button
              type="button"
              className="button button--secondary"
              onClick={generateDistractionPlan}
              disabled={
                distractionLoading ||
                (!distractionTrigger.trim() && !distractionBehavior.trim())
              }
            >
              <Sparkles size={16} />
              {distractionLoading ? "正在想方案…" : "AI 帮我想一个"}
            </button>
            <button
              type="button"
              className="button button--primary"
              onClick={saveDistraction}
              disabled={
                !distractionTrigger.trim() && !distractionBehavior.trim()
              }
            >
              保存分心记录
            </button>
          </div>
        </section>
      ) : null}

      <div className="back-row">
        <button
          type="button"
          className="button button--ghost button--compact"
          onClick={() => navigate("/")}
        >
          <ArrowLeft size={15} />
          回首页
        </button>
      </div>
    </>
  );
}

function secondsLeft(snapshot: TimerSnapshot) {
  const elapsed = Math.floor((Date.now() - snapshot.startedAt) / 1000);
  return Math.max(0, snapshot.durationSeconds - elapsed);
}

function timerElapsedSeconds(snapshot: TimerSnapshot) {
  return Math.max(
    0,
    Math.floor((Date.now() - snapshot.startedAt) / 1000)
  );
}

function readTimerSnapshot(): TimerSnapshot | null {
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TimerSnapshot>;
    if (
      typeof parsed.taskId !== "string" ||
      typeof parsed.sessionId !== "string" ||
      typeof parsed.startedAt !== "number" ||
      typeof parsed.durationSeconds !== "number"
    ) {
      return null;
    }
    return {
      taskId: parsed.taskId,
      sessionId: parsed.sessionId,
      startedAt: parsed.startedAt,
      durationSeconds: parsed.durationSeconds,
      freeMode: Boolean(parsed.freeMode),
      methodId:
        typeof parsed.methodId === "string"
          ? parsed.methodId
          : parsed.durationSeconds === 120
            ? "D02"
            : "D01"
    };
  } catch {
    return null;
  }
}

function persistTimer(snapshot: TimerSnapshot | null) {
  try {
    if (!snapshot) {
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // The core timer still works in memory if local storage is unavailable.
  }
}

function formatSeconds(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
