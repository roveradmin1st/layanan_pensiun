import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";
import {
  formatAdminReportWhatsAppText,
  sanitizeReportBullets,
  validateReportDate,
  validateWaGroupInviteUrl
} from "../src/utils/admin-report-builder.js";

const PASSWORD = "Fixture-Admin-Report-2026!";

async function login(base, email, password = PASSWORD) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
    body: JSON.stringify({ email, password })
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${await res.clone().text()}`);
  const body = await res.json();
  return { token: body.access_token, user: body.user };
}

async function apiReq(base, token, method, urlPath, payload = undefined, extraHeaders = {}) {
  const headers = { "X-Requested-With": "XMLHttpRequest", ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function seedFixture(fixture) {
  const setup = runFixture(
    fixture,
    `import { getStore, saveStore, db } from './src/db/database.js';
import { hashPassword } from './src/security/passwords.js';
import fs from 'node:fs';
const state = getStore();
const encoded = await hashPassword(fs.readFileSync(0, 'utf8'));
const mkUser = (id, name, email, role, branch, extra = {}) => ({
  id, name, email, role, branch,
  bank_scope: extra.bank_scope || 'all_bank',
  active: extra.active !== undefined ? extra.active : true,
  auth_version: 1,
  must_change_password: false,
  password_hash: encoded
});
state.users = [
  mkUser('u-ceo', 'CEO', 'ceo@test.local', 'super_admin', 'HEAD OFFICE'),
  mkUser('u-nurul', 'NURUL ISRA ARTARI', 'nurul@test.local', 'admin_ops', 'PEMATANGSIANTAR'),
  mkUser('u-azmira', 'AZMIRA', 'azmira@test.local', 'admin_ops', 'PEMATANGSIANTAR'),
  mkUser('u-irfan', 'IRFAN MARBUN', 'irfan@test.local', 'admin_branch', 'PEMATANGSIANTAR'),
  mkUser('u-sri', 'Sri Yulianti', 'sri@test.local', 'admin_branch', 'PEMATANGSIANTAR', { bank_scope: 'bsi_only' }),
  mkUser('u-old-admin', 'ADMIN NONAKTIF', 'off@test.local', 'admin_branch', 'BANDUNG', { active: false }),
  mkUser('u-sm-nias', 'YUSRAN ZEBUA', 'sm.nias@test.local', 'sales_manager', 'NIAS'),
  mkUser('u-mkt-siantar', 'MKT SIANTAR', 'mkt.siantar@test.local', 'marketing', 'PEMATANGSIANTAR'),
  mkUser('u-mkt-nias', 'MKT NIAS', 'mkt.nias@test.local', 'marketing', 'NIAS')
];

