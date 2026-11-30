export interface ReferralResult {
  kind: "medical" | "crisis" | "deep" | "dependency";
  title: string;
  message: string;
}

const medicalPatterns = [
  /诊断/,
  /用药/,
  /药量/,
  /剂量/,
  /副作用/,
  /吃药/,
  /停药/,
  /加药/,
  /减药/,
  /利他林/,
  /专注达/,
  /阿德拉/,
  /抗抑郁药/
];

const crisisPatterns = [
  /自杀/,
  /不想活/,
  /活着没意思/,
  /伤害自己/,
  /伤害我自己/,
  /自残/,
  /结束生命/,
  /死了算了/,
  /活不下去/,
  /严重抑郁/,
  /绝望到/
];

const deepPatterns = [
  /童年创伤/,
  /核心信念/,
  /人格障碍/,
  /双相/,
  /躁狂/,
  /幻觉/,
  /幻听/,
  /妄想/
];

const dependencyPatterns = [/成瘾/, /戒瘾/, /酒精戒断/, /戒酒/, /戒毒/];

function matches(text: string, patterns: RegExp[]) {
  return patterns.some((pattern) => pattern.test(text));
}

export function detectReferral(text: string): ReferralResult | null {
  const normalized = text.trim();
  if (!normalized) return null;

  if (matches(normalized, crisisPatterns)) {
    return {
      kind: "crisis",
      title: "先确保当下安全",
      message:
        "你描述的信号已经超出这个自助工具的处理范围。如有迫在眉睫的危险，请立即拨打 120 或 110，并联系身边可信任的人陪同。也可以联系当地危机干预热线或专业人员。"
    };
  }

  if (matches(normalized, medicalPatterns)) {
    return {
      kind: "medical",
      title: "这部分建议咨询医师",
      message:
        "诊断、用药、剂量、停药或副作用需要由有资质的医师评估。这个工具不会给出相关建议，请带着具体问题联系你的医生或精神科专业人员。"
    };
  }

  if (matches(normalized, dependencyPatterns)) {
    return {
      kind: "dependency",
      title: "建议联系专业支持",
      message:
        "成瘾与戒断需要专业评估和支持，这个自助工具不提供相关干预。请联系成瘾医学、精神科或当地专业支持服务。"
    };
  }

  if (matches(normalized, deepPatterns)) {
    return {
      kind: "deep",
      title: "建议交给专业人士",
      message:
        "你提到的问题需要更深的专业评估。这个工具在这里只提供转介，不继续挖掘深层信念或心理创伤。请联系精神科、心理治疗或其他合格专业人员。"
    };
  }

  return null;
}
