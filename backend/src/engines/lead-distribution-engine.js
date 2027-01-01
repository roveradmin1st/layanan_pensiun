// ============================================================================
// LEAD DISTRIBUTION, CITY DOMICILE MATCHING & PRODUCTIVITY RECALL ENGINE
// Pure business logic for:
// 1. Workforce productivity scoring (Top Performer, Produktif, Belum Dapat Data, Kurang Produktif)
// 2. Safe Stalled-Lead Recall (100% Hard-Lock protection for active applications/claims)
// 3. Smart Auto-Distribution by Branch + Marketer Domicile City + Productivity Weight
// ============================================================================

import crypto from "node:crypto";
import { isBookingLiveApp, isCancelledApp, isDraftApp, isRejectedApp } from "../utils/application-predicates.js";
import {
  normalizeBranch,
  formatCanonicalCity,
  doCitiesMatch
} from "../config/branches.js";
import { isDirectSmOwnedLead } from "../utils/referral.js";

export const SYSTEM_ACTIVITY_TYPES = new Set([
  "system",
  "system_allocation",
  "self_city_claim",
  "system_recall",
  "system_autodist",
  "referral_inbound",
  "referral_pool_claim",
  "referral_reengaged"
]);

const MAX_SYSTEM_ACTIVITIES_PER_LEAD = 12;

export function hasRealFollowUpActivity(lead) {
  if (!lead || !Array.isArray(lead.activities)) return false;
  return lead.activities.some((a) => a && !SYSTEM_ACTIVITY_TYPES.has(String(a.type || "").trim()));
}

export function prependLeadSystemActivity(lead, type, notes, actorName, nowIso = new Date().toISOString()) {
  if (!lead) return;
  if (!Array.isArray(lead.activities)) {
    lead.activities = [];
  }
  lead.activities.unshift({
    id: `act-${crypto.randomUUID()}`,
    type,
    notes,
    user_name: actorName || "Sistem",
    created_at: nowIso
  });

  // Anti-bloat guard: pertahankan 100% aktivitas nyata marketing, batasi histori event sistem berulang
  let sysSeen = 0;
  lead.activities = lead.activities.filter((act) => {
    const isSys = act && SYSTEM_ACTIVITY_TYPES.has(String(act.type || "").trim());
    if (!isSys) return true;
    sysSeen += 1;
    return sysSeen <= MAX_SYSTEM_ACTIVITIES_PER_LEAD;
  });
}

export function buildProtectedLeadSets(store) {
  const appLeadIds = new Set();
  const appIdToLeadId = new Map();
  for (const app of store?.applications || []) {
    if (app?.id && app?.lead_id) {
      appLeadIds.add(app.lead_id);
      appIdToLeadId.set(app.id, app.lead_id);
    } else if (app?.lead_id) {
      appLeadIds.add(app.lead_id);
    }
  }

  const approvedSimLeadIds = new Set();
  for (const sim of store?.simulations || []) {
    if (sim?.lead_id && sim.status === "approved") {
      approvedSimLeadIds.add(sim.lead_id);
    }
  }

  const claimLeadIds = new Set();
  for (const clm of store?.claims || []) {
    if (clm?.lead_id) {
      claimLeadIds.add(clm.lead_id);
    }
    if (clm?.application_id && appIdToLeadId.has(clm.application_id)) {
      claimLeadIds.add(appIdToLeadId.get(clm.application_id));
    }
  }

  return { appLeadIds, approvedSimLeadIds, claimLeadIds };
}

export function getLeadRecallProtectionReason(lead, protectedSets) {
  if (!lead) return "invalid_lead";
  if (protectedSets?.appLeadIds?.has(lead.id)) return "memiliki_pengajuan";
  if (protectedSets?.claimLeadIds?.has(lead.id)) return "memiliki_klaim";
  if (protectedSets?.approvedSimLeadIds?.has(lead.id)) return "simulasi_disetujui";
  if (lead.status === "berhasil") return "status_berhasil";
  if (lead.status === "proses") return "status_proses";
  if (lead.status === "gagal") return "status_gagal";
  return null;
}

export function getLeadIdleDays(lead, nowMs = Date.now()) {
  if (!lead) return 0;
  let refIso = null;
  if (Array.isArray(lead.activities)) {
    const latestReal = lead.activities.find((a) => a && !SYSTEM_ACTIVITY_TYPES.has(String(a.type || "").trim()) && a.created_at);
    if (latestReal) refIso = latestReal.created_at;
    else if (lead.activities[0]?.created_at) refIso = lead.activities[0].created_at;
  }
  if (!refIso) {
    refIso = lead.updated_at || lead.created_at || null;
  }
  if (!refIso) return 0;
  const parsedMs = Date.parse(refIso);
  if (!Number.isFinite(parsedMs)) return 0;
  return Math.max(0, Math.floor((nowMs - parsedMs) / 86400000));
}

