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
  A: "记一件事",
  B: "拆成下一步",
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
  assistant: "AI 助理",
  tasks: "我的任务",
  home: "AI 助理",
  inbox: "记一件事",
  task_clarifier: "拆成下一步",
  task_detail: "任务步骤",
  ai_clarifier: "拆任务",
  ai_planner: "我的日程",
  start_mode: "开始做",
  rescue_mode: "卡住了",
  method_library: "应对方法"
};

export function getMethod(methodId?: string | null) {
  return methods.find((method) => method.id === methodId);
}

export function getMethodsForProblem(problemState: string) {
  return methods
    .filter((method) => method.problem_states.includes(problemState))
    .sort((a, b) => a.id.localeCompare(b.id));
}
