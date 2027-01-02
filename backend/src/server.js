// ============================================================================
// LAYANAN PENSIUNAN — ENTERPRISE REST API SERVER (Express + SQLite + JWT RBAC)
// ============================================================================

import express from "express";
import { buildDashboardMetrics, countRecentActivities } from "./utils/dashboard-metrics.js";
import cors from "cors";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_PARTNER_PARAMETERS,
  MESTIKA_POLICY_VERSION,
  resolveMestikaConfig
} from "./config/default-parameters.js";
import {
  BNI_UNDERWRITING_REVIEW_MESSAGE,
  canActivateLegacyBniFleksi,
  getBniFleksiConfig,
  requiresBniUnderwritingReview
} from "./config/bni-product-config.js";
import {
  BSI_PRODUCT_CODES,
  createDefaultBsiProducts,
  splitMaturityAgeMonths,
  validateAndApplyBsiProductUpdate
} from "./config/bsi-product-config.js";
import {
  MASTER_BRANCHES,
  KANWIL_BRANCHES,
  BRANCH_CITIES,
  normalizeBranch,
  resolveBranchFromCityOrText,
  normalizeCityKey,
  formatCanonicalCity,
  doCitiesMatch,
  inferCityFromLeadContext,
  getCitiesForBranch
} from "./config/branches.js";
import { createPensionPreviewRouter } from "./routes/bsi-pensiun-preview.js";
import { createPublicLeadsRouter, DEFAULT_PDP_CONSENT_VERSION } from "./routes/public-leads.js";
import {
  calculateMax,
  calculatePreview,
  computeAgeDetail,
  generateSimulationPdfBuffer,
  generateSimulationSvgBuffer
} from "./engines/calc-engine.js";
import {
  activateLegacyBniFleksi,
  db,
  getStore,
  saveStore,
  withTransaction,
  addAuditLog,
  getAuditEvents,
  APP_STAGES,
  DOC_TEMPLATE,
  saveUploadedFile,
  getUploadedFile,
  deleteUploadedFile,
  getAllUploadedFiles,
  restoreUploadedFileFromBackup,
  upsertAdminDailyReport,
  getAdminDailyReport,
  listAdminDailyReports,
  getAdminReportSetting,
  setAdminReportSetting
} from "./db/database.js";
import crypto from "node:crypto";
import { hashPassword, verifyPassword, passwordProblem, isDefaultPassword, PasswordServiceBusy } from "./security/passwords.js";
import { LoginLimiter } from "./security/login-limiter.js";
import { documentVersion, documentHash, documentFileId, documentAccepted } from "./security/application-documents.js";
import { buildZipBuffer, sanitizeSafeFilename } from "./utils/zip-builder.js";
import {
  containsHtmlAngleBrackets,
  parseImportFile,
  parseLeadContacts,
  resolveLeadContacts,
  sanitizeCellValue,
  sanitizePersonOrPlaceName
} from "./utils/lead-import-parser.js";
import {
  buildProtectedLeadSets,
  buildWorkforceProductivity,
  planOrExecuteRecall,
  planOrExecuteAutoDistribute,
  pickMarketerForImportRow,
  hasRealFollowUpActivity,
  prependLeadSystemActivity
} from "./engines/lead-distribution-engine.js";
import { todayWibIso, yearMonthWibCompact, isoTimestampToWibDate } from "./utils/time-wib.js";
import {
  effectiveStage, isBookingLiveApp, isCancelledApp, isDraftApp, isRejectedApp, syncApplicationLead
} from "./utils/application-predicates.js";
import {
  sanitizeReferralCode,
  resolveUserReferralCode,
  findActiveReferralOwner,
  isDirectSmOwnedLead
} from "./utils/referral.js";
import {
  OPERATIONAL_ADMIN_ROLES,
  PORTAL_ADMIN_ROLES,
  SENT_CHANNELS,
  buildAdminReportData,
  formatAdminReportWhatsAppText,
  normalizePeriodMode,
  resolveAdminReportScope,
  resolveDefaultAreaForAdmin,
  sanitizeReportBullets,
  validateReportDate,
  validateWaGroupInviteUrl
} from "./utils/admin-report-builder.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const IS_PROD = process.env.NODE_ENV === "production";
const DEFAULT_DEV_JWT_SECRET = "lp_enterprise_jwt_secret_2026_ams2_bsi";
const KNOWN_INSECURE_JWT_SECRETS = new Set([
  "lp_enterprise_jwt_secret_2026_ams2_bsi",
  "4f8b9e1a3c7d5f2e6a0b8c4d2e9f1a3b5c7e9d0f2a4b6c8d1e3f5a7b9c0d2e4f",
  "lp_production_jwt_secret_min32chars_key_2026_enterprise",
  "secret",
  "changeme",
  "12345678901234567890123456789012"
]);

if (
  IS_PROD &&
  (!process.env.JWT_SECRET ||
    String(process.env.JWT_SECRET).trim().length < 32 ||
    KNOWN_INSECURE_JWT_SECRETS.has(String(process.env.JWT_SECRET).trim()))
) {
  console.error(
    "[FATAL] Production startup aborted: JWT_SECRET wajib dikonfigurasi secara aman (minimal 32 karakter dan tidak boleh menggunakan nilai contoh/fallback repo)."
  );
  process.exit(1);
}

const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_DEV_JWT_SECRET;

const ROLE_LABEL = {
  super_admin: "Super Admin",
  admin_ops: "Admin Operasional",
  admin_branch: "Admin Cabang/Mitra",
  sales_manager: "Sales Manager",
  marketing: "Marketing"
};

const app = express();
app.set("trust proxy", 1);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1, fields: 24, fieldSize: 64 * 1024, parts: 26 } });

app.use(cors({ origin: IS_PROD ? false : true, credentials: true, exposedHeaders: ["X-Document-Version", "X-Document-SHA256", "Content-Disposition"] }));
app.use("/api/auth", express.json({ limit: "8kb" }));
app.use("/api/public/leads", express.json({ limit: "8kb" }));
app.use(express.json({ limit: "128kb" }));
app.use(cookieParser());

const LANDING_DIST = path.resolve(__dirname, "../../landing/dist");
const isPublicSurface = (req) => req.headers["x-lp-surface"] === "public-landing";

// Security Headers (Enterprise Financial Standard)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!isPublicSurface(req) || req.path.toLowerCase().startsWith("/api")) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  }
  next();
});

const MAX_PAGE_SIZE = 200;

function parseBoundedPage(raw) {
  const n = Number.parseInt(String(raw ?? "1"), 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function parseBoundedPageSize(raw, defaultSize = 10, maxSize = MAX_PAGE_SIZE) {
  const n = Number.parseInt(String(raw ?? defaultSize), 10);
  if (!Number.isFinite(n) || n < 1) return defaultSize;
  return Math.min(maxSize, n);
}

function nextApplicationNo(store, ym) {
  // Audit log di memori dipangkas; nomor yang dipensiunkan harus tetap dicadangkan.
  const reserved = (store.meta.purged_application_numbers || []).map((app_no) => ({ app_no }));
  return nextUniqueDocNo([...store.applications, ...reserved], "app_no", "APP", ym);
}

function nextUniqueDocNo(items, field, prefix, ym = yearMonthWibCompact()) {
  const list = Array.isArray(items) ? items : [];
  const used = new Set();
  let maxSeq = list.length;
  for (const entry of list) {
    if (!entry) continue;
    const val = String(entry[field] || "");
    if (!val) continue;
    used.add(val);
    const m = val.match(/-(\d+)$/);
    if (m) {
      const parsed = Number.parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
    }
  }
  let candidateNum = Math.max(list.length + 1, maxSeq + 1);
  while (used.has(`${prefix}-${ym}-${String(candidateNum).padStart(4, "0")}`)) {
    candidateNum += 1;
  }
  return `${prefix}-${ym}-${String(candidateNum).padStart(4, "0")}`;
}

// Public Surface Guard (Seam #1: isolates layananpensiunan.id from internal CRM & /api/*)
app.use((req, res, next) => {
  if (!isPublicSurface(req)) return next();
  const lowerPath = req.path.toLowerCase();
  if (lowerPath === "/api/public/leads" && req.method === "POST") return next();
  if (lowerPath === "/api/public/config" && ["GET", "HEAD"].includes(req.method)) return next();
  if (lowerPath.startsWith("/api")) {
    return res.status(404).json({ detail: "Endpoint tidak ditemukan." });
  }
  if (!["GET", "HEAD"].includes(req.method)) {
    return res.status(405).end();
  }
  next();
});

app.get("/api/public/config", (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const turnstile_site_key = String(
    process.env.TURNSTILE_SITE_KEY || process.env.VITE_TURNSTILE_SITE_KEY || ""
  ).trim();
  const rawRef = typeof req.query?.ref === "string" ? req.query.ref : "";
  const cleanRef = sanitizeReferralCode(rawRef);
  let referral = null;
  if (cleanRef) {
    const owner = findActiveReferralOwner(getStore(), cleanRef);
    if (owner) {
      referral = {
        code: resolveUserReferralCode(owner),
        advisor_name: owner.name,
        role_label: owner.role === "sales_manager" ? "Sales Manager" : "Konsultan Pembiayaan",
        branch: normalizeBranch(owner.branch) || "PUSAT JAKARTA"
      };
    }
  }
  return res.status(200).json({
    turnstile_site_key,
    pdp_consent_version: DEFAULT_PDP_CONSENT_VERSION,
    ...(referral ? { referral } : {})
  });
});

app.use("/api/public/leads", createPublicLeadsRouter());

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isAllowedCsrfOrigin(req, rawOrigin) {
  try {
    const originUrl = new URL(String(rawOrigin));
    const targetHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (!targetHost) return false;
    if (originUrl.host.toLowerCase() === targetHost) return true;
    if (!IS_PROD) {
      const originHostname = originUrl.hostname.toLowerCase();
      const targetHostname = targetHost.split(":")[0].toLowerCase();
      const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
      if (localHosts.has(originHostname) && localHosts.has(targetHostname)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

// CSRF Protection Middleware for internal /api/* mutations (POST/PUT/PATCH/DELETE)
app.use((req, res, next) => {
  if (SAFE_HTTP_METHODS.has(req.method)) return next();
  const lowerPath = req.path.toLowerCase();
  if (!lowerPath.startsWith("/api") || lowerPath.startsWith("/api/public/") || isPublicSurface(req)) {
    return next();
  }
  const secFetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return res.status(403).json({
      error_code: "CSRF_CROSS_SITE_REJECTED",
      detail: "Permintaan lintas situs (cross-site) ditolak demi keamanan CSRF."
    });
  }
  const originHeader = req.headers.origin;
  if (originHeader !== undefined && !isAllowedCsrfOrigin(req, originHeader)) {
    return res.status(403).json({
      error_code: "CSRF_ORIGIN_MISMATCH",
      detail: "Origin permintaan tidak sesuai dengan host aplikasi (CSRF Protection)."
    });
  }
  const xRequestedWith = String(req.headers["x-requested-with"] || "").trim().toLowerCase();
  if (xRequestedWith !== "xmlhttprequest") {
    return res.status(403).json({
      error_code: "CSRF_HEADER_REQUIRED",
      detail: "Header keamanan X-Requested-With: XMLHttpRequest wajib disertakan pada permintaan mutasi."
    });
  }
  next();
});

function sanitizeUser(u) {
  if (!u) return null;
  const normBranch = normalizeBranch(u.branch || "PUSAT JAKARTA");
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    role_label: ROLE_LABEL[u.role] || u.role,
    branch: normBranch,
    domicile_city: formatCanonicalCity(u.domicile_city || "", normBranch),
    bank_scope: u.bank_scope || "all_bank",
    phone: u.phone || "",
    active: u.active !== false,
    must_change_password: u.must_change_password === true,
    capabilities: { web_restore: !IS_PROD, web_backup: !IS_PROD },
    referral_code: resolveUserReferralCode(u) || null,
    manager_id: u.manager_id || null,
    manager_name: u.manager_name || null
  };
}

function validateDomicileCityForBranch(rawDomicile, targetBranch, allowCrossBranch = false) {
  if (rawDomicile === undefined) return { ok: true, value: undefined };
  if (rawDomicile === null || rawDomicile === "") return { ok: true, value: "" };
  if (typeof rawDomicile !== "string" || rawDomicile.length > 80) {
    return { ok: false, error: "Kota domisili harus berupa teks maksimal 80 karakter." };
  }
  const clean = sanitizeCellValue(rawDomicile);
  if (!clean) return { ok: true, value: "" };

  const normTarget = normalizeBranch(targetBranch);
  if (!allowCrossBranch && normTarget && normTarget !== "PUSAT") {
    const impliedBranch = resolveBranchFromCityOrText(clean, "", "", "");
    if (impliedBranch && MASTER_BRANCHES.includes(impliedBranch) && impliedBranch !== normTarget) {
      return {
        ok: false,
        error: `Kota domisili '${clean}' berada di cakupan Cabang ${impliedBranch}, tidak sesuai dengan Cabang ${normTarget}.`
      };
    }
  }

  return {
    ok: true,
    value: formatCanonicalCity(clean, normTarget) || clean
  };
}

const MAX_SESSION_AGE_SECONDS = Math.max(
  60,
  Number.parseInt(String(process.env.MAX_SESSION_AGE_SECONDS || 7 * 24 * 3600), 10) || 7 * 24 * 3600
);

function issueSession(res, user, existingSidIat = null) {
  const nowSec = Math.floor(Date.now() / 1000);
  const sidIat = Number.isInteger(existingSidIat) && existingSidIat > 0 ? existingSidIat : nowSec;
  const token = jwt.sign(
    { sub: user.id, role: user.role, ver: user.auth_version || 0, sid_iat: sidIat },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "12h" }
  );
  res.cookie("lp_token", token, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: 12 * 3600 * 1000
  });
  return token;
}

function extractAuthToken(req) {
  let token = req.cookies?.lp_token;
  const authHeader = req.headers.authorization;
  if (!token && authHeader?.startsWith("Bearer ")) {
    token = authHeader.slice(7);
  }
  return token || null;
}

function getDecodedSession(req) {
  const store = getStore();
  const token = extractAuthToken(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (!decoded || typeof decoded !== "object") return null;
    const user = store.users.find((u) => u.id === decoded.sub && u.active !== false);
    if (!user || !Number.isInteger(decoded.ver) || decoded.ver !== (user.auth_version || 0)) {
      return null;
    }
    return { user, decoded };
  } catch {
    return null;
  }
}

function getAuthUser(req) {
  return getDecodedSession(req)?.user || null;
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ detail: "Sesi berakhir atau belum login." });
  req.user = user;
  if (user.must_change_password && !["/api/auth/me", "/api/auth/change-password"].includes(req.path.toLowerCase())) {
    return res.status(403).json({ error_code: "PASSWORD_CHANGE_REQUIRED", detail: "Perbarui kata sandi pribadi sebelum melanjutkan." });
  }
  next();
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const loginLimiter = new LoginLimiter({ accountLimit: IS_PROD ? 10 : 500, ipLimit: IS_PROD ? 100 : 5000 });
const forgotPasswordLimiter = new LoginLimiter({ accountLimit: IS_PROD ? 5 : 200, ipLimit: IS_PROD ? 30 : 2000 });
const changePasswordLimiter = new LoginLimiter({ accountLimit: IS_PROD ? 10 : 500, ipLimit: IS_PROD ? 50 : 2500 });

function reserveRateLimit(limiter, req, res, key) {
  const value = limiter.reserve(req.ip, key);
  if (value.allowed) return true;
  res.setHeader("Retry-After", String(value.retryAfter));
  res.status(429).json({ detail: "Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba kembali." });
  return false;
}
function reserveLogin(req, res, email) {
  return reserveRateLimit(loginLimiter, req, res, email);
}
function reserveForgotPassword(req, res, email) {
  return reserveRateLimit(forgotPasswordLimiter, req, res, "recovery:" + String(email || ""));
}
function reserveChangePassword(req, res, user) {
  return reserveRateLimit(changePasswordLimiter, req, res, "chg:" + String(user?.email || user?.id || ""));
}
function currentActor(req) {
  const actor = getAuthUser(req);
  if (!actor) { const error = new Error("Sesi berubah. Silakan masuk kembali."); error.status = 401; throw error; }
  req.user = actor;
  return actor;
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ detail: "Akses ditolak untuk peran Anda." });
    }
    next();
  };
}

// ============================================================================
// AUTHORIZATION & ACCESS CONTROL HELPERS (Role, Cabang, Bank Scope & Ownership)
// ============================================================================
function isGlobalBranchScope(user) {
  if (!user) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  const b = String(user.branch || "").trim().toUpperCase();
  return b === "ALL" || b === "ALL_BRANCH" || b === "ALL BANK";
}

function canAccessBranch(user, entityBranch) {
  if (!user) return false;
  if (isGlobalBranchScope(user)) return true;
  if (!entityBranch) return false;
  return normalizeBranch(entityBranch) === normalizeBranch(user.branch);
}

export function isBsiBankKey(bankKey) {
  const k = String(bankKey || "").trim().toLowerCase();
  return k === "bsi_prapen" || k === "bsi" || k.includes("bsi") || k.includes("syariah indonesia");
}

export function isBsiScopedUser(user) {
  if (!user) return false;
  const scope = String(user.bank_scope || "").trim().toLowerCase();
  return scope === "bsi_only" || scope === "bsi" || scope === "bsi_prapen";
}

// Aturan Owner: Admin Cabang All Bank dapat melihat seluruh bank (termasuk BSI),
// sedangkan akun khusus BSI (bank_scope === "bsi_only") tidak boleh mencampuri atau melihat bank lain.
function canAccessBank(user, bankKey) {
  if (!user) return false;
  if (isBsiScopedUser(user)) {
    return isBsiBankKey(bankKey);
  }
  return true;
}

export function canAccessUserScope(actor, target) {
  if (!actor || !target) return false;
  if (actor.role === "super_admin" || actor.role === "admin_ops") return true;
  if (isBsiScopedUser(actor) && !isBsiScopedUser(target)) return false;
  return true;
}

export function detectSafeDocumentType(buffer, originalFilename = "") {
  if (!buffer || buffer.length < 4) return null;
  const headStr = buffer.slice(0, 256).toString("utf8").toLowerCase();
  if (
    headStr.includes("<html") ||
    headStr.includes("<!doctype html") ||
    headStr.includes("<script") ||
    headStr.includes("<svg") ||
    headStr.includes("<?xml") ||
    headStr.includes("<iframe")
  ) {
    return null;
  }
  // PDF: %PDF- (0x25 0x50 0x44 0x46 0x2D)
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return { mime: "application/pdf", ext: "pdf" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  return null;
}

export function enforceDetectedExtension(rawFilename, fallbackBase, detectedExt) {
  const ext = String(detectedExt || "pdf").trim().toLowerCase().replace(/^\./, "");
  const safe = sanitizeSafeFilename(rawFilename, `${fallbackBase}.${ext}`);
  const withoutExt = safe.replace(/\.[a-z0-9]{1,8}$/i, "") || sanitizeSafeFilename(fallbackBase, "dokumen");
  return `${withoutExt}.${ext}`;
}

/**
 * Mengecek apakah seorang user marketing berada di bawah supervisi langsung Sales Manager `smUser`
 * pada cabang yang sama.
 */
function isMarketingInSmTeam(store, smUser, marketingId) {
  if (!store || !smUser || smUser.role !== "sales_manager" || !marketingId) return false;
  const mkt = store.users.find((u) => u.id === marketingId && u.role === "marketing");
  if (!mkt || !canAccessBranch(smUser, mkt.branch)) return false;
  if (mkt.manager_id === smUser.id) return true;
  if (mkt.manager_id && mkt.manager_id !== smUser.id) return false;
  const activeSmsInBranch = store.users.filter(
    (u) => u.role === "sales_manager" && u.active !== false && canAccessBranch(smUser, u.branch)
  );
  return activeSmsInBranch.length === 1 && activeSmsInBranch[0].id === smUser.id;
}

/**
 * Mengecek apakah sebuah entitas (lead/sim/app/claim) secara eksplisit dimiliki oleh Sales Manager LAIN.
 */
function isOwnedByAnotherSm(store, smUser, entitySalesManagerId, entityMarketingId) {
  if (!smUser || smUser.role !== "sales_manager") return false;
  if (entitySalesManagerId && entitySalesManagerId !== smUser.id) return true;
  if (entityMarketingId && store) {
    const mkt = store.users.find((u) => u.id === entityMarketingId);
    if (mkt && mkt.manager_id && mkt.manager_id !== smUser.id) return true;
  }
  return false;
}

/**
 * Mengecek apakah sebuah Lead berada dalam wewenang Sales Manager `smUser`.
 */
function isLeadInSmScope(store, smUser, lead) {
  if (!smUser || !lead || smUser.role !== "sales_manager") return false;
  if (!canAccessBranch(smUser, lead.branch) && lead.sales_manager_id !== smUser.id) return false;
  if (isOwnedByAnotherSm(store, smUser, lead.sales_manager_id, lead.assigned_to)) return false;
  if (lead.sales_manager_id === smUser.id) return true;
  if (lead.assigned_to && isMarketingInSmTeam(store, smUser, lead.assigned_to)) return true;
  return false;
}

/**
 * Helper sinkronisasi atribusi SM dari Marketing:
 * Memastikan setiap kali lead/sim/app/claim terhubung ke seorang Marketing,
 * atribut sales_manager_id dan sales_manager_name selalu sinkron dengan manager_id Marketing tersebut.
 */
function resolveSmForMarketing(store, marketingUser, fallbackSmId = null, fallbackSmName = null) {
  if (marketingUser && marketingUser.manager_id) {
    const mgr = store?.users?.find((u) => u.id === marketingUser.manager_id && u.role === "sales_manager");
    return {
      sales_manager_id: marketingUser.manager_id,
      sales_manager_name: mgr ? mgr.name : (marketingUser.manager_name || fallbackSmName || "")
    };
  }
  if (fallbackSmId) {
    const mgr = store?.users?.find((u) => u.id === fallbackSmId && u.role === "sales_manager");
    return {
      sales_manager_id: fallbackSmId,
      sales_manager_name: mgr ? mgr.name : (fallbackSmName || "")
    };
  }
  return { sales_manager_id: null, sales_manager_name: null };
}

function resolveAssignedMarketingUser(store, userId) {
  if (!userId || !store?.users) return null;
  return store.users.find((u) => u.id === userId && u.role === "marketing") || null;
}

function isDirectSmApplication(store, appItem) {
  if (!appItem) return false;
  if (appItem.owner_type === "sales_manager") return true;
  if (appItem.owner_type === "marketing") return false;
  if (!appItem.sales_manager_id) return false;
  if (!appItem.marketing_id) return true;
  if (appItem.marketing_id === appItem.sales_manager_id) return true;
  const mkt = store?.users?.find((u) => u.id === appItem.marketing_id);
  if (mkt && mkt.role === "sales_manager") return true;
  return false;
}

function isDirectSmClaim(store, claim) {
  if (!claim) return false;
  if (claim.owner_type === "sales_manager") return true;
  if (claim.owner_type === "marketing") return false;
  if (claim.application_id && store?.applications) {
    const appItem = store.applications.find((a) => a.id === claim.application_id);
    if (appItem && isDirectSmApplication(store, appItem)) return true;
  }
  if (!claim.sales_manager_id) return false;
  if (!claim.marketing_id || claim.marketing_id === claim.sales_manager_id) return true;
  const mkt = store?.users?.find((u) => u.id === claim.marketing_id);
  if (mkt && mkt.role === "sales_manager") return true;
  return false;
}

function canBsiUserAccessLead(user, lead, store = getStore()) {
  if (!isBsiScopedUser(user)) return true;
  if (!lead) return false;
  if (lead.bank_key && !isBsiBankKey(lead.bank_key)) return false;
  if (lead.assigned_to && lead.assigned_to !== user.id && store?.users) {
    const assignee = store.users.find((u) => u.id === lead.assigned_to);
    if (assignee && !isBsiScopedUser(assignee)) return false;
  }
  if (lead.sales_manager_id && lead.sales_manager_id !== user.id && store?.users) {
    const sm = store.users.find((u) => u.id === lead.sales_manager_id);
    if (sm && !isBsiScopedUser(sm)) return false;
  }
  if (store) {
    const leadApps = (store.applications || []).filter((a) => a.lead_id === lead.id);
    if (leadApps.length > 0 && !leadApps.some((a) => isBsiBankKey(a.bank_key || a.bank_name))) {
      return false;
    }
    const leadSims = (store.simulations || []).filter((s) => s.lead_id === lead.id);
    if (leadApps.length === 0 && leadSims.length > 0 && !leadSims.some((s) => isBsiBankKey(s.bank_key || s.result?.bank_key))) {
      return false;
    }
  }
  if (!lead.assigned_to && !isDirectSmOwnedLead(lead) && Number(lead.age || 0) > 70) {
    return false;
  }
  return true;
}

function canAccessLead(user, lead, store = getStore()) {
  if (!user || !lead) return false;
  if (!canBsiUserAccessLead(user, lead, store)) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  if (user.role === "admin_branch") {
    return canAccessBranch(user, lead.branch);
  }
  if (user.role === "sales_manager") {
    return isLeadInSmScope(store, user, lead);
  }
  return lead.assigned_to === user.id;
}

function canAccessSimulation(user, sim, store = getStore()) {
  if (!user || !sim) return false;
  const simBank = sim.bank_key || sim.result?.bank_key || sim.bank_name || "ams2";
  if (!canAccessBank(user, simBank)) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  if (user.role === "admin_branch") {
    return canAccessBranch(user, sim.branch);
  }
  if (user.role === "sales_manager") {
    if (!canAccessBranch(user, sim.branch)) return false;
    const simMktId = sim.marketing_id || sim.created_by;
    if (isOwnedByAnotherSm(store, user, sim.sales_manager_id, simMktId)) return false;
    if (sim.created_by === user.id || sim.sales_manager_id === user.id) return true;
    if (simMktId && isMarketingInSmTeam(store, user, simMktId)) return true;
    if (sim.lead_id && store) {
      const lead = store.leads.find((l) => l.id === sim.lead_id);
      if (lead && isLeadInSmScope(store, user, lead)) return true;
    }
    return false;
  }
  if (sim.created_by === user.id || sim.marketing_id === user.id) return true;
  if (sim.lead_id && store) {
    const lead = store.leads.find((l) => l.id === sim.lead_id);
    if (lead && lead.assigned_to === user.id) return true;
  }
  return false;
}

function canAccessApplication(user, appItem, store = getStore()) {
  if (!user || !appItem) return false;
  const appBank = appItem.bank_key || appItem.bank_name || "ams2";
  if (!canAccessBank(user, appBank)) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  if (user.role === "admin_branch") {
    return canAccessBranch(user, appItem.branch);
  }
  if (user.role === "sales_manager") {
    if (!canAccessBranch(user, appItem.branch)) return false;
    if (isOwnedByAnotherSm(store, user, appItem.sales_manager_id, appItem.marketing_id)) return false;
    if (appItem.sales_manager_id === user.id) return true;
    if (appItem.marketing_id && isMarketingInSmTeam(store, user, appItem.marketing_id)) return true;
    if (appItem.lead_id && store) {
      const lead = store.leads.find((l) => l.id === appItem.lead_id);
      if (lead && isLeadInSmScope(store, user, lead)) return true;
    }
    return false;
  }
  return !isDirectSmApplication(store, appItem) && appItem.marketing_id === user.id;
}

function canAccessClaim(user, claim, store = getStore()) {
  if (!user || !claim) return false;
  const claimBank =
    claim.bank_key ||
    (String(claim.bank_name || "").toLowerCase().includes("bsi") ? "bsi_prapen" : "ams2");
  if (!canAccessBank(user, claimBank)) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  if (user.role === "admin_branch") {
    return canAccessBranch(user, claim.branch);
  }
  if (user.role === "sales_manager") {
    if (!canAccessBranch(user, claim.branch)) return false;
    if (isOwnedByAnotherSm(store, user, claim.sales_manager_id, claim.marketing_id)) return false;
    if (claim.sales_manager_id === user.id) return true;
    if (claim.marketing_id && isMarketingInSmTeam(store, user, claim.marketing_id)) return true;
    if (claim.application_id && store) {
      const appItem = store.applications.find((a) => a.id === claim.application_id);
      if (appItem && canAccessApplication(user, appItem, store)) return true;
    }
    return false;
  }
  return !isDirectSmClaim(store, claim) && claim.marketing_id === user.id;
}

function canAccessImportBatch(user, imp) {
  if (!user || !imp) return false;
  if (user.role === "super_admin" || user.role === "admin_ops") return true;
  if (user.role === "admin_branch") {
    if (imp.branch) return canAccessBranch(user, imp.branch);
    if (imp.branch_breakdown && typeof imp.branch_breakdown === "object") {
      return Object.keys(imp.branch_breakdown).some((br) => canAccessBranch(user, br));
    }
    return imp.user_name === user.name;
  }
  if (user.role === "sales_manager") {
    return (
      imp.uploaded_by_id === user.id ||
      imp.target_manager_id === user.id ||
      imp.user_name === user.name
    );
  }
  return false;
}

function validateNonNegativeFields(body, fieldNames) {
  if (!body || typeof body !== "object") return null;
  for (const key of fieldNames) {
    if (body[key] !== undefined && body[key] !== null && String(body[key]).trim() !== "") {
      const val = Number(body[key]);
      if (!Number.isFinite(val) || val < 0) {
        return `Nilai parameter '${key}' tidak valid atau bernilai negatif.`;
      }
    }
  }
  return null;
}

const MAX_TEXT_NOTE_LENGTH = 2000;

function validateTextLengthLimit(obj, fieldNames = ["note", "notes", "reason", "admin_notes"], maxLen = MAX_TEXT_NOTE_LENGTH) {
  if (!obj || typeof obj !== "object") return null;
  for (const key of fieldNames) {
    const val = obj[key];
    if (val !== undefined && val !== null && String(val).length > maxLen) {
      return `Panjang teks '${key}' maksimal ${maxLen.toLocaleString("id-ID")} karakter.`;
    }
  }
  return null;
}

function scopeLeads(store, user) {
  return store.leads.filter((l) => canAccessLead(user, l, store));
}

function isClaimAmountFixed(claim) {
  if (!claim) return false;
  if (claim.amount_fixed === true) return true;
  if (claim.amount_fixed === false) return false;
  return ["APPROVED", "PAID"].includes(claim.status) && Number(claim.amount) > 0;
}

function serializeClaimForUser(claim, user, store = getStore()) {
  if (!claim) return null;
  const fixed = isClaimAmountFixed(claim);
  const directSm = isDirectSmClaim(store, claim);
  const isSuperOrOps = Boolean(user && ["super_admin", "admin_ops"].includes(user.role));
  if (isSuperOrOps) {
    return {
      ...claim,
      owner_type: directSm ? "sales_manager" : "marketing",
      amount_fixed: fixed
    };
  }
  return {
    ...claim,
    owner_type: directSm ? "sales_manager" : "marketing",
    amount: fixed ? claim.amount : null,
    amount_fixed: fixed
  };
}

function serializeApplicationForUser(appItem, claimSummary = null, store = getStore(), user = null) {
  if (!appItem) return null;
  const directSm = isDirectSmApplication(store, appItem);
  const { prior_booking, ...publicApp } = appItem;
  const caps = correctionCapabilities(store, appItem);
  // Non-pusat hanya melihat can_reopen untuk aplikasi ditolak; pusat melihat semua capability.
  const isCentralUser = CORRECTION_ROLES.includes(user?.role);
  const capabilities = isCentralUser
    ? caps
    : { correction_state: caps.correction_state, can_reopen: caps.can_reopen };
  const normalizedPending =
    directSm && appItem.pending && appItem.pending.party === "marketing"
      ? { ...appItem.pending, party: "sales_manager" }
      : appItem.pending;
  const lead = appItem.lead_id && store?.leads
    ? store.leads.find((l) => l.id === appItem.lead_id)
    : null;
  const leadSnapshot = lead
    ? {
        id: lead.id,
        name: lead.name || appItem.lead_name || "",
        phone: lead.phone || "",
        mobile_phone: lead.mobile_phone || lead.phone || "",
        telephone: lead.telephone || "",
        city: lead.city || "",
        nopen: lead.nopen || "",
        nip: lead.nip || "",
        birth_date: lead.birth_date || "",
        age: Number(lead.age) || 0,
        pension_salary: Number(lead.pension_salary) || 0,
        status: lead.status || "",
        notes: lead.notes || ""
      }
    : null;
  return {
    ...publicApp,
    ...capabilities,
    is_cancelled: isCancelledApp(appItem),
    is_rejected: isRejectedApp(appItem),
    is_booking_live: isBookingLiveApp(appItem),
    is_draft: isDraftApp(appItem),
    draft_notes: appItem.draft_notes || "",
    owner_type: directSm ? "sales_manager" : "marketing",
    pending: normalizedPending,
    lead_snapshot: leadSnapshot,
    claim: claimSummary
  };
}

// ============================================================================
// 1. AUTHENTICATION & QUICK ROLE SWITCHER
// ============================================================================
app.post("/api/auth/login", asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!reserveLogin(req, res, email)) return;
  if (typeof email !== "string" || !email.trim() || email.length > 254 || typeof password !== "string" || Buffer.byteLength(password, "utf8") > 256) {
    return res.status(401).json({ detail: "Email atau kata sandi tidak valid." });
  }
  const user = getStore().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  const oldHash = user?.password_hash;
  const oldVersion = user?.auth_version || 0;
  const dummy = "scrypt$131072$8$1$" + "00".repeat(16) + "$" + "00".repeat(64);
  const result = await verifyPassword(password, user?.active !== false && user ? oldHash : dummy);
  if (!user || user.active === false || !result.valid) {
    if (user && result.needsRehash) await verifyPassword(password, dummy);
    return res.status(401).json({ detail: "Email atau kata sandi tidak valid." });
  }
  if (IS_PROD && isDefaultPassword(password)) return res.status(403).json({ error_code: "PASSWORD_RESET_REQUIRED", detail: "Akun memerlukan kata sandi pribadi. Hubungi administrator untuk pengaturan ulang." });
  const replacement = result.needsRehash ? await hashPassword(password) : null;
  const current = getStore().users.find((u) => u.id === user.id && u.active !== false);
  if (!current || current.password_hash !== oldHash || (current.auth_version || 0) !== oldVersion) return res.status(401).json({ detail: "Akun berubah saat masuk. Silakan coba kembali." });
  withTransaction(() => {
    if (replacement) current.password_hash = replacement;
    if (IS_PROD && password.length < 12) current.must_change_password = true;
    addAuditLog(current, "login", "auth", `Login berhasil (${ROLE_LABEL[current.role]})`, req.ip);
  });
  const token = issueSession(res, current);
  res.json({ user: sanitizeUser(current), access_token: token });
}));

app.post("/api/auth/quick-role", (req, res) => {
  // Nonaktifkan secara mutlak pada mode produksi atau jika dinonaktifkan via env.
  // Header, query demo, hostname, dan status PWA tidak boleh memberikan kewenangan.
  if (IS_PROD || process.env.DISABLE_QUICK_ROLE === "true") {
    return res.status(403).json({
      detail: "Fitur beralih peran cepat (Quick Role) dinonaktifkan pada lingkungan produksi."
    });
  }

  const currentUser = getAuthUser(req);
  if (!currentUser) {
    return res.status(401).json({ detail: "Autentikasi diperlukan." });
  }

  const { role } = req.body || {};
  if (!role || !ROLE_LABEL[role]) {
    return res.status(400).json({ detail: "Peran tidak valid." });
  }
  const store = getStore();
  const user = store.users.find((u) => u.role === role && u.active !== false);
  if (!user) {
    return res.status(404).json({ detail: "Pengguna untuk peran tersebut tidak ditemukan." });
  }
  const token = issueSession(res, user);
  addAuditLog(user, "switch_role", "auth", `Beralih peran cepat ke ${ROLE_LABEL[user.role]} (${user.name})`, req.ip);
  res.json({ user: sanitizeUser(user), access_token: token });
});

app.post("/api/auth/logout", (req, res) => {
  const user = getAuthUser(req);
  if (user) withTransaction(() => {
    user.auth_version = (user.auth_version || 0) + 1;
    addAuditLog(user, "logout", "auth", "Logout dari aplikasi", req.ip);
  });
  res.clearCookie("lp_token");
  res.json({ ok: true });
});

app.post("/api/auth/refresh", (req, res) => {
  const session = getDecodedSession(req);
  if (!session) return res.status(401).json({ detail: "Sesi tidak ditemukan" });
  const { user, decoded } = session;
  const sidIat = Number.isInteger(decoded.sid_iat)
    ? decoded.sid_iat
    : (Number.isInteger(decoded.iat) ? decoded.iat : Math.floor(Date.now() / 1000));
  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec - sidIat >= MAX_SESSION_AGE_SECONDS) {
    res.clearCookie("lp_token");
    return res.status(401).json({
      error_code: "SESSION_MAX_AGE_EXCEEDED",
      detail: "Masa berlaku sesi maksimum telah habis. Silakan login kembali."
    });
  }
  const token = issueSession(res, user, sidIat);
  res.json({ user: sanitizeUser(user), access_token: token });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json(sanitizeUser(req.user));
});

app.patch("/api/auth/domicile", requireAuth, (req, res) => {
  const actor = currentActor(req);
  const rawCity = req.body?.domicile_city;
  if (rawCity === undefined) {
    return res.status(400).json({ detail: "Field 'domicile_city' wajib disertakan." });
  }
  const check = validateDomicileCityForBranch(rawCity, actor.branch, isGlobalBranchScope(actor));
  if (!check.ok) {
    return res.status(400).json({ detail: check.error });
  }
  withTransaction(() => {
    actor.domicile_city = check.value || "";
    addAuditLog(
      actor,
      "update_domicile_city",
      actor.email,
      `Memperbarui kota domisili menjadi '${actor.domicile_city || "Semua Kota Cabang"}' (${normalizeBranch(actor.branch)})`,
      req.ip
    );
  });
  res.json({ ok: true, user: sanitizeUser(actor) });
});

app.post("/api/auth/change-password", requireAuth, asyncHandler(async (req, res) => {
  if (!reserveChangePassword(req, res, req.user)) return;
  const { current_password, new_password } = req.body || {};
  const problem = passwordProblem(new_password, IS_PROD);
  if (problem) return res.status(400).json({ detail: problem });
  const oldHash = req.user.password_hash;
  if (!(await verifyPassword(current_password, oldHash)).valid) return res.status(400).json({ detail: "Kata sandi saat ini tidak sesuai." });
  if (current_password === new_password) return res.status(400).json({ detail: "Kata sandi baru harus berbeda dari kata sandi saat ini." });
  const encoded = await hashPassword(new_password);
  const actor = currentActor(req);
  if (actor.password_hash !== oldHash) return res.status(409).json({ detail: "Kata sandi sudah berubah. Silakan ulangi." });
  withTransaction(() => {
    actor.password_hash = encoded;
    actor.auth_version = (actor.auth_version || 0) + 1;
    actor.must_change_password = false;
    addAuditLog(actor, "change_password", "user", "Memperbarui kata sandi akun", req.ip);
  });
  const token = issueSession(res, actor);
  res.json({ ok: true, user: sanitizeUser(actor), access_token: token });
}));

app.post("/api/auth/forgot-password", (req, res) => {
  if (!reserveForgotPassword(req, res, req.body?.email)) return;
  if (typeof req.body?.email !== "string" || !req.body.email.trim()) return res.status(400).json({ detail: "Email wajib diisi." });
  res.json({ delivery: "administrator", message: "Hubungi administrator untuk pengaturan ulang kata sandi. Siapkan email akun Anda untuk verifikasi identitas." });
});
app.post("/api/auth/reset-password", (req, res) => {
  res.status(400).json({ detail: "Pengaturan ulang kata sandi dibantu administrator. Hubungi administrator akun Anda." });
});

// ============================================================================
// 2. DASHBOARD (ROLE-SCOPED)
// ============================================================================
app.get("/api/dashboard", requireAuth, (req, res) => {
  const store = getStore();
  const visibleLeads = scopeLeads(store, req.user);
  const by_status = { baru: 0, tertarik: 0, follow_up: 0, proses: 0, berhasil: 0, gagal: 0 };
  for (const l of visibleLeads) {
    by_status[l.status] = (by_status[l.status] || 0) + 1;
  }

  const todayIso = todayWibIso();
  const allVisibleApps = store.applications.filter((a) => canAccessApplication(req.user, a, store));
  const activeApps = allVisibleApps.filter((a) => !isCancelledApp(a) && !isRejectedApp(a));
  const visibleApps = activeApps.filter((a) => !isDraftApp(a));
  const draftAppsCount = activeApps.length - visibleApps.length;
  const visibleClaims = store.claims.filter((c) => canAccessClaim(req.user, c, store));
  const allVisibleSimulations = store.simulations.filter((s) => canAccessSimulation(req.user, s, store));
  const visibleSimulations = allVisibleSimulations.filter((s) => s.status !== "draft");
  const draftSimulationsCount = allVisibleSimulations.filter((s) => s.status === "draft").length;

  const isCentral = req.user.role === "super_admin" || req.user.role === "admin_ops";

  const metrics = buildDashboardMetrics({
    applications: allVisibleApps,
    claims: visibleClaims,
    leads: visibleLeads,
    asOf: todayIso,
    role: req.user.role,
    isCentral
  });

  if (req.user.role === "marketing") {
    const today_leads = visibleLeads.filter((l) => !l.follow_up_date || l.follow_up_date <= todayIso);
    const recent_activity = [];
    for (const l of visibleLeads) {
      for (const a of l.activities || []) {
        recent_activity.push({ ...a, lead_name: l.name });
      }
    }
    recent_activity.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

    return res.json({
      ...metrics,
      team_summary: null,
      marketing_leaderboard: [],
      marketing_stats: [],
      total_simulations: visibleSimulations.length,
      total_leads: visibleLeads.length,
      by_status,
      draft_simulations_count: draftSimulationsCount,
      draft_applications_count: draftAppsCount,
      referral_code: resolveUserReferralCode(req.user) || null,
      follow_up_today: today_leads.length,
      today_leads: today_leads.slice(0, 8).map(serializeLeadForResponse),
      recent_activity: recent_activity.slice(0, 8)
    });
  }

  // Peringkat sepanjang waktu, hanya untuk marketing aktif dalam cakupan pemohon.
  const TOP_BOOKING_VOLUME = 200_000_000;
  const PRODUCTIVE_SIMULATIONS = 3;
  const EVALUATION_LEADS = 5;
  const marketers = store.users.filter((u) => {
    if (u.role !== "marketing" || u.active === false) return false;
    if (!canAccessUserScope(req.user, u)) return false;
    if (isCentral) return true;
    if (req.user.role === "admin_branch") {
      return canAccessBranch(req.user, u.branch);
    }
    if (req.user.role === "sales_manager") {
      return isMarketingInSmTeam(store, req.user, u.id);
    }
    return false;
  });

  const marketing_leaderboard = marketers.map((m) => {
    const mLeads = visibleLeads.filter((l) => l.assigned_to === m.id);
    const mSims = visibleSimulations.filter((s) => (s.marketing_id || s.created_by) === m.id);
    const mApps = visibleApps.filter((a) => a.marketing_id === m.id && !isDirectSmApplication(store, a));
    const mBookingApps = mApps.filter(isBookingLiveApp);
    const mBookingVolume = mBookingApps.reduce((acc, a) => acc + (Number(a.plafond) || 0), 0);
    const mPaidClaims = visibleClaims.filter((c) => c.marketing_id === m.id && c.status === "PAID");
    const mPaidIncentives = mPaidClaims.reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
    const aktivitas_7h = countRecentActivities(mLeads, todayIso);
    const bookedLeadIds = new Set(mBookingApps.map((a) => a.lead_id).filter(Boolean));
    const converted = mLeads.filter((l) => bookedLeadIds.has(l.id)).length;
    const convRate = mLeads.length > 0 ? Math.round((converted / mLeads.length) * 100) : 0;

    let statusLabel = "Dalam Pipeline";
    let statusTone = "slate";
    if (mBookingVolume >= TOP_BOOKING_VOLUME) {
      statusLabel = "Top Performer";
      statusTone = "emerald";
    } else if (mBookingVolume > 0 || mSims.length >= PRODUCTIVE_SIMULATIONS) {
      statusLabel = "Aktif & Produktif";
      statusTone = "royal";
    } else if (mLeads.length >= EVALUATION_LEADS && mApps.length === 0) {
      statusLabel = "Perlu Evaluasi";
      statusTone = "amber";
    }

    const mgrObj = m.manager_id ? store.users.find((u) => u.id === m.manager_id) : null;

    return {
      id: m.id,
      name: m.name,
      branch: normalizeBranch(m.branch),
      manager_id: m.manager_id || null,
      manager_name: mgrObj ? mgrObj.name : (m.manager_name || null),
      assigned: mLeads.length,
      berhasil: converted,
      simulasi: mSims.length,
      pipeline: mApps.length - mBookingApps.length,
      booking_count: mBookingApps.length,
      booking_volume: mBookingVolume,
      paid_incentives: mPaidIncentives,
      conversion_rate: convRate,
      aktivitas_7h,
      status_label: statusLabel,
      status_tone: statusTone
    };
  }).sort((a, b) => b.booking_volume - a.booking_volume || b.conversion_rate - a.conversion_rate);

  // Scoped recent imports & recent activity
  const recent_imports = (store.imports || []).filter((imp) => canAccessImportBatch(req.user, imp)).slice(0, 5);
  let recent_activity = [];
  if (isCentral) {
    recent_activity = (store.audit_logs || []).slice(0, 8);
  } else {
    for (const l of visibleLeads) {
      for (const act of l.activities || []) {
        recent_activity.push({
          id: act.id,
          action: act.type || "follow_up",
          detail: `${l.name}: ${act.notes || act.note || "-"}`,
          user_name: act.user_name || act.created_by || l.assigned_name || req.user.name,
          created_at: act.created_at
        });
      }
    }
    recent_activity.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    recent_activity = recent_activity.slice(0, 8);
  }

  const branchSms = store.users.filter(
    (u) => u.role === "sales_manager" && u.active !== false && canAccessBranch(req.user, u.branch) && canAccessUserScope(req.user, u)
  );
  const directSmApps = visibleApps.filter((a) => isDirectSmApplication(store, a));
  const directSmBookings = directSmApps.filter(isBookingLiveApp);

  res.json({
    total_leads: visibleLeads.length,
    unassigned: visibleLeads.filter((l) => !l.assigned_to && !isDirectSmOwnedLead(l)).length,
    by_status,
    total_simulations: visibleSimulations.length,
    draft_simulations_count: draftSimulationsCount,
    draft_applications_count: draftAppsCount,
    referral_code: resolveUserReferralCode(req.user) || null,
    ...metrics,
    team_summary: {
      role: req.user.role,
      manager_id: req.user.role === "sales_manager" ? req.user.id : null,
      manager_name: req.user.role === "sales_manager" ? req.user.name : null,
      branch: normalizeBranch(req.user.branch),
      team_size: marketers.length,
      marketing_count: marketers.length,
      active_marketers: marketers.filter((m) => m.active !== false).length,
      branch_sm_count: branchSms.length,
      sm_queue_leads: visibleLeads.filter(
        (l) =>
          !l.assigned_to &&
          !isDirectSmOwnedLead(l) &&
          (req.user.role !== "sales_manager" || l.sales_manager_id === req.user.id)
      ).length,
      direct_sm_leads_count: visibleLeads.filter(
        (l) => isDirectSmOwnedLead(l) && (req.user.role !== "sales_manager" || l.sales_manager_id === req.user.id)
      ).length,
      direct_sm_apps_count: directSmApps.length,
      direct_sm_booking_count: directSmBookings.length,
      direct_sm_booking_volume: directSmBookings.reduce((acc, a) => acc + (Number(a.plafond) || 0), 0)
    },
    marketing_leaderboard,
    marketing_stats: marketing_leaderboard,
    recent_imports,
    recent_activity
  });
});

// ============================================================================
// 3. BANKS & DYNAMIC PARTNER PARAMETERS (EDITABLE BY ROLE)
// ============================================================================
// Read-only pension validation: central admins only, flag OFF by default, unavailable in production.
app.use("/api/bsi-pensiun", requireAuth, requireRoles("super_admin", "admin_ops"), createPensionPreviewRouter());
app.get("/api/banks", requireAuth, (req, res) => {
  const store = getStore();
  const p = store.partner_parameters;
  const order = ["ams2", "bsi_prapen", "bank_capital", "bank_mestika", "bank_mantap", "bank_mnc", "bank_bni"];
  const banks = order
    .filter((key) => canAccessBank(req.user, key))
    .map((key) => {
      const bni = key === "bank_bni" ? getBniFleksiConfig(p[key]) : null;
      const item = bni || p[key];
      const isLegacyBsiLabel =
        key === "bsi_prapen" &&
        (!item?.shortName || item.shortName === "BSI · Prapensiun");
      return {
        key,
        name: isLegacyBsiLabel ? "BSI · Prapen & Pensiun" : (item?.shortName || item?.name || key),
        full_name: isLegacyBsiLabel
          ? "BSI — Mitraguna Prapensiun & Pensiun Berkah"
          : (item?.name || key),
        engine: item?.engine || "partner_bank",
        supported: key === "bank_bni" ? bni?.active === true : item?.active !== false,
        description: isLegacyBsiLabel
          ? DEFAULT_PARTNER_PARAMETERS.bsi_prapen.description
          : (item?.description || "")
      };
    });
  res.json({ banks });
});

function summarizeBsiProductLimits(prod) {
  if (!prod || typeof prod !== "object") return null;
  const matSplit = splitMaturityAgeMonths(prod.loan?.maxMaturityAgeMonths ?? 892);
  const code = prod.productCode || prod.code;
  const label = prod.label || prod.productName || prod.shortName || code;
  return {
    productCode: code,
    code,
    productName: prod.productName || label,
    label,
    shortName: prod.shortName || label,
    policyVersion: prod.policyVersion || "v1",
    revision: prod.revision || 1,
    updatedAt: prod.updatedAt || null,
    updatedBy: prod.updatedBy || null,
    maxTenorMonths: prod.loan?.maxTenorMonths,
    maxMaturityAgeMonths: prod.loan?.maxMaturityAgeMonths,
    maxEndAgeYears: matSplit.years,
    maxEndAgeMonths: matSplit.months,
    minPlafondAbsolute: prod.loan?.minPlafondAbsolute,
    maxPlafondAbsolute: prod.loan?.maxPlafondAbsolute,
    bupAgeDefault: prod.activePhase?.bupAgeDefault ?? prod.loan?.bupAgeDefault,
    minEntryAgeNearest: prod.insurance?.minEntryAge ?? prod.loan?.minEntryAgeNearest,
    maxEntryAgeNearest: prod.insurance?.maxEntryAge ?? prod.loan?.maxEntryAgeNearest,
    minBankAgePensiunan: prod.loan?.minBankAgePensiunan,
    minBankAgeJanda: prod.loan?.minBankAgeJanda,
    loan: prod.loan,
    activePhase: prod.activePhase,
    retiredPhase: prod.retiredPhase,
    pricingTiers: prod.pricingTiers || prod.pricing?.tiers,
    atribusiAdjustments: prod.atribusiAdjustments || prod.pricing?.atribusiAdjustments,
    pricing: prod.pricing || {
      tiers: prod.pricingTiers,
      atribusiAdjustments: prod.atribusiAdjustments
    },
    insurance: {
      profileId: prod.insurance?.profileId,
      companyName: prod.insurance?.companyName,
      profileVersion: prod.insurance?.profileVersion,
      minEntryAge: prod.insurance?.minEntryAge,
      maxEntryAge: prod.insurance?.maxEntryAge,
      maxCoverageAge: prod.insurance?.maxCoverageAge,
      maxInsuranceYears: prod.insurance?.maxInsuranceYears,
      maxPolicyMonths: prod.insurance?.maxPolicyMonths,
      bufferDefaultMonths: prod.insurance?.bufferDefaultMonths ?? 0,
      maxUpAge70: prod.insurance?.maxUpAge70,
      maxUpAge75: prod.insurance?.maxUpAge75,
      maxSumAssured: prod.insurance?.maxSumAssured,
      monthMultipliers: prod.insurance?.monthMultipliers,
      decreasingRateTable: prod.insurance?.decreasingRateTable
    },
    fees: prod.fees
  };
}

function normalizeStrictBsiProductParam(rawCode) {
  const c = String(rawCode || "").trim().toUpperCase();
  return BSI_PRODUCT_CODES.includes(c) ? c : null;
}

function handleBsiProductParamMutation(req, res, store, targetPartner, rawProductCode, rawUpdates, reason, topLevelExpectedVersion) {
  const productCode = normalizeStrictBsiProductParam(rawProductCode);
  if (!productCode) {
    return res.status(400).json({
      error_code: "UNKNOWN_BSI_PRODUCT",
      detail: "Sub-produk BSI tidak valid. Gunakan PP3, PP10, atau PENSIUN."
    });
  }
  const currentProd = targetPartner?.products?.[productCode];
  if (!currentProd) {
    return res.status(404).json({
      error_code: "MISSING_BSI_PRODUCT_CONFIG",
      detail: `Konfigurasi produk BSI '${productCode}' tidak ditemukan.`
    });
  }

  const expectedPolicyVersion =
    topLevelExpectedVersion !== undefined
      ? topLevelExpectedVersion
      : rawUpdates?.expectedPolicyVersion;
  const actorLabel = `${req.user.name} (${req.user.role === "super_admin" ? "Super Admin" : "Admin Operasional"})`;
  const validation = validateAndApplyBsiProductUpdate(
    currentProd,
    productCode,
    { ...(rawUpdates || {}), expectedPolicyVersion },
    actorLabel
  );
  if (!validation.ok) {
    return res.status(validation.status || 400).json({
      error_code: validation.errorCode,
      detail: validation.detail
    });
  }

  if (req.user.role === "admin_ops") {
    const prop = withTransaction(() => {
      const createdProp = {
        id: `prop-${crypto.randomUUID()}`,
        partner_key: "bsi_prapen",
        product_key: productCode,
        partner_name: `${targetPartner.name} — ${currentProd.label || productCode}`,
        proposed_by_id: req.user.id,
        proposed_by_name: `${req.user.name} (Admin Operasional)`,
        created_at: new Date().toISOString(),
        status: "PENDING",
        reason: reason || `Usulan penyesuaian parameter BSI ${productCode}`,
        base_policy_version: currentProd.policyVersion,
        target_policy_version: validation.nextProduct.policyVersion,
        before_snapshot: validation.beforeSnapshot,
        after_snapshot: validation.afterSnapshot,
        changes: rawUpdates
      };
      store.parameter_proposals.unshift(createdProp);
      addAuditLog(
        req.user,
        "propose_param_change",
        `bsi_prapen:${productCode}`,
        `Mengusulkan perubahan parameter BSI ${productCode} (v${currentProd.policyVersion} -> v${validation.nextProduct.policyVersion})`,
        req.ip
      );
      if (store.audit_logs[0]) {
        store.audit_logs[0].partner_key = "bsi_prapen";
        store.audit_logs[0].product_key = productCode;
        store.audit_logs[0].policy_version = currentProd.policyVersion;
        store.audit_logs[0].before = validation.beforeSnapshot;
        store.audit_logs[0].after = validation.afterSnapshot;
      }
      return createdProp;
    });
    return res.status(202).json({
      mode: "proposed",
      product_code: productCode,
      message: `Usulan perubahan parameter BSI ${productCode} dikirim ke Super Admin untuk persetujuan (Dual Control).`,
      proposal: prop
    });
  }

  withTransaction(() => {
    targetPartner.products[productCode] = validation.nextProduct;
    store.partner_parameters.lastUpdated = new Date().toISOString();
    store.partner_parameters.updatedBy = `${req.user.name} (Super Admin)`;
    addAuditLog(
      req.user,
      "update_partner_params",
      `bsi_prapen:${productCode}`,
      `Memperbarui parameter BSI ${productCode} ke policyVersion ${validation.nextProduct.policyVersion}`,
      req.ip
    );
    if (store.audit_logs[0]) {
      store.audit_logs[0].partner_key = "bsi_prapen";
      store.audit_logs[0].product_key = productCode;
      store.audit_logs[0].policy_version = validation.nextProduct.policyVersion;
      store.audit_logs[0].before = validation.beforeSnapshot;
      store.audit_logs[0].after = validation.afterSnapshot;
    }
  });

  return res.json({
    mode: "applied",
    product_code: productCode,
    policy_version: validation.nextProduct.policyVersion,
    message: `Parameter BSI ${currentProd.label || productCode} berhasil diperbarui ke versi v${validation.nextProduct.policyVersion}.`,
    product: validation.nextProduct,
    partner: targetPartner
  });
}

app.get("/api/calc/limits", requireAuth, (req, res) => {
  const store = getStore();
  const p = store.partner_parameters || {};
  const limits = {};
  for (const [key, storedPartner] of Object.entries(p)) {
    const partner = key === "bank_bni" ? getBniFleksiConfig(storedPartner) : storedPartner;
    if (typeof partner === "object" && partner !== null && canAccessBank(req.user, key)) {
      if (key === "bsi_prapen" && partner.products) {
        const pp10Summary = summarizeBsiProductLimits(partner.products.PP10);
        const pp3Summary = summarizeBsiProductLimits(partner.products.PP3);
        const pensiunSummary = summarizeBsiProductLimits(partner.products.PENSIUN);
        limits[key] = {
          name: partner.name || key,
          schemaVersion: partner.schemaVersion || 2,
          maxTenorMonths: pp10Summary?.maxTenorMonths ?? 180,
          maxEndAgeYears: pp10Summary?.maxEndAgeYears ?? 74,
          maxEndAgeMonths: pp10Summary?.maxEndAgeMonths ?? 4,
          maxPlafondAbsolute: pp10Summary?.maxPlafondAbsolute ?? 800000000,
          products: {
            PP3: pp3Summary,
            PP10: pp10Summary,
            PENSIUN: pensiunSummary
          }
        };
      } else if (key === "bank_bni" && partner.engine === "bni_fleksi") {
        limits[key] = {
          name: partner.name || key,
          engine: partner.engine,
          policyVersion: partner.policyVersion,
          maxTenorMonths: partner.maxTenorMonths,
          maxEndAgeYears: partner.maxEndAgeYears,
          maxEndAgeMonths: partner.maxEndAgeMonths,
          maxPlafondAbsolute: partner.maxPlafondAbsolute,
          minEntryAgeYears: partner.minEntryAgeYears,
          maxEntryAgeYears: partner.maxEntryAgeYears,
          maxInstallmentRatio: partner.maxInstallmentRatio,
          dbrPresets: partner.dbrPresets || [90, 85, 80, 70],
          subsidyPermilCap: partner.subsidyPermilCap ?? 150,
          products: partner.products,
          insuranceSchemes: partner.insuranceSchemes
        };
      } else if (key === "bank_mestika") {
        const mstCfg = resolveMestikaConfig(partner);
        limits[key] = {
          name: mstCfg.name || key,
          shortName: mstCfg.shortName,
          engine: mstCfg.engine,
          policyVersion: mstCfg.policyVersion,
          interestRateAnnual: mstCfg.interestRateAnnual,
          interestRatePlusAnnual: mstCfg.interestRatePlusAnnual,
          interestMethod: mstCfg.interestMethod,
          regulerMaxAgeYears: mstCfg.regulerMaxAgeYears,
          maxEntryAgeYears: mstCfg.maxEntryAgeYears,
          maxEndAgeYears: mstCfg.maxEndAgeYears,
          maxEndAgeMonths: mstCfg.maxEndAgeMonths,
          maxTenorMonths: mstCfg.maxTenorMonths,
          maxPlafondAbsolute: mstCfg.maxPlafondAbsolute,
          maxInstallmentRatio: mstCfg.maxInstallmentRatio,
          pensionDeductionPercent: mstCfg.pensionDeductionPercent,
          disbursementCostPercent: mstCfg.disbursementCostPercent,
          provisionRatePercent: mstCfg.provisionRatePercent,
          retentionMultiplier: mstCfg.retentionMultiplier
        };
      } else {
        limits[key] = {
          name: partner.name || key,
          maxTenorMonths: partner.maxTenorMonths,
          maxEndAgeYears: partner.maxEndAgeYears,
          maxEndAgeMonths: partner.maxEndAgeMonths,
          maxPlafondAbsolute: partner.maxPlafondAbsolute,
          maxEntryAgeYears: partner.maxEntryAgeYears,
          maxInstallmentRatio: partner.maxInstallmentRatio,
          plafondRoundingStep: partner.plafondRoundingStep,
          tiers: (Array.isArray(partner.tiers) ? partner.tiers : []).map((t) => ({
            id: t.id,
            name: t.name,
            minAge: t.minAge,
            maxAge: t.maxAge,
            coopRateAnnual: t.coopRateAnnual,
            riskReserveRate: t.riskReserveRate
          }))
        };
      }
    }
  }
  res.json({ limits });
});

const ALLOWED_PARTNER_KEYS = new Set([
  "ams2",
  "bsi_prapen",
  "bank_capital",
  "bank_mestika",
  "bank_mantap",
  "bank_mnc",
  "bank_bni"
]);
const FORBIDDEN_PARAM_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const IMMUTABLE_PARTNER_KEYS = new Set(["id", "code", "type", "engine"]);
const PERCENT_RATE_KEYS = new Set([
  "bankRateAnnual",
  "maxInstallmentRatio",
  "proaqRate",
  "tataLaksanaMin",
  "tataLaksanaMax",
  "tataLaksanaDefault",
  "interestRateAnnual",
  "interestRatePlusAnnual",
  "costRatePraPercent",
  "costRatePensiunPercent",
  "provisionRatePercent",
  "insuranceRatePercent",
  "tataLaksanaRatePercent",
  "pensionDeductionPercent",
  "disbursementCostPercent"
]);

function hasForbiddenKeys(obj, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 8) return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => hasForbiddenKeys(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_PARAM_KEYS.has(key)) return true;
    const val = obj[key];
    if (val && typeof val === "object" && hasForbiddenKeys(val, depth + 1)) return true;
  }
  return false;
}

function sanitizeBniParamUpdates(updates) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return { ok: false, status: 400, detail: "Payload perubahan parameter BNI tidak valid." };
  }
  if (hasForbiddenKeys(updates)) {
    return {
      ok: false,
      status: 400,
      errorCode: "FORBIDDEN_PARAM_KEY",
      detail: "Properti parameter berbahaya tidak diizinkan."
    };
  }
  const allowedBniKeys = new Set(["maxInstallmentRatio", "subsidyPermilCap"]);
  const sanitized = {};
  for (const [k, v] of Object.entries(updates)) {
    if (FORBIDDEN_PARAM_KEYS.has(k)) {
      return {
        ok: false,
        status: 400,
        errorCode: "FORBIDDEN_PARAM_KEY",
        detail: "Properti parameter berbahaya tidak diizinkan."
      };
    }
    if (!allowedBniKeys.has(k)) {
      return {
        ok: false,
        status: 400,
        errorCode: "BNI_PARAM_MANAGED_BY_MATRIX",
        detail: `Parameter '${k}' pada BNI Fleksi dikunci mengikuti matriks workbook MKSA v4 Jul26. Field yang dapat diubah: maxInstallmentRatio, subsidyPermilCap.`
      };
    }
    const num = typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN;
    if (!Number.isFinite(num)) {
      return { ok: false, status: 400, detail: `Nilai '${k}' harus berupa angka valid.` };
    }
    if (k === "maxInstallmentRatio" && (num < 10 || num > 100)) {
      return { ok: false, status: 400, detail: "Batas DBR default BNI harus antara 10% s.d. 100%." };
    }
    if (k === "subsidyPermilCap" && (num < 0 || num > 500)) {
      return { ok: false, status: 400, detail: "Batas subsidi premi AJK BNI harus antara 0 permil s.d. 500 permil." };
    }
    sanitized[k] = num;
  }
  if (Object.keys(sanitized).length === 0) {
    return { ok: false, status: 400, detail: "Tidak ada parameter BNI yang diubah." };
  }
  return { ok: true, updates: sanitized };
}

function applyBniParamUpdates(partner, updates) {
  if (!Object.entries(updates).some(([key, value]) => partner[key] !== value)) return;
  Object.assign(partner, updates);
  partner.revision = (partner.revision ?? 1) + 1;
}

function createValidationHttpError(result) {
  const err = new Error(result?.detail || "Payload perubahan parameter tidak valid.");
  err.status = result?.status || 400;
  if (result?.errorCode) err.errorCode = result.errorCode;
  return err;
}

function validateAndApplyPartnerUpdate(partnerKey, target, rawUpdates, { apply = false } = {}) {
  const fail = (result) => {
    if (apply) throw createValidationHttpError(result);
    return result;
  };
  if (!ALLOWED_PARTNER_KEYS.has(partnerKey) || !target || typeof target !== "object") {
    return fail({ ok: false, status: 404, detail: `Mitra bank '${partnerKey}' tidak ditemukan.` });
  }
  if (!rawUpdates || typeof rawUpdates !== "object" || Array.isArray(rawUpdates)) {
    return fail({ ok: false, status: 400, detail: "Payload perubahan parameter tidak valid." });
  }
  if (hasForbiddenKeys(rawUpdates)) {
    return fail({ ok: false, status: 400, errorCode: "FORBIDDEN_PARAM_KEY", detail: "Properti parameter berbahaya tidak diizinkan." });
  }

  if (partnerKey === "bank_bni") {
    const bniChecked = sanitizeBniParamUpdates(rawUpdates);
    if (!bniChecked.ok) return fail(bniChecked);
    if (apply) {
      applyBniParamUpdates(target, bniChecked.updates);
    }
    return { ok: true, sanitizedUpdates: bniChecked.updates };
  }

  const schemaRef = DEFAULT_PARTNER_PARAMETERS[partnerKey];
  if (!schemaRef || typeof schemaRef !== "object") {
    return fail({ ok: false, status: 404, detail: `Skema mitra bank '${partnerKey}' tidak ditemukan.` });
  }

  const sanitized = {};
  for (const key of Object.keys(rawUpdates)) {
    if (FORBIDDEN_PARAM_KEYS.has(key)) {
      return { ok: false, status: 400, detail: "Properti parameter berbahaya tidak diizinkan." };
    }
    if (!Object.hasOwn(schemaRef, key)) {
      return { ok: false, status: 400, detail: `Properti parameter '${key}' tidak dikenali pada skema mitra '${partnerKey}'.` };
    }

    const val = rawUpdates[key];
    if (IMMUTABLE_PARTNER_KEYS.has(key)) {
      if (val !== target[key]) {
        return { ok: false, status: 400, detail: `Properti identitas '${key}' tidak dapat diubah.` };
      }
      continue;
    }

    if (key === "tiers") {
      if (!Array.isArray(val) || val.length < 1 || val.length > 20) {
        return { ok: false, status: 400, detail: "Parameter tiers harus berupa array berisi 1 hingga 20 kategori usia yang valid." };
      }
      const nextTiers = [];
      for (const item of val) {
        if (!item || typeof item !== "object" || Array.isArray(item) || hasForbiddenKeys(item)) {
          return { ok: false, status: 400, detail: "Setiap item pada tiers harus berupa objek kategori usia yang valid." };
        }
        const tierAllowedKeys = new Set(["id", "name", "minAge", "maxAge", "coopRateAnnual", "riskReserveRate"]);
        for (const tk of Object.keys(item)) {
          if (!tierAllowedKeys.has(tk)) {
            return { ok: false, status: 400, detail: `Properti tier '${tk}' tidak diizinkan.` };
          }
        }
        if (typeof item.id !== "string" || !item.id.trim() || item.id.trim().length > 64) {
          return { ok: false, status: 400, detail: "Setiap tier wajib memiliki id teks yang valid (maks 64 karakter)." };
        }
        if (typeof item.name !== "string" || !item.name.trim() || item.name.trim().length > 120) {
          return { ok: false, status: 400, detail: "Setiap tier wajib memiliki nama teks yang valid (maks 120 karakter)." };
        }
        for (const numField of ["minAge", "maxAge", "coopRateAnnual", "riskReserveRate"]) {
          const n = item[numField];
          if (typeof n !== "number" || !Number.isFinite(n) || n < 0) {
            return { ok: false, status: 400, detail: `Nilai tier '${numField}' harus berupa angka non-negatif yang valid.` };
          }
        }
        if (item.minAge > item.maxAge || item.maxAge > 100) {
          return { ok: false, status: 400, detail: "Rentang usia tier tidak valid (minAge <= maxAge <= 100)." };
        }
        if (item.coopRateAnnual > 100 || item.riskReserveRate > 100) {
          return { ok: false, status: 400, detail: "Persentase bunga/cadangan risiko tier harus berada antara 0% hingga 100%." };
        }
        nextTiers.push({
          id: item.id.trim(),
          name: item.name.trim(),
          minAge: item.minAge,
          maxAge: item.maxAge,
          coopRateAnnual: item.coopRateAnnual,
          riskReserveRate: item.riskReserveRate
        });
      }
      sanitized.tiers = nextTiers;
      continue;
    }

    const expectedType = typeof schemaRef[key];
    if (expectedType === "boolean") {
      if (typeof val !== "boolean") {
        return { ok: false, status: 400, detail: `Parameter '${key}' harus berupa boolean.` };
      }
      sanitized[key] = val;
    } else if (expectedType === "string") {
      if (typeof val !== "string" || !val.trim() || val.length > 500) {
        return { ok: false, status: 400, detail: `Parameter '${key}' harus berupa teks valid (1–500 karakter).` };
      }
      if (key === "interestMethod" && val !== "annuity" && val !== "flat") {
        return { ok: false, status: 400, detail: "Parameter 'interestMethod' harus bernilai 'annuity' atau 'flat'." };
      }
      sanitized[key] = val.trim();
    } else if (expectedType === "number") {
      if (typeof val !== "number" || !Number.isFinite(val) || val < 0) {
        return { ok: false, status: 400, detail: `Parameter '${key}' harus berupa angka non-negatif yang valid.` };
      }
      if (PERCENT_RATE_KEYS.has(key) && val > 100) {
        return { ok: false, status: 400, detail: `Parameter persentase '${key}' tidak boleh melebihi 100%.` };
      }
      if (key === "maxTenorMonths" && (val < 1 || val > 360)) {
        return { ok: false, status: 400, detail: "Parameter 'maxTenorMonths' harus berada antara 1 hingga 360 bulan." };
      }
      if ((key === "maxEntryAgeYears" || key === "maxEndAgeYears" || key === "regulerMaxAgeYears") && (val < 18 || val > 100)) {
        return { ok: false, status: 400, detail: `Parameter usia '${key}' harus berada antara 18 hingga 100 tahun.` };
      }
      if (key === "maxEndAgeMonths" && (val < 0 || val > 11)) {
        return { ok: false, status: 400, detail: "Parameter 'maxEndAgeMonths' harus berada antara 0 hingga 11 bulan." };
      }
      if (key === "maxPlafondAbsolute" && (val <= 0 || val > 10000000000)) {
        return { ok: false, status: 400, detail: "Parameter 'maxPlafondAbsolute' harus bernilai positif (maks Rp10 Miliar)." };
      }
      if (key === "retentionMultiplier" && val > 120) {
        return { ok: false, status: 400, detail: "Parameter 'retentionMultiplier' maksimal 120x." };
      }
      if (key === "maxGpMonths" && val > 120) {
        return { ok: false, status: 400, detail: "Parameter 'maxGpMonths' maksimal 120 bulan." };
      }
      sanitized[key] = val;
    }
  }

  if (partnerKey === "ams2") {
    const effMin = sanitized.tataLaksanaMin ?? target.tataLaksanaMin;
    const effMax = sanitized.tataLaksanaMax ?? target.tataLaksanaMax;
    if (effMin > effMax) {
      return { ok: false, status: 400, detail: "Parameter 'tataLaksanaMin' tidak boleh melebihi 'tataLaksanaMax'." };
    }
  }

  if (Object.keys(sanitized).length === 0) {
    return fail({ ok: false, status: 400, detail: "Tidak ada perubahan parameter yang valid untuk disimpan." });
  }

  if (partnerKey === "bank_mestika") {
    const normalizedBase = resolveMestikaConfig(target);
    if (apply) {
      Object.assign(target, normalizedBase);
    }
    sanitized.policyVersion = MESTIKA_POLICY_VERSION;
  }

  if (apply) {
    Object.assign(target, sanitized);
  }
  return { ok: true, sanitizedUpdates: sanitized };
}

function calcPartnersForUser(store, user) {
  const { bank_bni: storedBni, bank_mestika: storedMestika, ...partners } = store.partner_parameters;
  if (canAccessBank(user, "bank_mestika") && storedMestika) {
    partners.bank_mestika = resolveMestikaConfig(storedMestika);
  }
  if (canAccessBank(user, "bank_bni") && storedBni) partners.bank_bni = getBniFleksiConfig(storedBni) || storedBni;
  return partners;
}

app.get("/api/calc/params", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const store = getStore();
  const ams2 = store.partner_parameters.ams2;
  const storedBni = store.partner_parameters.bank_bni;
  const bniAccess = canAccessBank(req.user, "bank_bni");
  const tiers = Array.isArray(ams2.tiers) ? ams2.tiers : DEFAULT_PARTNER_PARAMETERS.ams2.tiers;
  res.json({
    formula_version: store.partner_parameters.version || "2.5.0-ENTERPRISE",
    last_updated: store.partner_parameters.lastUpdated,
    updated_by: store.partner_parameters.updatedBy,
    bank_rate_annual: ams2.bankRateAnnual,
    reject_age: ams2.maxEntryAgeYears,
    max_tenor: ams2.maxTenorMonths,
    max_plafond: ams2.maxPlafondAbsolute,
    max_ratio_pct: ams2.maxInstallmentRatio,
    proaq_pct: ams2.proaqRate,
    admin_fee: ams2.adminFee,
    tata_laksana_max_pct: ams2.tataLaksanaMax,
    retention_multiplier: ams2.retentionMultiplier,
    categories: tiers.map((t) => ({
      id: t.id,
      name: String(t.name || "").toUpperCase(),
      min_age: t.minAge,
      max_age: t.maxAge,
      coop_rate_annual: t.coopRateAnnual,
      risk_pct: t.riskReserveRate
    })),
    partners: calcPartnersForUser(store, req.user),
    bni_activation_available: bniAccess && req.user.role === "super_admin" && canActivateLegacyBniFleksi(storedBni),
    proposals: (store.parameter_proposals || []).filter((proposal) => bniAccess || proposal.partner_key !== "bank_bni")
  });
});

app.get("/api/calc/params/bsi_prapen/products/:productCode", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  if (!canAccessBank(req.user, "bsi_prapen")) {
    return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada mitra bank BSI." });
  }
  const productCode = normalizeStrictBsiProductParam(req.params.productCode);
  if (!productCode) {
    return res.status(400).json({
      error_code: "UNKNOWN_BSI_PRODUCT",
      detail: "Sub-produk BSI tidak valid. Gunakan PP3, PP10, atau PENSIUN."
    });
  }
  const store = getStore();
  const prod = store.partner_parameters?.bsi_prapen?.products?.[productCode];
  if (!prod) {
    return res.status(404).json({
      error_code: "MISSING_BSI_PRODUCT_CONFIG",
      detail: `Konfigurasi produk BSI '${productCode}' tidak ditemukan.`
    });
  }
  res.json({
    bank_key: "bsi_prapen",
    product_code: productCode,
    policy_version: prod.policyVersion || 1,
    product: prod
  });
});

app.put("/api/calc/params/bsi_prapen/products/:productCode", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  if (!canAccessBank(req.user, "bsi_prapen")) {
    return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada mitra bank BSI." });
  }
  const body = req.body || {};
  const textErr = validateTextLengthLimit(body, ["reason"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const updates = body.updates && typeof body.updates === "object" && !Array.isArray(body.updates)
    ? body.updates
    : body;
  const store = getStore();
  const target = store.partner_parameters?.bsi_prapen;
  return handleBsiProductParamMutation(
    req,
    res,
    store,
    target,
    req.params.productCode,
    updates,
    body.reason,
    body.expectedPolicyVersion
  );
});

app.post("/api/calc/params/bsi_prapen/products/:productCode/reset", requireAuth, requireRoles("super_admin"), (req, res) => {
  if (!canAccessBank(req.user, "bsi_prapen")) {
    return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada mitra bank BSI." });
  }
  const productCode = normalizeStrictBsiProductParam(req.params.productCode);
  if (!productCode) {
    return res.status(400).json({
      error_code: "UNKNOWN_BSI_PRODUCT",
      detail: "Sub-produk BSI tidak valid. Gunakan PP3, PP10, atau PENSIUN."
    });
  }
  const store = getStore();
  const bsi = store.partner_parameters?.bsi_prapen;
  const currentProd = bsi?.products?.[productCode];
  if (!currentProd) {
    return res.status(404).json({
      error_code: "MISSING_BSI_PRODUCT_CONFIG",
      detail: `Konfigurasi produk BSI '${productCode}' tidak ditemukan.`
    });
  }
  const defaultProd = createDefaultBsiProducts()[productCode];
  const beforeSnapshot = structuredClone(currentProd);
  const nextRevision = (Number(currentProd.revision) || 1) + 1;
  const ageSplit = splitMaturityAgeMonths(defaultProd.loan.maxMaturityAgeMonths);
  const nextVersion = `bsi-${productCode.toLowerCase()}-${defaultProd.loan.maxTenorMonths}m-${ageSplit.years}y${ageSplit.months}m-v${nextRevision}`;
  const resetProd = {
    ...defaultProd,
    revision: nextRevision,
    policyVersion: nextVersion,
    updatedAt: new Date().toISOString(),
    updatedBy: `${req.user.name} (Reset Default)`
  };

  withTransaction(() => {
    bsi.products[productCode] = resetProd;
    store.partner_parameters.lastUpdated = new Date().toISOString();
    store.partner_parameters.updatedBy = `${req.user.name} (Reset Default ${productCode})`;
    addAuditLog(
      req.user,
      "reset_bsi_product_params",
      `bsi_prapen:${productCode}`,
      `Reset parameter BSI ${productCode} ke standar awal (v${nextVersion})`,
      req.ip
    );
    if (store.audit_logs[0]) {
      store.audit_logs[0].partner_key = "bsi_prapen";
      store.audit_logs[0].product_key = productCode;
      store.audit_logs[0].policy_version = nextVersion;
      store.audit_logs[0].before = beforeSnapshot;
      store.audit_logs[0].after = structuredClone(resetProd);
    }
  });

  res.json({
    ok: true,
    bank_key: "bsi_prapen",
    product_code: productCode,
    policy_version: nextVersion,
    product: resetProd,
    partners: calcPartnersForUser(store, req.user)
  });
});

app.post("/api/calc/params/bank_bni/activate", requireAuth, requireRoles("super_admin"), (req, res) => {
  if (!canAccessBank(req.user, "bank_bni")) {
    return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada Bank BNI." });
  }
  if (!req.is("application/json") || req.body?.confirm !== true) {
    return res.status(400).json({ detail: "Konfirmasi aktivasi BNI diperlukan." });
  }
  const activated = activateLegacyBniFleksi(req.user, req.ip);
  if (!activated) {
    return res.status(409).json({ error_code: "BNI_ACTIVATION_UNAVAILABLE", detail: "Konfigurasi lama BNI perlu ditinjau sebelum aktivasi." });
  }
  return res.json(activated);
});

app.put("/api/calc/params/:partnerKey", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const { partnerKey } = req.params;
  const { updates, reason, product_key, productCode, expectedPolicyVersion } = req.body || {};
  if (!ALLOWED_PARTNER_KEYS.has(partnerKey)) {
    return res.status(404).json({ detail: `Mitra bank '${partnerKey}' tidak ditemukan.` });
  }
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return res.status(400).json({ detail: "Payload perubahan parameter tidak valid." });
  }
  if (hasForbiddenKeys(updates)) {
    return res.status(400).json({ error_code: "FORBIDDEN_PARAM_KEY", detail: "Properti parameter berbahaya tidak diizinkan." });
  }
  const textErr = validateTextLengthLimit({ reason }, ["reason"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  if (!canAccessBank(req.user, partnerKey)) {
    return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada mitra bank ini." });
  }
  const store = getStore();
  const storedTarget = Object.hasOwn(store.partner_parameters, partnerKey) ? store.partner_parameters[partnerKey] : null;
  const target = partnerKey === "bank_bni" ? getBniFleksiConfig(storedTarget) : storedTarget;
  if (partnerKey === "bank_bni" && target?.active !== true) {
    return res.status(409).json({ error_code: "MISSING_BNI_CONFIG", detail: "Aktifkan BNI Fleksi terlebih dahulu." });
  }
  if (!target) {
    return res.status(404).json({ detail: `Mitra bank '${partnerKey}' tidak ditemukan.` });
  }

  // Untuk BSI, wajib menyertakan product_key (PP3 | PP10 | PENSIUN) dan melalui validator skema per produk
  if (partnerKey === "bsi_prapen") {
    const rawProdCode = product_key || productCode || updates.product_key || updates.productCode || updates.code;
    if (!rawProdCode) {
      return res.status(400).json({
        error_code: "MISSING_BSI_PRODUCT_CODE",
        detail: "Perubahan parameter BSI wajib menyertakan product_key (PP3, PP10, atau PENSIUN)."
      });
    }
    return handleBsiProductParamMutation(
      req,
      res,
      store,
      target,
      rawProdCode,
      updates,
      reason,
      expectedPolicyVersion
    );
  }

  const validation = validateAndApplyPartnerUpdate(partnerKey, target, updates, { apply: false });
  if (!validation.ok) {
    return res.status(validation.status || 400).json({
      ...(validation.errorCode ? { error_code: validation.errorCode } : {}),
      detail: validation.detail
    });
  }

  // Dual Control: Admin Operasional creates proposal; Super Admin applies directly
  if (req.user.role === "admin_ops") {
    const prop = withTransaction(() => {
      const createdProp = {
        id: `prop-${crypto.randomUUID()}`,
        partner_key: partnerKey,
        partner_name: target.name,
        proposed_by_id: req.user.id,
        proposed_by_name: `${req.user.name} (Admin Operasional)`,
        created_at: new Date().toISOString(),
        status: "PENDING",
        reason: reason || (partnerKey === "bank_bni" ? "Usulan penyesuaian batas BNI Fleksi" : "Usulan penyesuaian parameter mitra bank"),
        changes: validation.sanitizedUpdates
      };
      store.parameter_proposals.unshift(createdProp);
      addAuditLog(req.user, "propose_param_change", partnerKey, `Mengusulkan perubahan parameter ${target.name}`, req.ip);
      return createdProp;
    });
    return res.json({
      mode: "proposed",
      message: partnerKey === "bank_bni"
        ? "Usulan perubahan parameter BNI dikirim ke Super Admin untuk persetujuan (Dual Control)."
        : "Usulan perubahan parameter dikirim ke Super Admin untuk persetujuan (Dual Control).",
      proposal: prop
    });
  }

  // Super Admin direct update (Non-BSI & BNI)
  withTransaction(() => {
    validateAndApplyPartnerUpdate(partnerKey, target, validation.sanitizedUpdates, { apply: true });
    store.partner_parameters.lastUpdated = new Date().toISOString();
    store.partner_parameters.updatedBy = `${req.user.name} (Super Admin)`;
    addAuditLog(
      req.user,
      "update_partner_params",
      partnerKey,
      partnerKey === "bank_bni" ? "Memperbarui parameter BNI Fleksi" : `Memperbarui parameter mitra ${target.name}`,
      req.ip
    );
  });
  res.json({
    mode: "applied",
    message: `Parameter ${target.name} berhasil diperbarui secara real-time.`,
    partner: target
  });
});

app.post("/api/calc/params/proposals/:id/decide", requireAuth, requireRoles("super_admin"), (req, res) => {
  const { id } = req.params;
  const { decision } = req.body || {}; // APPROVE | REJECT
  if (decision !== "APPROVE" && decision !== "REJECT") {
    return res.status(400).json({ detail: "Keputusan harus APPROVE atau REJECT." });
  }
  const store = getStore();
  const prop = store.parameter_proposals.find((p) => p.id === id);
  if (!prop) return res.status(404).json({ detail: "Usulan tidak ditemukan." });
  if (prop.status !== "PENDING") {
    return res.status(409).json({ detail: "Usulan perubahan parameter ini sudah diputuskan sebelumnya." });
  }

  let bniDecision = null;
  if (prop.partner_key === "bank_bni") {
    if (!canAccessBank(req.user, "bank_bni")) {
      return res.status(403).json({ detail: "Anda tidak memiliki kewenangan pada Bank BNI." });
    }
    if (decision === "APPROVE") {
      if (hasForbiddenKeys(prop.changes)) {
        return res.status(400).json({ error_code: "FORBIDDEN_PARAM_KEY", detail: "Properti parameter berbahaya tidak diizinkan." });
      }
      const partner = getBniFleksiConfig(store.partner_parameters.bank_bni);
      if (partner?.active !== true) {
        return res.status(409).json({ error_code: "MISSING_BNI_CONFIG", detail: "Aktifkan BNI Fleksi terlebih dahulu." });
      }
      const checked = sanitizeBniParamUpdates(prop.changes);
      if (!checked.ok) {
        return res.status(checked.status || 400).json({
          ...(checked.errorCode ? { error_code: checked.errorCode } : {}),
          detail: checked.detail
        });
      }
      bniDecision = { partner, updates: checked.updates };
    }
  }

  if (decision === "APPROVE" && prop.partner_key === "bsi_prapen") {
    const productCode = normalizeStrictBsiProductParam(prop.product_key);
    if (!productCode) {
      return res.status(400).json({
        error_code: "UNKNOWN_BSI_PRODUCT",
        detail: "Usulan parameter BSI tidak memiliki product_key yang sah (PP3, PP10, atau PENSIUN)."
      });
    }
    const bsi = store.partner_parameters?.bsi_prapen;
    const currentProd = bsi?.products?.[productCode];
    if (!currentProd) {
      return res.status(404).json({
        error_code: "MISSING_BSI_PRODUCT_CONFIG",
        detail: `Konfigurasi produk BSI '${productCode}' tidak ditemukan.`
      });
    }
    const validation = validateAndApplyBsiProductUpdate(
      currentProd,
      productCode,
      {
        ...(prop.changes || {}),
        expectedPolicyVersion: prop.base_policy_version ?? prop.changes?.expectedPolicyVersion
      },
      `${req.user.name} (Super Admin - Dual Control)`
    );
    if (!validation.ok) {
      return res.status(validation.status || 409).json({
        error_code: validation.errorCode,
        detail: validation.detail
      });
    }

    withTransaction(() => {
      prop.status = "APPROVED";
      prop.decided_by = req.user.name;
      prop.decided_at = new Date().toISOString();
      prop.applied_policy_version = validation.nextProduct.policyVersion;
      bsi.products[productCode] = validation.nextProduct;
      store.partner_parameters.lastUpdated = new Date().toISOString();
      store.partner_parameters.updatedBy = `${req.user.name} (Super Admin)`;
      addAuditLog(
        req.user,
        "proposal_approved",
        `bsi_prapen:${productCode}`,
        `APPROVED usulan parameter BSI ${productCode} (v${validation.nextProduct.policyVersion})`,
        req.ip
      );
      if (store.audit_logs[0]) {
        store.audit_logs[0].partner_key = "bsi_prapen";
        store.audit_logs[0].product_key = productCode;
        store.audit_logs[0].policy_version = validation.nextProduct.policyVersion;
        store.audit_logs[0].before = validation.beforeSnapshot;
        store.audit_logs[0].after = validation.afterSnapshot;
      }
    });
    return res.json({
      ok: true,
      proposal: prop,
      product: validation.nextProduct,
      partners: calcPartnersForUser(store, req.user)
    });
  }

  let approvedNonBsiUpdates = null;
  if (decision === "APPROVE" && prop.partner_key !== "bsi_prapen" && prop.partner_key !== "bank_bni") {
    const partnerTarget =
      ALLOWED_PARTNER_KEYS.has(prop.partner_key) && Object.hasOwn(store.partner_parameters, prop.partner_key)
        ? store.partner_parameters[prop.partner_key]
        : null;
    const validation = validateAndApplyPartnerUpdate(prop.partner_key, partnerTarget, prop.changes, { apply: false });
    if (!validation.ok) {
      return res.status(validation.status || 400).json({
        ...(validation.errorCode ? { error_code: validation.errorCode } : {}),
        detail: validation.detail
      });
    }
    approvedNonBsiUpdates = validation.sanitizedUpdates;
  }

  withTransaction(() => {
    prop.status = decision === "APPROVE" ? "APPROVED" : "REJECTED";
    prop.decided_by = req.user.name;
    prop.decided_at = new Date().toISOString();

    if (decision === "APPROVE" && bniDecision) {
      validateAndApplyPartnerUpdate("bank_bni", bniDecision.partner, bniDecision.updates, { apply: true });
      store.partner_parameters.lastUpdated = new Date().toISOString();
      store.partner_parameters.updatedBy = `${req.user.name} (Super Admin)`;
    } else if (decision === "APPROVE" && approvedNonBsiUpdates && Object.hasOwn(store.partner_parameters, prop.partner_key) && prop.partner_key !== "bsi_prapen") {
      validateAndApplyPartnerUpdate(prop.partner_key, store.partner_parameters[prop.partner_key], approvedNonBsiUpdates, { apply: true });
      store.partner_parameters.lastUpdated = new Date().toISOString();
      store.partner_parameters.updatedBy = `${req.user.name} (Super Admin)`;
    }
    const targetKey = prop.product_key ? `${prop.partner_key}:${prop.product_key}` : prop.partner_key;
    addAuditLog(req.user, `proposal_${prop.status.toLowerCase()}`, targetKey, `${prop.status} usulan parameter ${prop.partner_name}`, req.ip);
  });
  res.json({ ok: true, proposal: prop, partners: calcPartnersForUser(store, req.user) });
});

app.post("/api/calc/params/reset", requireAuth, requireRoles("super_admin"), (req, res) => {
  const store = getStore();
  withTransaction(() => {
    const next = structuredClone(DEFAULT_PARTNER_PARAMETERS);
    // Aktivasi dan parameter BNI dikelola melalui aksi BNI tersendiri.
    if (Object.hasOwn(store.partner_parameters, "bank_bni")) next.bank_bni = store.partner_parameters.bank_bni;
    else delete next.bank_bni;
    store.partner_parameters = next;
    store.partner_parameters.lastUpdated = new Date().toISOString();
    store.partner_parameters.updatedBy = `${req.user.name} (Reset Default)`;
    addAuditLog(req.user, "reset_partner_params", "all_partners", "Reset parameter mitra lain ke standar awal. Parameter BNI dipertahankan.", req.ip);
  });
  res.json({ ok: true, partners: calcPartnersForUser(store, req.user) });
});

// ============================================================================
// 4. CALCULATOR & SIMULATIONS
// ============================================================================
const CALC_NON_NEGATIVE_FIELDS = [
  "plafond",
  "requested_plafond",
  "salary",
  "pension_salary",
  "tenor",
  "requested_tenor",
  "take_over",
  "pelunasan",
  "pelunasan_lama",
  "ongoing_installments",
  "blokir_count",
  "blokir_angsuran_count",
  "blokir_tabungan_count",
  "blokir_prapensiun_count",
  "blokir_1_override",
  "blokir_2_override",
  "blokir_3_override"
];

function validateCalcInput(body, bankKey) {
  if (bankKey === "bank_bni") {
    for (const key of [...CALC_NON_NEGATIVE_FIELDS, "bni_dbr_pct", "dbr_pct"]) {
      const value = body[key];
      if (value != null && typeof value !== "string" && typeof value !== "number") {
        return `Parameter '${key}' harus berupa angka.`;
      }
    }
    for (const key of ["name", "lead_id", "dapem"]) {
      const value = body[key];
      if (value != null && (typeof value !== "string" || value.length > 160)) {
        return `Parameter '${key}' harus berupa teks maksimal 160 karakter.`;
      }
    }
    for (const key of ["bni_disbursement_date", "bni_tmt_pensiun_date"]) {
      const value = body[key];
      if (value != null && (typeof value !== "string" || value.length > 40)) {
        return `Parameter '${key}' harus berupa tanggal kalender YYYY-MM-DD.`;
      }
    }
  }
  return validateNonNegativeFields(body, CALC_NON_NEGATIVE_FIELDS);
}

function isInvalidProductErrorCode(code) {
  return (
    code === "UNKNOWN_PRODUCT" ||
    code === "UNKNOWN_BSI_PRODUCT" ||
    code === "MISSING_BSI_PRODUCT_CONFIG" ||
    code === "MISSING_BSI_PARTNER_CONFIG" ||
    code === "MISSING_BNI_CONFIG" ||
    code === "BNI_PRODUCT_UNKNOWN" ||
    code === "BNI_INSURANCE_SCHEME_UNKNOWN"
  );
}

app.post("/api/calc/max", requireAuth, (req, res) => {
  const body = req.body || {};
  if (!canAccessBank(req.user, body.bank_key || "ams2")) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada mitra bank yang dipilih." });
  }
  const err = validateCalcInput(body, body.bank_key);
  if (err) return res.status(400).json({ detail: err });
  const store = getStore();
  const result = calculateMax(body, store.partner_parameters);
  if (isInvalidProductErrorCode(result.error_code)) {
    return res.status(400).json({ error_code: result.error_code, detail: result.stop_reason });
  }
  res.json(result);
});

app.post("/api/calc/preview", requireAuth, (req, res) => {
  const body = req.body || {};
  if (!canAccessBank(req.user, body.bank_key || "ams2")) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada mitra bank yang dipilih." });
  }
  const err = validateCalcInput(body, body.bank_key);
  if (err) return res.status(400).json({ detail: err });
  const store = getStore();
  const result = calculatePreview(body, store.partner_parameters);
  if (isInvalidProductErrorCode(result.error_code)) {
    return res.status(400).json({ error_code: result.error_code, detail: result.stop_reason });
  }
  res.json(result);
});

app.get("/api/simulations", requireAuth, (req, res) => {
  const store = getStore();
  const q = String(req.query.q || "").toLowerCase().trim();
  const statusFilter = String(req.query.status || "").toLowerCase().trim();
  const page = parseBoundedPage(req.query.page);
  const pageSize = parseBoundedPageSize(req.query.page_size, 10);

  let list = store.simulations.filter((s) => canAccessSimulation(req.user, s, store));
  if (statusFilter === "draft") {
    list = list.filter((s) => s.status === "draft");
  } else if (statusFilter === "non_draft") {
    list = list.filter((s) => s.status !== "draft");
  } else if (["saved", "approved", "cancelled"].includes(statusFilter)) {
    list = list.filter((s) => s.status === statusFilter);
  }
  if (q) {
    list = list.filter((s) =>
      String(s.sim_no || "").toLowerCase().includes(q) ||
      String(s.result?.name || s.input?.name || "").toLowerCase().includes(q) ||
      String(s.result?.category || "").toLowerCase().includes(q) ||
      String(s.draft_notes || "").toLowerCase().includes(q)
    );
  }

  const total = list.length;
  const items = list.slice((page - 1) * pageSize, page * pageSize);
  res.json({ items, total, page, page_size: pageSize });
});

const SIMULATION_INPUT_WHITELIST = [
  "bank_key",
  "lead_id",
  "dapem",
  "name",
  "birth_date",
  "process_date",
  "salary",
  "pension_salary",
  "take_over",
  "tata_laksana_pct",
  "plafond",
  "tenor",
  "requested_plafond",
  "requested_tenor",
  "takeover_type",
  "pic",
  "sales_manager",
  "sales_manager_hp",
  "marketing",
  "marketing_hp",
  "nopen",
  "nip",
  "flagging",
  "pelunasan",
  "existing_installment",
  "settlement_amount",
  "ongoing_installments",
  "base_rate_pct",
  "first_installment_date",
  "insurance_start_date",
  "retirement_date",
  "bup_age",
  "bup_year",
  "tmt_pensiun_date",
  "tmt_pensiun_year",
  "tmt_bekerja",
  "pensiun",
  "ratio_basis",
  "ratio_pct",
  "retired_type",
  "spouse_status",
  "blokir_count",
  "blokir_1_override",
  "blokir_2_override",
  "blokir_3_override",
  "bsi_sub_product",
  "bsi_product_code",
  "product_code",
  "sub_product",
  "bsi_akad",
  "bsi_skema",
  "bsi_status_gaji",
  "bsi_dbr_chosen",
  "gaji_pokok",
  "uang_makan",
  "tunjangan_rutin_1",
  "tunjangan_rutin_3",
  "tunjangan_lain_1",
  "tht",
  "bsi_tmt_bekerja",
  "bsi_tmt_pensiun_date",
  "bsi_price_aktif",
  "bsi_price_pensiun",
  "bsi_proyeksi_cair",
  "bsi_start_angsuran",
  "bsi_insurance_buffer_months",
  "bsi_insurance_months",
  "bsi_manual_insurance",
  "bsi_discount_pct",
  "bsi_extra_em_pct",
  "buka_blokir_lama",
  "pelunasan_lama",
  "angsuran_bsi",
  "angsuran_selain_bsi",
  "bsi_retired_type",
  "bsi_spouse_status",
  "bsi_flagging",
  "bsi_ratio_basis",
  "bsi_ratio_pct",
  "capital_product",
  "capital_payment_type",
  "capital_gp_manual",
  "mestika_salary_type",
  "mestika_has_dependents",
  "mestika_dependent_type",
  "bni_product_code",
  "bni_insurance_scheme",
  "insurance_scheme",
  "bni_dbr_pct",
  "dbr_pct",
  "bni_disbursement_date",
  "bni_tmt_pensiun_date",
  "blokir_angsuran_count",
  "blokir_tabungan_count",
  "blokir_prapensiun_count"
];

function pickWhitelistedSimulationInput(body) {
  const picked = {};
  if (!body || typeof body !== "object") return picked;
  for (const key of SIMULATION_INPUT_WHITELIST) {
    if (!Object.hasOwn(body, key)) continue;
    const val = body[key];
    if (val === undefined) continue;
    if (val === null || typeof val === "boolean") {
      picked[key] = val;
    } else if (typeof val === "number") {
      if (Number.isFinite(val)) picked[key] = val;
    } else if (typeof val === "string") {
      picked[key] = val.slice(0, 500);
    }
  }
  return picked;
}

const FORBIDDEN_DRAFT_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const MAX_UI_DRAFT_JSON_BYTES = 16384;

function sanitizeDraftObjectNode(value, depth = 0) {
  if (depth > 4 || value === undefined) return undefined;
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return value.slice(0, 600);
  if (Array.isArray(value)) {
    return value
      .slice(0, 40)
      .map((item) => sanitizeDraftObjectNode(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (typeof value === "object") {
    const out = {};
    const keys = Object.keys(value).slice(0, 200);
    for (const key of keys) {
      if (FORBIDDEN_DRAFT_KEYS.has(key)) continue;
      const safeKey = String(key).slice(0, 64);
      const cleaned = sanitizeDraftObjectNode(value[key], depth + 1);
      if (cleaned !== undefined) {
        out[safeKey] = cleaned;
      }
    }
    return out;
  }
  return undefined;
}

function sanitizeDraftFormState(rawUiDraft) {
  if (!rawUiDraft || typeof rawUiDraft !== "object" || Array.isArray(rawUiDraft)) {
    return { ok: true, value: null };
  }
  const rawSerialized = JSON.stringify(rawUiDraft);
  if (Buffer.byteLength(rawSerialized, "utf8") > MAX_UI_DRAFT_JSON_BYTES) {
    return {
      ok: false,
      error: "Ukuran data draft kalkulator melebihi batas aman (maksimal 16 KB)."
    };
  }
  const cleaned = sanitizeDraftObjectNode(rawUiDraft, 0);
  const serialized = JSON.stringify(cleaned || {});
  if (Buffer.byteLength(serialized, "utf8") > MAX_UI_DRAFT_JSON_BYTES) {
    return {
      ok: false,
      error: "Ukuran data draft kalkulator melebihi batas aman (maksimal 16 KB)."
    };
  }
  return { ok: true, value: cleaned };
}

function buildSafeSimulationDraftStub(body, bankKey, partnerParams) {
  const partnerCfg = partnerParams?.[bankKey] || partnerParams?.ams2 || { name: "Mitra Bank" };
  const cleanName = sanitizeCellValue(String(body?.name || "").trim()).slice(0, 120) || "Draft Calon Nasabah";
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.birth_date || "").trim())
    ? String(body.birth_date).trim()
    : "";
  const ageVal = birthDate ? (computeAgeDetail(birthDate).years || 0) : (Number(body?.age) > 0 ? Math.round(Number(body.age)) : 0);
  const salaryVal = Math.max(0, Number(body?.salary || body?.pension_salary || 0) || 0);
  const plafondVal = Math.max(0, Number(body?.plafond || body?.requested_plafond || 0) || 0);
  const tenorVal = Math.max(0, Math.round(Number(body?.tenor || body?.requested_tenor || 0) || 0));
  const takeOverVal = Math.max(0, Number(body?.take_over || body?.pelunasan || 0) || 0);

  return {
    is_draft: true,
    status: "DRAFT",
    overall_ok: false,
    bank_key: bankKey,
    bank_name: partnerCfg.name || bankKey,
    name: cleanName,
    birth_date: birthDate || null,
    age: ageVal,
    category: "Draft Simulasi Sementara",
    salary: salaryVal,
    pension_salary: salaryVal,
    plafond: plafondVal,
    tenor: tenorVal,
    bank_rate: 0,
    coop_rate: 0,
    bank_installment: 0,
    coop_installment: 0,
    ratio_pct: 0,
    proaq: 0,
    risk: 0,
    admin_fee: 0,
    total_fees: 0,
    retention: 0,
    take_over: takeOverVal,
    net_disbursement: 0,
    remaining_salary: salaryVal,
    issues: ["Simulasi masih berstatus Draft Sementara dan belum difinalisasi."]
  };
}

app.post("/api/simulations/draft", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const body = req.body || {};
  const bankKey = String(body.bank_key || (isBsiScopedUser(req.user) ? "bsi_prapen" : "ams2")).trim();
  const store = getStore();
  if (!store.partner_parameters[bankKey] && bankKey !== "ams2") {
    return res.status(400).json({ detail: "Mitra bank untuk draft simulasi tidak dikenali." });
  }
  if (!canAccessBank(req.user, bankKey)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk membuat draft simulasi pada mitra bank ini." });
  }
  const textErr = validateTextLengthLimit({ draft_notes: body.draft_notes }, ["draft_notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });

  const uiDraftCheck = sanitizeDraftFormState(body._ui_draft || body.ui_draft);
  if (!uiDraftCheck.ok) {
    return res.status(400).json({ detail: uiDraftCheck.error });
  }

  let linkedLead = null;
  if (body.lead_id) {
    linkedLead = store.leads.find((l) => l.id === body.lead_id);
    if (!linkedLead) {
      return res.status(404).json({ detail: "Lead terkait tidak ditemukan." });
    }
    if (!canAccessLead(req.user, linkedLead, store)) {
      return res.status(403).json({ detail: "Anda tidak memiliki akses ke lead terkait." });
    }
  }

  const assignedLeadMkt = resolveAssignedMarketingUser(store, linkedLead?.assigned_to);
  const effectiveMarketingId =
    req.user.role === "marketing"
      ? req.user.id
      : (assignedLeadMkt ? assignedLeadMkt.id : null);
  const mktUser = effectiveMarketingId ? store.users.find((u) => u.id === effectiveMarketingId) : null;
  const smInfo =
    req.user.role === "sales_manager"
      ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
      : resolveSmForMarketing(store, mktUser, linkedLead?.sales_manager_id, linkedLead?.sales_manager_name);
  const isDirectSm = !effectiveMarketingId && Boolean(smInfo.sales_manager_id);

  const savedInput = pickWhitelistedSimulationInput(body);
  if (uiDraftCheck.value) {
    savedInput._ui_draft = uiDraftCheck.value;
  }
  const draftStubResult = buildSafeSimulationDraftStub(body, bankKey, store.partner_parameters);
  const nowIso = new Date().toISOString();

  const draftSim = withTransaction(() => {
    const ym = yearMonthWibCompact();
    const draftNo = nextUniqueDocNo(store.simulations, "sim_no", "DRF", ym);
    const createdDraft = {
      id: `sim-${crypto.randomUUID()}`,
      sim_no: draftNo,
      lead_id: linkedLead ? linkedLead.id : null,
      bank_key: bankKey,
      bsi_product_code: body.bsi_product_code || null,
      policy_version: null,
      dapem: body.dapem || "TASPEN",
      input: savedInput,
      result: draftStubResult,
      status: "draft",
      owner_type: isDirectSm ? "sales_manager" : "marketing",
      draft_notes: String(body.draft_notes || "").trim(),
      created_by: req.user.id,
      created_by_name: req.user.name,
      marketing_id: effectiveMarketingId,
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      branch: normalizeBranch(linkedLead?.branch || req.user.branch || "BANDUNG"),
      created_at: nowIso,
      updated_at: nowIso
    };
    store.simulations.unshift(createdDraft);
    addAuditLog(
      req.user,
      "save_simulation_draft",
      createdDraft.sim_no,
      `Menyimpan draft simulasi ${createdDraft.sim_no} (${draftStubResult.name})`,
      req.ip
    );
    return createdDraft;
  });

  res.status(201).json(draftSim);
});

app.patch("/api/simulations/:id/draft", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Draft simulasi tidak ditemukan." });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk memperbarui draft simulasi ini." });
  }
  if (sim.status !== "draft") {
    return res.status(409).json({ detail: "Hanya simulasi berstatus draft yang dapat diperbarui sebagai draft." });
  }

  const body = req.body || {};
  const bankKey = String(body.bank_key || sim.bank_key || "ams2").trim();
  if (!store.partner_parameters[bankKey] && bankKey !== "ams2") {
    return res.status(400).json({ detail: "Mitra bank untuk draft simulasi tidak dikenali." });
  }
  if (!canAccessBank(req.user, bankKey)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada mitra bank ini." });
  }
  const textErr = validateTextLengthLimit({ draft_notes: body.draft_notes }, ["draft_notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });

  const uiDraftCheck = sanitizeDraftFormState(body._ui_draft || body.ui_draft);
  if (!uiDraftCheck.ok) {
    return res.status(400).json({ detail: uiDraftCheck.error });
  }

  let linkedLead = sim.lead_id ? store.leads.find((l) => l.id === sim.lead_id) : null;
  if (body.lead_id !== undefined) {
    if (body.lead_id === null || body.lead_id === "") {
      linkedLead = null;
    } else {
      linkedLead = store.leads.find((l) => l.id === body.lead_id);
      if (!linkedLead) {
        return res.status(404).json({ detail: "Lead terkait tidak ditemukan." });
      }
      if (!canAccessLead(req.user, linkedLead, store)) {
        return res.status(403).json({ detail: "Anda tidak memiliki akses ke lead terkait." });
      }
    }
  }

  const mergedBody = { ...(sim.input || {}), ...body };
  const savedInput = pickWhitelistedSimulationInput(mergedBody);
  if (uiDraftCheck.value) {
    savedInput._ui_draft = uiDraftCheck.value;
  } else if (sim.input?._ui_draft && body._ui_draft === undefined && body.ui_draft === undefined) {
    savedInput._ui_draft = sim.input._ui_draft;
  }
  const draftStubResult = buildSafeSimulationDraftStub(mergedBody, bankKey, store.partner_parameters);

  withTransaction(() => {
    sim.bank_key = bankKey;
    sim.lead_id = linkedLead ? linkedLead.id : null;
    sim.dapem = body.dapem || sim.dapem || "TASPEN";
    sim.bsi_product_code = body.bsi_product_code ?? sim.bsi_product_code ?? null;
    sim.input = savedInput;
    sim.result = draftStubResult;
    if (body.draft_notes !== undefined) {
      sim.draft_notes = String(body.draft_notes || "").trim();
    }
    sim.updated_at = new Date().toISOString();
    addAuditLog(
      req.user,
      "update_simulation_draft",
      sim.sim_no,
      `Memperbarui draft simulasi ${sim.sim_no} (${draftStubResult.name})`,
      req.ip
    );
  });

  res.json(sim);
});

app.delete("/api/simulations/:id/draft", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const idx = store.simulations.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ detail: "Draft simulasi tidak ditemukan." });
  const sim = store.simulations[idx];
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk menghapus draft simulasi ini." });
  }
  if (sim.status !== "draft") {
    return res.status(409).json({ detail: "Simulasi yang sudah difinalisasi tidak dapat dihapus sebagai draft." });
  }
  withTransaction(() => {
    store.simulations.splice(idx, 1);
    addAuditLog(req.user, "delete_simulation_draft", sim.sim_no, `Menghapus draft simulasi ${sim.sim_no}`, req.ip);
  });
  res.json({ ok: true, id: sim.id });
});

app.post("/api/simulations", requireAuth, (req, res) => {
  const body = req.body || {};
  const bankKey = body.bank_key || "ams2";
  if (!canAccessBank(req.user, bankKey)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk membuat simulasi pada mitra bank ini." });
  }
  const err = validateCalcInput(body, bankKey);
  if (err) return res.status(400).json({ detail: err });
  if (bankKey === "bank_bni" && !body.name?.trim()) {
    return res.status(400).json({ detail: "Nama calon debitur wajib diisi untuk menyimpan simulasi BNI." });
  }

  const store = getStore();
  let existingDraft = null;
  if (body.draft_id) {
    existingDraft = store.simulations.find((s) => s.id === body.draft_id);
    if (!existingDraft) {
      return res.status(404).json({ detail: "Draft simulasi yang akan difinalisasi tidak ditemukan." });
    }
    if (!canAccessSimulation(req.user, existingDraft, store)) {
      return res.status(403).json({ detail: "Anda tidak memiliki akses pada draft simulasi tersebut." });
    }
    if (existingDraft.status !== "draft") {
      return res.status(409).json({ detail: "Draft simulasi ini sudah pernah difinalisasi sebelumnya." });
    }
  }

  let linkedLead = null;
  if (body.lead_id) {
    linkedLead = store.leads.find((l) => l.id === body.lead_id);
    if (!linkedLead) {
      return res.status(404).json({ detail: "Lead terkait tidak ditemukan." });
    }
    if (!canAccessLead(req.user, linkedLead, store)) {
      return res.status(403).json({ detail: "Anda tidak memiliki akses ke lead terkait." });
    }
  }

  const result = calculatePreview(body, store.partner_parameters);
  if (result.status === "UNAVAILABLE") {
    return res.status(400).json({
      error_code: result.error_code || "BNI_RULE_UNAVAILABLE",
      detail: result.unavailable_reason || "Kombinasi produk atau tenor ini belum tersedia untuk disimpan."
    });
  }
  if (result.status === "INVALID" || isInvalidProductErrorCode(result.error_code)) {
    return res.status(400).json({
      error_code: result.error_code || "BNI_INVALID_INPUT",
      detail: result.stop_reason || (result.issues && result.issues[0]) || "Parameter atau input simulasi tidak valid."
    });
  }
  if (
    bankKey === "bank_bni" &&
    body.expected_bni_policy_revision !== undefined &&
    body.expected_bni_policy_revision !== result.bni_policy_revision
  ) {
    return res.status(409).json({
      error_code: "BNI_PREVIEW_STALE",
      detail: "Parameter BNI sudah berubah. Hitung ulang simulasi sebelum menyimpan."
    });
  }
  if (
    !Number.isFinite(result.plafond) ||
    result.plafond <= 0 ||
    !Number.isFinite(result.tenor) ||
    result.tenor <= 0
  ) {
    return res.status(400).json({ detail: "Plafond dan tenor simulasi harus bernilai positif." });
  }

  const assignedLeadMkt = resolveAssignedMarketingUser(store, linkedLead?.assigned_to);
  const effectiveMarketingId =
    req.user.role === "marketing"
      ? req.user.id
      : (assignedLeadMkt ? assignedLeadMkt.id : null);
  const mktUser = effectiveMarketingId ? store.users.find((u) => u.id === effectiveMarketingId) : null;
  const smInfo =
    req.user.role === "sales_manager"
      ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
      : resolveSmForMarketing(store, mktUser, linkedLead?.sales_manager_id, linkedLead?.sales_manager_name);

  const savedInput = pickWhitelistedSimulationInput(body);
  if (bankKey === "bank_bni") {
    delete savedInput.bni_disbursement_date;
    delete savedInput.bni_tmt_pensiun_date;
    savedInput.process_date = result.process_date;
    savedInput.bni_dbr_pct = result.bni_details.dbr_pct;
    if (result.bni_details.bni_disbursement_date) {
      savedInput.bni_disbursement_date = result.bni_details.bni_disbursement_date;
    }
    if (result.bni_details.bni_tmt_pensiun_date) {
      savedInput.bni_tmt_pensiun_date = result.bni_details.bni_tmt_pensiun_date;
    }
  }

  const sim = withTransaction(() => {
    const ym = yearMonthWibCompact();
    const nextSimNo = nextUniqueDocNo(store.simulations, "sim_no", "SIM", ym);
    if (existingDraft) {
      const prevDraftNo = existingDraft.sim_no;
      existingDraft.sim_no = String(prevDraftNo || "").startsWith("DRF-")
        ? nextSimNo
        : prevDraftNo;
      existingDraft.lead_id = body.lead_id || existingDraft.lead_id || null;
      existingDraft.bank_key = bankKey;
      existingDraft.bsi_product_code = result.bsi_product_code || null;
      existingDraft.policy_version = result.policy_version || null;
      existingDraft.dapem = body.dapem || existingDraft.dapem || "TASPEN";
      existingDraft.input = savedInput;
      existingDraft.result = result;
      existingDraft.status = "saved";
      existingDraft.marketing_id = effectiveMarketingId ?? existingDraft.marketing_id ?? null;
      existingDraft.sales_manager_id = smInfo.sales_manager_id ?? existingDraft.sales_manager_id ?? null;
      existingDraft.sales_manager_name = smInfo.sales_manager_name ?? existingDraft.sales_manager_name ?? null;
      existingDraft.branch = normalizeBranch(linkedLead?.branch || existingDraft.branch || req.user.branch || "BANDUNG");
      existingDraft.updated_at = new Date().toISOString();
      delete existingDraft.draft_notes;
      addAuditLog(
        req.user,
        "finalize_simulation_draft",
        existingDraft.sim_no,
        `Finalisasi draft ${prevDraftNo} menjadi simulasi ${existingDraft.sim_no} untuk ${result.name} (Rp${result.plafond.toLocaleString("id-ID")})`,
        req.ip
      );
      return existingDraft;
    }
    const createdSim = {
      id: `sim-${crypto.randomUUID()}`,
      sim_no: nextSimNo,
      lead_id: body.lead_id || null,
      bank_key: bankKey,
      bsi_product_code: result.bsi_product_code || null,
      policy_version: result.policy_version || null,
      dapem: body.dapem || "TASPEN",
      input: savedInput,
      result,
      status: "saved",
      created_by: req.user.id,
      created_by_name: req.user.name,
      marketing_id: effectiveMarketingId,
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      branch: normalizeBranch(linkedLead?.branch || req.user.branch || "BANDUNG"),
      created_at: new Date().toISOString()
    };
    store.simulations.unshift(createdSim);
    addAuditLog(req.user, "create_simulation", createdSim.sim_no, `Simulasi ${createdSim.sim_no} untuk ${result.name} (Rp${result.plafond.toLocaleString("id-ID")})`, req.ip);
    return createdSim;
  });
  res.json(sim);
});

app.get("/api/simulations/:id", requireAuth, (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada simulasi ini." });
  }
  res.json(sim);
});

app.get("/api/simulations/:id/pdf", requireAuth, (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunduh PDF simulasi ini." });
  }
  if (sim.status === "draft" || sim.result?.is_draft) {
    return res.status(400).json({
      error_code: "SIMULATION_IS_DRAFT",
      detail: "Simulasi masih berstatus Draft Sementara. Lanjutkan dan simpan simulasi final terlebih dahulu sebelum mengunduh PDF."
    });
  }
  const pdfBuf = generateSimulationPdfBuffer(sim);
  const safeSimFile = sanitizeSafeFilename(sim.sim_no, "SIMULASI");
  addAuditLog(req.user, "download_pdf", sim.sim_no, `Mengunduh PDF simulasi ${sim.sim_no}`, req.ip);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safeSimFile}.pdf"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Cache-Control", "no-store");
  res.send(pdfBuf);
});

app.get("/api/simulations/:id/png", requireAuth, (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunduh gambar simulasi ini." });
  }
  if (sim.status === "draft" || sim.result?.is_draft) {
    return res.status(400).json({
      error_code: "SIMULATION_IS_DRAFT",
      detail: "Simulasi masih berstatus Draft Sementara. Lanjutkan dan simpan simulasi final terlebih dahulu sebelum mengunduh ringkasan visual."
    });
  }
  const svgBuf = generateSimulationSvgBuffer(sim);
  const safeSimFile = sanitizeSafeFilename(sim.sim_no, "SIMULASI");
  addAuditLog(req.user, "download_image", sim.sim_no, `Mengunduh ringkasan visual ${sim.sim_no}`, req.ip);
  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Content-Disposition", `attachment; filename="${safeSimFile}.svg"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Cache-Control", "no-store");
  res.send(svgBuf);
});

app.post("/api/simulations/:id/ai-summary", requireAuth, (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada simulasi ini." });
  }
  if (sim.status === "draft" || sim.result?.is_draft) {
    return res.status(400).json({
      error_code: "SIMULATION_IS_DRAFT",
      detail: "Simulasi masih berstatus Draft Sementara. Finalisasi perhitungan simulasi terlebih dahulu."
    });
  }
  const r = sim.result;
  const isBsi = r.bank_key === "bsi_prapen" || !!r.bsi_details;
  const isBniFleksi = r.bank_key === "bank_bni" || !!r.bni_details;
  const isCapital = r.bank_key === "bank_capital" || !!r.capital_details;
  const isMestika = r.bank_key === "bank_mestika" || !!r.mestika_details;
  const isAms2 = r.bank_key === "ams2";
  const bsi = r.bsi_details || {};
  const bni = r.bni_details || {};
  const cap = r.capital_details || {};
  const mst = r.mestika_details || {};

  let summary = "";
  if (isBniFleksi) {
    const praDatesLine =
      bni.product_code === "4" && (bni.bni_disbursement_date || bni.bni_tmt_pensiun_date)
        ? `• Jadwal Pra Purna: Tgl Aplikasi ${r.process_date || "-"}${bni.bni_disbursement_date ? `, Rencana Tgl Pencairan ${bni.bni_disbursement_date}` : ""}${bni.bni_tmt_pensiun_date ? `, TMT Pensiun ${bni.bni_tmt_pensiun_date}` : ""}.`
        : null;
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI BANK BNI FLEKSI PENSIUN (${sim.sim_no})`,
      `• Debitur: ${r.name || "-"} (Usia Aplikasi ${bni.age_exact_text || `${r.age} tahun`}) — Produk ${bni.product_name || "BNI Fleksi"} (Kode ${bni.product_code || "-"}) • ${bni.insurance_scheme_label || "Skema Menurun"}.`,
      ...(praDatesLine ? [praDatesLine] : []),
      `• Gaji & Batas DBR: Rp${r.salary.toLocaleString("id-ID")} (DBR ${bni.dbr_pct ?? 90}% = Maks Angsuran Rp${(bni.max_installment ?? 0).toLocaleString("id-ID")}/bln).`,
      `• Plafond & Tenor: Plafond Rp${r.plafond.toLocaleString("id-ID")} (Maks Rp${(bni.max_plafond ?? r.plafond).toLocaleString("id-ID")}) selama ${r.tenor} bulan (${bni.insurance_tenor_years || Math.ceil((r.tenor || 0) / 12)} thn AJK) • Bunga Efektif ${r.bank_rate}% p.a.`,
      `• Angsuran & Biaya Bank: Angsuran Rp${r.coop_installment.toLocaleString("id-ID")}/bln (DSR ${r.ratio_pct}%) • Biaya Bank (Admin Rp${(bni.admin_fee ?? 0).toLocaleString("id-ID")} + Provisi ${bni.provisi_pct ?? 0}% + BTL ${bni.btl_pct ?? 3.5}%) = Rp${(bni.bank_fees ?? 0).toLocaleString("id-ID")}.`,
      `• Asuransi AJK CAR (${bni.ajk_rate_permil ?? 0}‰): Gross Rp${(bni.gross_ajk_premium ?? 0).toLocaleString("id-ID")}, Subsidi BNI (s.d. ${bni.subsidy_cap_permil ?? 150}‰) -Rp${(bni.bni_subsidy_premium ?? 0).toLocaleString("id-ID")}, Ditanggung Nasabah Rp${(bni.customer_ajk_premium ?? 0).toLocaleString("id-ID")} (Underwriting: ${bni.underwriting_code || "-"}).`,
      `• Blokir & Take Over: Blokir Angsuran (${bni.blokir_angsuran_count ?? 3}x), Tabungan (${bni.blokir_tabungan_count ?? 1}x), Prapensiun (${bni.blokir_prapensiun_count ?? 0}x) = Rp${r.retention.toLocaleString("id-ID")}${r.take_over > 0 ? `, Take Over Rp${r.take_over.toLocaleString("id-ID")}` : ""}.`,
      `• Hasil Akhir: Terima Bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan Sisa Gaji Rp${r.remaining_salary.toLocaleString("id-ID")}/bln.`,
      `• Status Validasi: ${r.overall_ok ? "PASSED — Seluruh ketentuan BNI Fleksi & AJK CAR terpenuhi." : (r.issues || []).join(" ") || "NOT PASSED — Periksa catatan validasi."}`
    ].join("\n");
  } else if (isMestika) {
    const gajiDesc = mst.salary_type === "pensiun"
      ? `Sesuai Gaji Pensiun Rp${(mst.salary_input ?? r.salary).toLocaleString("id-ID")} (Estimasi Gaji Pokok -${mst.pension_deduction_pct ?? 13}% = Rp${(mst.basic_salary ?? r.salary).toLocaleString("id-ID")})`
      : `Sesuai Gaji IDPB Rp${(mst.basic_salary ?? r.salary).toLocaleString("id-ID")}`;
    const totalPotongan = mst.total_deductions ?? (r.total_fees + r.retention + (r.take_over || 0));
    const noticeLines = Array.isArray(mst.notices) && mst.notices.length > 0
      ? mst.notices.map((n) => `• Notice Ketentuan: ${n}`)
      : [];
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI TIGA BERMUDA AMANAH • BANK MESTIKA (${sim.sim_no})`,
      `• Debitur: ${r.name || "-"} (Usia ${mst.age_label || `${r.age} tahun`}) — Produk Otomatis: Kredit Pensiun ${mst.product_label || r.category} (Bunga ${r.bank_rate}% p.a.).`,
      `• Dasar Gaji & Tanggungan: ${gajiDesc} • ${mst.dependent_label || "Tidak Ada Tanggungan"} (DSR ${mst.dsr_pct ?? 99}%).`,
      `• Parameter Maksimal: Tenor Maks ${mst.max_tenor ?? r.tenor} bln (s.d. usia ${mst.end_age_years ?? 79} thn ${mst.end_age_months ?? 11} bln / ${mst.end_age_date || "-"}), Plafond Maks Rp${(mst.max_plafond ?? r.plafond).toLocaleString("id-ID")} (Alternatif Plafond PV: Rp${(mst.alt_plafond ?? r.plafond).toLocaleString("id-ID")}).`,
      `• Pengajuan & Angsuran: Plafond Rp${r.plafond.toLocaleString("id-ID")}, Tenor ${r.tenor} bulan, Angsuran Rp${r.coop_installment.toLocaleString("id-ID")}/bln (DSR Aktual ${r.ratio_pct}%).`,
      `• Potongan Pencairan: Biaya Pencairan (${mst.cost_rate_pct ?? 22}%) Rp${r.total_fees.toLocaleString("id-ID")}, Retensi Angsuran (${mst.retention_multiplier ?? 3}x) Rp${r.retention.toLocaleString("id-ID")}${r.take_over > 0 ? `, Pelunasan Take Over Rp${r.take_over.toLocaleString("id-ID")}` : ""} (Total Potongan Rp${totalPotongan.toLocaleString("id-ID")}).`,
      `• Hasil Akhir: Sisa Bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan Sisa Gaji Rp${r.remaining_salary.toLocaleString("id-ID")}.`,
      ...noticeLines,
      `• Status Validasi: ${r.overall_ok ? (noticeLines.length > 0 ? "LAYAK DIPROSES (DENGAN NOTICE USIA) — Seluruh parameter finansial TBA-MSTK Bank Mestika terpenuhi." : "LAYAK DIPROSES — Seluruh parameter TBA-MSTK 1.0 Bank Mestika terpenuhi.") : (r.issues || []).join(" ") || "Periksa catatan validasi."}`
    ].join("\n");
  } else if (isCapital) {
    const isCapPensiun = cap.product === "pensiun";
    const maxTenorVal = cap.max_credit_months || cap.credit_months || r.tenor || 0;
    const reqTenorVal = cap.credit_months ?? r.tenor ?? 0;
    const retLabel = isCapPensiun ? "Total Retensi (2x Angsuran)" : "Total Retensi";
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI CALC CAPITAL — PS3 CAPITAL (${sim.sim_no})`,
      `• Debitur: ${r.name || "-"} pada produk ${cap.product_label || (isCapPensiun ? "Pensiun" : "Pra Pensiun")}.`,
      `• Rincian Tenor: Tenor Kredit Maksimal ${maxTenorVal} bln, Tenor Diajukan ${reqTenorVal} bln.`,
      `• Hasil Simulasi: Batas Angsuran Maksimal Rp${(cap.payment_cap ?? Math.round((r.salary || 0) * 0.9)).toLocaleString("id-ID")}, Angsuran Aktual Rp${(cap.actual_payment ?? r.coop_installment).toLocaleString("id-ID")}/bln, Plafon Maksimal Rp${(cap.recommendation_max_loan ?? r.plafond).toLocaleString("id-ID")}, Plafon Diajukan Rp${(cap.loan ?? r.plafond).toLocaleString("id-ID")}.`,
      `• Biaya & Retensi: Biaya Kredit Rp${(cap.cost ?? r.total_fees).toLocaleString("id-ID")}, ${retLabel} Rp${(cap.total_retention ?? r.retention).toLocaleString("id-ID")}.`,
      `• Highlight Point: Plafon Rp${(cap.loan ?? r.plafond).toLocaleString("id-ID")} | Tenor ${reqTenorVal} bln | Sisa Bersih Rp${(cap.net_cash ?? r.net_disbursement).toLocaleString("id-ID")} | Sisa Gaji Rp${(cap.salary_left ?? r.remaining_salary).toLocaleString("id-ID")}.`,
      `• Status Validasi: ${r.overall_ok ? "Simulasi valid berdasarkan data dan parameter PS3 CAPITAL." : (cap.warnings || []).join(" ") || "Periksa catatan validasi."}`
    ].join("\n");
  } else if (isBsi && bsi.sub_product === "PENSIUN") {
    const sisaGajiPensiun = bsi.sisa_gaji_pensiun ?? (r.pension_salary - r.coop_installment);
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI BSI PENSIUN BERKAH (${sim.sim_no})`,
      `• Calon Debitur: ${r.name}${bsi.nip ? ` (Nopen/NIP: ${bsi.nip})` : ""} usia ${r.age} tahun (${bsi.retired_type_label || "Pensiun Sendiri"} • ${bsi.spouse_status_label || "Sendiri"} • Flagging ${bsi.flagging_label || "TASPEN"}) pada produk BSI Pensiun Berkah (Akad ${bsi.akad || "MMQ"} • Skema ${bsi.is_atribusi ? "Atribusi Premi" : "Reguler"}).`,
      `• Plafond & Tenor: Plafond Rp${r.plafond.toLocaleString("id-ID")} selama ${r.tenor} bulan dengan Price Dasar ${bsi.base_rate_pensiun ?? r.coop_rate}% p.a. (Price Akhir ${bsi.price_atrib_pensiun_pct ?? r.coop_rate}% p.a.).`,
      `• Angsuran Pembiayaan: Angsuran bulanan Rp${(bsi.pension_installment || r.coop_installment).toLocaleString("id-ID")}/bln (${bsi.ratio_basis || "DBR"} Aktual ${r.ratio_pension_pct ?? r.ratio_pct}% dari batas ${bsi.ratio_pct || 90}%).`,
      `• Rincian Biaya & Asuransi: Administrasi (1%) Rp${r.proaq.toLocaleString("id-ID")}, Premi Simas Pensiun (${bsi.simas?.tarif_permil ?? 0} ‰) Rp${Math.round(bsi.premi_asuransi_tertanggung || 0).toLocaleString("id-ID")} (${bsi.is_atribusi ? "Dicicil di Margin" : "Potong Pencairan"}), Materai Rp${r.admin_fee.toLocaleString("id-ID")}.`,
      `• Blokir & Pelunasan: Blokir Angsuran (${bsi.blokir_pension_count || 0}x) Rp${r.retention.toLocaleString("id-ID")}${r.take_over > 0 ? `, Pelunasan Yang Lama Rp${(r.take_over || 0).toLocaleString("id-ID")}` : ""}.`,
      `• Hasil Akhir: Terima Bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan Sisa Gaji Pensiun Rp${Math.round(sisaGajiPensiun).toLocaleString("id-ID")}.`,
      `• Rekomendasi Kelayakan: ${r.overall_ok ? "LAYAK DIPROSES — Seluruh parameter akseptasi BSI Pensiun Berkah & Simas Pensiun terpenuhi." : "PERLU PENYESUAIAN — Terdapat parameter pembiayaan yang belum terpenuhi."}`
    ].join("\n");
  } else if (isBsi) {
    const sisaGajiPensiun = bsi.sisa_gaji_pensiun || (r.pension_salary - r.coop_installment);
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI BSI PRAPENSIUN (${sim.sim_no})`,
      `• Calon Debitur: ${r.name}${bsi.nip ? ` (NIP: ${bsi.nip})` : ""} usia ${r.age} tahun dengan status ${bsi.status_gaji_label || "Payroll"} pada produk ${bsi.sub_product_label || "Dekade Berkah"} (Akad ${bsi.akad || "MMQ"}).`,
      `• Plafond & Tenor: Plafond Rp${r.plafond.toLocaleString("id-ID")} dengan jangka waktu ${r.tenor} bulan (${bsi.active_months || 0} bln Aktif + ${bsi.pension_months || 0} bln Pensiun).`,
      `• Angsuran Pembiayaan: Angsuran saat Aktif PNS Rp${(bsi.active_installment || r.bank_installment).toLocaleString("id-ID")}/bln, Angsuran saat Pensiun Rp${(bsi.pension_installment || r.coop_installment).toLocaleString("id-ID")}/bln.`,
      `• Rincian Biaya: Administrasi (1%) Rp${r.proaq.toLocaleString("id-ID")}, Asuransi ${bsi.is_atribusi ? "-" : `Rp${r.risk.toLocaleString("id-ID")}`}, Materai Rp${r.admin_fee.toLocaleString("id-ID")}.`,
      `• Blokir Angsuran: Rp${r.retention.toLocaleString("id-ID")}${r.take_over > 0 ? `, Pelunasan Yang Lama Rp${(r.take_over || 0).toLocaleString("id-ID")}` : ""}.`,
      `• Hasil Akhir: Terima Bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan Sisa Gaji Pensiun Rp${sisaGajiPensiun.toLocaleString("id-ID")}.`,
      `• Rekomendasi Kelayakan: ${r.overall_ok ? "LAYAK DIPROSES — Seluruh parameter akseptasi pembiayaan BSI Prapensiun terpenuhi." : "PERLU PENYESUAIAN — Terdapat parameter pembiayaan yang belum terpenuhi."}`
    ].join("\n");
  } else if (isAms2) {
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI KOPERASI AMS2 (${sim.sim_no})`,
      `• Calon Debitur: ${r.name} (${r.age} tahun) masuk dalam kategori ${r.category} Koperasi AMS2.`,
      `• Plafond & Tenor: Pengajuan sebesar Rp${r.plafond.toLocaleString("id-ID")} selama ${r.tenor} bulan menghasilkan Angsuran Koperasi Rp${r.coop_installment.toLocaleString("id-ID")}/bln (DSR ${r.ratio_pct}%).`,
      `• Komponen Biaya: Provisi & Akuisisi (${r.proaq_pct ?? 13.5}%) Rp${r.proaq.toLocaleString("id-ID")}, Cadangan Risiko (${r.risk_pct}%) Rp${r.risk.toLocaleString("id-ID")}, Administrasi Rp${r.admin_fee.toLocaleString("id-ID")}.`,
      `• Pengurang: Retensi Angsuran (${r.retention_multiplier ?? 3}x) Rp${r.retention.toLocaleString("id-ID")} dan Take Over Rp${(r.take_over || 0).toLocaleString("id-ID")}.`,
      `• Pencairan Bersih: Debitur menerima dana bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan sisa gaji pensiun Rp${r.remaining_salary.toLocaleString("id-ID")}.`,
      `• Rekomendasi Kelayakan: ${r.overall_ok ? "LAYAK DIPROSES — Seluruh kriteria usia, DSR ≤ 95%, dan kelayakan pencairan Koperasi AMS2 terpenuhi." : "PERLU PENYESUAIAN — Mohon sesuaikan parameter pengajuan."}`
    ].join("\n");
  } else {
    summary = [
      `RINGKASAN EKSEKUTIF SIMULASI ${(r.bank_name || "MITRA BANK").toUpperCase()} (${sim.sim_no})`,
      `• Calon Debitur: ${r.name} (${r.age} tahun) pada produk ${r.category}.`,
      `• Plafond & Tenor: Fasilitas Rp${r.plafond.toLocaleString("id-ID")} dengan tenor ${r.tenor} bulan, angsuran bulanan Rp${r.coop_installment.toLocaleString("id-ID")} (DSR ${r.ratio_pct}%).`,
      `• Komponen Biaya: Biaya Provisi Rp${r.proaq.toLocaleString("id-ID")}, Asuransi Jiwa Rp${r.risk.toLocaleString("id-ID")}, ADM Bank Rp${r.admin_fee.toLocaleString("id-ID")}, Total Biaya Rp${r.total_fees.toLocaleString("id-ID")}.`,
      `• Pengurang: Blokir Angsuran Rp${r.retention.toLocaleString("id-ID")} dan Take Over Rp${(r.take_over || 0).toLocaleString("id-ID")}.`,
      `• Pencairan Bersih: Debitur menerima dana bersih Rp${r.net_disbursement.toLocaleString("id-ID")} dengan sisa gaji bulanan Rp${r.remaining_salary.toLocaleString("id-ID")}.`,
      `• Rekomendasi Kelayakan: ${r.overall_ok ? "LAYAK DIPROSES — Seluruh ketentuan perbankan terpenuhi." : "PERLU PENYESUAIAN — Mohon verifikasi ketentuan perbankan."}`
    ].join("\n");
  }

  res.json({ summary });
});

app.post("/api/simulations/:id/approve", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengajukan simulasi ini." });
  }
  if (sim.status === "draft" || sim.result?.is_draft) {
    return res.status(400).json({
      error_code: "SIMULATION_IS_DRAFT",
      detail: "Simulasi masih berstatus Draft Sementara. Buka kembali di Kalkulator untuk menyelesaikan perhitungan sebelum diajukan."
    });
  }
  if (sim.status === "cancelled") {
    return res.status(400).json({ detail: "Simulasi yang telah dibatalkan tidak dapat diajukan." });
  }
  if (sim.status === "approved" || store.applications.some((a) => a.sim_id === sim.id)) {
    return res.status(409).json({ detail: "Simulasi ini sudah pernah diajukan menjadi aplikasi." });
  }
  const asDraft = Boolean(req.body?.as_draft);
  const draftNote = String(req.body?.note || req.body?.draft_notes || "").trim();
  const noteErr = validateTextLengthLimit({ note: draftNote }, ["note"]);
  if (noteErr) return res.status(400).json({ detail: noteErr });

  const bni = sim.result?.bni_details;
  if (sim.bank_key === "bank_bni" && bni && (
    bni.underwriting_requires_verification ||
    requiresBniUnderwritingReview(bni.entry_age_years ?? sim.result.age, sim.input?.plafond || sim.result.plafond)
  )) {
    return res.status(409).json({ error_code: "BNI_UNDERWRITING_REVIEW_REQUIRED", detail: BNI_UNDERWRITING_REVIEW_MESSAGE });
  }
  if (!sim.result || sim.result.overall_ok !== true) {
    return res.status(400).json({
      detail: "Simulasi tidak memenuhi syarat kelayakan (overall_ok = false) dan tidak dapat diajukan ke proses berkas."
    });
  }
  if (
    !Number.isFinite(Number(sim.result.plafond)) ||
    Number(sim.result.plafond) <= 0 ||
    !Number.isFinite(Number(sim.result.net_disbursement)) ||
    Number(sim.result.net_disbursement) <= 0
  ) {
    return res.status(400).json({ detail: "Nilai plafond atau terima bersih tidak valid untuk pengajuan." });
  }

  const newApp = withTransaction(() => {
    let lead = sim.lead_id ? store.leads.find((l) => l.id === sim.lead_id) : null;
    const assignedMktUser =
      resolveAssignedMarketingUser(store, sim.marketing_id) ||
      resolveAssignedMarketingUser(store, lead?.assigned_to) ||
      resolveAssignedMarketingUser(store, sim.created_by) ||
      (req.user.role === "marketing" ? req.user : null);

    const smContextId =
      req.user.role === "sales_manager"
        ? req.user.id
        : (sim.sales_manager_id || lead?.sales_manager_id || null);
    const smContextName =
      req.user.role === "sales_manager"
        ? req.user.name
        : (sim.sales_manager_name || lead?.sales_manager_name || null);

    const smInfo = assignedMktUser
      ? (req.user.role === "sales_manager"
          ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
          : resolveSmForMarketing(store, assignedMktUser, smContextId, smContextName))
      : resolveSmForMarketing(store, null, smContextId, smContextName);

    const isDirectSm = !assignedMktUser && Boolean(smInfo.sales_manager_id);
    const resolvedBranch = normalizeBranch(sim.branch || req.user.branch || lead?.branch || "BANDUNG");
    const inferredCity = inferCityFromLeadContext(req.body?.city || null, resolvedBranch) || (getCitiesForBranch(resolvedBranch)[0] || "Kota Bandung");

    if (!lead) {
      const contacts = resolveLeadContacts({
        phone: req.body?.phone || "081200000000",
        mobile_phone: req.body?.mobile_phone || req.body?.phone || "081200000000"
      });
      lead = {
        id: `lead-${crypto.randomUUID()}`,
        name: sim.result.name,
        nopen: sim.input?.nopen || "",
        nip: sim.input?.nip || "",
        birth_date: sim.result.birth_date || "1955-01-01",
        age: sim.result.age,
        phone: contacts.phone || "081200000000",
        mobile_phone: contacts.mobile_phone || contacts.phone || "081200000000",
        telephone: contacts.telephone || "",
        city: inferredCity,
        branch: resolvedBranch,
        pension_salary: sim.result.salary,
        status: asDraft ? "tertarik" : "proses",
        owner_type: isDirectSm ? "sales_manager" : "marketing",
        follow_up_date: todayWibIso(),
        source: "Kalkulator Simulasi",
        assigned_to: isDirectSm ? null : (assignedMktUser ? assignedMktUser.id : (sim.created_by || req.user.id)),
        assigned_name: isDirectSm ? null : (assignedMktUser ? assignedMktUser.name : (sim.created_by_name || req.user.name)),
        sales_manager_id: smInfo.sales_manager_id,
        sales_manager_name: smInfo.sales_manager_name,
        notes: asDraft
          ? (draftNote || `Draft pengajuan dari simulasi ${sim.sim_no}`)
          : `Dibuat otomatis dari persetujuan simulasi ${sim.sim_no}`,
        activities: [],
        documents: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      store.leads.unshift(lead);
      sim.lead_id = lead.id;
    } else {
      if (!asDraft) {
        lead.status = "proses";
      } else if (lead.status === "baru") {
        lead.status = "tertarik";
      }
      if (isDirectSm) {
        lead.owner_type = "sales_manager";
      }
      lead.updated_at = new Date().toISOString();
      if (!lead.sales_manager_id && smInfo.sales_manager_id) {
        lead.sales_manager_id = smInfo.sales_manager_id;
        lead.sales_manager_name = smInfo.sales_manager_name;
      }
    }

    sim.status = "approved";
    const ym = yearMonthWibCompact();
    const nextAppNo = nextApplicationNo(store, ym);
    const partnerCfg = store.partner_parameters[sim.bank_key] || store.partner_parameters.ams2;

    const fallbackCreatorId = sim.created_by || req.user.id;
    const fallbackCreator = store.users.find((u) => u.id === fallbackCreatorId);

    const createdApp = {
      id: `app-${crypto.randomUUID()}`,
      app_no: nextAppNo,
      sim_id: sim.id,
      lead_id: lead.id,
      lead_name: lead.name,
      is_draft: asDraft,
      draft_notes: draftNote,
      owner_type: isDirectSm ? "sales_manager" : "marketing",
      marketing_id: isDirectSm
        ? null
        : (assignedMktUser ? assignedMktUser.id : (fallbackCreator ? fallbackCreator.id : fallbackCreatorId)),
      marketing_name: isDirectSm
        ? ""
        : (assignedMktUser ? assignedMktUser.name : (fallbackCreator ? fallbackCreator.name : (sim.created_by_name || req.user.name))),
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      branch: resolvedBranch,
      bank_key: sim.bank_key || "ams2",
      bank_name: sim.bank_key === "bank_bni" ? sim.result.bank_name || partnerCfg.name : partnerCfg.name,
      debtor_type: sim.result.category,
      dapem: sim.dapem || "TASPEN",
      plafond: sim.result.plafond,
      tenor: sim.result.tenor,
      stage: "upload_dokumen",
      stage_index: 0,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: req.user.name, at: new Date().toISOString() }
      },
      pending: {
        party: isDirectSm ? "sales_manager" : "marketing",
        type: asDraft ? "draft" : "upload_dokumen",
        note: asDraft
          ? (draftNote || "Draft Pengajuan tersimpan. Lengkapi data/8 dokumen nasabah lalu klik Ajukan untuk Pemeriksaan.")
          : "Unggah 8 dokumen wajib (PDF) lalu klik Ajukan untuk Pemeriksaan."
      },
      rejected: false,
      reject_reason: null,
      booking: null,
      checklist: DOC_TEMPLATE.map((d) => ({
        ...d,
        status: null,
        filename: null,
        uploaded_at: null,
        versions: 0,
        note: ""
      })),
      history: [
        {
          id: `h-${crypto.randomUUID()}`,
          action: asDraft ? "saved_draft" : "created",
          note: asDraft
            ? `Pengajuan disimpan sebagai Draft dari simulasi ${sim.sim_no}${draftNote ? ` (${draftNote})` : ""}`
            : `Pengajuan dibuat dari persetujuan simulasi ${sim.sim_no}`,
          user_name: req.user.name,
          role: req.user.role,
          at: new Date().toISOString()
        }
      ],
      created_at: new Date().toISOString()
    };

    store.applications.unshift(createdApp);
    syncApplicationLead(store, createdApp.lead_id, createdApp.created_at);
    addAuditLog(
      req.user,
      asDraft ? "approve_simulation_as_draft" : "approve_simulation",
      createdApp.app_no,
      asDraft
        ? `Menyimpan ${sim.sim_no} sebagai Draft Pengajuan ${createdApp.app_no}`
        : `Menyetujui ${sim.sim_no} menjadi pengajuan ${createdApp.app_no}`,
      req.ip
    );
    return createdApp;
  });

  res.json(serializeApplicationForUser(newApp, null, store, req.user));
});

app.post("/api/simulations/:id/cancel", requireAuth, (req, res) => {
  const store = getStore();
  const sim = store.simulations.find((s) => s.id === req.params.id);
  if (!sim) return res.status(404).json({ detail: "Simulasi tidak ditemukan" });
  if (!canAccessSimulation(req.user, sim, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk membatalkan simulasi ini." });
  }
  if (sim.status === "approved") {
    return res.status(400).json({ detail: "Simulasi yang sudah diajukan tidak dapat dibatalkan dari menu simulasi." });
  }
  withTransaction(() => {
    sim.status = "cancelled";
    addAuditLog(req.user, "cancel_simulation", sim.sim_no, `Membatalkan kelanjutan pengajuan simulasi ${sim.sim_no}`, req.ip);
  });
  res.json({ ok: true });
});

// ============================================================================
// 5. LEADS & IMPORTS
// ============================================================================
const VALID_LEAD_STATUSES = ["baru", "tertarik", "follow_up", "proses", "berhasil", "gagal"];
const MARKETING_LEAD_ALLOWED_FIELDS = [
  "status",
  "follow_up_date",
  "notes",
  "phone",
  "mobile_phone",
  "telephone",
  "city",
  "birth_date",
  "nopen",
  "nip",
  "pension_salary"
];
const LEAD_STRING_FIELDS = [
  "name",
  "phone",
  "mobile_phone",
  "telephone",
  "city",
  "birth_date",
  "nopen",
  "nip",
  "notes",
  "source",
  "follow_up_date",
  "branch",
  "assigned_to",
  "status"
];
const ADMIN_LEAD_ALLOWED_FIELDS = [
  ...MARKETING_LEAD_ALLOWED_FIELDS,
  "name",
  "branch",
  "source",
  "assigned_to"
];

function serializeLeadForResponse(lead, protectedSets = null) {
  if (!lead) return null;
  const contacts = resolveLeadContacts(lead);
  const base = {
    ...lead,
    phone: contacts.phone,
    mobile_phone: contacts.mobile_phone,
    telephone: contacts.telephone,
    city_label: formatCanonicalCity(lead.city, lead.branch)
  };
  if (protectedSets) {
    const prot = getLeadDeleteProtection(lead, protectedSets);
    base.can_delete = !prot.protected;
    base.delete_protection_code = prot.code;
    base.delete_protection_reason = prot.detail;
  }
  return base;
}

function getLeadDeleteProtection(lead, protectedSets) {
  if (!lead) {
    return { protected: true, code: "INVALID_LEAD", detail: "Data lead tidak valid." };
  }
  if (protectedSets?.appLeadIds?.has(lead.id)) {
    return { protected: true, code: "HAS_APPLICATION", detail: "Lead sudah memiliki data pengajuan kredit." };
  }
  if (protectedSets?.claimLeadIds?.has(lead.id)) {
    return { protected: true, code: "HAS_CLAIM", detail: "Lead sudah memiliki data klaim insentif." };
  }
  if (protectedSets?.approvedSimLeadIds?.has(lead.id)) {
    return { protected: true, code: "HAS_APPROVED_SIMULATION", detail: "Lead memiliki simulasi yang sudah disetujui." };
  }
  if (lead.status === "proses") {
    return { protected: true, code: "STATUS_PROSES", detail: "Lead berstatus 'Proses' tidak dapat dihapus." };
  }
  if (lead.status === "berhasil") {
    return { protected: true, code: "STATUS_BERHASIL", detail: "Lead berstatus 'Berhasil / Cair' tidak dapat dihapus." };
  }
  return { protected: false, code: null, detail: null };
}

function validateLeadDeleteReason(rawReason) {
  if (rawReason === undefined || rawReason === null || typeof rawReason !== "string") {
    return { ok: false, error: "Alasan penghapusan wajib diisi (5–240 karakter)." };
  }
  const clean = sanitizeCellValue(rawReason).replace(/[<>]/g, "").trim();
  if (clean.length < 5 || clean.length > 240) {
    return { ok: false, error: "Alasan penghapusan wajib terdiri dari 5 hingga 240 karakter." };
  }
  return { ok: true, value: clean };
}

function collectReferencedUploadIdsExcludingLeads(store, deletingLeadIdSet) {
  const referenced = new Set();
  for (const appItem of store.applications || []) {
    for (const doc of appItem.checklist || []) {
      const fid = documentFileId(appItem, doc);
      if (fid) referenced.add(fid);
      if (Array.isArray(doc.version_history)) {
        for (const ver of doc.version_history) {
          if (ver?.file_id) referenced.add(ver.file_id);
        }
      }
    }
  }
  for (const claim of store.claims || []) {
    if (claim.booking_file_id) referenced.add(claim.booking_file_id);
    if (claim.payment_file_id) referenced.add(claim.payment_file_id);
    if (claim.id) {
      referenced.add(`${claim.id}-booking`);
      referenced.add(`${claim.id}-payment`);
    }
  }
  for (const otherLead of store.leads || []) {
    if (!otherLead || deletingLeadIdSet.has(otherLead.id)) continue;
    for (const doc of otherLead.documents || []) {
      if (doc?.id) referenced.add(doc.id);
    }
  }
  return referenced;
}

function purgeLeadsInStore(store, leadsToDelete) {
  const deletingIds = new Set(leadsToDelete.map((l) => l.id));
  const referencedDocIds = collectReferencedUploadIdsExcludingLeads(store, deletingIds);
  const deletedFileIds = new Set();

  for (const lead of leadsToDelete) {
    for (const doc of lead.documents || []) {
      if (doc?.id && !referencedDocIds.has(doc.id) && !deletedFileIds.has(doc.id)) {
        deleteUploadedFile(doc.id);
        deletedFileIds.add(doc.id);
      }
    }
  }

  let unlinkedSimulationsCount = 0;
  for (const sim of store.simulations || []) {
    if (sim?.lead_id && deletingIds.has(sim.lead_id)) {
      sim.lead_id = null;
      unlinkedSimulationsCount += 1;
    }
  }

  for (const lr of store.lead_requests || []) {
    if (Array.isArray(lr.allocated_lead_ids)) {
      lr.allocated_lead_ids = lr.allocated_lead_ids.filter((id) => !deletingIds.has(id));
    }
  }

  store.leads = (store.leads || []).filter((l) => !deletingIds.has(l.id));
  return {
    deleted_ids: leadsToDelete.map((l) => l.id),
    deleted_files_count: deletedFileIds.size,
    unlinked_simulations_count: unlinkedSimulationsCount
  };
}

function getMarketingDailyQuotaState(store, userId, todayIso) {
  const dailyLimit = 5;
  const requests = (store?.lead_requests || []).filter((r) => r.requester_id === userId);
  const pendingRequest = requests.find((r) => r.status === "PENDING") || null;
  const pendingRequestedCount = pendingRequest ? Number(pendingRequest.requested_count || 0) : 0;

  let approvedRequestsCount = 0;
  let hasApprovedRequestToday = false;
  for (const r of requests) {
    if (
      r.status === "APPROVED" &&
      isoTimestampToWibDate(r.processed_at || r.created_at || "") === todayIso
    ) {
      hasApprovedRequestToday = true;
      approvedRequestsCount += Number(r.allocated_count || r.requested_count || 0);
    }
  }

  let selfCityClaimsCount = 0;
  for (const l of store?.leads || []) {
    if (!Array.isArray(l.activities)) continue;
    for (const act of l.activities) {
      if (
        act &&
        act.type === "self_city_claim" &&
        act.actor_id === userId &&
        isoTimestampToWibDate(act.created_at || "") === todayIso
      ) {
        selfCityClaimsCount += 1;
      }
    }
  }

  const usedToday = approvedRequestsCount + selfCityClaimsCount;
  const reservedToday = usedToday + pendingRequestedCount;
  const remainingForClaim = Math.max(0, dailyLimit - reservedToday);
  const remainingForRequest =
    !pendingRequest && !hasApprovedRequestToday ? Math.max(0, dailyLimit - usedToday) : 0;

  return {
    dailyLimit,
    myRequests: requests,
    pendingRequest,
    pendingRequestedCount,
    hasApprovedRequestToday,
    approvedRequestsCount,
    selfCityClaimsCount,
    usedToday,
    reservedToday,
    remainingForClaim,
    remainingForRequest
  };
}

function countTodayMarketingSelfAllocations(store, userId, todayIso) {
  return getMarketingDailyQuotaState(store, userId, todayIso).reservedToday;
}

function isEligiblePoolLeadForMarketing(store, mktUser, lead) {
  if (!mktUser || !lead || lead.assigned_to || isDirectSmOwnedLead(lead)) return false;
  const userBranch = normalizeBranch(mktUser.branch);
  if (!userBranch || userBranch === "PUSAT" || userBranch === "PUSAT JAKARTA") return false;
  if (normalizeBranch(lead.branch) !== userBranch) return false;
  if (lead.sales_manager_id && lead.sales_manager_id !== mktUser.manager_id) return false;
  if (!canBsiUserAccessLead(mktUser, lead, store)) return false;
  return true;
}

app.get("/api/leads/meta", requireAuth, (req, res) => {
  const store = getStore();
  const visibleLeads = scopeLeads(store, req.user);
  const branches = Array.from(new Set(visibleLeads.map((l) => l.branch).filter(Boolean)));

  const cityCounts = new Map();
  let emptyCityCount = 0;
  for (const l of visibleLeads) {
    const cityLabel = formatCanonicalCity(l.city, l.branch);
    if (!cityLabel) {
      emptyCityCount += 1;
      continue;
    }
    const key = normalizeCityKey(cityLabel);
    if (!cityCounts.has(key)) {
      cityCounts.set(key, { value: cityLabel, label: cityLabel, count: 0 });
    }
    cityCounts.get(key).count += 1;
  }
  const cities = Array.from(cityCounts.values()).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  );
  if (emptyCityCount > 0) {
    cities.push({ value: "__empty", label: "Belum Ada Kota", count: emptyCityCount });
  }

  const marketers = store.users
    .filter((u) => {
      if (u.role !== "marketing" || u.active === false) return false;
      if (!canAccessBranch(req.user, u.branch) || !canAccessUserScope(req.user, u)) return false;
      if (req.user.role === "sales_manager") {
        return isMarketingInSmTeam(store, req.user, u.id);
      }
      return true;
    })
    .map((u) => {
      const mgr = u.manager_id ? store.users.find((m) => m.id === u.manager_id) : null;
      return {
        id: u.id,
        name: u.name,
        branch: normalizeBranch(u.branch),
        domicile_city: formatCanonicalCity(u.domicile_city || "", u.branch),
        bank_scope: u.bank_scope || "all_bank",
        manager_id: u.manager_id || null,
        manager_name: mgr ? mgr.name : (u.manager_name || null)
      };
    });
  const sales_managers = store.users
    .filter((u) => {
      if (u.role !== "sales_manager" || u.active === false) return false;
      if (!canAccessBranch(req.user, u.branch) || !canAccessUserScope(req.user, u)) return false;
      if (req.user.role === "sales_manager") {
        return u.id === req.user.id;
      }
      return true;
    })
    .map((u) => ({
      id: u.id,
      name: u.name,
      branch: normalizeBranch(u.branch),
      domicile_city: formatCanonicalCity(u.domicile_city || "", u.branch),
      bank_scope: u.bank_scope || "all_bank"
    }));

  const userBranchNorm = normalizeBranch(req.user.branch);
  const branch_cities = getCitiesForBranch(
    userBranchNorm,
    cities.filter((c) => c.value !== "__empty").map((c) => c.label)
  );

  let pool_summary = null;
  if (req.user.role === "marketing") {
    const todayIso = todayWibIso();
    const eligiblePool = (store.leads || []).filter((l) => isEligiblePoolLeadForMarketing(store, req.user, l));
    const poolCityMap = new Map();
    let emptyPoolCount = 0;

    for (const l of eligiblePool) {
      const cLabel = formatCanonicalCity(l.city, l.branch);
      const age = Number(l.age || 0);
      if (!cLabel) {
        emptyPoolCount += 1;
        continue;
      }
      const cKey = normalizeCityKey(cLabel);
      if (!poolCityMap.has(cKey)) {
        poolCityMap.set(cKey, {
          value: cLabel,
          city: cLabel,
          count: 0,
          prapen_count: 0,
          pensiun_count: 0
        });
      }
      const entry = poolCityMap.get(cKey);
      entry.count += 1;
      if (age >= 50 && age <= 59) entry.prapen_count += 1;
      else if (age >= 60) entry.pensiun_count += 1;
    }

    const poolCities = Array.from(poolCityMap.values()).sort(
      (a, b) => b.count - a.count || a.city.localeCompare(b.city)
    );
    if (emptyPoolCount > 0) {
      poolCities.push({
        value: "__empty",
        city: "Kota Lainnya / Belum Terisi",
        count: emptyPoolCount,
        prapen_count: 0,
        pensiun_count: 0
      });
    }

    const quota = getMarketingDailyQuotaState(store, req.user.id, todayIso);
    const myLeads = (store.leads || []).filter((l) => l.assigned_to === req.user.id);
    const untouchedCount = myLeads.filter((l) => l.status === "baru" && !hasRealFollowUpActivity(l)).length;

    pool_summary = {
      branch: userBranchNorm,
      domicile_city: formatCanonicalCity(req.user.domicile_city || "", userBranchNorm),
      total_available: eligiblePool.length,
      cities: poolCities,
      daily_limit: quota.dailyLimit,
      used_today: quota.usedToday,
      pending_requested_count: quota.pendingRequestedCount,
      remaining_today: quota.remainingForClaim,
      untouched_leads_count: untouchedCount,
      can_claim_today: quota.remainingForClaim > 0 && untouchedCount <= 15 && eligiblePool.length > 0
    };
  }

  res.json({
    branches,
    cities,
    branch_cities,
    branch_cities_map: BRANCH_CITIES,
    pool_summary,
    marketers,
    sales_managers,
    master_branches: MASTER_BRANCHES,
    kanwil_branches: KANWIL_BRANCHES
  });
});

app.get("/api/leads", requireAuth, (req, res) => {
  const store = getStore();
  let list = scopeLeads(store, req.user);
  const { q, status, branch, city, assigned, follow_up, manager_id } = req.query;
  const page = parseBoundedPage(req.query.page);
  const pageSize = parseBoundedPageSize(req.query.page_size, 10);
  const todayIso = todayWibIso();

  if (q) {
    const sq = String(q).toLowerCase();
    list = list.filter((l) => {
      const contacts = resolveLeadContacts(l);
      return (
        String(l.name || "").toLowerCase().includes(sq) ||
        String(contacts.phone || "").toLowerCase().includes(sq) ||
        String(contacts.mobile_phone || "").toLowerCase().includes(sq) ||
        String(contacts.telephone || "").toLowerCase().includes(sq) ||
        String(l.nopen || "").toLowerCase().includes(sq) ||
        String(formatCanonicalCity(l.city, l.branch) || l.city || "").toLowerCase().includes(sq)
      );
    });
  }
  if (manager_id === "unassigned_sm") {
    list = list.filter(
      (l) =>
        !l.sales_manager_id &&
        (!l.assigned_to || !store.users.some((u) => u.id === l.assigned_to && u.manager_id))
    );
  } else if (manager_id) {
    list = list.filter(
      (l) =>
        l.sales_manager_id === manager_id ||
        (l.assigned_to && store.users.some((u) => u.id === l.assigned_to && u.manager_id === manager_id))
    );
  }
  if (status) list = list.filter((l) => l.status === status);
  if (branch) list = list.filter((l) => l.branch === branch);
  if (city) {
    if (city === "__empty") {
      list = list.filter((l) => formatCanonicalCity(l.city, l.branch) === "");
    } else {
      list = list.filter((l) => doCitiesMatch(l.city, String(city), l.branch));
    }
  }
  if (assigned === "unassigned") list = list.filter((l) => !l.assigned_to);
  else if (assigned) list = list.filter((l) => l.assigned_to === assigned);
  if (follow_up === "today") list = list.filter((l) => l.follow_up_date === todayIso);
  else if (follow_up === "overdue") list = list.filter((l) => l.follow_up_date && l.follow_up_date < todayIso);

  const total = list.length;
  const protectedSets = isGlobalBranchScope(req.user) ? buildProtectedLeadSets(store) : null;
  const items = list
    .slice((page - 1) * pageSize, page * pageSize)
    .map((l) => serializeLeadForResponse(l, protectedSets));
  res.json({ items, total, page, page_size: pageSize });
});

app.post("/api/leads", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const store = getStore();
  const body = req.body || {};
  for (const key of ["name", "phone", "mobile_phone", "telephone", "city", "branch", "source", "nopen", "nip"]) {
    if (body[key] !== undefined && body[key] !== null && typeof body[key] !== "string") {
      return res.status(400).json({ detail: `Format field '${key}' tidak valid.` });
    }
  }
  if (body.name !== undefined && body.name !== null && containsHtmlAngleBrackets(body.name)) {
    return res.status(400).json({ detail: "Nama nasabah tidak boleh mengandung karakter HTML (< atau >)." });
  }
  if (body.city !== undefined && body.city !== null && containsHtmlAngleBrackets(body.city)) {
    return res.status(400).json({ detail: "Kota / domisili tidak boleh mengandung karakter HTML (< atau >)." });
  }
  const err = validateNonNegativeFields(body, ["pension_salary"]);
  if (err) return res.status(400).json({ detail: err });
  const textErr = validateTextLengthLimit(body, ["notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });

  const contacts = parseLeadContacts({
    rawMobile: body.mobile_phone,
    rawTelephone: body.telephone,
    rawPhone: body.phone
  });
  if (!contacts.phone && !String(body.nopen || "").trim() && !String(body.nip || "").trim()) {
    return res.status(400).json({ detail: "Isi minimal salah satu kontak nasabah (Nomor HP atau Nomor Telepon)." });
  }

  const targetBranch = normalizeBranch(body.branch || req.user.branch || "BANDUNG");
  if (!canAccessBranch(req.user, targetBranch)) {
    return res.status(403).json({ detail: "Anda tidak dapat membuat lead untuk cabang lain." });
  }

  const marketer = body.assigned_to ? store.users.find((u) => u.id === body.assigned_to) : null;
  if (body.assigned_to && (!marketer || marketer.role !== "marketing")) {
    return res.status(400).json({ detail: "Marketing yang dipilih tidak valid." });
  }
  if (marketer && !canAccessBranch(req.user, marketer.branch)) {
    return res.status(403).json({ detail: "Marketing yang dipilih berada di luar cakupan cabang Anda." });
  }
  if (marketer && !isGlobalBranchScope(req.user) && normalizeBranch(marketer.branch) !== targetBranch) {
    return res.status(400).json({ detail: "Marketing yang dipilih harus berasal dari cabang yang sama dengan lead." });
  }
  if (req.user.role === "sales_manager" && marketer && !isMarketingInSmTeam(store, req.user, marketer.id)) {
    return res.status(403).json({
      detail: "Sales Manager hanya dapat menugaskan prospek kepada Marketing di bawah supervisinya sendiri."
    });
  }

  const smInfo =
    req.user.role === "sales_manager"
      ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
      : resolveSmForMarketing(store, marketer, body.sales_manager_id || null, body.sales_manager_name || null);

  const ageObj = body.birth_date ? computeAgeDetail(body.birth_date) : { years: 65 };
  const resolvedCity = sanitizePersonOrPlaceName(body.city || "");
  const cleanName = sanitizePersonOrPlaceName(body.name || "CALON DEBITUR BARU") || "CALON DEBITUR BARU";
  const cleanNotes = sanitizeCellValue(body.notes || "").replace(/[<>]/g, "").trim();
  const cleanSource = sanitizeCellValue(body.source || "Input Manual").replace(/[<>]/g, "").trim() || "Input Manual";
  const cleanNopen = sanitizeCellValue(body.nopen || "").replace(/[<>]/g, "").trim();
  const cleanNip = sanitizeCellValue(body.nip || body.nopen || "").replace(/[<>]/g, "").trim();

  const lead = withTransaction(() => {
    const createdLead = {
      id: `lead-${crypto.randomUUID()}`,
      name: cleanName,
      phone: contacts.phone,
      mobile_phone: contacts.mobile_phone,
      telephone: contacts.telephone,
      nopen: cleanNopen,
      nip: cleanNip,
      birth_date: body.birth_date || null,
      age: ageObj.years,
      pension_salary: Number(body.pension_salary || 0),
      city: resolvedCity,
      branch: targetBranch,
      source: cleanSource,
      status: "baru",
      follow_up_date: body.follow_up_date || todayWibIso(),
      assigned_to: marketer ? marketer.id : null,
      assigned_name: marketer ? marketer.name : null,
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      notes: cleanNotes,
      activities: [],
      documents: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    store.leads.unshift(createdLead);
    addAuditLog(req.user, "create_lead", createdLead.name, `Menambahkan lead baru ${createdLead.name} (${createdLead.branch})`, req.ip);
    return createdLead;
  });
  res.json(serializeLeadForResponse(lead));
});

// ============================================================================
// MARKETING SELF-PICK BY CITY & CENTRAL RECALL / AUTO-DISTRIBUTION ENDPOINTS
// ============================================================================
app.post("/api/leads/claim-by-city", requireAuth, requireRoles("marketing"), (req, res) => {
  const actor = currentActor(req);
  const store = getStore();
  const body = req.body || {};

  const requestedCount =
    body.count !== undefined && body.count !== null ? Number(body.count) : 5;
  if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > 5) {
    return res.status(400).json({
      detail: "Jumlah database yang diambil harus berupa angka bulat antara 1 hingga 5 data."
    });
  }

  const userBranch = normalizeBranch(actor.branch);
  if (!userBranch || userBranch === "PUSAT") {
    return res.status(400).json({
      detail: "Akun Anda belum memiliki penugasan kantor cabang resmi. Hubungi Admin Operasional."
    });
  }

  const rawCity = typeof body.city === "string" ? body.city.trim() : "";
  const saveAsDomicile = body.save_as_domicile !== false;
  const isSpecificCity = Boolean(rawCity && rawCity !== "__all" && rawCity !== "__empty");
  const domCheck = isSpecificCity
    ? validateDomicileCityForBranch(rawCity, userBranch, false)
    : { ok: true, value: "" };

  if (isSpecificCity && !domCheck.ok) {
    // Izinkan klaim nama kelurahan/kecamatan lokal yang nyata berada di Pool cabang Marketing sendiri
    // (mis. "Pagar Batu", "Ujung Padang", "Banjar" di Cabang PEMATANGSIANTAR) meski memuat kata alias cabang lain.
    const hasMatchingOwnBranchPool = (store.leads || []).some(
      (l) => isEligiblePoolLeadForMarketing(store, actor, l) && doCitiesMatch(l.city, rawCity, l.branch)
    );
    if (!hasMatchingOwnBranchPool) {
      return res.status(400).json({ detail: domCheck.error });
    }
  }

  const todayIso = todayWibIso();
  const usedToday = countTodayMarketingSelfAllocations(store, actor.id, todayIso);
  const remainingToday = Math.max(0, 5 - usedToday);
  if (remainingToday <= 0) {
    return res.status(400).json({
      detail: "Kuota pengambilan database mandiri hari ini (maksimal 5 data/hari) telah terpenuhi. Silakan ambil kembali besok."
    });
  }

  const myLeads = (store.leads || []).filter((l) => l.assigned_to === actor.id);
  const untouchedCount = myLeads.filter((l) => l.status === "baru" && !hasRealFollowUpActivity(l)).length;
  if (untouchedCount > 15) {
    return res.status(400).json({
      detail: `Anda masih memiliki ${untouchedCount} prospek berstatus 'Baru' yang belum di-follow up. Tindak lanjuti terlebih dahulu sebelum mengambil database baru.`
    });
  }

  const targetSegment = String(body.target_segment || "all").trim();
  const maxTake = Math.min(requestedCount, remainingToday);

  const outcome = withTransaction(() => {
    const freshUser = store.users.find((u) => u.id === actor.id);
    if (!freshUser || freshUser.active === false) {
      return { ok: false, status: 403, error: "Akun tidak aktif." };
    }

    // Re-check kuota di dalam transaksi
    const txUsed = countTodayMarketingSelfAllocations(store, freshUser.id, todayIso);
    const txRemaining = Math.max(0, 5 - txUsed);
    if (txRemaining <= 0) {
      return { ok: false, status: 400, error: "Kuota harian (5 data) telah habis." };
    }

    if (saveAsDomicile && isSpecificCity && domCheck.ok) {
      freshUser.domicile_city = domCheck.value || formatCanonicalCity(rawCity, userBranch) || sanitizeCellValue(rawCity);
    }

    const matchCityFilter = (l) => {
      if (!isEligiblePoolLeadForMarketing(store, freshUser, l)) return false;
      if (!rawCity || rawCity === "__all") return true;
      if (rawCity === "__empty") return formatCanonicalCity(l.city, l.branch) === "";
      return doCitiesMatch(l.city, rawCity, l.branch);
    };

    let candidates = (store.leads || []).filter((l) => {
      if (!matchCityFilter(l)) return false;
      const age = Number(l.age || 0);
      if (targetSegment === "prapen") return age >= 50 && age <= 59;
      if (targetSegment === "pensiun") return age >= 60;
      return true;
    });

    if (candidates.length === 0 && targetSegment !== "all") {
      candidates = (store.leads || []).filter((l) => matchCityFilter(l));
    }

    if (candidates.length === 0) {
      const cityDesc = rawCity && rawCity !== "__all" ? ` untuk daerah ${rawCity === "__empty" ? "Tanpa Kota" : rawCity}` : "";
      return {
        ok: false,
        status: 400,
        error: `Stok database belum ditugaskan di Cabang ${userBranch}${cityDesc} saat ini sedang kosong.`
      };
    }

    // Prioritaskan antrean SM pembina terlebih dahulu
    if (freshUser.manager_id) {
      candidates.sort((a, b) => {
        const aOwn = a.sales_manager_id === freshUser.manager_id ? 0 : 1;
        const bOwn = b.sales_manager_id === freshUser.manager_id ? 0 : 1;
        return aOwn - bOwn;
      });
    }

    const picked = candidates.slice(0, Math.min(maxTake, txRemaining));
    const nowIso = new Date().toISOString();
    const smInfo = resolveSmForMarketing(store, freshUser);
    const cityChosenLabel =
      rawCity && rawCity !== "__all"
        ? (rawCity === "__empty" ? "Tanpa Kota Spesifik" : formatCanonicalCity(rawCity, userBranch) || rawCity)
        : "Semua Kota Cabang";

    for (const lead of picked) {
      lead.owner_type = "marketing";
      lead.assigned_to = freshUser.id;
      lead.assigned_name = freshUser.name;
      lead.sales_manager_id = smInfo.sales_manager_id;
      lead.sales_manager_name = smInfo.sales_manager_name;
      lead.updated_at = nowIso;
      for (const s of store.simulations || []) {
        if (s.lead_id === lead.id && s.status === "saved" && !s.marketing_id) {
          s.marketing_id = freshUser.id;
          s.sales_manager_id = smInfo.sales_manager_id;
          s.sales_manager_name = smInfo.sales_manager_name;
        }
      }
      if (!Array.isArray(lead.activities)) lead.activities = [];
      lead.activities.unshift({
        id: `act-${crypto.randomUUID()}`,
        type: "self_city_claim",
        actor_id: freshUser.id,
        user_name: freshUser.name,
        notes: `Diambil mandiri oleh Marketing ${freshUser.name} berdasarkan pilihan daerah (${cityChosenLabel})`,
        created_at: nowIso
      });
    }

    addAuditLog(
      freshUser,
      "claim_leads_by_city",
      cityChosenLabel,
      `Marketing ${freshUser.name} memilih & mengambil ${picked.length} leads daerah '${cityChosenLabel}' (${userBranch})`,
      req.ip
    );

    return {
      ok: true,
      allocated_count: picked.length,
      city: cityChosenLabel,
      domicile_city: freshUser.domicile_city || "",
      remaining_today: Math.max(0, txRemaining - picked.length),
      leads: picked.map(serializeLeadForResponse)
    };
  });

  if (!outcome.ok) {
    return res.status(outcome.status || 400).json({ detail: outcome.error });
  }
  res.json(outcome);
});

app.get(
  "/api/leads/distribution-overview",
  requireAuth,
  requireRoles("super_admin", "admin_ops"),
  (req, res) => {
    const store = getStore();
    const filterBranch = req.query?.branch ? normalizeBranch(String(req.query.branch)) : "";
    const wf = buildWorkforceProductivity(store, {
      isDirectSmApplicationFn: isDirectSmApplication
    });

    const poolByBranch = {};
    const poolByCity = {};
    let totalPool = 0;

    for (const l of store.leads || []) {
      if (l.assigned_to || l.sales_manager_id || isDirectSmOwnedLead(l)) continue;
      const br = normalizeBranch(l.branch) || "LAINNYA";
      if (filterBranch && br !== filterBranch) continue;
      totalPool += 1;
      poolByBranch[br] = (poolByBranch[br] || 0) + 1;
      const ct = formatCanonicalCity(l.city, br) || "Tanpa Kota Spesifik";
      const key = `${br}::${ct}`;
      if (!poolByCity[key]) {
        poolByCity[key] = { branch: br, city: ct, value: ct === "Tanpa Kota Spesifik" ? "__empty" : ct, count: 0 };
      }
      poolByCity[key].count += 1;
    }

    const recallUnproductivePreview = planOrExecuteRecall(
      store,
      {
        dry_run: true,
        branch: filterBranch,
        source_scope: "unproductive_only",
        include_stalled_followup: false,
        min_idle_days: 0
      },
      { isDirectSmApplicationFn: isDirectSmApplication }
    );

    const recallAllPreview = planOrExecuteRecall(
      store,
      {
        dry_run: true,
        branch: filterBranch,
        source_scope: "all_assigned",
        include_stalled_followup: false,
        min_idle_days: 0
      },
      { isDirectSmApplicationFn: isDirectSmApplication }
    );

    const marketers = filterBranch
      ? wf.marketers.filter((m) => m.branch === filterBranch)
      : wf.marketers;
    const sales_managers = filterBranch
      ? wf.sales_managers.filter((sm) => sm.branch === filterBranch)
      : wf.sales_managers;

    res.json({
      total_pool: totalPool,
      pool_by_branch: poolByBranch,
      pool_cities: Object.values(poolByCity).sort((a, b) => b.count - a.count),
      recallable_unproductive_count: recallUnproductivePreview.recalled_count,
      recallable_all_baru_count: recallAllPreview.recalled_count,
      protected_leads_count: recallAllPreview.protected_skipped_count,
      marketers,
      sales_managers
    });
  }
);

app.post(
  "/api/leads/recall",
  requireAuth,
  requireRoles("super_admin", "admin_ops"),
  (req, res) => {
    const actor = currentActor(req);
    const store = getStore();
    const body = req.body || {};
    const dryRun = body.dry_run !== false;
    const sourceScope = ["unproductive_only", "all_assigned", "specific_users"].includes(body.source_scope)
      ? body.source_scope
      : "unproductive_only";
    const minIdleDays = Math.max(0, Math.min(365, Number(body.min_idle_days) || 0));

    const opts = {
      dry_run: dryRun,
      branch: typeof body.branch === "string" ? body.branch.trim() : "",
      city: typeof body.city === "string" ? body.city.trim() : "",
      source_scope: sourceScope,
      user_ids: Array.isArray(body.user_ids) ? body.user_ids.map(String) : [],
      include_stalled_followup: body.include_stalled_followup === true,
      include_stalled_tertarik: body.include_stalled_tertarik === true,
      min_idle_days: minIdleDays,
      actorName: actor.name
    };

    if (dryRun) {
      const preview = planOrExecuteRecall(store, opts, {
        isDirectSmApplicationFn: isDirectSmApplication
      });
      return res.json(preview);
    }

    const executed = withTransaction(() => {
      const resExec = planOrExecuteRecall(store, opts, {
        isDirectSmApplicationFn: isDirectSmApplication
      });
      if (resExec.recalled_count > 0) {
        addAuditLog(
          actor,
          "recall_leads",
          opts.branch || "ALL_BRANCH",
          `Menarik kembali ${resExec.recalled_count} leads mengendap ke Pool Terpusat (mode: ${sourceScope}, terlindungi dilewati: ${resExec.protected_skipped_count})`,
          req.ip
        );
      }
      return resExec;
    });

    res.json(executed);
  }
);

app.post(
  "/api/leads/auto-distribute",
  requireAuth,
  requireRoles("super_admin", "admin_ops"),
  (req, res) => {
    const actor = currentActor(req);
    const store = getStore();
    const body = req.body || {};
    const dryRun = body.dry_run !== false;
    const targetMode = body.target_mode === "selected_targets" ? "selected_targets" : "smart_auto";
    const recallScope = ["unproductive_only", "all_assigned"].includes(body.recall_scope)
      ? body.recall_scope
      : "unproductive_only";
    const maxPerMarketer = Math.max(1, Math.min(200, Number(body.max_per_marketer) || 15));
    const minIdleDays = Math.max(0, Math.min(365, Number(body.min_idle_days) || 0));

    if (targetMode === "selected_targets" && (!Array.isArray(body.target_ids) || body.target_ids.length === 0)) {
      return res.status(400).json({
        detail: "Pilih minimal satu Tim Sales Manager atau Marketing tujuan pada mode penugasan terarah."
      });
    }

    const opts = {
      dry_run: dryRun,
      branch: typeof body.branch === "string" ? body.branch.trim() : "",
      city: typeof body.city === "string" ? body.city.trim() : "",
      recall_first: body.recall_first === true,
      recall_scope: recallScope,
      include_stalled_followup: body.include_stalled_followup === true,
      include_stalled_tertarik: body.include_stalled_tertarik === true,
      min_idle_days: minIdleDays,
      target_mode: targetMode,
      target_ids: Array.isArray(body.target_ids) ? body.target_ids.map(String) : [],
      max_per_marketer: maxPerMarketer,
      allow_sm_queue_fallback: body.allow_sm_queue_fallback !== false,
      actorName: actor.name
    };

    const helpers = {
      canBsiUserAccessLeadFn: canBsiUserAccessLead,
      resolveSmForMarketingFn: resolveSmForMarketing,
      isDirectSmApplicationFn: isDirectSmApplication
    };

    if (dryRun) {
      const preview = planOrExecuteAutoDistribute(store, opts, helpers);
      return res.json(preview);
    }

    const executed = withTransaction(() => {
      const resExec = planOrExecuteAutoDistribute(store, opts, helpers);
      if (resExec.distributed_count > 0 || resExec.recall_summary.recalled_count > 0) {
        addAuditLog(
          actor,
          "auto_distribute_leads",
          opts.branch || "ALL_BRANCH",
          `Distribusi Otomatis Leads: ${resExec.recall_summary.recalled_count} ditarik, ${resExec.distributed_count} disebar ke ${resExec.recipients.length} penerima (${resExec.city_matched_count} cocok domisili kota)`,
          req.ip
        );
      }
      return resExec;
    });

    res.json(executed);
  }
);

app.post("/api/leads/assign", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const { lead_ids = [], user_id, sales_manager_id } = req.body || {};
  if (!Array.isArray(lead_ids)) {
    return res.status(400).json({ detail: "Daftar lead_ids tidak valid." });
  }
  const store = getStore();

  // Mendukung penugasan ke Antrean Sales Manager via user_id = "sm:<id>" atau sales_manager_id eksplisit
  let targetSmId = sales_manager_id || null;
  let targetMktId = user_id || null;
  if (typeof user_id === "string" && user_id.startsWith("sm:")) {
    targetSmId = user_id.slice(3);
    targetMktId = null;
  }

  const targetSm = targetSmId ? store.users.find((u) => u.id === targetSmId && u.role === "sales_manager") : null;
  if (targetSmId && !targetSm) {
    return res.status(404).json({ detail: "Sales Manager tujuan tidak ditemukan." });
  }
  if (targetSm && !canAccessBranch(req.user, targetSm.branch)) {
    return res.status(403).json({ detail: "Anda tidak dapat menugaskan lead ke Sales Manager cabang lain." });
  }
  if (req.user.role === "sales_manager" && targetSm && targetSm.id !== req.user.id) {
    return res.status(403).json({ detail: "Sales Manager tidak dapat memindahkan prospek ke Sales Manager lain." });
  }

  const marketer = targetMktId ? store.users.find((u) => u.id === targetMktId) : null;
  if (targetMktId && (!marketer || marketer.role !== "marketing")) {
    return res.status(404).json({ detail: "Marketing tujuan tidak ditemukan." });
  }
  if (marketer && !canAccessBranch(req.user, marketer.branch)) {
    return res.status(403).json({ detail: "Anda tidak dapat menugaskan lead ke marketing cabang lain." });
  }
  if (req.user.role === "sales_manager" && marketer && marketer.manager_id !== req.user.id) {
    return res.status(403).json({
      detail: "Sales Manager hanya dapat menugaskan prospek kepada Marketing di bawah supervisinya sendiri."
    });
  }

  for (const id of lead_ids) {
    const lead = store.leads.find((l) => l.id === id);
    if (lead && !canAccessLead(req.user, lead, store)) {
      return res.status(403).json({ detail: `Anda tidak memiliki akses pada lead '${lead.name}'.` });
    }
    if (lead && marketer && normalizeBranch(lead.branch) !== normalizeBranch(marketer.branch)) {
      return res.status(400).json({ detail: `Lead '${lead.name}' (${lead.branch}) tidak dapat dialokasikan ke marketing cabang lain (${marketer.branch}).` });
    }
    if (lead && targetSm && normalizeBranch(lead.branch) !== normalizeBranch(targetSm.branch)) {
      return res.status(400).json({ detail: `Lead '${lead.name}' (${lead.branch}) tidak dapat dialokasikan ke Sales Manager cabang lain (${targetSm.branch}).` });
    }
  }

  const count = withTransaction(() => {
    let updatedCount = 0;
    for (const id of lead_ids) {
      const lead = store.leads.find((l) => l.id === id);
      if (lead) {
        let activityNote = "";
        if (marketer) {
          lead.owner_type = "marketing";
          lead.assigned_to = marketer.id;
          lead.assigned_name = marketer.name;
          const smInfo =
            req.user.role === "sales_manager"
              ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
              : resolveSmForMarketing(store, marketer, targetSm?.id || null, targetSm?.name || null);
          lead.sales_manager_id = smInfo.sales_manager_id;
          lead.sales_manager_name = smInfo.sales_manager_name;
          for (const s of store.simulations) {
            if (s.lead_id === lead.id && (s.status === "saved" || s.status === "draft") && !s.marketing_id) {
              s.marketing_id = marketer.id;
              s.sales_manager_id = smInfo.sales_manager_id;
              s.sales_manager_name = smInfo.sales_manager_name;
            }
          }
          activityNote = `Ditugaskan ke Marketing ${marketer.name}${smInfo.sales_manager_name ? ` (Tim SM: ${smInfo.sales_manager_name})` : ""} oleh ${req.user.name}`;
        } else if (targetSm) {
          delete lead.owner_type;
          lead.assigned_to = null;
          lead.assigned_name = null;
          lead.sales_manager_id = targetSm.id;
          lead.sales_manager_name = targetSm.name;
          activityNote = `Diserahkan ke Antrean Sales Manager ${targetSm.name} oleh ${req.user.name}`;
        } else if (req.user.role === "sales_manager") {
          delete lead.owner_type;
          lead.assigned_to = null;
          lead.assigned_name = null;
          lead.sales_manager_id = req.user.id;
          lead.sales_manager_name = req.user.name;
          activityNote = `Dikembalikan ke Antrean Sales Manager ${req.user.name}`;
        } else {
          delete lead.owner_type;
          lead.assigned_to = null;
          lead.assigned_name = null;
          lead.sales_manager_id = null;
          lead.sales_manager_name = null;
          activityNote = `Dialihkan ke Pool Cadangan Cabang oleh ${req.user.name}`;
        }
        lead.updated_at = new Date().toISOString();
        if (!lead.activities) lead.activities = [];
        lead.activities.unshift({
          id: `act-${crypto.randomUUID()}`,
          type: "system",
          notes: activityNote,
          user_name: req.user.name,
          created_at: new Date().toISOString()
        });
        updatedCount++;
      }
    }
    const targetDesc = marketer ? marketer.name : targetSm ? `Antrean SM ${targetSm.name}` : "Unassigned";
    addAuditLog(req.user, "assign_leads", "leads", `Menugaskan ${updatedCount} leads ke ${targetDesc}`, req.ip);
    return updatedCount;
  });
  res.json({ updated: count });
});

// ============================================================================
// LEAD REQUESTS & PROSPECT DISTRIBUTION ENGINE (MARKETING -> ADMIN OPS)
// Aturan Bisnis & Tata Kelola Data:
// 1. Otoritas Approval: Opsi A (Khusus Admin Ops & Super Admin / Owner).
// 2. Batasan Permintaan: Maksimal 1 permohonan berstatus PENDING (anti-spam).
// 3. Batasan Kuota: Maksimal 5 data per request (requested_count 1..5).
// 4. Cadence Harian: Permohonan disetujui dibatasi 1 alokasi per hari kalender.
//    Marketing dapat meminta kembali jika hari sudah berganti (hari esok).
// 5. Eksekusi Alokasi: Transaksional atomik (withTransaction), anti race condition.
// ============================================================================

app.get("/api/lead-requests", requireAuth, (req, res) => {
  const store = getStore();
  const requests = store.lead_requests || [];
  const todayIso = todayWibIso();

  if (req.user.role === "marketing") {
    const rawBranch = req.user.branch;
    const normalizedBranch = normalizeBranch(rawBranch);
    const isBranchValid = Boolean(normalizedBranch && normalizedBranch !== "PUSAT" && normalizedBranch !== "PUSAT JAKARTA");
    const quota = getMarketingDailyQuotaState(store, req.user.id, todayIso);

    // Hitung berapa leads aktif milik marketing yang masih berstatus "baru"
    const myLeads = (store.leads || []).filter((l) => l.assigned_to === req.user.id);
    const untouchedCount = myLeads.filter(
      (l) => l.status === "baru" && (!l.activities || l.activities.length <= 1)
    ).length;

    // Hitung stok prospek unassigned yang sah untuk marketing ini (patuh SM, bsi_only <= 70, & kecualikan Direct SM)
    const unassignedInBranch = isBranchValid
      ? (store.leads || []).filter((l) => isEligiblePoolLeadForMarketing(store, req.user, l))
      : [];

    const branchStock = {
      total_unassigned: unassignedInBranch.length,
      prapen_unassigned: unassignedInBranch.filter((l) => Number(l.age || 0) >= 50 && Number(l.age || 0) <= 59).length,
      pensiun_unassigned: unassignedInBranch.filter((l) => Number(l.age || 0) >= 60).length
    };

    return res.json({
      items: quota.myRequests,
      user_branch: isBranchValid ? normalizedBranch : null,
      branch_valid: isBranchValid,
      branch_stock: branchStock,
      can_request_today:
        quota.remainingForRequest > 0 &&
        untouchedCount <= 15 &&
        isBranchValid &&
        unassignedInBranch.length > 0,
      pending_request: quota.pendingRequest,
      today_approved_count: quota.approvedRequestsCount,
      self_city_claims_today: quota.selfCityClaimsCount,
      used_today: quota.usedToday,
      daily_quota_used: quota.usedToday,
      remaining_today: quota.remainingForRequest,
      untouched_leads_count: untouchedCount,
      daily_limit: quota.dailyLimit,
      daily_quota_max: quota.dailyLimit,
      active_limit: 1
    });
  }

  // Admin Operasional & Super Admin: melihat seluruh antrean (bisa difilter cabang & status)
  // Admin Cabang: melihat antrean cabang penempatannya (read-only monitoring)
  // Sales Manager: melihat antrean khusus tim marketing di bawah supervisinya sendiri (read-only monitoring)
  let list = requests.map((r) => {
    const reqUser = store.users.find((u) => u.id === r.requester_id);
    const smInfo = resolveSmForMarketing(store, reqUser, r.sales_manager_id, r.sales_manager_name);
    return {
      ...r,
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name
    };
  });

  if (req.user.role === "admin_branch") {
    list = list.filter((r) => canAccessBranch(req.user, r.branch));
  } else if (req.user.role === "sales_manager") {
    list = list.filter(
      (r) =>
        canAccessBranch(req.user, r.branch) &&
        (r.sales_manager_id === req.user.id || isMarketingInSmTeam(store, req.user, r.requester_id))
    );
  } else if (req.query.branch) {
    list = list.filter((r) => r.branch === req.query.branch);
  }

  if (req.query.status) {
    list = list.filter((r) => r.status === req.query.status);
  }

  // Sort: PENDING terlebih dahulu, lalu descending created_at
  list.sort((a, b) => {
    if (a.status === "PENDING" && b.status !== "PENDING") return -1;
    if (a.status !== "PENDING" && b.status === "PENDING") return 1;
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  const pendingCount = list.filter((r) => r.status === "PENDING").length;

  res.json({
    items: list,
    pending_count: pendingCount,
    total: list.length
  });
});

app.post("/api/lead-requests", requireAuth, requireRoles("marketing"), (req, res) => {
  const store = getStore();
  const body = req.body || {};
  const textErr = validateTextLengthLimit(body, ["notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const requestedCount =
    body.requested_count !== undefined && body.requested_count !== null
      ? Number(body.requested_count)
      : 5;

  // 1. Validasi batas kuota: Maksimal 5 data prospek
  if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > 5) {
    return res.status(400).json({
      detail: "Jumlah data prospek yang diminta harus berupa bilangan bulat antara 1 hingga 5 data."
    });
  }

  const todayIso = todayWibIso();
  const quota = getMarketingDailyQuotaState(store, req.user.id, todayIso);

  // 2. Validasi Anti-Spam: Maksimal 1 permohonan berstatus PENDING
  if (quota.pendingRequest) {
    return res.status(400).json({
      detail: `Anda masih memiliki 1 permohonan aktif (${quota.pendingRequest.request_no}) yang sedang menunggu persetujuan Admin Operasional. Permohonan baru dapat diajukan setelah permohonan aktif selesai diproses.`
    });
  }

  // 3. Validasi Cadence & Kuota Harian Terpadu (Lead Request + Pilih Database Kota <= 5 data/hari WIB)
  if (quota.hasApprovedRequestToday || quota.remainingForRequest <= 0) {
    return res.status(400).json({
      detail: "Anda sudah mencapai batas kuota pengambilan/permohonan data prospek hari ini (maksimal 5 data/hari). Silakan ajukan kembali besok hari."
    });
  }
  if (requestedCount > quota.remainingForRequest) {
    return res.status(400).json({
      detail: `Sisa kuota data prospek Anda hari ini tinggal ${quota.remainingForRequest} data (sudah terpakai ${quota.usedToday}/5 data). Mohon pilih maksimal ${quota.remainingForRequest} data.`
    });
  }

  // 4. Burn-rate / Anti-Hoarding Check: Jika marketing masih memiliki > 15 leads baru yang belum disentuh
  const myLeads = (store.leads || []).filter((l) => l.assigned_to === req.user.id);
  const untouchedCount = myLeads.filter(
    (l) => l.status === "baru" && (!l.activities || l.activities.length <= 1)
  ).length;
  if (untouchedCount > 15) {
    return res.status(400).json({
      detail: `Anda masih memiliki ${untouchedCount} data prospek yang belum di-follow up. Silakan tindak lanjuti data yang ada terlebih dahulu sebelum meminta data baru.`
    });
  }

  // 5. Validasi Cabang Resmi Pemohon (Anti-Fraud & Anti-Data Leak)
  const rawBranch = req.user.branch;
  const userBranch = normalizeBranch(rawBranch);
  if (!userBranch || userBranch === "PUSAT" || userBranch === "PUSAT JAKARTA") {
    return res.status(400).json({
      detail: "Akun Anda belum memiliki penugasan kantor cabang resmi. Hubungi Admin Operasional untuk menetapkan cabang Anda sebelum mengajukan data prospek."
    });
  }

  if (isBsiScopedUser(req.user) && body.target_bank && !["all", "bsi", "bsi_prapen"].includes(String(body.target_bank).trim().toLowerCase())) {
    return res.status(403).json({
      detail: "Akun khusus BSI hanya dapat mengajukan preferensi mitra Bank Syariah Indonesia (BSI)."
    });
  }

  // 6. Validasi Ketersediaan Stok Unassigned di Cabang Pemohon (Real-Time Pre-Check)
  const unassignedInBranch = (store.leads || []).filter((l) =>
    isEligiblePoolLeadForMarketing(store, req.user, l)
  );
  if (unassignedInBranch.length === 0) {
    return res.status(400).json({
      detail: `Stok data prospek belum ditugaskan (unassigned) untuk Cabang ${userBranch} saat ini sedang kosong (0 data). Silakan hubungi Admin Operasional untuk penambahan database cabang.`
    });
  }

  const now = new Date().toISOString();
  const yearMonth = yearMonthWibCompact();
  const smInfo = resolveSmForMarketing(store, req.user);

  const createdRequest = withTransaction(() => {
    const requestNo = nextUniqueDocNo(store.lead_requests, "request_no", "REQ", yearMonth);
    const item = {
      id: `req-${crypto.randomUUID()}`,
      request_no: requestNo,
      requester_id: req.user.id,
      requester_name: req.user.name,
      requester_email: req.user.email,
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      branch: userBranch,
      requested_count: requestedCount,
      target_segment: String(body.target_segment || "all").trim(),
      target_bank: String(body.target_bank || "all").trim(),
      notes: String(body.notes || "").trim(),
      status: "PENDING",
      allocated_lead_ids: [],
      allocated_count: 0,
      processed_by_id: null,
      processed_by_name: null,
      admin_notes: null,
      created_at: now,
      processed_at: null
    };

    store.lead_requests = store.lead_requests || [];
    store.lead_requests.unshift(item);
    addAuditLog(
      req.user,
      "create_lead_request",
      item.request_no,
      `Marketing ${req.user.name} mengajukan permohonan ${requestedCount} data prospek (${userBranch})`,
      req.ip
    );
    return item;
  });

  res.status(201).json(createdRequest);
});

app.post(
  "/api/lead-requests/:id/approve",
  requireAuth,
  requireRoles("super_admin", "admin_ops"),
  (req, res) => {
    const textErr = validateTextLengthLimit(req.body, ["admin_notes"]);
    if (textErr) return res.status(400).json({ detail: textErr });
    const store = getStore();
    const reqItem = (store.lead_requests || []).find((r) => r.id === req.params.id);
    if (!reqItem) {
      return res.status(404).json({ detail: "Permohonan data tidak ditemukan." });
    }
    if (reqItem.status !== "PENDING") {
      return res.status(409).json({ detail: `Permohonan ${reqItem.request_no} sudah diproses sebelumnya (Status: ${reqItem.status}).` });
    }

    const requester = store.users.find((u) => u.id === reqItem.requester_id);
    if (!requester || requester.active === false) {
      return res.status(400).json({ detail: "Akun marketing pemohon sudah tidak aktif." });
    }

    // Verifikasi keselarasan cabang aktual marketing dengan cabang permohonan
    const requesterBranch = normalizeBranch(requester.branch);
    const reqItemBranch = normalizeBranch(reqItem.branch);
    if (!requesterBranch || requesterBranch !== reqItemBranch) {
      return res.status(400).json({
        detail: `Cabang pemohon (${requesterBranch || "TIDAK ADA"}) tidak cocok dengan cabang permohonan (${reqItemBranch}). Permohonan dibatalkan guna mencegah salah alokasi wilayah.`
      });
    }

    const requestedMaxCount = reqItem.requested_count || 5;

    const result = withTransaction(() => {
      // Re-check idempotency in transaction
      if (reqItem.status !== "PENDING") {
        throw new Error("Permohonan sudah berstatus non-pending.");
      }

      const txQuota = getMarketingDailyQuotaState(store, requester.id, todayWibIso());
      const remainingDailyAllowance = Math.max(0, txQuota.dailyLimit - txQuota.usedToday);
      if (remainingDailyAllowance <= 0) {
        return {
          ok: false,
          error: `Pemohon (${requester.name}) sudah menghabiskan kuota harian 5 data hari ini melalui pengambilan database mandiri.`
        };
      }
      const maxCount = Math.min(requestedMaxCount, remainingDailyAllowance);

      // Query pool leads unassigned yang cocok dengan cabang (normalized), segmentasi, isolasi SM, & kecualikan Direct SM
      const isEligiblePoolLead = (l) => {
        if (!isEligiblePoolLeadForMarketing(store, requester, l)) return false;
        const leadBranch = normalizeBranch(l.branch);
        if (!leadBranch || leadBranch !== reqItemBranch) return false;
        return true;
      };

      let candidates = (store.leads || []).filter((l) => {
        if (!isEligiblePoolLead(l)) return false;

        // Filter segmentasi jika ada
        if (reqItem.target_segment === "prapen") {
          const age = Number(l.age || 0);
          if (age < 50 || age > 59) return false;
        } else if (reqItem.target_segment === "pensiun") {
          const age = Number(l.age || 0);
          if (age < 60) return false;
        }

        return true;
      });

      // Fallback: Jika tidak ada yang cocok dengan segmen spesifik, ambil unassigned di cabang tersebut dengan tetap patuh isolasi SM & bank-scope
      if (!candidates.length) {
        candidates = (store.leads || []).filter((l) => isEligiblePoolLead(l));
      }

      // Prioritaskan prospek yang sudah berada di antrean SM pembina marketing tersebut sebelum mengambil dari Pool Cabang Netral
      if (requester.manager_id) {
        candidates.sort((a, b) => {
          const aOwnSm = a.sales_manager_id === requester.manager_id ? 0 : 1;
          const bOwnSm = b.sales_manager_id === requester.manager_id ? 0 : 1;
          return aOwnSm - bOwnSm;
        });
      }

      if (!candidates.length) {
        return {
          ok: false,
          error: `Stok data prospek belum ditugaskan (unassigned) di Cabang ${reqItemBranch} saat ini sedang kosong.`
        };
      }

      // Ambil hingga maxCount data (FIFO: data terlama yang unassigned)
      const allocatedLeads = candidates.slice(0, maxCount);
      const now = new Date().toISOString();
      const smInfo = resolveSmForMarketing(store, requester);

      for (const lead of allocatedLeads) {
        lead.owner_type = "marketing";
        lead.assigned_to = requester.id;
        lead.assigned_name = requester.name;
        lead.sales_manager_id = smInfo.sales_manager_id;
        lead.sales_manager_name = smInfo.sales_manager_name;
        lead.updated_at = now;
        lead.activities = lead.activities || [];
        lead.activities.unshift({
          id: `act-${crypto.randomUUID()}`,
          type: "system_allocation",
          notes: `Data dialokasikan ke Marketing ${requester.name}${smInfo.sales_manager_name ? ` (Tim SM: ${smInfo.sales_manager_name})` : ""} via Permintaan Resmi ${reqItem.request_no}`,
          created_at: now,
          created_by: req.user.name
        });
      }

      reqItem.status = "APPROVED";
      reqItem.allocated_lead_ids = allocatedLeads.map((l) => l.id);
      reqItem.allocated_count = allocatedLeads.length;
      reqItem.processed_by_id = req.user.id;
      reqItem.processed_by_name = req.user.name;
      reqItem.processed_at = now;
      reqItem.admin_notes =
        req.body?.admin_notes ||
        (allocatedLeads.length < maxCount
          ? `Disetujui sebagian (${allocatedLeads.length}/${maxCount} data tersedia) oleh Admin Operasional`
          : `Disetujui dan dialokasikan otomatis (${allocatedLeads.length} data) oleh Admin Operasional`);

      addAuditLog(
        req.user,
        "approve_lead_request",
        reqItem.request_no,
        `Menyetujui permohonan ${reqItem.request_no} dan mengalokasikan ${allocatedLeads.length} leads ke ${requester.name} (${reqItemBranch})`,
        req.ip
      );

      return { ok: true, allocatedCount: allocatedLeads.length, request: reqItem };
    });

    if (!result.ok) {
      return res.status(400).json({ detail: result.error });
    }

    res.json({
      success: true,
      message: `Berhasil menyetujui permohonan dan mengalokasikan ${result.allocatedCount} data prospek ke ${requester.name}.`,
      request: result.request,
      allocated_count: result.allocatedCount
    });
  }
);

app.post(
  "/api/lead-requests/:id/reject",
  requireAuth,
  requireRoles("super_admin", "admin_ops"),
  (req, res) => {
    const store = getStore();
    const reqItem = (store.lead_requests || []).find((r) => r.id === req.params.id);
    if (!reqItem) {
      return res.status(404).json({ detail: "Permohonan data tidak ditemukan." });
    }
    if (reqItem.status !== "PENDING") {
      return res.status(409).json({ detail: `Permohonan ${reqItem.request_no} sudah diproses sebelumnya (Status: ${reqItem.status}).` });
    }

    const textErr = validateTextLengthLimit(req.body, ["reason", "admin_notes"]);
    if (textErr) return res.status(400).json({ detail: textErr });
    const reason = String(req.body?.reason || req.body?.admin_notes || "").trim();
    if (!reason) {
      return res.status(400).json({ detail: "Alasan penolakan permohonan wajib diisi." });
    }

    const now = new Date().toISOString();
    const updated = withTransaction(() => {
      reqItem.status = "REJECTED";
      reqItem.admin_notes = reason;
      reqItem.processed_by_id = req.user.id;
      reqItem.processed_by_name = req.user.name;
      reqItem.processed_at = now;

      addAuditLog(
        req.user,
        "reject_lead_request",
        reqItem.request_no,
        `Menolak permohonan data ${reqItem.request_no} dari ${reqItem.requester_name}. Alasan: ${reason}`,
        req.ip
      );
      return reqItem;
    });

    res.json({
      success: true,
      message: `Permohonan ${updated.request_no} berhasil ditolak.`,
      request: updated
    });
  }
);

app.post("/api/leads/bulk-delete", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const store = getStore();
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const reasonCheck = validateLeadDeleteReason(body.reason);
  if (!reasonCheck.ok) {
    return res.status(400).json({ detail: reasonCheck.error });
  }
  if (!Array.isArray(body.lead_ids)) {
    return res.status(400).json({ detail: "Daftar lead_ids wajib berupa array ID lead (1–100 item)." });
  }
  const uniqueIds = Array.from(
    new Set(body.lead_ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))
  );
  if (uniqueIds.length < 1 || uniqueIds.length > 100) {
    return res.status(400).json({ detail: "Jumlah lead untuk penghapusan massal wajib antara 1 hingga 100 item unik." });
  }

  const protectedSets = buildProtectedLeadSets(store);
  const deletable = [];
  const skippedProtected = [];
  const notFoundIds = [];

  for (const id of uniqueIds) {
    const lead = (store.leads || []).find((l) => l.id === id);
    if (!lead) {
      notFoundIds.push(id);
      continue;
    }
    const prot = getLeadDeleteProtection(lead, protectedSets);
    if (prot.protected) {
      skippedProtected.push({
        id: lead.id,
        name: lead.name,
        code: prot.code,
        detail: prot.detail
      });
      continue;
    }
    deletable.push(lead);
  }

  if (deletable.length === 0) {
    if (skippedProtected.length > 0) {
      return res.status(409).json({
        error_code: "LEAD_PROTECTED",
        detail: "Seluruh lead yang dipilih terproteksi (memiliki pengajuan/klaim/simulasi disetujui atau berstatus proses/berhasil) dan tidak dapat dihapus.",
        skipped_protected: skippedProtected,
        not_found_ids: notFoundIds
      });
    }
    return res.status(404).json({
      detail: "Tidak ada data lead yang ditemukan untuk dihapus.",
      not_found_ids: notFoundIds
    });
  }

  const branchesSummary = Array.from(new Set(deletable.map((l) => l.branch || "-"))).slice(0, 5).join(", ");
  const sourcesSummary = Array.from(new Set(deletable.map((l) => l.source || "-"))).slice(0, 5).join(", ");
  const sampleSummary = deletable
    .slice(0, 5)
    .map((l) => `${sanitizePersonOrPlaceName(l.name || "-")} [${l.id}]`)
    .join("; ");

  const outcome = withTransaction(() => {
    const purged = purgeLeadsInStore(store, deletable);
    addAuditLog(
      req.user,
      "bulk_delete_leads",
      `${purged.deleted_ids.length} leads`,
      `Menghapus permanen ${purged.deleted_ids.length} lead (cabang: ${branchesSummary}; sumber: ${sourcesSummary}; file BLOB dihapus: ${purged.deleted_files_count}; simulasi di-unlink: ${purged.unlinked_simulations_count}; dilewati terproteksi: ${skippedProtected.length}). Sampel: ${sampleSummary}. Alasan: ${reasonCheck.value}`,
      req.ip
    );
    return purged;
  });

  res.json({
    ok: true,
    deleted_count: outcome.deleted_ids.length,
    deleted_ids: outcome.deleted_ids,
    deleted_files_count: outcome.deleted_files_count,
    unlinked_simulations_count: outcome.unlinked_simulations_count,
    skipped_protected: skippedProtected,
    not_found_ids: notFoundIds
  });
});

app.get("/api/leads/:id", requireAuth, (req, res) => {
  const store = getStore();
  const lead = store.leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ detail: "Leads tidak ditemukan" });
  if (!canAccessLead(req.user, lead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada data prospek (lead) ini." });
  }
  const simulations = store.simulations.filter(
    (s) => s.lead_id === lead.id && canAccessSimulation(req.user, s, store)
  );
  const protectedSets = isGlobalBranchScope(req.user) ? buildProtectedLeadSets(store) : null;
  res.json({ ...serializeLeadForResponse(lead, protectedSets), simulations });
});

app.patch("/api/leads/:id", requireAuth, (req, res) => {
  const store = getStore();
  const lead = store.leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ detail: "Leads tidak ditemukan" });
  if (!canAccessLead(req.user, lead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengubah lead ini." });
  }

  const body = req.body || {};
  if (typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ detail: "Payload perubahan lead tidak valid." });
  }
  for (const key of LEAD_STRING_FIELDS) {
    if (body[key] !== undefined && body[key] !== null && typeof body[key] !== "string") {
      return res.status(400).json({ detail: `Format field '${key}' tidak valid (harus berupa teks).` });
    }
  }
  if (body.name !== undefined && body.name !== null && containsHtmlAngleBrackets(body.name)) {
    return res.status(400).json({ detail: "Nama nasabah tidak boleh mengandung karakter HTML (< atau >)." });
  }
  if (body.city !== undefined && body.city !== null && containsHtmlAngleBrackets(body.city)) {
    return res.status(400).json({ detail: "Kota / domisili tidak boleh mengandung karakter HTML (< atau >)." });
  }
  if (
    body.pension_salary !== undefined &&
    body.pension_salary !== null &&
    typeof body.pension_salary !== "number" &&
    typeof body.pension_salary !== "string"
  ) {
    return res.status(400).json({ detail: "Format field 'pension_salary' tidak valid." });
  }
  const err = validateNonNegativeFields(body, ["pension_salary"]);
  if (err) return res.status(400).json({ detail: err });
  const textErr = validateTextLengthLimit(body, ["notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  if (body.status !== undefined && !VALID_LEAD_STATUSES.includes(body.status)) {
    return res.status(400).json({ detail: "Status lead tidak valid." });
  }

  const allowedFields =
    req.user.role === "marketing" ? MARKETING_LEAD_ALLOWED_FIELDS : ADMIN_LEAD_ALLOWED_FIELDS;

  // Reject explicit privilege/ownership escalation attempts by marketing
  if (
    req.user.role === "marketing" &&
    (body.assigned_to !== undefined || body.branch !== undefined)
  ) {
    return res.status(403).json({ detail: "Marketing tidak diizinkan mengubah kepemilikan atau cabang lead." });
  }
  if (body.branch !== undefined) {
    const normBranch = normalizeBranch(body.branch);
    if (!canAccessBranch(req.user, normBranch)) {
      return res.status(403).json({ detail: "Anda tidak dapat memindahkan lead ke cabang lain." });
    }
  }
  if (body.assigned_to !== undefined && body.assigned_to !== null && body.assigned_to !== "") {
    const targetMkt = store.users.find((u) => u.id === body.assigned_to);
    if (!targetMkt || targetMkt.role !== "marketing") {
      return res.status(400).json({ detail: "Marketing tujuan tidak valid." });
    }
    const effectiveBranch = body.branch !== undefined ? normalizeBranch(body.branch) : normalizeBranch(lead.branch);
    if (!canAccessBranch(req.user, targetMkt.branch) || normalizeBranch(targetMkt.branch) !== effectiveBranch) {
      return res.status(403).json({ detail: "Marketing tujuan harus berada di cabang yang sama dengan lead." });
    }
    if (req.user.role === "sales_manager" && targetMkt.manager_id !== req.user.id) {
      return res.status(403).json({
        detail: "Sales Manager hanya dapat menugaskan prospek kepada Marketing di bawah supervisinya sendiri."
      });
    }
  }

  withTransaction(() => {
    const currentContacts = resolveLeadContacts(lead);
    const touchesSplitContacts = body.mobile_phone !== undefined || body.telephone !== undefined;
    const touchesLegacyPhoneOnly = !touchesSplitContacts && body.phone !== undefined;

    for (const key of allowedFields) {
      if (key === "phone" || key === "mobile_phone" || key === "telephone") continue;
      if (body[key] !== undefined) {
        if (key === "pension_salary") {
          lead.pension_salary = Number(body.pension_salary);
        } else if (key === "branch") {
          lead.branch = normalizeBranch(body.branch);
        } else if (key === "name") {
          const sanitizedName = sanitizePersonOrPlaceName(body.name || "");
          if (sanitizedName) lead.name = sanitizedName;
        } else if (key === "city") {
          lead.city = sanitizePersonOrPlaceName(body.city || "");
        } else if (key === "notes" || key === "source" || key === "nopen" || key === "nip") {
          lead[key] = sanitizeCellValue(body[key] || "").replace(/[<>]/g, "").trim();
        } else if (key === "assigned_to") {
          const m = body.assigned_to ? store.users.find((u) => u.id === body.assigned_to) : null;
          lead.assigned_to = m ? m.id : null;
          lead.assigned_name = m ? m.name : null;
          if (m) {
            lead.owner_type = "marketing";
            const smInfo =
              req.user.role === "sales_manager"
                ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
                : resolveSmForMarketing(store, m, lead.sales_manager_id, lead.sales_manager_name);
            lead.sales_manager_id = smInfo.sales_manager_id;
            lead.sales_manager_name = smInfo.sales_manager_name;
            for (const s of store.simulations) {
              if (s.lead_id === lead.id && (s.status === "saved" || s.status === "draft") && !s.marketing_id) {
                s.marketing_id = m.id;
                s.sales_manager_id = smInfo.sales_manager_id;
                s.sales_manager_name = smInfo.sales_manager_name;
              }
            }
          } else if (req.user.role === "sales_manager") {
            delete lead.owner_type;
            lead.sales_manager_id = req.user.id;
            lead.sales_manager_name = req.user.name;
          } else {
            delete lead.owner_type;
          }
        } else {
          lead[key] = body[key];
        }
      }
    }

    if (touchesSplitContacts) {
      const nextContacts = parseLeadContacts({
        rawMobile: body.mobile_phone !== undefined ? body.mobile_phone : currentContacts.mobile_phone,
        rawTelephone: body.telephone !== undefined ? body.telephone : currentContacts.telephone
      });
      lead.mobile_phone = nextContacts.mobile_phone;
      lead.telephone = nextContacts.telephone;
      lead.phone = nextContacts.phone;
    } else if (touchesLegacyPhoneOnly) {
      const nextContacts = parseLeadContacts({
        rawPhone: body.phone,
        rawTelephone: currentContacts.telephone
      });
      lead.mobile_phone = nextContacts.mobile_phone;
      lead.telephone = nextContacts.telephone;
      lead.phone = nextContacts.phone;
    }

    if (body.birth_date && allowedFields.includes("birth_date")) {
      const ageObj = computeAgeDetail(body.birth_date);
      if (ageObj?.years) lead.age = ageObj.years;
    }
    lead.updated_at = new Date().toISOString();
    addAuditLog(req.user, "update_lead", lead.name, `Memperbarui data/status lead menjadi ${lead.status}`, req.ip);
  });
  const protectedSets = isGlobalBranchScope(req.user) ? buildProtectedLeadSets(store) : null;
  res.json(serializeLeadForResponse(lead, protectedSets));
});

app.delete("/api/leads/:id", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const store = getStore();
  const rawReason = req.body?.reason !== undefined ? req.body.reason : req.query?.reason;
  const reasonCheck = validateLeadDeleteReason(rawReason);
  if (!reasonCheck.ok) {
    return res.status(400).json({ detail: reasonCheck.error });
  }

  const lead = (store.leads || []).find((l) => l.id === req.params.id);
  if (!lead) {
    return res.status(404).json({ detail: "Leads tidak ditemukan" });
  }

  const protectedSets = buildProtectedLeadSets(store);
  const prot = getLeadDeleteProtection(lead, protectedSets);
  if (prot.protected) {
    return res.status(409).json({
      error_code: "LEAD_PROTECTED",
      protection_code: prot.code,
      detail: prot.detail
    });
  }

  const snapshot = {
    id: lead.id,
    name: sanitizePersonOrPlaceName(lead.name || "-"),
    branch: lead.branch || "-",
    source: lead.source || "-",
    status: lead.status || "-"
  };

  const outcome = withTransaction(() => {
    const purged = purgeLeadsInStore(store, [lead]);
    addAuditLog(
      req.user,
      "delete_lead",
      snapshot.id,
      `Menghapus permanen lead ${snapshot.name} [${snapshot.id}] (cabang: ${snapshot.branch}; sumber: ${snapshot.source}; status: ${snapshot.status}; file BLOB dihapus: ${purged.deleted_files_count}; simulasi di-unlink: ${purged.unlinked_simulations_count}). Alasan: ${reasonCheck.value}`,
      req.ip
    );
    return purged;
  });

  res.json({
    ok: true,
    deleted_id: snapshot.id,
    deleted_files_count: outcome.deleted_files_count,
    unlinked_simulations_count: outcome.unlinked_simulations_count
  });
});

app.post("/api/leads/:id/activities", requireAuth, (req, res) => {
  const store = getStore();
  const lead = store.leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ detail: "Leads tidak ditemukan" });
  if (!canAccessLead(req.user, lead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada lead ini." });
  }
  const textErr = validateTextLengthLimit(req.body, ["note"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  if (req.body?.type !== undefined && req.body?.type !== null && String(req.body.type).length > 100) {
    return res.status(400).json({ detail: "Tipe aktivitas maksimal 100 karakter." });
  }
  const act = withTransaction(() => {
    const createdAct = {
      id: `act-${crypto.randomUUID()}`,
      type: sanitizeCellValue(req.body?.type || "catatan").replace(/[<>]/g, "").trim() || "catatan",
      note: sanitizeCellValue(req.body?.note || "").replace(/[<>]/g, "").trim(),
      user_name: req.user.name,
      created_at: new Date().toISOString()
    };
    lead.activities = [createdAct, ...(lead.activities || [])];
    lead.updated_at = new Date().toISOString();
    return createdAct;
  });
  res.json(act);
});

app.get("/api/leads/:id/documents", requireAuth, (req, res) => {
  const store = getStore();
  const lead = store.leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ detail: "Leads tidak ditemukan" });
  if (!canAccessLead(req.user, lead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada dokumen lead ini." });
  }
  res.json(lead.documents || []);
});

app.post("/api/leads/:id/documents", requireAuth, upload.single("file"), (req, res) => {
  const store = getStore();
  const lead = store.leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ detail: "Leads tidak ditemukan" });
  if (!canAccessLead(req.user, lead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunggah dokumen pada lead ini." });
  }
  if (!req.file) return res.status(400).json({ detail: "File tidak ditemukan" });
  const detected = detectSafeDocumentType(req.file.buffer, req.file.originalname);
  if (!detected) {
    return res.status(400).json({
      detail: "Format berkas tidak didukung atau mengandung konten aktif. Hanya file PDF, JPG, atau PNG asli yang diperbolehkan."
    });
  }
  const docMeta = withTransaction(() => {
    const docId = `ldoc-${crypto.randomUUID()}`;
    const safeFilename = enforceDetectedExtension(req.file.originalname, "dokumen", detected.ext);
    saveUploadedFile(docId, safeFilename, detected.mime, req.file.buffer);
    const createdDoc = {
      id: docId,
      category: String(req.query.category || "KTP"),
      filename: safeFilename,
      uploaded_at: new Date().toISOString(),
      uploaded_by: req.user.name
    };
    lead.documents = [createdDoc, ...(lead.documents || [])];
    lead.updated_at = new Date().toISOString();
    return createdDoc;
  });
  res.json(docMeta);
});

app.get("/api/documents/:id/download", requireAuth, (req, res) => {
  const store = getStore();
  const ownerLead = store.leads.find((l) => (l.documents || []).some((d) => d.id === req.params.id));
  if (!ownerLead) {
    return res.status(404).json({ detail: "Dokumen tidak ditemukan" });
  }
  if (!canAccessLead(req.user, ownerLead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunduh dokumen ini." });
  }
  const file = getUploadedFile(req.params.id);
  if (!file) return res.status(404).json({ detail: "Dokumen tidak ditemukan" });
  const safeFilename = sanitizeSafeFilename(file.filename, "dokumen.pdf");
  addAuditLog(req.user, "download_lead_document", ownerLead.name, `Mengunduh dokumen KYC lead ${ownerLead.name} (${safeFilename})`, req.ip);
  res.setHeader("Content-Type", file.mime_type || "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${safeFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.setHeader("Cache-Control", "no-store");
  res.send(Buffer.from(file.data));
});

app.delete("/api/documents/:id", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const ownerLead = store.leads.find((l) => (l.documents || []).some((d) => d.id === req.params.id));
  if (!ownerLead) {
    return res.status(404).json({ detail: "Dokumen tidak ditemukan" });
  }
  if (!canAccessLead(req.user, ownerLead)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk menghapus dokumen ini." });
  }
  const targetDoc = (ownerLead.documents || []).find((d) => d.id === req.params.id);
  withTransaction(() => {
    ownerLead.documents = (ownerLead.documents || []).filter((d) => d.id !== req.params.id);
    ownerLead.updated_at = new Date().toISOString();
    deleteUploadedFile(req.params.id);
    addAuditLog(
      req.user,
      "delete_lead_document",
      ownerLead.name,
      `Menghapus dokumen ${targetDoc?.category || "-"} (${targetDoc?.filename || req.params.id}) dari lead ${ownerLead.name}`,
      req.ip
    );
  });
  res.json({ ok: true });
});

app.get("/api/imports", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const store = getStore();
  const visibleImports = (store.imports || []).filter((imp) => canAccessImportBatch(req.user, imp));
  res.json(visibleImports);
});

app.get("/api/imports/template", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const csv = "Nama,Nomor HP,Telepon,Kota,Cabang,Sumber,NOPEN,NIP,Gaji Pensiun,Tanggal Lahir,Sales Manager,Marketing\nH. AHMAD SUBAGJA,081234567890,0224201234,Kota Bandung,BANDUNG,Data Taspen,195201011977031001,195201011977031001,4650000,1952-01-01,,\n";
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="template_impor_leads.csv"');
  res.send(csv);
});

app.post("/api/imports", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ detail: "Pilih file terlebih dahulu (.xlsx atau .csv)" });
  const store = getStore();

  let parsed;
  try {
    parsed = parseImportFile(req.file.buffer, req.file.originalname);
  } catch (err) {
    return res.status(400).json({ detail: err.message || "Gagal membaca berkas impor." });
  }

  // Tentukan target cabang eksplisit jika dipilih oleh user
  const requestedBranch = req.body?.target_branch && req.body.target_branch !== "auto"
    ? normalizeBranch(req.body.target_branch)
    : null;
  const forcedBranch = !isGlobalBranchScope(req.user) ? normalizeBranch(req.user.branch) : null;
  const explicitBranch = forcedBranch || requestedBranch || null;

  // Tentukan target Sales Manager jika dipilih atau jika user adalah Sales Manager
  const requestedManagerId = req.body?.target_manager_id && req.body.target_manager_id !== "auto"
    ? req.body.target_manager_id
    : null;
  const forcedManagerId = req.user.role === "sales_manager" ? req.user.id : null;
  const explicitManagerId = forcedManagerId || requestedManagerId || null;

  // Jika user adalah Sales Manager, cegah mode branch_pool agar data tidak bocor keluar dari tim SM
  let distributionMode = req.body?.distribution_mode || "auto_round_robin"; // auto_round_robin | sm_queue | branch_pool
  if (req.user.role === "sales_manager" && distributionMode === "branch_pool") {
    distributionMode = "sm_queue";
  }

  const batch = withTransaction(() => {
    let inserted = 0;
    let skipped_duplicates = 0;
    let assignedCount = 0;
    let smQueueCount = 0;
    let unassignedCount = 0;
    const errors = [...(parsed.errors || [])];
    const branchPointers = {};
    const smQueuePointers = {};
    const smTeamPointers = {};
    const branchBreakdown = {};
    const existingPhones = new Set();
    const existingNopens = new Set();
    for (const l of store.leads) {
      const c = resolveLeadContacts(l);
      if (c.phone) existingPhones.add(c.phone);
      if (c.mobile_phone) existingPhones.add(c.mobile_phone);
      if (c.telephone) existingPhones.add(c.telephone);
      if (l.nopen) existingNopens.add(String(l.nopen).trim());
    }
    const batchPhones = new Set();
    const batchNopens = new Set();
    const todayIso = todayWibIso();
    const wfImport = buildWorkforceProductivity(store, {
      isDirectSmApplicationFn: isDirectSmApplication
    });
    const smsByBranch = new Map();
    const marketersByBranch = new Map();
    for (const u of store.users) {
      if (u.active === false || !canAccessUserScope(req.user, u)) continue;
      const bNorm = normalizeBranch(u.branch);
      if (u.role === "sales_manager") {
        if (!smsByBranch.has(bNorm)) smsByBranch.set(bNorm, []);
        smsByBranch.get(bNorm).push(u);
      } else if (u.role === "marketing") {
        if (!marketersByBranch.has(bNorm)) marketersByBranch.set(bNorm, []);
        marketersByBranch.get(bNorm).push(u);
      }
    }
    const leadsToPrepend = [];

    for (let i = 0; i < parsed.rows.length; i++) {
      const row = parsed.rows[i];
      const {
        name,
        phone,
        mobile_phone,
        telephone,
        city,
        branch_hint,
        source,
        nopen,
        nip,
        salary,
        birth_date,
        age,
        sales_manager_hint,
        marketing_hint
      } = row;
      const cleanMobile = mobile_phone && mobile_phone !== "080000000000" ? String(mobile_phone).trim() : "";
      const cleanTel = telephone && telephone !== "080000000000" ? String(telephone).trim() : "";
      const cleanPhone = cleanMobile || cleanTel || (phone && phone !== "080000000000" ? String(phone).trim() : "");
      const cleanNopen = nopen ? String(nopen).trim() : "";

      // Cegah duplikasi O(1) via Set di semua slot nomor kontak & NOPEN
      const hasDupContact =
        (cleanPhone && (existingPhones.has(cleanPhone) || batchPhones.has(cleanPhone))) ||
        (cleanMobile && (existingPhones.has(cleanMobile) || batchPhones.has(cleanMobile))) ||
        (cleanTel && (existingPhones.has(cleanTel) || batchPhones.has(cleanTel)));
      if (hasDupContact || (cleanNopen && (existingNopens.has(cleanNopen) || batchNopens.has(cleanNopen)))) {
        skipped_duplicates++;
        continue;
      }
      if (cleanPhone) batchPhones.add(cleanPhone);
      if (cleanMobile) batchPhones.add(cleanMobile);
      if (cleanTel) batchPhones.add(cleanTel);
      if (cleanNopen) batchNopens.add(cleanNopen);

      // Resolusi Cabang Kanonikal
      const targetBranch = explicitBranch || resolveBranchFromCityOrText(city, branch_hint, "") || "BANDUNG";
      const cleanCity = inferCityFromLeadContext(city, branch_hint, row.sheet || "");

      // Ambil daftar Sales Manager & Marketing Aktif pada cabang tujuan (patuh bank_scope pengunggah)
      const branchSms = smsByBranch.get(targetBranch) || [];
      const branchMarketers = marketersByBranch.get(targetBranch) || [];

      // Resolusi Sales Manager Spesifik (jika ada pilihan eksplisit atau kolom Sales Manager di file)
      let specificSmUser = null;
      if (explicitManagerId) {
        specificSmUser = store.users.find(
          (u) => u.id === explicitManagerId && u.role === "sales_manager" && u.active !== false
        );
      } else if (sales_manager_hint) {
        const smLower = sales_manager_hint.toLowerCase();
        specificSmUser = branchSms.find(
          (u) => u.name.toLowerCase().includes(smLower) || u.email.toLowerCase().includes(smLower)
        );
      }

      let assignedTo = null;
      let assignedName = null;
      let salesManagerId = specificSmUser ? specificSmUser.id : null;
      let salesManagerName = specificSmUser ? specificSmUser.name : null;

      // Jika ada penunjukan marketing spesifik via kolom file
      if (marketing_hint) {
        const mktLower = marketing_hint.toLowerCase();
        const allowedHintMarketers = specificSmUser
          ? branchMarketers.filter((u) => u.manager_id === specificSmUser.id)
          : branchMarketers;
        const specificMkt = allowedHintMarketers.find(
          (u) => u.name.toLowerCase().includes(mktLower) || u.email.toLowerCase().includes(mktLower)
        );
        if (specificMkt) {
          assignedTo = specificMkt.id;
          assignedName = specificMkt.name;
          const smInfo = resolveSmForMarketing(
            store,
            specificMkt,
            specificSmUser?.id || null,
            specificSmUser?.name || null
          );
          salesManagerId = smInfo.sales_manager_id;
          salesManagerName = smInfo.sales_manager_name;
          assignedCount++;
        }
      }

      if (!assignedTo) {
        if (distributionMode === "branch_pool" && !specificSmUser) {
          // Masuk ke Pool Cadangan Cabang Netral (tanpa SM & tanpa Marketing)
          salesManagerId = null;
          salesManagerName = null;
          unassignedCount++;
        } else if (distributionMode === "sm_queue") {
          // Masuk ke antrean Sales Manager (belum ditugaskan ke marketing)
          if (!specificSmUser && branchSms.length > 0) {
            // Distribusi Round-Robin adil ke seluruh Sales Manager aktif di cabang tersebut
            if (smQueuePointers[targetBranch] === undefined) {
              smQueuePointers[targetBranch] = 0;
            }
            const chosenSm = branchSms[smQueuePointers[targetBranch] % branchSms.length];
            smQueuePointers[targetBranch]++;
            salesManagerId = chosenSm.id;
            salesManagerName = chosenSm.name;
          }
          if (salesManagerId) {
            smQueueCount++;
          } else {
            unassignedCount++;
          }
        } else {
          // Default: auto_round_robin
          if (specificSmUser) {
            // KRITIS: Jika SM tertentu dipilih (atau yang mengimpor adalah SM itu sendiri),
            // HANYA distribusikan ke marketing di bawah supervisi SM tersebut!
            // Jika SM tersebut belum memiliki marketing aktif, masukkan ke Antrean SM tersebut (JANGAN bocor ke SM lain!).
            const smTeam = branchMarketers.filter((u) => u.manager_id === specificSmUser.id);
            if (smTeam.length > 0) {
              const { marketer } = pickMarketerForImportRow(
                smTeam,
                cleanCity,
                targetBranch,
                smTeamPointers,
                specificSmUser.id,
                wfImport.mktById
              );
              assignedTo = marketer.id;
              assignedName = marketer.name;
              salesManagerId = specificSmUser.id;
              salesManagerName = specificSmUser.name;
              assignedCount++;
            } else {
              // Masuk ke Antrean SM terkait (aman dari kebocoran lintas-SM)
              salesManagerId = specificSmUser.id;
              salesManagerName = specificSmUser.name;
              smQueueCount++;
            }
          } else {
            // Admin memilih "Otomatis" untuk seluruh cabang (memprioritaskan kecocokan Kota Domisili & Produktivitas)
            if (branchMarketers.length > 0) {
              const { marketer } = pickMarketerForImportRow(
                branchMarketers,
                cleanCity,
                targetBranch,
                branchPointers,
                targetBranch,
                wfImport.mktById
              );
              assignedTo = marketer.id;
              assignedName = marketer.name;
              const smInfo = resolveSmForMarketing(store, marketer);
              salesManagerId = smInfo.sales_manager_id;
              salesManagerName = smInfo.sales_manager_name;
              assignedCount++;
            } else if (branchSms.length > 0) {
              // Belum ada marketing aktif di cabang, bagi rata ke antrean Sales Manager cabang
              if (smQueuePointers[targetBranch] === undefined) {
                smQueuePointers[targetBranch] = 0;
              }
              const chosenSm = branchSms[smQueuePointers[targetBranch] % branchSms.length];
              smQueuePointers[targetBranch]++;
              salesManagerId = chosenSm.id;
              salesManagerName = chosenSm.name;
              smQueueCount++;
            } else {
              // Zero-Marketer & Zero-SM Fallback -> Pool Cadangan Cabang
              salesManagerId = null;
              salesManagerName = null;
              unassignedCount++;
            }
          }
        }
      }

      // Statistik per cabang
      if (!branchBreakdown[targetBranch]) {
        branchBreakdown[targetBranch] = {
          total: 0,
          assigned: 0,
          sm_queue: 0,
          pool: 0,
          marketers: branchMarketers.map((m) => m.name),
          sales_managers: specificSmUser ? [specificSmUser.name] : branchSms.map((s) => s.name)
        };
      }
      branchBreakdown[targetBranch].total++;
      if (assignedTo) {
        branchBreakdown[targetBranch].assigned++;
      } else if (salesManagerId) {
        branchBreakdown[targetBranch].sm_queue++;
      } else {
        branchBreakdown[targetBranch].pool++;
      }

      let noteAction = `Disimpan di Pool Cadangan Cabang ${targetBranch}`;
      if (assignedTo) {
        noteAction = `Dialokasikan otomatis ke Marketing ${assignedName}${salesManagerName ? ` (SM: ${salesManagerName})` : ""} via Distribusi Cabang ${targetBranch}`;
      } else if (salesManagerId) {
        noteAction = `Dialokasikan ke Jalur Antrean Sales Manager ${salesManagerName} (${targetBranch})`;
      }

      const rowNowIso = new Date().toISOString();
      const initialActivities = [
        {
          id: `act-${crypto.randomUUID()}`,
          type: "system",
          notes: noteAction,
          created_at: rowNowIso
        }
      ];

      leadsToPrepend.push({
        id: `lead-${crypto.randomUUID()}`,
        name,
        phone: cleanPhone,
        mobile_phone: cleanMobile || (/^08/.test(cleanPhone) ? cleanPhone : ""),
        telephone: cleanTel || (/^0[1-79]/.test(cleanPhone) ? cleanPhone : ""),
        city: cleanCity,
        branch: targetBranch,
        source: source || "Impor Database",
        nopen: cleanNopen,
        nip: nip || cleanNopen || "",
        pension_salary: salary,
        birth_date: birth_date || "1954-05-10",
        age: age || 65,
        status: "baru",
        follow_up_date: todayIso,
        assigned_to: assignedTo,
        assigned_name: assignedName,
        sales_manager_id: salesManagerId,
        sales_manager_name: salesManagerName,
        notes: "",
        activities: initialActivities,
        documents: [],
        created_at: rowNowIso,
        updated_at: rowNowIso
      });
      inserted++;
    }

    if (leadsToPrepend.length > 0) {
      store.leads.unshift(...leadsToPrepend.reverse());
    }

    const createdBatch = {
      id: `imp-${crypto.randomUUID()}`,
      filename: sanitizeSafeFilename(req.file.originalname, "impor_leads.xlsx"),
      user_name: req.user.name,
      uploaded_by_id: req.user.id,
      branch: explicitBranch || null,
      target_manager_id: explicitManagerId || null,
      total_rows: parsed.rows.length + (parsed.errors?.length || 0),
      inserted,
      skipped_duplicates,
      assigned_count: assignedCount,
      sm_queue_count: smQueueCount,
      unassigned_count: unassignedCount,
      branch_breakdown: branchBreakdown,
      error_count: errors.length,
      errors,
      created_at: new Date().toISOString()
    };
    store.imports.unshift(createdBatch);
    addAuditLog(
      req.user,
      "import_leads",
      createdBatch.filename,
      `Impor ${inserted} leads baru (${assignedCount} marketing, ${smQueueCount} antrean SM, ${unassignedCount} pool) dari ${createdBatch.filename}`,
      req.ip
    );
    return createdBatch;
  });
  res.json(batch);
});

// ============================================================================
// 6. 8-STAGE APPLICATION PROGRESS & DUAL CONTROL (VALIDATE)
// ============================================================================
app.get("/api/applications", requireAuth, (req, res) => {
  const store = getStore();
  let list = store.applications.filter((a) => canAccessApplication(req.user, a));

  const { q, stage, branch, date_from, date_to, manager_id } = req.query;
  const page = parseBoundedPage(req.query.page);
  const pageSize = parseBoundedPageSize(req.query.page_size, 10);

  if (q) {
    const sq = String(q).toLowerCase();
    list = list.filter((a) =>
      a.app_no.toLowerCase().includes(sq) ||
      a.lead_name.toLowerCase().includes(sq) ||
      (a.marketing_name || "").toLowerCase().includes(sq) ||
      (a.sales_manager_name && a.sales_manager_name.toLowerCase().includes(sq))
    );
  }
  if (manager_id) {
    list = list.filter(
      (a) =>
        a.sales_manager_id === manager_id ||
        (a.marketing_id && store.users.some((u) => u.id === a.marketing_id && u.manager_id === manager_id))
    );
  }
  if (stage === "cancelled" && !isCorrectionAdmin(req.user)) {
    return res.status(403).json({ detail: "Daftar pembatalan hanya untuk admin pusat." });
  }
  list = list.filter((a) => stage ? effectiveStage(a) === stage : !isCancelledApp(a));
  if (branch) list = list.filter((a) => a.branch === branch);
  if (date_from) list = list.filter((a) => isoTimestampToWibDate(a.created_at) >= date_from);
  if (date_to) list = list.filter((a) => isoTimestampToWibDate(a.created_at) <= date_to);

  const visibleBranches = Array.from(
    new Set(
      store.applications
        .filter((a) => canAccessApplication(req.user, a))
        .map((a) => a.branch)
        .filter(Boolean)
    )
  );
  const claimMap = new Map();
  for (const c of store.claims) {
    if (c.application_id) {
      const existing = claimMap.get(c.application_id);
      if (!existing || c.status === "PAID" || (existing.status !== "PAID" && c.status !== "REJECTED")) {
        const sc = serializeClaimForUser(c, req.user);
        claimMap.set(c.application_id, {
          id: sc.id,
          claim_no: sc.claim_no,
          status: sc.status,
          amount: sc.amount,
          amount_fixed: sc.amount_fixed,
          paid_at: sc.paid_at
        });
      }
    }
  }

  const total = list.length;
  const items = list.slice((page - 1) * pageSize, page * pageSize).map((a) =>
    serializeApplicationForUser(a, claimMap.get(a.id) || null, store, req.user)
  );
  res.json({ items, total, page, page_size: pageSize, branches: visibleBranches });
});

app.post("/api/applications/draft", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const body = req.body || {};
  const textErr = validateTextLengthLimit({ draft_notes: body.draft_notes, notes: body.notes }, ["draft_notes", "notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const nonNegErr = validateNonNegativeFields(body, ["plafond", "tenor", "pension_salary"]);
  if (nonNegErr) return res.status(400).json({ detail: nonNegErr });

  let lead = null;
  if (body.lead_id) {
    lead = store.leads.find((l) => l.id === body.lead_id);
    if (!lead) return res.status(404).json({ detail: "Lead nasabah tidak ditemukan." });
    if (!canAccessLead(req.user, lead, store)) {
      return res.status(403).json({ detail: "Anda tidak memiliki akses pada lead nasabah ini." });
    }
  }

  const cleanName = sanitizeCellValue(String(body.lead_name || body.name || lead?.name || "").trim()).slice(0, 120);
  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ detail: "Minimal Nama Calon Nasabah wajib diisi untuk menyimpan Draft Pengajuan." });
  }

  const bankKey = String(body.bank_key || (isBsiScopedUser(req.user) ? "bsi_prapen" : "ams2")).trim();
  if (!store.partner_parameters[bankKey] && bankKey !== "ams2") {
    return res.status(400).json({ detail: "Mitra bank pengajuan tidak dikenali." });
  }
  if (!canAccessBank(req.user, bankKey)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk membuat pengajuan pada mitra bank ini." });
  }

  const partnerCfg = store.partner_parameters[bankKey] || store.partner_parameters.ams2;
  const draftNotes = String(body.draft_notes ?? body.notes ?? "").trim();
  const plafondVal = Math.max(0, Math.round(Number(body.plafond || 0) || 0));
  const tenorVal = Math.max(0, Math.round(Number(body.tenor || 0) || 0));
  const salaryVal = body.pension_salary !== undefined && body.pension_salary !== ""
    ? Math.max(0, Math.round(Number(body.pension_salary) || 0))
    : null;
  const birthDateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(body.birth_date || "").trim())
    ? String(body.birth_date).trim()
    : null;

  const createdDraftApp = withTransaction(() => {
    const assignedMktUser =
      (req.user.role === "marketing" ? req.user : null) ||
      resolveAssignedMarketingUser(store, body.marketing_id) ||
      resolveAssignedMarketingUser(store, lead?.assigned_to);
    const smContextId =
      req.user.role === "sales_manager"
        ? req.user.id
        : (lead?.sales_manager_id || null);
    const smContextName =
      req.user.role === "sales_manager"
        ? req.user.name
        : (lead?.sales_manager_name || null);
    const smInfo = assignedMktUser
      ? (req.user.role === "sales_manager"
          ? { sales_manager_id: req.user.id, sales_manager_name: req.user.name }
          : resolveSmForMarketing(store, assignedMktUser, smContextId, smContextName))
      : resolveSmForMarketing(store, null, smContextId, smContextName);

    const isDirectSm = !assignedMktUser && Boolean(smInfo.sales_manager_id);
    const resolvedBranch = normalizeBranch(
      lead?.branch ||
      (!isGlobalBranchScope(req.user) ? req.user.branch : (body.branch || "BANDUNG"))
    );
    const resolvedCity = formatCanonicalCity(
      body.city || lead?.city || inferCityFromLeadContext(null, resolvedBranch) || (getCitiesForBranch(resolvedBranch)[0] || "Kota Bandung"),
      resolvedBranch
    );
    const contacts = resolveLeadContacts({
      phone: body.phone ?? lead?.phone ?? "",
      mobile_phone: body.mobile_phone ?? body.phone ?? lead?.mobile_phone ?? lead?.phone ?? "",
      telephone: body.telephone ?? lead?.telephone ?? ""
    });
    const nowIso = new Date().toISOString();

    if (!lead) {
      const computedAge = birthDateStr ? (computeAgeDetail(birthDateStr).years || 60) : 60;
      lead = {
        id: `lead-${crypto.randomUUID()}`,
        name: cleanName,
        nopen: sanitizeCellValue(String(body.nopen || "").trim()).slice(0, 60),
        nip: sanitizeCellValue(String(body.nip || "").trim()).slice(0, 60),
        birth_date: birthDateStr || "",
        age: computedAge,
        phone: contacts.phone || "",
        mobile_phone: contacts.mobile_phone || contacts.phone || "",
        telephone: contacts.telephone || "",
        city: resolvedCity,
        branch: resolvedBranch,
        pension_salary: salaryVal ?? 0,
        status: "tertarik",
        owner_type: isDirectSm ? "sales_manager" : "marketing",
        follow_up_date: todayWibIso(),
        source: "Draft Pengajuan",
        assigned_to: isDirectSm ? null : (assignedMktUser ? assignedMktUser.id : req.user.id),
        assigned_name: isDirectSm ? null : (assignedMktUser ? assignedMktUser.name : req.user.name),
        sales_manager_id: smInfo.sales_manager_id,
        sales_manager_name: smInfo.sales_manager_name,
        notes: draftNotes || "Draft pengajuan sedang dilengkapi dokumen/datanya.",
        activities: [],
        documents: [],
        created_at: nowIso,
        updated_at: nowIso
      };
      store.leads.unshift(lead);
    } else {
      lead.name = cleanName;
      if (body.nopen !== undefined) lead.nopen = sanitizeCellValue(String(body.nopen || "").trim()).slice(0, 60);
      if (body.nip !== undefined) lead.nip = sanitizeCellValue(String(body.nip || "").trim()).slice(0, 60);
      if (birthDateStr) {
        lead.birth_date = birthDateStr;
        const nextAge = computeAgeDetail(birthDateStr).years;
        if (nextAge > 0) lead.age = nextAge;
      }
      if (contacts.phone) lead.phone = contacts.phone;
      if (contacts.mobile_phone) lead.mobile_phone = contacts.mobile_phone;
      if (body.telephone !== undefined) lead.telephone = contacts.telephone || "";
      if (body.city) lead.city = resolvedCity;
      if (salaryVal !== null) lead.pension_salary = salaryVal;
      if (lead.status === "baru") lead.status = "tertarik";
      if (isDirectSm) lead.owner_type = "sales_manager";
      lead.updated_at = nowIso;
    }

    const ym = yearMonthWibCompact();
    const nextDraftAppNo = nextApplicationNo(store, ym);
    const appObj = {
      id: `app-${crypto.randomUUID()}`,
      app_no: nextDraftAppNo,
      sim_id: null,
      lead_id: lead.id,
      lead_name: lead.name,
      is_draft: true,
      draft_notes: draftNotes,
      owner_type: isDirectSm ? "sales_manager" : "marketing",
      marketing_id: isDirectSm ? null : (assignedMktUser ? assignedMktUser.id : req.user.id),
      marketing_name: isDirectSm ? "" : (assignedMktUser ? assignedMktUser.name : req.user.name),
      sales_manager_id: smInfo.sales_manager_id,
      sales_manager_name: smInfo.sales_manager_name,
      branch: resolvedBranch,
      bank_key: bankKey,
      bank_name: partnerCfg?.name || bankKey,
      debtor_type: sanitizeCellValue(String(body.debtor_type || "Pensiun").trim()).slice(0, 80) || "Pensiun",
      dapem: ["TASPEN", "ASABRI"].includes(String(body.dapem || "").toUpperCase())
        ? String(body.dapem).toUpperCase()
        : "TASPEN",
      plafond: plafondVal,
      tenor: tenorVal,
      stage: "upload_dokumen",
      stage_index: 0,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: req.user.name, at: nowIso }
      },
      pending: {
        party: isDirectSm ? "sales_manager" : "marketing",
        type: "draft",
        note: draftNotes || "Draft Pengajuan tersimpan. Lengkapi data nasabah, nominal plafond/tenor, dan 8 dokumen wajib sebelum diajukan."
      },
      rejected: false,
      reject_reason: null,
      booking: null,
      checklist: DOC_TEMPLATE.map((d) => ({
        ...d,
        status: null,
        filename: null,
        uploaded_at: null,
        versions: 0,
        note: ""
      })),
      history: [
        {
          id: `h-${crypto.randomUUID()}`,
          action: "saved_draft",
          note: `Draft Pengajuan disimpan sementara${draftNotes ? `: ${draftNotes}` : ""}`,
          user_name: req.user.name,
          role: req.user.role,
          at: nowIso
        }
      ],
      created_at: nowIso,
      updated_at: nowIso
    };

    store.applications.unshift(appObj);
    syncApplicationLead(store, appObj.lead_id, nowIso);
    addAuditLog(
      req.user,
      "create_application_draft",
      appObj.app_no,
      `Membuat Draft Pengajuan ${appObj.app_no} untuk ${lead.name}`,
      req.ip
    );
    return appObj;
  });

  res.status(201).json(serializeApplicationForUser(createdDraftApp, null, store, req.user));
});

app.patch("/api/applications/:id/draft", requireAuth, requireRoles("marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"), (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan." });
  if (!canAccessApplication(req.user, appItem, store)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada pengajuan ini." });
  }
  if (isCancelledApp(appItem) || isRejectedApp(appItem) || appItem.stage === "booking_live") {
    return res.status(409).json({ detail: "Pengajuan final atau ditolak tidak dapat disimpan sebagai draft." });
  }
  if (appItem.stage !== "upload_dokumen") {
    return res.status(409).json({ detail: "Pengajuan sudah diteruskan ke tahap verifikasi bank dan tidak dapat diubah sebagai draft." });
  }
  if (
    (req.user.role === "marketing" || req.user.role === "sales_manager") &&
    appItem.pending?.party === "admin_ops" &&
    appItem.pending?.type === "pemeriksaan"
  ) {
    return res.status(409).json({ detail: "Pengajuan sedang diperiksa Admin Operasional. Tunggu hasil verifikasi atau permintaan revisi." });
  }

  const body = req.body || {};
  const textErr = validateTextLengthLimit({ draft_notes: body.draft_notes, notes: body.notes }, ["draft_notes", "notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const nonNegErr = validateNonNegativeFields(body, ["plafond", "tenor", "pension_salary"]);
  if (nonNegErr) return res.status(400).json({ detail: nonNegErr });

  if (body.bank_key !== undefined) {
    const nextBank = String(body.bank_key || "").trim();
    if (!store.partner_parameters[nextBank] && nextBank !== "ams2") {
      return res.status(400).json({ detail: "Mitra bank pengajuan tidak dikenali." });
    }
    if (!canAccessBank(req.user, nextBank)) {
      return res.status(403).json({ detail: "Anda tidak memiliki akses pada mitra bank ini." });
    }
    if (appItem.sim_id && nextBank !== appItem.bank_key) {
      return res.status(409).json({ detail: "Mitra bank pada pengajuan yang terikat simulasi final tidak dapat diganti langsung." });
    }
  }

  const nowIso = new Date().toISOString();
  withTransaction(() => {
    const lead = appItem.lead_id ? store.leads.find((l) => l.id === appItem.lead_id) : null;
    if (body.lead_name !== undefined || body.name !== undefined) {
      const cleanName = sanitizeCellValue(String(body.lead_name ?? body.name ?? "").trim()).slice(0, 120);
      if (cleanName.length >= 2) {
        appItem.lead_name = cleanName;
        if (lead) lead.name = cleanName;
      }
    }

    if (!appItem.sim_id) {
      if (body.bank_key !== undefined) {
        const nextBank = String(body.bank_key).trim();
        const partnerCfg = store.partner_parameters[nextBank] || store.partner_parameters.ams2;
        appItem.bank_key = nextBank;
        appItem.bank_name = partnerCfg?.name || nextBank;
      }
      if (body.plafond !== undefined && body.plafond !== "") {
        appItem.plafond = Math.max(0, Math.round(Number(body.plafond) || 0));
      }
      if (body.tenor !== undefined && body.tenor !== "") {
        appItem.tenor = Math.max(0, Math.round(Number(body.tenor) || 0));
      }
      if (body.dapem !== undefined && ["TASPEN", "ASABRI"].includes(String(body.dapem).toUpperCase())) {
        appItem.dapem = String(body.dapem).toUpperCase();
      }
      if (body.debtor_type !== undefined) {
        const dt = sanitizeCellValue(String(body.debtor_type || "").trim()).slice(0, 80);
        if (dt) appItem.debtor_type = dt;
      }
    }

    if (lead) {
      if (body.nopen !== undefined) lead.nopen = sanitizeCellValue(String(body.nopen || "").trim()).slice(0, 60);
      if (body.nip !== undefined) lead.nip = sanitizeCellValue(String(body.nip || "").trim()).slice(0, 60);
      if (body.birth_date !== undefined) {
        const bStr = String(body.birth_date || "").trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(bStr)) {
          lead.birth_date = bStr;
          const nextAge = computeAgeDetail(bStr).years;
          if (nextAge > 0) lead.age = nextAge;
        }
      }
      if (body.pension_salary !== undefined && body.pension_salary !== "") {
        lead.pension_salary = Math.max(0, Math.round(Number(body.pension_salary) || 0));
      }
      if (body.city !== undefined && String(body.city).trim()) {
        lead.city = formatCanonicalCity(String(body.city).trim(), lead.branch || appItem.branch);
      }
      if (body.phone !== undefined || body.mobile_phone !== undefined || body.telephone !== undefined) {
        const contacts = resolveLeadContacts({
          phone: body.phone ?? lead.phone ?? "",
          mobile_phone: body.mobile_phone ?? body.phone ?? lead.mobile_phone ?? lead.phone ?? "",
          telephone: body.telephone ?? lead.telephone ?? ""
        });
        if (contacts.phone) lead.phone = contacts.phone;
        if (contacts.mobile_phone) lead.mobile_phone = contacts.mobile_phone;
        if (body.telephone !== undefined) lead.telephone = contacts.telephone || "";
      }
      if (body.notes !== undefined) {
        lead.notes = String(body.notes || "").trim();
      }
      lead.updated_at = nowIso;
    }

    if (body.draft_notes !== undefined) {
      appItem.draft_notes = String(body.draft_notes || "").trim();
    }

    const markAsDraft = body.mark_as_draft !== false;
    const directSm = isDirectSmApplication(store, appItem);
    if (markAsDraft && appItem.pending?.type !== "revisi") {
      appItem.is_draft = true;
      appItem.pending = {
        party: directSm ? "sales_manager" : "marketing",
        type: "draft",
        note: appItem.draft_notes || "Draft Pengajuan tersimpan sementara. Lanjutkan saat dokumen/data nasabah sudah lengkap."
      };
    }

    appItem.updated_at = nowIso;
    appItem.history.push({
      id: `h-${crypto.randomUUID()}`,
      action: "saved_draft",
      note: `Menyimpan progres Draft Pengajuan${appItem.draft_notes ? ` (${appItem.draft_notes})` : ""}`,
      user_name: req.user.name,
      role: req.user.role,
      at: nowIso
    });
    addAuditLog(req.user, "save_application_draft", appItem.app_no, `Menyimpan progres draft pengajuan ${appItem.app_no}`, req.ip);
  });

  res.json(serializeApplicationForUser(appItem, null, store, req.user));
});

app.get("/api/applications/:id", requireAuth, (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada pengajuan ini." });
  }
  const claim =
    store.claims.find((c) => c.application_id === appItem.id && c.status === "PAID") ||
    store.claims.find((c) => c.application_id === appItem.id && c.status !== "REJECTED") ||
    store.claims.find((c) => c.application_id === appItem.id);
  const sc = serializeClaimForUser(claim, req.user, store);
  res.json(
    serializeApplicationForUser(
      appItem,
      sc ? { id: sc.id, claim_no: sc.claim_no, status: sc.status, amount: sc.amount, amount_fixed: sc.amount_fixed, paid_at: sc.paid_at } : null,
      store, req.user
    )
  );
});

app.get("/api/applications/:id/documents-zip", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch"), (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunduh berkas pengajuan ini." });
  }

  const entries = [];
  (appItem.checklist || []).forEach((doc, idx) => {
    if (!doc.filename) return;
    const fileId = documentFileId(appItem, doc);
    const stored = fileId && getUploadedFile(fileId);
    let fileBuf = null;
    let fileName = doc.filename;
    let fileDate = doc.uploaded_at ? new Date(doc.uploaded_at) : new Date();

    if (stored) {
      fileBuf = Buffer.from(stored.data);
      fileName = stored.filename || doc.filename;
    } else if (!IS_PROD && doc.filename) {
      const sim =
        store.simulations.find((s) => s.id === appItem.sim_id && s.status !== "draft" && !s.result?.is_draft) ||
        store.simulations.find((s) => s.status !== "draft" && !s.result?.is_draft);
      if (sim) {
        fileBuf = generateSimulationPdfBuffer(sim);
      }
    }

    if (fileBuf && fileBuf.length > 0) {
      const numPrefix = String(idx + 1).padStart(2, "0");
      const safeEntryName = `${numPrefix}_${doc.key}_${sanitizeSafeFilename(fileName, `${doc.key}.pdf`)}`;
      entries.push({
        name: safeEntryName,
        data: fileBuf,
        date: fileDate
      });
    }
  });

  if (!entries.length) {
    return res.status(400).json({ detail: "Belum ada berkas dokumen yang diunggah pada pengajuan ini." });
  }

  const zipBuf = buildZipBuffer(entries);
  const cleanLeadName = sanitizeSafeFilename(appItem.lead_name || "NASABAH", "NASABAH");
  const cleanAppNo = sanitizeSafeFilename(appItem.app_no || "APP", "APP");
  const zipFilename = `Dokumen_Pengajuan_${cleanLeadName}_${cleanAppNo}.zip`;

  addAuditLog(req.user, "download_documents_zip", appItem.app_no, `Mengunduh ${entries.length} dokumen (${zipFilename})`, req.ip);

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="${zipFilename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(zipBuf);
});

app.post("/api/applications/:id/documents/:key", requireAuth, upload.single("file"), (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunggah dokumen pada pengajuan ini." });
  }
  if (isCancelledApp(appItem)) return res.status(409).json({ detail: "Pengajuan sudah dibatalkan." });
  if (isRejectedApp(appItem)) {
    return res.status(400).json({ detail: "Pengajuan yang telah ditolak tidak dapat diubah dokumennya." });
  }
  const doc = appItem.checklist.find((d) => d.key === req.params.key);
  if (!doc) return res.status(404).json({ detail: "Item dokumen tidak ditemukan" });
  if (!req.file) return res.status(400).json({ detail: "Pilih file PDF, JPG, atau PNG" });
  const detected = detectSafeDocumentType(req.file.buffer, req.file.originalname);
  if (!detected) {
    return res.status(400).json({
      detail: "Format berkas tidak didukung atau mengandung konten aktif. Hanya file PDF, JPG, atau PNG asli yang diperbolehkan."
    });
  }

  if (appItem.stage === "booking_live") return res.status(409).json({ detail: "Dokumen pengajuan yang sudah Booking/Live tidak dapat diganti." });
  if (
    (req.user.role === "marketing" || req.user.role === "sales_manager") &&
    appItem.stage !== "upload_dokumen" &&
    !["marketing", "sales_manager"].includes(appItem.pending?.party) &&
    appItem.pending?.type !== "revisi"
  ) {
    return res.status(403).json({
      detail: "Dokumen pengajuan sudah masuk tahap verifikasi bank dan hanya dapat diperbarui jika diminta revisi oleh Admin."
    });
  }
  const isSmBackupUpload = req.user.role === "sales_manager" && !isDirectSmApplication(store, appItem);
  withTransaction(() => {
    const previousId = documentFileId(appItem, doc);
    const previous = previousId && getUploadedFile(previousId);
    const previousVersion = documentVersion(doc);
    doc.version_history = Array.isArray(doc.version_history) ? doc.version_history : [];
    if (previous && !doc.version_history.some((item) => item.file_id === previousId)) {
      doc.version_history.push({ version: previousVersion, file_id: previousId, filename: previous.filename,
        sha256: documentHash(previous.data), uploaded_at: doc.uploaded_at });
    }
    const version = previous ? previousVersion + 1 : Math.max(1, (doc.versions || 0) + 1);
    const fileId = `appdoc-${appItem.id}-${doc.key}-v${version}-${crypto.randomUUID()}`;
    const safeFilename = enforceDetectedExtension(req.file.originalname, doc.key, detected.ext);
    saveUploadedFile(fileId, safeFilename, detected.mime, req.file.buffer);
    doc.file_id = fileId;
    doc.versions = version;
    doc.sha256 = documentHash(req.file.buffer);
    doc.version_history.push({ version, file_id: fileId, filename: safeFilename,
      sha256: doc.sha256, uploaded_at: new Date().toISOString(), uploaded_by_id: req.user.id });
    delete doc.reviewed_version; delete doc.reviewed_sha256; delete doc.reviewed_by; delete doc.reviewed_at;
    doc.status = "diunggah";
    doc.filename = safeFilename;
    doc.uploaded_at = new Date().toISOString();
    doc.note = "";

    appItem.history.push({
      id: `h-${crypto.randomUUID()}`,
      action: "upload_dokumen",
      note: isSmBackupUpload
        ? `Mengunggah ${doc.label} (${doc.filename}) — dibantu Sales Manager`
        : `Mengunggah ${doc.label} (${doc.filename})`,
      user_name: req.user.name,
      role: req.user.role,
      at: new Date().toISOString()
    });
  });
  res.json(doc);
});

app.get("/api/applications/:id/documents/:key", requireAuth, (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk melihat dokumen pengajuan ini." });
  }
  const doc = appItem.checklist.find((d) => d.key === req.params.key);
  if (!doc || !doc.filename) {
    return res.status(404).json({ detail: "Berkas dokumen belum diunggah." });
  }
  const fileId = documentFileId(appItem, doc);
  const stored = fileId && getUploadedFile(fileId);
  const isCorruptOrDummy = stored && (!stored.data || stored.data.length < 15);

  if (stored && !isCorruptOrDummy) {
    const safeStoredName = sanitizeSafeFilename(stored.filename, `${doc.key}.pdf`);
    addAuditLog(req.user, "download_app_document", appItem.app_no, `Mengunduh dokumen KYC ${doc.label} (${appItem.app_no})`, req.ip);
    res.setHeader("Content-Type", stored.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${safeStoredName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Document-Version", String(documentVersion(doc)));
    res.setHeader("X-Document-SHA256", documentHash(stored.data));
    return res.send(Buffer.from(stored.data));
  }
  // Synthetic files belong only to the local demo, never production documents.
  if (!IS_PROD && doc.filename) {
    const sim =
      store.simulations.find((s) => s.id === appItem.sim_id && s.status !== "draft" && !s.result?.is_draft) ||
      store.simulations.find((s) => s.status !== "draft" && !s.result?.is_draft);
    if (sim) {
      const pdfBuf = generateSimulationPdfBuffer(sim);
      const safeDocName = sanitizeSafeFilename(doc.filename, `${doc.key}.pdf`);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${safeDocName}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      return res.send(pdfBuf);
    }
  }
  if (isCorruptOrDummy) {
    return res.status(422).json({
      detail: `Berkas dokumen '${doc.filename}' rusak atau tidak lengkap (${stored.data?.length || 0} bytes). Silakan unggah ulang berkas dokumen asli.`
    });
  }
  return res.status(404).json({ detail: "Berkas dokumen tidak ditemukan." });
});

app.post("/api/applications/:id/documents/:key/review", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch"), (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk memverifikasi dokumen pengajuan ini." });
  }
  const doc = appItem.checklist.find((d) => d.key === req.params.key);
  if (!doc) return res.status(404).json({ detail: "Dokumen tidak ditemukan" });

  const { status, note, expected_version, expected_sha256 } = req.body || {};
  const textErr = validateTextLengthLimit({ note }, ["note"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const normalizedStatus = status === "lengkap" ? "diterima" : status;
  if (!["diterima", "ditolak", "diunggah"].includes(normalizedStatus)) {
    return res.status(400).json({ detail: "Status verifikasi dokumen tidak valid." });
  }
  if (normalizedStatus === "diterima" && !doc.filename) {
    return res.status(400).json({ detail: "Dokumen belum diunggah sehingga tidak dapat disetujui (diterima)." });
  }
  if (normalizedStatus === "ditolak" && !String(note || "").trim()) {
    return res.status(400).json({ detail: "Catatan alasan penolakan/revisi dokumen wajib diisi." });
  }

  if (isCancelledApp(appItem) || isRejectedApp(appItem) || appItem.stage === "booking_live") return res.status(409).json({ detail: "Pengajuan yang final tidak dapat diubah verifikasi dokumennya." });
  const fileId = documentFileId(appItem, doc);
  const stored = fileId && getUploadedFile(fileId);
  if (normalizedStatus === "diterima" && !stored) return res.status(400).json({ detail: "Berkas asli tidak ditemukan. Unggah ulang sebelum menyetujui." });
  if (!Number.isInteger(expected_version) || expected_version !== documentVersion(doc)) return res.status(409).json({ error_code: "DOCUMENT_VERSION_CONFLICT", detail: "Versi berkas berubah atau belum dipilih. Buka dan periksa kembali berkas terbaru." });
  const currentHash = stored && documentHash(stored.data);
  if (normalizedStatus === "diterima" && expected_sha256 !== currentHash) return res.status(409).json({ error_code: "DOCUMENT_VERSION_CONFLICT", detail: "Isi berkas berubah. Buka dan periksa kembali berkas terbaru." });
  withTransaction(() => {
    doc.status = normalizedStatus;
    doc.reviewed_version = documentVersion(doc);
    doc.reviewed_sha256 = currentHash || null;
    doc.note = note || "";
    doc.reviewed_by = req.user.name;
    doc.reviewed_at = new Date().toISOString();
    if (normalizedStatus === "ditolak") {
      const revisionParty = isDirectSmApplication(store, appItem) ? "sales_manager" : "marketing";
      appItem.pending = { party: revisionParty, type: "revisi", note: `Revisi dokumen ${doc.label}: ${note}` };
    } else if (normalizedStatus === "diterima") {
      const allAccepted = appItem.checklist.every((d) => documentAccepted(appItem, d, getUploadedFile));
      if (allAccepted && appItem.pending?.type === "revisi") {
        appItem.pending = { party: "admin_ops", type: "pemeriksaan", note: "Seluruh dokumen telah diperbaiki dan diterima." };
      }
    }
    appItem.history.push({
      id: `h-${crypto.randomUUID()}`,
      action: `review_${normalizedStatus}`,
      note: `${doc.label}: ${normalizedStatus}${note ? ` (${note})` : ""}`,
      user_name: req.user.name,
      role: req.user.role,
      at: new Date().toISOString()
    });
  });
  res.json(doc);
});

const CORRECTION_ROLES = ["super_admin", "admin_ops"];
const CORRECTION_ACTIONS = ["correct_booking_rejected", "cancel_application", "restore_application", "reopen_application"];
const isCorrectionAdmin = (user) => CORRECTION_ROLES.includes(user?.role);
const linkedToApplication = (item, a) => item.application_id === a.id || (a.app_no && item.app_no === a.app_no);

function blockedClaimMutation(store, claim, res) {
  if (!store.applications.some((a) => isCancelledApp(a) && linkedToApplication(claim, a))) return false;
  res.status(409).json({ detail: "Klaim pengajuan yang dibatalkan tidak dapat diubah." });
  return true;
}

function correctionLock(claims) {
  if (claims.some((c) => c.status === "PAID" || c.paid_at || c.payment_proof || c.payment_file_id ||
      c.history?.some((h) => h.action === "PAID") ||
      (c.id && db.prepare("SELECT 1 FROM uploaded_files WHERE id = ?").get(`${c.id}-payment`)))) {
    return ["HAS_PAID_CLAIM", "Ada pembayaran atau bukti transfer. Pengajuan tidak dapat dikoreksi, dibatalkan, atau dihapus."];
  }
  if (claims.some((c) => c.status !== "REJECTED")) {
    return ["HAS_ACTIVE_CLAIM", "Selesaikan klaim aktif sebelum mengubah pengajuan."];
  }
  return null;
}

function purgeLock(store, a, claims) {
  if (!isCancelledApp(a) || a.is_dummy !== true) {
    return ["NOT_CANCELLED_DUMMY", "Hanya data uji yang sudah dibatalkan (dicentang dummy) yang dapat dihapus permanen."];
  }
  if (claims.length || a.claim_id || a.claim) return ["HAS_CLAIM", "Riwayat klaim harus dipertahankan."];
  if (store.applications.some((other) =>
      other.id !== a.id &&
      (other.app_no === a.app_no || other.reopened_from_id === a.id || (a.app_no && other.reopened_from_app_no === a.app_no))
    ) ||
    store.leads.some((l) => linkedToApplication(l, a)) ||
    store.lead_requests.some((r) => linkedToApplication(r, a))) {
    return ["HAS_REFERENCE", "Nomor tidak unik atau pengajuan masih dirujuk data lain."];
  }
  return null;
}

function purgeDummyApplicationInStore(store, a, now) {
  const referenced = new Set();
  for (const other of store.applications || []) {
    if (!other || other.id === a.id) continue;
    if (other.file_id) referenced.add(other.file_id);
    for (const ver of other.version_history || []) {
      if (ver?.file_id) referenced.add(ver.file_id);
    }
    for (const doc of other.checklist || []) {
      const fid = documentFileId(other, doc);
      if (fid) referenced.add(fid);
      if (doc?.file_id) referenced.add(doc.file_id);
      for (const ver of doc?.version_history || []) {
        if (ver?.file_id) referenced.add(ver.file_id);
      }
    }
  }
  for (const claim of store.claims || []) {
    if (claim.booking_file_id) referenced.add(claim.booking_file_id);
    if (claim.payment_file_id) referenced.add(claim.payment_file_id);
    if (claim.id) {
      referenced.add(`${claim.id}-booking`);
      referenced.add(`${claim.id}-payment`);
    }
  }
  for (const lead of store.leads || []) {
    for (const doc of lead.documents || []) {
      if (doc?.id) referenced.add(doc.id);
    }
  }

  const candidateFiles = new Set();
  if (a.file_id) candidateFiles.add(a.file_id);
  for (const ver of a.version_history || []) {
    if (ver?.file_id) candidateFiles.add(ver.file_id);
  }
  for (const doc of a.checklist || []) {
    const fid = documentFileId(a, doc);
    if (fid) candidateFiles.add(fid);
    if (doc?.file_id) candidateFiles.add(doc.file_id);
    for (const ver of doc?.version_history || []) {
      if (ver?.file_id) candidateFiles.add(ver.file_id);
    }
  }
  const prefix = `appdoc-${a.id}-`;
  for (const row of db.prepare("SELECT id FROM uploaded_files WHERE id >= ? AND id < ?").all(prefix, `appdoc-${a.id}.`)) {
    if (row?.id) candidateFiles.add(row.id);
  }
  for (const fid of candidateFiles) {
    if (fid && !referenced.has(fid)) {
      deleteUploadedFile(fid);
    }
  }

  for (const sim of store.simulations || []) {
    if (!sim) continue;
    const linked = linkedToApplication(sim, a);
    if (linked) {
      delete sim.application_id;
      delete sim.app_no;
    }
    if (((a.sim_id && sim.id === a.sim_id) || linked) && (sim.status === "submitted" || sim.status === "converted")) {
      sim.status = "saved";
    }
  }

  for (const parent of store.applications || []) {
    if (parent && parent.id !== a.id && a.app_no && parent.reopened_to_app_no === a.app_no) {
      delete parent.reopened_to_app_no;
    }
  }

  (store.meta.purged_application_numbers ??= []).push(a.app_no);
  const idx = store.applications.indexOf(a);
  if (idx !== -1) store.applications.splice(idx, 1);
  if (a.lead_id) syncApplicationLead(store, a.lead_id, now);
}

function correctionCapabilities(store, a) {
  const claims = store.claims.filter((c) => linkedToApplication(c, a));
  const cancelled = isCancelledApp(a);
  const rejected = isRejectedApp(a);
  const conflict = cancelled && a.lead_id && isBookingLiveApp({ ...a, cancelled_at: null }) &&
    store.applications.some((other) => other.lead_id === a.lead_id && isBookingLiveApp(other));
  const lock = correctionLock(claims) || (conflict ? ["BOOKING_CONFLICT", "Lead ini sudah memiliki booking lain."] : null);
  const purge = lock || purgeLock(store, a, claims);
  return {
    correction_state: crypto.createHash("sha256").update(JSON.stringify(a)).digest("hex"),
    can_correct_booking: !lock && isBookingLiveApp(a),
    can_cancel: !lock && !cancelled,
    can_restore: !lock && cancelled,
    can_reopen: !lock && rejected && !cancelled && !a.reopened_to_app_no,
    can_delete: !purge,
    action_protection_code: lock?.[0] ?? null,
    action_protection_reason: lock?.[1] ?? null,
    delete_protection_code: purge?.[0] ?? null,
    delete_protection_reason: purge?.[1] ?? null
  };
}

function rejectApplication(a, user, reason, now) {
  a.stage_data ??= {};
  if (a.booking || a.stage_data.booking_live) {
    a.prior_booking = { booking: a.booking, stage_data: a.stage_data.booking_live };
    delete a.stage_data.booking_live;
  }
  a.booking = null;
  a.is_draft = false;
  a.rejected = true;
  a.reject_reason = reason;
  a.stage = "ditolak";
  a.stage_index = APP_STAGES.findIndex((s) => s.key === a.stage);
  a.pending = null;
  a.stage_data.ditolak = { by_name: user.name, date: isoTimestampToWibDate(now), at: now };
  a.updated_at = now;
}

function handleCorrection(req, res, store, a, action) {
  const body = req.body || {};
  const deleting = action === "delete_application";
  const reason = validateLeadDeleteReason(deleting ? body.reason : body.note);
  if (!reason.ok) return res.status(400).json({ detail: "Isi alasan dengan 5–240 karakter." });
  if (!a.app_no || body.confirm_app_no !== a.app_no) return res.status(400).json({ detail: "Nomor pengajuan tidak cocok." });
  if (body.dummy !== undefined && typeof body.dummy !== "boolean") return res.status(400).json({ detail: "Penanda data uji tidak valid." });
  const deny = (protection_code, detail) => res.status(409).json({ error_code: "APPLICATION_PROTECTED", protection_code, detail });
  // Tidak ada await antara pengecekan dan transaksi pada proses tunggal.
  const caps = correctionCapabilities(store, a);
  if (caps.action_protection_code) return deny(caps.action_protection_code, caps.action_protection_reason);
  if (deleting && !caps.can_delete) return deny(caps.delete_protection_code, caps.delete_protection_reason);
  if (body.expected_state !== caps.correction_state ||
      (action === "cancel_application" && !caps.can_cancel) ||
      (action === "correct_booking_rejected" && !caps.can_correct_booking) ||
      (action === "restore_application" && !caps.can_restore) ||
      (action === "reopen_application" && !caps.can_reopen)) {
    return deny("STALE_STATE", "Pengajuan sudah berubah. Muat ulang sebelum melanjutkan.");
  }
  const now = new Date().toISOString();
  const before = effectiveStage(a);
  let reopenedApp = null;
  withTransaction(() => {
    if (deleting) {
      purgeDummyApplicationInStore(store, a, now);
    } else {
      if (action === "correct_booking_rejected") {
        rejectApplication(a, req.user, reason.value, now);
      } else if (action === "reopen_application") {
        // Ulangi pengajuan: kloning pengajuan ditolak menjadi pengajuan baru.
        // Aplikasi asli tetap tercatat "ditolak" untuk audit; blob dokumen disalin
        // ke file_id baru milik klon agar unduhan/verifikasi tetap valid.
        const ym = yearMonthWibCompact();
        const appNo = nextApplicationNo(store, ym);
        const clonedApp = {
          id: `app-${crypto.randomUUID()}`,
          app_no: appNo,
          sim_id: a.sim_id || null,
          lead_id: a.lead_id,
          lead_name: a.lead_name,
          is_draft: false,
          rejected: false,
          reject_reason: null,
          stage: "upload_dokumen",
          stage_index: 0,
          stages: a.stages || [],
          stage_data: { upload_dokumen: { by_name: req.user.name, at: now } },
          pending: { party: "admin_ops", type: "pemeriksaan", note: "Pengajuan diulangi setelah penolakan bank." },
          booking: null,
          prior_booking: null,
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
          is_dummy: a.is_dummy || false,
          bank_key: a.bank_key,
          bank_name: a.bank_name,
          debtor_type: a.debtor_type,
          dapem: a.dapem,
          plafond: a.plafond,
          tenor: a.tenor,
          pension_salary: a.pension_salary,
          birth_date: a.birth_date,
          phone: a.phone,
          mobile_phone: a.mobile_phone,
          telephone: a.telephone,
          city: a.city,
          branch: a.branch,
          owner_type: a.owner_type,
          marketing_id: a.marketing_id,
          marketing_name: a.marketing_name,
          sales_manager_id: a.sales_manager_id,
          sales_manager_name: a.sales_manager_name,
          checklist: [],
          reopened_from_app_no: a.app_no,
          reopened_from_id: a.id,
          history: [
            {
              id: `h-${crypto.randomUUID()}`,
              action: "reopened",
              note: `Pengajuan diulangi dari ${a.app_no}. Alasan penolakan sebelumnya: ${a.reject_reason || "tidak tercatat"}. ${reason.value}`,
              user_name: req.user.name,
              role: req.user.role,
              at: now,
              dummy: false
            }
          ],
          created_at: now,
          updated_at: now
        };
        // Salin checklist + blob dokumen: file_id baru `appdoc-<cloneId>-<key>-v<n>-<uuid>`.
        for (const doc of a.checklist || []) {
          if (!doc?.key) continue;
          const copied = { ...doc, status: null, note: "", sha256: null, reviewed_at: null,
            reviewed_version: null, reviewed_sha256: null, reviewed_by: null,
            version_history: [] };
          let version = 0;
          const oldFileId = documentFileId(a, doc);
          const oldFile = oldFileId ? getUploadedFile(oldFileId) : null;
          if (oldFile) {
            version = 1;
            const newFileId = `appdoc-${clonedApp.id}-${doc.key}-v1-${crypto.randomUUID()}`;
            saveUploadedFile(newFileId, oldFile.filename, oldFile.mime_type, Buffer.from(oldFile.data));
            copied.file_id = newFileId;
            copied.sha256 = documentHash(oldFile.data);
            copied.filename = oldFile.filename;
            copied.uploaded_at = doc.uploaded_at || now;
            copied.versions = version;
            copied.version_history.push({ version, file_id: newFileId, filename: oldFile.filename,
              sha256: copied.sha256, uploaded_at: copied.uploaded_at });
            copied.status = "diunggah";
          } else {
            // Dokumen legacy/tanpa blob: mulai bersih agar tim mengunggah ulang berkas asli.
            delete copied.file_id;
            delete copied.versions;
            copied.filename = null;
            copied.uploaded_at = null;
          }
          clonedApp.checklist.push(copied);
        }
        store.applications.unshift(clonedApp);
        a.reopened_to_app_no = appNo;
        // Lead kembali "proses" lewat klon; aplikasi asli tetap ditolak.
        syncApplicationLead(store, clonedApp.lead_id, now);
        addAuditLog(req.user, "reopen_application", appNo,
          `${clonedApp.id}: ditolak (${a.app_no}) → upload_dokumen (${appNo}). Alasan: ${reason.value}`, req.ip);
        reopenedApp = clonedApp;
      } else if (action === "cancel_application") {
        a.cancelled_at = now;
        a.cancelled_by = req.user.id;
        a.cancellation_reason = reason.value;
        a.is_dummy = body.dummy === true;
      } else {
        delete a.cancelled_at;
        delete a.cancelled_by;
        delete a.cancellation_reason;
        delete a.is_dummy;
      }
      a.updated_at = now;
      if (action !== "reopen_application") {
        (a.history ??= []).push({
          id: `h-${crypto.randomUUID()}`, action, before, after: effectiveStage(a), note: reason.value,
          user_id: req.user.id, user_name: req.user.name, role: req.user.role, at: now, dummy: a.is_dummy === true
        });
        syncApplicationLead(store, a.lead_id, now);
      }
    }
    const after = deleting ? "deleted" : effectiveStage(a);
    addAuditLog(req.user, action, a.app_no,
      `${a.id}: ${before} → ${after}${a.is_dummy ? " (data uji)" : ""}. Alasan: ${reason.value}`, req.ip);
  });
  if (deleting) return res.json({ ok: true, deleted_id: a.id, app_no: a.app_no });
  return res.json(serializeApplicationForUser(reopenedApp || a, null, store, req.user));
}

app.delete("/api/applications/:id", requireAuth, requireRoles(...CORRECTION_ROLES), (req, res) => {
  const store = getStore();
  const a = store.applications.find((item) => item.id === req.params.id);
  if (!a) return res.status(404).json({ detail: "Pengajuan tidak ditemukan." });
  if (!canAccessApplication(req.user, a, store)) return res.status(403).json({ detail: "Akses pengajuan ditolak." });
  return handleCorrection(req, res, store, a, "delete_application");
});

const APP_ACTION_ROLE_MAP = {
  ...Object.fromEntries(CORRECTION_ACTIONS.map((action) => [action, CORRECTION_ROLES])),
  reopen_application: ["marketing", "sales_manager", "admin_branch", "admin_ops", "super_admin"], // Semua role pemilik boleh ulangi
  submit: ["marketing", "sales_manager", "super_admin", "admin_ops", "admin_branch"],
  request_revision: ["super_admin", "admin_ops", "admin_branch"],
  forward: ["super_admin", "admin_ops", "admin_branch"],
  advance: ["super_admin", "admin_ops", "admin_branch"],
  reject_bank: ["super_admin", "admin_ops", "admin_branch"],
  validate: ["super_admin"],
  resolve_validate: ["super_admin", "admin_ops"],
  accept_validate: ["super_admin"]
};

app.post("/api/applications/:id/action", requireAuth, (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada pengajuan ini." });
  }

  const { action, note, process_date, ref_no, booking_date, credit_no } = req.body || {};
  const textErr = validateTextLengthLimit({ note }, ["note"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const allowedRoles = typeof action === "string" && Object.hasOwn(APP_ACTION_ROLE_MAP, action) && APP_ACTION_ROLE_MAP[action];
  if (!allowedRoles) {
    return res.status(400).json({ detail: "Aksi pengajuan tidak dikenali." });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ detail: "Peran Anda tidak berwenang mengeksekusi aksi tahapan ini." });
  }
  if (CORRECTION_ACTIONS.includes(action)) return handleCorrection(req, res, store, appItem, action);
  if (isCancelledApp(appItem)) return res.status(409).json({ detail: "Pengajuan sudah dibatalkan." });
  if (isRejectedApp(appItem)) {
    return res.status(400).json({ detail: "Pengajuan yang sudah ditolak tidak dapat diproses lebih lanjut." });
  }
  if (
    appItem.stage === "booking_live" &&
    !["validate", "resolve_validate", "accept_validate"].includes(action)
  ) {
    return res.status(409).json({ detail: "Pengajuan sudah berstatus Booking/Live." });
  }

  // Validate required inputs before transaction
  if (action === "submit") {
    if (
      (req.user.role === "marketing" || req.user.role === "sales_manager") &&
      appItem.stage !== "upload_dokumen" &&
      !["marketing", "sales_manager"].includes(appItem.pending?.party) &&
      !["revisi", "draft"].includes(appItem.pending?.type)
    ) {
      return res.status(403).json({
        detail: "Pengajuan sudah masuk tahap verifikasi bank dan tidak sedang menunggu pengajuan berkas."
      });
    }
    if (!Number.isFinite(Number(appItem.plafond)) || Number(appItem.plafond) <= 0 || !Number.isFinite(Number(appItem.tenor)) || Number(appItem.tenor) <= 0) {
      return res.status(400).json({
        detail: "Tidak dapat mengajukan pemeriksaan: nominal Plafond dan Tenor pengajuan wajib dilengkapi terlebih dahulu."
      });
    }
    const unuploaded = (appItem.checklist || []).filter((d) => !d.filename || !getUploadedFile(documentFileId(appItem, d) || ""));
    if (unuploaded.length > 0) {
      return res.status(400).json({
        detail: `Tidak dapat mengajukan pemeriksaan: masih ada ${unuploaded.length} dokumen yang belum diunggah (${unuploaded.map((d) => d.label).join(", ")}).`
      });
    }
    const rejected = (appItem.checklist || []).filter((d) => d.status === "ditolak");
    if (rejected.length > 0) {
      return res.status(400).json({
        detail: `Tidak dapat mengajukan pemeriksaan: terdapat ${rejected.length} dokumen berstatus ditolak yang perlu diperbaiki (${rejected.map((d) => d.label).join(", ")}).`
      });
    }
  }
  if (action === "forward" || action === "advance") {
    if (isDraftApp(appItem)) {
      return res.status(400).json({
        detail: "Pengajuan masih berstatus Draft Sementara dan belum diajukan pemeriksaan oleh Marketing/SM."
      });
    }
  }
  if (action === "forward") {
    const notAccepted = (appItem.checklist || []).filter((d) => !documentAccepted(appItem, d, getUploadedFile));
    if (notAccepted.length > 0) {
      return res.status(400).json({
        detail: `Pengajuan belum dapat diteruskan ke bank: terdapat ${notAccepted.length} dokumen yang belum diverifikasi dan disetujui (${notAccepted.map((d) => d.label).join(", ")}).`
      });
    }
  }
  if (action === "request_revision" && !String(note || "").trim()) {
    return res.status(400).json({ detail: "Catatan revisi wajib diisi" });
  }
  if (action === "validate" && !String(note || "").trim()) {
    return res.status(400).json({ detail: "Alasan Validate wajib diisi oleh Super Admin" });
  }
  if (action === "resolve_validate" && !String(note || "").trim()) {
    return res.status(400).json({ detail: "Catatan perbaikan Validate wajib diisi" });
  }
  if (action === "reject_bank") {
    if (!String(note || "").trim()) return res.status(400).json({ detail: "Alasan penolakan bank wajib diisi" });
    // Klaim lama bisa terkait pengajuan dengan tahap yang sudah tidak konsisten.
    const lock = correctionLock(store.claims.filter((c) => linkedToApplication(c, appItem)));
    if (lock) return res.status(409).json({ error_code: "APPLICATION_PROTECTED", protection_code: lock[0], detail: lock[1] });
  }
  if (action === "advance") {
    {
      const notAccepted = (appItem.checklist || []).filter((d) => !documentAccepted(appItem, d, getUploadedFile));
      if (notAccepted.length > 0) {
        return res.status(400).json({
          detail: `Tahap pengajuan tidak dapat dimajukan: seluruh dokumen wajib diverifikasi dan disetujui (diterima) terlebih dahulu (${notAccepted.map((d) => d.label).join(", ")}).`
        });
      }
    }
    const nextIdx = Math.min(APP_STAGES.length - 2, appItem.stage_index + 1);
    const nextStage = APP_STAGES[nextIdx];
    if (nextStage.key === "booking_live" && (!booking_date || !credit_no)) {
      return res.status(400).json({ detail: "Tanggal booking dan Nomor Kredit Nasabah wajib diisi untuk Booking/Live" });
    }
  }

  const now = new Date().toISOString();
  withTransaction(() => {
    if (action === "submit") {
      appItem.is_draft = false;
      appItem.pending = { party: "admin_ops", type: "pemeriksaan", note: note || "Menunggu pemeriksaan kelengkapan dokumen oleh Admin Operasional" };
      syncApplicationLead(store, appItem.lead_id, now);
    } else if (action === "request_revision") {
      const revisionParty = isDirectSmApplication(store, appItem) ? "sales_manager" : "marketing";
      appItem.pending = { party: revisionParty, type: "revisi", note };
    } else if (action === "forward") {
      appItem.stage_index = 2; // verifikasi_bank
      appItem.stage = APP_STAGES[2].key;
      appItem.stage_data.pengajuan_bank = { by_name: req.user.name, date: process_date || isoTimestampToWibDate(now), ref_no };
      appItem.stage_data.verifikasi_bank = { by_name: req.user.name, date: process_date || isoTimestampToWibDate(now) };
      appItem.pending = null;
    } else if (action === "validate") {
      appItem.pending = { party: "admin_ops", type: "validate", note };
    } else if (action === "resolve_validate") {
      appItem.pending = { party: "super_admin", type: "pemeriksaan_validate", note };
    } else if (action === "accept_validate") {
      appItem.pending = null;
    } else if (action === "advance") {
      const nextIdx = Math.min(APP_STAGES.length - 2, appItem.stage_index + 1);
      const nextStage = APP_STAGES[nextIdx];
      if (nextStage.key === "booking_live") {
        appItem.booking = { date: booking_date, credit_no, confirmed_by: req.user.name };
      }
      appItem.stage_index = nextIdx;
      appItem.stage = nextStage.key;
      appItem.stage_data[nextStage.key] = { by_name: req.user.name, date: process_date || todayWibIso(), ref_no };
      appItem.pending = null;
      syncApplicationLead(store, appItem.lead_id, now);
    } else if (action === "reject_bank") {
      rejectApplication(appItem, req.user, note, now);
      syncApplicationLead(store, appItem.lead_id, now);
    }

    appItem.history.push({
      id: `h-${crypto.randomUUID()}`,
      action,
      note: note || `Tahap: ${appItem.stage}`,
      user_name: req.user.name,
      role: req.user.role,
      at: now
    });
    addAuditLog(req.user, `app_${action}`, appItem.app_no, `${action} pada pengajuan ${appItem.app_no}`, req.ip);
  });
  res.json(serializeApplicationForUser(appItem, appItem.claim || null, store, req.user));
});

// ============================================================================
// 7. INCENTIVE CLAIMS
// ============================================================================
app.get("/api/claims/eligible", requireAuth, (req, res) => {
  const store = getStore();
  const activeClaimAppIds = new Set(
    store.claims.filter((c) => c.status !== "REJECTED").map((c) => c.application_id)
  );
  const eligible = store.applications
    .filter(
      (a) =>
        isBookingLiveApp(a) &&
        !activeClaimAppIds.has(a.id) &&
        canAccessApplication(req.user, a, store) &&
        (req.user.role !== "sales_manager" || (isDirectSmApplication(store, a) && a.sales_manager_id === req.user.id))
    )
    .map((a) => serializeApplicationForUser(a, null, store));
  res.json(eligible);
});

app.get("/api/claims", requireAuth, (req, res) => {
  const store = getStore();
  let list = store.claims.filter((c) => canAccessClaim(req.user, c));
  const { q, status } = req.query;
  const page = parseBoundedPage(req.query.page);
  const pageSize = parseBoundedPageSize(req.query.page_size, 10);
  if (q) {
    const sq = String(q).toLowerCase();
    list = list.filter((c) =>
      c.claim_no.toLowerCase().includes(sq) ||
      c.lead_name.toLowerCase().includes(sq) ||
      (c.marketing_name || "").toLowerCase().includes(sq) ||
      (c.sales_manager_name && c.sales_manager_name.toLowerCase().includes(sq))
    );
  }
  if (status) list = list.filter((c) => c.status === status);
  const total = list.length;
  const items = list.slice((page - 1) * pageSize, page * pageSize).map((c) => serializeClaimForUser(c, req.user, store));
  res.json({ items, total, page, page_size: pageSize });
});

app.post("/api/claims", requireAuth, upload.single("file"), (req, res) => {
  const store = getStore();
  const appItem = store.applications.find((a) => a.id === req.body?.application_id);
  if (!appItem) return res.status(404).json({ detail: "Pengajuan tidak ditemukan" });
  if (!canAccessApplication(req.user, appItem)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada pengajuan ini." });
  }
  const directSmApp = isDirectSmApplication(store, appItem);
  if (req.user.role === "sales_manager") {
    if (!directSmApp || appItem.sales_manager_id !== req.user.id) {
      return res.status(403).json({
        detail: "Sales Manager hanya dapat membuat pengajuan klaim untuk data pengajuan miliknya sendiri (pengajuan mandiri tanpa marketing)."
      });
    }
  } else if (!["marketing", "admin_ops", "super_admin"].includes(req.user.role)) {
    return res.status(403).json({ detail: "Peran Anda tidak berwenang membuat pengajuan klaim insentif." });
  }
  if (!isBookingLiveApp(appItem)) {
    return res.status(400).json({
      detail: "Klaim insentif hanya dapat diajukan untuk pengajuan yang telah mencapai tahap Booking/Live."
    });
  }
  if (store.claims.some((c) => c.application_id === appItem.id && c.status !== "REJECTED")) {
    return res.status(409).json({
      detail: "Pengajuan ini sudah memiliki klaim insentif aktif (tidak boleh klaim ganda)."
    });
  }

  let claimAmount = Math.round((appItem.plafond || 100000000) * 0.02);
  if (req.body?.amount !== undefined && req.body?.amount !== null && String(req.body.amount).trim() !== "") {
    const parsedAmt = Number(req.body.amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      return res.status(400).json({ detail: "Nominal klaim tidak valid atau bernilai negatif/nol." });
    }
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang dapat menentukan nominal klaim khusus." });
    }
    claimAmount = Math.round(parsedAmt);
  }

  const textErr = validateTextLengthLimit(req.body, ["notes"]);
  if (textErr) return res.status(400).json({ detail: textErr });

  let uploadedMime = "application/pdf";
  let safeBookingFilename = "bukti_akad.pdf";
  if (req.file) {
    const detected = detectSafeDocumentType(req.file.buffer, req.file.originalname);
    if (!detected) {
      return res.status(400).json({ detail: "Format berkas bukti tidak didukung atau mengandung konten aktif. Hanya PDF, JPG, atau PNG asli yang diperbolehkan." });
    }
    uploadedMime = detected.mime;
    safeBookingFilename = enforceDetectedExtension(req.file.originalname, "bukti_akad", detected.ext);
  }

  const isFixed = Boolean(["super_admin", "admin_ops"].includes(req.user.role) && req.body?.amount !== undefined && req.body?.amount !== null && String(req.body.amount).trim() !== "");
  const claim = withTransaction(() => {
    const ym = yearMonthWibCompact();
    const nextClaimNo = nextUniqueDocNo(store.claims, "claim_no", "CLM", ym);
    const claimId = `clm-${crypto.randomUUID()}`;
    let bookingFileId = null;
    if (req.file) {
      bookingFileId = `${claimId}-booking-${crypto.randomUUID()}`;
      saveUploadedFile(bookingFileId, safeBookingFilename, uploadedMime, req.file.buffer);
    }

    const createdClaim = {
      id: claimId,
      claim_no: nextClaimNo,
      application_id: appItem.id,
      app_no: appItem.app_no,
      lead_name: appItem.lead_name,
      bank_key: appItem.bank_key || "ams2",
      bank_name: appItem.bank_name,
      owner_type: directSmApp ? "sales_manager" : "marketing",
      marketing_id: directSmApp ? null : appItem.marketing_id,
      marketing_name: directSmApp ? "" : (appItem.marketing_name || ""),
      sales_manager_id: appItem.sales_manager_id || req.user.manager_id || (req.user.role === "sales_manager" ? req.user.id : null),
      sales_manager_name: appItem.sales_manager_name || req.user.manager_name || (req.user.role === "sales_manager" ? req.user.name : null),
      branch: appItem.branch,
      booking_date: appItem.booking?.date || todayWibIso(),
      credit_no: req.body?.credit_no || appItem.booking?.credit_no || "",
      amount: claimAmount,
      amount_fixed: isFixed,
      status: "DRAFT",
      notes: req.body?.notes || "",
      booking_proof: safeBookingFilename,
      booking_file_id: bookingFileId,
      payment_proof: null,
      payment_file_id: null,
      history: [
        { id: `ch-${crypto.randomUUID()}`, action: "DRAFT", note: req.body?.notes || "Klaim dibuat", user_name: req.user.name, at: new Date().toISOString() }
      ],
      created_at: new Date().toISOString()
    };
    store.claims.unshift(createdClaim);
    addAuditLog(req.user, "create_claim", createdClaim.claim_no, `Membuat klaim insentif ${createdClaim.claim_no} (${createdClaim.app_no})`, req.ip);
    return createdClaim;
  });
  res.json(serializeClaimForUser(claim, req.user));
});

app.get("/api/claims/:id", requireAuth, (req, res) => {
  const store = getStore();
  const claim = store.claims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ detail: "Klaim tidak ditemukan" });
  if (!canAccessClaim(req.user, claim)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada klaim ini." });
  }
  res.json(serializeClaimForUser(claim, req.user));
});

app.post("/api/claims/:id/action", requireAuth, (req, res) => {
  const store = getStore();
  const claim = store.claims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ detail: "Klaim tidak ditemukan" });
  if (!canAccessClaim(req.user, claim)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada klaim ini." });
  }
  if (blockedClaimMutation(store, claim, res)) return;
  const { action, note, amount } = req.body || {};
  const textErr = validateTextLengthLimit({ note }, ["note"]);
  if (textErr) return res.status(400).json({ detail: textErr });
  const map = { submit: "SUBMITTED", review: "REVIEW", revision: "REVISION", approve: "APPROVED", reject: "REJECTED", set_amount: claim.status };
  const nextStatus = map[action];
  if (!nextStatus) {
    return res.status(400).json({ detail: "Aksi klaim tidak valid." });
  }

  if (action === "set_amount") {
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang menetapkan nominal insentif." });
    }
  }

  if (action === "approve" && !["super_admin", "admin_ops"].includes(req.user.role)) {
    return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang menyetujui klaim." });
  }
  if (action === "reject" && !["super_admin", "admin_ops"].includes(req.user.role)) {
    return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang menolak klaim." });
  }

  if (claim.status === "PAID") {
    return res.status(400).json({ detail: "Klaim yang sudah dibayar (PAID) bersifat final dan tidak dapat diubah." });
  }

  // Validate amount modification authorization & non-negative business rule
  let parsedAmount = null;
  if (amount !== undefined && amount !== null && String(amount).trim() !== "") {
    parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ detail: "Nominal klaim harus berupa angka positif." });
    }
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang mengubah nominal klaim." });
    }
  }

  if (action === "set_amount" && parsedAmount === null) {
    return res.status(400).json({ detail: "Nominal insentif wajib diisi." });
  }

  if (action === "submit") {
    const canSmSubmitOwnClaim =
      req.user.role === "sales_manager" &&
      isDirectSmClaim(store, claim) &&
      claim.sales_manager_id === req.user.id;
    if (!["marketing", "admin_branch", "admin_ops", "super_admin"].includes(req.user.role) && !canSmSubmitOwnClaim) {
      return res.status(403).json({ detail: "Peran Anda tidak berwenang mengajukan klaim." });
    }
    if (!["DRAFT", "REVISION"].includes(claim.status)) {
      return res.status(409).json({ detail: `Klaim berstatus ${claim.status} tidak dapat diajukan ulang.` });
    }
  } else if (action === "approve") {
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang menyetujui klaim." });
    }
    if (claim.status === "PAID") {
      return res.status(409).json({ detail: "Klaim ini sudah disetujui & dibayarkan (PAID) sebelumnya." });
    }
    if (claim.status === "APPROVED") return res.status(409).json({ detail: "Klaim sudah disetujui. Lanjutkan pencatatan pembayaran dengan bukti transfer." });
    if (!["DRAFT", "SUBMITTED", "REVIEW", "REVISION"].includes(claim.status)) {
      return res.status(400).json({ detail: `Klaim berstatus ${claim.status} tidak dapat disetujui.` });
    }
  } else if (action === "reject") {
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Hanya Admin Operasional atau Super Admin yang berwenang menolak klaim." });
    }
    if (claim.status === "REJECTED") {
      return res.status(409).json({ detail: "Klaim ini sudah ditolak sebelumnya." });
    }
    if (!String(note || "").trim()) {
      return res.status(400).json({ detail: "Catatan alasan penolakan klaim wajib diisi." });
    }
  } else if (action === "revision") {
    if (!["super_admin", "admin_ops", "admin_branch"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Peran Anda tidak berwenang meminta revisi klaim." });
    }
    if (!["DRAFT", "SUBMITTED", "REVIEW"].includes(claim.status)) {
      return res.status(400).json({ detail: `Klaim berstatus ${claim.status} tidak dapat diminta revisi.` });
    }
    if (!String(note || "").trim()) {
      return res.status(400).json({ detail: "Catatan alasan revisi klaim wajib diisi." });
    }
  } else if (action === "review") {
    if (!["super_admin", "admin_ops"].includes(req.user.role)) {
      return res.status(403).json({ detail: "Peran Anda tidak berwenang mereview klaim." });
    }
  }

  withTransaction(() => {
    claim.status = nextStatus;
    if (parsedAmount !== null) {
      claim.amount = Math.round(parsedAmount);
      claim.amount_fixed = true;
    }
    if (action === "approve") {
      claim.approved_at = new Date().toISOString();
      claim.approved_by_id = req.user.id;
      claim.approved_by = req.user.name;
      if (claim.amount > 0) {
        claim.amount_fixed = true;
      }
    }
    if (action === "revision") claim.revision_note = note;
    if (action === "reject") claim.reject_reason = note;
    claim.history.push({
      id: `ch-${crypto.randomUUID()}`,
      action: action === "set_amount" ? "SET_AMOUNT" : claim.status,
      note: note || (action === "set_amount" ? `Nominal insentif ditetapkan Admin menjadi Rp${claim.amount.toLocaleString("id-ID")}` : (action === "approve" ? "Klaim disetujui (APPROVED); menunggu pembayaran" : "")),
      user_name: req.user.name,
      at: new Date().toISOString()
    });
    addAuditLog(req.user, `claim_${action}`, claim.claim_no, `Aksi ${action} (${claim.status}) pada klaim ${claim.claim_no}`, req.ip);
  });
  res.json(serializeClaimForUser(claim, req.user));
});

app.post("/api/claims/:id/pay", requireAuth, requireRoles("super_admin", "admin_ops"), upload.single("file"), (req, res) => {
  const store = getStore();
  const claim = store.claims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ detail: "Klaim tidak ditemukan" });
  if (!canAccessClaim(req.user, claim)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada klaim ini." });
  }
  if (blockedClaimMutation(store, claim, res)) return;
  if (claim.status === "PAID") {
    return res.status(409).json({ detail: "Klaim ini sudah pernah dibayarkan (PAID)." });
  }
  if (claim.status !== "APPROVED") {
    return res.status(400).json({ detail: "Pembayaran klaim hanya dapat dilakukan setelah klaim berstatus APPROVED." });
  }
  if (!req.file && !getUploadedFile(claim.payment_file_id || `${claim.id}-payment`)) {
    return res.status(400).json({ detail: "Bukti transfer/pembayaran wajib diunggah untuk menyelesaikan pembayaran klaim." });
  }

  let parsedAmount = null;
  if (req.body?.amount !== undefined && req.body?.amount !== null && String(req.body.amount).trim() !== "") {
    parsedAmount = Number(req.body.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ detail: "Nominal pembayaran klaim tidak valid atau bernilai negatif/nol." });
    }
  }

  const textErr = validateTextLengthLimit(req.body, ["note"]);
  if (textErr) return res.status(400).json({ detail: textErr });

  if (parsedAmount !== null && Math.round(parsedAmount) !== claim.amount) return res.status(409).json({ detail: "Nominal pembayaran harus sama dengan nominal klaim yang telah disetujui." });
  let payFileMime = "application/pdf";
  let safePayFilename = "bukti_transfer.pdf";
  if (req.file) {
    const detected = detectSafeDocumentType(req.file.buffer, req.file.originalname);
    if (!detected) {
      return res.status(400).json({ detail: "Format bukti transfer tidak didukung atau mengandung konten aktif. Hanya PDF, JPG, atau PNG asli yang diperbolehkan." });
    }
    payFileMime = detected.mime;
    safePayFilename = enforceDetectedExtension(req.file.originalname, "bukti_transfer", detected.ext);
  }

  withTransaction(() => {
    if (req.file) {
      const paymentFileId = `${claim.id}-payment-${crypto.randomUUID()}`;
      saveUploadedFile(paymentFileId, safePayFilename, payFileMime, req.file.buffer);
      claim.payment_proof = safePayFilename;
      claim.payment_file_id = paymentFileId;
    }
    if (parsedAmount !== null) claim.amount = Math.round(parsedAmount);
    claim.status = "PAID";
    claim.paid_at = new Date().toISOString();
    claim.paid_by = req.user.name;
    claim.payment_note = req.body?.note || "";
    claim.history.push({ id: `ch-${crypto.randomUUID()}`, action: "PAID", note: claim.payment_note, user_name: req.user.name, at: claim.paid_at });
    addAuditLog(req.user, "pay_claim", claim.claim_no, `Membayar klaim ${claim.claim_no} sebesar Rp${claim.amount.toLocaleString("id-ID")}`, req.ip);
  });
  res.json(serializeClaimForUser(claim, req.user));
});

app.post("/api/claims/:id/proof", requireAuth, upload.single("file"), (req, res) => {
  const store = getStore();
  const claim = store.claims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ detail: "Klaim tidak ditemukan" });
  if (!canAccessClaim(req.user, claim)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses pada klaim ini." });
  }
  if (blockedClaimMutation(store, claim, res)) return;
  const canSmUpdateOwnProof =
    req.user.role === "sales_manager" &&
    isDirectSmClaim(store, claim) &&
    claim.sales_manager_id === req.user.id;
  if (!["marketing", "admin_ops", "super_admin"].includes(req.user.role) && !canSmUpdateOwnProof) {
    return res.status(403).json({ detail: "Peran Anda tidak berwenang mengubah bukti klaim." });
  }
  if (claim.status === "PAID") {
    return res.status(400).json({ detail: "Klaim yang sudah dibayar tidak dapat diubah." });
  }
  if (!["DRAFT", "SUBMITTED", "REVIEW", "REVISION"].includes(claim.status)) {
    return res.status(409).json({
      error_code: "CLAIM_PROOF_LOCKED",
      detail: `Bukti booking klaim berstatus ${claim.status} terkunci. Penggantian hanya dapat dilakukan melalui alur revisi resmi.`
    });
  }
  if (!req.file) {
    return res.status(400).json({ detail: "File bukti wajib diunggah." });
  }
  const detected = detectSafeDocumentType(req.file.buffer, req.file.originalname);
  if (!detected) {
    return res.status(400).json({ detail: "Format berkas bukti tidak didukung atau mengandung konten aktif. Hanya PDF, JPG, atau PNG asli yang diperbolehkan." });
  }
  const safeProofFilename = enforceDetectedExtension(req.file.originalname, "bukti_akad", detected.ext);
  withTransaction(() => {
    const previousProof = claim.booking_proof || null;
    const nextBookingFileId = `${claim.id}-booking-${crypto.randomUUID()}`;
    saveUploadedFile(nextBookingFileId, safeProofFilename, detected.mime, req.file.buffer);
    claim.booking_proof = safeProofFilename;
    claim.booking_file_id = nextBookingFileId;
    claim.history = Array.isArray(claim.history) ? claim.history : [];
    claim.history.push({
      id: `ch-${crypto.randomUUID()}`,
      action: "PROOF_REPLACED",
      note: `Bukti booking diganti${previousProof ? ` (sebelumnya: ${previousProof})` : ""} saat status ${claim.status}`,
      user_name: req.user.name,
      at: new Date().toISOString()
    });
    addAuditLog(
      req.user,
      "replace_claim_proof",
      claim.claim_no,
      `Mengganti bukti booking klaim ${claim.claim_no} (status ${claim.status})`,
      req.ip
    );
  });
  res.json(serializeClaimForUser(claim, req.user));
});

app.get("/api/claims/:id/file/:type", requireAuth, (req, res) => {
  const store = getStore();
  const claim = store.claims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ detail: "Klaim tidak ditemukan" });
  if (!canAccessClaim(req.user, claim)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengunduh berkas klaim ini." });
  }
  const fileType = req.params.type === "payment" ? "payment" : "booking";
  const targetFileId =
    fileType === "payment"
      ? (claim.payment_file_id || `${claim.id}-payment`)
      : (claim.booking_file_id || `${claim.id}-booking`);
  const stored = getUploadedFile(targetFileId);
  if (stored) {
    const safeFilename = sanitizeSafeFilename(stored.filename, `bukti_${fileType}.pdf`);
    addAuditLog(req.user, "download_claim_file", claim.claim_no, `Mengunduh berkas bukti ${fileType} klaim ${claim.claim_no}`, req.ip);
    res.setHeader("Content-Type", stored.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${safeFilename}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("Cache-Control", "no-store");
    return res.send(Buffer.from(stored.data));
  }
  return res.status(404).json({ detail: `Berkas bukti ${fileType === "payment" ? "pembayaran" : "booking"} belum diunggah.` });
});

// ============================================================================
// 8. USERS, AUDIT LOGS & BACKUP
// ============================================================================
app.get("/api/users", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const store = getStore();
  let users = store.users;
  if (!isGlobalBranchScope(req.user)) {
    users = users.filter((u) => canAccessBranch(req.user, u.branch));
  }
  if (isBsiScopedUser(req.user)) {
    users = users.filter((u) => isBsiScopedUser(u));
  }
  if (req.user.role === "sales_manager") {
    users = users.filter(
      (u) =>
        u.id === req.user.id ||
        (u.role === "marketing" && (!u.manager_id || u.manager_id === req.user.id))
    );
  } else if (req.user.role === "admin_branch") {
    users = users.filter((u) => !["super_admin", "admin_ops"].includes(u.role));
  }
  const list = users.map((u) => ({
    ...sanitizeUser(u),
    lead_count:
      u.role === "sales_manager"
        ? store.leads.filter((l) => isLeadInSmScope(store, u, l)).length
        : store.leads.filter((l) => l.assigned_to === u.id).length,
    team_count: u.role === "sales_manager" ? store.users.filter((m) => m.manager_id === u.id).length : undefined
  }));
  res.json(list);
});

app.get("/api/users/:id", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), (req, res) => {
  const store = getStore();
  const target = store.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ detail: "Pengguna tidak ditemukan" });
  if (!canAccessBranch(req.user, target.branch)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses ke pengguna cabang lain." });
  }
  if (!canAccessUserScope(req.user, target)) {
    return res.status(403).json({ detail: "Admin BSI tidak dapat mengakses data pengguna di luar cakupan BSI." });
  }
  if (req.user.role === "sales_manager") {
    const allowed =
      target.id === req.user.id ||
      (target.role === "marketing" && (!target.manager_id || target.manager_id === req.user.id));
    if (!allowed) {
      return res.status(403).json({ detail: "Sales Manager hanya dapat mengakses profilnya sendiri atau Marketing binaannya." });
    }
  } else if (req.user.role === "admin_branch" && ["super_admin", "admin_ops"].includes(target.role)) {
    return res.status(403).json({ detail: "Admin Cabang tidak memiliki akses ke akun pusat." });
  }
  res.json(sanitizeUser(target));
});

app.post("/api/users", requireAuth, requireRoles("super_admin", "admin_ops"), asyncHandler(async (req, res) => {
  const store = getStore();
  const body = req.body || {};
  const targetRole = body.role || "marketing";
  if (!ROLE_LABEL[targetRole]) {
    return res.status(400).json({ detail: "Peran pengguna tidak valid." });
  }
  if (req.user.role === "admin_ops" && !["admin_branch", "sales_manager", "marketing"].includes(targetRole)) {
    return res.status(403).json({ detail: "Admin Operasional hanya dapat membuat akun Admin Cabang/Mitra, Sales Manager, atau Marketing." });
  }
  if (isBsiScopedUser(req.user) && body.bank_scope && body.bank_scope !== "bsi_only") {
    return res.status(403).json({ detail: "Admin BSI hanya dapat membuat pengguna dengan cakupan khusus BSI." });
  }
  if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120 ||
      typeof body.email !== "string" || body.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    return res.status(400).json({ detail: "Isi nama dan alamat email yang valid (nama maksimal 120 karakter)." });
  }
  if (body.bank_scope !== undefined && !["all_bank", "bsi_only"].includes(body.bank_scope)) return res.status(400).json({ detail: "Cakupan bank tidak valid." });
  const passwordError = passwordProblem(body.password, IS_PROD);
  if (passwordError) return res.status(400).json({ detail: passwordError });
  const targetBranch = isGlobalBranchScope(req.user)
    ? (body.branch !== undefined ? normalizeBranch(body.branch) : normalizeBranch(req.user.branch || "BANDUNG"))
    : normalizeBranch(req.user.branch || "BANDUNG");
  if (!canAccessBranch(req.user, targetBranch)) {
    return res.status(403).json({ detail: "Anda tidak dapat membuat pengguna untuk cabang lain." });
  }
  const domicileCheck = validateDomicileCityForBranch(
    body.domicile_city,
    targetBranch,
    ["super_admin", "admin_ops"].includes(targetRole)
  );
  if (!domicileCheck.ok) {
    return res.status(400).json({ detail: domicileCheck.error });
  }
  if (store.users.some((u) => u.email.toLowerCase() === String(body.email || "").trim().toLowerCase())) {
    return res.status(400).json({ detail: "Email sudah terdaftar." });
  }

  const bankScope =
    ["super_admin", "admin_ops"].includes(req.user.role) && body.bank_scope === "bsi_only"
      ? "bsi_only"
      : (req.user.bank_scope === "bsi_only" ? "bsi_only" : "all_bank");

  let assignedManagerId = null;
  let assignedManagerName = null;
  if (targetRole === "marketing" && body.manager_id) {
    const mgr = store.users.find((u) => u.id === body.manager_id);
    if (!mgr || mgr.role !== "sales_manager" || mgr.active === false) {
      return res.status(400).json({ detail: "Sales Manager pembina yang dipilih tidak valid." });
    }
    if (normalizeBranch(mgr.branch) !== targetBranch) {
      return res.status(400).json({ detail: "Sales Manager pembina harus berada di cabang yang sama." });
    }
    if (bankScope === "all_bank" && isBsiScopedUser(mgr)) {
      return res.status(400).json({ detail: "Marketing All Bank tidak dapat dibawahi oleh Sales Manager khusus BSI." });
    }
    assignedManagerId = mgr.id;
    assignedManagerName = mgr.name;
  }

  const encodedPassword = await hashPassword(body.password);
  currentActor(req);
  const currentStore = getStore();
  if (assignedManagerId) {
    const manager = currentStore.users.find((u) => u.id === assignedManagerId && u.role === "sales_manager" && u.active !== false);
    if (!manager || normalizeBranch(manager.branch) !== targetBranch || (bankScope === "all_bank" && isBsiScopedUser(manager))) return res.status(409).json({ detail: "Data Sales Manager berubah. Muat ulang pengguna." });
    assignedManagerName = manager.name;
  }
  if (currentStore.users.some((u) => u.email.toLowerCase() === String(body.email).trim().toLowerCase())) return res.status(409).json({ detail: "Email sudah terdaftar." });
  const newUser = withTransaction(() => {
    const createdUser = {
      id: `u-${crypto.randomUUID()}`,
      name: String(body.name).trim(),
      email: String(body.email).trim().toLowerCase(),
      password_hash: encodedPassword,
      auth_version: 0,
      must_change_password: IS_PROD,
      role: targetRole,
      branch: targetBranch,
      domicile_city: domicileCheck.value || "",
      bank_scope: bankScope,
      phone: String(body.phone || "").trim(),
      active: true,
      manager_id: assignedManagerId,
      manager_name: assignedManagerName,
      created_at: new Date().toISOString()
    };
    currentStore.users.push(createdUser);
    addAuditLog(req.user, "create_user", createdUser.email, `Membuat akun ${createdUser.name} (${ROLE_LABEL[createdUser.role]})`, req.ip);
    return createdUser;
  });
  res.json(sanitizeUser(newUser));
}));

app.patch("/api/users/:id", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch", "sales_manager"), asyncHandler(async (req, res) => {
  const store = getStore();
  let target = store.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ detail: "Pengguna tidak ditemukan" });
  if (!canAccessBranch(req.user, target.branch)) {
    return res.status(403).json({ detail: "Anda tidak memiliki akses untuk mengubah pengguna cabang lain." });
  }
  if (!canAccessUserScope(req.user, target)) {
    return res.status(403).json({ detail: "Admin BSI hanya dapat mengelola pengguna dengan cakupan BSI." });
  }
  if (req.user.role === "admin_ops" && !["admin_branch", "sales_manager", "marketing"].includes(target.role)) {
    return res.status(403).json({ detail: "Admin Operasional hanya dapat mengubah akun Admin Cabang/Mitra, Sales Manager, atau Marketing." });
  }
  if ((req.user.role === "admin_branch" || req.user.role === "sales_manager") && target.role !== "marketing") {
    return res.status(403).json({ detail: `${ROLE_LABEL[req.user.role]} hanya dapat mengubah akun Marketing.` });
  }
  if (req.user.role === "sales_manager" && !isMarketingInSmTeam(store, req.user, target.id)) {
    return res.status(403).json({ detail: "Sales Manager hanya dapat mengubah akun Marketing yang berada di dalam tim binaannya sendiri." });
  }

  const { name, role, branch, domicile_city, bank_scope, phone, active, password, manager_id } = req.body || {};
  const changesCredentialOrStatus = (password !== undefined && password !== "" && password !== null) || active !== undefined;
  if (changesCredentialOrStatus && !["super_admin", "admin_ops"].includes(req.user.role)) {
    return res.status(403).json({
      error_code: "CREDENTIAL_CHANGE_FORBIDDEN",
      detail: "Hanya Super Admin atau Admin Operasional yang berwenang mengubah kata sandi atau status aktif akun."
    });
  }
  if (req.user.role === "sales_manager" && manager_id !== undefined && manager_id !== req.user.id) {
    return res.status(403).json({ detail: "Sales Manager tidak dapat memindahkan anggota tim ke Sales Manager lain." });
  }
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.trim().length > 120)) return res.status(400).json({ detail: "Nama wajib diisi dan maksimal 120 karakter." });
  if (bank_scope !== undefined && !["all_bank", "bsi_only"].includes(bank_scope)) return res.status(400).json({ detail: "Cakupan bank tidak valid." });
  if (active !== undefined && typeof active !== "boolean") return res.status(400).json({ detail: "Status aktif harus berupa boolean." });
  if (IS_PROD && target.active === false && active === true && !password) return res.status(400).json({ detail: "Tetapkan kata sandi sementara baru saat mengaktifkan kembali akun." });
  if (password !== undefined && password !== "") {
    const problem = passwordProblem(password, IS_PROD);
    if (problem) return res.status(400).json({ detail: problem });
  }
  if (role !== undefined && role !== target.role) {
    if (!ROLE_LABEL[role]) return res.status(400).json({ detail: "Peran tidak valid." });
    const canChangeRole =
      req.user.role === "super_admin" ||
      (req.user.role === "admin_ops" && ["admin_branch", "sales_manager", "marketing"].includes(role));
    if (!canChangeRole) {
      return res.status(403).json({ detail: "Anda tidak berwenang mengubah peran pengguna ini." });
    }
  }
  if (branch !== undefined) {
    const normBranch = normalizeBranch(branch);
    if (!canAccessBranch(req.user, normBranch)) {
      return res.status(403).json({ detail: "Anda tidak dapat memindahkan pengguna ke cabang lain." });
    }
  }
  const effectiveBranchForDomicile =
    branch !== undefined && isGlobalBranchScope(req.user)
      ? normalizeBranch(branch)
      : normalizeBranch(target.branch);
  const effectiveRoleForDomicile = role !== undefined ? role : target.role;
  const patchDomicileCheck = validateDomicileCityForBranch(
    domicile_city,
    effectiveBranchForDomicile,
    ["super_admin", "admin_ops"].includes(effectiveRoleForDomicile)
  );
  if (!patchDomicileCheck.ok) {
    return res.status(400).json({ detail: patchDomicileCheck.error });
  }

  let newManagerId = undefined;
  let newManagerName = undefined;
  if (manager_id !== undefined) {
    if (manager_id && (target.role === "marketing" || role === "marketing")) {
      const mgr = store.users.find((u) => u.id === manager_id);
      if (!mgr || mgr.role !== "sales_manager" || mgr.active === false) {
        return res.status(400).json({ detail: "Sales Manager pembina yang dipilih tidak valid." });
      }
      const effectiveBranch = branch !== undefined ? normalizeBranch(branch) : normalizeBranch(target.branch);
      if (normalizeBranch(mgr.branch) !== effectiveBranch) {
        return res.status(400).json({ detail: "Sales Manager pembina harus berada di cabang yang sama." });
      }
      const effectiveScope = bank_scope !== undefined ? bank_scope : target.bank_scope;
      if (effectiveScope === "all_bank" && isBsiScopedUser(mgr)) {
        return res.status(400).json({ detail: "Marketing All Bank tidak dapat dibawahi oleh Sales Manager khusus BSI." });
      }
      newManagerId = mgr.id;
      newManagerName = mgr.name;
    } else {
      newManagerId = null;
      newManagerName = null;
    }
  }

  const previousHash = target.password_hash;
  const previousVersion = target.auth_version || 0;
  const encodedPassword = password ? await hashPassword(password) : null;
  currentActor(req);
  target = getStore().users.find((u) => u.id === req.params.id);
  if (!target || target.password_hash !== previousHash || (target.auth_version || 0) !== previousVersion) return res.status(409).json({ detail: "Akun berubah. Muat ulang data pengguna." });
  if (newManagerId) {
    const manager = getStore().users.find((u) => u.id === newManagerId && u.role === "sales_manager" && u.active !== false);
    const effectiveBranch = branch !== undefined ? normalizeBranch(branch) : normalizeBranch(target.branch);
    const effectiveScope = bank_scope !== undefined ? bank_scope : (target.bank_scope || "all_bank");
    if (!manager || normalizeBranch(manager.branch) !== effectiveBranch || (effectiveScope === "all_bank" && isBsiScopedUser(manager))) return res.status(409).json({ detail: "Data Sales Manager berubah. Muat ulang pengguna." });
    newManagerName = manager.name;
  }
  if (target.id === req.user.id && (active === false || (role && role !== "super_admin")) && target.role === "super_admin") return res.status(400).json({ detail: "Super Admin tidak dapat menonaktifkan atau menurunkan perannya sendiri." });
  withTransaction(() => {
    if (password || (role !== undefined && role !== target.role) ||
        (branch !== undefined && normalizeBranch(branch) !== normalizeBranch(target.branch)) ||
        (bank_scope !== undefined && bank_scope !== (target.bank_scope || "all_bank")) ||
        (active !== undefined && Boolean(active) !== (target.active !== false))) target.auth_version = (target.auth_version || 0) + 1;
    if (name !== undefined) target.name = String(name).trim();
    if (role !== undefined) target.role = role;
    const branchChanged =
      branch !== undefined && isGlobalBranchScope(req.user) && normalizeBranch(branch) !== normalizeBranch(target.branch);
    if (branch !== undefined && isGlobalBranchScope(req.user)) target.branch = normalizeBranch(branch);
    if (patchDomicileCheck.value !== undefined) {
      target.domicile_city = patchDomicileCheck.value;
    } else if (branchChanged && target.domicile_city) {
      // Bersihkan domisili lama bila user dipindah ke cabang yang berbeda wilayahnya
      const recheck = validateDomicileCityForBranch(
        target.domicile_city,
        target.branch,
        ["super_admin", "admin_ops"].includes(target.role)
      );
      if (!recheck.ok) target.domicile_city = "";
    }
    if (bank_scope !== undefined && ["super_admin", "admin_ops"].includes(req.user.role)) {
      target.bank_scope = bank_scope === "bsi_only" ? "bsi_only" : "all_bank";
    }
    if (phone !== undefined) target.phone = String(phone).trim();
    if (active !== undefined) target.active = Boolean(active);
    if (encodedPassword) { target.password_hash = encodedPassword; target.must_change_password = IS_PROD; }
    if (branchChanged && newManagerId === undefined && target.role === "marketing") {
      target.manager_id = null;
      target.manager_name = null;
    }
    if (newManagerId !== undefined) {
      target.manager_id = newManagerId;
      target.manager_name = newManagerName;
    }
    if (target.role === "marketing" && (newManagerId !== undefined || branchChanged)) {
      const effectiveSmId = target.manager_id || null;
      const effectiveSmName = target.manager_name || null;
      const targetBranchNorm = normalizeBranch(target.branch);
      for (const l of store.leads) {
        if (l.assigned_to === target.id && normalizeBranch(l.branch) === targetBranchNorm) {
          l.sales_manager_id = effectiveSmId;
          l.sales_manager_name = effectiveSmName;
        }
      }
      for (const s of store.simulations) {
        if ((s.marketing_id === target.id || s.created_by === target.id) && normalizeBranch(s.branch) === targetBranchNorm) {
          s.sales_manager_id = effectiveSmId;
          s.sales_manager_name = effectiveSmName;
        }
      }
      for (const a of store.applications) {
        if (a.marketing_id === target.id && normalizeBranch(a.branch) === targetBranchNorm) {
          a.sales_manager_id = effectiveSmId;
          a.sales_manager_name = effectiveSmName;
        }
      }
      for (const c of store.claims) {
        if (c.marketing_id === target.id && normalizeBranch(c.branch) === targetBranchNorm) {
          c.sales_manager_id = effectiveSmId;
          c.sales_manager_name = effectiveSmName;
        }
      }
    }
    if (target.role === "sales_manager" && name !== undefined) {
      for (const u of store.users) {
        if (u.manager_id === target.id) {
          u.manager_name = target.name;
        }
      }
      for (const l of store.leads) {
        if (l.sales_manager_id === target.id) l.sales_manager_name = target.name;
      }
      for (const s of store.simulations) {
        if (s.sales_manager_id === target.id) s.sales_manager_name = target.name;
      }
      for (const a of store.applications) {
        if (a.sales_manager_id === target.id) a.sales_manager_name = target.name;
      }
      for (const c of store.claims) {
        if (c.sales_manager_id === target.id) c.sales_manager_name = target.name;
      }
    }
    addAuditLog(req.user, "update_user", target.email, `Memperbarui profil pengguna ${target.name}`, req.ip);
  });
  res.json(sanitizeUser(target));
}));

// ============================================================================
// ADMIN AUTO REPORT (DAILY REPORT ADMIN — WHATSAPP GRUP GENERATOR)
// ============================================================================
const WA_GROUP_SETTING_KEY = "wa_group_invite_url";

function buildAdminComplianceList(store, actor, reportDate) {
  const dailySaved = listAdminDailyReports({ reportDate, periodMode: "daily", limit: 200 });
  const latestByAdmin = new Map();
  for (const row of dailySaved) {
    if (!latestByAdmin.has(row.admin_user_id)) {
      latestByAdmin.set(row.admin_user_id, row);
    }
  }
  const trackedAdmins = actor.role === "super_admin"
    ? (store.users || []).filter((u) => u.active !== false && OPERATIONAL_ADMIN_ROLES.includes(u.role))
    : [actor];

  return trackedAdmins.map((u) => {
    const saved = latestByAdmin.get(u.id) || null;
    const defArea = resolveDefaultAreaForAdmin(u);
    return {
      id: u.id,
      name: u.name,
      role: u.role,
      role_label: ROLE_LABEL[u.role] || u.role,
      branch: normalizeBranch(u.branch || ""),
      bank_scope: u.bank_scope || "all_bank",
      area_label: saved?.area_label || defArea.areaLabel,
      reported_today: Boolean(saved),
      reported_at: saved?.updated_at || null,
      sent_channel: saved?.sent_channel || null,
      report_id: saved?.id || null
    };
  });
}

function buildAvailableAreasForAdminReport(store, actor) {
  const set = new Set();
  for (const u of store.users || []) {
    if (u.active !== false && u.branch) {
      const nb = normalizeBranch(u.branch);
      if (nb && nb !== "HEAD OFFICE" && nb !== "PUSAT JAKARTA") set.add(nb);
    }
  }
  for (const s of store.simulations || []) {
    if (s.branch) {
      const nb = normalizeBranch(s.branch);
      if (nb && nb !== "HEAD OFFICE" && nb !== "PUSAT JAKARTA") set.add(nb);
    }
  }
  for (const a of store.applications || []) {
    if (a.branch) {
      const nb = normalizeBranch(a.branch);
      if (nb && nb !== "HEAD OFFICE" && nb !== "PUSAT JAKARTA") set.add(nb);
    }
  }
  for (const b of MASTER_BRANCHES) {
    if (b === "PEMATANGSIANTAR" || b === "NIAS" || b === "MEDAN") set.add(b);
  }
  const branches = Array.from(set).sort();
  if (actor.role === "admin_branch") {
    const locked = normalizeBranch(actor.branch || "");
    return locked ? [{ key: locked, label: locked }] : [];
  }
  return [
    { key: "ALL", label: "ALL AREA (Nasional)" },
    ...branches.map((b) => ({ key: b, label: b }))
  ];
}

app.get("/api/admin-reports/generate", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch"), (req, res) => {
  const store = getStore();
  const dateCheck = validateReportDate(req.query.date);
  if (!dateCheck.ok) return res.status(400).json({ detail: dateCheck.error });
  const reportDate = dateCheck.value;
  const periodMode = normalizePeriodMode(req.query.period);

  const scope = resolveAdminReportScope({
    actor: req.user,
    store,
    requestedAdminId: req.query.admin_id,
    requestedArea: req.query.area || req.query.branch
  });

  const generated = buildAdminReportData({ store, scope, reportDate, periodMode });
  const savedReport = getAdminDailyReport({
    reportDate,
    periodMode,
    adminUserId: scope.adminUserId,
    areaKey: scope.areaKey
  });

  const kendala = savedReport?.kendala?.length ? savedReport.kendala : generated.auto_kendala;
  const tindakLanjut = savedReport?.tindak_lanjut?.length ? savedReport.tindak_lanjut : generated.auto_tindak_lanjut;
  const formattedText = formatAdminReportWhatsAppText({
    dateLabel: generated.date_label,
    adminName: generated.admin_name,
    areaLabel: generated.area_label,
    metrics: generated.metrics,
    kendala,
    tindakLanjut
  });

  const waSetting = getAdminReportSetting(WA_GROUP_SETTING_KEY);
  const availableAdmins = req.user.role === "super_admin"
    ? [
        { id: "ALL_ADMINS", name: "GABUNGAN SEMUA ADMIN", role: "super_admin", role_label: "Rekap Gabungan", branch: "ALL", bank_scope: "all_bank" },
        ...(store.users || [])
          .filter((u) => u.active !== false && PORTAL_ADMIN_ROLES.includes(u.role))
          .map((u) => ({
            id: u.id,
            name: u.name,
            role: u.role,
            role_label: ROLE_LABEL[u.role] || u.role,
            branch: normalizeBranch(u.branch || ""),
            bank_scope: u.bank_scope || "all_bank"
          }))
      ]
    : [{
        id: req.user.id,
        name: req.user.name,
        role: req.user.role,
        role_label: ROLE_LABEL[req.user.role] || req.user.role,
        branch: normalizeBranch(req.user.branch || ""),
        bank_scope: req.user.bank_scope || "all_bank"
      }];

  res.setHeader("Cache-Control", "no-store");
  res.json({
    report: {
      ...generated,
      kendala,
      tindak_lanjut: tindakLanjut,
      formatted_text: formattedText,
      saved_report: savedReport
        ? {
            id: savedReport.id,
            sent_channel: savedReport.sent_channel,
            created_at: savedReport.created_at,
            updated_at: savedReport.updated_at
          }
        : null
    },
    compliance: buildAdminComplianceList(store, req.user, reportDate),
    available_admins: availableAdmins,
    available_areas: buildAvailableAreasForAdminReport(store, req.user),
    settings: {
      wa_group_invite_url: waSetting?.setting_value || "",
      updated_by_name: waSetting?.updated_by_name || null,
      updated_at: waSetting?.updated_at || null
    }
  });
});

app.post("/api/admin-reports", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch"), (req, res) => {
  const store = getStore();
  const body = req.body || {};
  const dateCheck = validateReportDate(body.report_date);
  if (!dateCheck.ok) return res.status(400).json({ detail: dateCheck.error });
  const reportDate = dateCheck.value;
  const periodMode = normalizePeriodMode(body.period_mode);

  const scope = resolveAdminReportScope({
    actor: req.user,
    store,
    requestedAdminId: body.admin_id,
    requestedArea: body.area || body.branch
  });

  const generated = buildAdminReportData({ store, scope, reportDate, periodMode });
  const kendalaCheck = sanitizeReportBullets(
    body.kendala !== undefined ? body.kendala : generated.auto_kendala,
    ["Tidak ada kendala operasional"]
  );
  if (!kendalaCheck.ok) return res.status(400).json({ detail: kendalaCheck.error });

  const tindakCheck = sanitizeReportBullets(
    body.tindak_lanjut !== undefined ? body.tindak_lanjut : generated.auto_tindak_lanjut,
    ["Monitoring simulasi masuk dan koordinasi pengajuan tim lapangan"]
  );
  if (!tindakCheck.ok) return res.status(400).json({ detail: tindakCheck.error });

  const sentChannelRaw = String(body.sent_channel || "whatsapp_share").trim().toLowerCase();
  const sentChannel = SENT_CHANNELS.includes(sentChannelRaw) ? sentChannelRaw : "whatsapp_share";

  // Server always recomputes metrics and formatted text (ignores any client-submitted numbers)
  const formattedText = formatAdminReportWhatsAppText({
    dateLabel: generated.date_label,
    adminName: generated.admin_name,
    areaLabel: generated.area_label,
    metrics: generated.metrics,
    kendala: kendalaCheck.value,
    tindakLanjut: tindakCheck.value
  });

  const saved = upsertAdminDailyReport({
    report_date: reportDate,
    period_mode: periodMode,
    admin_user_id: scope.adminUserId,
    admin_name: scope.adminName,
    admin_role: scope.adminRole,
    area_key: scope.areaKey,
    area_label: scope.areaLabel,
    bank_scope: scope.bankScope,
    metrics: generated.metrics,
    kendala: kendalaCheck.value,
    tindak_lanjut: tindakCheck.value,
    formatted_text: formattedText,
    sent_channel: sentChannel
  });

  addAuditLog(
    req.user,
    "save_admin_daily_report",
    saved.id,
    `Menyimpan Daily Report Admin ${scope.adminName} (${reportDate} • ${periodMode} • ${scope.areaLabel} • ${sentChannel})`,
    req.ip
  );

  res.json({
    report: {
      ...generated,
      kendala: saved.kendala,
      tindak_lanjut: saved.tindak_lanjut,
      formatted_text: saved.formatted_text,
      saved_report: {
        id: saved.id,
        sent_channel: saved.sent_channel,
        created_at: saved.created_at,
        updated_at: saved.updated_at
      }
    },
    saved_report: saved,
    compliance: buildAdminComplianceList(store, req.user, reportDate)
  });
});

app.get("/api/admin-reports/history", requireAuth, requireRoles("super_admin", "admin_ops", "admin_branch"), (req, res) => {
  const store = getStore();
  const limit = parseBoundedPageSize(req.query.limit, 30, 100);
  const rawDate = String(req.query.date || "").trim();
  let filterDate = null;
  if (rawDate) {
    const dc = validateReportDate(rawDate);
    if (!dc.ok) return res.status(400).json({ detail: dc.error });
    filterDate = dc.value;
  }

  let adminUserId = req.user.id;
  if (req.user.role === "super_admin") {
    adminUserId = String(req.query.admin_id || "").trim() || null;
  } else if (req.query.admin_id && String(req.query.admin_id).trim() !== req.user.id) {
    return res.status(403).json({
      error_code: "ADMIN_REPORT_FORBIDDEN_IDOR",
      detail: "Anda hanya dapat melihat riwayat laporan harian akun Anda sendiri."
    });
  }

  const items = listAdminDailyReports({ reportDate: filterDate, adminUserId, limit });
  res.setHeader("Cache-Control", "no-store");
  res.json({ items, total: items.length });
});

app.put("/api/admin-reports/settings", requireAuth, requireRoles("super_admin"), (req, res) => {
  const check = validateWaGroupInviteUrl(req.body?.wa_group_invite_url);
  if (!check.ok) return res.status(400).json({ detail: check.error });
  const updated = setAdminReportSetting({
    settingKey: WA_GROUP_SETTING_KEY,
    settingValue: check.value,
    user: req.user
  });
  addAuditLog(
    req.user,
    "update_admin_report_settings",
    WA_GROUP_SETTING_KEY,
    check.value ? "Memperbarui link grup WhatsApp Daily Report Admin" : "Menghapus link grup WhatsApp Daily Report Admin",
    req.ip
  );
  res.json({
    wa_group_invite_url: updated.setting_value,
    updated_by_name: updated.updated_by_name,
    updated_at: updated.updated_at
  });
});

app.get("/api/audit-logs", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const store = getStore();
  const { q, action } = req.query;
  const page = parseBoundedPage(req.query.page);
  const pageSize = parseBoundedPageSize(req.query.page_size, 20);
  let list = store.audit_logs;
  const actions = Array.from(new Set(list.map((a) => a.action)));
  if (q) {
    const sq = String(q).toLowerCase();
    list = list.filter((a) =>
      String(a.user_name || "").toLowerCase().includes(sq) ||
      String(a.detail || "").toLowerCase().includes(sq)
    );
  }
  if (action) list = list.filter((a) => a.action === action);
  const total = list.length;
  const items = list.slice((page - 1) * pageSize, page * pageSize);
  res.json({ items, total, actions, page, page_size: pageSize });
});

app.get("/api/audit-events", requireAuth, requireRoles("super_admin", "admin_ops"), (req, res) => {
  const surface = ["internal", "public"].includes(String(req.query.surface || "")) ? String(req.query.surface) : null;
  const limit = parseBoundedPageSize(req.query.limit, 200, 1000);
  res.json({ items: getAuditEvents({ surface, limit }), surface, limit });
});

app.get("/api/backup", requireAuth, requireRoles("super_admin"), (req, res) => {
  if (IS_PROD) {
    return res.status(403).json({
      detail: "Unduh backup JSON dinonaktifkan di produksi untuk mencegah kehabisan memori (OOM). Gunakan prosedur backup SQLite terverifikasi (server_backup.py / server_export.py)."
    });
  }
  const store = getStore();
  const files = getAllUploadedFiles();
  const backupPayload = {
    ...store,
    _uploaded_files: files
  };
  addAuditLog(req.user, "download_backup", "database", "Mengunduh salinan backup JSON database lengkap dengan berkas dokumen", req.ip);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", 'attachment; filename="layanan_pensiunan_backup.json"');
  res.send(JSON.stringify(backupPayload, null, 2));
});

app.post("/api/backup/restore", requireAuth, requireRoles("super_admin"), (req, res, next) => {
  if (IS_PROD) return res.status(403).json({ detail: "Pemulihan data produksi dilakukan pengelola sistem saat maintenance menggunakan backup SQLite terverifikasi." });
  next();
}, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ detail: "Pilih file JSON backup" });
  let incoming;
  try {
    incoming = JSON.parse(req.file.buffer.toString("utf8"));
  } catch {
    return res.status(400).json({ detail: "Format file JSON backup tidak valid." });
  }
  const store = getStore();
  const restored = withTransaction(() => {
    const counts = { leads: 0, simulations: 0, applications: 0, claims: 0, users: 0, files: 0 };
    if (Array.isArray(incoming.leads)) {
      store.leads = incoming.leads;
      counts.leads = incoming.leads.length;
    }
    if (Array.isArray(incoming.simulations)) {
      store.simulations = incoming.simulations;
      counts.simulations = incoming.simulations.length;
    }
    if (Array.isArray(incoming.applications)) {
      store.applications = incoming.applications;
      counts.applications = incoming.applications.length;
    }
    if (Array.isArray(incoming.claims)) {
      store.claims = incoming.claims;
      counts.claims = incoming.claims.length;
    }
    if (Array.isArray(incoming.users) && incoming.users.length > 0) {
      store.users = incoming.users;
      counts.users = incoming.users.length;
    }
    if (Array.isArray(incoming.lead_requests)) {
      store.lead_requests = incoming.lead_requests;
      counts.lead_requests = incoming.lead_requests.length;
    } else {
      store.lead_requests = [];
    }
    if (Array.isArray(incoming.parameter_proposals)) {
      store.parameter_proposals = incoming.parameter_proposals;
    }
    if (incoming.partner_parameters && typeof incoming.partner_parameters === "object") {
      store.partner_parameters = incoming.partner_parameters;
    }
    if (Array.isArray(incoming._uploaded_files)) {
      for (const f of incoming._uploaded_files) {
        if (f.id && f.filename && f.data_base64) {
          restoreUploadedFileFromBackup(f.id, f.filename, f.mime_type, f.data_base64, f.created_at);
          counts.files++;
        }
      }
    }
    addAuditLog(req.user, "restore_backup", "database", `Memulihkan database (${counts.leads} leads, ${counts.files} files)`, req.ip);
    return counts;
  });
  res.json({ restored });
});

// Serve built React public landing page when accessed via X-LP-Surface: public-landing
const PUBLIC_VALID_ROUTES = new Set([
  "/",
  "/simulasi-kredit-pensiunan",
  "/kredit-prapensiun",
  "/take-over-kredit-pensiun",
  "/tentang-kami",
  "/cabang",
  "/cabang/sumatera-bagian-utara",
  "/cabang/sumatera-tengah-selatan",
  "/cabang/jabodetabek-banten",
  "/cabang/jawa-barat",
  "/cabang/jawa-tengah-diy",
  "/cabang/jatim-bali-nusra",
  "/cabang/kalimantan-sulawesi-indonesia-timur",
  "/panduan",
  "/panduan/beda-pensiun-prapensiun-takeover",
  "/panduan/plafon-vs-terima-bersih",
  "/panduan/batas-aman-cicilan",
  "/panduan/asuransi-jiwa-kredit",
  "/panduan/ceklis-berkas-resmi",
  "/panduan/ciri-resmi-vs-penipuan"
]);

const landingStaticMiddleware = express.static(LANDING_DIST, {
  redirect: false,
  index: false,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-cache");
    } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes("/assets/")) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    } else if (filePath.includes(`${path.sep}brand${path.sep}`) || filePath.includes("/brand/")) {
      res.setHeader("Cache-Control", "public, max-age=86400");
    } else if (filePath.endsWith("sitemap.xml")) {
      res.setHeader("Cache-Control", "public, max-age=3600");
    }
  }
});

app.use((req, res, next) => {
  if (!isPublicSurface(req)) return next();
  if (req.path.toLowerCase().startsWith("/api")) return next();
  if (!fs.existsSync(LANDING_DIST)) {
    return res.status(404).send("Landing page build belum tersedia.");
  }

  // Normalisasi trailing slash selain root "/" dengan 301 sambil mempertahankan query (?ref=&utm_=)
  if (req.path.length > 1 && req.path.endsWith("/")) {
    const cleanPath = req.path.replace(/\/+$/, "");
    if (PUBLIC_VALID_ROUTES.has(cleanPath)) {
      const qsIndex = req.originalUrl.indexOf("?");
      const qs = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : "";
      return res.redirect(301, `${cleanPath}${qs}`);
    }
  }

  const servePublicRouteOr404 = () => {
    // req.path otomatis mengabaikan ?utm_source=...&ref=..., sehingga tracking marketing 100% aman
    if (PUBLIC_VALID_ROUTES.has(req.path)) {
      const routeHtml =
        req.path === "/"
          ? path.join(LANDING_DIST, "index.html")
          : path.join(LANDING_DIST, ...req.path.slice(1).split("/"), "index.html");
      const targetHtml = fs.existsSync(routeHtml) ? routeHtml : path.join(LANDING_DIST, "index.html");
      if (!fs.existsSync(targetHtml)) {
        return res.status(404).send("Landing page index belum tersedia.");
      }
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).sendFile(targetHtml);
    }

    // Strict HTTP 404 untuk URL acak tak dikenal -> menghilangkan Soft-404 di Google Search Console
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const notFoundHtml = path.join(LANDING_DIST, "404.html");
    if (fs.existsSync(notFoundHtml)) {
      return res.status(404).sendFile(notFoundHtml);
    }
    return res.status(404).type("text/plain; charset=utf-8").send("404 - Halaman tidak ditemukan.");
  };

  // Jangan sajikan /404.html atau */index.html langsung dengan HTTP 200 melalui express.static
  const lowerReqPath = req.path.toLowerCase();
  if (lowerReqPath === "/404.html" || lowerReqPath.endsWith("/index.html")) {
    return servePublicRouteOr404();
  }

  return landingStaticMiddleware(req, res, (err) => {
    if (err) return next(err);
    return servePublicRouteOr404();
  });
});

// Serve built React frontend in production if `frontend/dist` exists
const FRONTEND_DIST = path.resolve(__dirname, "../../frontend/dist");
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(
    express.static(FRONTEND_DIST, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("sw.js") || filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          if (filePath.endsWith("sw.js")) {
            res.setHeader("Service-Worker-Allowed", "/");
          }
        } else if (filePath.endsWith(".webmanifest")) {
          res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes("/assets/")) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else if (filePath.includes(`${path.sep}brand${path.sep}`) || filePath.includes("/brand/")) {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      }
    })
  );
  app.get("*", (req, res, next) => {
    if (req.path.toLowerCase().startsWith("/api")) return next();
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(FRONTEND_DIST, "index.html"));
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof PasswordServiceBusy) {
    res.setHeader("Retry-After", "5");
    return res.status(503).json({ detail: error.message });
  }
  if (error instanceof multer.MulterError) return res.status(400).json({ detail: error.code === "LIMIT_FILE_SIZE" ? "Berkas melebihi batas 12 MB." : "Unggahan tidak valid. Silakan pilih ulang berkas." });
  if (req.is("multipart/form-data") && /^(Unexpected end of (form|file)|Multipart:)/i.test(error.message || "")) return res.status(400).json({ detail: "Unggahan terputus atau tidak lengkap. Silakan pilih ulang berkas." });
  if (error.type === "entity.too.large") return res.status(413).json({ detail: "Ukuran permintaan melebihi batas yang diperbolehkan." });
  if (error instanceof SyntaxError && "body" in error) return res.status(400).json({ detail: "Format permintaan JSON tidak valid." });
  console.error("[API_ERROR]", req.method, req.path, error.code || error.name);
  res.status(error.status || 500).json({
    ...(error.errorCode ? { error_code: error.errorCode } : {}),
    detail: error.status ? error.message : "Operasi gagal. Hubungi administrator jika masalah berulang."
  });
});

// Validate/load state before accepting traffic; never reseed a failed production state.
getStore();

// A draft pension preview is a local validation tool; do not expose this development server to the LAN.
const BIND_HOST = process.env.HOST || (IS_PROD || process.env.BSI_PENSIUN_PREVIEW === "true" ? "127.0.0.1" : undefined);
app.listen(PORT, BIND_HOST, () => {
  console.log(`[Layanan Pensiunan Enterprise API] Running on http://localhost:${PORT}`);
});
