// ============================================================================
// ADMIN AUTO REPORT BUILDER (DAILY REPORT ADMIN — WHATSAPP FORMATTER)
// Isolasi ketat per peran (super_admin, admin_ops, admin_branch), cabang,
// cakupan bank (bsi_only), zona waktu WIB (UTC+7), dan kepatuhan UU PDP.
// ============================================================================

import { normalizeBranch } from "../config/branches.js";
import { isBookingLiveApp, isCancelledApp, isDraftApp, isRejectedApp } from "./application-predicates.js";
import { isoTimestampToWibDate, todayWibIso } from "./time-wib.js";

export const PORTAL_ADMIN_ROLES = Object.freeze(["super_admin", "admin_ops", "admin_branch"]);
export const OPERATIONAL_ADMIN_ROLES = Object.freeze(["admin_ops", "admin_branch"]);
export const SENT_CHANNELS = Object.freeze(["whatsapp_share", "whatsapp_group_link", "copy_text", "portal_save"]);
export const WA_GROUP_INVITE_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,64}\/?$/;

function isBsiKey(bankKey) {
  const k = String(bankKey || "").trim().toLowerCase();
  return k === "bsi_prapen" || k === "bsi" || k.includes("bsi") || k.includes("syariah indonesia");
}

function isBsiUser(user) {
  if (!user) return false;
  const scope = String(user.bank_scope || "").trim().toLowerCase();
  return scope === "bsi_only" || scope === "bsi" || scope === "bsi_prapen";
}

function httpError(status, message, errorCode = null) {
  const err = new Error(message);
  err.status = status;
  if (errorCode) err.errorCode = errorCode;
  return err;
}

export function validateReportDate(rawDate) {
  if (rawDate === undefined || rawDate === null || String(rawDate).trim() === "") {
    return { ok: true, value: todayWibIso() };
  }
  const str = String(rawDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return { ok: false, error: "Format tanggal laporan harus YYYY-MM-DD." };
  }
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== str) {
    return { ok: false, error: "Tanggal laporan tidak valid." };
  }
  return { ok: true, value: str };
}

export function normalizePeriodMode(rawPeriod) {
  return String(rawPeriod || "").trim().toLowerCase() === "mtd" ? "mtd" : "daily";
}

export function validateWaGroupInviteUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { ok: true, value: "" };
  if (trimmed.length > 160 || !WA_GROUP_INVITE_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Link Grup WhatsApp harus menggunakan format resmi https://chat.whatsapp.com/<kode-undangan>."
    };
  }
  return { ok: true, value: trimmed };
}

export function sanitizeReportBullets(rawList, fallbackList = ["-"]) {
  const sourceItems = Array.isArray(rawList)
    ? rawList
    : typeof rawList === "string"
      ? rawList.split(/\r?\n/)
      : [];

  const cleaned = [];
  for (const item of sourceItems) {
    const line = String(item ?? "")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/^\s*(?:[•*\-–—]+)\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line) continue;
    if (line.length > 500) {
      return { ok: false, error: "Setiap poin Kendala/Tindak Lanjut maksimal 500 karakter." };
    }
    cleaned.push(line);
  }

  if (cleaned.length > 10) {
    return { ok: false, error: "Maksimal 10 poin untuk masing-masing bagian Kendala dan Tindak Lanjut." };
  }

  return {
    ok: true,
    value: cleaned.length > 0 ? cleaned : [...fallbackList]
  };
}

export function formatReportDateLabel(reportDate, periodMode = "daily") {
  const [y, m, d] = String(reportDate || todayWibIso()).split("-");
  if (periodMode === "mtd") {
    return `01-${d}/${m}/${y} (MTD)`;
  }
  return `${d}/${m}/${y}`;
}

export function resolveDefaultAreaForAdmin(user) {
  if (!user) return { areaKey: "ALL", areaLabel: "ALL AREA", bsiOnly: false };
  const bsiOnly = isBsiUser(user);
  if (user.role === "admin_branch") {
    const branch = normalizeBranch(user.branch || "") || "PUSAT";
    return {
      areaKey: branch,
      areaLabel: bsiOnly ? `${branch} (BSI)` : branch,
      bsiOnly
    };
  }
  return {
    areaKey: "ALL",
    areaLabel: bsiOnly ? "ALL AREA (BSI)" : "ALL AREA",
    bsiOnly
  };
}

