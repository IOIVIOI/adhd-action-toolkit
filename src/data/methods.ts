import methodSource from "../../methods/methods.json";
import type { Method, MethodCategory, Page } from "../types";

export const methods = methodSource.methods as Method[];

export const categoryOrder: MethodCategory[] = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J"
];

export const categoryLabels: Record<MethodCategory, string> = {
  A: "任务捕获",
  B: "任务澄清",
  C: "任务拆解",
  D: "启动",
  E: "时间管理",
  F: "注意力与干扰",
  G: "计划与组织",
  H: "环境与外部化",
  I: "回顾与复盘",
  J: "其他"
};

export const pageLabels: Record<Page, string> = {
  home: "首页",
  inbox: "任务收集",
  task_clarifier: "任务澄清",
  task_detail: "任务树详情",
  ai_clarifier: "AI 任务访谈",
  ai_planner: "AI 今日规划",
  start_mode: "启动模式",
  rescue_mode: "救援模式",
  method_library: "方法库"
};

export function getMethod(methodId?: string | null) {
  return methods.find((method) => method.id === methodId);
}

export function getMethodsForProblem(problemState: string) {
  return methods
    .filter((method) => method.problem_states.includes(problemState))
    .sort((a, b) => a.id.localeCompare(b.id));
}
