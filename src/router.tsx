import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type { Page } from "./types";

interface Location {
  path: string;
  page: Page;
  params: URLSearchParams;
}

interface RouterContextValue {
  location: Location;
  navigate: (path: string) => boolean;
  setNavigationGuard: (guard: (() => boolean) | null) => void;
}

const pageByPath: Record<string, Page> = {
  "/": "assistant",
  "/assistant": "assistant",
  "/tasks": "tasks",
  "/schedule": "ai_planner",
  "/inbox": "inbox",
  "/clarify": "task_clarifier",
  "/task": "task_detail",
  "/ai-clarify": "ai_clarifier",
  "/ai-plan": "ai_planner",
  "/start": "start_mode",
  "/rescue": "rescue_mode",
  "/methods": "method_library"
};

const RouterContext = createContext<RouterContextValue | null>(null);

function parseLocation(): Location {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const [pathname, search = ""] = raw.split("?");
  const path = pathname || "/";
  return {
    path,
    page: pageByPath[path] ?? "home",
    params: new URLSearchParams(search)
  };
}

export function AppRouter({ children }: PropsWithChildren) {
  const [location, setLocation] = useState(parseLocation);
  const guardRef = useRef<(() => boolean) | null>(null);

  useEffect(() => {
    const onHashChange = () => setLocation(parseLocation());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!guardRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const value = useMemo<RouterContextValue>(
    () => ({
      location,
      navigate: (path: string) => {
        if (guardRef.current && !guardRef.current()) return false;
        const nextHash = `#${path.startsWith("/") ? path : `/${path}`}`;
        if (window.location.hash === nextHash) setLocation(parseLocation());
        else window.location.hash = nextHash;
        return true;
      },
      setNavigationGuard: (guard) => {
        guardRef.current = guard;
      }
    }),
    [location]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  const value = useContext(RouterContext);
  if (!value) throw new Error("useRouter must be used inside AppRouter");
  return value;
}

export function navigateTo(path: string) {
  const nextHash = `#${path.startsWith("/") ? path : `/${path}`}`;
  window.location.hash = nextHash;
}