state.simulations = [
  // 2026-12-23 WIB (including late-night 23:15 WIB = 16:15 UTC)
  { id: 's-azmira-1', sim_no: 'SIM-1', bank_key: 'bank_mestika', branch: 'PEMATANGSIANTAR', status: 'saved', created_by: 'u-azmira', created_at: '2026-12-23T03:00:00.000Z', result: { name: 'RAHMAN PASIEN RAHASIA' } },
  { id: 's-nurul-1', sim_no: 'SIM-2', bank_key: 'bank_capital', branch: 'NIAS', status: 'saved', created_by: 'u-nurul', created_at: '2026-12-23T16:15:00.000Z', result: { name: 'SIM MALAM WIB' } },
  // 2026-12-24 00:30 WIB (= 2026-12-23T17:30:00Z -> MUST belong to 2026-12-24, NOT 2026-12-23!)
  { id: 's-nurul-nextday', sim_no: 'SIM-3', bank_key: 'bank_capital', branch: 'NIAS', status: 'saved', created_by: 'u-nurul', created_at: '2026-12-23T17:30:00.000Z', result: { name: 'SIM HARI BERIKUTNYA' } },
  // Cancelled & draft must be ignored
  { id: 's-azmira-draft', sim_no: 'DRF-1', bank_key: 'bank_mestika', branch: 'PEMATANGSIANTAR', status: 'draft', created_by: 'u-azmira', created_at: '2026-12-23T04:00:00.000Z', result: {} },
  { id: 's-azmira-cancel', sim_no: 'SIM-4', bank_key: 'bank_mestika', branch: 'PEMATANGSIANTAR', status: 'cancelled', created_by: 'u-azmira', created_at: '2026-12-23T05:00:00.000Z', result: {} },
  // Mandiri simulations on 2026-12-23 WIB
  { id: 's-sm-nias-1', sim_no: 'SIM-5', bank_key: 'bank_capital', branch: 'NIAS', status: 'saved', created_by: 'u-sm-nias', created_at: '2026-12-23T06:00:00.000Z', result: {} },
  { id: 's-mkt-siantar-bsi', sim_no: 'SIM-6', bank_key: 'bsi_prapen', branch: 'PEMATANGSIANTAR', status: 'saved', created_by: 'u-mkt-siantar', created_at: '2026-12-23T07:00:00.000Z', result: {} },
  { id: 's-mkt-siantar-mstk', sim_no: 'SIM-7', bank_key: 'bank_mestika', branch: 'PEMATANGSIANTAR', status: 'saved', created_by: 'u-mkt-siantar', created_at: '2026-12-23T08:00:00.000Z', result: {} },
  // Earlier in December (for MTD test)
  { id: 's-irfan-dec09', sim_no: 'SIM-8', bank_key: 'bank_mestika', branch: 'PEMATANGSIANTAR', status: 'saved', created_by: 'u-irfan', created_at: '2026-12-09T03:00:00.000Z', result: {} },
  { id: 's-sri-dec09', sim_no: 'SIM-9', bank_key: 'bsi_prapen', branch: 'PEMATANGSIANTAR', status: 'saved', created_by: 'u-sri', created_at: '2026-12-09T04:00:00.000Z', result: {} }
];

