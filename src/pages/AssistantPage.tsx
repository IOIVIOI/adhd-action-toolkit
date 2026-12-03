import { Bot, ListChecks, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "../router";
import { AIClarifierPage } from "./AIClarifierPage";
import { HomePage } from "./HomePage";
import { InboxPage } from "./InboxPage";

type AssistantMode = "today" | "capture" | "clarify";

export function AssistantPage() {
  const { location, navigate } = useRouter();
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
      <section className={`assistant-hero${mode === "today" ? "" : " is-compact"}`}>
        <img
          src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
          alt="芽芽，AI 助理"
        />
        <div>
          <span className="status-label">
            <Bot size={14} /> 芽芽 · AI 助理
          </span>
          <h1>{mode === "today" ? "今天想完成什么？" : "我在这里，慢慢说"}</h1>
          <p>先帮你把事情变小一点，再决定什么时候做。</p>
        </div>
      </section>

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
        <AIClarifierPage key={clarifyTaskId ?? "clarify"} embedded />
      </div>
    </>
  );
}
