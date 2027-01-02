import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  containsHtmlAngleBrackets,
  parseImportFile,
  sanitizeCellValue,
  sanitizePersonOrPlaceName
} from "../src/utils/lead-import-parser.js";
import { DEFAULT_PDP_CONSENT_VERSION } from "../src/routes/public-leads.js";
import { validateState } from "../src/db/state-schema.js";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";

const PASSWORD = "Fixture-only-Password-2026!";
const CSRF_HEADERS = { "X-Requested-With": "XMLHttpRequest" };

function prepareProdState(fixture) {
  const prep = runFixture(
    fixture,
    `
    import { getStore, saveStore, saveUploadedFile } from './src/db/database.js';
    import { hashPassword } from './src/security/passwords.js';

    const store = getStore();
    const pw = await hashPassword(${JSON.stringify(PASSWORD)});
    for (const u of store.users) {
      u.password_hash = pw;
      u.must_change_password = false;
      u.active = true;
    }

    const mkUser = (id, email, name, role, branch, managerId = null) => ({
      id,
      email,
      name,
      role,
      branch,
      bank_scope: "all_bank",
      manager_id: managerId,
      active: true,
      password_hash: pw,
      auth_version: 1,
      must_change_password: false,
      created_at: new Date().toISOString()
    });

    if (!store.users.some((u) => u.role === "super_admin")) {
      store.users.push(mkUser("u-sa-del", "sa.del@test.local", "Super Admin Del", "super_admin", "PUSAT JAKARTA"));
    }
    if (!store.users.some((u) => u.role === "admin_ops")) {
      store.users.push(mkUser("u-ops-del", "ops.del@test.local", "Admin Ops Del", "admin_ops", "PUSAT JAKARTA"));
    }
    if (!store.users.some((u) => u.role === "admin_branch")) {
      store.users.push(mkUser("u-br-del", "br.del@test.local", "Admin Branch Del", "admin_branch", "BANDUNG"));
    }
    if (!store.users.some((u) => u.role === "sales_manager")) {
      store.users.push(mkUser("u-sm-del", "sm.del@test.local", "SM Del", "sales_manager", "BANDUNG"));
    }
    if (!store.users.some((u) => u.role === "marketing")) {
      const sm = store.users.find((u) => u.role === "sales_manager");
      store.users.push(mkUser("u-mkt-del", "mkt.del@test.local", "Marketing Del", "marketing", "BANDUNG", sm?.id || null));
    }

    const now = new Date().toISOString();
    const baseLead = (id, name, phone, status = "baru") => ({
      id,
      name,
      phone,
      mobile_phone: phone,
      telephone: "",
      nopen: "",
      nip: "",
      birth_date: "1960-01-01",
      age: 66,
      pension_salary: 4500000,
      city: "Kota Bandung",
      branch: "BANDUNG",
      source: "Website Landing Page",
      status,
      follow_up_date: "2026-12-31",
      assigned_to: null,
      assigned_name: null,
      sales_manager_id: null,
      sales_manager_name: null,
      notes: "Data uji",
      activities: [],
      documents: [],
      created_at: now,
      updated_at: now
    });

    // 1. Deletable test lead with exclusive BLOB document, draft simulation, and lead_request reference
    const leadDeletable = baseLead("lead-del-ok", "Uji Spam Pentest 1", "081200009001", "baru");
    leadDeletable.documents = [
      { id: "ldoc-del-only-1", category: "KTP", filename: "ktp-spam.pdf", uploaded_at: now, uploaded_by: "Admin" }
    ];
    saveUploadedFile("ldoc-del-only-1", "ktp-spam.pdf", "application/pdf", Buffer.from("%PDF-1.4\\n%test\\n"));

    // 2. Second deletable lead for bulk-delete test
    const leadBulkOk = baseLead("lead-bulk-ok", "Uji Spam Pentest 2", "081200009002", "baru");

    // 3. Protected: has application
    const leadWithApp = baseLead("lead-prot-app", "Nasabah Punya Pengajuan", "081200009003", "baru");
    store.applications.push({
      id: "app-prot-1",
      app_no: "APP-202612-9001",
      lead_id: leadWithApp.id,
      lead_name: leadWithApp.name,
      branch: "BANDUNG",
      bank_key: "ams2",
      bank_name: "AMS2",
      plafond: 50000000,
      tenor: 60,
      stage: "upload_dokumen",
      stage_index: 0,
      rejected: false,
      checklist: [],
      history: [],
      created_at: now,
      updated_at: now
    });

    // 4. Protected: has claim
    const leadWithClaim = baseLead("lead-prot-claim", "Nasabah Punya Klaim", "081200009004", "baru");
    store.claims.push({
      id: "clm-prot-1",
      claim_no: "CLM-202612-9001",
      lead_id: leadWithClaim.id,
      lead_name: leadWithClaim.name,
      branch: "BANDUNG",
      status: "DRAFT",
      amount: 1000000,
      created_at: now,
      updated_at: now
    });

    // 5. Protected: has approved simulation
    const leadWithApprovedSim = baseLead("lead-prot-sim", "Nasabah Simulasi Approved", "081200009005", "baru");
    store.simulations.push({
      id: "sim-prot-approved-1",
      sim_no: "SIM-202612-9001",
      lead_id: leadWithApprovedSim.id,
      lead_name: leadWithApprovedSim.name,
      branch: "BANDUNG",
      bank_key: "ams2",
      status: "approved",
      input: { plafond: 50000000, tenor: 60 },
      result: { net_disbursement: 40000000 },
      created_at: now,
      updated_at: now
    });

    // 6. Protected: status proses & status berhasil
    const leadProses = baseLead("lead-prot-proses", "Nasabah Status Proses", "081200009006", "proses");
    const leadBerhasil = baseLead("lead-prot-berhasil", "Nasabah Status Berhasil", "081200009007", "berhasil");

    // Draft simulation pointing to deletable lead -> must be unlinked (lead_id = null), not deleted
    store.simulations.push({
      id: "sim-draft-unlink-1",
      sim_no: "DRF-202612-9002",
      lead_id: leadDeletable.id,
      lead_name: leadDeletable.name,
      branch: "BANDUNG",
      bank_key: "ams2",
      status: "draft",
      input: { plafond: 10000000, tenor: 24 },
      result: {},
      created_at: now,
      updated_at: now
    });

    // Lead request referencing deletable lead -> allocated_lead_ids must be cleaned, allocated_count preserved
    store.lead_requests.push({
      id: "req-cleanup-1",
      request_no: "REQ-202612-9001",
      requester_id: store.users.find((u) => u.role === "marketing").id,
      branch: "BANDUNG",
      requested_count: 2,
      allocated_count: 2,
      allocated_lead_ids: [leadDeletable.id, leadWithApp.id],
      status: "APPROVED",
      created_at: now
    });

    store.leads.push(
      leadDeletable,
      leadBulkOk,
      leadWithApp,
      leadWithClaim,
      leadWithApprovedSim,
      leadProses,
      leadBerhasil
    );

    // Ensure production_format marker & schemaVersion 2
    store.meta = store.meta || {};
    store.meta.production_format = "lp-production-20261109-v1";
    saveStore();
    console.log(JSON.stringify({
      sa: store.users.find((u) => u.role === "super_admin").email,
      ops: store.users.find((u) => u.role === "admin_ops").email,
      br: store.users.find((u) => u.role === "admin_branch").email,
      sm: store.users.find((u) => u.role === "sales_manager").email,
      mkt: store.users.find((u) => u.role === "marketing").email
    }));
    `,
    "development"
  );
  assert.equal(prep.status, 0, `Fixture prep failed: ${prep.stderr}`);
  return JSON.parse(prep.stdout.trim().split("\n").pop());
}