state.applications = [
  // Platinum (AMS2 Pra Platinum) in PEMATANGSIANTAR created by marketing on 2026-12-23, approved & akad & booking same day (dedup test)
  {
    id: 'a-plat-1', app_no: 'APP-1', lead_name: 'RAHASIA NIK 1272019999990001', branch: 'PEMATANGSIANTAR',
    bank_key: 'ams2', bank_name: 'Koperasi AMS2', debtor_type: 'Pra Platinum',
    stage: 'booking_live', is_draft: false, rejected: false, pending: null,
    created_at: '2026-12-23T02:00:00.000Z',
    stage_data: {
      approval_bank: { date: '2026-12-23' },
      akad_nasabah: { date: '2026-12-23' },
      booking_live: { date: '2026-12-23' }
    },
    booking: { date: '2026-12-23', credit_no: 'CRD-1' },
    history: [{ id: 'h1', action: 'created', user_name: 'MKT SIANTAR', role: 'marketing', at: '2026-12-23T02:00:00.000Z' }]
  },
  // Reguler (BSI Pensiun Berkah) in PEMATANGSIANTAR created by Sri Yulianti (admin_branch) on 2026-12-23, pending revisi
  {
    id: 'a-bsi-1', app_no: 'APP-2', lead_name: 'RAHASIA BSI 081299887766', branch: 'PEMATANGSIANTAR',
    bank_key: 'bsi_prapen', bank_name: 'BSI Mitraguna', debtor_type: 'Pensiun Berkah • Reguler',
    stage: 'upload_dokumen', is_draft: false, rejected: false,
    pending: { party: 'marketing', type: 'revisi', note: 'Foto KTP buram' },
    created_at: '2026-12-23T03:30:00.000Z',
    stage_data: {},
    history: [{ id: 'h2', action: 'created', user_name: 'Sri Yulianti', role: 'admin_branch', at: '2026-12-23T03:30:00.000Z' }]
  },
  // Reguler (Bank Capital) in NIAS created by marketing on 2026-12-23, awaiting examination
  {
    id: 'a-nias-1', app_no: 'APP-3', lead_name: 'RAHASIA NIAS 081355667788', branch: 'NIAS',
    bank_key: 'bank_capital', bank_name: 'Bank Capital', debtor_type: 'Pra Pensiun / Grace Period',
    stage: 'upload_dokumen', is_draft: false, rejected: false,
    pending: { party: 'admin_ops', type: 'pemeriksaan', note: 'Siap diperiksa' },
    created_at: '2026-12-23T04:30:00.000Z',
    stage_data: {},
    history: [{ id: 'h3', action: 'created', user_name: 'MKT NIAS', role: 'marketing', at: '2026-12-23T04:30:00.000Z' }]
  },
  // Draft application (must NOT be counted)
  {
    id: 'a-draft-1', app_no: 'APP-4', lead_name: 'DRAFT RAHASIA', branch: 'PEMATANGSIANTAR',
    bank_key: 'bsi_prapen', bank_name: 'BSI Mitraguna', debtor_type: 'Pensiun Berkah',
    stage: 'upload_dokumen', is_draft: true, rejected: false,
    pending: { party: 'marketing', type: 'draft', note: 'Draft' },
    created_at: '2026-12-23T05:00:00.000Z',
    stage_data: {},
    history: [{ id: 'h4', action: 'saved_draft', user_name: 'MKT SIANTAR', role: 'marketing', at: '2026-12-23T05:00:00.000Z' }]
  },
  // Earlier December app (2026-12-09)
  {
    id: 'a-dec09', app_no: 'APP-5', lead_name: 'NASABAH DEC 09', branch: 'PEMATANGSIANTAR',
    bank_key: 'bank_mestika', bank_name: 'Bank Mestika', debtor_type: 'Kredit Pensiun • Reguler',
    stage: 'akad_nasabah', is_draft: false, rejected: false, pending: null,
    created_at: '2026-12-09T03:00:00.000Z',
    stage_data: { approval_bank: { date: '2026-12-09' }, akad_nasabah: { date: '2026-12-09' } },
    history: [{ id: 'h5', action: 'created', user_name: 'IRFAN MARBUN', role: 'admin_branch', at: '2026-12-09T03:00:00.000Z' }]
  }
];

