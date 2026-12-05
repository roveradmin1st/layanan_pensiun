import test from "node:test";
import assert from "node:assert/strict";
import { disposableBackend, runFixture, startFixture } from "./helpers/disposable.mjs";
import {
  parseImportFile,
  parseLeadContacts,
  resolveLeadContacts
} from "../src/utils/lead-import-parser.js";
import {
  formatCanonicalCity,
  doCitiesMatch,
  inferCityFromLeadContext
} from "../src/config/branches.js";

const PASSWORD = "Fixture-Autodist-2026!";

test("Unit: Kontak Ganda (HP & Telepon), Kompatibilitas Legacy, dan Inferensi Kota Tanpa Bug Kota Bandung", () => {
  // 1. Hanya Nomor HP
  const cMobileOnly = parseLeadContacts({ rawMobile: "0813-7650-4596", rawTelephone: "" });
  assert.equal(cMobileOnly.mobile_phone, "081376504596");
  assert.equal(cMobileOnly.telephone, "");
  assert.equal(cMobileOnly.phone, "081376504596");

  // 2. Hanya Nomor Telepon Rumah/Kantor
  const cTelOnly = parseLeadContacts({ rawMobile: "", rawTelephone: "(061) 456-7890" });
  assert.equal(cTelOnly.mobile_phone, "");
  assert.equal(cTelOnly.telephone, "0614567890");
  assert.equal(cTelOnly.phone, "0614567890");

  // 3. Keduanya diisi terpisah
  const cBoth = parseLeadContacts({ rawMobile: "+62 812 3456 7890", rawTelephone: "0622-21456" });
  assert.equal(cBoth.mobile_phone, "081234567890");
  assert.equal(cBoth.telephone, "062221456");
  assert.equal(cBoth.phone, "081234567890");

  // 4. Satu sel gabungan berisi Telepon + HP sekaligus
  const cCombined = parseLeadContacts({ rawPhone: "0622-21456 / 081376504596" });
  assert.equal(cCombined.mobile_phone, "081376504596");
  assert.equal(cCombined.telephone, "062221456");

  // 5. Nomor kembar di dua kolom disatukan (hanya tampil satu)
  const cDup = parseLeadContacts({ rawMobile: "081370191947", rawTelephone: "6281370191947" });
  assert.equal(cDup.mobile_phone, "081370191947");
  assert.equal(cDup.telephone, "");

  // 6. Data legacy di DB produksi tanpa mobile_phone/telephone
  assert.deepEqual(resolveLeadContacts({ phone: "081299998888" }), {
    mobile_phone: "081299998888",
    telephone: "",
    phone: "081299998888"
  });
  assert.deepEqual(resolveLeadContacts({ phone: "0215551234" }), {
    mobile_phone: "",
    telephone: "0215551234",
    phone: "0215551234"
  });

  // 7. Inferensi kota tanpa memalsukan "Kota Bandung" + pembersihan artefak lama
  assert.equal(inferCityFromLeadContext("", "KCP INDRAPURA", ""), "Indrapura");
  assert.equal(inferCityFromLeadContext("", "", "Kemenag Simalungun"), "Simalungun");
  assert.equal(inferCityFromLeadContext("", "UNKNOWN OUTLET", ""), "");
  assert.equal(formatCanonicalCity("Kota Bandung", "PEMATANGSIANTAR"), "");
  assert.equal(formatCanonicalCity("Kota Bandung", "BANDUNG"), "Bandung");
  assert.equal(doCitiesMatch("Kab. Simalungun", "Simalungun", "PEMATANGSIANTAR"), true);

  // 8. CSV 2 Kolom Kontak & Tanpa Kolom Kota
  const csv = [
    "Nama Nasabah,Nomor HP,Telepon,Nama Outlet,Gaji Pensiun,NOPEN",
    "BAPAK DUA KONTAK,081311112222,0617778888,KCP INDRAPURA,4800000,19600101001",
    "IBU TELEPON SAJA,,0622334455,Kemenag Simalungun,4200000,19610202002"
  ].join("\n");
  const parsed = parseImportFile(Buffer.from(csv, "utf8"), "uji_kontak_ganda.csv");
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].mobile_phone, "081311112222");
  assert.equal(parsed.rows[0].telephone, "0617778888");
  assert.equal(parsed.rows[0].city, "Indrapura");
  assert.equal(parsed.rows[1].mobile_phone, "");
  assert.equal(parsed.rows[1].telephone, "0622334455");
  assert.equal(parsed.rows[1].phone, "0622334455");
  assert.equal(parsed.rows[1].city, "Simalungun");
});

