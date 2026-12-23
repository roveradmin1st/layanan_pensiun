// ============================================================================
// REFERRAL CODE & DIRECT SM LEAD OWNERSHIP UTILITIES
// - Deterministic, collision-safe referral code derived from user.id (LP-XXXXXXXX)
//   so editing user name/email/branch/SM never breaks links shared in the field.
// - Strict public sanitization (/^[A-Z0-9_-]{4,32}$/) with zero internal ID leak.
// - Explicit Direct SM lead ownership marker (`owner_type: "sales_manager"`) to
//   prevent personal SM referral leads from being consumed as team pool stock.
// ============================================================================

import crypto from "node:crypto";

const SAFE_BASE32_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const REFERRAL_ELIGIBLE_ROLES = new Set(["marketing", "sales_manager"]);

export function sanitizeReferralCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (cleaned.length < 4 || cleaned.length > 32) return "";
  if (!/^[A-Z0-9_-]{4,32}$/.test(cleaned) || !/[A-Z0-9]/.test(cleaned)) return "";
  return cleaned;
}

export function generateDeterministicReferralCode(userId) {
  const rawId = String(userId || "").trim();
  if (!rawId) return "";
  const digest = crypto
    .createHash("sha256")
    .update(`lp-referral-v1:${rawId}`)
    .digest();
  let token = "";
  for (let i = 0; i < 8; i += 1) {
    token += SAFE_BASE32_ALPHABET[digest[i] & 31];
  }
  return `LP-${token}`;
}

export function resolveUserReferralCode(user) {
  if (!user || !REFERRAL_ELIGIBLE_ROLES.has(user.role)) return "";
  if (typeof user.referral_code === "string") {
    const existing = sanitizeReferralCode(user.referral_code);
    if (existing) return existing;
  }
  return generateDeterministicReferralCode(user.id);
}

export function findActiveReferralOwner(store, rawCode) {
  const code = sanitizeReferralCode(rawCode);
  if (!code || !Array.isArray(store?.users)) return null;
  for (const u of store.users) {
    if (!u || u.active === false) continue;
    if (!REFERRAL_ELIGIBLE_ROLES.has(u.role)) continue;
    if (resolveUserReferralCode(u) === code) {
      return u;
    }
  }
  return null;
}

export function isDirectSmOwnedLead(lead) {
  if (!lead) return false;
  return Boolean(!lead.assigned_to && lead.sales_manager_id && lead.owner_type === "sales_manager");
}
