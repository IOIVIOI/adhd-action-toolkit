import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mic,
  MicOff,
  Sparkles
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader, Section } from "../components/ui";
import { useApp } from "../context/AppContext";
import { createId } from "../lib/id";
import {
  clarifyInterviewTurn,
  type ClarifyQuestion,
  type ClarifyReady,
  type InterviewMessage
} from "../lib/interview";
import { useRouter } from "../router";
import type { ClarificationStep, TaskNode } from "../types";

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

export function AIClarifierPage() {
  const { location, navigate } = useRouter();
  const { tasks, saveClarification, updateTask } = useApp();
  const taskId = location.params.get("taskId");
  const selectedTask = tasks.find((task) => task.id === taskId);
  const candidates = useMemo(
    () => tasks.filter((task) => ["inbox", "clarified", "deferred"].includes(task.status)),
    [tasks]
  );

  const [locationText, setLocationText] = useState("家");
  const [materials, setMaterials] = useState("电脑");
  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [question, setQuestion] = useState<ClarifyQuestion | null>(null);
  const [ready, setReady] = useState<ClarifyReady | null>(null);
  const [tree, setTree] = useState<TaskNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const startedRef = useRef(false);

  const turnCount = messages.filter((message) => message.role === "user").length;
  const selectedNode = tree.find((node) => node.id === selectedNodeId) ?? null;

  useEffect(() => {
    if (!selectedTask || startedRef.current) return;
    startedRef.current = true;
    const initialMessages: InterviewMessage[] = [
      { role: "user", content: selectedTask.raw_text }
    ];
    setMessages(initialMessages);
    setLoading(true);
    clarifyInterviewTurn({
      taskText: selectedTask.raw_text,
      location: locationText,
      materials,
      messages: initialMessages,
      turn: 1
    })
      .then((result) => {
        if (result.status === "ready") {
          setReady(result);
          setTree(result.task_tree);
          setSelectedNodeId(result.current_node_id);
        }
        else {
          setQuestion(result);
          setMessages((current) => [
            ...current,
            { role: "assistant", content: result.message }
          ]);
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [selectedTask, locationText, materials]);

  const sendAnswer = async (value: string) => {
    const text = value.trim();
    if (!selectedTask || !text || loading || ready) return;
    const userMessage: InterviewMessage = { role: "user", content: text };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setAnswer("");
    setQuestion(null);
    setLoading(true);
    setError("");
    try {
      const result = await clarifyInterviewTurn({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials,
        messages: nextMessages,
        turn: turnCount + 1
      });
      if (result.status === "ready") {
        setReady(result);
        setTree(result.task_tree);
        setSelectedNodeId(result.current_node_id);
      } else {
        setQuestion(result);
        setMessages((current) => [
          ...current,
          { role: "assistant", content: result.message }
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI 暂时不可用");
    } finally {
      setLoading(false);
    }
  };

  const generateNow = async () => {
    if (!selectedTask || loading || ready) return;
    setQuestion(null);
    setLoading(true);
    setError("");
    try {
      const result = await clarifyInterviewTurn({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials,
        messages,
        turn: turnCount,
        forceReady: true
      });
      if (result.status === "ready") {
        setReady(result);
        setTree(result.task_tree);
        setSelectedNodeId(result.current_node_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI 暂时不可用");
    } finally {
      setLoading(false);
    }
  };

  const startVoice = () => {
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setError("当前浏览器不支持语音输入，可以直接打字。");
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "zh-CN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join("");
      setAnswer((current) => `${current}${transcript}`);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setError("语音识别没有完成，可以直接打字。");
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const acceptResult = () => {
    if (!selectedTask || !ready) return;
    const steps: ClarificationStep[] = ready.steps
      .filter((text) => text.trim())
      .map((text) => ({ id: createId("step"), text, done: false }));
    saveClarification(
      selectedTask.id,
      selectedNode?.title || ready.clarified_title,
      selectedNode?.action || ready.clarified_action,
      steps
    );
    updateTask(selectedTask.id, {
      completion_criteria: ready.criteria,
      start_cue: ready.start_cue,
      stop_point: ready.stop_point,
      task_tree: tree,
      selected_node_id: selectedNodeId ?? ready.current_node_id,
      linked_method_ids: Array.from(
        new Set([...selectedTask.linked_method_ids, "B01", "B02"])
      ),
      ai_meta: {
        generated_at: new Date().toISOString(),
        model: "deepseek-chat",
        transcript_turns: turnCount,
        assumptions: ready.assumptions,
        unknowns: ready.unknowns
      }
    });
    navigate(`/start?taskId=${selectedTask.id}&saved=1`);
  };

  const updateSelectedNode = (patch: Partial<TaskNode>) => {
    if (!selectedNodeId) return;
    setTree((current) =>
      current.map((node) => (node.id === selectedNodeId ? { ...node, ...patch } : node))
    );
  };

  if (!selectedTask) {
    return (
      <>
        <PageHeader
          eyebrow="AI 任务访谈"
          title="聊清楚，再开始"
          description="AI 按任务复杂度持续提问，最后生成任务树和当前动作。"
        />
        <Section title="选择要澄清的任务" description="原始文字不会改变。">
          {candidates.length === 0 ? (
            <button
              type="button"
              className="button button--primary"
              onClick={() => navigate("/inbox")}
            >
              先去捕获任务
            </button>
          ) : (
            <ul className="picker-list">
              {candidates.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/ai-clarify?taskId=${task.id}`)}
                  >
                    <span>{task.raw_text}</span>
                    <ArrowRight size={17} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="AI 任务访谈 · B01 + B02"
        title="聊清楚，再开始"
        description={`原话：${selectedTask.raw_text}`}
        actions={
          <button
            type="button"
            className="button button--ghost"
            onClick={() => navigate(`/clarify?taskId=${selectedTask.id}`)}
          >
            <ArrowLeft size={16} />
            改用手动澄清
          </button>
        }
      />

      <div className="ai-interview-layout">
        <section className="ai-context-card">
          <span className="status-label">访谈场景</span>
          <label className="field">
            <span>现在在哪里</span>
            <select value={locationText} onChange={(event) => setLocationText(event.target.value)}>
              <option>家</option>
              <option>图书馆</option>
              <option>教室</option>
              <option>路上</option>
            </select>
          </label>
          <label className="field">
            <span>手边有什么</span>
            <select value={materials} onChange={(event) => setMaterials(event.target.value)}>
              <option>电脑</option>
              <option>手机</option>
              <option>纸笔</option>
              <option>电脑和资料</option>
            </select>
          </label>
          <p className="ai-limit-note">不设固定轮数。信息足够后生成任务树，也可以随时要求先给最小版本。</p>
        </section>

        <section className="ai-chat-card">
          <div className="ai-chat-head">
            <Sparkles size={17} />
            <strong>AI 访谈</strong>
            <span>第 {turnCount} 轮 · 自适应访谈</span>
          </div>
          <div className="ai-chat-log" aria-live="polite">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`ai-bubble ai-bubble--${message.role}`}
              >
                {message.content}
              </div>
            ))}
            {loading ? <div className="ai-bubble ai-bubble--assistant">正在想下一个必要问题…</div> : null}
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          {question && !loading ? (
            <div className="ai-answer-zone">
              <p className="ai-question">{question.message}</p>
              <div className="ai-options">
                {question.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className="button button--secondary button--compact"
                    onClick={() => sendAnswer(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="ai-input-row">
                <input
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") sendAnswer(answer);
                  }}
                  placeholder="也可以直接说"
                />
                <button
                  type="button"
                  className={`icon-button${listening ? " is-listening" : ""}`}
                  onClick={listening ? stopVoice : startVoice}
                  aria-label={listening ? "停止语音" : "语音输入"}
                >
                  {listening ? <MicOff size={17} /> : <Mic size={17} />}
                </button>
                <button
                  type="button"
                  className="button button--primary button--compact"
                  onClick={() => sendAnswer(answer)}
                  disabled={!answer.trim()}
                >
                  发送
                </button>
              </div>
              <button type="button" className="text-button" onClick={generateNow}>
                先给我任务树和最小动作
              </button>
            </div>
          ) : null}

          {ready ? (
            <div className="ai-result-card">
              <span className="status-label"><Check size={14} /> 已生成任务树</span>
              <h2>{ready.clarified_title}</h2>
              <p className="ai-result-copy">{ready.clarified_action}</p>
              <div className="task-tree-editor">
                <span className="status-label">任务树</span>
                {tree.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    className={`task-tree-node task-tree-node--${node.level} ${
                      selectedNodeId === node.id ? "is-selected" : ""
                    }`}
                    onClick={() => setSelectedNodeId(node.id)}
                  >
                    <span>{node.level === "goal" ? "目标" : node.level === "deliverable" ? "交付物" : node.level === "work_package" ? "工作包" : "动作"}</span>
                    <strong>{node.title}</strong>
                  </button>
                ))}
                {selectedNode ? (
                  <div className="task-tree-node-edit">
                    <label className="field">
                      <span>节点名称</span>
                      <input
                        value={selectedNode.title}
                        onChange={(event) => updateSelectedNode({ title: event.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>动作</span>
                      <textarea
                        rows={2}
                        value={selectedNode.action ?? ""}
                        onChange={(event) => updateSelectedNode({ action: event.target.value })}
                        placeholder="选中动作节点时可编辑"
                      />
                    </label>
                  </div>
                ) : null}
              </div>
              <dl>
                <div><dt>预计</dt><dd>{ready.minutes} 分钟</dd></div>
                <div><dt>完成标准</dt><dd>{ready.criteria}</dd></div>
                <div><dt>开始线索</dt><dd>{ready.start_cue}</dd></div>
                <div><dt>停点</dt><dd>{ready.stop_point}</dd></div>
              </dl>
              {ready.unknowns.length ? (
                <p className="ai-unknown">待确认：{ready.unknowns.join("；")}</p>
              ) : null}
              <button type="button" className="button button--primary button--large" onClick={acceptResult}>
                采用并去启动 <ArrowRight size={17} />
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
