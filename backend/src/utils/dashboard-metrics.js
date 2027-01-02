import { normalizeBranch } from "../config/branches.js";
import { SYSTEM_ACTIVITY_TYPES } from "../engines/lead-distribution-engine.js";
import { isBookingLiveApp, isCancelledApp, isDraftApp, isRejectedApp } from "./application-predicates.js";
import { isoTimestampToWibDate, todayWibIso } from "./time-wib.js";

const DASHBOARD_FEE_RATE = 0.04;
const MONTHLY_TARGET_BY_ROLE = {
  super_admin: 5_000_000_000,
  admin_ops: 5_000_000_000,
  admin_branch: 1_000_000_000,
  sales_manager: 500_000_000,
  marketing: 250_000_000
};
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const DAY_MS = 86_400_000;
const grossFee = (volume) => Math.round(volume * DASHBOARD_FEE_RATE);
const percentage = (amount, target) => Math.round((amount / target) * 1000) / 10;

// Tanggal kosong/rusak tidak boleh menciptakan transaksi di bulan berjalan.
function businessDate(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return "";
  const date = isoTimestampToWibDate(value);
  return todayWibIso(Date.parse(date)) === date ? date : "";
}

function buildGrowth(leads, asOf) {
  const end = Date.parse(asOf);
  const days = new Map();
  for (let i = 29; i >= 0; i--) days.set(todayWibIso(end - i * DAY_MS), 0);
  const first = days.keys().next().value;
  let cumulative = 0;
  for (const lead of leads) {
    const date = businessDate(lead.created_at);
    if (!date || date > asOf) continue;
    if (date < first) cumulative++;
    else days.set(date, days.get(date) + 1);
  }
  return Array.from(days, ([date, baru]) => {
    cumulative += baru;
    return { date, baru, kumulatif: cumulative };
  });
}

export function countRecentActivities(leads, asOf) {
  const first = todayWibIso(Date.parse(asOf) - 6 * DAY_MS);
  let count = 0;
  for (const lead of leads) {
    for (const activity of lead.activities || []) {
      if (!activity || SYSTEM_ACTIVITY_TYPES.has(String(activity.type || "").trim())) continue;
      const date = businessDate(activity.created_at);
      if (date >= first && date <= asOf) count++;
    }
  }
  return count;
}

function breakdown(bookings, key, getLabel) {
  const rows = new Map();
  for (const app of bookings) {
    const label = getLabel(app);
    if (!rows.has(label)) rows.set(label, { [key]: label, volume: 0, count: 0 });
    const row = rows.get(label);
    row.count++;
    row.volume += Number(app.plafond) || 0;
  }
  return [...rows.values()].sort((a, b) => b.volume - a.volume);
}

// Route wajib menyaring data menurut hak akses pengguna sebelum memanggil fungsi ini.
export function buildDashboardMetrics({
  applications = [], claims = [], leads = [], asOf = todayWibIso(), isCentral = false,
  role = isCentral ? "super_admin" : "marketing"
}) {
  const [year, month] = asOf.split("-").map(Number);
  const mtdStart = `${asOf.slice(0, 7)}-01`;
  const months = new Map();
  for (let offset = 5; offset >= 0; offset--) {
    const key = todayWibIso(Date.UTC(year, month - 1 - offset, 1)).slice(0, 7);
    const bulan = `${MONTH_NAMES[Number(key.slice(5)) - 1]} ${key.slice(2, 4)}`;
    months.set(key, { month: key, bulan, booking: 0, insentif: 0 });
  }

  const mtdBookings = [];
  const applicationIds = new Set();
  let totalBooking = 0, bookingCount = 0, pipeline = 0, pipelineCount = 0;
  for (const app of applications) {
    if (app.id) applicationIds.add(app.id);
    if (isCancelledApp(app) || isDraftApp(app) || isRejectedApp(app)) continue;
    const volume = Number(app.plafond) || 0;
    if (!isBookingLiveApp(app)) {
      pipeline += volume;
      pipelineCount++;
      continue;
    }
    totalBooking += volume;
    bookingCount++;
    const date = businessDate(app.booking?.date) || businessDate(app.stage_data?.booking_live?.date);
    if (!date || date > asOf) continue;
    const bucket = months.get(date.slice(0, 7));
    if (bucket) bucket.booking += volume;
    if (date >= mtdStart) mtdBookings.push(app);
  }

  // PAID adalah pengeluaran nyata, termasuk bila pengajuan terkait ditolak atau hilang.
  let totalPaid = 0, pendingCount = 0, orphanCount = 0;
  for (const claim of claims) {
    if (["DRAFT", "SUBMITTED", "REVIEW", "REVISION"].includes(claim.status)) pendingCount++;
    if (claim.status !== "PAID") continue;
    if (!applicationIds.has(claim.application_id)) orphanCount++;
    const amount = Number(claim.amount) || 0;
    totalPaid += amount;
    const date = businessDate(claim.paid_at);
    if (!date || date > asOf) continue;
    const bucket = months.get(date.slice(0, 7));
    if (bucket) bucket.insentif += amount;
  }

  const financial_trend = [...months.values()];
  if (isCentral) {
    for (const row of financial_trend) {
      row.revenue = grossFee(row.booking);
      row.profit = row.revenue - row.insentif;
    }
  }
  const mtd = financial_trend.at(-1);
  const target = MONTHLY_TARGET_BY_ROLE[role];
  const financials = {
    monthly_target: target,
    target_progress_pct: percentage(mtd.booking, target),
    remaining_target: Math.max(0, target - mtd.booking),
    pipeline_target_coverage_pct: percentage(pipeline, target),
    pipeline_value: pipeline,
    pipeline_count: pipelineCount,
    booking_count: bookingCount,
    total_booking_volume: totalBooking,
    mtd_booking_count: mtdBookings.length,
    mtd_booking_volume: mtd.booking,
    total_paid_incentives: totalPaid,
    mtd_paid_incentives: mtd.insentif,
    pending_claims_count: pendingCount,
    orphan_claims_count: orphanCount
  };
  if (isCentral) {
    const revenue = grossFee(totalBooking);
    Object.assign(financials, {
      gross_fee_rate: DASHBOARD_FEE_RATE,
      gross_fee_rate_pct: DASHBOARD_FEE_RATE * 100,
      est_gross_revenue: revenue,
      net_company_profit: revenue - totalPaid,
      net_company_profit_raw: revenue - totalPaid,
      mtd_est_gross_revenue: mtd.revenue,
      mtd_net_company_profit: mtd.profit
    });
  } else if (role === "sales_manager" || role === "admin_branch") {
    // Kontrak lama SM/cabang: null eksplisit. Marketing tidak menerima kunci perusahaan.
    financials.est_gross_revenue = null;
    financials.net_company_profit = null;
  }
  const growth = buildGrowth(leads, asOf);
  return {
    as_of_wib: asOf,
    period: { mtd_start: mtdStart, mtd_end: asOf, trend_months: [...months.keys()] },
    trend_window: "wib_calendar_month",
    financials,
    financial_trend,
    growth,
    growth_30d: growth,
    bank_breakdown: breakdown(mtdBookings, "name", (a) => a.bank_name || a.bank_key || "Lainnya"),
    branch_breakdown: breakdown(mtdBookings, "branch", (a) => normalizeBranch(a.branch) || "Lainnya")
  };
}
