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
import { EmptyState, PageHeader, Section } from "../components/ui";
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

  const addChild = () => {
    if (!selectedNodeId || !selectedNode) return;
    const next: TaskNode = {
      id: createId("node"),
      parent_id: selectedNodeId,
      level: "action",
      title: "新动作",
      action: "写下这个动作",
      criteria: "留下一个可见结果",
      minutes: 5,
      materials: [],
      start_cue: "",
      stop_point: "",
      dependencies: [],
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
    setFeedback("任务树已保存。");
  };

  const setCurrentAction = () => {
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
    setFeedback("已设为当前动作。");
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
    setFeedback(result.ok ? "已加入今日清单。" : result.message || "加入今日清单失败。");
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
              {node.level === "goal" ? "目标" : node.level === "deliverable" ? "交付物" : node.level === "work_package" ? "工作包" : "动作"}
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
          description="这条任务还没有保存的任务树。可以先进行澄清。"
          actions={
            <button type="button" className="button button--ghost" onClick={() => navigate("/inbox")}>
              <ArrowLeft size={16} /> 返回任务列表
            </button>
          }
        />
        <EmptyState
          title="还没有任务树"
          description="进行 AI 访谈或手动澄清后，任务树会显示在这里。"
          actionLabel="AI 访谈澄清"
          onAction={() => navigate(`/ai-clarify?taskId=${task.id}`)}
          icon={<Sparkles size={22} />}
        />
        <button
          type="button"
          className="button button--secondary"
          onClick={() => navigate(`/clarify?taskId=${task.id}`)}
        >
          手动澄清
        </button>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="任务树详情"
        title={taskActionLabel(task)}
        description={`已完成 ${stats.done}/${stats.total} 个部分 · 可启动 ${stats.ready} 个 · ${taskStatusLabel(task.status)}`}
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
              <Sparkles size={16} /> 继续澄清选中部分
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
        <Section title="任务树" description="点击节点查看详情，折叠非当前分支。">
          <ul className="task-tree-graph">{(childrenByParent.get(null) ?? []).map(renderNode)}</ul>
        </Section>

        <aside className="task-detail-side">
          <span className="status-label">节点详情</span>
          {selectedNode ? (
            <>
              <label className="field">
                <span>节点名称</span>
                <input value={selectedNode.title} onChange={(event) => updateNode({ title: event.target.value })} />
              </label>
              <label className="field">
                <span>动作</span>
                <textarea rows={3} value={selectedNode.action ?? ""} onChange={(event) => updateNode({ action: event.target.value })} />
              </label>
              <label className="field">
                <span>完成标准</span>
                <textarea rows={2} value={selectedNode.criteria ?? ""} onChange={(event) => updateNode({ criteria: event.target.value })} />
              </label>
              <div className="task-detail-grid">
                <label className="field">
                  <span>预计分钟</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={selectedNode.minutes ?? 5}
                    onChange={(event) => updateNode({ minutes: Number(event.target.value) })}
                  />
                </label>
                <label className="field">
                  <span>状态</span>
                  <select
                    value={selectedNode.status}
                    onChange={(event) => updateNode({ status: event.target.value as TaskNode["status"] })}
                  >
                    <option value="todo">待做</option>
                    <option value="in_progress">进行中</option>
                    <option value="done">已完成</option>
                    <option value="deferred">稍后</option>
                  </select>
                </label>
              </div>
              <label className="field">
                <span>材料（用顿号分隔）</span>
                <input
                  value={selectedNode.materials.join("、")}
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
                <span>开始线索</span>
                <input value={selectedNode.start_cue ?? ""} onChange={(event) => updateNode({ start_cue: event.target.value })} />
              </label>
              <label className="field">
                <span>停点</span>
                <input value={selectedNode.stop_point ?? ""} onChange={(event) => updateNode({ stop_point: event.target.value })} />
              </label>
              <div className="task-detail-actions">
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={completeSelectedPart}
                  disabled={!selectedPart || selectedPart.status === "done"}
                >
                  <Check size={15} /> 完成本部分
                </button>
                <button type="button" className="button button--secondary" onClick={addChild}>
                  <Plus size={15} /> 新增子节点
                </button>
                <button type="button" className="button button--danger" onClick={removeSelected}>
                  <Trash2 size={15} /> 删除节点
                </button>
              </div>
              <button
                type="button"
                className="button button--secondary"
                onClick={() =>
                  navigate(
                    `/ai-clarify?taskId=${task.id}&fromTree=1&nodeId=${
                      selectedPart?.id ?? selectedNode.id
                    }`
                  )
                }
              >
                <Sparkles size={15} /> 继续细化选中部分
              </button>
              <button type="button" className="button button--primary" onClick={setCurrentAction} disabled={selectedNode.level !== "action"}>
                <Play size={15} /> 设为当前动作
              </button>
            </>
          ) : (
            <p className="inline-empty">选择一个节点查看详情。</p>
          )}
          <button type="button" className="button button--primary button--large" onClick={saveTree} disabled={!dirty}>
            <Check size={16} /> 保存任务树
          </button>
          <button type="button" className="button button--secondary" onClick={addToToday} disabled={!hasAction}>
            加入今日清单
          </button>
          <button type="button" className="text-button" onClick={() => navigate(`/start?taskId=${task.id}`)}>
            查看启动模式 <ArrowRight size={14} />
          </button>
        </aside>
      </div>
    </>
  );
}
