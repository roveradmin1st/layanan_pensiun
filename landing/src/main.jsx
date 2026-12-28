import React from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { normalizeRoutePath } from "./config/seo-routes.js";

const rootEl = document.getElementById("root");
const initialPath = normalizeRoutePath(window.location.pathname);

const appTree = (
  <React.StrictMode>
    <App initialPath={initialPath} />
  </React.StrictMode>
);

const hasPrerenderedMarkup =
  rootEl &&
  rootEl.firstElementChild !== null &&
  rootEl.firstElementChild.id !== "lp-initial-splash";

if (hasPrerenderedMarkup) {
  hydrateRoot(rootEl, appTree);
} else if (rootEl) {
  createRoot(rootEl).render(appTree);
}
