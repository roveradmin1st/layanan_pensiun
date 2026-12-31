import test from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_LEAD_SUCCESS_RESPONSE } from "../src/routes/public-leads.js";
import { resolveUserReferralCode } from "../src/utils/referral.js";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";

const PASSWORD = "Fixture-MoM-Nias-Password-2026!";
const SAMPLE_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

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

async function apiJson(base, token, method, urlPath, payload = undefined) {
  const headers = { Authorization: `Bearer ${token}`, "X-Requested-With": "XMLHttpRequest" };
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
  domicile_city: extra.domicile_city || '',
  manager_id: extra.manager_id || null,
  manager_name: extra.manager_name || null,
  active: extra.active !== undefined ? extra.active : true,
  auth_version: 1,
  must_change_password: false,
  password_hash: encoded
});
state.users = [
  mkUser('u-super', 'Super Admin Uji', 'super@test.local', 'super_admin', 'BANDUNG'),
  mkUser('u-ops', 'Admin Ops Uji', 'ops@test.local', 'admin_ops', 'BANDUNG'),
  mkUser('u-sm-nias', 'SM Nias Aktif', 'sm.nias@test.local', 'sales_manager', 'NIAS'),
  mkUser('u-sm-bsi', 'SM BSI Khusus', 'sm.bsi@test.local', 'sales_manager', 'NIAS', { bank_scope: 'bsi_only' }),
  mkUser('u-mkt-nias-1', 'Marketing Nias 1', 'mkt1.nias@test.local', 'marketing', 'NIAS', { domicile_city: 'Gunungsitoli', manager_id: 'u-sm-nias', manager_name: 'SM Nias Aktif' }),
  mkUser('u-mkt-nias-2', 'Marketing Nias 2', 'mkt2.nias@test.local', 'marketing', 'NIAS', { domicile_city: 'Gunungsitoli', manager_id: 'u-sm-nias', manager_name: 'SM Nias Aktif' }),
  mkUser('u-mkt-bsi', 'Marketing BSI Nias', 'mkt.bsi@test.local', 'marketing', 'NIAS', { bank_scope: 'bsi_only', domicile_city: 'Gunungsitoli', manager_id: 'u-sm-bsi', manager_name: 'SM BSI Khusus' }),
  mkUser('u-mkt-inactive', 'Marketing Nonaktif', 'mkt.off@test.local', 'marketing', 'NIAS', { active: false })
];
const nowIso = new Date().toISOString();
const twentyDaysAgoIso = new Date(Date.now() - 20 * 86400000).toISOString();
const fiveDaysAgoIso = new Date(Date.now() - 5 * 86400000).toISOString();
const makePoolLead = (idx, overrides = {}) => ({
  id: 'lead-pool-' + idx,
  name: 'Nasabah Pool Nias ' + idx,
  phone: '08127700010' + idx,
  mobile_phone: '08127700010' + idx,
  telephone: '',
  nopen: '1300990' + idx,
  nip: '19600101' + idx,
  birth_date: overrides.birth_date || '1963-05-10',
  age: overrides.age || 63,
  pension_salary: 4500000,
  city: 'Gunungsitoli',
  branch: 'NIAS',
  source: 'Import Uji',
  status: 'baru',
  follow_up_date: '2026-12-08',
  assigned_to: null,
  assigned_name: null,
  sales_manager_id: null,
  sales_manager_name: null,
  notes: '',
  activities: [],
  documents: [],
  created_at: nowIso,
  updated_at: nowIso,
  ...overrides
});
state.leads = [
  makePoolLead(1),
  makePoolLead(2),
  makePoolLead(3),
  makePoolLead(4),
  makePoolLead(5),
  makePoolLead(6),
  makePoolLead(7, { phone: '081299887766', mobile_phone: '081299887766', name: 'Calon Auto Claim Pool' }),
  makePoolLead(8, { age: 74, birth_date: '1952-01-01', name: 'Nasabah Usia 74 Non BSI' }),
  // Lead dimiliki Marketing 2 (harus kebal hijack oleh referral Marketing 1)
  makePoolLead(9, {
    id: 'lead-owned-mkt2',
    name: 'Nasabah Milik Mkt 2',
    phone: '081255443322',
    mobile_phone: '081255443322',
    assigned_to: 'u-mkt-nias-2',
    assigned_name: 'Marketing Nias 2',
    sales_manager_id: 'u-sm-nias',
    sales_manager_name: 'SM Nias Aktif',
    status: 'follow_up'
  }),
  // Lead Tertarik berusia 5 hari (wajib kebal recall meski include_stalled_tertarik=true)
  makePoolLead(10, {
    id: 'lead-tertarik-5d',
    name: 'Nasabah Tertarik 5 Hari',
    phone: '081255000005',
    mobile_phone: '081255000005',
    assigned_to: 'u-mkt-nias-2',
    assigned_name: 'Marketing Nias 2',
    sales_manager_id: 'u-sm-nias',
    sales_manager_name: 'SM Nias Aktif',
    status: 'tertarik',
    created_at: fiveDaysAgoIso,
    updated_at: fiveDaysAgoIso
  }),
  // Lead Tertarik macet 20 hari tanpa follow-up (hanya boleh ditarik bila include_stalled_tertarik=true)
  makePoolLead(11, {
    id: 'lead-tertarik-20d',
    name: 'Nasabah Tertarik Macet 20 Hari',
    phone: '081255000020',
    mobile_phone: '081255000020',
    assigned_to: 'u-mkt-nias-2',
    assigned_name: 'Marketing Nias 2',
    sales_manager_id: 'u-sm-nias',
    sales_manager_name: 'SM Nias Aktif',
    status: 'tertarik',
    created_at: twentyDaysAgoIso,
    updated_at: twentyDaysAgoIso
  })
];
state.simulations = [];
state.applications = [];
state.claims = [];
state.lead_requests = [];
state.imports = [];
state.parameter_proposals = [];
state.audit_logs = [];
saveStore();
db.close();`,
    "development",
    PASSWORD
  );
  assert.equal(setup.status, 0, setup.stderr);
}

test("MoM Poin 1: Marketing akses Permintaan Data Marketing + Kuota Harian Terpadu anti double-dip + bsi_only", async () => {
  const fixture = disposableBackend();
  seedFixture(fixture);
  const running = await startFixture(fixture, "production");
  try {
    const mkt1 = await login(running.base, "mkt1.nias@test.local");
    const mktBsi = await login(running.base, "mkt.bsi@test.local");
    const ops = await login(running.base, "ops@test.local");

    // 1. Marketing dapat mengakses GET /api/lead-requests
    const reqMeta0 = await apiJson(running.base, mkt1.token, "GET", "/api/lead-requests");
    assert.equal(reqMeta0.status, 200);
    assert.equal(reqMeta0.data.can_request_today, true);
    assert.equal(reqMeta0.data.daily_quota_max, 5);
    assert.equal(reqMeta0.data.remaining_today, 5);

    // 2. Marketing klaim 3 data lewat Pilih Database Kota -> sisa kuota gabungan tinggal 2!
    const claim3 = await apiJson(running.base, mkt1.token, "POST", "/api/leads/claim-by-city", {
      city: "Gunungsitoli",
      count: 3
    });
    assert.equal(claim3.status, 200);
    assert.equal(claim3.data.allocated_count, 3);
    assert.equal(claim3.data.remaining_today, 2);

    // 3. Anti Double-Dip: minta 3 data lewat /api/lead-requests ditolak karena sisa kuota harian tinggal 2
    const overReq = await apiJson(running.base, mkt1.token, "POST", "/api/lead-requests", {
      requested_count: 3,
      target_segment: "all",
      target_bank: "all",
      notes: "Coba melebihi kuota gabungan"
    });
    assert.equal(overReq.status, 400);

    // 4. Minta 2 data sesuai sisa kuota -> 201/200 PENDING, dan mereservasi sisa 2 kuota!
    const okReq = await apiJson(running.base, mkt1.token, "POST", "/api/lead-requests", {
      requested_count: 2,
      target_segment: "all",
      target_bank: "bank_bni",
      notes: "Kanvasing Nias hari ini"
    });
    assert.equal(okReq.status, 201);
    assert.equal(okReq.data.status, "PENDING");
    assert.equal(okReq.data.requested_count, 2);

    // 5. Saat PENDING mereservasi 2 kuota, claim-by-city 1 data lagi wajib ditolak (total 3+2 = 5)
    const doubleDipClaim = await apiJson(running.base, mkt1.token, "POST", "/api/leads/claim-by-city", {
      city: "Gunungsitoli",
      count: 1
    });
    assert.equal(doubleDipClaim.status, 400);

    // 6. Admin Ops menyetujui permohonan -> 2 data dialokasikan (total harian tepat 5/5)
    const approveRes = await apiJson(running.base, ops.token, "POST", `/api/lead-requests/${okReq.data.id}/approve`);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.allocated_count, 2);

    const reqMetaAfter = await apiJson(running.base, mkt1.token, "GET", "/api/lead-requests");
    assert.equal(reqMetaAfter.data.daily_quota_used, 5);
    assert.equal(reqMetaAfter.data.remaining_today, 0);
    assert.equal(reqMetaAfter.data.can_request_today, false);

    // 7. Marketing bsi_only dilarang meminta bank non-BSI & stok mengabaikan nasabah usia > 70
    const bsiBadBank = await apiJson(running.base, mktBsi.token, "POST", "/api/lead-requests", {
      requested_count: 1,
      target_segment: "all",
      target_bank: "bank_mestika"
    });
    assert.equal(bsiBadBank.status, 403);

    const bsiMeta = await apiJson(running.base, mktBsi.token, "GET", "/api/lead-requests");
    assert.equal(bsiMeta.status, 200);
    assert.equal(bsiMeta.data.branch_stock.total_unassigned, 2, "Usia 74 (lead-pool-8) harus dikeluarkan dari stok BSI");
  } finally {
    await running.stop();
    fixture.cleanup();
  }
});

test("MoM Poin 3: Referral Link (Marketing & SM), Leads Tertarik, Auto-Claim Pool, Anti-Hijack, & Proteksi Recall 14 Hari", async () => {
  const fixture = disposableBackend();
  seedFixture(fixture);
  const running = await startFixture(fixture, "production");
  try {
    const mkt1 = await login(running.base, "mkt1.nias@test.local");
    const mkt2 = await login(running.base, "mkt2.nias@test.local");
    const smNias = await login(running.base, "sm.nias@test.local");
    const smBsi = await login(running.base, "sm.bsi@test.local");
    const ops = await login(running.base, "ops@test.local");

    assert.ok(mkt1.user.referral_code?.startsWith("LP-"));
    assert.ok(smNias.user.referral_code?.startsWith("LP-"));
    const inactiveCode = resolveUserReferralCode({ id: "u-mkt-inactive", role: "marketing" });

    // 1. GET /api/public/config?ref= valid & invalid/inactive
    const cfgMkt = await (await fetch(`${running.base}/api/public/config?ref=${mkt1.user.referral_code}`)).json();
    assert.equal(cfgMkt.referral.advisor_name, "Marketing Nias 1");
    assert.equal(cfgMkt.referral.branch, "NIAS");

    const cfgInactive = await (await fetch(`${running.base}/api/public/config?ref=${inactiveCode}`)).json();
    assert.equal(cfgInactive.referral ?? null, null);

    // 2. Referral Marketing -> status "tertarik", mapped ke Marketing 1, kota pengunjung tetap terjaga
    const pubMktRes = await fetch(`${running.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.10" },
      body: JSON.stringify({
        name: "Bapak Referral Mkt",
        phone: "081311112222",
        city: "Kota Medan",
        institution: "TASPEN",
        pension_status: "Sudah Pensiun",
        age: 64,
        salary_estimate: 5000000,
        pdp_consent: true,
        consent_version: "UU-PDP-2026-v1",
        referral_code: mkt1.user.referral_code
      })
    });
    assert.equal(pubMktRes.status, 200);
    assert.deepEqual(await pubMktRes.json(), PUBLIC_LEAD_SUCCESS_RESPONSE);

    const mkt1Tertarik = await apiJson(running.base, mkt1.token, "GET", "/api/leads?status=tertarik");
    assert.equal(mkt1Tertarik.status, 200);
    const refLead = mkt1Tertarik.data.items.find((l) => l.phone === "081311112222");
    assert.ok(refLead, "Lead referral harus otomatis masuk kategori Leads Tertarik milik Marketing 1");
    assert.equal(refLead.status, "tertarik");
    assert.equal(refLead.assigned_to, "u-mkt-nias-1");
    assert.equal(refLead.branch, "NIAS");
    assert.equal(refLead.city, "Kota Medan");
    assert.equal(refLead.source, "Referral Landing Page");

    // 3. Referral Sales Manager (termasuk SM bsi_only usia > 70) -> Direct SM (owner_type: "sales_manager"), kebal claim bawahan!
    const pubSmRes = await fetch(`${running.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.11" },
      body: JSON.stringify({
        name: "Ibu Referral SM BSI",
        phone: "081322223333",
        city: "Gunungsitoli",
        institution: "TASPEN",
        pension_status: "Sudah Pensiun",
        age: 72,
        salary_estimate: 6000000,
        pdp_consent: true,
        consent_version: "UU-PDP-2026-v1",
        referral_code: smBsi.user.referral_code
      })
    });
    assert.equal(pubSmRes.status, 200);
    const smBsiLeads = await apiJson(running.base, smBsi.token, "GET", "/api/leads?status=tertarik");
    const smRefLead = smBsiLeads.data.items.find((l) => l.phone === "081322223333");
    assert.ok(smRefLead, "SM bsi_only harus dapat melihat Direct SM referral lead miliknya meski usia > 70");
    assert.equal(smRefLead.owner_type, "sales_manager");
    assert.equal(smRefLead.assigned_to, null);
    assert.equal(smRefLead.sales_manager_id, "u-sm-bsi");

    // Bawahan SM BSI TIDAK boleh bisa melihat atau mengeklaim Direct SM lead
    const mktBsiLogin = await login(running.base, "mkt.bsi@test.local");
    const directRead = await apiJson(running.base, mktBsiLogin.token, "GET", `/api/leads/${smRefLead.id}`);
    assert.equal(directRead.status, 403);

    // 4. Duplikat nomor HP di Unassigned Pool -> Auto-Claim ke Marketing 1 sebagai "tertarik"
    const pubPoolClaim = await fetch(`${running.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.12" },
      body: JSON.stringify({
        name: "Calon Auto Claim Pool",
        phone: "081299887766",
        city: "Gunungsitoli",
        pdp_consent: true,
        referral_code: mkt1.user.referral_code
      })
    });
    assert.equal(pubPoolClaim.status, 200);
    const claimedPoolDetail = await apiJson(running.base, mkt1.token, "GET", "/api/leads/lead-pool-7");
    assert.equal(claimedPoolDetail.status, 200);
    assert.equal(claimedPoolDetail.data.status, "tertarik");
    assert.equal(claimedPoolDetail.data.assigned_to, "u-mkt-nias-1");

    // 5. Duplikat nomor HP milik Marketing 2 -> Anti-Hijack! Tetap milik Marketing 2!
    const pubHijack = await fetch(`${running.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.13" },
      body: JSON.stringify({
        name: "Nasabah Milik Mkt 2",
        phone: "081255443322",
        city: "Gunungsitoli",
        pdp_consent: true,
        referral_code: mkt1.user.referral_code
      })
    });
    assert.equal(pubHijack.status, 200);
    assert.deepEqual(await pubHijack.json(), PUBLIC_LEAD_SUCCESS_RESPONSE);
    const mkt2StillOwner = await apiJson(running.base, mkt2.token, "GET", "/api/leads/lead-owned-mkt2");
    assert.equal(mkt2StillOwner.status, 200);
    assert.equal(mkt2StillOwner.data.assigned_to, "u-mkt-nias-2");

    // 6. Referral kode user nonaktif -> fallback aman ke pool biasa (status "baru", assigned_to null)
    const pubInactive = await fetch(`${running.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.14" },
      body: JSON.stringify({
        name: "Nasabah Ref Nonaktif",
        phone: "081344445555",
        city: "Gunungsitoli",
        pdp_consent: true,
        referral_code: inactiveCode
      })
    });
    assert.equal(pubInactive.status, 200);
    const opsSearch = await apiJson(running.base, ops.token, "GET", "/api/leads?q=081344445555");
    assert.equal(opsSearch.data.items[0].assigned_to, null);
    assert.equal(opsSearch.data.items[0].status, "baru");

    // 7. Proteksi Recall "Leads Tertarik":
    // 7a. Recall standar (include_stalled_tertarik=false) -> 0 lead "tertarik" yang ditarik
    const recallStd = await apiJson(running.base, ops.token, "POST", "/api/leads/recall", {
      dry_run: true,
      branch: "NIAS",
      source_scope: "all_assigned",
      include_stalled_followup: false,
      include_stalled_tertarik: false,
      min_idle_days: 0
    });
    assert.equal(recallStd.status, 200);
    assert.equal(recallStd.data.recalled_count, 0, "Leads Tertarik wajib kebal dari recall standar");

    // 7b. Recall eksplisit include_stalled_tertarik=true -> HANYA menarik lead-tertarik-20d (>=14 hari), TIDAK menarik lead-tertarik-5d (<14 hari)
    const recallTertarik = await apiJson(running.base, ops.token, "POST", "/api/leads/recall", {
      dry_run: false,
      branch: "NIAS",
      source_scope: "all_assigned",
      include_stalled_followup: false,
      include_stalled_tertarik: true,
      min_idle_days: 0
    });
    assert.equal(recallTertarik.status, 200);
    assert.equal(recallTertarik.data.recalled_count, 1);

    const still5d = await apiJson(running.base, mkt2.token, "GET", "/api/leads/lead-tertarik-5d");
    assert.equal(still5d.status, 200);
    assert.equal(still5d.data.status, "tertarik");

    const recalled20d = await apiJson(running.base, ops.token, "GET", "/api/leads/lead-tertarik-20d");
    assert.equal(recalled20d.status, 200);
    assert.equal(recalled20d.data.assigned_to, null);
    assert.equal(recalled20d.data.status, "baru");
  } finally {
    await running.stop();
    fixture.cleanup();
  }
});

