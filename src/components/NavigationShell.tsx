import {
  Bot,
  CalendarDays,
  CircleHelp,
  ListChecks,
  Sprout
} from "lucide-react";
import type { PropsWithChildren } from "react";
import { useRouter } from "../router";

const primaryNav = [
  { path: "/assistant", label: "AI 助理", shortLabel: "助理", icon: Bot },
  { path: "/tasks", label: "我的任务", shortLabel: "任务", icon: ListChecks },
  { path: "/schedule", label: "我的日程", shortLabel: "日程", icon: CalendarDays }
] as const;

function activeSection(path: string) {
  if (
    path === "/" ||
    path.startsWith("/assistant") ||
    path === "/inbox" ||
    path === "/ai-clarify"
  ) {
    return "/assistant";
  }
  if (
    path.startsWith("/tasks") ||
    path.startsWith("/task") ||
    path === "/start" ||
    path === "/rescue"
  ) {
    return "/tasks";
  }
  if (path === "/schedule" || path === "/ai-plan") {
    return "/schedule";
  }
  return "";
}

export function NavigationShell({ children }: PropsWithChildren) {
  const { location, navigate } = useRouter();
  const active = activeSection(location.path);

  return (
    <div className="app-shell app-shell--simple">
      <aside className="sidebar sidebar--simple">
        <button
          type="button"
          className="brand"
          onClick={() => navigate("/assistant")}
          aria-label="返回 AI 助理"
        >
          <span className="brand__mark">
            <Sprout size={20} />
          </span>
          <span>
            <strong>拖延与ADHD<br />自助指南</strong>
            <small>芽芽陪你开始下一步</small>
          </span>
        </button>

        <nav className="sidebar__nav" aria-label="主要导航">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                className={`nav-item${active === item.path ? " nav-item--active" : ""}`}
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
        <header className="topbar topbar--minimal">
          <button
            type="button"
            className="mobile-brand"
            onClick={() => navigate("/assistant")}
          >
            <Sprout size={18} />
            <span>芽芽 · ADHD 行动助手</span>
          </button>
        </header>
        <main className="main-content">{children}</main>
      </div>

      <nav className="mobile-nav" aria-label="移动端导航">
        {primaryNav.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              className={`mobile-nav__item${active === item.path ? " mobile-nav__item--active" : ""}`}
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