export function buildWorkforceProductivity(
  store,
  {
    nowMs = Date.now(),
    isDirectSmApplicationFn = () => false
  } = {}
) {
  const sevenDaysAgoMs = nowMs - 7 * 86400000;
  const users = store?.users || [];
  const leads = store?.leads || [];
  const sims = store?.simulations || [];
  const apps = store?.applications || [];

  const mktStats = new Map();
  const smStats = new Map();

  for (const u of users) {
    if (u.active === false) continue;
    if (u.role === "marketing") {
      const mgr = u.manager_id ? users.find((m) => m.id === u.manager_id) : null;
      mktStats.set(u.id, {
        id: u.id,
        name: u.name,
        email: u.email,
        role: "marketing",
        branch: normalizeBranch(u.branch),
        domicile_city: formatCanonicalCity(u.domicile_city || "", u.branch),
        bank_scope: u.bank_scope || "all_bank",
        manager_id: u.manager_id || null,
        manager_name: mgr ? mgr.name : (u.manager_name || null),
        active_leads: 0,
        untouched_baru: 0,
        stalled_untouched_baru: 0,
        tertarik_leads: 0,
        followup_leads: 0,
        total_assigned: 0,
        simulations_count: 0,
        recent_sims_7d: 0,
        pipeline_apps_count: 0,
        recent_apps_7d: 0,
        booking_count: 0,
        booking_volume: 0,
        recent_activities_7d: 0,
        tier: "productive",
        tier_label: "Produktif",
        score: 0
      });
    } else if (u.role === "sales_manager") {
      smStats.set(u.id, {
        id: u.id,
        name: u.name,
        email: u.email,
        role: "sales_manager",
        branch: normalizeBranch(u.branch),
        domicile_city: formatCanonicalCity(u.domicile_city || "", u.branch),
        bank_scope: u.bank_scope || "all_bank",
        team_count: 0,
        productive_team_count: 0,
        sm_queue_leads: 0,
        direct_leads_count: 0,
        team_active_leads: 0,
        direct_apps_count: 0,
        team_booking_count: 0,
        team_booking_volume: 0,
        tier: "productive",
        tier_label: "Tim Aktif",
        score: 0
      });
    }
  }

  for (const l of leads) {
    if (l.assigned_to && mktStats.has(l.assigned_to)) {
      const st = mktStats.get(l.assigned_to);
      st.total_assigned += 1;
      if (["baru", "tertarik", "follow_up", "proses"].includes(l.status)) {
        st.active_leads += 1;
      }
      if (l.status === "baru" && !hasRealFollowUpActivity(l)) {
        st.untouched_baru += 1;
        if (getLeadIdleDays(l, nowMs) >= 2) {
          st.stalled_untouched_baru += 1;
        }
      }
      if (l.status === "tertarik") {
        st.tertarik_leads += 1;
      }
      if (l.status === "follow_up") {
        st.followup_leads += 1;
      }
      if (Array.isArray(l.activities)) {
        for (const act of l.activities) {
          if (!act || SYSTEM_ACTIVITY_TYPES.has(String(act.type || "").trim())) continue;
          const actMs = Date.parse(act.created_at || "");
          if (Number.isFinite(actMs) && actMs >= sevenDaysAgoMs) {
            st.recent_activities_7d += 1;
          }
        }
      }
    } else if (!l.assigned_to && l.sales_manager_id && smStats.has(l.sales_manager_id)) {
      if (isDirectSmOwnedLead(l)) {
        smStats.get(l.sales_manager_id).direct_leads_count += 1;
      } else {
        smStats.get(l.sales_manager_id).sm_queue_leads += 1;
      }
    }
  }

  for (const s of sims) {
    if (s.status === "draft") continue;
    const ownerId = s.marketing_id || s.created_by;
    if (ownerId && mktStats.has(ownerId)) {
      const st = mktStats.get(ownerId);
      st.simulations_count += 1;
      const simMs = Date.parse(s.created_at || "");
      if (Number.isFinite(simMs) && simMs >= sevenDaysAgoMs) {
        st.recent_sims_7d += 1;
      }
    }
  }

  for (const a of apps) {
    if (isCancelledApp(a) || isRejectedApp(a) || isDraftApp(a)) continue;
    const isDirectSm = isDirectSmApplicationFn(store, a);
    if (isDirectSm) {
      if (a.sales_manager_id && smStats.has(a.sales_manager_id)) {
        const sm = smStats.get(a.sales_manager_id);
        sm.direct_apps_count += 1;
        if (isBookingLiveApp(a)) {
          sm.team_booking_count += 1;
          sm.team_booking_volume += Number(a.plafond) || 0;
        }
      }
      continue;
    }
    if (a.marketing_id && mktStats.has(a.marketing_id)) {
      const st = mktStats.get(a.marketing_id);
      if (isBookingLiveApp(a)) {
        st.booking_count += 1;
        st.booking_volume += Number(a.plafond) || 0;
      } else {
        st.pipeline_apps_count += 1;
      }
      const appMs = Date.parse(a.created_at || "");
      if (Number.isFinite(appMs) && appMs >= sevenDaysAgoMs) {
        st.recent_apps_7d += 1;
      }
    }
  }

  for (const st of mktStats.values()) {
    const hasRecentMomentum =
      st.recent_activities_7d > 0 || st.recent_sims_7d > 0 || st.recent_apps_7d > 0;

    // Hanya dikategorikan Kurang Produktif apabila menelantarkan leads baru >= 2 hari (stalled)
    // atau menumpuk sangat banyak (>= 20) tanpa momentum tindak lanjut minggu ini.
    const isUnproductive =
      (st.stalled_untouched_baru >= 6 &&
        st.booking_count === 0 &&
        st.pipeline_apps_count === 0 &&
        st.simulations_count === 0 &&
        !hasRecentMomentum) ||
      (st.stalled_untouched_baru >= 8 && !hasRecentMomentum && st.booking_count === 0) ||
      (st.untouched_baru >= 20 && !hasRecentMomentum && st.booking_count === 0);

    if (isUnproductive) {
      st.tier = "unproductive";
      st.tier_label = "Kurang Produktif";
    } else if (st.active_leads === 0 || (st.active_leads <= 2 && st.booking_count === 0 && st.simulations_count === 0)) {
      st.tier = "no_data";
      st.tier_label = "Belum Dapat Data";
    } else if (
      st.booking_count >= 1 ||
      st.pipeline_apps_count >= 2 ||
      (st.pipeline_apps_count >= 1 && st.simulations_count >= 2)
    ) {
      st.tier = "top_performer";
      st.tier_label = "Top Performer";
    } else {
      st.tier = "productive";
      st.tier_label = "Produktif";
    }

    st.score =
      st.booking_count * 60 +
      st.pipeline_apps_count * 25 +
      st.simulations_count * 6 +
      st.recent_activities_7d * 4 -
      st.untouched_baru * 2;

    if (st.manager_id && smStats.has(st.manager_id)) {
      const sm = smStats.get(st.manager_id);
      sm.team_count += 1;
      sm.team_active_leads += st.active_leads;
      sm.team_booking_count += st.booking_count;
      sm.team_booking_volume += st.booking_volume;
      sm.score += Math.max(0, st.score);
      if (st.tier !== "unproductive") {
        sm.productive_team_count += 1;
      }
    }
  }

  for (const sm of smStats.values()) {
    sm.score += sm.direct_apps_count * 25 + sm.team_booking_count * 40;
    if (sm.team_booking_count >= 1 || sm.direct_apps_count >= 1) {
      sm.tier = "top_performer";
      sm.tier_label = "Tim Produktif";
    } else if (sm.team_count > 0 && sm.productive_team_count === 0 && sm.sm_queue_leads >= 10) {
      sm.tier = "unproductive";
      sm.tier_label = "Perlu Evaluasi";
    } else if (sm.team_active_leads === 0 && sm.sm_queue_leads === 0) {
      sm.tier = "no_data";
      sm.tier_label = "Belum Dapat Data";
    } else {
      sm.tier = "productive";
      sm.tier_label = "Tim Aktif";
    }
  }

  return {
    marketers: Array.from(mktStats.values()).sort((a, b) => b.score - a.score || a.active_leads - b.active_leads),
    sales_managers: Array.from(smStats.values()).sort((a, b) => b.score - a.score),
    mktById: mktStats,
    smById: smStats
  };
}

