import { Bot, LoaderCircle, X } from "lucide-react";
import { useAssistant } from "../context/AssistantContext";
import { useRouter } from "../router";
import { AssistantCommand } from "./AssistantCommand";

function stateLabel(state: string) {
  if (state === "listening") return "正在听";
  if (state === "thinking") return "正在整理";
  if (state === "ready") return "等你确认";
  if (state === "success") return "刚完成一步";
  if (state === "error") return "需要重试";
  return "随时可以聊";
}

export function AssistantDock() {
  const { location } = useRouter();
  const {
    assistantState,
    turns,
    drawerOpen,
    setDrawerOpen,
    transitionMessage,
    hintVisible,
    dismissHint
  } = useAssistant();
  const hideLauncher =
    location.path === "/" ||
    location.path === "/assistant" ||
    location.path === "/start";
  const latestMessage = turns.at(-1)?.response?.message;

  return (
    <>
      {transitionMessage ? (
        <div className="assistant-navigation-toast" role="status">
          <LoaderCircle className="spin" size={18} />
          <span>{transitionMessage}</span>
        </div>
      ) : null}

      {!hideLauncher && !drawerOpen ? (
        <div className="assistant-dock">
          {hintVisible ? (
            <div className="assistant-dock__hint" role="status">
              <button
                type="button"
                className="assistant-dock__hint-close"
                onClick={dismissHint}
                aria-label="关闭提示"
              >
                <X size={13} />
              </button>
              <strong>不知道怎么用？</strong>
              <span>和我说就行，我会带你去下一步。</span>
            </div>
          ) : null}
          <button
            type="button"
            className={`assistant-dock__launcher assistant-dock__launcher--${assistantState}`}
            onClick={() => {
              dismissHint();
              setDrawerOpen(true);
            }}
            aria-label="打开芽芽 AI 助理"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
              alt=""
            />
            <span>{stateLabel(assistantState)}</span>
          </button>
        </div>
      ) : null}

      {drawerOpen ? (
        <div className="assistant-drawer-shell">
          <button
            type="button"
            className="assistant-drawer__backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-label="关闭芽芽对话"
          />
          <aside
            className="assistant-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="芽芽 AI 助理"
          >
            <header className="assistant-drawer__head">
              <img
                src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
                alt="芽芽"
              />
              <div>
                <span className="status-label">
                  <Bot size={14} /> 芽芽 · AI 助理
                </span>
                <strong>{stateLabel(assistantState)}</strong>
                <small>{latestMessage || "直接告诉我你现在想做什么。"}</small>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭对话"
              >
                <X size={18} />
              </button>
            </header>
            <div className="assistant-drawer__body">
              <AssistantCommand compact />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