export function resolveAdminReportScope({ actor, store, requestedAdminId = "", requestedArea = "" }) {
  if (!actor || !PORTAL_ADMIN_ROLES.includes(actor.role)) {
    throw httpError(403, "Akses ditolak. Fitur Daily Report Admin hanya untuk Admin dan Super Admin.");
  }

  const reqAdminId = String(requestedAdminId || "").trim();
  const reqAreaRaw = String(requestedArea || "").trim();

  let isAllAdmins = false;
  let targetAdmin = actor;

  if (actor.role === "super_admin") {
    if (reqAdminId === "ALL_ADMINS") {
      isAllAdmins = true;
      targetAdmin = null;
    } else if (reqAdminId && reqAdminId !== actor.id) {
      const found = (store?.users || []).find(
        (u) => u.id === reqAdminId && PORTAL_ADMIN_ROLES.includes(u.role)
      );
      if (!found) {
        throw httpError(404, "Akun Admin target tidak ditemukan.");
      }
      targetAdmin = found;
    }
  } else {
    if (reqAdminId && reqAdminId !== actor.id) {
      throw httpError(403, "Anda hanya dapat mengakses laporan harian akun Anda sendiri.", "ADMIN_REPORT_FORBIDDEN_IDOR");
    }
    targetAdmin = actor;
  }

  const bsiOnly = isBsiUser(actor) || Boolean(targetAdmin && isBsiUser(targetAdmin));
  let areaKey = "ALL";
  let areaLabel = bsiOnly ? "ALL AREA (BSI)" : "ALL AREA";
  let areaLocked = false;

  if (actor.role === "admin_branch" || targetAdmin?.role === "admin_branch") {
    const owner = actor.role === "admin_branch" ? actor : targetAdmin;
    const lockedBranch = normalizeBranch(owner.branch || "");
    if (!lockedBranch) {
      throw httpError(400, "Cabang pada akun Admin Cabang belum dikonfigurasi.");
    }
    if (reqAreaRaw && reqAreaRaw.toUpperCase() !== "ALL" && reqAreaRaw.toUpperCase() !== "ALL AREA") {
      if (normalizeBranch(reqAreaRaw) !== lockedBranch) {
        throw httpError(
          403,
          "Admin Cabang hanya berwenang menarik laporan pada cabang cakupannya sendiri.",
          "ADMIN_REPORT_BRANCH_FORBIDDEN"
        );
      }
    } else if (actor.role === "admin_branch" && reqAreaRaw) {
      throw httpError(
        403,
        "Admin Cabang hanya berwenang menarik laporan pada cabang cakupannya sendiri.",
        "ADMIN_REPORT_BRANCH_FORBIDDEN"
      );
    }
    areaKey = lockedBranch;
    areaLabel = bsiOnly ? `${lockedBranch} (BSI)` : lockedBranch;
    areaLocked = true;
  } else {
    const upper = reqAreaRaw.toUpperCase();
    if (!upper || upper === "ALL" || upper === "ALL AREA") {
      areaKey = "ALL";
      areaLabel = bsiOnly ? "ALL AREA (BSI)" : "ALL AREA";
    } else {
      const normArea = normalizeBranch(reqAreaRaw);
      areaKey = normArea;
      areaLabel = bsiOnly ? `${normArea} (BSI)` : normArea;
    }
  }

  return {
    isAllAdmins,
    targetAdmin,
    adminUserId: isAllAdmins ? "ALL_ADMINS" : targetAdmin.id,
    adminName: isAllAdmins ? "GABUNGAN SEMUA ADMIN" : targetAdmin.name,
    adminRole: isAllAdmins ? "super_admin" : targetAdmin.role,
    areaKey,
    areaLabel,
    areaLocked,
    bsiOnly,
    bankScope: bsiOnly ? "bsi_only" : "all_bank"
  };
}

export function formatAdminReportWhatsAppText({ dateLabel, adminName, areaLabel, metrics, kendala, tindakLanjut }) {
  const safeKendala = Array.isArray(kendala) && kendala.length > 0 ? kendala : ["Tidak ada kendala operasional"];
  const safeTindak = Array.isArray(tindakLanjut) && tindakLanjut.length > 0
    ? tindakLanjut
    : ["Monitoring simulasi masuk dan koordinasi pengajuan tim lapangan"];

  const lines = [
    "📊 DAILY REPORT ADMIN",
    "LAYANAN PENSIUNAN",
    "",
    `🗓️ Tanggal : ${dateLabel}`,
    `👤 Nama Admin : ${adminName}`,
    `📍 Area : ${areaLabel}`,
    "",
    "1. AKTIVITAS PORTAL",
    ` • Simulasi By Admin : ${metrics.simulasi_by_admin ?? 0}`,
    ` • Simulasi Mandiri : ${metrics.simulasi_mandiri ?? 0}`,
    ` • Pengajuan By Admin : ${metrics.pengajuan_by_admin ?? 0}`,
    ` • Pengajuan Mandiri : ${metrics.pengajuan_mandiri ?? 0}`,
    "",
    "2. HASIL PENGAJUAN",
    ` • Reguler (All Produk) : ${metrics.reguler_all_produk ?? 0}`,
    ` • Platinum (All Produk) : ${metrics.platinum_all_produk ?? 0}`,
    ` • Total Pengajuan : ${metrics.total_pengajuan ?? 0}`,
    ` • Total Approved : ${metrics.total_approved ?? 0}`,
    ` • Total Akad/Booking : ${metrics.total_akad_booking ?? 0}`,
    "",
    "3. KENDALA",
    ...safeKendala.map((item) => ` • ${item}`),
    "",
    "4. TINDAK LANJUT",
    ...safeTindak.map((item) => ` • ${item}`),
    "",
    "_____________________________",
    "*LAYANAN PENSIUNAN*",
    "_Amanah-Terpercaya-Dekat dengan Anda_"
  ];
  return lines.join("\n").normalize("NFC");
}

