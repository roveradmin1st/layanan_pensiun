import test from "node:test";
import assert from "node:assert/strict";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";

const password = "Synthetic-Only-For-Tests-2027!";
const reason = "Alasan pengulangan pengajuan uji sintetis";
const roles = ["super_admin", "admin_ops", "admin_branch", "sales_manager", "marketing"];

function prepare(fixture) {
  const now = new Date().toISOString();
  const scope = { branch: "BANDUNG", marketing_id: "marketing", sales_manager_id: "sales_manager", bank_key: "ams2" };
  const users = [...roles, "inactive"].map((id) => ({
    id, role: id === "inactive" ? "marketing" : id, active: id !== "inactive", email: `${id}@test.local`,
    name: `Akun ${id}`, branch: scope.branch, bank_scope: "all_bank", manager_id: id === "marketing" ? "sales_manager" : null,
    auth_version: 1, must_change_password: false, created_at: now
  }));
  const draft = { stage: "upload_dokumen", stage_index: 0, pending: { party: "marketing", type: "draft" } };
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
  // Aplikasi ditolak yang akan di-reopen (rejected + booking_live, dengan dokumen)
  add("rejected-app", {
    ...draft,
    rejected: true,
    reject_reason: "Bank menolak karena dokumen tidak lengkap",
    stage: "ditolak",
    stage_index: 7,
    booking: { date: "2026-12-30", credit_no: "TEST-CREDIT-123" },
    checklist: [
      { key: "kk", filename: "kartu-keluarga.pdf", versions: 1, file_id: "appdoc-rejected-app-kk-v1-abc", uploaded_at: now },
      { key: "ktp", filename: "ktp.pdf", versions: 1, file_id: "appdoc-rejected-app-ktp-v1-xyz", uploaded_at: now }
    ],
    history: [{ id: "h1", action: "created", note: "Dibuat", user_name: "Marketing", role: "marketing", at: now }]
  });
  // Aplikasi ditolak kedua (untuk tes reopen sales_manager)
  add("rejected-app-sm", {
    ...draft,
    rejected: true,
    reject_reason: "Bank menolak karena nomor HP tidak valid",
    stage: "ditolak",
    stage_index: 7,
    booking: { date: "2026-12-29", credit_no: "TEST-CREDIT-456" },
    checklist: [
      { key: "kk", filename: "kartu-keluarga-sm.pdf", versions: 1, file_id: "appdoc-rejected-app-sm-kk-v1-qwe", uploaded_at: now }
    ],
    history: [{ id: "h2", action: "created", note: "Dibuat", user_name: "Marketing", role: "marketing", at: now }]
  });
  // Aplikasi rejected dengan klaim aktif (tidak boleh di-reopen)
  add("rejected-with-claim", { ...draft, rejected: true, stage: "ditolak", stage_index: 7, reject_reason: "Ditolak bank" });
  // Aplikasi normal (bukan rejected)
  add("normal-app", { ...draft, stage: "verifikasi_bank", stage_index: 3 });
  const claims = [{
    ...scope, id: "claim-rejected-with-claim", application_id: "rejected-with-claim", lead_id: "lead-rejected-with-claim",
    status: "SUBMITTED", amount: 5_000_000, created_at: now, paid_at: null, payment_file_id: null
  }];
  const simulations = [];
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
    saveUploadedFile("appdoc-rejected-app-kk-v1-abc", 'kartu-keluarga.pdf', 'application/pdf', Buffer.from('%PDF-1.4 synthetic KK'));
    saveUploadedFile("appdoc-rejected-app-ktp-v1-xyz", 'ktp.pdf', 'application/pdf', Buffer.from('%PDF-1.4 synthetic KTP'));
    saveUploadedFile("appdoc-rejected-app-sm-kk-v1-qwe", 'kartu-keluarga-sm.pdf', 'application/pdf', Buffer.from('%PDF-1.4 synthetic SM KK'));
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

test("HTTP: ulangi pengajuan ditolak menjadi pengajuan baru dengan blob dokumen dan audit trail lengkap", async (t) => {
  const fixture = disposableBackend();
  let server;
  try {
    prepare(fixture);
    server = await startFixture(fixture, "production");
    const [sa, ops, branch, sm, marketing] = await Promise.all(roles.map((role) => session(server.base, role)));
    const detail = (id) => sa(`applications/${id}`);

    await t.test("Aplikasi ditolak bisa di-reopen oleh admin_ops dan sales_manager", async () => {
      const rejected = await detail("rejected-app");
      assert.equal(rejected.can_reopen, true);
      assert.equal(rejected.is_rejected, true);

      // admin_ops ulangi pengajuan
      const reopenBody = {
        action: "reopen_application",
        note: reason,
        confirm_app_no: rejected.app_no,
        expected_state: rejected.correction_state
      };
      const cloned = await ops(`applications/${rejected.id}/action`, "POST", reopenBody);

      assert.ok(cloned.id && cloned.id !== rejected.id);
      assert.notEqual(cloned.app_no, rejected.app_no);
      assert.equal(cloned.stage, "upload_dokumen");
      assert.equal(cloned.stage_index, 0);
      assert.equal(cloned.rejected, false);
      assert.equal(cloned.booking, null);
      assert.equal(cloned.is_draft, false);
      assert.ok(cloned.reopened_from_app_no);
      assert.equal(cloned.reopened_from_app_no, rejected.app_no);
      assert.ok(cloned.history?.some((h) => h.action === "reopened"));
      assert.ok(Array.isArray(cloned.checklist));
      assert.equal(cloned.checklist.length, rejected.checklist.length);

      // Original tetap rejected dan tidak boleh di-reopen lagi
      const original = await detail(rejected.id);
      assert.equal(original.rejected, true);
      assert.equal(original.reopened_to_app_no, cloned.app_no);
      assert.equal(original.can_reopen, false);

      // Lead kembali "proses"
      const lead = await sa(`leads/${cloned.lead_id}`);
      assert.equal(lead.status, "proses");

      // sales_manager juga bisa reopen (role map memperbolehkan marketing & sales_manager)
      const rejectedSm = await detail("rejected-app-sm");
      assert.equal(rejectedSm.can_reopen, true);
      const smCloned = await sm(`applications/${rejectedSm.id}/action`, "POST", {
        ...reopenBody, confirm_app_no: rejectedSm.app_no, expected_state: rejectedSm.correction_state
      });
      assert.ok(smCloned.id && smCloned.id !== rejectedSm.id);
      assert.equal(smCloned.reopened_from_app_no, rejectedSm.app_no);
    });

    await t.test("Non-rejected application tidak bisa di-reopen", async () => {
      const normal = await detail("normal-app");
      assert.equal(normal.can_reopen, false);
      const res = await ops(`applications/${normal.id}/action`, "POST", {
        action: "reopen_application", note: reason,
        confirm_app_no: normal.app_no, expected_state: normal.correction_state
      }, 409);
      assert.equal(res.protection_code, "STALE_STATE");
    });

    await t.test("Aplikasi ditolak dengan klaim aktif tidak bisa di-reopen", async () => {
      const rejected = await detail("rejected-with-claim");
      assert.equal(rejected.can_reopen, false);
      assert.ok(rejected.action_protection_code);
      await ops(`applications/${rejected.id}/action`, "POST", {
        action: "reopen_application", note: reason,
        confirm_app_no: rejected.app_no, expected_state: rejected.correction_state
      }, 409);
    });

    await t.test("Alasan wajib 5–240 karakter dan nomor konfirmasi harus cocok", async () => {
      const rejected = await detail("rejected-app");
      for (const note of [undefined, "x".repeat(241), 123456]) {
        await ops(`applications/${rejected.id}/action`, "POST", {
          action: "reopen_application", note,
          confirm_app_no: rejected.app_no, expected_state: rejected.correction_state
        }, 400);
      }
      for (const invalid of [{ confirm_app_no: "APP-WRONG" }, { confirm_app_no: undefined }]) {
        await ops(`applications/${rejected.id}/action`, "POST", {
          action: "reopen_application", note: reason, ...invalid,
          expected_state: rejected.correction_state
        }, 400);
      }
      await ops(`applications/${rejected.id}/action`, "POST", {
        action: "reopen_application", note: reason,
        confirm_app_no: rejected.app_no, expected_state: undefined
      }, 409);
    });

    await t.test("Audit log mencatat reopen_application dan blob dokumen tersalin ke file_id baru", async () => {
      const rejected = await detail("rejected-app");
      const logs = runFixture(fixture, `
        import { getStore } from './src/db/database.js';
        const store = getStore();
        const logs = store.audit_logs.filter((e) => e.action === 'reopen_application');
        console.log(JSON.stringify(logs.map((l) => ({ entity: l.entity, user_id: l.user_id, detail: l.detail }))));
      `, "production");
      assert.equal(logs.status, 0, logs.stderr);
      const entries = JSON.parse(logs.stdout);
      assert.ok(entries.some((e) => e.entity.includes("APP-202612")));
      assert.ok(entries.some((e) => e.user_id === "admin_ops"));

      // Blob dokumen: cek apakah file_id baru di-checklist clone ada di DB
      const checkClones = runFixture(fixture, `
        import { getStore, getUploadedFile } from './src/db/database.js';
        const store = getStore();
        const clone = store.applications.find((a) => a.reopened_from_app_no === 'APP-202612-1000');
        assert.ok(clone, "Clone tidak ditemukan");
        assert.equal(clone.checklist.length, 2);
        for (const doc of clone.checklist) {
          assert.ok(doc.file_id, \`Doc \${doc.key} tidak punya file_id\`);
          const file = getUploadedFile(doc.file_id);
          assert.ok(file, \`File \${doc.file_id} tidak ada di DB\`);
          assert.equal(doc.status, "diunggah");
        }
        console.log("OK");
      `, "production");
      assert.equal(checkClones.status, 0, checkClones.stderr);
      assert.ok(checkClones.stdout.includes("OK"));
    });
  } finally {
    try { await server?.stop(); } finally { fixture.cleanup(); }
  }
});