test("E2E Production: Pilih Database per Kota, Kontak 2 Tampilan, Recall Aman & Auto-Distribute Produktif", { timeout: 90000 }, async () => {
  const fixture = disposableBackend();
  let running;
  try {
    const setup = runFixture(
      fixture,
      `import { getStore, saveStore, db, DOC_TEMPLATE } from "./src/db/database.js";
import { hashPassword } from "./src/security/passwords.js";

const state = getStore();
const encoded = await hashPassword(${JSON.stringify(PASSWORD)});
const mkUser = (id, name, role, branch, extra = {}) => ({
  id,
  name,
  email: id + "@example.test",
  role,
  branch,
  bank_scope: "all_bank",
  active: true,
  password_hash: encoded,
  auth_version: 1,
  must_change_password: false,
  ...extra
});

state.users = [
  mkUser("super", "Super Admin Pusat", "super_admin", "PUSAT JAKARTA"),
  mkUser("ops", "Admin Operasional Pusat", "admin_ops", "PUSAT JAKARTA"),
  mkUser("sm-1", "SM Produktif Siantar", "sales_manager", "PEMATANGSIANTAR"),
  mkUser("sm-2", "SM Kedua Siantar", "sales_manager", "PEMATANGSIANTAR"),
  mkUser("mkt-hoarder", "Marketing Kurang Produktif", "marketing", "PEMATANGSIANTAR", {
    manager_id: "sm-2",
    manager_name: "SM Kedua Siantar"
  }),
  mkUser("mkt-tebing", "Marketing Produktif Tebing", "marketing", "PEMATANGSIANTAR", {
    manager_id: "sm-1",
    manager_name: "SM Produktif Siantar",
    domicile_city: "Tebing Tinggi"
  }),
  mkUser("mkt-starter", "Marketing Baru Simalungun", "marketing", "PEMATANGSIANTAR", {
    manager_id: "sm-1",
    manager_name: "SM Produktif Siantar"
  }),
  mkUser("mkt-bsi", "Marketing Khusus BSI", "marketing", "PEMATANGSIANTAR", {
    bank_scope: "bsi_only",
    domicile_city: "Pematangsiantar"
  })
];

for (const k of ["leads", "lead_requests", "applications", "simulations", "claims", "imports", "audit_logs", "parameter_proposals"]) {
  state[k] = [];
}

const oldIso = new Date(Date.now() - 10 * 86400000).toISOString();

// 1. Pool leads di Cabang PEMATANGSIANTAR untuk uji klaim mandiri per kota
for (let i = 1; i <= 4; i++) {
  state.leads.push({
    id: "pool-sim-" + i,
    name: "NASABAH POOL SIMALUNGUN " + i,
    phone: "08121000000" + i,
    city: "Kab. Simalungun",
    branch: "PEMATANGSIANTAR",
    source: "Data Taspen",
    nopen: "1300100" + i,
    nip: "1300100" + i,
    pension_salary: 4500000,
    birth_date: "1964-05-10",
    age: 62,
    status: "baru",
    follow_up_date: "2026-12-04",
    assigned_to: null,
    assigned_name: null,
    sales_manager_id: null,
    sales_manager_name: null,
    notes: "",
    activities: [],
    documents: [],
    created_at: oldIso,
    updated_at: oldIso
  });
}

// Pool lead usia 74 thn (tidak boleh diambil mkt-bsi)
state.leads.push({
  id: "pool-senior-74",
  name: "NASABAH SENIOR USIA 74",
  phone: "0622998877",
  city: "Pematangsiantar",
  branch: "PEMATANGSIANTAR",
  source: "Data Taspen",
  nopen: "13009999",
  nip: "13009999",
  pension_salary: 4100000,
  birth_date: "1952-01-10",
  age: 74,
  status: "baru",
  follow_up_date: "2026-12-04",
  assigned_to: null,
  assigned_name: null,
  sales_manager_id: null,
  sales_manager_name: null,
  notes: "",
  activities: [],
  documents: [],
  created_at: oldIso,
  updated_at: oldIso
});

// Pool lead milik antrean SM-2 (tidak boleh diambil mkt-starter yang di bawah SM-1)
state.leads.push({
  id: "sm2-private-queue",
  name: "NASABAH ANTREAN KHUSUS SM2",
  phone: "081299001122",
  city: "Simalungun",
  branch: "PEMATANGSIANTAR",
  source: "Impor SM2",
  nopen: "13008888",
  nip: "13008888",
  pension_salary: 4700000,
  birth_date: "1963-03-03",
  age: 63,
  status: "baru",
  follow_up_date: "2026-12-04",
  assigned_to: null,
  assigned_name: null,
  sales_manager_id: "sm-2",
  sales_manager_name: "SM Kedua Siantar",
  notes: "",
  activities: [],
  documents: [],
  created_at: oldIso,
  updated_at: oldIso
});

// 2. Berikan 10 leads mengendap ke mkt-hoarder (tanpa aktivitas tindak lanjut)
for (let i = 1; i <= 10; i++) {
  const city = i <= 6 ? "Tebing Tinggi" : "Simalungun";
  state.leads.push({
    id: "hoard-" + i,
    name: "NASABAH MENGENDAP " + i,
    phone: "0813555500" + String(i).padStart(2, "0"),
    city,
    branch: "PEMATANGSIANTAR",
    source: "Impor Lama",
    nopen: "140010" + String(i).padStart(2, "0"),
    nip: "140010" + String(i).padStart(2, "0"),
    pension_salary: 4600000,
    birth_date: "1963-06-15",
    age: 63,
    status: "baru",
    follow_up_date: "2026-11-24",
    assigned_to: "mkt-hoarder",
    assigned_name: "Marketing Kurang Produktif",
    sales_manager_id: "sm-2",
    sales_manager_name: "SM Kedua Siantar",
    notes: "",
    activities: [{ id: "sys-" + i, type: "system", notes: "Alokasi awal", created_at: oldIso }],
    documents: [],
    created_at: oldIso,
    updated_at: oldIso
  });
}

// 3. Berikan 1 lead ke mkt-hoarder yang SUDAH punya Pengajuan Berkas aktif -> WAJIB TERKUNCI AMAN!
state.leads.push({
  id: "hoard-protected-app",
  name: "NASABAH SEDANG PEMBERKASAN",
  phone: "081377779999",
  city: "Tebing Tinggi",
  branch: "PEMATANGSIANTAR",
  source: "Impor Lama",
  nopen: "14999999",
  nip: "14999999",
  pension_salary: 5100000,
  birth_date: "1964-02-10",
  age: 62,
  status: "baru",
  follow_up_date: "2026-11-24",
  assigned_to: "mkt-hoarder",
  assigned_name: "Marketing Kurang Produktif",
  sales_manager_id: "sm-2",
  sales_manager_name: "SM Kedua Siantar",
  notes: "",
  activities: [],
  documents: [],
  created_at: oldIso,
  updated_at: oldIso
});

state.applications.push({
  id: "app-active-1",
  app_no: "APP-202612-0001",
  sim_id: "sim-1",
  lead_id: "hoard-protected-app",
  lead_name: "NASABAH SEDANG PEMBERKASAN",
  owner_type: "marketing",
  marketing_id: "mkt-hoarder",
  marketing_name: "Marketing Kurang Produktif",
  sales_manager_id: "sm-2",
  sales_manager_name: "SM Kedua Siantar",
  branch: "PEMATANGSIANTAR",
  bank_key: "ams2",
  bank_name: "KSP AMS2",
  plafond: 90000000,
  tenor: 60,
  stage: "verifikasi_bank",
  stage_index: 2,
  stages: [],
  stage_data: {},
  pending: null,
  rejected: false,
  checklist: DOC_TEMPLATE.map((d) => ({ ...d, status: null, filename: null, uploaded_at: null, versions: 0, note: "" })),
  history: [],
  created_at: oldIso
});

// 4. Berikan rekam jejak produktif (booking_live + simulasi) pada mkt-tebing
state.simulations.push({
  id: "sim-tebing-1",
  sim_no: "SIM-TEBING-01",
  created_by: "mkt-tebing",
  marketing_id: "mkt-tebing",
  sales_manager_id: "sm-1",
  branch: "PEMATANGSIANTAR",
  bank_key: "ams2",
  status: "approved",
  input: { plafond: 120000000 },
  result: { bank_key: "ams2" },
  created_at: new Date().toISOString()
});
state.applications.push({
  id: "app-tebing-booked",
  app_no: "APP-202612-0002",
  sim_id: "sim-tebing-1",
  lead_id: "external-booked-lead",
  lead_name: "NASABAH SUDAH CAIR",
  owner_type: "marketing",
  marketing_id: "mkt-tebing",
  marketing_name: "Marketing Produktif Tebing",
  sales_manager_id: "sm-1",
  sales_manager_name: "SM Produktif Siantar",
  branch: "PEMATANGSIANTAR",
  bank_key: "ams2",
  bank_name: "KSP AMS2",
  plafond: 120000000,
  tenor: 72,
  stage: "booking_live",
  stage_index: 6,
  stages: [],
  stage_data: {},
  pending: null,
  rejected: false,
  checklist: [],
  history: [],
  created_at: new Date().toISOString()
});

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
        : await response.text();
      return { status: response.status, data };
    };

    const login = async (id) => {
      const res = await call("POST", "/api/auth/login", { email: `${id}@example.test`, password: PASSWORD });
      assert.equal(res.status, 200, res.data?.detail);
      return res.data.access_token;
    };

    const opsToken = await login("ops");
    const sm1Token = await login("sm-1");
    const starterToken = await login("mkt-starter");
    const bsiToken = await login("mkt-bsi");

    // --- A. UJI POIN 2: Kontak Nasabah 2 Tampilan (HP saja, Telepon saja, Keduanya) ---
    const leadBothRes = await call(
      "POST",
      "/api/leads",
      {
        name: "HJ. NURHAYATI",
        mobile_phone: "0813-6100-2233",
        telephone: "(0622) 24567",
        city: "Pematangsiantar",
        branch: "PEMATANGSIANTAR",
        pension_salary: 4900000
      },
      opsToken
    );
    assert.equal(leadBothRes.status, 200);
    assert.equal(leadBothRes.data.mobile_phone, "081361002233");
    assert.equal(leadBothRes.data.telephone, "062224567");
    assert.equal(leadBothRes.data.phone, "081361002233");

    const leadTelOnlyRes = await call(
      "POST",
      "/api/leads",
      {
        name: "BAPAK TELEPON RUMAH",
        mobile_phone: "",
        telephone: "061-4556677",
        city: "Medan",
        branch: "MEDAN",
        pension_salary: 4300000
      },
      opsToken
    );
    assert.equal(leadTelOnlyRes.status, 200);
    assert.equal(leadTelOnlyRes.data.mobile_phone, "");
    assert.equal(leadTelOnlyRes.data.telephone, "0614556677");
    assert.equal(leadTelOnlyRes.data.phone, "0614556677");

    // --- B. UJI POIN 1: Domisili, Pilih Database per Kota, Kuota 5/Hari, & Isolasi BSI/SM ---
    // Marketing Pematangsiantar ditolak jika memilih domisili cabang lain ("Bandung")
    const badDom = await call("PATCH", "/api/auth/domicile", { domicile_city: "Bandung" }, starterToken);
    assert.equal(badDom.status, 400);

    // Marketing khusus BSI mencoba klaim kota Pematangsiantar: hanya ada HJ. NURHAYATI (usia 65) & SENIOR USIA 74 -> usia 74 wajib ditolak untuk BSI!
    const bsiClaim = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Pematangsiantar", count: 5 },
      bsiToken
    );
    assert.equal(bsiClaim.status, 200);
    assert.equal(bsiClaim.data.allocated_count, 1, "Akun BSI hanya boleh mendapat lead usia <= 70, bukan usia 74");
    assert.equal(bsiClaim.data.leads[0].id, leadBothRes.data.id);

    // mkt-starter memilih database berdasarkan kota "Simalungun" sebanyak 3 data -> berhasil & domisili otomatis tersimpan "Simalungun"!
    const claim1 = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Simalungun", count: 3 },
      starterToken
    );
    assert.equal(claim1.status, 200, claim1.data?.detail);
    assert.equal(claim1.data.allocated_count, 3);
    assert.equal(claim1.data.domicile_city, "Simalungun");
    assert.equal(claim1.data.remaining_today, 2);

    // Filter daftar leads milik mkt-starter berdasarkan kota
    const starterList = await call("GET", "/api/leads?city=Simalungun", null, starterToken);
    assert.equal(starterList.status, 200);
    assert.equal(starterList.data.total, 3);

    // Ambil lagi 3 data di hari yang sama -> hanya tersisa 1 di Pool Netral Simalungun (antrean SM2 tetap kebal tidak tercuri!)
    const claim2 = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Simalungun", count: 3 },
      starterToken
    );
    assert.equal(claim2.status, 200);
    assert.equal(claim2.data.allocated_count, 1, "Hanya sisa 1 stok netral Simalungun; antrean SM-2 tidak boleh terambil");

    // --- C. UJI POIN 3: RBAC Ketat, Dry-Run Murni, Hard Lock Pengajuan, & Auto-Distribute Domisili/Produktif ---
    // Marketing & SM dilarang keras memanggil recall / auto-distribute
    const forbidMkt = await call("POST", "/api/leads/recall", { dry_run: true }, starterToken);
    assert.equal(forbidMkt.status, 403);
    const forbidSm = await call("POST", "/api/leads/auto-distribute", { dry_run: true }, sm1Token);
    assert.equal(forbidSm.status, 403);

    // Cek overview Admin Ops
    const ov = await call("GET", "/api/leads/distribution-overview?branch=PEMATANGSIANTAR", null, opsToken);
    assert.equal(ov.status, 200);
    assert.equal(ov.data.recallable_unproductive_count, 10, "10 leads mengendap mkt-hoarder terdeteksi siap tarik");
    assert.ok(ov.data.protected_leads_count >= 1, "Minimal 1 lead ber-aplikasi aktif terdeteksi terkunci aman");

    // Dry-run Auto-Distribute (Tarik dari Kurang Produktif + Sebar Otomatis sesuai Cabang & Kota Domisili)
    const dryRunRes = await call(
      "POST",
      "/api/leads/auto-distribute",
      {
        dry_run: true,
        branch: "PEMATANGSIANTAR",
        recall_first: true,
        recall_scope: "unproductive_only",
        target_mode: "smart_auto",
        max_per_marketer: 15
      },
      opsToken
    );
    assert.equal(dryRunRes.status, 200);
    assert.equal(dryRunRes.data.recall_summary.recalled_count, 10);
    assert.ok(dryRunRes.data.distributed_count >= 10);
    assert.ok(dryRunRes.data.city_matched_count >= 10, "Seluruh 10 leads Tebing Tinggi & Simalungun cocok kota domisili!");

    // Pastikan dry-run TIDAK memutasi kepemilikan asli sebelum dieksekusi
    const checkBefore = await call("GET", "/api/leads/hoard-1", null, opsToken);
    assert.equal(checkBefore.data.assigned_to, "mkt-hoarder");

    // Eksekusi nyata Auto-Distribute oleh Admin Ops
    const execRes = await call(
      "POST",
      "/api/leads/auto-distribute",
      {
        dry_run: false,
        branch: "PEMATANGSIANTAR",
        recall_first: true,
        recall_scope: "unproductive_only",
        target_mode: "smart_auto",
        max_per_marketer: 15
      },
      opsToken
    );
    assert.equal(execRes.status, 200);
    assert.equal(execRes.data.recall_summary.recalled_count, 10);

    // Verifikasi 1: Lead yang sedang pemberkasan ('hoard-protected-app') WAJIB tetap milik mkt-hoarder!
    const checkProtected = await call("GET", "/api/leads/hoard-protected-app", null, opsToken);
    assert.equal(checkProtected.data.assigned_to, "mkt-hoarder");
    assert.equal(checkProtected.data.sales_manager_id, "sm-2");

    // Verifikasi 2: Leads Tebing Tinggi berpindah ke mkt-tebing (dan SM tersinkron ke sm-1)
    const checkTebing = await call("GET", "/api/leads/hoard-1", null, opsToken);
    assert.equal(checkTebing.data.assigned_to, "mkt-tebing");
    assert.equal(checkTebing.data.sales_manager_id, "sm-1");

    // Verifikasi 3: Leads Simalungun berpindah ke mkt-starter yang berdomisili Simalungun (dan SM tersinkron ke sm-1)
    const checkSim = await call("GET", "/api/leads/hoard-8", null, opsToken);
    assert.equal(checkSim.data.assigned_to, "mkt-starter");
    assert.equal(checkSim.data.sales_manager_id, "sm-1");

    // Verifikasi 4: Lead senior usia 74 di Pool Pematangsiantar TIDAK jatuh ke mkt-bsi (bsi_only), melainkan ke marketing all_bank cabang sama
    const checkSenior = await call("GET", "/api/leads/pool-senior-74", null, opsToken);
    assert.notEqual(checkSenior.data.assigned_to, "mkt-bsi");
    assert.ok(["mkt-tebing", "mkt-starter"].includes(checkSenior.data.assigned_to));

    // --- D. UJI IMPOR BARU OTOMATIS MENDETEKSI DOMISILI MARKETING & MELEWATI AKUN KURANG PRODUKTIF ---
    const importCsv = [
      "Nama,Nomor HP,Telepon,Kota,Cabang,NOPEN,Gaji Pensiun",
      "DEBITUR IMPOR TEBING,081366660001,062199887,Tebing Tinggi,PEMATANGSIANTAR,15000001,5000000",
      "DEBITUR IMPOR SIMALUNGUN,081366660002,,Simalungun,PEMATANGSIANTAR,15000002,4800000"
    ].join("\n");
    const fd = new FormData();
    fd.append("file", new Blob([importCsv], { type: "text/csv" }), "impor_domisili.csv");
    fd.append("distribution_mode", "auto_round_robin");
    const impRes = await call("POST", "/api/imports", fd, opsToken);
    assert.equal(impRes.status, 200, impRes.data?.detail);
    assert.equal(impRes.data.inserted, 2);

    const searchImpTebing = await call("GET", "/api/leads?q=DEBITUR+IMPOR+TEBING", null, opsToken);
    assert.equal(searchImpTebing.data.items[0].assigned_to, "mkt-tebing");
    assert.equal(searchImpTebing.data.items[0].mobile_phone, "081366660001");
    assert.equal(searchImpTebing.data.items[0].telephone, "062199887");

    const searchImpSim = await call("GET", "/api/leads?q=DEBITUR+IMPOR+SIMALUNGUN", null, opsToken);
    assert.equal(searchImpSim.data.items[0].assigned_to, "mkt-starter");
    assert.equal(searchImpSim.data.items[0].mobile_phone, "081366660002");
    assert.equal(searchImpSim.data.items[0].telephone, "");

    // --- E. UJI EDGE CASE KELURAHAN LOKAL SUMUT (Pagar Batu, Ujung Padang) DI POOL CABANG SENDIRI ---
    const tebingToken = await login("mkt-tebing");
    const leadPagarBatu = await call(
      "POST",
      "/api/leads",
      {
        name: "NASABAH KELURAHAN PAGAR BATU",
        mobile_phone: "081366660091",
        city: "Pagar Batu",
        branch: "PEMATANGSIANTAR",
        pension_salary: 4500000
      },
      opsToken
    );
    assert.equal(leadPagarBatu.status, 200);

    const leadUjungPadang = await call(
      "POST",
      "/api/leads",
      {
        name: "NASABAH KECAMATAN UJUNG PADANG",
        mobile_phone: "081366660092",
        city: "Ujung Padang",
        branch: "PEMATANGSIANTAR",
        pension_salary: 4600000
      },
      opsToken
    );
    assert.equal(leadUjungPadang.status, 200);

    // Klaim "Pagar Batu" & "Ujung Padang" (mengandung kata "Batu"->MALANG & "Padang"->PADANG)
    // WAJIB berhasil (HTTP 200) karena nyata berada di Pool Cabang PEMATANGSIANTAR!
    const claimPagarBatu = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Pagar Batu", count: 1 },
      tebingToken
    );
    assert.equal(claimPagarBatu.status, 200, claimPagarBatu.data?.detail);
    assert.equal(claimPagarBatu.data.allocated_count, 1);
    assert.equal(claimPagarBatu.data.leads[0].id, leadPagarBatu.data.id);
    // Pastikan domicile_city resmi mkt-tebing ("Tebing Tinggi") tidak tertimpa nilai alias cabang lain
    assert.equal(claimPagarBatu.data.domicile_city, "Tebing Tinggi");

    const claimUjungPadang = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Ujung Padang", count: 1 },
      tebingToken
    );
    assert.equal(claimUjungPadang.status, 200, claimUjungPadang.data?.detail);
    assert.equal(claimUjungPadang.data.allocated_count, 1);
    assert.equal(claimUjungPadang.data.leads[0].id, leadUjungPadang.data.id);
    assert.equal(claimUjungPadang.data.domicile_city, "Tebing Tinggi");

    // Klaim lintas cabang ("Medan") dari Marketing PEMATANGSIANTAR tetap WAJIB ditolak HTTP 400!
    const claimCrossBranch = await call(
      "POST",
      "/api/leads/claim-by-city",
      { city: "Medan", count: 1 },
      tebingToken
    );
    assert.equal(claimCrossBranch.status, 400);
  } finally {
    if (running) await running.stop();
    fixture.cleanup();
  }
});