export function buildAdminReportData({ store, scope, reportDate, periodMode = "daily" }) {
  const userById = new Map((store?.users || []).map((u) => [u.id, u]));
  const monthStart = `${reportDate.slice(0, 7)}-01`;

  const matchesPeriod = (wibDate) => {
    if (!wibDate) return false;
    if (periodMode === "mtd") {
      return wibDate >= monthStart && wibDate <= reportDate;
    }
    return wibDate === reportDate;
  };

  const inScope = (entityBranch, bankKey, bankName = "") => {
    if (scope.areaKey !== "ALL" && normalizeBranch(entityBranch || "") !== scope.areaKey) {
      return false;
    }
    if (scope.bsiOnly && !isBsiKey(bankKey || bankName)) {
      return false;
    }
    return true;
  };

  let simulasi_by_admin = 0;
  let simulasi_mandiri = 0;

  for (const s of store?.simulations || []) {
    if (s.status === "draft" || s.status === "cancelled" || s.result?.is_draft) continue;
    const simBank = s.bank_key || s.result?.bank_key || s.bank_name || "ams2";
    if (!inScope(s.branch, simBank, s.result?.bank_name)) continue;
    const simWibDate = isoTimestampToWibDate(s.updated_at || s.created_at);
    if (!matchesPeriod(simWibDate)) continue;

    const creator = userById.get(s.created_by);
    const creatorRole = creator?.role || "";

    if (scope.isAllAdmins) {
      if (PORTAL_ADMIN_ROLES.includes(creatorRole)) {
        simulasi_by_admin += 1;
      } else if (creatorRole === "marketing" || creatorRole === "sales_manager") {
        simulasi_mandiri += 1;
      }
    } else if (s.created_by === scope.targetAdmin.id) {
      simulasi_by_admin += 1;
    } else if (creatorRole === "marketing" || creatorRole === "sales_manager") {
      simulasi_mandiri += 1;
    }
  }

  let pengajuan_by_admin = 0;
  let pengajuan_mandiri = 0;
  let reguler_all_produk = 0;
  let platinum_all_produk = 0;
  let total_approved = 0;
  let total_akad_booking = 0;

  let revisiPending = 0;
  let verifPending = 0;
  let uploadIncomplete = 0;
  let bankPipelineActive = 0;
  let akadAwaitingBooking = 0;
  let rejectedInPeriod = 0;

  for (const a of store?.applications || []) {
    const appBank = a.bank_key || a.bank_name || "ams2";
    if (!inScope(a.branch, appBank, a.bank_name)) continue;
    if (isCancelledApp(a) || isDraftApp(a)) continue;

    const hist = Array.isArray(a.history) ? a.history : [];

    // Aggregate-only live operational backlog (UU PDP compliant: no customer PII)
    if (!isRejectedApp(a)) {
      const pType = a.pending?.type;
      if (pType === "revisi") revisiPending += 1;
      if (pType === "pemeriksaan") verifPending += 1;
      if (a.stage === "upload_dokumen" && pType !== "revisi") uploadIncomplete += 1;
      if (["verifikasi_bank", "approval_bank", "penjadwalan_akad"].includes(a.stage)) {
        bankPipelineActive += 1;
      }
      if (a.stage === "akad_nasabah") akadAwaitingBooking += 1;
    } else {
      const rejInPeriod = hist.some(
        (h) => ["reject_bank", "correct_booking_rejected"].includes(h.action) && matchesPeriod(isoTimestampToWibDate(h.at))
      );
      if (rejInPeriod) rejectedInPeriod += 1;
    }

    const firstH = hist[0] || {};
    const effectiveEntry = firstH.action === "saved_draft"
      ? (hist.find((h) => h.action === "submit") || firstH)
      : firstH;
    const entryDate = isoTimestampToWibDate(effectiveEntry.at || a.created_at);
    const actorRole = effectiveEntry.role || "";
    const actorName = String(effectiveEntry.user_name || "").trim();

    if (matchesPeriod(entryDate)) {
      if (scope.isAllAdmins) {
        if (PORTAL_ADMIN_ROLES.includes(actorRole)) {
          pengajuan_by_admin += 1;
        } else {
          pengajuan_mandiri += 1;
        }
      } else if (PORTAL_ADMIN_ROLES.includes(actorRole) && actorName === String(scope.targetAdmin.name || "").trim()) {
        pengajuan_by_admin += 1;
      } else if (!PORTAL_ADMIN_ROLES.includes(actorRole)) {
        pengajuan_mandiri += 1;
      }

      if (String(a.debtor_type || "").toLowerCase().includes("platinum")) {
        platinum_all_produk += 1;
      } else {
        reguler_all_produk += 1;
      }
    }

    const dApproval = isoTimestampToWibDate(a.stage_data?.approval_bank?.date);
    if (matchesPeriod(dApproval)) {
      total_approved += 1;
    }

    const dBook = isoTimestampToWibDate(a.booking?.date || a.stage_data?.booking_live?.date);
    const dAkad = isoTimestampToWibDate(a.stage_data?.akad_nasabah?.date);
    if (!isRejectedApp(a) && ((isBookingLiveApp(a) && matchesPeriod(dBook)) || matchesPeriod(dAkad))) {
      total_akad_booking += 1;
    }
  }

  const total_pengajuan = reguler_all_produk + platinum_all_produk;
  const metrics = {
    simulasi_by_admin,
    simulasi_mandiri,
    pengajuan_by_admin,
    pengajuan_mandiri,
    reguler_all_produk,
    platinum_all_produk,
    total_pengajuan,
    total_approved,
    total_akad_booking
  };

  const auto_kendala = [];
  if (revisiPending > 0) {
    auto_kendala.push(`${revisiPending} pengajuan menunggu kelengkapan revisi dokumen dari tim lapangan`);
  }
  if (uploadIncomplete > 0) {
    auto_kendala.push(`${uploadIncomplete} pengajuan tahap Upload Dokumen belum lengkap berkas wajib`);
  }
  if (rejectedInPeriod > 0) {
    auto_kendala.push(`${rejectedInPeriod} pengajuan ditolak verifikasi bank pada periode laporan`);
  }
  if (auto_kendala.length === 0) {
    auto_kendala.push(
      scope.bsiOnly
        ? "Tidak ada kendala verifikasi berkas mitra BSI"
        : "Tidak ada kendala operasional"
    );
  }

  const auto_tindak_lanjut = [];
  if (verifPending > 0) {
    auto_tindak_lanjut.push(`Pemeriksaan kelengkapan dokumen untuk ${verifPending} pengajuan di antrean verifikasi`);
  }
  if (bankPipelineActive > 0) {
    auto_tindak_lanjut.push(`Follow-up progres verifikasi & jadwal akad ke mitra bank untuk ${bankPipelineActive} pengajuan aktif`);
  }
  if (akadAwaitingBooking > 0) {
    auto_tindak_lanjut.push(`Kawal konfirmasi realisasi Booking/Live untuk ${akadAwaitingBooking} berkas tahap Akad Nasabah`);
  }
  if (!scope.bsiOnly && (scope.isAllAdmins || scope.targetAdmin?.role !== "admin_branch")) {
    const pendingReqs = (store?.lead_requests || []).filter(
      (r) => r.status === "PENDING" && (scope.areaKey === "ALL" || normalizeBranch(r.branch) === scope.areaKey)
    ).length;
    if (pendingReqs > 0) {
      auto_tindak_lanjut.push(`Tindak lanjut ${pendingReqs} antrean Permintaan Data Marketing`);
    }
  }
  if (auto_tindak_lanjut.length === 0) {
    auto_tindak_lanjut.push(
      scope.bsiOnly && simulasi_mandiri > 0
        ? `Tindak lanjut konversi ${simulasi_mandiri} simulasi mandiri produk BSI menjadi pengajuan`
        : "Monitoring simulasi masuk dan koordinasi pengajuan tim lapangan"
    );
  }

  const dateLabel = formatReportDateLabel(reportDate, periodMode);
  const formatted_text = formatAdminReportWhatsAppText({
    dateLabel,
    adminName: scope.adminName,
    areaLabel: scope.areaLabel,
    metrics,
    kendala: auto_kendala,
    tindakLanjut: auto_tindak_lanjut
  });

  return {
    report_date: reportDate,
    date_label: dateLabel,
    period_mode: periodMode,
    admin_user_id: scope.adminUserId,
    admin_name: scope.adminName,
    admin_role: scope.adminRole,
    area_key: scope.areaKey,
    area_label: scope.areaLabel,
    area_locked: scope.areaLocked,
    bank_scope: scope.bankScope,
    metrics,
    auto_kendala,
    auto_tindak_lanjut,
    kendala: auto_kendala,
    tindak_lanjut: auto_tindak_lanjut,
    formatted_text
  };
}
