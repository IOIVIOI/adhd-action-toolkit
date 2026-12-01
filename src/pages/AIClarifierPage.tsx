import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mic,
  MicOff,
  Paperclip,
  Sparkles,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PageHeader, Section } from "../components/ui";
import { useApp } from "../context/AppContext";
import { createId } from "../lib/id";
import {
  clarifyInterviewTurn,
  refineNodeTurn,
  type ClarifyQuestion,
  type ClarifyReady,
  type InterviewMessage,
  type RefineProposal,
  type RefineQuestion
} from "../lib/interview";
import {
  deleteAttachmentText,
  extractAttachment,
  loadAttachmentText,
  saveAttachmentText,
  type ExtractedAttachment
} from "../lib/files";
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

const PHASES = [
  { key: "define", label: "定义任务" },
  { key: "decompose", label: "拆解结构" },
  { key: "context", label: "适配场景" },
  { key: "confirm", label: "确认任务树" }
] as const;

interface RefineState {
  nodeId: string;
  messages: InterviewMessage[];
  question: RefineQuestion | null;
  proposal: RefineProposal | null;
  loading: boolean;
  error: string;
  turn: number;
}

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
  const [mode, setMode] = useState<"quick" | "deep" | null>(null);
  const [showStatus, setShowStatus] = useState(false);
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(new Set());
  const [refine, setRefine] = useState<RefineState | null>(null);
  const [newNodeIds, setNewNodeIds] = useState<Set<string>>(new Set());
  const [attachments, setAttachments] = useState<ExtractedAttachment[]>([]);
  const [attachmentLoading, setAttachmentLoading] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedExistingTreeRef = useRef(false);
  const fromTree = location.params.get("fromTree") === "1";
  const requestedNodeId = location.params.get("nodeId");

  useEffect(() => {
    const saved = selectedTask?.attachments ?? [];
    if (!saved.length) return;
    let cancelled = false;
    Promise.all(
      saved.map(async (attachment) => ({
        ...attachment,
        text: await loadAttachmentText(attachment.id)
      }))
    ).then((loaded) => {
      if (!cancelled) setAttachments(loaded);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [selectedTask?.id]);

  useEffect(() => {
    if (
      !fromTree ||
      loadedExistingTreeRef.current ||
      !selectedTask?.task_tree?.length
    ) {
      return;
    }
    loadedExistingTreeRef.current = true;
    const currentId =
      requestedNodeId ||
      selectedTask.selected_node_id ||
      selectedTask.task_tree.find((node) => node.level === "action")?.id ||
      selectedTask.task_tree[0].id;
    const currentNode = selectedTask.task_tree.find((node) => node.id === currentId);
    setMode("deep");
    setTree(selectedTask.task_tree);
    setSelectedNodeId(currentId);
    setReady({
      status: "ready",
      summary: "已加载当前任务树，可以继续查看或细化。",
      task_tree: selectedTask.task_tree,
      current_node_id: currentId,
      clarified_title: selectedTask.clarified_title || selectedTask.raw_text,
      clarified_action:
        selectedTask.clarified_action ||
        currentNode?.action ||
        currentNode?.title ||
        selectedTask.raw_text,
      minutes: currentNode?.minutes ?? 5,
      criteria: selectedTask.completion_criteria || currentNode?.criteria || "完成当前动作",
      materials: currentNode?.materials ?? [],
      start_cue: selectedTask.start_cue || currentNode?.start_cue || "",
      stop_point: selectedTask.stop_point || currentNode?.stop_point || "",
      steps: selectedTask.steps.map((step) => step.text),
      assumptions: selectedTask.ai_meta?.assumptions ?? [],
      unknowns: selectedTask.ai_meta?.unknowns ?? []
    });
  }, [fromTree, requestedNodeId, selectedTask]);

  const turnCount = messages.filter((message) => message.role === "user").length;
  const selectedNode = tree.find((node) => node.id === selectedNodeId) ?? null;
  const progress = ready ? 100 : question?.progress ?? Math.min(20 + turnCount * 8, 85);
  const currentPhase = ready ? "confirm" : question?.phase ?? "define";
  const errorCopy =
    error === "AI_QUOTA_EXHAUSTED"
      ? "本月体验资源已用完。手动任务树、方法库和已有任务仍然可用。"
      : error === "AI_AUTH_FAILED"
        ? "AI 服务配置异常。任务内容已保存，可以改用手动澄清。"
        : error === "AI_UNAVAILABLE"
          ? "AI 暂时不可用。可以重试，或改用手动澄清。"
          : error;
  const refineErrorCopy =
    refine?.error === "AI_QUOTA_EXHAUSTED"
      ? "本月体验资源已用完。任务树仍可手动编辑。"
      : refine?.error === "AI_AUTH_FAILED"
        ? "AI 服务配置异常。可以手动编辑当前节点。"
        : refine?.error === "AI_UNAVAILABLE"
          ? "AI 暂时不可用。可以重试或手动编辑。"
          : refine?.error ?? "";
  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, TaskNode[]>();
    tree.forEach((node) => {
      const key = node.parent_id;
      map.set(key, [...(map.get(key) ?? []), node]);
    });
    map.forEach((nodes) => nodes.sort((a, b) => a.order - b.order));
    return map;
  }, [tree]);

  useEffect(() => {
    const currentId = selectedNodeId ?? ready?.current_node_id;
    if (!tree.length || !currentId) return;
    const path = new Set<string>();
    let current = tree.find((node) => node.id === currentId);
    while (current) {
      path.add(current.id);
      current = current.parent_id
        ? tree.find((node) => node.id === current?.parent_id)
        : undefined;
    }
    const next = new Set<string>();
    tree.forEach((node) => {
      const children = childrenByParent.get(node.id) ?? [];
      if (children.length && !path.has(node.id)) next.add(node.id);
    });
    setCollapsedNodeIds(next);
  }, [selectedNodeId, ready?.current_node_id, tree, childrenByParent]);

  const startInterview = async (selectedMode: "quick" | "deep") => {
    if (!selectedTask || loading) return;
    setMode(selectedMode);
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
      turn: 1,
      mode: selectedMode,
      attachments
    })
      .then((result) => {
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
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  const addAttachments = async (files: FileList | null) => {
    if (!files?.length) return;
    setAttachmentLoading(true);
    setError("");
    try {
      const next: ExtractedAttachment[] = [];
      for (const file of Array.from(files)) {
        const extracted = await extractAttachment(file);
        await saveAttachmentText(extracted);
        next.push(extracted);
      }
      setAttachments((current) => [...current, ...next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "附件读取失败");
    } finally {
      setAttachmentLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeAttachment = async (id: string) => {
    setAttachments((current) => current.filter((item) => item.id !== id));
    await deleteAttachmentText(id).catch(() => undefined);
  };

  const resetInterview = () => {
    setMode(null);
    setMessages([]);
    setQuestion(null);
    setReady(null);
    setTree([]);
    setSelectedNodeId(null);
    setError("");
    setCollapsedNodeIds(new Set());
  };

  const sendAnswer = async (value: string) => {
    const text = value.trim();
    if (!selectedTask || !text || loading || ready || !mode) return;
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
        turn: turnCount + 1,
        mode,
        attachments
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

  const continueWholeTree = async () => {
    if (!selectedTask || !mode || !tree.length || loading) return;
    const initialMessages: InterviewMessage[] = [
      { role: "user", content: "请基于当前任务树，继续澄清还没明确或需要调整的部分。" }
    ];
    setMessages(initialMessages);
    setQuestion(null);
    setReady(null);
    setLoading(true);
    setError("");
    try {
      const result = await clarifyInterviewTurn({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials,
        messages: initialMessages,
        turn: 1,
        mode,
        attachments,
        existingTree: tree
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
    if (!selectedTask || loading || ready || !mode) return;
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
        forceReady: true,
        mode,
        attachments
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

  const runRefineTurn = async (
    nodeId: string,
    messages: InterviewMessage[],
    turn: number,
    forceReady = false
  ) => {
    if (!selectedTask || !mode) return;
    setRefine({
      nodeId,
      messages,
      question: null,
      proposal: null,
      loading: true,
      error: "",
      turn
    });
    try {
      const result = await refineNodeTurn({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials,
        taskTree: tree,
        nodeId,
        mode,
        attachments,
        messages,
        turn,
        forceReady
      });
      if (result.status === "question") {
        const nextMessages: InterviewMessage[] = [
          ...messages,
          { role: "assistant", content: result.message }
        ];
        setRefine({
          nodeId,
          messages: nextMessages,
          question: result,
          proposal: null,
          loading: false,
          error: "",
          turn
        });
      } else {
        setRefine({
          nodeId,
          messages,
          question: null,
          proposal: result,
          loading: false,
          error: "",
          turn
        });
      }
    } catch (err) {
      setRefine({
        nodeId,
        messages,
        question: null,
        proposal: null,
        loading: false,
        error: err instanceof Error ? err.message : "细化失败",
        turn
      });
    }
  };

  const refineSelectedNode = () => {
    if (!selectedNodeId || loading) return;
    setAnswer("");
    void runRefineTurn(selectedNodeId, [], 1);
  };

  const sendRefineAnswer = (value: string) => {
    const text = value.trim();
    if (!refine || !text || refine.loading) return;
    const nextMessages: InterviewMessage[] = [
      ...refine.messages,
      { role: "user", content: text }
    ];
    setAnswer("");
    void runRefineTurn(refine.nodeId, nextMessages, refine.turn + 1);
  };

  const forceRefineProposal = () => {
    if (!refine || refine.loading) return;
    void runRefineTurn(refine.nodeId, refine.messages, refine.turn, true);
  };

  const retryRefine = () => {
    if (!refine) return;
    void runRefineTurn(refine.nodeId, refine.messages, refine.turn);
  };

  const continueRefine = () => {
    if (!refine) return;
    const nextMessages: InterviewMessage[] = [
      ...refine.messages,
      { role: "user", content: "请继续补充这个节点，只补充还缺少的信息。" }
    ];
    void runRefineTurn(refine.nodeId, nextMessages, refine.turn + 1);
  };

  const cancelRefine = () => {
    setRefine(null);
    setAnswer("");
  };

  const applyRefine = () => {
    if (!refine?.proposal || !selectedNodeId) return;
    const existingIds = new Set(tree.map((node) => node.id));
    const idMap = new Map<string, string>();
    refine.proposal.nodes.forEach((node) => {
      idMap.set(node.id, existingIds.has(node.id) ? createId("node") : node.id);
    });
    const childCount = tree.filter((node) => node.parent_id === selectedNodeId).length;
    const merged = refine.proposal.nodes.map((node, index) => {
      const mappedId = idMap.get(node.id) ?? createId("node");
      const proposedParent = node.parent_id ?? selectedNodeId;
      const parentId = idMap.get(proposedParent) ??
        (existingIds.has(proposedParent) ? proposedParent : selectedNodeId);
      return {
        ...node,
        id: mappedId,
        parent_id: parentId,
        order: childCount + index + 1,
        status: "todo" as const
      };
    });
    const nextTree = [...tree, ...merged];
    const firstAction = merged.find((node) => node.level === "action") ?? merged[0];
    setTree(nextTree);
    setReady((current) => current ? {
      ...current,
      task_tree: nextTree,
      current_node_id: firstAction.id
    } : current);
    setSelectedNodeId(firstAction.id);
    setNewNodeIds(new Set(merged.map((node) => node.id)));
    setRefine(null);
    window.setTimeout(() => setNewNodeIds(new Set()), 2400);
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

  const acceptResult = (startNow = false) => {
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
      attachments: attachments.map((attachment) => ({
        id: attachment.id,
        name: attachment.name,
        mime: attachment.mime,
        size: attachment.size,
        excerpt: attachment.excerpt,
        truncated: attachment.truncated
      })),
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
    navigate(
      startNow
        ? `/start?taskId=${selectedTask.id}&saved=1`
        : `/task?taskId=${selectedTask.id}`
    );
  };

  const updateSelectedNode = (patch: Partial<TaskNode>) => {
    if (!selectedNodeId) return;
    setTree((current) =>
      current.map((node) => (node.id === selectedNodeId ? { ...node, ...patch } : node))
    );
  };

  const toggleNode = (nodeId: string) => {
    setCollapsedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const renderTreeNode = (node: TaskNode): ReactNode => {
    const children = childrenByParent.get(node.id) ?? [];
    const collapsed = collapsedNodeIds.has(node.id);
    const levelLabel =
      node.level === "goal"
        ? "目标"
        : node.level === "deliverable"
          ? "交付物"
          : node.level === "work_package"
            ? "工作包"
            : "动作";
    return (
      <li key={node.id} className={`task-tree-branch task-tree-branch--${node.level}`}>
        <div className="task-tree-row">
          <button
            type="button"
            className="task-tree-toggle"
            onClick={() => toggleNode(node.id)}
            disabled={!children.length}
            aria-label={collapsed ? "展开节点" : "折叠节点"}
          >
            {children.length ? (collapsed ? "+" : "−") : "·"}
          </button>
          <button
            type="button"
            className={`task-tree-node ${selectedNodeId === node.id ? "is-selected" : ""}${newNodeIds.has(node.id) ? " is-new" : ""}`}
            onClick={() => setSelectedNodeId(node.id)}
          >
            <span>{levelLabel}</span>
            <strong>{node.title}</strong>
          </button>
        </div>
        {children.length && !collapsed ? (
          <ul className="task-tree-children">{children.map(renderTreeNode)}</ul>
        ) : null}
      </li>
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
          <div className="ai-context-group">
            <span>现在在哪里</span>
            <div className="ai-pill-row">
              {["家", "图书馆", "教室", "路上"].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`ai-pill${locationText === option ? " is-selected" : ""}`}
                  onClick={() => setLocationText(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <div className="ai-context-group">
            <span>手边有什么</span>
            <div className="ai-pill-row">
              {["电脑", "手机", "纸笔", "电脑和资料"].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`ai-pill${materials === option ? " is-selected" : ""}`}
                  onClick={() => setMaterials(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <p className="ai-limit-note">不设固定轮数。信息足够后生成任务树，也可以随时要求先给最小版本。</p>
        </section>

        <section className="ai-chat-card">
          <div className="ai-chat-head">
            <Sparkles size={17} />
            <strong>AI 访谈</strong>
            <span>
              {mode ? (mode === "quick" ? "快速模式" : "深挖模式") : "选择模式"}
              {mode ? ` · 第 ${turnCount} 轮 · 信息 ${progress}%` : ""}
            </span>
            <button
              type="button"
              className="ai-mobile-status-toggle"
              onClick={() => setShowStatus((current) => !current)}
            >
              已确认 {progress}% · {showStatus ? "收起" : "查看"}
            </button>
          </div>
          <div className="ai-phase-stepper">
            {PHASES.map((phase) => {
              const currentIndex = PHASES.findIndex((item) => item.key === currentPhase);
              const index = PHASES.findIndex((item) => item.key === phase.key);
              return (
                <span
                  key={phase.key}
                  className={
                    index < currentIndex
                      ? "is-complete"
                      : index === currentIndex
                        ? "is-current"
                        : ""
                  }
                >
                  {phase.label}
                </span>
              );
            })}
          </div>
          <div className="ai-coverage">
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="ai-attachment-bar">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              multiple
              hidden
              onChange={(event) => addAttachments(event.target.files)}
            />
            <button
              type="button"
              className="button button--secondary button--compact"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachmentLoading}
            >
              <Paperclip size={15} />
              {attachmentLoading ? "读取中…" : "添加附件"}
            </button>
            {attachments.map((attachment) => (
              <span key={attachment.id} className="ai-attachment-chip">
                <span title={attachment.excerpt}>{attachment.name}</span>
                <button
                  type="button"
                  aria-label={`移除 ${attachment.name}`}
                  onClick={() => removeAttachment(attachment.id)}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          {!mode ? (
            <div className="ai-mode-picker">
              <button type="button" onClick={() => startInterview("quick")}>
                <strong>快速整理</strong>
                <span>约 5–8 个高价值问题，先生成任务树 v0</span>
              </button>
              <button type="button" onClick={() => startInterview("deep")}>
                <strong>深入拆解</strong>
                <span>可以继续追问，并按工作包逐层细化</span>
              </button>
            </div>
          ) : null}
          {mode ? (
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
          ) : null}

          {error ? (
            <div className="ai-error-card" role="alert">
              <strong>这一步没有完成</strong>
              <p>{errorCopy}</p>
              <div className="ai-error-actions">
                <button type="button" className="button button--secondary button--compact" onClick={resetInterview}>
                  重新选择模式
                </button>
                <button
                  type="button"
                  className="button button--ghost button--compact"
                  onClick={() => navigate(`/clarify?taskId=${selectedTask.id}`)}
                >
                  改用手动澄清
                </button>
              </div>
            </div>
          ) : null}

          {question && !loading ? (
            <div className="ai-answer-zone">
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
                  className="glass-pill-input"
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
              {refine ? (
                <div className="node-refine-panel">
                  <div className="refine-breadcrumb">
                    任务树 <span>›</span> {selectedNode?.title ?? "当前节点"} <span>›</span> 继续细化
                  </div>
                  <div className="ai-status-progress">
                    <span style={{ width: `${refine.proposal ? 100 : refine.question?.progress ?? 20}%` }} />
                  </div>
                  <div className="refine-head">
                    <div>
                      <span className="status-label">节点细化</span>
                      <h2>{selectedNode?.title ?? "当前节点"}</h2>
                    </div>
                    <button type="button" className="text-button" onClick={cancelRefine}>
                      返回任务树
                    </button>
                  </div>
                  <div className="refine-log" aria-live="polite">
                    {refine.messages.map((message, index) => (
                      <div key={`${message.role}-${index}`} className={`ai-bubble ai-bubble--${message.role}`}>
                        {message.content}
                      </div>
                    ))}
                    {refine.loading ? (
                      <div className="ai-bubble ai-bubble--assistant">正在细化这个节点…</div>
                    ) : null}
                  </div>
                  {refine.error ? (
                    <div className="ai-error-card" role="alert">
                      <strong>节点细化没有完成</strong>
                      <p>{refineErrorCopy}</p>
                      <div className="ai-error-actions">
                        <button type="button" className="button button--secondary button--compact" onClick={retryRefine}>
                          重试
                        </button>
                        <button type="button" className="button button--ghost button--compact" onClick={cancelRefine}>
                          手动编辑节点
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {refine.question && !refine.loading ? (
                    <div className="ai-answer-zone">
                      <div className="ai-options">
                        {refine.question.options.map((option) => (
                          <button
                            key={option}
                            type="button"
                            className="button button--secondary button--compact"
                            onClick={() => sendRefineAnswer(option)}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                      <div className="ai-input-row">
                        <input
                          className="glass-pill-input"
                          value={answer}
                          onChange={(event) => setAnswer(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") sendRefineAnswer(answer);
                          }}
                          placeholder="补充这个节点的信息"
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
                          onClick={() => sendRefineAnswer(answer)}
                          disabled={!answer.trim()}
                        >
                          发送
                        </button>
                      </div>
                      <button type="button" className="text-button" onClick={forceRefineProposal}>
                        直接生成细化方案
                      </button>
                    </div>
                  ) : null}
                  {refine.proposal ? (
                    <div className="refine-preview">
                      <span className="status-label">细化提案</span>
                      <p>{refine.proposal.summary}</p>
                      <strong>将新增 {refine.proposal.nodes.length} 个节点</strong>
                      <ul>
                        {refine.proposal.nodes.map((node) => (
                          <li key={node.id}>{node.title}</li>
                        ))}
                      </ul>
                      {refine.proposal.unknowns.length ? (
                        <p className="ai-unknown">待确认：{refine.proposal.unknowns.join("；")}</p>
                      ) : null}
                      <div className="ai-result-actions">
                        <button type="button" className="button button--primary button--large" onClick={applyRefine}>
                          应用细化
                        </button>
                        <button type="button" className="button button--secondary" onClick={continueRefine}>
                          继续补充
                        </button>
                        <button type="button" className="button button--ghost" onClick={cancelRefine}>
                          取消
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <span className="status-label"><Check size={14} /> 已生成任务树</span>
                  <h2>{ready.clarified_title}</h2>
                  <p className="ai-result-copy">{ready.clarified_action}</p>
                  <div className="task-tree-editor">
                    <span className="status-label">任务树</span>
                    <ul className="task-tree-graph">
                      {(childrenByParent.get(null) ?? []).map(renderTreeNode)}
                    </ul>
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
                  <div className="ai-result-actions">
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={continueWholeTree}
                      disabled={loading}
                    >
                      基于当前树继续澄清
                    </button>
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={refineSelectedNode}
                      disabled={!selectedNode || loading}
                    >
                      继续细化选中节点
                    </button>
                    <button type="button" className="button button--primary button--large" onClick={() => acceptResult(false)}>
                      保存任务树 <Check size={17} />
                    </button>
                    <button type="button" className="button button--secondary" onClick={() => acceptResult(true)}>
                      保存并现在启动 <ArrowRight size={17} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </section>

        <aside className={`ai-status-panel${showStatus ? " is-open" : ""}`}>
          <div className="ai-status-head">
            <span className="status-label">已确认信息</span>
            <strong>{progress}%</strong>
          </div>
          <div className="ai-status-progress">
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="ai-status-phases">
            {PHASES.map((phase) => {
              const currentIndex = PHASES.findIndex((item) => item.key === currentPhase);
              const index = PHASES.findIndex((item) => item.key === phase.key);
              return (
                <p
                  key={phase.key}
                  className={
                    index < currentIndex
                      ? "is-complete"
                      : index === currentIndex
                        ? "is-current"
                        : ""
                  }
                >
                  <span>{index < currentIndex ? "✓" : index === currentIndex ? "●" : "○"}</span>
                  {phase.label}
                </p>
              );
            })}
          </div>
          {question?.checkpoint ? (
            <div className="ai-status-summary">
              <span>阶段小结</span>
              <p>{question.checkpoint}</p>
            </div>
          ) : null}
          <p className="ai-status-note">
            已确认内容只用于整理任务树，不替代你的最终判断。
          </p>
        </aside>
      </div>
    </>
  );
}