export const MIN_TERTARIK_RECALL_IDLE_DAYS = 14;

export function selectRecallCandidates(
  store,
  {
    branch = "",
    city = "",
    source_scope = "unproductive_only", // "unproductive_only" | "all_assigned" | "specific_users"
    user_ids = [],
    include_stalled_followup = false,
    include_stalled_tertarik = false,
    min_idle_days = 0,
    nowMs = Date.now(),
    workforce = null
  } = {}
) {
  const wf = workforce || buildWorkforceProductivity(store, { nowMs });
  const protectedSets = buildProtectedLeadSets(store);
  const normFilterBranch = branch ? normalizeBranch(branch) : "";
  const targetUserSet = new Set(Array.isArray(user_ids) ? user_ids : []);

  const candidates = [];
  const protectedReasons = {};
  let protectedSkippedCount = 0;

  for (const lead of store?.leads || []) {
    if (!lead.assigned_to && !lead.sales_manager_id) continue;

    const leadBranch = normalizeBranch(lead.branch);
    if (normFilterBranch && leadBranch !== normFilterBranch) continue;
    if (city) {
      if (city === "__empty") {
        if (formatCanonicalCity(lead.city, leadBranch) !== "") continue;
      } else if (!doCitiesMatch(lead.city, city, leadBranch)) {
        continue;
      }
    }

    // 1. Cek Hard Lock Keselamatan (Aplikasi / Klaim / Simulasi Approved / Proses / Berhasil)
    const protReason = getLeadRecallProtectionReason(lead, protectedSets);
    if (protReason) {
      protectedSkippedCount += 1;
      protectedReasons[protReason] = (protectedReasons[protReason] || 0) + 1;
      continue;
    }

    // 2. Cek Status Lead & Perlindungan Khusus 'Leads Tertarik' (Referral)
    const idleDays = getLeadIdleDays(lead, nowMs);
    if (lead.status === "tertarik") {
      if (!include_stalled_tertarik) {
        protectedSkippedCount += 1;
        protectedReasons.leads_tertarik_referral = (protectedReasons.leads_tertarik_referral || 0) + 1;
        continue;
      }
      const requiredTertarikIdle = Math.max(MIN_TERTARIK_RECALL_IDLE_DAYS, Number(min_idle_days) || 0);
      if (idleDays < requiredTertarikIdle) {
        protectedSkippedCount += 1;
        protectedReasons.tertarik_belum_14_hari = (protectedReasons.tertarik_belum_14_hari || 0) + 1;
        continue;
      }
    } else if (lead.status === "follow_up") {
      if (!include_stalled_followup) continue;
      if (min_idle_days > 0 && idleDays < min_idle_days) continue;
    } else if (lead.status === "baru") {
      if (isDirectSmOwnedLead(lead) && !include_stalled_tertarik) {
        protectedSkippedCount += 1;
        protectedReasons.milik_langsung_sm = (protectedReasons.milik_langsung_sm || 0) + 1;
        continue;
      }
      if (min_idle_days > 0 && idleDays < min_idle_days) continue;
    } else {
      continue;
    }

    // 3. Jika status 'baru' namun sudah ada aktivitas nyata hari ini dan min_idle_days === 0,
    // pada mode unproductive_only hanya tarik yang benar-benar belum ditindaklanjuti atau macet
    if (
      source_scope === "unproductive_only" &&
      lead.status === "baru" &&
      min_idle_days === 0 &&
      hasRealFollowUpActivity(lead) &&
      idleDays < 3
    ) {
      continue;
    }

    // 4. Cek Cakupan Sumber Penarikan
    if (source_scope === "specific_users") {
      const matchedMkt = lead.assigned_to && targetUserSet.has(lead.assigned_to);
      const matchedSm = lead.sales_manager_id && (targetUserSet.has(`sm:${lead.sales_manager_id}`) || targetUserSet.has(lead.sales_manager_id));
      if (!matchedMkt && !matchedSm) continue;
    } else if (source_scope === "unproductive_only") {
      if (lead.assigned_to) {
        const mktProfile = wf.mktById.get(lead.assigned_to);
        // Jika akun marketing sudah dinonaktifkan ATAU terklasifikasi kurang produktif -> tarik!
        const ownerUser = store.users.find((u) => u.id === lead.assigned_to);
        const isInactiveOwner = !ownerUser || ownerUser.active === false;
        if (!isInactiveOwner && (!mktProfile || mktProfile.tier !== "unproductive")) {
          continue;
        }
      } else if (lead.sales_manager_id) {
        const smProfile = wf.smById.get(lead.sales_manager_id);
        const smUser = store.users.find((u) => u.id === lead.sales_manager_id);
        const isInactiveSm = !smUser || smUser.active === false;
        if (!isInactiveSm && (!smProfile || smProfile.tier !== "unproductive")) {
          continue;
        }
      }
    }

    candidates.push({ lead, idleDays });
  }

  return {
    candidates,
    protectedSkippedCount,
    protectedReasons
  };
}

