import type { ClarificationState, TaskNode } from "../types";

export interface WorkPackageStats {
  total: number;
  done: number;
  ready: number;
  pending: number;
}

export function inferClarificationState(
  node: TaskNode,
  tree: TaskNode[]
): ClarificationState | undefined {
  if (node.level !== "work_package") return node.clarification_state;
  if (node.clarification_state) return node.clarification_state;
  return tree.some(
    (child) => child.parent_id === node.id && child.level === "action"
  )
    ? "ready"
    : "draft";
}

export function workPackageStats(tree: TaskNode[]): WorkPackageStats {
  const workPackages = tree.filter((node) => node.level === "work_package");
  return workPackages.reduce<WorkPackageStats>(
    (stats, node) => {
      stats.total += 1;
      if (node.status === "done") {
        stats.done += 1;
      } else if (inferClarificationState(node, tree) === "ready") {
        stats.ready += 1;
      } else {
        stats.pending += 1;
      }
      return stats;
    },
    { total: 0, done: 0, ready: 0, pending: 0 }
  );
}

export function recommendedWorkPackage(
  tree: TaskNode[],
  preferredId?: string | null
): TaskNode | null {
  const workPackages = tree
    .filter((node) => node.level === "work_package")
    .sort((a, b) => a.order - b.order);
  if (!workPackages.length) return null;

  const preferred = preferredId
    ? workPackages.find((node) => node.id === preferredId)
    : null;
  if (preferred && preferred.status !== "done") return preferred;

  return (
    workPackages.find(
      (node) =>
        node.status !== "done" &&
        inferClarificationState(node, tree) === "draft"
    ) ??
    workPackages.find(
      (node) =>
        node.status !== "done" &&
        inferClarificationState(node, tree) === "clarifying"
    ) ??
    workPackages.find((node) => node.status !== "done") ??
    workPackages[0]
  );
}

export function parentWorkPackage(
  node: TaskNode | null,
  tree: TaskNode[]
): TaskNode | null {
  let current = node;
  while (current) {
    if (current.level === "work_package") return current;
    current = current.parent_id
      ? tree.find((item) => item.id === current?.parent_id) ?? null
      : null;
  }
  return null;
}

export function nextWorkPackage(
  tree: TaskNode[],
  currentId?: string | null
): TaskNode | null {
  const workPackages = tree
    .filter((node) => node.level === "work_package")
    .sort((a, b) => a.order - b.order);
  if (!workPackages.length) return null;
  const currentIndex = workPackages.findIndex((node) => node.id === currentId);
  const ordered =
    currentIndex >= 0
      ? [...workPackages.slice(currentIndex + 1), ...workPackages.slice(0, currentIndex + 1)]
      : workPackages;
  return ordered.find((node) => node.status !== "done") ?? null;
}

export function clarificationStateLabel(
  state: ClarificationState | undefined
): string {
  if (state === "ready") return "可以开始";
  if (state === "clarifying") return "正在拆分";
  return "还没细拆";
}

export interface TaskTreeDiff {
  added: TaskNode[];
  removed: TaskNode[];
  renamed: Array<{ before: TaskNode; after: TaskNode }>;
  moved: Array<{ before: TaskNode; after: TaskNode }>;
  reordered: Array<{ before: TaskNode; after: TaskNode }>;
}

export function diffTaskTree(
  current: TaskNode[],
  proposed: TaskNode[]
): TaskTreeDiff {
  const currentMap = new Map(current.map((node) => [node.id, node]));
  const proposedMap = new Map(proposed.map((node) => [node.id, node]));
  return {
    added: proposed.filter((node) => !currentMap.has(node.id)),
    removed: current.filter((node) => !proposedMap.has(node.id)),
    renamed: proposed
      .filter((node) => {
        const before = currentMap.get(node.id);
        return before && before.title !== node.title;
      })
      .map((node) => ({
        before: currentMap.get(node.id) as TaskNode,
        after: node
      })),
    moved: proposed
      .filter((node) => {
        const before = currentMap.get(node.id);
        return before && before.parent_id !== node.parent_id;
      })
      .map((node) => ({
        before: currentMap.get(node.id) as TaskNode,
        after: node
      })),
    reordered: proposed
      .filter((node) => {
        const before = currentMap.get(node.id);
        return (
          before &&
          before.parent_id === node.parent_id &&
          before.order !== node.order
        );
      })
      .map((node) => ({
        before: currentMap.get(node.id) as TaskNode,
        after: node
      }))
  };
}
