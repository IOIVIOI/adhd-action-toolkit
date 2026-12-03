import { Bot, ListChecks, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AssistantCommand } from "../components/AssistantCommand";
import {
  useAssistant,
  type AssistantUiState
} from "../context/AssistantContext";
import { useRouter } from "../router";
import { AIClarifierPage } from "./AIClarifierPage";
import { HomePage } from "./HomePage";
import { InboxPage } from "./InboxPage";

type AssistantMode = "today" | "capture" | "clarify";

function assistantStateCopy(state: AssistantUiState) {
  if (state === "listening") return "我在听，你慢慢说";
  if (state === "thinking") return "我在整理，不用你一次想清楚";
  if (state === "ready") return "我把下一步整理好了";
  if (state === "success") return "已经向前走了一步";
  if (state === "error") return "这一步没接上，可以重试或自己改";
  return "芽芽 · AI 助理";
}

function AssistantCollapsedBar() {
  const { assistantState, turns, setDrawerOpen } = useAssistant();
  const latest = turns.at(-1);
  return (
    <button
      type="button"
      className="assistant-collapsed-bar"
      onClick={() => setDrawerOpen(true)}
    >
      <img
        src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
        alt=""
        aria-hidden="true"
      />
      <span>
        <small>{assistantStateCopy(assistantState)}</small>
        <strong>
          {latest?.response?.message || "芽芽已收起，点和我说下一件事"}
        </strong>
      </span>
      <MessageCircle size={18} />
    </button>
  );
}

export function AssistantPage() {
  const { location, navigate } = useRouter();
  const { assistantState, reportAssistantState } = useAssistant();
  const requested = location.params.get("mode");
  const mode: AssistantMode =
    requested === "capture" || requested === "clarify" ? requested : "today";
  const taskId = location.params.get("taskId");
  const [clarifyTaskId, setClarifyTaskId] = useState<string | undefined>(
    taskId ?? undefined
  );

  useEffect(() => {
    if (taskId) setClarifyTaskId(taskId);
  }, [taskId]);

  const openMode = (nextMode: AssistantMode, nextTaskId?: string) => {
    const query = new URLSearchParams({ mode: nextMode });
    if (nextTaskId) query.set("taskId", nextTaskId);
    navigate(`/assistant?${query.toString()}`);
  };

  return (
    <>
      <section
        className={`assistant-hero assistant-hero--${assistantState}${mode === "today" ? "" : " is-compact"}`}
      >
        <div className="assistant-hero__avatar" aria-hidden="true">
          <img
            src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
            alt=""
          />
          <span className="assistant-hero__pulse" />
          <span className="assistant-hero__listening">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div>
          <span className="status-label">
            <Bot size={14} /> {assistantStateCopy(assistantState)}
          </span>
          <h1>{mode === "today" ? "今天想完成什么？" : "我在这里，慢慢说"}</h1>
          <p>说出来就行。我会先整理你的意思，再把你带到正确的位置。</p>
        </div>
      </section>

      {mode === "today" ? <AssistantCommand /> : <AssistantCollapsedBar />}

      <nav className="assistant-mode-tabs" aria-label="助理功能">
        <button
          type="button"
          className={mode === "today" ? "is-selected" : ""}
          onClick={() => openMode("today")}
        >
          <Sparkles size={16} />
          今天
        </button>
        <button
          type="button"
          className={mode === "capture" ? "is-selected" : ""}
          onClick={() => openMode("capture")}
        >
          <ListChecks size={16} />
          记下
        </button>
        <button
          type="button"
          className={mode === "clarify" ? "is-selected" : ""}
          onClick={() => openMode("clarify", clarifyTaskId)}
        >
          <Sparkles size={16} />
          拆任务
        </button>
      </nav>

      <div hidden={mode !== "today"}>
        <HomePage embedded />
      </div>
      <div hidden={mode !== "capture"}>
        <InboxPage
          embedded
          onClarifyTask={(nextTaskId) => {
            setClarifyTaskId(nextTaskId);
            openMode("clarify", nextTaskId);
          }}
        />
      </div>
      <div hidden={mode !== "clarify"}>
        <AIClarifierPage
          key={clarifyTaskId ?? "clarify"}
          embedded
          onAssistantStateChange={reportAssistantState}
        />
      </div>
    </>
  );
}
