import test from "node:test";
import assert from "node:assert/strict";
import { isBookingLiveApp, isCancelledApp, isDraftApp, isRejectedApp } from "../src/utils/application-predicates.js";
import { buildDashboardMetrics } from "../src/utils/dashboard-metrics.js";
import { todayWibIso } from "../src/utils/time-wib.js";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";

const JANUARY_WIB = "2026-12-31T17:30:00Z";
const asOf = "2027-01-01";
const live = (id, plafond, date) => ({ id, plafond, stage: "booking_live", stage_index: 6, booking: { date } });

test("Booking aktif tidak dapat disimpulkan dari indeks atau sisa booking lama", () => {
  const booking = live("test", 100, asOf);
  assert.ok(isBookingLiveApp(booking));
  for (const [predicate, flags] of [
    [isCancelledApp, { cancelled_at: JANUARY_WIB }],
    [isDraftApp, { is_draft: true }],
    [isDraftApp, { pending: { type: "draft" } }],
    [isRejectedApp, { stage: "ditolak" }],
    [isRejectedApp, { rejected: true }]
  ]) {
    const stale = { ...booking, ...flags };
    assert.ok(predicate(stale));
    assert.equal(isBookingLiveApp(stale), false);
  }
});

test("Dashboard Januari: Nov/Des bukan MTD, kas PAID tetap keluar, kalender pertumbuhan dan tren memakai WIB", () => {
  const applications = [
    live("nov", 300_000_000, "2026-11-30"),
    live("des", 400_000_000, "2026-12-04"),
    { ...live("fallback", 196_200_000), booking: null, stage_data: { booking_live: { date: "2026-12-08" } } },
    { ...live("rejected", 10, asOf), rejected: true },
    { ...live("cancelled", 20, asOf), cancelled_at: JANUARY_WIB },
    { id: "draft", stage: "upload_dokumen", pending: { type: "draft" }, plafond: 30 },
    { id: "pipeline", stage: "verifikasi_bank", plafond: 55_000_000 }
  ];
  const claims = [
    { application_id: "des", status: "PAID", amount: 200_000, paid_at: "2026-12-31T16:59:59Z" },
    { application_id: "rejected", status: "PAID", amount: 300_000, paid_at: JANUARY_WIB },
    { application_id: "orphan", status: "PAID", amount: 400_000, paid_at: JANUARY_WIB },
    { application_id: "nov", status: "REJECTED", amount: 500_000, paid_at: JANUARY_WIB }
  ];
  const leads = ["2026-12-31T16:59:59Z", JANUARY_WIB, asOf].map((created_at) => ({ created_at }));
  const { financials: f, financial_trend: trend, growth } = buildDashboardMetrics({ applications, claims, leads, asOf, isCentral: true });
  assert.equal(f.total_booking_volume, 896_200_000);
  assert.equal(f.booking_count, 3);
  assert.equal(f.mtd_booking_volume, 0);
  assert.equal(f.mtd_booking_count, 0);
  assert.equal(f.pipeline_value, 55_000_000);
  assert.equal(f.target_progress_pct, 0);
  assert.equal(f.remaining_target, 5_000_000_000);
  assert.equal(f.orphan_claims_count, 1);
  assert.equal(f.total_paid_incentives, 900_000);
  assert.deepEqual(trend.map((row) => row.month), ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
  assert.equal(f.mtd_paid_incentives, 700_000);
  assert.equal(f.mtd_est_gross_revenue, 0);
  assert.equal(f.mtd_net_company_profit, -700_000);
  assert.deepEqual(trend.map((row) => row.booking), [0, 0, 0, 300_000_000, 596_200_000, 0]);
  assert.deepEqual(trend.map((row) => row.insentif), [0, 0, 0, 0, 200_000, 700_000]);
  assert.equal(trend.at(-2).revenue, 23_848_000);
  assert.match(trend.at(-1).bulan, /Jan.*27/i);
  assert.equal(growth.length, 30);
  assert.equal(growth[0].date, "2026-12-03");
  assert.deepEqual(growth.slice(-2).map(({ date, baru, kumulatif }) => [date, baru, kumulatif]), [
    ["2026-12-31", 1, 1], [asOf, 2, 3]
  ]);
});

test("Tanggal booking memakai WIB; nilai tanpa tanggal tidak direkayasa menjadi MTD", () => {
  const applications = [live("boundary", 50_000_000, JANUARY_WIB), live("missing", 75_000_000, null)];
  const { financials: f, financial_trend: trend } = buildDashboardMetrics({ applications, claims: [], leads: [], asOf, isCentral: true });
  assert.equal(f.total_booking_volume, 125_000_000);
  assert.equal(f.mtd_booking_count, 1);
  assert.equal(f.mtd_booking_volume, 50_000_000);
  assert.equal(f.mtd_net_company_profit, 2_000_000);
  assert.equal(trend.at(-1).booking, 50_000_000);
});

const password = "Synthetic-Only-For-Tests-2027!";
const reason = "Koreksi data uji sintetis";
const roles = ["super_admin", "admin_ops", "admin_branch", "sales_manager", "marketing"];
const docId = "appdoc-docs-kk-v1";

function prepare(fixture) {
  // Hanya src disalin oleh disposableBackend. Buat seluruh data uji di direktori terisolasi itu.
  const now = new Date().toISOString();
  const today = todayWibIso();
  const scope = { branch: "BANDUNG", marketing_id: "marketing", sales_manager_id: "sales_manager", bank_key: "ams2" };
  const users = [...roles, "inactive"].map((id) => ({
    id, role: id === "inactive" ? "marketing" : id, active: id !== "inactive", email: `${id}@test.local`,
    name: `Akun ${id}`, branch: scope.branch, bank_scope: "all_bank", manager_id: id === "marketing" ? "sales_manager" : null,
    auth_version: 1, must_change_password: false, created_at: now
  }));
  const draft = { stage: "upload_dokumen", stage_index: 0, pending: { party: "marketing", type: "draft" } };
  const booked = { stage: "booking_live", stage_index: 6, booking: { date: today, credit_no: "SYNTHETIC-CREDIT" } };
  const applications = [];
  const leads = [];
  function add(id, fields = {}) {
    const lead_id = fields.lead_id || `lead-${id}`;
    const app = {
      id, app_no: `APP-202612-${1000 + applications.length}`, lead_id, lead_name: `Sintetis ${lead_id}`,
      ...scope, owner_type: "marketing", plafond: 10_000_000, tenor: 60, pending: null, booking: null,
      rejected: false, stage_data: {}, checklist: [], history: [], created_at: now, updated_at: now, ...fields
    };
    applications.push(app);
    if (!leads.some((l) => l.id === lead_id)) leads.push({
      id: lead_id, name: app.lead_name, branch: app.branch, assigned_to: app.marketing_id, sales_manager_id: app.sales_manager_id,
      status: app.booking ? "berhasil" : app.pending ? "tertarik" : "proses", documents: [], activities: [], created_at: now, updated_at: now
    });
  }
  add("correct", { ...booked, created_at: JANUARY_WIB });
  leads[0].activities = [{ created_at: now }, { created_at: "2000-01-01T00:00:00Z" }];
  add("regular", { stage: "akad_nasabah", stage_index: 5 });
  add("reversible", { ...booked, plafond: 70_000_000 });
  add("sibling", booked);
  add("conflict", { ...booked, lead_id: "lead-sibling" });
  add("outside", { ...booked, branch: "MEDAN", marketing_id: "inactive", sales_manager_id: null, plafond: 88_000_000 });
  add("legacy", draft);
  add("docs", { ...draft, checklist: [{ key: "kk", filename: "uji.pdf", versions: 1, file_id: docId }] });
  add("history", { ...draft, checklist: [{ key: "kk", version_history: [{ file_id: "appdoc-history-kk-v1" }] }] });
  add("sim", { ...draft, sim_id: "sim-forward" });
  add("reverse", draft);
  const simulations = [
    { id: "sim-forward", lead_id: "lead-sim" }, { id: "sim-reverse", application_id: "reverse", lead_id: "lead-reverse" }
  ].map((s) => ({ ...scope, ...s, status: "draft", created_at: now }));
  const claims = [
    ["paid", "PAID"], ["active", "SUBMITTED"], ["unknown", "UNKNOWN"], ["proof", "REJECTED"], ["declined", "REJECTED"]
  ].map(([id, status]) => {
    add(id, id === "declined" ? draft : booked);
    return {
      ...scope, id: `claim-${id}`, application_id: id, lead_id: `lead-${id}`, status, amount: 15_000, created_at: now,
      paid_at: id === "paid" ? now : null, payment_file_id: id === "proof" ? "claim-proof-payment" : null
    };
  });
  add("legacy-paid", { stage: "akad_nasabah", stage_index: 5, plafond: 0 });
  claims.push({ ...scope, id: "claim-legacy-paid", application_id: "legacy-paid", status: "PAID", amount: 15_000, paid_at: now });
  const result = runFixture(fixture, `
    import { readFileSync } from 'node:fs';
    import { APP_STAGES, getStore, saveStore, saveUploadedFile } from './src/db/database.js';
    import { hashPassword } from './src/security/passwords.js';
    const store = getStore();
    Object.assign(store, JSON.parse(readFileSync(0, 'utf8')), { audit_logs: [], imports: [], lead_requests: [], parameter_proposals: [] });
    const hash = await hashPassword(${JSON.stringify(password)});
    for (const user of store.users) user.password_hash = hash;
    for (const app of store.applications) app.stages = APP_STAGES;
    store.meta.production_format = 'lp-production-20261109-v1';
    saveUploadedFile(${JSON.stringify(docId)}, 'uji.pdf', 'application/pdf', Buffer.from('%PDF-1.4 synthetic'));
    saveStore();
  `, "development", JSON.stringify({ users, leads, applications, simulations, claims }));
  assert.equal(result.status, 0, result.stderr);
}

async function session(base, role) {
  const headers = { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" };
  async function api(path, method = "GET", body, expected = 200) {
    const response = await fetch(`${base}/api/${path}`, { method, headers, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, expected, `${role} ${method} ${path}: ${response.status} ${result.detail || ""}`);
    return result;
  }
  const login = await api("auth/login", "POST", { email: `${role}@test.local`, password });
  headers.Authorization = `Bearer ${login.access_token}`;
  return api;
}

const confirm = (app) => ({ confirm_app_no: app.app_no, expected_state: app.correction_state });
const change = (api, app, action, extra = {}, status = 200) => api(`applications/${app.id}/action`, "POST", {
  action, note: reason, ...confirm(app), ...extra
}, status);
const purge = (api, app, status, extra = {}) => api(`applications/${app.id}`, "DELETE", { reason, ...confirm(app), ...extra }, status);

test("HTTP: koreksi pengajuan dan penghapusan terbatas data uji di server terisolasi", async (t) => {
  const fixture = disposableBackend();
  let server;
  try {
    prepare(fixture);
    server = await startFixture(fixture, "production");
    const [sa, ops, branch, sm, marketing] = await Promise.all(roles.map((role) => session(server.base, role)));
    const detail = (id) => sa(`applications/${id}`);
    const getLead = (app) => sa(`leads/${app.lead_id}`);
    const eligible = async (id) => (await sa("claims/eligible")).some((a) => a.id === id);

    await t.test("Scope, target bulanan, aktivitas 7 hari, draft lama dan filter tanggal WIB", async () => {
      const dashboard = await sa("dashboard");
      assert.equal(dashboard.financials.monthly_target, 5_000_000_000);
      assert.equal(dashboard.financials.pipeline_value, 10_000_000);
      assert.equal(dashboard.draft_applications_count, 6);
      assert.equal(dashboard.financials.total_booking_volume, 228_000_000);
      assert.deepEqual(dashboard.marketing_leaderboard.map((m) => m.id), ["marketing"]);
      assert.equal(dashboard.marketing_leaderboard[0].aktivitas_7h, 1);
      for (const [api, target] of [[branch, 1_000_000_000], [sm, 500_000_000], [marketing, 250_000_000]]) {
        const scoped = await api("dashboard");
        assert.equal(scoped.financials.monthly_target, target);
        assert.equal(scoped.financials.total_booking_volume, 140_000_000);
        for (const k of ["est_gross_revenue", "net_company_profit", "mtd_est_gross_revenue", "mtd_net_company_profit"]) {
          assert.ok(scoped.financials[k] == null, `KPI pusat bocor: ${k}`);
        }
        assert.equal(scoped.financial_trend.length, 6);
        for (const row of scoped.financial_trend) assert.ok(row.revenue == null && row.profit == null);
      }
      const list = await sa(`applications?q=lead-correct&date_from=${asOf}&date_to=${asOf}`);
      assert.equal(list.total, 1);
      const app = await detail("correct");
      assert.equal(typeof app.correction_state, "string");
      assert.ok(app.correction_state);
      for (const field of ["can_correct_booking", "can_cancel", "can_restore", "can_delete", "correction_state"]) {
        assert.equal(list.items[0][field], app[field]);
      }
      assert.equal(app.can_correct_booking, true);
      assert.equal(app.can_delete, false);
    });

    await t.test("Hanya pusat; alasan, konfirmasi dan versi harus sah sebelum mutasi", async () => {
      const app = await detail("correct");
      for (const api of [branch, sm, marketing]) {
        const own = await api("applications/correct");
        assert.ok(!own.can_delete && !own.can_cancel && !own.can_correct_booking && !own.can_restore && own.correction_state);
        assert.equal(own.can_reopen, false); // app "correct" bukan ditolak
        for (const action of ["cancel_application", "restore_application", "correct_booking_rejected"]) {
          await change(api, app, action, {}, 403);
        }
        await purge(api, app, 403);
        await api("applications?stage=cancelled", "GET", undefined, 403);
      }
      for (const note of [undefined, "    abc ", "x".repeat(241), 123456]) {
        await change(ops, app, "cancel_application", { note }, 400);
        await purge(sa, app, 400, { reason: note });
      }
      for (const invalid of [{ confirm_app_no: "APP-WRONG" }, { confirm_app_no: undefined }]) {
        await change(sa, app, "correct_booking_rejected", invalid, 400);
        await purge(ops, app, 400, invalid);
      }
      const missing = await change(sa, app, "correct_booking_rejected", { expected_state: undefined }, 409);
      assert.equal(missing.protection_code, "STALE_STATE");
      await change(sa, app, "cancel_application", { dummy: "true" }, 400);
      await change(sa, app, "constructor", {}, 400);
      assert.equal((await detail(app.id)).correction_state, app.correction_state);
    });

    await t.test("PAID, bukti bayar, klaim aktif dan status asing tidak dapat dipaksa", async () => {
      const legacy = await ops("applications/legacy-paid/action", "POST", { action: "reject_bank", note: reason }, 409);
      assert.equal(legacy.protection_code, "HAS_PAID_CLAIM");
      assert.equal((await detail("legacy-paid")).stage, "akad_nasabah");
      for (const id of ["paid", "proof", "active", "unknown"]) {
        const app = await detail(id);
        assert.equal(app.can_cancel, false);
        assert.equal(app.can_correct_booking, false);
        await change(ops, app, "correct_booking_rejected", { force: true }, 409);
        await change(sa, app, "cancel_application", { force: true, dummy: true }, 409);
        const blocked = await purge(sa, app, 409, { force: true });
        assert.equal(blocked.error_code, "APPLICATION_PROTECTED");
        assert.equal(blocked.protection_code, ["paid", "proof"].includes(id) ? "HAS_PAID_CLAIM" : "HAS_ACTIVE_CLAIM");
        assert.equal((await detail(id)).is_booking_live, true);
      }
    });

    await t.test("Penolakan biasa dan koreksi booking mengakhiri tahap satu kali tanpa membocorkan nomor kredit", async () => {
      await ops("applications/regular/action", "POST", { action: "reject_bank", note: reason });
      const booking = await detail("correct");
      await ops("applications/correct/action", "POST", { action: "reject_bank", note: reason }, 409);
      await change(sa, booking, "correct_booking_rejected");
      for (const id of ["regular", "correct"]) {
        const app = await detail(id);
        assert.equal(app.stage, "ditolak");
        assert.equal(app.stage_index, 7);
        assert.ok(app.rejected && app.is_rejected && !app.is_booking_live);
        assert.equal(app.booking, null);
        assert.equal(app.pending, null);
        assert.ok(app.stage_data.ditolak.at && app.stage_data.ditolak.date);
        assert.equal(app.history.length, 1);
        assert.doesNotMatch(JSON.stringify(app), /SYNTHETIC-CREDIT/);
        assert.equal((await getLead(app)).status, "gagal");
        assert.equal(await eligible(id), false);
      }
      await change(sa, booking, "correct_booking_rejected", {}, 409);
    });

    await t.test("Batal menyimpan transaksi, mencegah klaim/aksi dan replay; pulih persis tanpa duplikasi", async () => {
      const app = await detail("reversible");
      const before = (await sa("dashboard")).financials;
      assert.ok(app.can_cancel && await eligible(app.id));
      await change(ops, app, "cancel_application", { dummy: false });
      const cancelled = await detail(app.id);
      assert.ok(cancelled.is_cancelled && !cancelled.is_dummy && cancelled.can_restore && !cancelled.can_delete);
      assert.equal(cancelled.is_booking_live, false);
      assert.deepEqual(cancelled.booking, app.booking);
      assert.equal((await sa("applications?q=lead-reversible")).total, 0);
      assert.equal((await sa("applications?stage=cancelled&q=lead-reversible")).items[0].id, app.id);
      assert.equal((await getLead(app)).status, "baru");
      assert.equal(await eligible(app.id), false);
      const after = (await sa("dashboard")).financials;
      assert.equal(before.total_booking_volume - after.total_booking_volume, app.plafond);
      assert.equal(after.pipeline_value, before.pipeline_value);
      await sa("claims", "POST", { application_id: app.id }, 400);
      await sa(`applications/${app.id}/action`, "POST", { action: "validate", note: reason }, 409);
      await change(ops, app, "cancel_application", { dummy: true }, 409);
      await change(ops, cancelled, "cancel_application", { dummy: true }, 409);
      await purge(sa, cancelled, 409);
      await change(sa, cancelled, "restore_application");
      await change(sa, cancelled, "restore_application", {}, 409);
      const restored = await detail(app.id);
      assert.ok(!restored.is_cancelled && !restored.is_dummy && restored.is_booking_live);
      assert.deepEqual(restored.booking, app.booking);
      assert.equal(restored.history.length, 2);
      assert.equal((await getLead(app)).status, "berhasil");
      assert.equal(await eligible(app.id), true);
      assert.equal((await sa("dashboard")).financials.total_booking_volume, before.total_booking_volume);
    });

    await t.test("Booking lain tetap menang pada lead yang sama; restore konflik ditolak", async () => {
      const app = await detail("conflict");
      await change(sa, app, "cancel_application", { dummy: false });
      const cancelled = await detail(app.id);
      assert.equal((await getLead(app)).status, "berhasil");
      assert.equal(cancelled.can_restore, false);
      await change(ops, cancelled, "restore_application", {}, 409);
      assert.equal((await detail("sibling")).is_booking_live, true);
    });

    await t.test("Klaim ditolak dan batal bukan dummy tetap terlindungi; dummy dengan dokumen/simulasi/riwayat dapat dibersihkan aman", async () => {
      // 1. Batal BUKAN dummy (docs, legacy) dan klaim ditolak (declined) tetap terkunci dari penghapusan
      for (const [id, isDummy, expectedCode] of [["docs", false, "NOT_CANCELLED_DUMMY"], ["legacy", false, "NOT_CANCELLED_DUMMY"], ["declined", true, "HAS_CLAIM"]]) {
        const app = await detail(id);
        await change(ops, app, "cancel_application", { dummy: isDummy });
        const cancelled = await detail(id);
        assert.equal(cancelled.can_delete, false);
        assert.equal(cancelled.delete_protection_code, expectedCode);
        assert.deepEqual(cancelled.pending, app.pending);
        assert.deepEqual(cancelled.checklist, app.checklist);
        const blocked = await purge(sa, cancelled, 409);
        assert.equal(blocked.error_code, "APPLICATION_PROTECTED");
        assert.equal(blocked.protection_code, expectedCode);
      }
      await ops("applications/docs/draft", "PATCH", { lead_name: "Perubahan terlarang" }, 409);
      await ops("applications/docs/documents/kk/review", "POST", { status: "ditolak", note: reason, expected_version: 1 }, 409);
      await sa("leads/lead-docs", "DELETE", { reason }, 409);
      const cancelledDocs = await detail("docs");
      await change(ops, cancelledDocs, "restore_application");
      assert.deepEqual((await detail("docs")).checklist, cancelledDocs.checklist);

      // 2. Pilihan B: data uji (dummy: true) tanpa klaim yang punya simulasi / riwayat dapat dihapus aman tanpa menghapus simulasi
      for (const id of ["history", "sim", "reverse"]) {
        const app = await detail(id);
        await change(ops, app, "cancel_application", { dummy: true });
        const cancelled = await detail(id);
        assert.equal(cancelled.can_delete, true);
        const purged = await purge(sa, cancelled, 200);
        assert.equal(purged.ok, true);
        await sa(`applications/${id}`, "GET", undefined, 404);
      }
    });

    await t.test("Purge dummy membersihkan BLOB eksklusif, melepas tautan simulasi, serta menjaga audit, lead, nomor & dokumen aktif lain", async () => {
      const create = (name) => ops("applications/draft", "POST", { lead_name: name, bank_key: "ams2", marketing_id: "marketing" }, 201);
      const app = await detail((await create("Dummy Khusus Uji")).id);
      const dummyBlobId = `appdoc-${app.id}-kk-v1`;
      const seedBlob = runFixture(fixture, `
        import { saveUploadedFile } from './src/db/database.js';
        saveUploadedFile(${JSON.stringify(dummyBlobId)}, 'dummy.pdf', 'application/pdf', Buffer.from('%PDF-1.4 dummy'));
      `, "development");
      assert.equal(seedBlob.status, 0, seedBlob.stderr);

      await purge(ops, app, 409);
      await change(sa, app, "cancel_application", { dummy: true });
      const cancelled = await detail(app.id);
      assert.equal(cancelled.can_delete, true);
      const stale = await purge(ops, app, 409); // versi sebelum pembatalan
      assert.equal(stale.protection_code, "STALE_STATE");
      const result = await purge(ops, cancelled, 200);
      assert.equal(result.ok, true);
      assert.equal(result.deleted_id, app.id);
      await sa(`applications/${app.id}`, "GET", undefined, 404);
      assert.equal((await getLead(app)).id, app.lead_id);
      const next = await create("Draft Pengganti");
      assert.notEqual(next.app_no, app.app_no);
      const check = runFixture(fixture, `
        import assert from 'node:assert/strict';
        import { getStore, getUploadedFile } from './src/db/database.js';
        const store = getStore();
        const no = ${JSON.stringify(app.app_no)};
        assert.ok(store.meta.purged_application_numbers.includes(no));
        const logs = store.audit_logs.filter((e) => e.action === 'delete_application');
        assert.equal(logs.length, 4);
        const lastLog = logs.find((e) => (e.entity + e.detail).includes(no));
        assert.ok(lastLog);
        assert.equal(lastLog.user_id, 'admin_ops');
        assert.ok((lastLog.entity + lastLog.detail).includes(no));
        assert.ok(lastLog.detail.includes(${JSON.stringify(reason)}));
        assert.doesNotMatch(lastLog.detail, /Dummy Khusus Uji/);
        assert.ok(!getUploadedFile(${JSON.stringify(dummyBlobId)}));
        assert.ok(getUploadedFile(${JSON.stringify(docId)}));
        assert.equal(store.claims.length, 6);
        assert.equal(store.simulations.length, 2);
        assert.equal(store.simulations.find((s) => s.id === 'sim-reverse').application_id, undefined);
        assert.equal(store.applications.find((a) => a.id === 'correct').prior_booking.booking.credit_no, 'SYNTHETIC-CREDIT');
      `, "production");
      assert.equal(check.status, 0, check.stderr);
    });
  } finally {
    try { await server?.stop(); } finally { fixture.cleanup(); }
  }
});