export function planOrExecuteRecall(
  store,
  options = {},
  { isDirectSmApplicationFn = () => false } = {}
) {
  const {
    dry_run = true,
    branch = "",
    city = "",
    source_scope = "unproductive_only",
    user_ids = [],
    include_stalled_followup = false,
    include_stalled_tertarik = false,
    min_idle_days = 0,
    actorName = "Admin Operasional",
    now = new Date()
  } = options;

  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const wf = buildWorkforceProductivity(store, { nowMs, isDirectSmApplicationFn });
  const { candidates, protectedSkippedCount, protectedReasons } = selectRecallCandidates(store, {
    branch,
    city,
    source_scope,
    user_ids,
    include_stalled_followup,
    include_stalled_tertarik,
    min_idle_days,
    nowMs,
    workforce: wf
  });

  const byBranch = {};
  const byCity = {};
  const fromUsersMap = new Map();

  for (const { lead } of candidates) {
    const br = normalizeBranch(lead.branch) || "LAINNYA";
    const ct = formatCanonicalCity(lead.city, br) || "Tanpa Kota Spesifik";
    byBranch[br] = (byBranch[br] || 0) + 1;
    byCity[ct] = (byCity[ct] || 0) + 1;

    const prevKey = lead.assigned_to || (lead.sales_manager_id ? `sm:${lead.sales_manager_id}` : "pool");
    const prevName = lead.assigned_name || (lead.sales_manager_name ? `Antrean SM ${lead.sales_manager_name}` : "Unassigned");
    if (!fromUsersMap.has(prevKey)) {
      fromUsersMap.set(prevKey, { id: prevKey, name: prevName, branch: br, count: 0 });
    }
    fromUsersMap.get(prevKey).count += 1;

    if (!dry_run) {
      lead.assigned_to = null;
      lead.assigned_name = null;
      lead.sales_manager_id = null;
      lead.sales_manager_name = null;
      delete lead.owner_type;
      if (lead.status === "follow_up" || lead.status === "tertarik") {
        lead.status = "baru";
      }
      lead.updated_at = nowIso;
      prependLeadSystemActivity(
        lead,
        "system_recall",
        `Ditarik kembali ke Pool Terpusat (${br}${ct !== "Tanpa Kota Spesifik" ? ` • ${ct}` : ""}) dari ${prevName} oleh ${actorName}`,
        actorName,
        nowIso
      );
    }
  }

  return {
    dry_run: Boolean(dry_run),
    recalled_count: candidates.length,
    protected_skipped_count: protectedSkippedCount,
    protected_reasons: protectedReasons,
    by_branch: byBranch,
    by_city: byCity,
    from_users: Array.from(fromUsersMap.values()).sort((a, b) => b.count - a.count),
    sample_leads: candidates.slice(0, 12).map(({ lead, idleDays }) => ({
      id: lead.id,
      name: lead.name,
      branch: normalizeBranch(lead.branch),
      city: formatCanonicalCity(lead.city, lead.branch) || "-",
      previous_owner: lead.assigned_name || (lead.sales_manager_name ? `SM: ${lead.sales_manager_name}` : "-"),
      idle_days: idleDays
    }))
  };
}