test("MoM Poin 2: Save as Draft Dua Lapis (Simulasi Kalkulator + Pengajuan Berkas) & Isolasi Pipeline/Recall", async () => {
  const fixture = disposableBackend();
  seedFixture(fixture);
  const running = await startFixture(fixture, "production");
  try {
    const mkt1 = await login(running.base, "mkt1.nias@test.local");
    const ops = await login(running.base, "ops@test.local");

    // --- LAPIS 1: DRAFT SIMULASI KALKULATOR ---
    // 1. Guard batas ukuran 16KB pada _ui_draft
    const hugeDraft = await apiJson(running.base, mkt1.token, "POST", "/api/simulations/draft", {
      bank_key: "ams2",
      name: "Nasabah Draft Terlalu Besar",
      _ui_draft: { huge: "X".repeat(20000) }
    });
    assert.equal(hugeDraft.status, 400);

    // 2. Simpan draft simulasi parsial (tanpa plafond/tenor final) + cek anti prototype pollution
    const createdSimDraft = await apiJson(running.base, mkt1.token, "POST", "/api/simulations/draft", {
      bank_key: "ams2",
      name: "Pak Draft Simulasi",
      birth_date: "1964-06-15",
      salary: 4500000,
      draft_notes: "Menunggu slip gaji terbaru",
      _ui_draft: JSON.parse('{"bankKey":"ams2","d":{"name":"Pak Draft Simulasi"},"__proto__":{"polluted":true}}')
    });
    assert.equal(createdSimDraft.status, 201);
    assert.ok(createdSimDraft.data.sim_no.startsWith("DRF-"));
    assert.equal(createdSimDraft.data.status, "draft");
    assert.equal(createdSimDraft.data.result.is_draft, true);
    assert.equal(createdSimDraft.data.result.overall_ok, false);
    assert.equal(({}).polluted, undefined, "Prototype tidak boleh tercemar");

    // 3. Draft simulasi wajib ditolak (400) untuk /pdf, /png, /ai-summary, dan /approve
    for (const [m, ep] of [
      ["GET", `/api/simulations/${createdSimDraft.data.id}/pdf`],
      ["GET", `/api/simulations/${createdSimDraft.data.id}/png`],
      ["POST", `/api/simulations/${createdSimDraft.data.id}/ai-summary`],
      ["POST", `/api/simulations/${createdSimDraft.data.id}/approve`]
    ]) {
      const guardRes = await apiJson(running.base, mkt1.token, m, ep, m === "POST" ? {} : undefined);
      assert.equal(guardRes.status, 400, `Endpoint ${ep} harus menolak draft simulasi dengan 400`);
      assert.equal(guardRes.data.error_code, "SIMULATION_IS_DRAFT");
    }

    // 4. Draft simulasi TIDAK boleh menggelembungkan total_simulations di dashboard Admin Ops
    const dashBeforeFinal = await apiJson(running.base, ops.token, "GET", "/api/dashboard");
    assert.equal(dashBeforeFinal.data.total_simulations, 0);

    // 5. Update draft (PATCH) & finalisasi in-place via POST /api/simulations dengan draft_id
    const patchedSimDraft = await apiJson(running.base, mkt1.token, "PATCH", `/api/simulations/${createdSimDraft.data.id}/draft`, {
      bank_key: "ams2",
      name: "Pak Draft Simulasi Lengkap",
      draft_notes: "Slip gaji sudah diterima"
    });
    assert.equal(patchedSimDraft.status, 200);
    assert.equal(patchedSimDraft.data.result.name, "Pak Draft Simulasi Lengkap");

    const finalizedSim = await apiJson(running.base, mkt1.token, "POST", "/api/simulations", {
      draft_id: createdSimDraft.data.id,
      bank_key: "ams2",
      dapem: "TASPEN",
      name: "Pak Draft Simulasi Lengkap",
      birth_date: "1964-06-15",
      salary: 4500000,
      take_over: 0,
      plafond: 100000000,
      tenor: 60
    });
    assert.equal(finalizedSim.status, 200, JSON.stringify(finalizedSim.data));
    assert.equal(finalizedSim.data.id, createdSimDraft.data.id, "Finalisasi draft harus upgrade in-place");
    assert.ok(finalizedSim.data.sim_no.startsWith("SIM-"));
    assert.equal(finalizedSim.data.status, "saved");

    // --- LAPIS 2: DRAFT PENGAJUAN BERKAS ---
    // 6. Buat Draft Pengajuan langsung tanpa simulasi final (data parsial, plafond 0)
    const draftAppRes = await apiJson(running.base, mkt1.token, "POST", "/api/applications/draft", {
      lead_name: "Ibu Draft Pengajuan",
      mobile_phone: "081377778888",
      city: "Gunungsitoli",
      bank_key: "ams2",
      plafond: 0,
      tenor: 0,
      draft_notes: "SK Pensiun menyusul besok"
    });
    assert.equal(draftAppRes.status, 201, JSON.stringify(draftAppRes.data));
    const draftApp = draftAppRes.data;
    assert.equal(draftApp.is_draft, true);
    assert.equal(draftApp.pending.type, "draft");
    assert.equal(draftApp.lead_snapshot.mobile_phone, "081377778888");

    // 7. Filter GET /api/applications?stage=draft menemukan draft ini
    const listDraftApps = await apiJson(running.base, mkt1.token, "GET", "/api/applications?stage=draft");
    assert.equal(listDraftApps.status, 200);
    assert.equal(listDraftApps.data.items.some((a) => a.id === draftApp.id), true);

    // 8. Draft Pengajuan TIDAK masuk pipeline_value, tetapi lead-nya TERLINDUNGI dari Recall!
    const mktDashDraft = await apiJson(running.base, mkt1.token, "GET", "/api/dashboard");
    assert.equal(mktDashDraft.data.draft_applications_count, 1);
    assert.equal(mktDashDraft.data.financials.pipeline_value, 0);

    const recallProtectedCheck = await apiJson(running.base, ops.token, "POST", "/api/leads/recall", {
      dry_run: true,
      branch: "NIAS",
      source_scope: "all_assigned",
      include_stalled_followup: true,
      include_stalled_tertarik: true,
      min_idle_days: 0
    });
    assert.equal(recallProtectedCheck.status, 200);
    assert.ok(recallProtectedCheck.data.protected_skipped_count >= 1, "Lead milik Draft Pengajuan harus terlindungi dari Recall");

    // 9. Admin Ops dilarang meneruskan (forward) pengajuan yang masih berstatus draft
    const prematureForward = await apiJson(running.base, ops.token, "POST", `/api/applications/${draftApp.id}/action`, {
      action: "forward"
    });
    assert.equal(prematureForward.status, 400);

    // 10. Submit ditolak bila plafond/tenor masih 0
    const submitNoNominal = await apiJson(running.base, mkt1.token, "POST", `/api/applications/${draftApp.id}/action`, {
      action: "submit"
    });
    assert.equal(submitNoNominal.status, 400);

    // 11. Lengkapi data lewat PATCH /api/applications/:id/draft + unggah 8 dokumen PDF -> lalu Submit berhasil!
    const patchApp = await apiJson(running.base, mkt1.token, "PATCH", `/api/applications/${draftApp.id}/draft`, {
      nopen: "1300889900",
      plafond: 75000000,
      tenor: 60,
      draft_notes: "Data & nominal sudah lengkap, tinggal unggah 8 berkas"
    });
    assert.equal(patchApp.status, 200);
    assert.equal(patchApp.data.plafond, 75000000);
    assert.equal(patchApp.data.lead_snapshot.nopen, "1300889900");

    // Pastikan tetap 0 di pipeline_value selama masih berstatus draft
    const mktDashStillDraft = await apiJson(running.base, mkt1.token, "GET", "/api/dashboard");
    assert.equal(mktDashStillDraft.data.financials.pipeline_value, 0);

    for (const docItem of draftApp.checklist) {
      const fd = new FormData();
      fd.append("file", new Blob([SAMPLE_PDF], { type: "application/pdf" }), `${docItem.key}.pdf`);
      const upRes = await fetch(`${running.base}/api/applications/${draftApp.id}/documents/${docItem.key}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${mkt1.token}`, "X-Requested-With": "XMLHttpRequest" },
        body: fd
      });
      assert.equal(upRes.status, 200, `Upload gagal untuk ${docItem.key}`);
    }

    const submitOk = await apiJson(running.base, mkt1.token, "POST", `/api/applications/${draftApp.id}/action`, {
      action: "submit",
      note: "Berkas 8/8 lengkap"
    });
    assert.equal(submitOk.status, 200);

    const submittedApp = await apiJson(running.base, mkt1.token, "GET", `/api/applications/${draftApp.id}`);
    assert.equal(submittedApp.data.is_draft, false);
    assert.equal(submittedApp.data.pending.type, "pemeriksaan");
    assert.equal(submittedApp.data.lead_snapshot.status, "proses");

    // Setelah submit, pipeline_value langsung mencatat Rp75.000.000!
    const mktDashSubmitted = await apiJson(running.base, mkt1.token, "GET", "/api/dashboard");
    assert.equal(mktDashSubmitted.data.financials.pipeline_value, 75000000);
    assert.equal(mktDashSubmitted.data.draft_applications_count, 0);

    // 12. Approve simulasi final dengan { as_draft: true } -> langsung membuat Draft Pengajuan!
    const approveAsDraftRes = await apiJson(running.base, mkt1.token, "POST", `/api/simulations/${finalizedSim.data.id}/approve`, {
      phone: "081399990000",
      as_draft: true,
      note: "Menunggu KTP pasangan"
    });
    assert.equal(approveAsDraftRes.status, 200);
    assert.equal(approveAsDraftRes.data.is_draft, true);
    assert.equal(approveAsDraftRes.data.pending.type, "draft");
  } finally {
    await running.stop();
    fixture.cleanup();
  }
});
