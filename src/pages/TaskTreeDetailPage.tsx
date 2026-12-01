import {
  ArrowLeft,
  ArrowRight,
  Check,
  ListFilter,
  Play,
  Plus,
  Sparkles,
  Trash2
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  EmptyState,
  PageHeader,
  Section,
  StatusPills,
  type StatusPillOption
} from "../components/ui";
import { taskActionLabel, taskStatusLabel, useApp } from "../context/AppContext";
import { createId } from "../lib/id";
import {
  clarificationStateLabel,
  inferClarificationState,
  nextWorkPackage,
  parentWorkPackage,
  recommendedWorkPackage,
  workPackageStats
} from "../lib/task-tree";
import { useRouter } from "../router";
import type { TaskNode } from "../types";

const nodeStatusOptions: StatusPillOption<TaskNode["status"]>[] = [
  { value: "todo", label: "未开始", tone: "neutral" },
  { value: "in_progress", label: "进行中", tone: "blue" },
  { value: "done", label: "已完成", tone: "green" },
  { value: "deferred", label: "先放着", tone: "amber" }
];

export function TaskTreeDetailPage() {
  const { location, navigate } = useRouter();
  const { tasks, updateTask, markToday } = useApp();
  const taskId = location.params.get("taskId");
  const task = tasks.find((item) => item.id === taskId);
  const [tree, setTree] = useState<TaskNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!task) return;
    setTree(task.task_tree ?? []);
    setSelectedNodeId(
      task.selected_node_id ??
        recommendedWorkPackage(task.task_tree ?? [])?.id ??
        task.task_tree?.[0]?.id ??
        null
    );
    setDirty(false);
  }, [task?.id]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, TaskNode[]>();
    tree.forEach((node) => {
      map.set(node.parent_id, [...(map.get(node.parent_id) ?? []), node]);
    });
    map.forEach((nodes) => nodes.sort((a, b) => a.order - b.order));
    return map;
  }, [tree]);

  const selectedNode = tree.find((node) => node.id === selectedNodeId) ?? null;
  const selectedPart = parentWorkPackage(selectedNode, tree);
  const selectedChildren = selectedNode
    ? childrenByParent.get(selectedNode.id) ?? []
    : [];
  const selectedHasActions = selectedChildren.some(
    (node) => node.level === "action"
  );
  const stats = useMemo(() => workPackageStats(tree), [tree]);
  const hasAction = tree.some((node) => node.level === "action");

  useEffect(() => {
    if (!selectedNodeId) return;
    const path = new Set<string>();
    let current = tree.find((node) => node.id === selectedNodeId);
    while (current) {
      path.add(current.id);
      current = current.parent_id ? tree.find((node) => node.id === current?.parent_id) : undefined;
    }
    const next = new Set<string>();
    tree.forEach((node) => {
      if ((childrenByParent.get(node.id) ?? []).length && !path.has(node.id)) next.add(node.id);
    });
    setCollapsed(next);
  }, [selectedNodeId, tree, childrenByParent]);

  const markDirty = () => {
    setDirty(true);
    setFeedback("");
  };

  const updateNode = (patch: Partial<TaskNode>) => {
    if (!selectedNodeId) return;
    setTree((current) =>
      current.map((node) => (node.id === selectedNodeId ? { ...node, ...patch } : node))
    );
    markDirty();
  };

  const addChild = (requestedLevel?: TaskNode["level"]) => {
    if (!selectedNodeId || !selectedNode) return;
    const level =
      requestedLevel ??
      (selectedNode.level === "goal"
        ? "deliverable"
        : selectedNode.level === "deliverable"
          ? "work_package"
          : "action");
    const next: TaskNode = {
      id: createId("node"),
      parent_id: selectedNodeId,
      level,
      title:
        level === "deliverable"
          ? "新的作业成果"
          : level === "work_package"
            ? "新的任务部分"
            : "新的下一步动作",
      action: level === "action" ? "写下这个动作" : undefined,
      criteria: level === "action" ? "留下一个可见结果" : undefined,
      minutes: level === "action" ? 5 : undefined,
      materials: [],
      start_cue: level === "action" ? "" : undefined,
      stop_point: level === "action" ? "" : undefined,
      dependencies: [],
      clarification_state: level === "work_package" ? "draft" : undefined,
      status: "todo",
      order: (childrenByParent.get(selectedNodeId) ?? []).length + 1
    };
    setTree((current) => [...current, next]);
    setSelectedNodeId(next.id);
    markDirty();
  };

  const removeSelected = () => {
    if (!selectedNode) return;
    const toRemove = new Set([selectedNode.id]);
    let changed = true;
    while (changed) {
      changed = false;
      tree.forEach((node) => {
        if (node.parent_id && toRemove.has(node.parent_id) && !toRemove.has(node.id)) {
          toRemove.add(node.id);
          changed = true;
        }
      });
    }
    const remaining = tree.filter((node) => !toRemove.has(node.id));
    setTree(remaining);
    setSelectedNodeId(remaining[0]?.id ?? null);
    markDirty();
  };

  const saveTree = () => {
    if (!task) return;
    updateTask(task.id, {
      task_tree: tree,
      selected_node_id: selectedNodeId ?? undefined,
      status: tree.length ? "clarified" : "inbox"
    });
    setDirty(false);
    setFeedback("任务步骤已保存。");
  };

  const startSelectedAction = () => {
    if (!task || !selectedNode || selectedNode.level !== "action") return;
    updateTask(task.id, {
      clarified_title: selectedNode.title,
      clarified_action: selectedNode.action || selectedNode.title,
      completion_criteria: selectedNode.criteria,
      start_cue: selectedNode.start_cue,
      stop_point: selectedNode.stop_point,
      selected_node_id: selectedNode.id,
      status: "ready"
    });
    navigate(`/start?taskId=${task.id}`);
  };

  const refineSelected = () => {
    if (!task || !selectedNode) return;
    navigate(
      `/ai-clarify?taskId=${task.id}&fromTree=1&nodeId=${
        selectedPart?.id ?? selectedNode.id
      }`
    );
  };

  const completeSelectedPart = () => {
    if (!selectedPart) return;
    const nextTree = tree.map((node) =>
      node.id === selectedPart.id
        ? {
            ...node,
            status: "done" as const,
            clarification_state: "ready" as const
          }
        : node
    );
    const next = nextWorkPackage(nextTree, selectedPart.id);
    setTree(nextTree);
    setSelectedNodeId(next?.id ?? selectedPart.id);
    markDirty();
    setFeedback(
      next
        ? `已完成“${selectedPart.title}”，下一部分是“${next.title}”。记得保存。`
        : `已完成“${selectedPart.title}”，所有主要部分都已完成。记得保存。`
    );
  };

  const addToToday = () => {
    if (!task) return;
    const result = markToday(task.id);
    setFeedback(result.ok ? "已放到今天。" : result.message || "暂时不能放到今天。");
  };

  const toggleCollapsed = (id: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNode = (node: TaskNode): ReactNode => {
    const children = childrenByParent.get(node.id) ?? [];
    const isCollapsed = collapsed.has(node.id);
    const clarificationState =
      node.level === "work_package"
        ? node.status === "done"
          ? "done"
          : inferClarificationState(node, tree)
        : undefined;
    return (
      <li key={node.id} className={`task-tree-branch task-tree-branch--${node.level}`}>
        <div className="task-tree-row">
          <button
            type="button"
            className="task-tree-toggle"
            onClick={() => toggleCollapsed(node.id)}
            disabled={!children.length}
          >
            {children.length ? (isCollapsed ? "+" : "−") : "·"}
          </button>
          <button
            type="button"
            className={`task-tree-node${selectedNodeId === node.id ? " is-selected" : ""}`}
            onClick={() => setSelectedNodeId(node.id)}
          >
            <span>
              {node.level === "goal"
                ? "最终目标"
                : node.level === "deliverable"
                  ? "作业成果"
                  : node.level === "work_package"
                    ? "任务部分"
                    : "下一步动作"}
              {clarificationState ? (
                <em className={`task-tree-state task-tree-state--${clarificationState}`}>
                  {clarificationState === "done"
                    ? "已完成"
                    : clarificationStateLabel(clarificationState)}
                </em>
              ) : null}
            </span>
            <strong>{node.title}</strong>
          </button>
        </div>
        {children.length && !isCollapsed ? (
          <ul className="task-tree-children">{children.map(renderNode)}</ul>
        ) : null}
      </li>
    );
  };

  if (!task) {
    return (
      <EmptyState
        title="没有找到这条任务"
        description="返回任务列表重新选择。"
        actionLabel="返回任务列表"
        onAction={() => navigate("/inbox")}
        icon={<ListFilter size={22} />}
      />
    );
  }

  if (!tree.length) {
    return (
      <>
        <PageHeader
          eyebrow="任务详情"
          title={taskActionLabel(task)}
          description="这条任务还没有保存任务步骤。可以先和 AI 拆成下一步。"
          actions={
            <button type="button" className="button button--ghost" onClick={() => navigate("/inbox")}>
              <ArrowLeft size={16} /> 返回任务列表
            </button>
          }
        />
        <EmptyState
          title="还没有任务步骤"
          description="和 AI 拆完任务后，主要部分会显示在这里。"
          actionLabel="和 AI 拆任务"
          onAction={() => navigate(`/ai-clarify?taskId=${task.id}`)}
          icon={<Sparkles size={22} />}
        />
        <button
          type="button"
          className="button button--secondary"
          onClick={() => navigate(`/clarify?taskId=${task.id}`)}
        >
          自己写下一步
        </button>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="任务步骤"
        title={taskActionLabel(task)}
        description={`已完成 ${stats.done}/${stats.total} 个部分 · 可以开始 ${stats.ready} 个 · ${taskStatusLabel(task.status)}`}
        actions={
          <>
            <button type="button" className="button button--ghost" onClick={() => navigate("/inbox")}>
              <ArrowLeft size={16} /> 返回列表
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() =>
                navigate(
                  `/ai-clarify?taskId=${task.id}&fromTree=1${
                    selectedPart ? `&nodeId=${selectedPart.id}` : ""
                  }`
                )
              }
            >
              <Sparkles size={16} /> 继续拆选中部分
            </button>
          </>
        }
      />

      {feedback ? (
        <div className="toast toast--success" role="status">
          <Check size={16} /> {feedback}
        </div>
      ) : null}

      <div className="task-detail-layout">
        <Section title="任务步骤" description="点击一个部分，右侧只看这一部分要做什么。">
          <ul className="task-tree-graph">{(childrenByParent.get(null) ?? []).map(renderNode)}</ul>
        </Section>

        <aside className="task-detail-side">
          <span className="status-label">当前这一步</span>
          {selectedNode ? (
            <>
              <label className="field">
                <span>
                  {selectedNode.level === "goal"
                    ? "最终目标"
                    : selectedNode.level === "deliverable"
                      ? "作业成果"
                      : selectedNode.level === "work_package"
                        ? "任务部分"
                        : "这一步名称"}
                </span>
                <input value={selectedNode.title} onChange={(event) => updateNode({ title: event.target.value })} />
              </label>

              {selectedNode.level === "goal" ? (
                <div className="node-guidance">
                  <strong>这是整件事最终要完成的方向。</strong>
                  <p>下面包含 {selectedChildren.length} 个成果。先从其中一个开始，不需要同时推进全部。</p>
                </div>
              ) : null}

              {selectedNode.level === "deliverable" ? (
                <>
                  <label className="field">
                    <span>怎样算完成</span>
                    <textarea
                      rows={2}
                      value={selectedNode.criteria ?? ""}
                      placeholder="例如：提交一份包含文献、访谈和分析的 PPT"
                      onChange={(event) => updateNode({ criteria: event.target.value })}
                    />
                  </label>
                  {!selectedChildren.length ? (
                    <div className="node-guidance">
                      <strong>这是最终要交的成果。</strong>
                      <p>下一步是把它分成几个部分，而不是直接写一个动作。</p>
                    </div>
                  ) : null}
                </>
              ) : null}

              {selectedNode.level === "work_package" ? (
                <>
                  <label className="field">
                    <span>这一部分要留下什么</span>
                    <textarea
                      rows={2}
                      value={selectedNode.criteria ?? ""}
                      placeholder="例如：整理出 10 篇核心文献和评估维度清单"
                      onChange={(event) => updateNode({ criteria: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>需要什么</span>
                    <input
                      value={selectedNode.materials.join("、")}
                      placeholder="例如：电脑、课程要求、访谈提纲"
                      onChange={(event) =>
                        updateNode({
                          materials: event.target.value
                            .split(/[、,，]/)
                            .map((item) => item.trim())
                            .filter(Boolean)
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>从哪开始</span>
                    <input
                      value={selectedNode.start_cue ?? ""}
                      placeholder="例如：打开课程平台，找到作业要求"
                      onChange={(event) => updateNode({ start_cue: event.target.value })}
                    />
                  </label>
                  {!selectedHasActions ? (
                    <div className="node-guidance">
                      <strong>这一部分还没有拆成可执行动作。</strong>
                      <p>可以先让 AI 帮你拆，也可以自己写第一个动作。</p>
                    </div>
                  ) : null}
                </>
              ) : null}

              {selectedNode.level === "action" ? (
                <>
                  <label className="field">
                    <span>下一步动作</span>
                    <textarea
                      rows={3}
                      value={selectedNode.action ?? ""}
                      placeholder="例如：打开电脑，新建文档，写下标题"
                      onChange={(event) => updateNode({ action: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>怎样算完成</span>
                    <textarea
                      rows={2}
                      value={selectedNode.criteria ?? ""}
                      placeholder="例如：文档中出现一个可继续修改的标题"
                      onChange={(event) => updateNode({ criteria: event.target.value })}
                    />
                  </label>
                  <div className="task-detail-grid">
                    <label className="field">
                      <span>大约几分钟</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={selectedNode.minutes ?? 5}
                        onChange={(event) => updateNode({ minutes: Number(event.target.value) })}
                      />
                    </label>
                  </div>
                  <label className="field">
                    <span>材料</span>
                    <input
                      value={selectedNode.materials.join("、")}
                      placeholder="用顿号分隔"
                      onChange={(event) =>
                        updateNode({
                          materials: event.target.value
                            .split(/[、,，]/)
                            .map((item) => item.trim())
                            .filter(Boolean)
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>从哪开始</span>
                    <input
                      value={selectedNode.start_cue ?? ""}
                      placeholder="例如：打开文件，光标放到第一行"
                      onChange={(event) => updateNode({ start_cue: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>做到哪里可以停</span>
                    <input
                      value={selectedNode.stop_point ?? ""}
                      placeholder="例如：写完第一段就停"
                      onChange={(event) => updateNode({ stop_point: event.target.value })}
                    />
                  </label>
                  <StatusPills
                    value={selectedNode.status}
                    options={nodeStatusOptions}
                    onChange={(status) => updateNode({ status })}
                    label="做到哪一步"
                  />
                </>
              ) : null}

              <div className="task-detail-actions">
                {selectedPart ? (
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={completeSelectedPart}
                    disabled={selectedPart.status === "done"}
                  >
                    <Check size={15} /> 完成这一部分
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => addChild()}
                >
                  <Plus size={15} />
                  {selectedNode.level === "goal"
                    ? "添加作业成果"
                    : selectedNode.level === "deliverable"
                      ? "添加任务部分"
                      : selectedNode.level === "work_package" &&
                          !selectedHasActions
                        ? "自己写第一个动作"
                        : "添加下一步动作"}
                </button>
                <button type="button" className="button button--danger" onClick={removeSelected}>
                  <Trash2 size={15} /> 删除
                </button>
              </div>

              {selectedNode.level === "action" ? (
                <button type="button" className="button button--primary button--large" onClick={startSelectedAction}>
                  <Play size={16} /> 开始这一小步
                </button>
              ) : (
                <button type="button" className="button button--primary button--large" onClick={refineSelected}>
                  <Sparkles size={16} />
                  {selectedNode.level === "deliverable"
                    ? "帮我分成几个部分"
                    : "和 AI 拆这一部分"}
                </button>
              )}
            </>
          ) : (
            <p className="inline-empty">先选一个任务部分，右侧只显示这一部分要做什么。</p>
          )}
          <button type="button" className="button button--secondary" onClick={saveTree} disabled={!dirty}>
            <Check size={16} /> 保存任务步骤
          </button>
          <button type="button" className="button button--secondary" onClick={addToToday} disabled={!hasAction}>
            放到今天
          </button>
          <button type="button" className="text-button" onClick={() => navigate(`/start?taskId=${task.id}`)}>
            进入“开始做” <ArrowRight size={14} />
          </button>
        </aside>
      </div>
    </>
  );
}