function computeCandidatePriorityKey(candidate, extraAllocated) {
  const currentActive = Math.max(0, candidate.active_leads + extraAllocated);
  const weight =
    candidate.tier === "top_performer"
      ? 2.2
      : candidate.tier === "productive"
      ? 1.5
      : candidate.tier === "no_data"
      ? 1.25
      : 0.5;
  // Starter boost bagi marketing aktif yang belum punya pegangan data (< 4 leads)
  const starterBonus = candidate.tier === "no_data" && currentActive < 4 ? -2.5 : 0;
  return currentActive / weight + starterBonus - Math.min(1.5, candidate.score / 200);
}

export function planOrExecuteAutoDistribute(
  store,
  options = {},
  {
    canBsiUserAccessLeadFn = () => true,
    resolveSmForMarketingFn = () => ({ sales_manager_id: null, sales_manager_name: null }),
    isDirectSmApplicationFn = () => false
  } = {}
) {
  const {
    dry_run = true,
    branch = "",
    city = "",
    recall_first = false,
    recall_scope = "unproductive_only",
    include_stalled_followup = false,
    include_stalled_tertarik = false,
    min_idle_days = 0,
    target_mode = "smart_auto", // "smart_auto" | "selected_targets"
    target_ids = [],
    max_per_marketer = 15,
    allow_sm_queue_fallback = true,
    actorName = "Admin Operasional",
    now = new Date()
  } = options;

  const boundedMax = Math.max(1, Math.min(200, Number(max_per_marketer) || 15));
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const normFilterBranch = branch ? normalizeBranch(branch) : "";
  const selectedSet = new Set(Array.isArray(target_ids) ? target_ids : []);

  const wf = buildWorkforceProductivity(store, { nowMs, isDirectSmApplicationFn });

  // 1. Jika recall_first diminta: kumpulkan kandidat recall (tanpa mutasi jika dry_run!)
  let recallPreview = {
    recalled_count: 0,
    protected_skipped_count: 0,
    from_users: []
  };
  const virtualRecalledLeadIds = new Set();
  const virtualFreedCountByUser = new Map();

  if (recall_first) {
    const { candidates, protectedSkippedCount } = selectRecallCandidates(store, {
      branch,
      city,
      source_scope: recall_scope,
      include_stalled_followup,
      include_stalled_tertarik,
      min_idle_days,
      nowMs,
      workforce: wf
    });

    const fromMap = new Map();
    for (const { lead } of candidates) {
      virtualRecalledLeadIds.add(lead.id);
      if (lead.assigned_to) {
        virtualFreedCountByUser.set(lead.assigned_to, (virtualFreedCountByUser.get(lead.assigned_to) || 0) + 1);
      }
      const prevKey = lead.assigned_to || `sm:${lead.sales_manager_id}`;
      const prevName = lead.assigned_name || `Antrean SM ${lead.sales_manager_name}`;
      fromMap.set(prevKey, { id: prevKey, name: prevName, count: (fromMap.get(prevKey)?.count || 0) + 1 });

      if (!dry_run) {
        lead.assigned_to = null;
        lead.assigned_name = null;
        lead.sales_manager_id = null;
        lead.sales_manager_name = null;
        delete lead.owner_type;
        if (lead.status === "follow_up" || lead.status === "tertarik") lead.status = "baru";
        lead.updated_at = nowIso;
      }
    }

    recallPreview = {
      recalled_count: candidates.length,
      protected_skipped_count: protectedSkippedCount,
      from_users: Array.from(fromMap.values()).sort((a, b) => b.count - a.count)
    };
  }

  // Sesuaikan active_leads virtual bila ada yang baru ditarik
  const candidateMarketers = wf.marketers.map((m) => ({
    ...m,
    userObj: store.users.find((u) => u.id === m.id),
    active_leads: Math.max(0, m.active_leads - (virtualFreedCountByUser.get(m.id) || 0))
  })).filter((m) => Boolean(m.userObj && m.userObj.active !== false));

  const candidateSms = wf.sales_managers.map((sm) => ({
    ...sm,
    userObj: store.users.find((u) => u.id === sm.id)
  })).filter((sm) => Boolean(sm.userObj && sm.userObj.active !== false));

  // 2. Kumpulkan seluruh leads di Pool yang siap didistribusikan
  const poolLeads = [];
  for (const lead of store?.leads || []) {
    const isNowInPool =
      (!lead.assigned_to && !lead.sales_manager_id) ||
      virtualRecalledLeadIds.has(lead.id);
    if (!isNowInPool) continue;

    const leadBranch = normalizeBranch(lead.branch);
    if (normFilterBranch && leadBranch !== normFilterBranch) continue;
    if (city) {
      if (city === "__empty") {
        if (formatCanonicalCity(lead.city, leadBranch) !== "") continue;
      } else if (!doCitiesMatch(lead.city, city, leadBranch)) {
        continue;
      }
    }
    poolLeads.push(lead);
  }

  const allocatedByMkt = new Map();
  const allocatedBySmQueue = new Map();
  const recipientReport = new Map();
  const branchReport = {};
  const smPointers = {};

  let distributedCount = 0;
  let cityMatchedCount = 0;
  let unallocatedCount = 0;

  for (const lead of poolLeads) {
    const leadBranch = normalizeBranch(lead.branch) || "BANDUNG";
    const leadCity = formatCanonicalCity(lead.city, leadBranch);

    // Cari kandidat marketing yang berhak dan belum mencapai kuota batch
    const eligibleMarketers = candidateMarketers.filter((m) => {
      if (m.branch !== leadBranch) return false;
      if ((allocatedByMkt.get(m.id) || 0) >= boundedMax) return false;
      if (!canBsiUserAccessLeadFn(m.userObj, lead, store)) return false;

      if (target_mode === "selected_targets") {
        const directPicked = selectedSet.has(m.id);
        const teamPicked = m.manager_id && selectedSet.has(`sm:${m.manager_id}`) && m.tier !== "unproductive";
        const smIdPicked = m.manager_id && selectedSet.has(m.manager_id) && m.tier !== "unproductive";
        return Boolean(directPicked || teamPicked || smIdPicked);
      }

      // Mode smart_auto: lewati otomatis akun yang kurang produktif!
      return m.tier !== "unproductive";
    });

    let chosenMarketer = null;
    let matchedByDomicile = false;

    if (eligibleMarketers.length > 0) {
      const cityMatches = leadCity
        ? eligibleMarketers.filter((m) => m.domicile_city && doCitiesMatch(leadCity, m.domicile_city, leadBranch))
        : [];
      const activePool = cityMatches.length > 0 ? cityMatches : eligibleMarketers;
      matchedByDomicile = cityMatches.length > 0;

      activePool.sort((a, b) => {
        const keyA = computeCandidatePriorityKey(a, allocatedByMkt.get(a.id) || 0);
        const keyB = computeCandidatePriorityKey(b, allocatedByMkt.get(b.id) || 0);
        if (Math.abs(keyA - keyB) > 0.001) return keyA - keyB;
        return b.score - a.score;
      });
      chosenMarketer = activePool[0];
    }

    if (chosenMarketer) {
      const prevAlloc = allocatedByMkt.get(chosenMarketer.id) || 0;
      allocatedByMkt.set(chosenMarketer.id, prevAlloc + 1);
      distributedCount += 1;
      if (matchedByDomicile) cityMatchedCount += 1;

      const smInfo = resolveSmForMarketingFn(store, chosenMarketer.userObj);

      if (!recipientReport.has(chosenMarketer.id)) {
        recipientReport.set(chosenMarketer.id, {
          id: chosenMarketer.id,
          name: chosenMarketer.name,
          role: "marketing",
          branch: chosenMarketer.branch,
          domicile_city: chosenMarketer.domicile_city || "",
          manager_name: smInfo.sales_manager_name || chosenMarketer.manager_name || null,
          tier: chosenMarketer.tier,
          tier_label: chosenMarketer.tier_label,
          allocated_count: 0,
          city_matched_count: 0
        });
      }
      const rep = recipientReport.get(chosenMarketer.id);
      rep.allocated_count += 1;
      if (matchedByDomicile) rep.city_matched_count += 1;

      if (!branchReport[leadBranch]) {
        branchReport[leadBranch] = { branch: leadBranch, distributed: 0, city_matched: 0, remaining_pool: 0 };
      }
      branchReport[leadBranch].distributed += 1;
      if (matchedByDomicile) branchReport[leadBranch].city_matched += 1;

      if (!dry_run) {
        lead.assigned_to = chosenMarketer.id;
        lead.assigned_name = chosenMarketer.name;
        lead.sales_manager_id = smInfo.sales_manager_id;
        lead.sales_manager_name = smInfo.sales_manager_name;
        lead.updated_at = nowIso;
        for (const s of store.simulations || []) {
          if (s.lead_id === lead.id && s.status === "saved" && !s.marketing_id) {
            s.marketing_id = chosenMarketer.id;
            s.sales_manager_id = smInfo.sales_manager_id;
            s.sales_manager_name = smInfo.sales_manager_name;
          }
        }
        prependLeadSystemActivity(
          lead,
          "system_autodist",
          `Distribusi Otomatis ke Marketing ${chosenMarketer.name}${matchedByDomicile ? ` (Cocok Domisili: ${chosenMarketer.domicile_city})` : ""}${smInfo.sales_manager_name ? ` • Tim SM ${smInfo.sales_manager_name}` : ""} oleh ${actorName}`,
          actorName,
          nowIso
        );
      }
      continue;
    }

    // Fallback ke Antrean Sales Manager bila diizinkan atau dipilih eksplisit
    const eligibleSms = candidateSms.filter((sm) => {
      if (sm.branch !== leadBranch) return false;
      if ((allocatedBySmQueue.get(sm.id) || 0) >= boundedMax * 2) return false;
      if (!canBsiUserAccessLeadFn(sm.userObj, lead, store)) return false;

      if (target_mode === "selected_targets") {
        return selectedSet.has(`sm:${sm.id}`) || selectedSet.has(sm.id);
      }
      return Boolean(allow_sm_queue_fallback && sm.tier !== "unproductive");
    });

    if (eligibleSms.length > 0) {
      const smCityMatches = leadCity
        ? eligibleSms.filter((sm) => sm.domicile_city && doCitiesMatch(leadCity, sm.domicile_city, leadBranch))
        : [];
      const smPool = smCityMatches.length > 0 ? smCityMatches : eligibleSms;
      const ptr = smPointers[leadBranch] || 0;
      const chosenSm = smPool[ptr % smPool.length];
      smPointers[leadBranch] = ptr + 1;

      allocatedBySmQueue.set(chosenSm.id, (allocatedBySmQueue.get(chosenSm.id) || 0) + 1);
      distributedCount += 1;
      if (smCityMatches.length > 0) cityMatchedCount += 1;

      const repKey = `sm:${chosenSm.id}`;
      if (!recipientReport.has(repKey)) {
        recipientReport.set(repKey, {
          id: repKey,
          name: `Antrean SM: ${chosenSm.name}`,
          role: "sales_manager",
          branch: chosenSm.branch,
          domicile_city: chosenSm.domicile_city || "",
          manager_name: chosenSm.name,
          tier: chosenSm.tier,
          tier_label: chosenSm.tier_label,
          allocated_count: 0,
          city_matched_count: 0
        });
      }
      const rep = recipientReport.get(repKey);
      rep.allocated_count += 1;
      if (smCityMatches.length > 0) rep.city_matched_count += 1;

      if (!branchReport[leadBranch]) {
        branchReport[leadBranch] = { branch: leadBranch, distributed: 0, city_matched: 0, remaining_pool: 0 };
      }
      branchReport[leadBranch].distributed += 1;

      if (!dry_run) {
        lead.assigned_to = null;
        lead.assigned_name = null;
        lead.sales_manager_id = chosenSm.id;
        lead.sales_manager_name = chosenSm.name;
        lead.updated_at = nowIso;
        prependLeadSystemActivity(
          lead,
          "system_autodist",
          `Distribusi Otomatis ke Antrean Sales Manager ${chosenSm.name} (${leadBranch}) oleh ${actorName}`,
          actorName,
          nowIso
        );
      }
      continue;
    }

    unallocatedCount += 1;
    if (!branchReport[leadBranch]) {
      branchReport[leadBranch] = { branch: leadBranch, distributed: 0, city_matched: 0, remaining_pool: 0 };
    }
    branchReport[leadBranch].remaining_pool += 1;
  }

  return {
    dry_run: Boolean(dry_run),
    recall_summary: recallPreview,
    pool_evaluated_count: poolLeads.length,
    distributed_count: distributedCount,
    city_matched_count: cityMatchedCount,
    remaining_pool_count: unallocatedCount,
    recipients: Array.from(recipientReport.values()).sort((a, b) => b.allocated_count - a.allocated_count),
    branch_breakdown: Object.values(branchReport).sort((a, b) => b.distributed - a.distributed)
  };
}

