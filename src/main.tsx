import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProvider } from "./context/AppContext";
import { AppRouter } from "./router";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </AppRouter>
  </StrictMode>
);