state.lead_requests = [
  { id: 'lr-1', branch: 'NIAS', status: 'PENDING', created_at: '2026-12-23T02:00:00.000Z' }
];
saveStore();
db.close();`,
    "development",
    PASSWORD
  );
  assert.equal(setup.status, 0, setup.stderr);
}

test("unit: validator URL grup WA, sanitizer bullet, dan formatter WA eksak", () => {
  assert.equal(validateWaGroupInviteUrl("").ok, true);
  assert.equal(validateWaGroupInviteUrl("https://chat.whatsapp.com/AbCdEf123456").ok, true);
  assert.equal(validateWaGroupInviteUrl("javascript:alert(1)").ok, false);
  assert.equal(validateWaGroupInviteUrl("https://evil.com/AbCdEf123456").ok, false);
  assert.equal(validateReportDate("2026-02-30").ok, false);
  assert.equal(validateReportDate("2026-12-23").ok, true);

  const sanitized = sanitizeReportBullets([" • Baris satu ", "- Baris dua", "", "   "]);
  assert.deepEqual(sanitized, { ok: true, value: ["Baris satu", "Baris dua"] });

  const tooLong = sanitizeReportBullets(["a".repeat(501)]);
  assert.equal(tooLong.ok, false);

  const tooMany = sanitizeReportBullets(Array.from({ length: 11 }, (_, i) => `Poin ${i + 1}`));
  assert.equal(tooMany.ok, false);

  const text = formatAdminReportWhatsAppText({
    dateLabel: "23/12/2026",
    adminName: "AZMIRA",
    areaLabel: "ALL AREA",
    metrics: {
      simulasi_by_admin: 1,
      simulasi_mandiri: 2,
      pengajuan_by_admin: 0,
      pengajuan_mandiri: 0,
      reguler_all_produk: 0,
      platinum_all_produk: 0,
      total_pengajuan: 0,
      total_approved: 0,
      total_akad_booking: 0
    },
    kendala: ["Tidak ada kendala operasional"],
    tindakLanjut: ["Kawal berkas akad"]
  });
  assert.ok(text.includes("DAILY REPORT ADMIN"));
  assert.ok(text.includes("🗓️ Tanggal : 23/12/2026"));
  assert.ok(text.includes("*LAYANAN PENSIUNAN*"));
  assert.ok(text.includes("_Amanah-Terpercaya-Dekat dengan Anda_"));
});

test("integration: RBAC, 4 profil Admin nyata, isolasi BSI, batas WIB, anti-IDOR, CSRF mixed-case & UU PDP", { timeout: 60000 }, async () => {
  const fixture = disposableBackend();
  seedFixture(fixture);
  const srv = await startFixture(fixture, "development");

  try {
    const ceo = await login(srv.base, "ceo@test.local");
    const nurul = await login(srv.base, "nurul@test.local");
    const azmira = await login(srv.base, "azmira@test.local");
    const irfan = await login(srv.base, "irfan@test.local");
    const sri = await login(srv.base, "sri@test.local");
    const sm = await login(srv.base, "sm.nias@test.local");
    const mkt = await login(srv.base, "mkt.siantar@test.local");

    // 1. RBAC: SM & Marketing MUST be denied (403)
    for (const userSession of [sm, mkt]) {
      assert.equal((await apiReq(srv.base, userSession.token, "GET", "/api/admin-reports/generate?date=2026-12-23")).status, 403);
      assert.equal((await apiReq(srv.base, userSession.token, "POST", "/api/admin-reports", { report_date: "2026-12-23" })).status, 403);
      assert.equal((await apiReq(srv.base, userSession.token, "GET", "/api/admin-reports/history")).status, 403);
      assert.equal((await apiReq(srv.base, userSession.token, "PUT", "/api/admin-reports/settings", { wa_group_invite_url: "" })).status, 403);
    }

    // 2. Public surface isolation (including mixed-case /API/)
    assert.equal(
      (await apiReq(srv.base, ceo.token, "GET", "/api/admin-reports/generate?date=2026-12-23", undefined, { "X-LP-Surface": "public-landing" })).status,
      404
    );
    assert.equal(
      (await apiReq(srv.base, ceo.token, "GET", "/API/admin-reports/generate?date=2026-12-23", undefined, { "X-LP-Surface": "public-landing" })).status,
      404
    );

    // 3. Mixed-case CSRF enforcement on POST /API/admin-reports
    const noCsrf = await fetch(`${srv.base}/API/admin-reports`, {
      method: "POST",
      headers: { Authorization: `Bearer ${azmira.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ report_date: "2026-12-23" })
    });
    assert.equal(noCsrf.status, 403);

    // 4. Snapshot kv_store before read-only generate calls
    const readKv = () => {
      const db = new DatabaseSync(fixture.database, { readOnly: true });
      try {
        return db.prepare("SELECT payload FROM kv_store WHERE collection='enterprise_state'").get().payload;
      } finally {
        db.close();
      }
    };
    const kvBeforeRead = readKv();

    // 5. AZMIRA (admin_ops, ALL AREA, 2026-12-23 WIB)
    const rAzmira = await apiReq(srv.base, azmira.token, "GET", "/api/admin-reports/generate?date=2026-12-23");
    assert.equal(rAzmira.status, 200);
    assert.equal(rAzmira.data.report.area_label, "ALL AREA");
    assert.deepEqual(rAzmira.data.report.metrics, {
      simulasi_by_admin: 1, // s-azmira-1 only (ignores draft & cancelled)
      simulasi_mandiri: 3, // s-sm-nias-1 + s-mkt-siantar-bsi + s-mkt-siantar-mstk
      pengajuan_by_admin: 0, // a-bsi-1 created by Sri, NOT Azmira
      pengajuan_mandiri: 2, // a-plat-1 + a-nias-1 (draft ignored)
      reguler_all_produk: 2, // a-bsi-1 + a-nias-1
      platinum_all_produk: 1, // a-plat-1
      total_pengajuan: 3, // reguler + platinum
      total_approved: 1, // a-plat-1
      total_akad_booking: 1 // a-plat-1 deduped across akad_nasabah & booking_live
    });
    // UU PDP: zero customer names / NIK / phone numbers in auto draft or formatted text
    for (const secretSnippet of ["1272019999990001", "081299887766", "081355667788", "RAHMAN PASIEN RAHASIA", "RAHASIA"]) {
      assert.equal(rAzmira.data.report.formatted_text.includes(secretSnippet), false);
    }

    // 6. NURUL (admin_ops, WIB midnight boundary test: 16:15 UTC = 23:15 WIB on Dec 23; 17:30 UTC = 00:30 WIB on Dec 24)
    const rNurul23 = await apiReq(srv.base, nurul.token, "GET", "/api/admin-reports/generate?date=2026-12-23");
    assert.equal(rNurul23.status, 200);
    assert.equal(rNurul23.data.report.metrics.simulasi_by_admin, 1);

    const rNurul24 = await apiReq(srv.base, nurul.token, "GET", "/api/admin-reports/generate?date=2026-12-24");
    assert.equal(rNurul24.status, 200);
    assert.equal(rNurul24.data.report.metrics.simulasi_by_admin, 1);

    // Optional branch filter for admin_ops (?area=NIAS)
    const rNurulNias = await apiReq(srv.base, nurul.token, "GET", "/api/admin-reports/generate?date=2026-12-23&area=NIAS");
    assert.equal(rNurulNias.status, 200);
    assert.equal(rNurulNias.data.report.area_label, "NIAS");
    assert.equal(rNurulNias.data.report.metrics.simulasi_by_admin, 1);
    assert.equal(rNurulNias.data.report.metrics.simulasi_mandiri, 1); // s-sm-nias-1 only
    assert.equal(rNurulNias.data.report.metrics.total_pengajuan, 1); // a-nias-1 only

    // 7. Anti-IDOR for admin_ops (cannot read another admin's report or history)
    assert.equal((await apiReq(srv.base, nurul.token, "GET", "/api/admin-reports/generate?date=2026-12-23&admin_id=u-azmira")).status, 403);
    assert.equal((await apiReq(srv.base, nurul.token, "GET", "/api/admin-reports/history?admin_id=u-azmira")).status, 403);

    // 8. IRFAN MARBUN (admin_branch, all_bank, locked to PEMATANGSIANTAR)
    const rIrfan = await apiReq(srv.base, irfan.token, "GET", "/api/admin-reports/generate?date=2026-12-23");
    assert.equal(rIrfan.status, 200);
    assert.equal(rIrfan.data.report.area_label, "PEMATANGSIANTAR");
    assert.equal(rIrfan.data.report.area_locked, true);
    assert.equal(rIrfan.data.report.metrics.simulasi_by_admin, 0);
    assert.equal(rIrfan.data.report.metrics.simulasi_mandiri, 2); // BSI + Mestika in Siantar (Nias excluded)
    assert.equal(rIrfan.data.report.metrics.total_pengajuan, 2); // a-plat-1 + a-bsi-1 (a-nias-1 excluded)
    // Branch admin trying to escape branch or impersonate another admin -> 403
    assert.equal((await apiReq(srv.base, irfan.token, "GET", "/api/admin-reports/generate?date=2026-12-23&area=NIAS")).status, 403);
    assert.equal((await apiReq(srv.base, irfan.token, "GET", "/api/admin-reports/generate?date=2026-12-23&admin_id=u-azmira")).status, 403);
    // MTD check for IRFAN
    const rIrfanMtd = await apiReq(srv.base, irfan.token, "GET", "/api/admin-reports/generate?date=2026-12-23&period=mtd");
    assert.equal(rIrfanMtd.status, 200);
    assert.equal(rIrfanMtd.data.report.metrics.simulasi_by_admin, 1); // s-irfan-dec09
    assert.equal(rIrfanMtd.data.report.metrics.pengajuan_by_admin, 1); // a-dec09
    assert.equal(rIrfanMtd.data.report.date_label, "01-23/12/2026 (MTD)");

    // 9. Sri Yulianti (admin_branch, bsi_only, locked to PEMATANGSIANTAR (BSI))
    const rSri = await apiReq(srv.base, sri.token, "GET", "/api/admin-reports/generate?date=2026-12-23");
    assert.equal(rSri.status, 200);
    assert.equal(rSri.data.report.area_label, "PEMATANGSIANTAR (BSI)");
    assert.equal(rSri.data.report.bank_scope, "bsi_only");
    assert.equal(rSri.data.report.metrics.simulasi_mandiri, 1); // s-mkt-siantar-bsi ONLY (Mestika excluded!)
    assert.equal(rSri.data.report.metrics.pengajuan_by_admin, 1); // a-bsi-1
    assert.equal(rSri.data.report.metrics.reguler_all_produk, 1);
    assert.equal(rSri.data.report.metrics.platinum_all_produk, 0); // AMS2 excluded!
    assert.equal(rSri.data.report.metrics.total_pengajuan, 1);
    assert.equal(rSri.data.report.metrics.total_approved, 0);
    assert.equal(rSri.data.report.metrics.total_akad_booking, 0);

    // Confirm read-only generate calls did NOT mutate kv_store.enterprise_state
    assert.equal(readKv(), kvBeforeRead, "Read-only GET /api/admin-reports/generate must not mutate kv_store");

    // 10. CEO (super_admin) ALL_ADMINS mode + compliance list (active operational admins only; inactive excluded)
    const rCeoAll = await apiReq(srv.base, ceo.token, "GET", "/api/admin-reports/generate?date=2026-12-23&admin_id=ALL_ADMINS");
    assert.equal(rCeoAll.status, 200);
    for (const id of ["u-nurul", "u-azmira", "u-irfan", "u-sri"]) {
      assert.equal(rCeoAll.data.compliance.some((c) => c.id === id), true, `Expected ${id} in compliance list`);
    }
    assert.equal(rCeoAll.data.compliance.some((c) => c.id === "u-old-admin"), false);
    assert.equal(rCeoAll.data.compliance.every((c) => c.reported_today === false), true);
    assert.equal(rCeoAll.data.report.metrics.simulasi_by_admin, 2); // s-azmira-1 + s-nurul-1
    assert.equal(rCeoAll.data.report.metrics.pengajuan_by_admin, 1); // a-bsi-1

    // 11. POST save ignores tampered client metrics, upserts cleanly, and updates CEO compliance tracker
    const saveRes = await apiReq(srv.base, azmira.token, "POST", "/api/admin-reports", {
      report_date: "2026-12-23",
      period_mode: "daily",
      sent_channel: "whatsapp_share",
      kendala: ["KTP buram menunggu kirim ulang"],
      tindak_lanjut: ["Konfirmasi jadwal akad pukul 10:00 WIB"],
      metrics: { simulasi_by_admin: 9999, total_pengajuan: 8888 }
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.data.report.metrics.simulasi_by_admin, 1); // tampered 9999 ignored!
    assert.equal(saveRes.data.report.metrics.total_pengajuan, 3);
    assert.equal(saveRes.data.report.formatted_text.includes("• KTP buram menunggu kirim ulang"), true);

    // Upsert second time -> still single record for (2026-12-23, daily, u-azmira, ALL)
    const saveRes2 = await apiReq(srv.base, azmira.token, "POST", "/api/admin-reports", {
      report_date: "2026-12-23",
      period_mode: "daily",
      sent_channel: "whatsapp_group_link",
      kendala: ["Update kendala kedua"],
      tindak_lanjut: ["Update tindak lanjut"]
    });
    assert.equal(saveRes2.status, 200);
    assert.equal(saveRes2.data.saved_report.id, saveRes.data.saved_report.id);

    const rCeoAfter = await apiReq(srv.base, ceo.token, "GET", "/api/admin-reports/generate?date=2026-12-23&admin_id=u-azmira");
    assert.equal(rCeoAfter.status, 200);
    const azmiraComp = rCeoAfter.data.compliance.find((c) => c.id === "u-azmira");
    assert.equal(azmiraComp.reported_today, true);
    assert.equal(rCeoAfter.data.report.kendala[0], "Update kendala kedua");

    // 12. Settings: only super_admin can set WA group link, strictly validated
    assert.equal((await apiReq(srv.base, azmira.token, "PUT", "/api/admin-reports/settings", { wa_group_invite_url: "https://chat.whatsapp.com/AbCdEf123456" })).status, 403);
    assert.equal((await apiReq(srv.base, ceo.token, "PUT", "/api/admin-reports/settings", { wa_group_invite_url: "javascript:alert(1)" })).status, 400);
    assert.equal((await apiReq(srv.base, ceo.token, "PUT", "/api/admin-reports/settings", { wa_group_invite_url: "https://evil.com/fakegroup" })).status, 400);
    const setOk = await apiReq(srv.base, ceo.token, "PUT", "/api/admin-reports/settings", { wa_group_invite_url: "https://chat.whatsapp.com/AbCdEf123456" });
    assert.equal(setOk.status, 200);
    assert.equal(setOk.data.wa_group_invite_url, "https://chat.whatsapp.com/AbCdEf123456");

    // Admin ops receives the configured WA group link via generate
    const rAfterLink = await apiReq(srv.base, azmira.token, "GET", "/api/admin-reports/generate?date=2026-12-23");
    assert.equal(rAfterLink.data.settings.wa_group_invite_url, "https://chat.whatsapp.com/AbCdEf123456");
  } finally {
    await srv.stop();
    fixture.cleanup();
  }
});