async function loginAs(base, email) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...CSRF_HEADERS },
    body: JSON.stringify({ email, password: PASSWORD })
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const data = await res.json();
  const rawCookie = res.headers.get("set-cookie") || "";
  const cookie = rawCookie.split(";")[0];
  return { token: data.access_token, cookie, user: data.user };
}

test("BUG-LP-02 Unit: sanitizeCellValue strips control chars & multiline CSV formulas, sanitizePersonOrPlaceName preserves valid Indonesian punctuation", () => {
  // Multiline CSV formula injection neutralization
  assert.equal(
    sanitizeCellValue("Halo\n=cmd|' /C calc'!A0"),
    "Halo\ncmd|' /C calc'!A0"
  );
  assert.equal(
    sanitizeCellValue("Baris 1\r\n  +SUM(A1:A5)\n-1+1\n@exec"),
    "Baris 1\r\nSUM(A1:A5)\n1+1\nexec"
  );
  assert.equal(sanitizeCellValue("|cmd|' /C calc'!A0"), "cmd|' /C calc'!A0");
  // ASCII control characters stripped while preserving newline
  assert.equal(sanitizeCellValue("A\x00B\x07C\nD\x1FE"), "ABC\nDE");

  // HTML angle bracket detection & safe Indonesian pensioner names/cities
  assert.equal(containsHtmlAngleBrackets("<img src=x onerror=alert(1)>"), true);
  assert.equal(containsHtmlAngleBrackets("H. Ahmad Syafi'i, S.Pd. (Purn.)"), false);
  assert.equal(containsHtmlAngleBrackets("Tangerang Selatan / Kab. Bogor"), false);

  assert.equal(
    sanitizePersonOrPlaceName("H. Ahmad Syafi'i, S.Pd. (Purn.)"),
    "H. Ahmad Syafi'i, S.Pd. (Purn.)"
  );
  assert.equal(
    sanitizePersonOrPlaceName("Tangerang Selatan / Kab. Bogor - Barat"),
    "Tangerang Selatan / Kab. Bogor - Barat"
  );
  assert.equal(
    sanitizePersonOrPlaceName("<script>Budi Santoso</script>"),
    "scriptBudi Santoso/script"
  );

  // CSV bulk import strips angle brackets without crashing valid batch
  const csvBuf = Buffer.from(
    "Nama,Nomor HP,Kota\n" +
      "H. Ahmad Syafi'i (Purn.),081234567890,Tangerang Selatan / Kab. Bogor\n" +
      "<b>Nama Kotor</b>,081234567891,Kota <Bandung>\n",
    "utf8"
  );
  const parsed = parseImportFile(csvBuf, "uji.csv");
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, "H. Ahmad Syafi'i (Purn.)");
  assert.equal(parsed.rows[1].name.includes("<"), false);
  assert.equal(parsed.rows[1].name.includes(">"), false);
});