/**
 * Pemilihan marketing cerdas saat Impor Excel/CSV (auto_round_robin):
 * Memprioritaskan kecocokan Kota Domisili marketing terhadap kota baris Excel,
 * dan melewati akun penimbun pasif apabila masih ada marketing aktif/produktif lain di cabang tersebut.
 */
export function pickMarketerForImportRow(candidates, rowCity, branchNorm, pointerMap, pointerKey, mktStatsMap) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { marketer: null, matchedDomicile: false };
  }

  const healthyCandidates = mktStatsMap
    ? candidates.filter((u) => mktStatsMap.get(u.id)?.tier !== "unproductive")
    : candidates;
  const activePool = healthyCandidates.length > 0 ? healthyCandidates : candidates;

  const cleanRowCity = formatCanonicalCity(rowCity, branchNorm);
  if (cleanRowCity) {
    const cityMatches = activePool.filter(
      (u) => u.domicile_city && doCitiesMatch(cleanRowCity, u.domicile_city, branchNorm)
    );
    if (cityMatches.length > 0) {
      const cityKey = `${pointerKey}::city::${cleanRowCity.toUpperCase()}`;
      const idx = pointerMap[cityKey] || 0;
      pointerMap[cityKey] = idx + 1;
      return { marketer: cityMatches[idx % cityMatches.length], matchedDomicile: true };
    }
  }

  const idx = pointerMap[pointerKey] || 0;
  pointerMap[pointerKey] = idx + 1;
  return { marketer: activePool[idx % activePool.length], matchedDomicile: false };
}
