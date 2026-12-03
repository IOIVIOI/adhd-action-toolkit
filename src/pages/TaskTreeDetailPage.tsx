import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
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

function EditableTextCard({
  label,
  value,
  placeholder,
  multiline = false,
  type = "text",
  onSave
}: {
  label: string;
  value: string;
  placeholder: string;
  multiline?: boolean;
  type?: "text" | "number";
  onSave: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  return (
    <div className="read-field">
      <span>{label}</span>
      {editing ? (
        <div className="read-field__editor">
          {multiline ? (
            <textarea
              rows={3}
              value={draft}
              autoFocus
              placeholder={placeholder}
              onChange={(event) => setDraft(event.target.value)}
            />
          ) : (
            <input
              type={type}
              value={draft}
              autoFocus
              placeholder={placeholder}
              onChange={(event) => setDraft(event.target.value)}
            />
          )}
          <div>
            <button
              type="button"
              className="button button--primary button--compact"
              onClick={() => {
                onSave(draft);
                setEditing(false);
              }}
            >
              保存
            </button>
            <button
              type="button"
              className="button button--ghost button--compact"
              onClick={() => {
                setDraft(value);
                setEditing(false);
              }}
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`read-field__value${value.trim() ? "" : " is-empty"}`}
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
        >
          <strong>{value.trim() || `尚未填写 · ${placeholder}`}</strong>
          <small>点击可编辑</small>
        </button>
      )}
    </div>
  );
}

