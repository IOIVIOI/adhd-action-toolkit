import { Layout } from "./components/Layout";
import { ReloadPrompt } from "./components/ReloadPrompt";
import { useApp } from "./context/AppContext";
import { HomePage } from "./pages/HomePage";
import { InboxPage } from "./pages/InboxPage";
import { MethodLibraryPage } from "./pages/MethodLibraryPage";
import { RescuePage } from "./pages/RescuePage";
import { StartModePage } from "./pages/StartModePage";
import { TaskClarifierPage } from "./pages/TaskClarifierPage";
import { useRouter } from "./router";

export function App() {
  const { location } = useRouter();
  const { storageError, retryStorage } = useApp();

  const page = (() => {
    switch (location.page) {
      case "inbox":
        return <InboxPage />;
      case "task_clarifier":
        return <TaskClarifierPage />;
      case "start_mode":
        return <StartModePage />;
      case "rescue_mode":
        return <RescuePage />;
      case "method_library":
        return <MethodLibraryPage />;
      case "home":
      default:
        return <HomePage />;
    }
  })();

  return (
    <>
      <Layout>
        {storageError ? (
          <div className="storage-error" role="alert">
            <span>{storageError}</span>
            <button type="button" className="button button--compact" onClick={retryStorage}>
              重试
            </button>
          </div>
        ) : null}
        {page}
      </Layout>
      <ReloadPrompt />
    </>
  );
}
