import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// Fonts are self-hosted for offline use (plan.md Phase 5): Inter + Noto Sans Devanagari, variable weights.
import "./v4/fonts.css";
// Both interfaces ship in the entry bundle (so both are precached for offline use); only one is applied.
import classicCss from "./styles.css?inline";
import v4Css from "./v4/v4.css?inline";
import { getShell } from "./lib/shell";

const shell = getShell();
document.documentElement.dataset.ui = shell;
const style = document.createElement("style");
style.dataset.shell = shell;
style.textContent = shell === "v3" ? classicCss : v4Css;
document.head.appendChild(style);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// FR-20: installable PWA. The service worker caches the app shell so it opens with no connection;
// entries live in IndexedDB on the phone either way. Registered only in production builds.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  });
}
