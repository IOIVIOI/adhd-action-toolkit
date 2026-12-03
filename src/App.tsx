import { NavigationShell } from "./components/NavigationShell";
import { AssistantDock } from "./components/AssistantDock";
import { ReloadPrompt } from "./components/ReloadPrompt";
import { useApp } from "./context/AppContext";
import { AssistantPage } from "./pages/AssistantPage";
import { InboxPage } from "./pages/InboxPage";
import { MethodLibraryPage } from "./pages/MethodLibraryPage";
import { RescuePage } from "./pages/RescuePage";
import { StartModePage } from "./pages/StartModePage";
import { TaskClarifierPage } from "./pages/TaskClarifierPage";
import { AIClarifierPage } from "./pages/AIClarifierPage";
import { AIPlannerPage } from "./pages/AIPlannerPage";
import { TaskTreeDetailPage } from "./pages/TaskTreeDetailPage";
import { MyTasksPage } from "./pages/MyTasksPage";
import { useRouter } from "./router";

export function App() {
  const { location } = useRouter();
  const { storageError, retryStorage } = useApp();

  const page = (() => {
    switch (location.page) {
      case "assistant":
        return <AssistantPage />;
      case "tasks":
        return <MyTasksPage />;
      case "inbox":
        return <InboxPage />;
      case "task_clarifier":
        return <TaskClarifierPage />;
      case "task_detail":
        return <TaskTreeDetailPage />;
      case "ai_clarifier":
        return <AIClarifierPage />;
      case "ai_planner":
        return <AIPlannerPage />;
      case "start_mode":
        return <StartModePage />;
      case "rescue_mode":
        return <RescuePage />;
      case "method_library":
        return <MethodLibraryPage />;
      case "home":
      default:
        return <AssistantPage />;
    }
  })();

  return (
    <>
      <NavigationShell>
        {storageError ? (
          <div className="storage-error" role="alert">
            <span>{storageError}</span>
            <button type="button" className="button button--compact" onClick={retryStorage}>
              重试
            </button>
          </div>
        ) : null}
        {page}
      </NavigationShell>
      <AssistantDock />
      <ReloadPrompt />
    </>
  );
}