export function TaskTreeDetailPage() {
  const { location, navigate } = useRouter();
  const { tasks, updateTask, markToday } = useApp();
  const taskId = location.params.get("taskId");
  const task = tasks.find((item) => item.id === taskId);
  const [tree, setTree] = useState<TaskNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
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
  const selectedActionChildren = selectedChildren.filter(
    (node) => node.level === "action"
  );
  const selectedDoneActions = selectedActionChildren.filter(
    (node) => node.status === "done"
  ).length;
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

  const persistTree = (
    nextTree: TaskNode[],
    nextSelectedId: string | null = selectedNodeId
  ) => {
    if (!task) return;
    updateTask(task.id, {
      task_tree: nextTree,
      selected_node_id: nextSelectedId ?? undefined,
      status: task.status === "inbox" ? "clarified" : task.status
    });
    setFeedback("已自动保存");
  };

  const updateNode = (patch: Partial<TaskNode>) => {
    if (!selectedNodeId) return;
    const nextTree = tree.map((node) =>
      node.id === selectedNodeId ? { ...node, ...patch } : node
    );
    setTree(nextTree);
    persistTree(nextTree);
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
    const nextTree = [...tree, next];
    setTree(nextTree);
    setSelectedNodeId(next.id);
    persistTree(nextTree, next.id);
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
    const nextSelected = remaining[0]?.id ?? null;
    setTree(remaining);
    setSelectedNodeId(nextSelected);
    persistTree(remaining, nextSelected);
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

  const setActionStatus = (
    node: TaskNode,
    requestedStatus?: TaskNode["status"]
  ) => {
    if (node.level !== "action") return;
    const nextStatus: TaskNode["status"] =
      requestedStatus ?? (node.status === "done" ? "todo" : "done");
    const parentPart = parentWorkPackage(node, tree);
    let nextTree = tree.map((item) =>
      item.id === node.id ? { ...item, status: nextStatus } : item
    );
    if (parentPart) {
      const partActions = nextTree.filter(
        (item) =>
          item.parent_id === parentPart.id && item.level === "action"
      );
      const allDone =
        partActions.length > 0 &&
        partActions.every((item) => item.status === "done");
      nextTree = nextTree.map((item) =>
        item.id === parentPart.id
          ? {
              ...item,
              status: allDone
                ? "done"
                : nextStatus !== "todo"
                  ? "in_progress"
                  : "todo",
              clarification_state: "ready"
            }
          : item
      );
    }
    const remainingAction = parentPart
      ? nextTree.find(
          (item) =>
            item.parent_id === parentPart.id &&
            item.level === "action" &&
            item.status !== "done"
        )
      : null;
    const nextPart = parentPart
      ? nextWorkPackage(nextTree, parentPart.id)
      : null;
    const nextSelectedId =
      remainingAction?.id ?? nextPart?.id ?? node.id;
    setTree(nextTree);
    setSelectedNodeId(nextSelectedId);
    persistTree(nextTree, nextSelectedId);
    setFeedback(
      nextStatus === "done"
        ? remainingAction
          ? `完成一步。下一步：${remainingAction.title}`
          : `这一部分已完成。${nextPart ? `下一部分：${nextPart.title}` : "全部任务步骤已完成。"}`
        : "已恢复为未完成"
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
    const actionChildren = children.filter(
      (child) => child.level === "action"
    );
    const doneActions = actionChildren.filter(
      (child) => child.status === "done"
    ).length;
    return (
      <li key={node.id} className={`task-tree-branch task-tree-branch--${node.level}`}>
        <div
          className={`task-tree-row${
            node.level === "action" ? " task-tree-row--action" : ""
          }`}
        >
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
              {actionChildren.length ? (
                <em className="task-progress-badge">
                  {doneActions}/{actionChildren.length} 步
                </em>
              ) : null}
            </span>
            <strong>{node.title}</strong>
          </button>
          {node.level === "action" ? (
            <button
              type="button"
              className={`task-action-done${
                node.status === "done" ? " is-done" : ""
              }`}
              onClick={() => setActionStatus(node)}
              aria-label={
                node.status === "done"
                  ? `恢复未完成：${node.title}`
                  : `完成这一步：${node.title}`
              }
              title={node.status === "done" ? "恢复未完成" : "完成这一步"}
            >
              {node.status === "done" ? (
                <Check size={17} />
              ) : (
                <Circle size={17} />
              )}
            </button>
          ) : null}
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
          {selectedPart && selectedActionChildren.length ? (
            <div className="part-focus-summary">
              <div>
                <span>当前部分</span>
                <strong>{selectedPart.title}</strong>
              </div>
              <em>
                {selectedDoneActions}/{selectedActionChildren.length} 步完成
              </em>
            </div>
          ) : null}
          {selectedNode ? (
            <>
              <EditableTextCard
                label={
                  selectedNode.level === "goal"
                    ? "最终目标"
                    : selectedNode.level === "deliverable"
                      ? "作业成果"
                      : selectedNode.level === "work_package"
                        ? "任务部分"
                        : "这一步名称"
                }
                value={selectedNode.title}
                placeholder="点击补充名称"
                onSave={(value) => updateNode({ title: value })}
              />

              {selectedNode.level === "goal" ? (
                <div className="node-guidance">
                  <strong>这是整件事最终要完成的方向。</strong>
                  <p>下面包含 {selectedChildren.length} 个成果。先从其中一个开始，不需要同时推进全部。</p>
                </div>
              ) : null}

              {selectedNode.level === "deliverable" ? (
                <>
                  <EditableTextCard
                    label="怎样算完成"
                    value={selectedNode.criteria ?? ""}
                    placeholder="例如：提交一份包含文献、访谈和分析的 PPT"
                    multiline
                    onSave={(value) => updateNode({ criteria: value })}
                  />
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
                  <EditableTextCard
                    label="这一部分要留下什么"
                    value={selectedNode.criteria ?? ""}
                    placeholder="例如：整理出 10 篇核心文献和评估维度清单"
                    multiline
                    onSave={(value) => updateNode({ criteria: value })}
                  />
                  <EditableTextCard
                    label="需要什么"
                    value={selectedNode.materials.join("、")}
                    placeholder="例如：电脑、课程要求、访谈提纲"
                    onSave={(value) =>
                      updateNode({
                        materials: value
                          .split(/[、,，]/)
                          .map((item) => item.trim())
                          .filter(Boolean)
                      })
                    }
                  />
                  <EditableTextCard
                    label="从哪开始"
                    value={selectedNode.start_cue ?? ""}
                    placeholder="例如：打开课程平台，找到作业要求"
                    onSave={(value) => updateNode({ start_cue: value })}
                  />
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
                  <EditableTextCard
                    label="下一步动作"
                    value={selectedNode.action ?? ""}
                    placeholder="例如：打开电脑，新建文档，写下标题"
                    multiline
                    onSave={(value) => updateNode({ action: value })}
                  />
                  <EditableTextCard
                    label="怎样算完成"
                    value={selectedNode.criteria ?? ""}
                    placeholder="例如：文档中出现一个可继续修改的标题"
                    multiline
                    onSave={(value) => updateNode({ criteria: value })}
                  />
                  <EditableTextCard
                    label="大约几分钟"
                    value={String(selectedNode.minutes ?? 5)}
                    placeholder="5"
                    type="number"
                    onSave={(value) =>
                      updateNode({ minutes: Number(value) || 5 })
                    }
                  />
                  <EditableTextCard
                    label="材料"
                    value={selectedNode.materials.join("、")}
                    placeholder="用顿号分隔"
                    onSave={(value) =>
                      updateNode({
                        materials: value
                          .split(/[、,，]/)
                          .map((item) => item.trim())
                          .filter(Boolean)
                      })
                    }
                  />
                  <details className="execution-more">
                    <summary>更多执行信息</summary>
                    <div>
                      <EditableTextCard
                        label="从哪开始"
                        value={selectedNode.start_cue ?? ""}
                        placeholder="例如：打开文件，光标放到第一行"
                        onSave={(value) => updateNode({ start_cue: value })}
                      />
                      <EditableTextCard
                        label="做到哪里可以停"
                        value={selectedNode.stop_point ?? ""}
                        placeholder="例如：写完第一段就停"
                        onSave={(value) => updateNode({ stop_point: value })}
                      />
                    </div>
                  </details>
                  <StatusPills
                    value={selectedNode.status}
                    options={nodeStatusOptions}
                    onChange={(status) => {
                      setActionStatus(selectedNode, status);
                    }}
                    label="做到哪一步"
                  />
                  <button
                    type="button"
                    className="button button--secondary button--large"
                    onClick={() => setActionStatus(selectedNode)}
                  >
                    <Check size={16} />
                    {selectedNode.status === "done"
                      ? "恢复为未完成"
                      : "完成这一步"}
                  </button>
                </>
              ) : null}

              <details className="action-more">
                <summary>更多编辑操作</summary>
                <div>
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
              </details>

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
