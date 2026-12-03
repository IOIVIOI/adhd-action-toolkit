import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mic,
  MicOff,
  Paperclip,
  Play,
  Sparkles,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PageHeader, Section } from "../components/ui";
import { useApp } from "../context/AppContext";
import { createId } from "../lib/id";
import {
  buildTaskSkeleton,
  refineNodeTurn,
  reviseTaskTree,
  type ClarifyQuestion,
  type InterviewMessage,
  type RefineProposal,
  type RefineQuestion,
  type TaskSkeleton,
  type TreeRevision
} from "../lib/interview";
import {
  deleteAttachmentText,
  extractAttachment,
  loadAttachmentText,
  saveAttachmentText,
  type ExtractedAttachment
} from "../lib/files";
import { useRouter } from "../router";
import {
  clarificationStateLabel,
  diffTaskTree,
  inferClarificationState,
  parentWorkPackage,
  recommendedWorkPackage,
  workPackageStats
} from "../lib/task-tree";
import type { TaskContractItem, TaskNode } from "../types";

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

interface RefineState {
  nodeId: string;
  messages: InterviewMessage[];
  question: RefineQuestion | null;
  proposal: RefineProposal | null;
  loading: boolean;
  error: string;
  turn: number;
  allowExtended: boolean;
}

function contractStateLabel(state: TaskContractItem["state"]) {
  if (state === "confirmed") return "你已确认";
  if (state === "inferred") return "AI 推断";
  return "还不知道";
}

