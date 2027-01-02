import React from "react";
import { renderToString } from "react-dom/server";
import App from "./App.jsx";
import {
  buildJsonLdGraph,
  CANONICAL_ROUTES,
  DEFAULT_OG_IMAGE,
  getCanonicalUrl,
  resolveRouteConfig,
  SITE_NAME
} from "./config/seo-routes.js";

function escapeHtmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function getAllCanonicalRoutes() {
  return CANONICAL_ROUTES;
}

export function renderRoute(routePath, buildDateIso) {
  const route = resolveRouteConfig(routePath);
  const canonicalUrl = getCanonicalUrl(route.path);
  const ogType = route.kind === "guide-detail" ? "article" : "website";
  const jsonLd = buildJsonLdGraph(route, buildDateIso);

  const html = renderToString(<App initialPath={route.path} />);

  const headTags = [
    `<title>${escapeHtmlText(route.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(route.description)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:locale" content="id_ID" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(route.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(route.description)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(DEFAULT_OG_IMAGE)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(route.title)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(route.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(route.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(DEFAULT_OG_IMAGE)}" />`,
    `<script type="application/ld+json">${escapeJsonForScript(jsonLd)}</script>`
  ].join("\n    ");

  return { route, html, headTags, canonicalUrl };
}