test("FEAT-LP-01, BUG-LP-02 & BUG-LP-03 HTTP E2E (Production Mode): safe lead delete, bulk purge, BLOB cleanup, sanitization & public config", async () => {
  const fixture = disposableBackend();
  const emails = prepareProdState(fixture);
  const srv = await startFixture(fixture, "production");

  try {
    const sa = await loginAs(srv.base, emails.sa);
    const ops = await loginAs(srv.base, emails.ops);
    const br = await loginAs(srv.base, emails.br);
    const sm = await loginAs(srv.base, emails.sm);
    const mkt = await loginAs(srv.base, emails.mkt);

    const authHeaders = (session) => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
      ...CSRF_HEADERS
    });

    // --- BUG-LP-03: GET /api/public/config exposes pdp_consent_version ---
    const cfgRes = await fetch(`${srv.base}/api/public/config`, {
      headers: { "X-LP-Surface": "public-landing" }
    });
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.equal(cfgJson.pdp_consent_version, DEFAULT_PDP_CONSENT_VERSION);
    assert.equal(typeof cfgJson.turnstile_site_key, "string");

    // --- BUG-LP-02: Public lead rejects <img ...> HTML tags (400), accepts Indonesian name intact ---
    const xssPub = await fetch(`${srv.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-LP-Surface": "public-landing" },
      body: JSON.stringify({
        pdp_consent: true,
        name: "<img src=x onerror=alert(1)>",
        phone: "081234560011",
        city: "BANDUNG"
      })
    });
    assert.equal(xssPub.status, 400);

    const validPub = await fetch(`${srv.base}/api/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-LP-Surface": "public-landing" },
      body: JSON.stringify({
        pdp_consent: true,
        name: "H. Ahmad Syafi'i, S.Pd. (Purn.)",
        phone: "081234560012",
        city: "Tangerang Selatan / Kab. Bogor",
        notes: "Halo\n=cmd|' /C calc'!A0 <b>info</b>"
      })
    });
    assert.equal(validPub.status, 200);

    // Internal POST /api/leads & PATCH /api/leads/:id reject < > on name/city and sanitize multiline notes
    const xssCreate = await fetch(`${srv.base}/api/leads`, {
      method: "POST",
      headers: authHeaders(sa),
      body: JSON.stringify({
        name: "<b>Bad Name</b>",
        phone: "081234560013",
        city: "BANDUNG"
      })
    });
    assert.equal(xssCreate.status, 400);

    const cleanCreate = await fetch(`${srv.base}/api/leads`, {
      method: "POST",
      headers: authHeaders(sa),
      body: JSON.stringify({
        name: "Hj. Siti Ma'ruf, M.Pd. (Alm.)",
        phone: "081234560014",
        city: "Kab. Bandung / Cimahi",
        notes: "Catatan\n=SUM(1,2) <script>x</script>"
      })
    });
    assert.equal(cleanCreate.status, 200);
    const createdLead = await cleanCreate.json();
    assert.equal(createdLead.name, "Hj. Siti Ma'ruf, M.Pd. (Alm.)");
    assert.equal(createdLead.city, "Kab. Bandung / Cimahi");
    assert.equal(createdLead.notes.includes("\n="), false);
    assert.equal(/[<>]/.test(createdLead.notes), false);

    const xssPatch = await fetch(`${srv.base}/api/leads/${createdLead.id}`, {
      method: "PATCH",
      headers: authHeaders(sa),
      body: JSON.stringify({ name: "Test <svg/onload=1>" })
    });
    assert.equal(xssPatch.status, 400);

    const patchNotes = await fetch(`${srv.base}/api/leads/${createdLead.id}`, {
      method: "PATCH",
      headers: authHeaders(sa),
      body: JSON.stringify({ notes: "Halo\n=cmd|' /C calc'!A0" })
    });
    assert.equal(patchNotes.status, 200);
    const patchedLead = await patchNotes.json();
    assert.equal(patchedLead.notes, "Halo\ncmd|' /C calc'!A0");

    // --- FEAT-LP-01: RBAC — marketing, sales_manager, admin_branch MUST get 403 ---
    for (const [label, sess] of [
      ["marketing", mkt],
      ["sales_manager", sm],
      ["admin_branch", br]
    ]) {
      const rSingle = await fetch(`${srv.base}/api/leads/lead-del-ok`, {
        method: "DELETE",
        headers: authHeaders(sess),
        body: JSON.stringify({ reason: "Coba hapus tanpa hak akses" })
      });
      assert.equal(rSingle.status, 403, `${label} must be denied DELETE /api/leads/:id`);

      const rBulk = await fetch(`${srv.base}/api/leads/bulk-delete`, {
        method: "POST",
        headers: authHeaders(sess),
        body: JSON.stringify({ lead_ids: ["lead-del-ok"], reason: "Coba bulk hapus tanpa hak akses" })
      });
      assert.equal(rBulk.status, 403, `${label} must be denied POST /api/leads/bulk-delete`);
    }

    // --- FEAT-LP-01: Missing / too-short reason (<5 chars) -> 400 ---
    const shortReason = await fetch(`${srv.base}/api/leads/lead-del-ok`, {
      method: "DELETE",
      headers: authHeaders(sa),
      body: JSON.stringify({ reason: "uji" })
    });
    assert.equal(shortReason.status, 400);

    const shortBulkReason = await fetch(`${srv.base}/api/leads/bulk-delete`, {
      method: "POST",
      headers: authHeaders(ops),
      body: JSON.stringify({ lead_ids: ["lead-del-ok"], reason: "1234" })
    });
    assert.equal(shortBulkReason.status, 400);

    // --- FEAT-LP-01: GET /api/leads returns protection flags for central admin ---
    const listRes = await fetch(`${srv.base}/api/leads?page_size=50`, {
      headers: authHeaders(sa)
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    const rowOk = listJson.items.find((l) => l.id === "lead-del-ok");
    const rowProtApp = listJson.items.find((l) => l.id === "lead-prot-app");
    assert.equal(rowOk?.can_delete, true);
    assert.equal(rowProtApp?.can_delete, false);
    assert.equal(rowProtApp?.delete_protection_code, "HAS_APPLICATION");

    // --- FEAT-LP-01: Protected leads MUST return 409 LEAD_PROTECTED ---
    for (const protId of [
      "lead-prot-app",
      "lead-prot-claim",
      "lead-prot-sim",
      "lead-prot-proses",
      "lead-prot-berhasil"
    ]) {
      const rProt = await fetch(`${srv.base}/api/leads/${protId}`, {
        method: "DELETE",
        headers: authHeaders(sa),
        body: JSON.stringify({ reason: "Uji proteksi relasi lead produksi" })
      });
      assert.equal(rProt.status, 409, `${protId} must be rejected with HTTP 409`);
      const pJson = await rProt.json();
      assert.equal(pJson.error_code, "LEAD_PROTECTED");
    }

    // --- FEAT-LP-01: Delete safe lead with BLOB, draft sim & lead_request ref ---
    const delRes = await fetch(`${srv.base}/api/leads/lead-del-ok`, {
      method: "DELETE",
      headers: authHeaders(sa),
      body: JSON.stringify({ reason: "Pembersihan data uji keamanan / pentest" })
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.ok, true);
    assert.equal(delJson.deleted_id, "lead-del-ok");
    assert.equal(delJson.deleted_files_count, 1);
    assert.equal(delJson.unlinked_simulations_count, 1);

    // --- FEAT-LP-01: Bulk delete mixed batch (1 safe + 1 protected) ---
    const bulkRes = await fetch(`${srv.base}/api/leads/bulk-delete`, {
      method: "POST",
      headers: authHeaders(ops),
      body: JSON.stringify({
        lead_ids: ["lead-bulk-ok", "lead-prot-app", "lead-prot-proses"],
        reason: "Pembersihan massal data spam uji"
      })
    });
    assert.equal(bulkRes.status, 200);
    const bulkJson = await bulkRes.json();
    assert.equal(bulkJson.deleted_count, 1);
    assert.deepEqual(bulkJson.deleted_ids, ["lead-bulk-ok"]);
    assert.equal(bulkJson.skipped_protected.length, 2);

    // Bulk delete all-protected batch -> 409 LEAD_PROTECTED
    const bulkAllProt = await fetch(`${srv.base}/api/leads/bulk-delete`, {
      method: "POST",
      headers: authHeaders(sa),
      body: JSON.stringify({
        lead_ids: ["lead-prot-app", "lead-prot-berhasil"],
        reason: "Coba hapus batch terproteksi penuh"
      })
    });
    assert.equal(bulkAllProt.status, 409);

    // --- Direct SQLite & Production Schema Integrity Verification ---
    const db = new DatabaseSync(fixture.database, { readOnly: true });
    try {
      const stateRow = db.prepare("SELECT payload FROM kv_store WHERE collection = 'enterprise_state'").get();
      const state = JSON.parse(stateRow.payload);

      // Must pass strict production schema validation
      validateState(state, { production: true });

      // Deleted leads removed; protected leads intact
      assert.equal(state.leads.some((l) => l.id === "lead-del-ok"), false);
      assert.equal(state.leads.some((l) => l.id === "lead-bulk-ok"), false);
      assert.equal(state.leads.some((l) => l.id === "lead-prot-app"), true);
      assert.equal(state.leads.some((l) => l.id === "lead-prot-claim"), true);
      assert.equal(state.leads.some((l) => l.id === "lead-prot-sim"), true);
      assert.equal(state.leads.some((l) => l.id === "lead-prot-proses"), true);
      assert.equal(state.leads.some((l) => l.id === "lead-prot-berhasil"), true);

      // Valid public lead stored with intact Indonesian punctuation & sanitized notes
      const savedPubLead = state.leads.find((l) => l.phone === "081234560012");
      assert.equal(savedPubLead?.name, "H. Ahmad Syafi'i, S.Pd. (Purn.)");
      assert.equal(savedPubLead?.city, "Tangerang Selatan / Kab. Bogor");
      assert.equal(/[<>]/.test(savedPubLead?.notes || ""), false);
      assert.equal((savedPubLead?.notes || "").includes("\n="), false);

      // Draft simulation preserved with lead_id = null
      const unlinkedSim = state.simulations.find((s) => s.id === "sim-draft-unlink-1");
      assert.ok(unlinkedSim, "Draft simulation must be preserved");
      assert.equal(unlinkedSim.lead_id, null);

      // lead_request allocated_lead_ids cleaned while allocated_count preserved
      const reqCleanup = state.lead_requests.find((r) => r.id === "req-cleanup-1");
      assert.deepEqual(reqCleanup.allocated_lead_ids, ["lead-prot-app"]);
      assert.equal(reqCleanup.allocated_count, 2);

      // Exclusive BLOB removed from uploaded_files table
      const blobRow = db.prepare("SELECT id FROM uploaded_files WHERE id = ?").get("ldoc-del-only-1");
      assert.equal(blobRow, undefined, "Exclusive lead BLOB must be removed from uploaded_files");

      // Audit logs recorded for single delete & bulk delete
      assert.ok(
        state.audit_logs.some((a) => a.action === "delete_lead" && a.entity === "lead-del-ok"),
        "delete_lead audit log must be recorded"
      );
      assert.ok(
        state.audit_logs.some((a) => a.action === "bulk_delete_leads"),
        "bulk_delete_leads audit log must be recorded"
      );
    } finally {
      db.close();
    }
  } finally {
    await srv.stop();
    fixture.cleanup();
  }
});
