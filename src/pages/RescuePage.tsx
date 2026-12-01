import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  LifeBuoy,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ThermometerSun
} from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState, PageHeader, ReferralNotice, Section } from "../components/ui";
import { taskActionLabel, useApp } from "../context/AppContext";
import { detectReferral, type ReferralResult } from "../lib/safety";
import { useRouter } from "../router";

const reasons = [
  "不想做",
  "分心",
  "太多事",
  "情绪上来了",
  "忘了在干嘛"
];

export function RescuePage() {
  const { location, navigate } = useRouter();
  const { tasks, updateTask, startSession, finishSession } = useApp();
  const taskId = location.params.get("taskId");
  const selectedTask =
    tasks.find((task) => task.id === taskId) ??
    tasks.find((task) => task.status === "in_progress") ??
    tasks.find((task) => task.is_today && task.status !== "done") ??
    tasks.find((task) => task.clarified_action && task.status !== "done");

  const [step, setStep] = useState(1);
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [offsetPoint, setOffsetPoint] = useState("");
  const [thought, setThought] = useState("");
  const [defense, setDefense] = useState("");
  const [temperature, setTemperature] = useState(55);
  const [nextAction, setNextAction] = useState("");
  const [referral, setReferral] = useState<ReferralResult | null>(null);

  useEffect(() => {
    if (!selectedTask || nextAction) return;
    setNextAction(
      selectedTask.steps.find((item) => !item.done)?.text ||
        `只做 2 分钟：${taskActionLabel(selectedTask)}`
    );
  }, [selectedTask, nextAction]);

  const candidates = tasks.filter(
    (task) => task.status !== "done" && task.status !== "deferred"
  );

  if (candidates.length === 0 || !selectedTask) {
    return (
      <>
        <PageHeader
          eyebrow="卡住了"
          title="偏移了，可以回来"
          description="先从当前正在做的任务继续，不需要从头责备自己。"
        />
        <EmptyState
          title="当前没有进行中的任务"
          description="可以先从今天选择一个任务；这里不会在空任务上制造压力。"
          actionLabel="回首页"
          onAction={() => navigate("/")}
          icon={<LifeBuoy size={22} />}
        />
      </>
    );
  }

  const checkSafety = () => {
    const result = detectReferral(
      [offsetPoint, thought, defense, nextAction].join("\n")
    );
    if (result) {
      setReferral(result);
      return false;
    }
    return true;
  };

  const next = () => {
    if (!checkSafety()) return;
    setStep((current) => Math.min(5, current + 1));
  };

  const generateRecovery = () => {
    if (!checkSafety() || !nextAction.trim()) return;
    const sessionId = startSession(selectedTask.id, "rescue", "I03");
    finishSession(sessionId, "continued", 0);
    updateTask(selectedTask.id, {
      status: "ready",
      resume_action: nextAction.trim(),
      linked_method_ids: Array.from(
        new Set([
          ...selectedTask.linked_method_ids,
          "I03",
          "J01",
          "J03",
          "J05"
        ])
      )
    });
    navigate(`/start?taskId=${selectedTask.id}&recovered=1`);
  };

  const restart = () => {
    setStep(1);
    setSelectedReasons([]);
    setOffsetPoint("");
    setThought("");
    setDefense("");
    setTemperature(55);
    setReferral(null);
  };

  return (
    <>
      <PageHeader
        eyebrow="卡住了"
        title="偏移了，可以回来"
        description="从当下发生的地方接回去。这里不追问意志力，只找一个能重新开始的动作。"
      />

      <section className="rescue-task">
        <span>当前任务</span>
        <strong>{taskActionLabel(selectedTask)}</strong>
      </section>

      {referral ? (
        <>
          <ReferralNotice referral={referral} />
          <div className="action-row">
            <button type="button" className="button button--secondary" onClick={restart}>
              <RotateCcw size={16} />
              重新开始
            </button>
            <button type="button" className="button button--ghost" onClick={() => navigate("/")}>
              回首页
            </button>
          </div>
        </>
      ) : (
        <div className="rescue-layout">
          <aside className="rescue-steps" aria-label="恢复步骤">
            {["识别卡点", "回溯偏移", "记录想法", "平衡视角", "生成动作"].map(
              (label, index) => {
                const number = index + 1;
                return (
                  <button
                    type="button"
                    key={label}
                    className={step === number ? "is-active" : step > number ? "is-done" : ""}
                    onClick={() => {
                      if (number <= step) setStep(number);
                    }}
                  >
                    <span>{step > number ? <Check size={14} /> : number}</span>
                    {label}
                  </button>
                );
              }
            )}
          </aside>

          <div className="rescue-main">
            {step === 1 ? (
              <Section
                title="你现在卡在哪？"
                description="可以多选。命名卡点本身，就是把问题放到页面里。"
              >
                <div className="reason-grid">
                  {reasons.map((reason) => {
                    const selected = selectedReasons.includes(reason);
                    return (
                      <button
                        type="button"
                        key={reason}
                        className={selected ? "is-selected" : ""}
                        onClick={() =>
                          setSelectedReasons((current) =>
                            selected
                              ? current.filter((item) => item !== reason)
                              : [...current, reason]
                          )
                        }
                      >
                        <span>{selected ? <Check size={15} /> : null}</span>
                        {reason}
                      </button>
                    );
                  })}
                </div>
                <p className="guidance-line">
                  先不用解决全部，只确认这次是从哪里偏出去的。
                </p>
              </Section>
            ) : null}

            {step === 2 ? (
              <Section
                title="从哪里开始偏的？"
                description="倒推到最近一个还清楚的地方。可能只是一次“先看一眼手机”。"
              >
                <label className="field">
                  <span>偏移点</span>
                  <textarea
                    value={offsetPoint}
                    onChange={(event) => setOffsetPoint(event.target.value)}
                    placeholder="例如：写完第一段后拿起手机，就再也没有回到文档"
                    rows={4}
                    autoFocus
                  />
                </label>
                <div className="example-box">
                  <CircleHelp size={16} />
                  <p>找到偏移点不是为了批评自己，而是为了从这里换一个脚本。</p>
                </div>
              </Section>
            ) : null}

            {step === 3 ? (
              <Section
                title="此刻脑子里穿过什么？"
                description="把自动冒出来的话写下来，它就不再替你控制下一步。"
              >
                <label className="field">
                  <span>自动冒出来的话</span>
                  <textarea
                    value={thought}
                    onChange={(event) => setThought(event.target.value)}
                    placeholder="例如：反正已经乱了，今天做不完了"
                    rows={4}
                    autoFocus
                  />
                </label>
                <label className="range-field">
                  <span>
                    <ThermometerSun size={16} />
                    情绪温度
                    <strong>{temperature}</strong>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={temperature}
                    onChange={(event) => setTemperature(Number(event.target.value))}
                  />
                  <small>{emotionLabel(temperature)}</small>
                </label>
              </Section>
            ) : null}

            {step === 4 ? (
              <Section
                title="给想法请一位辩护律师"
                description="不必强行积极，只找一个同样真实、更平衡的视角。"
              >
                <div className="defense-grid">
                  <div className="defense-column defense-column--charge">
                    <span>检察官想法</span>
                    <p>{thought || "我现在写不出证据，只看到最坏结论。"}</p>
                  </div>
                  <div className="defense-column">
                    <label className="field">
                      <span>辩护律师会怎么说？</span>
                      <textarea
                        value={defense}
                        onChange={(event) => setDefense(event.target.value)}
                        placeholder="例如：已经写完第一段，回到文档两分钟就能接上"
                        rows={5}
                        autoFocus
                      />
                    </label>
                  </div>
                </div>
              </Section>
            ) : null}

            {step === 5 ? (
              <Section
                title="现在只要一个最小动作"
                description="动作要小到不需要重新调动一整天的动力。"
              >
                <div className="recovery-summary">
                  <span>已识别</span>
                  <p>{selectedReasons.join("、") || "偏离了原来的计划"}</p>
                  {thought ? (
                    <>
                      <span>自动冒出来的话</span>
                      <p>{thought}</p>
                    </>
                  ) : null}
                  {defense ? (
                    <>
                      <span>平衡视角</span>
                      <p>{defense}</p>
                    </>
                  ) : null}
                </div>
                <label className="field">
                  <span>下一步最小动作</span>
                  <textarea
                    value={nextAction}
                    onChange={(event) => setNextAction(event.target.value)}
                    rows={3}
                  />
                </label>
                <button
                  type="button"
                  className="button button--primary button--large"
                  onClick={generateRecovery}
                  disabled={!nextAction.trim()}
                >
                  <Sparkles size={18} />
                  生成恢复动作并开始做
                </button>
              </Section>
            ) : null}

            <div className="rescue-nav">
              <button
                type="button"
                className="button button--ghost"
                onClick={() => setStep((current) => Math.max(1, current - 1))}
                disabled={step === 1}
              >
                <ArrowLeft size={16} />
                上一步
              </button>
              {step < 5 ? (
                <button type="button" className="button button--primary" onClick={next}>
                  下一步
                  <ArrowRight size={16} />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <Section
        title="应对方法"
        description="如果还想看具体做法，可以从当前卡点进入。"
      >
        <div className="method-shortcuts">
          <button type="button" onClick={() => navigate("/methods?category=B")}>
            <strong>不知道怎么开始</strong>
            <span>把任务改成一个下一步动作</span>
          </button>
          <button type="button" onClick={() => navigate("/methods?category=D")}>
            <strong>不想开始</strong>
            <span>把启动门槛降到更低</span>
          </button>
          <button type="button" onClick={() => navigate("/methods?category=I")}>
            <strong>已经偏移了</strong>
            <span>从偏移点重新接上</span>
          </button>
        </div>
      </Section>

      <div className="back-row">
        <button
          type="button"
          className="button button--ghost button--compact"
          onClick={() => navigate("/")}
        >
          <ArrowLeft size={15} />
          回首页
        </button>
        <button
          type="button"
          className="button button--ghost button--compact"
          onClick={() => navigate("/methods?category=I")}
        >
          查看应对方法
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="safety-note">
        <ShieldAlert size={17} />
        <p>
          如果出现自伤、严重抑郁、医疗或成瘾信号，程序会停止自助流程，只显示专业转介。
        </p>
      </div>
    </>
  );
}

function emotionLabel(value: number) {
  if (value <= 20) return "有一点波动，仍可继续观察";
  if (value <= 50) return "有不适，但可以带着它做一小步";
  if (value <= 75) return "情绪较高，先把下一步缩得更小";
  return "现在先降刺激，确保安全，再决定是否继续";
}