test("preservation: upsertAdminDailyReport dan production cold boot tidak memodifikasi kv_store.enterprise_state", () => {
  const fixture = disposableBackend();
  seedFixture(fixture);
  try {
    const before = runFixture(
      fixture,
      `import { db } from './src/db/database.js';
console.log(db.prepare("SELECT payload FROM kv_store WHERE collection='enterprise_state'").get().payload);
db.close();`,
      "development"
    ).stdout.trim();

    const prodRun = runFixture(
      fixture,
      `import { getStore, upsertAdminDailyReport, getAdminDailyReport, db } from './src/db/database.js';
getStore();
upsertAdminDailyReport({
  report_date: '2026-12-23',
  period_mode: 'daily',
  admin_user_id: 'u-azmira',
  admin_name: 'AZMIRA',
  admin_role: 'admin_ops',
  area_key: 'ALL',
  area_label: 'ALL AREA',
  bank_scope: 'all_bank',
  metrics: { simulasi_by_admin: 1 },
  kendala: ['Tidak ada'],
  tindak_lanjut: ['Lanjut'],
  formatted_text: 'TEST',
  sent_channel: 'portal_save'
});
const got = getAdminDailyReport({ reportDate: '2026-12-23', periodMode: 'daily', adminUserId: 'u-azmira', areaKey: 'ALL' });
if (!got || got.metrics.simulasi_by_admin !== 1) throw new Error('Report table readback failed');
db.close();`,
      "production"
    );
    assert.equal(prodRun.status, 0, prodRun.stderr);

    const after = runFixture(
      fixture,
      `import { db } from './src/db/database.js';
console.log(db.prepare("SELECT payload FROM kv_store WHERE collection='enterprise_state'").get().payload);
db.close();`,
      "development"
    ).stdout.trim();

    assert.equal(after, before, "kv_store.enterprise_state must remain byte-identical");
  } finally {
    fixture.cleanup();
  }
});
