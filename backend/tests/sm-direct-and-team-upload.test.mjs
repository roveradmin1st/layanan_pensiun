import test from "node:test";
import assert from "node:assert/strict";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";

const PASSWORD = "Fixture-SM-Upload-2026!";
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x25, 0x45, 0x4f, 0x46]);
const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9
]);

test("Sales Manager Two-Track Ownership & Document Upload E2E Suite (Direct SM & Team Backup)", { timeout: 90000 }, async (t) => {
  const fixture = disposableBackend();
  let running;
  try {
    const setup = runFixture(
      fixture,
      `import { getStore, saveStore, db, DOC_TEMPLATE } from "./src/db/database.js";
import { hashPassword } from "./src/security/passwords.js";

const state = getStore();
const encoded = await hashPassword(${JSON.stringify(PASSWORD)});
const mkUser = (id, name, role, extra = {}) => ({
  id,
  name,
  email: id + "@example.test",
  role,
  branch: "MEDAN",
  bank_scope: "all_bank",
  active: true,
  password_hash: encoded,
  auth_version: 1,
  must_change_password: false,
  ...extra
});

state.users = [
  mkUser("super", "Super Admin Pusat", "super_admin", { branch: "PUSAT JAKARTA" }),
  mkUser("ops", "Admin Operasional Pusat", "admin_ops", { branch: "PUSAT JAKARTA" }),
  mkUser("branch-medan", "Admin Cabang Medan", "admin_branch"),
  mkUser("sm-solo", "SM Mandiri Tanpa Tim", "sales_manager"),
  mkUser("sm-team", "SM Pembina Tim", "sales_manager"),
  mkUser("sm-other", "SM Lain Medan", "sales_manager"),
  mkUser("mkt-1", "Marketing Satu", "marketing", { manager_id: "sm-team", manager_name: "SM Pembina Tim" }),
  mkUser("mkt-other", "Marketing Tim Lain", "marketing", { manager_id: "sm-other", manager_name: "SM Lain Medan" })
];

for (const key of ["leads", "lead_requests", "applications", "simulations", "claims", "imports", "audit_logs", "parameter_proposals"]) {
  state[key] = [];
}

const now = new Date().toISOString();
// Legacy stuck application in production DB: no owner_type, marketing_id polluted with SM ID
state.applications = [
  {
    id: "app-legacy-sm",
    app_no: "APP-LEGACY-SM01",
    sim_id: "sim-legacy-sm",
    lead_id: "lead-legacy-sm",
    lead_name: "NASABAH LAMA MACET SM",
    marketing_id: "sm-solo",
    marketing_name: "SM Mandiri Tanpa Tim",
    sales_manager_id: "sm-solo",
    sales_manager_name: "SM Mandiri Tanpa Tim",
    branch: "MEDAN",
    bank_key: "ams2",
    bank_name: "KSP AMS2",
    debtor_type: "Pensiun Sendiri",
    dapem: "TASPEN",
    plafond: 80000000,
    tenor: 60,
    stage: "upload_dokumen",
    stage_index: 0,
    stages: [
      { key: "upload_dokumen", label: "Upload Dokumen" },
      { key: "pengajuan_bank", label: "Pengajuan ke Bank" },
      { key: "verifikasi_bank", label: "Verifikasi Bank" },
      { key: "approval_bank", label: "Approval Bank" },
      { key: "penjadwalan_akad", label: "Penjadwalan Akad" },
      { key: "akad_nasabah", label: "Akad Nasabah" },
      { key: "booking_live", label: "Booking/Live" },
      { key: "ditolak", label: "Ditolak Bank" }
    ],
    stage_data: { upload_dokumen: { by_name: "SM Mandiri Tanpa Tim", at: now } },
    pending: { party: "marketing", type: "upload_dokumen", note: "Unggah 8 dokumen wajib" },
    rejected: false,
    reject_reason: null,
    booking: null,
    checklist: DOC_TEMPLATE.map((d) => ({ ...d, status: null, filename: null, uploaded_at: null, versions: 0, note: "" })),
    history: [],
    created_at: now
  }
];

saveStore();
db.close();`
    );
    assert.equal(setup.status, 0, setup.stderr);

    running = await startFixture(fixture, "production");

    const call = async (method, route, body, token) => {
      const headers = { "X-Requested-With": "XMLHttpRequest" };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
      const response = await fetch(running.base + route, {
        method,
        headers,
        body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined
      });
      const data = response.headers.get("content-type")?.includes("json")
        ? await response.json()
        : Buffer.from(await response.arrayBuffer());
      return { status: response.status, headers: response.headers, data };
    };

    const login = async (id) => {
      const res = await call("POST", "/api/auth/login", { email: `${id}@example.test`, password: PASSWORD });
      assert.equal(res.status, 200, res.data?.detail);
      return res.data.access_token;
    };

    const opsToken = await login("ops");
    const smSoloToken = await login("sm-solo");
    const smTeamToken = await login("sm-team");
    const smOtherToken = await login("sm-other");
    const mkt1Token = await login("mkt-1");

    const simPayload = (name) => ({
      bank_key: "ams2",
      name,
      birth_date: "1964-04-10",
      salary: 4800000,
      plafond: 75000000,
      tenor: 60,
      category: "Pensiun Sendiri",
      dapem: "TASPEN"
    });

    await t.test("1. Jalur 1 (Milik SM): SM tanpa marketing mengajukan sendiri -> upload berkas -> revisi -> booking_live -> klaim mandiri", async () => {
      // SM Solo creates simulation & approves without any marketing
      const simRes = await call("POST", "/api/simulations", simPayload("H. SULAIMAN MANDIRI SM"), smSoloToken);
      assert.equal(simRes.status, 200, simRes.data?.detail);
      assert.equal(simRes.data.marketing_id, null);
      assert.equal(simRes.data.sales_manager_id, "sm-solo");

      const appRes = await call("POST", `/api/simulations/${simRes.data.id}/approve`, { phone: "081234560001" }, smSoloToken);
      assert.equal(appRes.status, 200, appRes.data?.detail);
      const app = appRes.data;
      assert.equal(app.owner_type, "sales_manager", "Pengajuan langsung oleh SM wajib berstatus owner_type = sales_manager");
      assert.equal(app.marketing_id, null, "marketing_id harus bersih (null) saat belum ada marketing");
      assert.equal(app.marketing_name, "");
      assert.equal(app.sales_manager_id, "sm-solo");
      assert.equal(app.pending?.party, "sales_manager");

      // Auto-created lead belongs to SM directly without polluting assigned_to
      const leadRes = await call("GET", `/api/leads/${app.lead_id}`, null, smSoloToken);
      assert.equal(leadRes.status, 200);
      assert.equal(leadRes.data.assigned_to, null);
      assert.equal(leadRes.data.sales_manager_id, "sm-solo");

      // Search query on /api/applications does not crash on empty marketing_name
      const searchRes = await call("GET", "/api/applications?q=SULAIMAN", null, smSoloToken);
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.data.total, 1);
      assert.equal(searchRes.data.items[0].owner_type, "sales_manager");

      // Isolation: other SM and Marketing cannot view or upload to SM Solo's application
      assert.equal((await call("GET", `/api/applications/${app.id}`, null, smOtherToken)).status, 403);
      assert.equal((await call("GET", `/api/applications/${app.id}`, null, mkt1Token)).status, 403);
      const crossFd = new FormData();
      crossFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "hack.pdf");
      assert.equal((await call("POST", `/api/applications/${app.id}/documents/ktp_pemohon`, crossFd, smOtherToken)).status, 403);

      // SM Solo uploads all 8 checklist documents (mixing PDF and JPG)
      const uploadedMeta = {};
      for (let i = 0; i < app.checklist.length; i++) {
        const doc = app.checklist[i];
        const fd = new FormData();
        const isImg = i === 0;
        fd.append(
          "file",
          new Blob([isImg ? JPEG_BYTES : PDF_BYTES], { type: isImg ? "image/jpeg" : "application/pdf" }),
          isImg ? `${doc.key}.jpg` : `${doc.key}.pdf`
        );
        const up = await call("POST", `/api/applications/${app.id}/documents/${doc.key}`, fd, smSoloToken);
        assert.equal(up.status, 200, `SM wajib berhasil mengunggah ${doc.key}: ${up.data?.detail}`);
        uploadedMeta[doc.key] = up.data;
      }

      // SM Solo submits documents for Admin Ops inspection
      const submitRes = await call("POST", `/api/applications/${app.id}/action`, { action: "submit", note: "Berkas lengkap dari SM" }, smSoloToken);
      assert.equal(submitRes.status, 200, submitRes.data?.detail);
      assert.equal(submitRes.data.pending?.party, "admin_ops");
      assert.equal(submitRes.data.pending?.type, "pemeriksaan");

      // Segregation of duties: SM Solo STILL CANNOT review documents or forward to bank
      assert.equal(
        (await call("POST", `/api/applications/${app.id}/documents/kk/review`, { status: "diterima", expected_version: 1, expected_sha256: uploadedMeta.kk.sha256 }, smSoloToken)).status,
        403
      );
      assert.equal(
        (await call("POST", `/api/applications/${app.id}/action`, { action: "forward", ref_no: "REF-ILLEGAL" }, smSoloToken)).status,
        403
      );

      // Admin Ops rejects 1 document -> pending.party MUST route back to sales_manager (not marketing!)
      const rejectDoc = await call(
        "POST",
        `/api/applications/${app.id}/documents/kk/review`,
        { status: "ditolak", note: "Foto KK buram, mohon unggah ulang", expected_version: uploadedMeta.kk.versions, expected_sha256: uploadedMeta.kk.sha256 },
        opsToken
      );
      assert.equal(rejectDoc.status, 200);
      const afterReject = (await call("GET", `/api/applications/${app.id}`, null, smSoloToken)).data;
      assert.equal(afterReject.pending?.party, "sales_manager", "Revisi berkas milik SM wajib dikembalikan ke party sales_manager");
      assert.equal(afterReject.pending?.type, "revisi");

      // SM Solo re-uploads KK (v2) and re-submits
      const revFd = new FormData();
      revFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "kk_revisi.pdf");
      const reUp = await call("POST", `/api/applications/${app.id}/documents/kk`, revFd, smSoloToken);
      assert.equal(reUp.status, 200);
      assert.equal(reUp.data.versions, 2);
      uploadedMeta.kk = reUp.data;

      const reSubmit = await call("POST", `/api/applications/${app.id}/action`, { action: "submit" }, smSoloToken);
      assert.equal(reSubmit.status, 200);

      // Admin Ops accepts all 8 documents and forwards to bank
      for (const doc of app.checklist) {
        const meta = uploadedMeta[doc.key];
        const acc = await call(
          "POST",
          `/api/applications/${app.id}/documents/${doc.key}/review`,
          { status: "diterima", expected_version: meta.versions, expected_sha256: meta.sha256 },
          opsToken
        );
        assert.equal(acc.status, 200);
      }

      const fwd = await call("POST", `/api/applications/${app.id}/action`, { action: "forward", ref_no: "REF-SM-001" }, opsToken);
      assert.equal(fwd.status, 200);
      assert.equal(fwd.data.stage, "verifikasi_bank");

      // Stage lock: once in bank stage without revision, SM Solo cannot overwrite documents
      const lateFd = new FormData();
      lateFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "late.pdf");
      assert.equal((await call("POST", `/api/applications/${app.id}/documents/kk`, lateFd, smSoloToken)).status, 403);

      // Admin Ops advances through bank stages to booking_live
      for (let step = 0; step < 3; step++) {
        assert.equal((await call("POST", `/api/applications/${app.id}/action`, { action: "advance" }, opsToken)).status, 200);
      }
      const bookRes = await call(
        "POST",
        `/api/applications/${app.id}/action`,
        { action: "advance", booking_date: "2026-12-03", credit_no: "CRD-SM-SOLO-01" },
        opsToken
      );
      assert.equal(bookRes.status, 200);
      assert.equal(bookRes.data.stage, "booking_live");

      // Incentive Claim: SM Solo sees own booking_live app in eligible list, creates & submits claim
      const eligible = await call("GET", "/api/claims/eligible", null, smSoloToken);
      assert.equal(eligible.status, 200);
      assert.deepEqual(eligible.data.map((a) => a.id), [app.id]);

      const clmFd = new FormData();
      clmFd.append("application_id", app.id);
      clmFd.append("credit_no", "CRD-SM-SOLO-01");
      clmFd.append("notes", "Klaim pengajuan mandiri SM");
      clmFd.append("file", new Blob([JPEG_BYTES], { type: "image/jpeg" }), "akad_sm.jpg");
      const clmCreate = await call("POST", "/api/claims", clmFd, smSoloToken);
      assert.equal(clmCreate.status, 200, clmCreate.data?.detail);
      assert.equal(clmCreate.data.owner_type, "sales_manager");
      assert.equal(clmCreate.data.marketing_id, null);
      assert.equal(clmCreate.data.sales_manager_id, "sm-solo");

      // SM Solo can replace booking proof & submit own DRAFT claim, but CANNOT approve/set_amount/pay
      const clmProofFd = new FormData();
      clmProofFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "akad_sm_v2.pdf");
      assert.equal((await call("POST", `/api/claims/${clmCreate.data.id}/proof`, clmProofFd, smSoloToken)).status, 200);

      const clmSubmit = await call("POST", `/api/claims/${clmCreate.data.id}/action`, { action: "submit" }, smSoloToken);
      assert.equal(clmSubmit.status, 200);
      assert.equal(clmSubmit.data.status, "SUBMITTED");

      assert.equal(
        (await call("POST", `/api/claims/${clmCreate.data.id}/action`, { action: "approve" }, smSoloToken)).status,
        403,
        "SM dilarang menyetujui klaimnya sendiri (Dual Control)"
      );

      // Search claims does not crash on empty marketing_name
      const searchClm = await call("GET", "/api/claims?q=SULAIMAN", null, smSoloToken);
      assert.equal(searchClm.status, 200);
      assert.equal(searchClm.data.total, 1);

      // Admin Ops approves & pays SM Solo's claim -> Dashboard reflects achievement
      assert.equal((await call("POST", `/api/claims/${clmCreate.data.id}/action`, { action: "approve", amount: 1500000 }, opsToken)).status, 200);
      const payFd = new FormData();
      payFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "bukti_tf.pdf");
      assert.equal((await call("POST", `/api/claims/${clmCreate.data.id}/pay`, payFd, opsToken)).status, 200);

      const dash = (await call("GET", "/api/dashboard", null, smSoloToken)).data;
      assert.equal(dash.financials.total_booking_volume, 75000000);
      assert.equal(dash.financials.total_paid_incentives, 1500000);
      assert.equal(dash.team_summary.direct_sm_booking_count, 1);
      assert.equal(dash.team_summary.direct_sm_booking_volume, 75000000);
    });

    await t.test("2. Jalur 2 (Bantu Tim Marketing): SM membantu upload & submit berkas anggota tim, namun data & klaim tetap milik Marketing", async () => {
      // Marketing mkt-1 creates simulation & approves
      const simRes = await call("POST", "/api/simulations", simPayload("HJ. NURHAYATI TIM MKT1"), mkt1Token);
      assert.equal(simRes.status, 200);
      const appRes = await call("POST", `/api/simulations/${simRes.data.id}/approve`, { phone: "081234560002" }, mkt1Token);
      assert.equal(appRes.status, 200);
      const app = appRes.data;
      assert.equal(app.owner_type, "marketing");
      assert.equal(app.marketing_id, "mkt-1");
      assert.equal(app.sales_manager_id, "sm-team");

      // Marketing uploads first 4 docs, SM Pembina Tim helps upload remaining 4 docs
      const uploadedMeta = {};
      for (let i = 0; i < app.checklist.length; i++) {
        const doc = app.checklist[i];
        const actorToken = i < 4 ? mkt1Token : smTeamToken;
        const fd = new FormData();
        fd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), `${doc.key}.pdf`);
        const up = await call("POST", `/api/applications/${app.id}/documents/${doc.key}`, fd, actorToken);
        assert.equal(up.status, 200);
        uploadedMeta[doc.key] = up.data;
      }

      // SM Pembina Tim helps click "Ajukan untuk Pemeriksaan"
      const smSubmit = await call("POST", `/api/applications/${app.id}/action`, { action: "submit", note: "Dibantu submit oleh SM" }, smTeamToken);
      assert.equal(smSubmit.status, 200);
      assert.equal(smSubmit.data.owner_type, "marketing", "Kepemilikan berkas tidak boleh berubah menjadi milik SM");
      assert.equal(smSubmit.data.marketing_id, "mkt-1");
      assert.ok(
        smSubmit.data.history.some((h) => h.action === "upload_dokumen" && h.role === "sales_manager" && h.note.includes("dibantu Sales Manager")),
        "Riwayat wajib mencatat jejak bantuan upload oleh Sales Manager"
      );

      // Admin Ops accepts all docs & moves to booking_live
      for (const doc of app.checklist) {
        const meta = uploadedMeta[doc.key];
        assert.equal(
          (await call("POST", `/api/applications/${app.id}/documents/${doc.key}/review`, { status: "diterima", expected_version: meta.versions, expected_sha256: meta.sha256 }, opsToken)).status,
          200
        );
      }
      assert.equal((await call("POST", `/api/applications/${app.id}/action`, { action: "forward", ref_no: "REF-MKT-001" }, opsToken)).status, 200);
      for (let step = 0; step < 3; step++) {
        assert.equal((await call("POST", `/api/applications/${app.id}/action`, { action: "advance" }, opsToken)).status, 200);
      }
      assert.equal(
        (await call("POST", `/api/applications/${app.id}/action`, { action: "advance", booking_date: "2026-12-03", credit_no: "CRD-MKT1-01" }, opsToken)).status,
        200
      );

      // Because the application belongs to Marketing mkt-1:
      // - SM Team's /api/claims/eligible is empty (cannot claim team member's incentive)
      // - SM Team attempting POST /api/claims on mkt-1's application gets 403
      const smEligible = await call("GET", "/api/claims/eligible", null, smTeamToken);
      assert.equal(smEligible.status, 200);
      assert.equal(smEligible.data.length, 0, "Pengajuan milik tim marketing tidak masuk daftar klaim pribadi SM");

      const smClaimAttempt = new FormData();
      smClaimAttempt.append("application_id", app.id);
      smClaimAttempt.append("credit_no", "CRD-MKT1-01");
      assert.equal((await call("POST", "/api/claims", smClaimAttempt, smTeamToken)).status, 403);

      // Marketing mkt-1 claims own incentive -> 200 OK; SM Team can view read-only but cannot submit/edit proof
      const mktClaimFd = new FormData();
      mktClaimFd.append("application_id", app.id);
      mktClaimFd.append("credit_no", "CRD-MKT1-01");
      mktClaimFd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), "akad_mkt1.pdf");
      const mktClaim = await call("POST", "/api/claims", mktClaimFd, mkt1Token);
      assert.equal(mktClaim.status, 200);
      assert.equal(mktClaim.data.owner_type, "marketing");
      assert.equal(mktClaim.data.marketing_id, "mkt-1");

      assert.equal((await call("GET", `/api/claims/${mktClaim.data.id}`, null, smTeamToken)).status, 200);
      assert.equal((await call("POST", `/api/claims/${mktClaim.data.id}/action`, { action: "submit" }, smTeamToken)).status, 403);
    });

    await t.test("3. Kompatibilitas Data Lama Produksi: Pengajuan lama dengan marketing_id === sm.id otomatis dikenali sebagai Milik SM & dapat diupload", async () => {
      const getLegacy = await call("GET", "/api/applications/app-legacy-sm", null, smSoloToken);
      assert.equal(getLegacy.status, 200);
      assert.equal(getLegacy.data.owner_type, "sales_manager");
      assert.equal(getLegacy.data.pending?.party, "sales_manager");

      for (const doc of getLegacy.data.checklist) {
        const fd = new FormData();
        fd.append("file", new Blob([PDF_BYTES], { type: "application/pdf" }), `${doc.key}.pdf`);
        const up = await call("POST", `/api/applications/app-legacy-sm/documents/${doc.key}`, fd, smSoloToken);
        assert.equal(up.status, 200);
      }

      const subLegacy = await call("POST", "/api/applications/app-legacy-sm/action", { action: "submit" }, smSoloToken);
      assert.equal(subLegacy.status, 200);
      assert.equal(subLegacy.data.pending?.party, "admin_ops");
    });
  } finally {
    if (running) await running.stop();
    fixture.cleanup();
  }
});
