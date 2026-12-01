import {
  CalendarCheck,
  CircleHelp,
  House,
  Inbox,
  LifeBuoy,
  Play,
  Plus,
  Route,
  Sparkles
} from "lucide-react";
import {
  type FormEvent,
  type PropsWithChildren,
  useState
} from "react";
import { aiConfigured, route } from "../lib/ai";
import type { ReferralResult } from "../lib/safety";
import { useApp } from "../context/AppContext";
import { useRouter } from "../router";
import { ReferralNotice } from "./ui";

const navItems = [
  { path: "/", label: "今天", shortLabel: "今天", icon: House },
  { path: "/inbox", label: "记一件事", shortLabel: "记下", icon: Inbox },
  { path: "/ai-clarify", label: "和 AI 拆任务", shortLabel: "拆任务", icon: Sparkles },
  { path: "/ai-plan", label: "安排一天", shortLabel: "排一天", icon: CalendarCheck },
  { path: "/start", label: "开始做", shortLabel: "开始", icon: Play },
  { path: "/rescue", label: "卡住了", shortLabel: "卡住", icon: LifeBuoy }
];

const mobileNavItems = navItems;

export function Layout({ children }: PropsWithChildren) {
  const { location, navigate } = useRouter();
  const { tasks, createTask } = useApp();
  const [routeText, setRouteText] = useState("");
  const [routeMessage, setRouteMessage] = useState("");
  const [referral, setReferral] = useState<ReferralResult | null>(null);
  const [routing, setRouting] = useState(false);

  const activeTaskId = location.params.get("taskId") ?? undefined;

  const submitRoute = async (event: FormEvent) => {
    event.preventDefault();
    const text = routeText.trim();
    if (!text || routing) return;
    setRouting(true);
    setReferral(null);
    setRouteMessage("");
    const attempt = await route({
      text,
      currentPage: location.page,
      activeTaskId
    });
    setRouting(false);

    if (attempt.status === "referral") {
      setReferral(attempt.referral);
      return;
    }

    if (attempt.status === "routed") {
      const result = attempt.result;
      let destination = "";
      switch (result.action) {
        case "open_inbox":
          destination = "/inbox";
          break;
        case "open_task_clarifier":
          destination = activeTaskId
            ? tasks.find((task) => task.id === activeTaskId)?.task_tree?.length
              ? `/task?taskId=${activeTaskId}`
              : `/ai-clarify?taskId=${activeTaskId}`
            : "/inbox?route=clarify";
          break;
        case "open_ai_clarifier":
          destination = activeTaskId
            ? `/ai-clarify?taskId=${activeTaskId}`
            : "/ai-clarify";
          break;
        case "open_ai_planner":
          destination = "/ai-plan";
          break;
        case "open_start_mode":
        case "start_timer":
          destination = activeTaskId
            ? `/start?taskId=${activeTaskId}${result.action === "start_timer" ? "&auto=1" : ""}`
            : "/start";
          break;
        case "open_rescue_mode":
          destination = activeTaskId ? `/rescue?taskId=${activeTaskId}` : "/rescue";
          break;
        case "open_method_library":
          destination = "/methods";
          break;
        case "open_four_quadrant":
          destination = "/?view=quadrants";
          break;
        case "create_task":
          createTask(text, location.page);
          destination = "/inbox?created=1";
          break;
        case "show_method":
          destination = result.methodId ? `/methods?method=${result.methodId}` : "/methods";
          break;
      }
      if (result.action !== "create_task") {
        setRouteMessage(result.methodId ? `建议方法：${result.methodId}` : "");
      }
      if (destination) navigate(destination);
      return;
    }

    setRouteMessage(
      attempt.status === "unavailable"
        ? "AI 暂时没判断出来，可以直接从下面的入口继续。"
        : aiConfigured()
          ? "这句话没有匹配到入口，请从下面的功能继续。"
          : "AI 暂时不可用，可以直接从下面的入口继续。"
    );
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          type="button"
          className="brand"
          onClick={() => navigate("/")}
          aria-label="返回首页"
        >
          <span className="brand__mark">
            <CalendarCheck size={19} />
          </span>
          <span>
            <strong>
              拖延与ADHD
              <br />
              自助指南
            </strong>
            <small>把执行功能放到外面</small>
          </span>
        </button>

        <nav className="sidebar__nav" aria-label="主要导航">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.path === "/"
                ? location.path === "/"
                : location.path.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                className={`nav-item${active ? " nav-item--active" : ""}`}
                onClick={() => navigate(item.path)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <CircleHelp size={16} />
          <p>遇到医疗或危机信号时，只做转介。</p>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="mobile-brand"
            onClick={() => navigate("/")}
          >
            <CalendarCheck size={18} />
            <span>拖延与ADHD自助指南</span>
          </button>

          <form className="route-dock" onSubmit={submitRoute}>
            <Route size={17} aria-hidden="true" />
            <input
              value={routeText}
              onChange={(event) => setRouteText(event.target.value)}
              placeholder="说说你现在卡在哪，例如：我知道该做什么但不想开始"
              aria-label="描述你现在的卡点"
            />
            <button type="submit" className="button button--compact" disabled={routing}>
              <Sparkles size={15} />
              {routing ? "判断中" : "帮我找"}
            </button>
          </form>

          <button
            type="button"
            className="button button--primary button--compact topbar__capture"
            onClick={() => navigate("/inbox")}
          >
            <Plus size={16} />
            记一件事
          </button>
        </header>

        <main className="main-content">
          {referral ? <ReferralNotice referral={referral} compact /> : null}
          {routeMessage ? <p className="route-message">{routeMessage}</p> : null}
          {children}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="移动端导航">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.path === "/"
              ? location.path === "/"
              : location.path.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              className={`mobile-nav__item${active ? " mobile-nav__item--active" : ""}`}
              onClick={() => navigate(item.path)}
              aria-label={item.label}
            >
              <Icon size={19} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
