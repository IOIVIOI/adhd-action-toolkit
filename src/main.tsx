import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProvider } from "./context/AppContext";
import { AssistantProvider } from "./context/AssistantContext";
import { AppRouter } from "./router";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppRouter>
      <AppProvider>
        <AssistantProvider>
          <App />
        </AssistantProvider>
      </AppProvider>
    </AppRouter>
  </StrictMode>
);