export function AIClarifierPage({
  embedded = false,
  onAssistantStateChange
}: {
  embedded?: boolean;
  onAssistantStateChange?: (
    state: "idle" | "listening" | "thinking" | "ready" | "success" | "error"
  ) => void;
} = {}) {
  const { location, navigate } = useRouter();
  const { tasks, updateTask } = useApp();
  const taskId = location.params.get("taskId");
  const selectedTask = tasks.find((task) => task.id === taskId);
  const candidates = useMemo(
    () => tasks.filter((task) => ["inbox", "clarified", "deferred"].includes(task.status)),
    [tasks]
  );

  const [locationText, setLocationText] = useState("家");
  const [materials, setMaterials] = useState<string[]>(["电脑"]);
  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [question, setQuestion] = useState<ClarifyQuestion | null>(null);
  const [skeleton, setSkeleton] = useState<TaskSkeleton | null>(null);
  const [contractItems, setContractItems] = useState<TaskContractItem[]>([]);
  const [skeletonConfirmed, setSkeletonConfirmed] = useState(false);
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
  const [saveNotice, setSaveNotice] = useState("");
  const [revisionPrompt, setRevisionPrompt] = useState("");
  const [revision, setRevision] = useState<TreeRevision | null>(null);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionError, setRevisionError] = useState("");
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [assistantMoment, setAssistantMoment] = useState<
    "success" | null
  >(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const revisionRef = useRef<HTMLDetailsElement | null>(null);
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
    const tree = selectedTask.task_tree;
    const currentId =
      requestedNodeId ||
      selectedTask.selected_node_id ||
      recommendedWorkPackage(tree)?.id ||
      tree[0].id;
    setMode("deep");
    setTree(tree);
    setSelectedNodeId(currentId);
    setContractItems(selectedTask.ai_meta?.contract_items ?? []);
    setSkeletonConfirmed(
      Boolean(selectedTask.ai_meta?.skeleton_confirmed) ||
        tree.some((node) => node.level === "action")
    );
    setSkeleton({
      status: "skeleton",
      summary: "已加载当前任务步骤，可以继续查看或拆分。",
      task_tree: tree,
      recommended_work_package_id:
        recommendedWorkPackage(tree, currentId)?.id ?? currentId,
      assumptions: selectedTask.ai_meta?.assumptions ?? [],
      unknowns: selectedTask.ai_meta?.unknowns ?? [],
      contract_items: selectedTask.ai_meta?.contract_items ?? [],
      support_message: selectedTask.ai_meta?.support_message
    });
  }, [fromTree, requestedNodeId, selectedTask]);

  const turnCount = messages.filter((message) => message.role === "user").length;
  const selectedNode = tree.find((node) => node.id === selectedNodeId) ?? null;
  const selectedPart = parentWorkPackage(selectedNode, tree);
  const refineNode = refine
    ? tree.find((node) => node.id === refine.nodeId) ?? null
    : null;
  const refinePart = parentWorkPackage(refineNode, tree) ?? refineNode;
  const stats = useMemo(() => workPackageStats(tree), [tree]);
  const progress = stats.total
    ? Math.round(((stats.done + stats.ready) / stats.total) * 100)
    : question?.progress ?? Math.min(20 + turnCount * 10, 80);
  const currentPartState = selectedPart
    ? inferClarificationState(selectedPart, tree)
    : undefined;
  const activePart =
    selectedNode?.level === "work_package" ? selectedNode : selectedPart;
  const activePartActions = activePart
    ? tree.filter(
        (node) =>
          node.parent_id === activePart.id &&
          node.level === "action" &&
          node.status !== "done"
      )
    : [];
  const nextActionForPart =
    selectedNode?.level === "action" && selectedNode.status !== "done"
      ? selectedNode
      : activePartActions[0] ?? null;
  const revisionDiff = useMemo(
    () => (revision ? diffTaskTree(tree, revision.task_tree) : null),
    [revision, tree]
  );
  const errorCopy =
    error === "AI_QUOTA_EXHAUSTED"
      ? "本月体验资源已用完。手动编辑、应对方法和已有任务仍然可用。"
      : error === "AI_AUTH_FAILED"
        ? "AI 服务配置异常。任务内容已保存，可以自己写下一步。"
        : error === "AI_UNAVAILABLE"
          ? "AI 暂时不可用。可以重试，或自己写下一步。"
          : error;
  const refineErrorCopy =
    refine?.error === "AI_QUOTA_EXHAUSTED"
      ? "本月体验资源已用完。任务步骤仍可手动编辑。"
      : refine?.error === "AI_AUTH_FAILED"
        ? "AI 服务配置异常。可以手动编辑当前这一步。"
        : refine?.error === "AI_UNAVAILABLE"
          ? "AI 暂时不可用。可以重试或手动编辑。"
          : refine?.error ?? "";

  useEffect(() => {
    const nextState = error || refine?.error
      ? "error"
      : listening
        ? "listening"
        : loading || refine?.loading || revisionLoading
          ? "thinking"
          : assistantMoment === "success"
            ? "success"
            : refine?.proposal || skeleton || question || refine?.question
              ? "ready"
              : "idle";
    onAssistantStateChange?.(nextState);
  }, [
    assistantMoment,
    error,
    listening,
    loading,
    onAssistantStateChange,
    question,
    refine?.error,
    refine?.loading,
    refine?.proposal,
    refine?.question,
    revisionLoading,
    skeleton
  ]);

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
    const currentId = selectedNodeId;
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
  }, [selectedNodeId, tree, childrenByParent]);

  const persistTreeState = (
    nextTree: TaskNode[],
    nextSelectedId: string | null,
    assumptions = skeleton?.assumptions ?? selectedTask?.ai_meta?.assumptions ?? [],
    unknowns = skeleton?.unknowns ?? selectedTask?.ai_meta?.unknowns ?? [],
    meta: {
      contractItems?: TaskContractItem[];
      skeletonConfirmed?: boolean;
      supportMessage?: string;
    } = {}
  ) => {
    if (!selectedTask) return;
    const firstAction = nextTree.find((node) => node.level === "action");
    const goal = nextTree.find((node) => node.level === "goal");
    const nextContractItems =
      meta.contractItems ??
      (contractItems.length
        ? contractItems
        : skeleton?.contract_items ?? selectedTask.ai_meta?.contract_items ?? []);
    updateTask(selectedTask.id, {
      task_tree: nextTree,
      selected_node_id: nextSelectedId ?? undefined,
      clarified_title: goal?.title || selectedTask.clarified_title || selectedTask.raw_text,
      clarified_action:
        firstAction?.action ||
        firstAction?.title ||
        selectedTask.clarified_action,
      completion_criteria:
        firstAction?.criteria ?? selectedTask.completion_criteria,
      start_cue: firstAction?.start_cue ?? selectedTask.start_cue,
      stop_point: firstAction?.stop_point ?? selectedTask.stop_point,
      status: nextTree.length ? "clarified" : selectedTask.status,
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
        assumptions,
        unknowns,
        contract_items: nextContractItems,
        skeleton_confirmed:
          meta.skeletonConfirmed ??
          skeletonConfirmed,
        support_message:
          meta.supportMessage ??
          skeleton?.support_message ??
          selectedTask.ai_meta?.support_message
      }
    });
  };

  const handleSkeletonResult = (result: TaskSkeleton) => {
    const recommendedId =
      result.recommended_work_package_id ||
      recommendedWorkPackage(result.task_tree)?.id ||
      result.task_tree[0]?.id ||
      null;
    setSkeleton(result);
    setTree(result.task_tree);
    setContractItems(result.contract_items);
    setSkeletonConfirmed(false);
    setQuestion(null);
    setSelectedNodeId(recommendedId);
    setSaveNotice("结构草稿已自动保存，请先检查关键信息");
    setAssistantMoment("success");
    window.setTimeout(() => setAssistantMoment(null), 1000);
    setMessages((current) => [
      ...current,
      { role: "assistant", content: `任务骨架：${result.summary}` }
    ]);
    persistTreeState(
      result.task_tree,
      recommendedId,
      result.assumptions,
      result.unknowns,
      {
        contractItems: result.contract_items,
        skeletonConfirmed: false,
        supportMessage: result.support_message
      }
    );
  };

  const startInterview = async (selectedMode: "quick" | "deep") => {
    if (!selectedTask || loading) return;
    setMode(selectedMode);
    setSkeleton(null);
    setContractItems([]);
    setSkeletonConfirmed(false);
    setRefine(null);
    setTree([]);
    setSelectedNodeId(null);
    setQuestion(null);
    setError("");
    setSaveNotice("");
    setRevision(null);
    setRevisionPrompt("");
    setRevisionError("");
    setRevisionOpen(false);
    const initialMessages: InterviewMessage[] = [
      { role: "user", content: selectedTask.raw_text }
    ];
    setMessages(initialMessages);
    setLoading(true);
    try {
      const result = await buildTaskSkeleton({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials: materials.join("、"),
        messages: initialMessages,
        turn: 1,
        mode: selectedMode,
        attachments
      });
      if (result.status === "skeleton") {
        handleSkeletonResult(result);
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
    setSkeleton(null);
    setContractItems([]);
    setSkeletonConfirmed(false);
    setTree([]);
    setSelectedNodeId(null);
    setError("");
    setRefine(null);
    setSaveNotice("");
    setRevision(null);
    setRevisionPrompt("");
    setRevisionError("");
    setRevisionOpen(false);
    setCollapsedNodeIds(new Set());
  };

  const sendAnswer = async (value: string) => {
    const text = value.trim();
    if (!selectedTask || !text || loading || skeleton || !mode) return;
    const userMessage: InterviewMessage = { role: "user", content: text };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setAnswer("");
    setQuestion(null);
    setLoading(true);
    setError("");
    try {
      const result = await buildTaskSkeleton({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials: materials.join("、"),
        messages: nextMessages,
        turn: turnCount + 1,
        mode,
        attachments
      });
      if (result.status === "skeleton") {
        handleSkeletonResult(result);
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

  const generateSkeletonNow = async () => {
    if (!selectedTask || loading || skeleton || !mode) return;
    setQuestion(null);
    setLoading(true);
    setError("");
    try {
      const result = await buildTaskSkeleton({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials: materials.join("、"),
        messages,
        turn: turnCount,
        forceSkeleton: true,
        mode,
        attachments
      });
      if (result.status === "skeleton") {
        handleSkeletonResult(result);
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
    options: {
      forceReady?: boolean;
      allowExtended?: boolean;
      treeOverride?: TaskNode[];
      modeOverride?: "quick" | "deep";
    } = {}
  ) => {
    const activeMode = options.modeOverride ?? mode;
    const activeTree = options.treeOverride ?? tree;
    if (!selectedTask || !activeMode) return;
    const targetNode = activeTree.find((node) => node.id === nodeId);
    const part = parentWorkPackage(targetNode ?? null, activeTree);
    const nextTree =
      part && inferClarificationState(part, activeTree) !== "ready"
        ? activeTree.map((node) =>
            node.id === part.id
              ? { ...node, clarification_state: "clarifying" as const }
              : node
          )
        : activeTree;
    if (nextTree !== activeTree) {
      setTree(nextTree);
      setSkeleton((current) =>
        current ? { ...current, task_tree: nextTree } : current
      );
      persistTreeState(nextTree, nodeId, undefined, undefined, {
        skeletonConfirmed: true
      });
    }
    setRefine({
      nodeId,
      messages,
      question: null,
      proposal: null,
      loading: true,
      error: "",
      turn,
      allowExtended: Boolean(options.allowExtended)
    });
    try {
      const result = await refineNodeTurn({
        taskText: selectedTask.raw_text,
        location: locationText,
        materials: materials.join("、"),
        taskTree: nextTree,
        nodeId,
        mode: activeMode,
        attachments,
        messages,
        turn,
        forceReady: options.forceReady,
        allowExtended: options.allowExtended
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
          turn,
          allowExtended: Boolean(options.allowExtended)
        });
      } else {
        setRefine({
          nodeId,
          messages,
          question: null,
          proposal: result,
          loading: false,
          error: "",
          turn,
          allowExtended: Boolean(options.allowExtended)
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
        turn,
        allowExtended: Boolean(options.allowExtended)
      });
    }
  };

  const refineSelectedNode = () => {
    if (loading) return;
    const target =
      selectedNode?.level === "work_package" || selectedNode?.level === "action"
        ? selectedNode
        : selectedPart ?? recommendedWorkPackage(tree, selectedNodeId);
    if (!target) return;
    setSelectedNodeId(target.id);
    setAnswer("");
    void runRefineTurn(target.id, [], 1);
  };

  const sendRefineAnswer = (value: string) => {
    const text = value.trim();
    if (!refine || !text || refine.loading) return;
    const nextMessages: InterviewMessage[] = [
      ...refine.messages,
      { role: "user", content: text }
    ];
    setAnswer("");
    void runRefineTurn(refine.nodeId, nextMessages, refine.turn + 1, {
      allowExtended: refine.allowExtended
    });
  };

  const forceRefineProposal = () => {
    if (!refine || refine.loading) return;
    void runRefineTurn(refine.nodeId, refine.messages, refine.turn, {
      forceReady: true,
      allowExtended: refine.allowExtended
    });
  };

  const retryRefine = () => {
    if (!refine) return;
    void runRefineTurn(refine.nodeId, refine.messages, refine.turn, {
      allowExtended: refine.allowExtended
    });
  };

  const continueRefine = () => {
    if (!refine) return;
    const nextMessages: InterviewMessage[] = [
      ...refine.messages,
      { role: "user", content: "请继续补充这个节点，只补充还缺少的信息。" }
    ];
    void runRefineTurn(refine.nodeId, nextMessages, refine.turn + 1, {
      allowExtended: true
    });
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
    const refinedNode = tree.find((node) => node.id === selectedNodeId);
    const part = parentWorkPackage(refinedNode ?? null, tree);
    const nextTree = [
      ...tree.map((node) =>
        node.id === part?.id
          ? { ...node, clarification_state: "ready" as const }
          : node
      ),
      ...merged
    ];
    const firstAction = merged.find((node) => node.level === "action") ?? merged[0];
    setTree(nextTree);
    setSkeleton((current) =>
      current ? { ...current, task_tree: nextTree } : current
    );
    setSelectedNodeId(firstAction.id);
    setNewNodeIds(new Set(merged.map((node) => node.id)));
    setRefine(null);
    setSkeletonConfirmed(true);
    setSaveNotice("当前部分已经变成可开始的动作，并已自动保存");
    setAssistantMoment("success");
    window.setTimeout(() => setAssistantMoment(null), 1000);
    persistTreeState(nextTree, firstAction.id, undefined, undefined, {
      skeletonConfirmed: true,
      supportMessage:
        refine.proposal.support_message ||
        "这一部分已经从模糊变成可开始了。你不需要现在把整件事拆完。"
    });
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

  const saveAndOpenDetail = () => {
    if (!selectedTask || !tree.length) return;
    persistTreeState(tree, selectedNodeId);
    navigate(`/task?taskId=${selectedTask.id}`);
  };

  const startSelectedPart = () => {
    if (!selectedTask || !nextActionForPart) return;
    persistTreeState(tree, nextActionForPart.id);
    updateTask(selectedTask.id, {
      clarified_title: nextActionForPart.title,
      clarified_action:
        nextActionForPart.action || nextActionForPart.title,
      completion_criteria: nextActionForPart.criteria,
      start_cue: nextActionForPart.start_cue,
      stop_point: nextActionForPart.stop_point,
      selected_node_id: nextActionForPart.id,
      status: "ready"
    });
    navigate(`/start?taskId=${selectedTask.id}&saved=1`);
  };

  const confirmSkeleton = () => {
    if (!selectedTask || !skeleton || !tree.length) return;
    const target =
      selectedPart?.id ||
      selectedNodeId ||
      recommendedWorkPackage(tree, selectedNodeId)?.id ||
      null;
    setSkeletonConfirmed(true);
    setSaveNotice("结构已确认。接下来只拆你选中的那一部分");
    persistTreeState(tree, target, undefined, undefined, {
      skeletonConfirmed: true,
      supportMessage: skeleton.support_message
    });
    if (mode === "quick" && target) {
      setSelectedNodeId(target);
      void runRefineTurn(target, [], 1, {
        treeOverride: tree,
        modeOverride: mode
      });
    }
  };

  const correctContractItem = (item: TaskContractItem) => {
    setRevisionOpen(true);
    setRevisionPrompt(
      `修正“${item.label}”：当前记录为“${item.value}”，实际应为：`
    );
    window.setTimeout(() => {
      revisionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
      revisionRef.current?.querySelector("textarea")?.focus();
    }, 50);
  };

  const requestTreeRevision = async () => {
    if (!selectedTask || !revisionPrompt.trim() || revisionLoading) return;
    setRevisionLoading(true);
    setRevisionError("");
    setRevision(null);
    try {
      const result = await reviseTaskTree({
        taskText: selectedTask.raw_text,
        taskTree: tree,
        selectedNodeId,
        instruction: revisionPrompt.trim()
      });
      setRevision(result);
    } catch (error) {
      setRevisionError(
        error instanceof Error ? error.message : "AI 没有整理出修改方案"
      );
    } finally {
      setRevisionLoading(false);
    }
  };

  const applyTreeRevision = () => {
    if (!revision || !selectedTask) return;
    const nextTree = revision.task_tree;
    const recommendedId =
      revision.recommended_work_package_id ||
      recommendedWorkPackage(nextTree)?.id ||
      nextTree[0]?.id ||
      null;
    setTree(nextTree);
    setSelectedNodeId(recommendedId);
    setSkeleton((current) =>
      current
        ? {
            ...current,
            task_tree: nextTree,
            recommended_work_package_id: recommendedId ?? ""
          }
        : current
    );
    setRevision(null);
    setRevisionPrompt("");
    setRevisionOpen(false);
    setSkeletonConfirmed(false);
    setSaveNotice("结构修改已应用。请再次检查关键信息后继续");
    persistTreeState(nextTree, recommendedId, undefined, undefined, {
      skeletonConfirmed: false,
      supportMessage:
        revision.support_message ||
        "结构已经按你的要求调整，先确认关键信息没有被改偏，再继续拆。"
    });
  };

  const cancelTreeRevision = () => {
    setRevision(null);
    setRevisionError("");
  };

  const updateSelectedNode = (patch: Partial<TaskNode>) => {
    if (!selectedNodeId) return;
    const nextTree = tree.map((node) =>
      node.id === selectedNodeId ? { ...node, ...patch } : node
    );
    setTree(nextTree);
    setSkeleton((current) =>
      current ? { ...current, task_tree: nextTree } : current
    );
    persistTreeState(nextTree, selectedNodeId);
    setSaveNotice("已自动保存");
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
          ? "作业成果"
          : node.level === "work_package"
            ? "任务部分"
            : "下一步动作";
    const clarificationState =
      node.level === "work_package"
        ? node.status === "done"
          ? "已完成"
          : clarificationStateLabel(inferClarificationState(node, tree))
        : "";
    return (
      <li key={node.id} className={`task-tree-branch task-tree-branch--${node.level}`}>
        <div className="task-tree-row">
          <button
            type="button"
            className="task-tree-toggle"
            onClick={() => toggleNode(node.id)}
            disabled={!children.length}
            aria-label={collapsed ? "展开步骤" : "折叠步骤"}
          >
            {children.length ? (collapsed ? "+" : "−") : "·"}
          </button>
          <button
            type="button"
            className={`task-tree-node ${selectedNodeId === node.id ? "is-selected" : ""}${newNodeIds.has(node.id) ? " is-new" : ""}`}
            onClick={() => setSelectedNodeId(node.id)}
          >
            <span>
              {levelLabel}
              {clarificationState ? (
                <em className={`task-tree-state task-tree-state--${node.status === "done" ? "done" : inferClarificationState(node, tree)}`}>
                  {clarificationState}
                </em>
              ) : null}
            </span>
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
        {!embedded ? (
          <PageHeader
            eyebrow="AI 任务规划"
            title="先搭骨架，再逐块拆分"
            description="AI 先整理主要部分，再只深入当前选中的一个部分。"
          />
        ) : null}
        <Section title="选择要拆的任务" description="原始文字不会改变。">
          {candidates.length === 0 ? (
            <button
              type="button"
              className="button button--primary"
              onClick={() =>
                navigate(embedded ? "/assistant?mode=capture" : "/inbox")
              }
            >
              先去记一件事
            </button>
          ) : (
            <ul className="picker-list">
              {candidates.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        embedded
                          ? `/assistant?mode=clarify&taskId=${task.id}`
                          : `/ai-clarify?taskId=${task.id}`
                      )
                    }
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
      {!embedded ? (
        <PageHeader
          eyebrow="AI 任务规划 · B01 + B02"
          title="先搭骨架，再逐块拆分"
          description={`原话：${selectedTask.raw_text}`}
          actions={
            <button
              type="button"
              className="button button--ghost"
              onClick={() => navigate(`/clarify?taskId=${selectedTask.id}`)}
            >
              <ArrowLeft size={16} />
              自己写下一步
            </button>
          }
        />
      ) : null}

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
            <span>手边有什么（可多选）</span>
            <div className="ai-pill-row">
              {["电脑", "手机", "纸笔", "课程资料", "网络", "打印材料", "校园卡", "其他"].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`ai-pill${materials.includes(option) ? " is-selected" : ""}`}
                  onClick={() =>
                    setMaterials((current) =>
                      current.includes(option)
                        ? current.filter((item) => item !== option)
                        : [...current, option]
                    )
                  }
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <p className="ai-limit-note">
            只问会改变任务结构的关键问题。信息不足会明确标成“还不知道”，不会假装拆对；之后只细化当前部分。
          </p>
        </section>

        <section className="ai-chat-card">
          <div className="ai-chat-head">
            <Sparkles size={17} />
            <strong>{skeleton ? "任务骨架" : "AI 任务规划"}</strong>
            <span>
              {mode ? (mode === "quick" ? "快速模式" : "深挖模式") : "选择模式"}
              {skeleton ? ` · 已有动作 ${stats.ready}/${stats.total} 个部分` : ""}
            </span>
            <button
              type="button"
              className="ai-mobile-status-toggle"
              onClick={() => setShowStatus((current) => !current)}
            >
              部分进度 {stats.done}/{stats.total} · {showStatus ? "收起" : "查看"}
            </button>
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
                <span>优先问最影响结构的少量问题，确认骨架后再拆推荐部分</span>
              </button>
              <button type="button" onClick={() => startInterview("deep")}>
                <strong>深入拆解</strong>
                <span>先搭骨架，再按你的节奏逐部分深入</span>
              </button>
            </div>
          ) : null}
          {mode && !skeleton ? (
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
                  自己写下一步
                </button>
              </div>
            </div>
          ) : null}

          {question && !loading ? (
            <div className="ai-answer-zone">
              {question.support_message ? (
                <p className="ai-support-note">{question.support_message}</p>
              ) : null}
              {question.why_this_question ? (
                <p className="ai-question-reason">
                  为什么问这个：{question.why_this_question}
                </p>
              ) : null}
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
              <button type="button" className="text-button" onClick={generateSkeletonNow}>
                先给我任务骨架
              </button>
            </div>
          ) : null}

          {skeleton ? (
            <div className="ai-result-card">
              <div className="skeleton-summary">
                <span className="status-label">
                  <Check size={14} /> 结构草稿已建立
                </span>
                <h2>{skeleton.summary}</h2>
                {skeleton.support_message ? (
                  <p className="ai-support-note">{skeleton.support_message}</p>
                ) : null}
                <p className="skeleton-draft-note">
                  目前只是整体结构，还没有完成拆解。至少拆出一个可执行动作后，任务才可以开始。
                </p>
                <div className="skeleton-stats">
                  <span>已有动作 {stats.ready}/{stats.total} 个部分</span>
                  <span>已执行 {stats.done} 个</span>
                  <span>还没细拆 {stats.pending} 个</span>
                </div>
                {selectedPart ? (
                  <p className="skeleton-current">
                    当前部分：<strong>{selectedPart.title}</strong>
                    <span>{clarificationStateLabel(currentPartState)}</span>
                  </p>
                ) : null}
                {saveNotice ? (
                  <p className="ai-save-note" role="status">{saveNotice}</p>
                ) : null}
              </div>

              <div className={`contract-check${skeletonConfirmed ? " is-confirmed" : ""}`}>
                <div className="contract-check__head">
                  <div>
                    <span className="status-label">开始前检查关键信息</span>
                    <strong>
                      {skeletonConfirmed
                        ? "结构已确认，可以继续拆当前部分"
                        : "AI 不一定一次理解正确，请先看这三项"}
                    </strong>
                  </div>
                  <span>{skeletonConfirmed ? "已确认" : "待确认"}</span>
                </div>
                <div className="contract-check__items">
                  {contractItems.map((item) => (
                    <div
                      key={item.id}
                      className={`contract-check__item contract-check__item--${item.state}`}
                    >
                      <div>
                        <span>{item.label}</span>
                        <strong>{item.value || "尚未确认"}</strong>
                      </div>
                      <em>{contractStateLabel(item.state)}</em>
                      {!skeletonConfirmed ? (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => correctContractItem(item)}
                        >
                          这里不对
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {!skeletonConfirmed ? (
                  <>
                    <p className="contract-check__note">
                      “AI 推断”和“还不知道”的内容会保留为待确认，不会假装成事实。你可以先继续，之后随时修改。
                    </p>
                    <div className="contract-check__actions">
                      <button
                        type="button"
                        className="button button--primary button--large"
                        onClick={confirmSkeleton}
                      >
                        <Check size={16} />
                        结构基本正确，继续
                      </button>
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => {
                          setRevisionOpen(true);
                          window.setTimeout(
                            () => revisionRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "center"
                            }),
                            50
                          );
                        }}
                      >
                        整体需要调整
                      </button>
                    </div>
                  </>
                ) : null}
              </div>

              <div className="task-tree-editor">
                <div className="task-tree-editor-head">
                  <span className="status-label">任务骨架</span>
                  <span>点击一个部分，只看这个部分的拆分</span>
                </div>
                <ul className="task-tree-graph">
                  {(childrenByParent.get(null) ?? []).map(renderTreeNode)}
                </ul>
                {selectedNode ? (
                  <div className="task-tree-node-edit">
                    <label className="field">
                      <span>这一步名称</span>
                      <input
                        value={selectedNode.title}
                        onChange={(event) => updateSelectedNode({ title: event.target.value })}
                      />
                    </label>
                    {(selectedNode.level === "work_package" ||
                      selectedNode.level === "action") && (
                      <label className="field">
                        <span>下一步动作</span>
                        <textarea
                          rows={2}
                          value={selectedNode.action ?? ""}
                          onChange={(event) => updateSelectedNode({ action: event.target.value })}
                          placeholder="选中下一步动作时可编辑"
                        />
                      </label>
                    )}
                  </div>
                ) : null}
              </div>

              <details
                ref={revisionRef}
                className="tree-revision"
                open={revisionOpen}
                onToggle={(event) => setRevisionOpen(event.currentTarget.open)}
              >
                <summary>和 AI 调整结构</summary>
                <p>
                  可以输入“合并这两部分”“按时间顺序重排”“把这一部分拆成两块”等要求。
                  AI 只生成修改预览，确认后才应用。
                </p>
                <textarea
                  rows={3}
                  value={revisionPrompt}
                  onChange={(event) => setRevisionPrompt(event.target.value)}
                  placeholder="例如：把“联系访谈对象”和“完成访谈”合并，并把“分析资料”放到它后面"
                />
                <button
                  type="button"
                  className="button button--secondary button--compact"
                  onClick={requestTreeRevision}
                  disabled={!revisionPrompt.trim() || revisionLoading}
                >
                  <Sparkles size={15} />
                  {revisionLoading ? "正在生成修改预览…" : "生成修改预览"}
                </button>
                {revisionError ? (
                  <p className="form-error">{revisionError}</p>
                ) : null}
                {revision && revisionDiff ? (
                  <div className="tree-revision-preview">
                    <span className="status-label">修改预览</span>
                    <p>{revision.summary}</p>
                    <div className="revision-diff-list">
                      {revisionDiff.removed.map((node) => (
                        <div
                          key={`removed-${node.id}`}
                          className="revision-diff-row revision-diff-row--removed"
                        >
                          <span>删除</span>
                          <strong>{node.title}</strong>
                        </div>
                      ))}
                      {revisionDiff.added.map((node) => (
                        <div
                          key={`added-${node.id}`}
                          className="revision-diff-row revision-diff-row--added"
                        >
                          <span>新增</span>
                          <strong>{node.title}</strong>
                        </div>
                      ))}
                      {revisionDiff.renamed.map((item) => (
                        <div
                          key={`renamed-${item.after.id}`}
                          className="revision-diff-row revision-diff-row--renamed"
                        >
                          <span>重命名</span>
                          <strong>
                            {item.before.title} → {item.after.title}
                          </strong>
                        </div>
                      ))}
                      {revisionDiff.moved.map((item) => {
                        const beforeParent = item.before.parent_id
                          ? tree.find(
                              (node) => node.id === item.before.parent_id
                            )?.title
                          : "根层级";
                        const afterParent = item.after.parent_id
                          ? revision.task_tree.find(
                              (node) => node.id === item.after.parent_id
                            )?.title
                          : "根层级";
                        return (
                          <div
                            key={`moved-${item.after.id}`}
                            className="revision-diff-row revision-diff-row--moved"
                          >
                            <span>移动</span>
                            <strong>{item.after.title}</strong>
                            <small>
                              {beforeParent ?? "未知"} → {afterParent ?? "未知"}
                            </small>
                          </div>
                        );
                      })}
                      {revisionDiff.reordered.map((item) => (
                        <div
                          key={`reordered-${item.after.id}`}
                          className="revision-diff-row revision-diff-row--reordered"
                        >
                          <span>排序</span>
                          <strong>{item.after.title}</strong>
                          <small>
                            第 {item.before.order} 位 → 第 {item.after.order} 位
                          </small>
                        </div>
                      ))}
                    </div>
                    {!revisionDiff.added.length &&
                    !revisionDiff.removed.length &&
                    !revisionDiff.renamed.length &&
                    !revisionDiff.moved.length &&
                    !revisionDiff.reordered.length ? (
                      <p>没有检测到结构变化，请返回修改要求后重新生成。</p>
                    ) : null}
                    {revision.unknowns.length ? (
                      <div>
                        <strong>待确认</strong>
                        <span>{revision.unknowns.join("；")}</span>
                      </div>
                    ) : null}
                    <div className="ai-result-actions">
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={applyTreeRevision}
                      >
                        应用修改
                      </button>
                      <button
                        type="button"
                        className="button button--ghost"
                        onClick={cancelTreeRevision}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : null}
              </details>

              {!refine && skeletonConfirmed ? (
                <div className="ai-result-actions skeleton-actions">
                  {nextActionForPart ? (
                    <button
                      type="button"
                      className="button button--primary button--large"
                      onClick={startSelectedPart}
                    >
                      <Play size={16} />
                      开始这一小步
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button--primary button--large"
                      onClick={refineSelectedNode}
                      disabled={loading || !selectedNode}
                    >
                      <Sparkles size={16} />
                      继续拆当前部分
                    </button>
                  )}
                  <button type="button" className="button button--secondary" onClick={saveAndOpenDetail}>
                    回到任务总览
                  </button>
                </div>
              ) : null}

              {refine ? (
                <div className="node-refine-panel">
                  <div className="refine-breadcrumb">
                    任务骨架 <span>›</span> {refinePart?.title ?? "当前部分"} <span>›</span> 单部分拆分
                  </div>
                  <div className="ai-status-progress">
                    <span style={{ width: `${refine.proposal ? 100 : refine.question?.progress ?? 20}%` }} />
                  </div>
                  <div className="refine-head">
                    <div>
                      <span className="status-label">只处理当前部分</span>
                      <h2>{refinePart?.title ?? "当前部分"}</h2>
                    </div>
                    <button type="button" className="text-button" onClick={cancelRefine}>
                      返回任务骨架
                    </button>
                  </div>
                  <div className="refine-log" aria-live="polite">
                    {refine.messages.map((message, index) => (
                      <div key={`${message.role}-${index}`} className={`ai-bubble ai-bubble--${message.role}`}>
                        {message.content}
                      </div>
                    ))}
                    {refine.loading ? (
                      <div className="ai-bubble ai-bubble--assistant">正在细化这个部分…</div>
                    ) : null}
                  </div>
                  {refine.error ? (
                    <div className="ai-error-card" role="alert">
                      <strong>这个部分没有完成</strong>
                      <p>{refineErrorCopy}</p>
                      <div className="ai-error-actions">
                        <button type="button" className="button button--secondary button--compact" onClick={retryRefine}>
                          重试
                        </button>
                        <button type="button" className="button button--ghost button--compact" onClick={cancelRefine}>
                          返回手动编辑
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {refine.question && !refine.loading ? (
                    <div className="ai-answer-zone">
                      {refine.question.support_message ? (
                        <p className="ai-support-note">
                          {refine.question.support_message}
                        </p>
                      ) : null}
                      {refine.question.why_this_question ? (
                        <p className="ai-question-reason">
                          为什么问这个：{refine.question.why_this_question}
                        </p>
                      ) : null}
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
                          placeholder="补充这个部分的信息"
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
                        直接生成这一部分的动作
                      </button>
                    </div>
                  ) : null}
                  {refine.proposal ? (
                    <div className="refine-preview">
                      <span className="status-label">局部细化提案</span>
                      <p>{refine.proposal.summary}</p>
                      {refine.proposal.support_message ? (
                        <p className="ai-support-note">
                          {refine.proposal.support_message}
                        </p>
                      ) : null}
                      <strong>将为当前部分新增 {refine.proposal.nodes.length} 个步骤</strong>
                      <ul>
                        {refine.proposal.nodes.map((node) => (
                          <li key={node.id}>{node.title}</li>
                        ))}
                      </ul>
                      {refine.proposal.unknowns.length ? (
                        <p className="ai-unknown">待确认：{refine.proposal.unknowns.join("；")}</p>
                      ) : null}
                      {refine.proposal.assumptions?.length ? (
                        <p className="ai-assumption">
                          AI 先假设：{refine.proposal.assumptions.join("；")}
                        </p>
                      ) : null}
                      <div className="ai-result-actions">
                        <button type="button" className="button button--primary button--large" onClick={applyRefine}>
                          应用到当前部分
                        </button>
                        <button type="button" className="button button--secondary" onClick={continueRefine}>
                          继续深挖
                        </button>
                        <button type="button" className="button button--ghost" onClick={cancelRefine}>
                          返回任务骨架
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside className={`ai-status-panel${showStatus ? " is-open" : ""}`}>
          <div className="ai-status-head">
            <span className="status-label">部分进度</span>
            <strong>{stats.done}/{stats.total}</strong>
          </div>
          <div className="ai-status-progress">
            <span style={{ width: `${progress}%` }} />
          </div>
          {tree.some((node) => node.level === "work_package") ? (
            <div className="ai-part-list">
              {tree
                .filter((node) => node.level === "work_package")
                .sort((a, b) => a.order - b.order)
                .map((part) => {
                  const state =
                    part.status === "done"
                      ? "done"
                      : inferClarificationState(part, tree);
                  return (
                    <button
                      key={part.id}
                      type="button"
                      className={
                        selectedPart?.id === part.id
                          ? "ai-part-row is-current"
                          : "ai-part-row"
                      }
                      onClick={() => setSelectedNodeId(part.id)}
                    >
                      <span className={`ai-part-dot ai-part-dot--${state}`} />
                      <span>{part.title}</span>
                      <strong>
                        {part.status === "done"
                          ? "已完成"
                          : clarificationStateLabel(inferClarificationState(part, tree))}
                      </strong>
                    </button>
                  );
                })}
            </div>
          ) : (
            <div className="ai-status-summary">
              <span>正在搭骨架</span>
              <p>先确认会改变结构的少数关键信息。能推断的会标出来，不知道的不会编造。</p>
            </div>
          )}
          {question?.checkpoint ? (
            <div className="ai-status-summary">
              <span>阶段小结</span>
              <p>{question.checkpoint}</p>
            </div>
          ) : null}
          <p className="ai-status-note">
            深度只用于当前部分，不会重新访谈整项任务。
          </p>
        </aside>
      </div>
    </>
  );
}
