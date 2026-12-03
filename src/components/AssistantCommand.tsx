import {
  ArrowRight,
  Check,
  LoaderCircle,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Undo2
} from "lucide-react";
import { useAssistant, type AssistantTurn } from "../context/AssistantContext";

const quickSuggestions = [
  "我有一件事要记",
  "我不知道怎么开始",
  "帮我安排明天",
  "我现在卡住了"
];

function actionLabel(turn: AssistantTurn) {
  if (turn.actionStatus === "done") return "";
  if (turn.actionStatus === "undone") return "";
  if (turn.actionStatus === "running") return "正在记到任务…";
  if (turn.response?.action === "capture") return "确认记到任务";
  if (turn.response?.action === "clarify_task") return "去拆这个任务";
  if (turn.response?.action === "open_schedule") return "去安排这一天";
  if (turn.response?.action === "open_rescue") return "带我去重新接上";
  if (turn.response?.action === "open_tasks") return "去看当前下一步";
  return "";
}

export function AssistantCommand({
  compact = false
}: {
  compact?: boolean;
}) {
  const {
    quickText,
    setQuickText,
    turns,
    quickLoading,
    listening,
    recordingSeconds,
    startVoice,
    stopVoice,
    sendMessage,
    runAction,
    undoAction,
    continueClarify,
    openTasks
  } = useAssistant();
  const visibleTurns = turns.slice(compact ? -3 : -5);
  const latestTurnId = visibleTurns.at(-1)?.id;

  return (
    <section
      className={`assistant-command${compact ? " assistant-command--compact" : ""}`}
      aria-label="和芽芽对话"
    >
      <div className="assistant-command__head">
        <div>
          <span className="status-label">
            <Sparkles size={14} /> 直接告诉芽芽
          </span>
          <strong>不用学习网页怎么用，说你现在想做什么。</strong>
        </div>
        <small>先理解，再让你确认</small>
      </div>

      <div className="assistant-command__input">
        <input
          value={quickText}
          onChange={(event) => setQuickText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void sendMessage(quickText);
          }}
          placeholder="例如：明天下午两小时整理访谈，但我不知道怎么开始"
          aria-label="告诉 AI 你现在想做什么"
        />
        <button
          type="button"
          className={`icon-button${listening ? " is-listening" : ""}`}
          onClick={listening ? stopVoice : startVoice}
          aria-label={listening ? "停止语音输入" : "语音输入"}
        >
          {listening ? <MicOff size={17} /> : <Mic size={17} />}
        </button>
        <button
          type="button"
          className="button button--primary button--compact"
          onClick={() => void sendMessage(quickText)}
          disabled={!quickText.trim() || quickLoading}
        >
          <Send size={15} />
          {quickLoading ? "整理中" : "发送"}
        </button>
      </div>

      {listening ? (
        <p className="assistant-command__listening">
          正在听 · {recordingSeconds}/60 秒 · 说完后自己点停止
        </p>
      ) : null}

      {!visibleTurns.length ? (
        <div className="assistant-command__suggestions">
          {quickSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void sendMessage(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      {visibleTurns.length ? (
        <div className="assistant-conversation" aria-live="polite">
          {visibleTurns.map((turn) => (
            <div key={turn.id} className="assistant-turn">
              {turn.user ? (
                <p className="assistant-turn__user">{turn.user}</p>
              ) : null}
              {turn.error ? (
                <p className="form-error">{turn.error}</p>
              ) : null}
              {turn.response ? (
                <div className="assistant-turn__assistant">
                  <img
                    src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
                    alt=""
                    aria-hidden="true"
                  />
                  <div className="assistant-turn__reply">
                    <strong>{turn.response.message}</strong>
                    {turn.response.support_message ? (
                      <p className="ai-support-note">
                        {turn.response.support_message}
                      </p>
                    ) : null}

                    {turn.actionStatus === "done" ? (
                      <div className="assistant-action-success" role="status">
                        <span>
                          <Check size={15} /> 已记到「我的任务」
                        </span>
                        <strong>{turn.createdTaskTitle}</strong>
                        <small>现在还没有下一步，需要时可以继续拆。</small>
                        <div className="assistant-action-success__actions">
                          <button
                            type="button"
                            className="button button--primary button--compact"
                            onClick={() => continueClarify(turn.id)}
                          >
                            帮我拆下一步
                            <ArrowRight size={15} />
                          </button>
                          <button
                            type="button"
                            className="button button--secondary button--compact"
                            onClick={() => openTasks(turn.id)}
                          >
                            去我的任务
                          </button>
                          <button
                            type="button"
                            className="button button--ghost button--compact"
                            onClick={() => undoAction(turn.id)}
                          >
                            <Undo2 size={15} />
                            撤销
                          </button>
                        </div>
                      </div>
                    ) : turn.actionStatus === "undone" ? (
                      <div className="assistant-action-undone" role="status">
                        <Undo2 size={15} />
                        已撤销，没有保留这条任务。
                      </div>
                    ) : (
                      <>
                        {turn.actionStatus === "error" ? (
                          <p className="form-error">
                            {turn.actionError || "没有保存成功，请重试。"}
                          </p>
                        ) : null}
                        {actionLabel(turn) ? (
                          <button
                            type="button"
                            className="button button--primary"
                            onClick={() => void runAction(turn.id)}
                            disabled={turn.actionStatus === "running"}
                          >
                            {turn.actionStatus === "running" ? (
                              <LoaderCircle className="spin" size={16} />
                            ) : (
                              <ArrowRight size={16} />
                            )}
                            {actionLabel(turn)}
                          </button>
                        ) : null}
                      </>
                    )}

                    {turn.response.action === "answer" &&
                    turn.response.suggested_replies.length ? (
                      <div className="assistant-command__suggestions">
                        {turn.response.suggested_replies.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => void sendMessage(suggestion)}
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : turn.id === latestTurnId && turn.user && quickLoading ? (
                <div className="assistant-turn__assistant">
                  <img
                    src={`${import.meta.env.BASE_URL}assets/buddy-assistant.jpg`}
                    alt=""
                    aria-hidden="true"
                  />
                  <div className="assistant-turn__reply">
                    <strong>我在整理你的意思，不用你一次想清楚。</strong>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
