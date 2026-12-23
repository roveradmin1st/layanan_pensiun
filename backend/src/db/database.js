// ============================================================================
// ENTERPRISE DATABASE LAYER (SQLite Built-in `node:sqlite` + ACID Persistence)
// Menyimpan seluruh entitas di `backend/data/enterprise.sqlite`
// ============================================================================

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_PARTNER_PARAMETERS,
  INDONESIA_PROVINCES,
  MESTIKA_POLICY_VERSION,
  resolveMestikaConfig
} from "../config/default-parameters.js";
import {
  BNI_POLICY_VERSION,
  canActivateLegacyBniFleksi,
  createDefaultBniConfig,
  getBniFleksiConfig
} from "../config/bni-product-config.js";
import {
  BSI_MIGRATION_ID,
  BSI_SCHEMA_VERSION,
  buildMigratedBsiPartner
} from "../config/bsi-product-config.js";
import { calculatePreview } from "../engines/calc-engine.js";
import { validateState } from "./state-schema.js";
import { todayWibIso } from "../utils/time-wib.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_PROD = process.env.NODE_ENV === "production";
const DATA_DIR = path.resolve(__dirname, "../../data");
const SQLITE_PATH = path.join(DATA_DIR, "enterprise.sqlite");
if (IS_PROD && !fs.existsSync(SQLITE_PATH)) {
  throw new Error("PRODUCTION_DATABASE_REQUIRED: siapkan database produksi dari salinan terverifikasi; data demo tidak dibuat.");
}
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(SQLITE_PATH);
if (IS_PROD) {
  try {
    const row = db.prepare("SELECT payload FROM kv_store WHERE collection='enterprise_state'").get();
    if (!row?.payload) throw new Error("State produksi tidak ditemukan.");
    validateState(JSON.parse(row.payload), { production: true });
    if (db.prepare("PRAGMA quick_check").all().some((row) => Object.values(row)[0] !== "ok")) throw new Error("SQLite tidak sehat.");
    db.prepare("SELECT id,filename,mime_type,data,created_at FROM uploaded_files LIMIT 0").all();
  } catch (error) {
    db.close();
    throw new Error("PRODUCTION_DATABASE_INVALID: data asli dipertahankan; periksa backup dan log operator.");
  }
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY,surface TEXT NOT NULL,user_id TEXT NOT NULL,user_name TEXT NOT NULL,role TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,detail TEXT NOT NULL,ip TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_daily_reports (
      id TEXT PRIMARY KEY,
      report_date TEXT NOT NULL,
      period_mode TEXT NOT NULL DEFAULT 'daily',
      admin_user_id TEXT NOT NULL,
      admin_name TEXT NOT NULL,
      admin_role TEXT NOT NULL,
      area_key TEXT NOT NULL,
      area_label TEXT NOT NULL,
      bank_scope TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      kendala_json TEXT NOT NULL,
      tindak_lanjut_json TEXT NOT NULL,
      formatted_text TEXT NOT NULL,
      sent_channel TEXT NOT NULL DEFAULT 'whatsapp',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(report_date, period_mode, admin_user_id, area_key)
    );
    CREATE INDEX IF NOT EXISTS idx_admin_daily_reports_date ON admin_daily_reports(report_date);
    CREATE TABLE IF NOT EXISTS admin_report_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_by_id TEXT NOT NULL,
      updated_by_name TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
} else {
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS kv_store (collection TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS uploaded_files (id TEXT PRIMARY KEY,filename TEXT NOT NULL,mime_type TEXT NOT NULL,data BLOB NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY,surface TEXT NOT NULL,user_id TEXT NOT NULL,user_name TEXT NOT NULL,role TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,detail TEXT NOT NULL,ip TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_daily_reports (
      id TEXT PRIMARY KEY,
      report_date TEXT NOT NULL,
      period_mode TEXT NOT NULL DEFAULT 'daily',
      admin_user_id TEXT NOT NULL,
      admin_name TEXT NOT NULL,
      admin_role TEXT NOT NULL,
      area_key TEXT NOT NULL,
      area_label TEXT NOT NULL,
      bank_scope TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      kendala_json TEXT NOT NULL,
      tindak_lanjut_json TEXT NOT NULL,
      formatted_text TEXT NOT NULL,
      sent_channel TEXT NOT NULL DEFAULT 'whatsapp',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(report_date, period_mode, admin_user_id, area_key)
    );
    CREATE INDEX IF NOT EXISTS idx_admin_daily_reports_date ON admin_daily_reports(report_date);
    CREATE TABLE IF NOT EXISTS admin_report_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_by_id TEXT NOT NULL,
      updated_by_name TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export const APP_STAGES = [
  { key: "upload_dokumen", label: "Upload Dokumen" },
  { key: "pengajuan_bank", label: "Pengajuan ke Bank" },
  { key: "verifikasi_bank", label: "Verifikasi Bank" },
  { key: "approval_bank", label: "Approval Bank" },
  { key: "penjadwalan_akad", label: "Penjadwalan Akad" },
  { key: "akad_nasabah", label: "Akad Nasabah" },
  { key: "booking_live", label: "Booking/Live" },
  { key: "ditolak", label: "Ditolak Bank" }
];

export const DOC_TEMPLATE = [
  { key: "ktp_pasangan", label: "KTP Nasabah & Suami/Istri", group: "Identitas Wajib" },
  { key: "nikah_kematian", label: "Buku Nikah / Akta Kematian", group: "Identitas Wajib" },
  { key: "kk", label: "Kartu Keluarga (KK)", group: "Identitas Wajib" },
  { key: "taspen", label: "Kartu Identitas Pensiun / Taspen / Asabri", group: "Dokumen Pensiun" },
  { key: "sk", label: "Surat Keputusan (SK) Pensiun", group: "Dokumen Pensiun" },
  { key: "rekening", label: "Cetak Buku Tabungan / Rekening 3 Bln", group: "Keuangan" },
  { key: "ktp_ahliwaris", label: "KTP Ahli Waris", group: "Ahli Waris" },
  { key: "kk_ahliwaris", label: "Kartu Keluarga (KK) Ahli Waris", group: "Ahli Waris" }
];

function demoPasswordHash(plain) {
  return crypto.createHash("sha256").update(`lp_salt_2026_${plain}`).digest("hex");
}

function buildChecklist(prefilled = false) {
  const now = new Date().toISOString();
  return DOC_TEMPLATE.map((d, idx) => ({
    ...d,
    status: prefilled ? (idx < 6 ? "diterima" : "diunggah") : null,
    filename: prefilled ? `${d.key}_verified.pdf` : null,
    uploaded_at: prefilled ? now : null,
    versions: prefilled ? 1 : 0,
    note: ""
  }));
}

function createInitialState() {
  const now = new Date().toISOString();
  const defaultPwdHash = demoPasswordHash("Password123!");

  const users = [
    {
      id: "u-super-1",
      name: "MUHAMMAD TEGUH PRANADA",
      email: "superadmin@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "super_admin",
      branch: "PUSAT JAKARTA",
      phone: "08119001100",
      active: true,
      created_at: "2026-01-10T08:00:00.000Z"
    },
    {
      id: "u-ops-1",
      name: "RINA KARTIKA SARI",
      email: "adminops@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_ops",
      branch: "BANDUNG",
      phone: "08122334455",
      active: true,
      created_at: "2026-01-12T08:30:00.000Z"
    },
    {
      id: "u-ops-2",
      name: "SITI RAHMAWATI",
      email: "adminops.medan@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_ops",
      branch: "MEDAN",
      phone: "08126007008",
      active: true,
      created_at: "2026-01-15T09:00:00.000Z"
    },
    {
      id: "u-branch-1",
      name: "DEDY KURNIAWAN (Admin Cabang All Bank)",
      email: "admincabang@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_branch",
      branch: "BANDUNG",
      bank_scope: "all_bank",
      phone: "081265001122",
      active: true,
      created_at: "2026-01-16T09:00:00.000Z"
    },
    {
      id: "u-branch-bsi-1",
      name: "FAUZI RACHMAN (Admin Cabang Khusus BSI)",
      email: "admincabang.bsi@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_branch",
      branch: "BANDUNG",
      bank_scope: "bsi_only",
      phone: "081277008899",
      active: true,
      created_at: "2026-01-17T09:00:00.000Z"
    },
    {
      id: "u-sm-1",
      name: "HENDRA WIJAYA",
      email: "salesmanager@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "sales_manager",
      branch: "BANDUNG",
      phone: "081322003344",
      active: true,
      created_at: "2026-01-18T09:00:00.000Z"
    },
    {
      id: "u-mkt-1",
      name: "ANDI PRATAMA",
      email: "marketing@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "marketing",
      branch: "BANDUNG",
      phone: "081388899900",
      active: true,
      created_at: "2026-01-20T09:00:00.000Z"
    },
    {
      id: "u-mkt-2",
      name: "BUDI SANTOSO",
      email: "marketing2@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "marketing",
      branch: "MEDAN",
      phone: "081377766655",
      active: true,
      created_at: "2026-01-22T09:15:00.000Z"
    }
  ];

  const partner_parameters = structuredClone(DEFAULT_PARTNER_PARAMETERS);

  const parameter_proposals = [
    {
      id: "prop-001",
      partner_key: "bank_capital",
      partner_name: "Bank Capital / Aladin — Kredit Pensiun",
      proposed_by_id: "u-ops-1",
      proposed_by_name: "RINA KARTIKA SARI (Admin Operasional)",
      created_at: "2026-10-25T14:20:00.000Z",
      status: "PENDING",
      reason: "Penyesuaian suku bunga promo Q4 Bank Capital dari 13.5% menjadi 12.9% p.a.",
      changes: { interestRateAnnual: 12.9, maxPlafondAbsolute: 350000000 }
    }
  ];

  const todayIso = todayWibIso();
  const leads = [
    {
      id: "lead-1001",
      name: "H. SUPARMAN WIDJAJA",
      nopen: "195304121978031002",
      nip: "195304121978031002",
      nik: "3273011204530001",
      birth_date: "1953-04-12",
      age: 73,
      phone: "08122001953",
      address: "Jl. Buah Batu No. 114, Lengkong",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Lengkong",
      branch: "BANDUNG",
      sk_type: "Pensiun Sendiri",
      institution: "PNS Pusat / Kemendikbud",
      pay_office: "BRI Kanca Bandung Dewi Sartika",
      pension_salary: 4850000,
      status: "proses",
      follow_up_date: todayIso,
      source: "Data Taspen",
      assigned_to: "u-mkt-1",
      assigned_name: "ANDI PRATAMA",
      notes: "Nasabah sehat, siap akad minggu ini untuk renovasi rumah.",
      activities: [
        { id: "act-1", type: "telepon", status: "proses", note: "Nasabah setuju simulasi Pra Platinum Rp150 Juta.", user_name: "ANDI PRATAMA", created_at: "2026-10-20T09:30:00.000Z" }
      ],
      documents: [],
      created_at: "2026-10-18T08:00:00.000Z",
      updated_at: "2026-10-24T10:15:00.000Z"
    },
    {
      id: "lead-1002",
      name: "HJ. ENDANG SULISTYOWATI",
      nopen: "194908171974022001",
      nip: "194908171974022001",
      nik: "3273045708490003",
      birth_date: "1949-08-17",
      age: 77,
      phone: "081321001949",
      address: "Jl. Setiabudi No. 88, Sukasari",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Sukasari",
      branch: "BANDUNG",
      sk_type: "Pensiun Janda/Duda",
      institution: "PNS Pemprov Jawa Barat",
      pay_office: "BTPN Bandung",
      pension_salary: 4200000,
      status: "berhasil",
      follow_up_date: "2026-10-23",
      source: "Kunjungan Lapangan",
      assigned_to: "u-mkt-1",
      assigned_name: "ANDI PRATAMA",
      notes: "Sudah akad dan booking live di AMS2 Platinum.",
      activities: [
        { id: "act-2", type: "kunjungan", status: "berhasil", note: "Akad selesai dan pencairan telah masuk ke rekening nasabah.", user_name: "ANDI PRATAMA", created_at: "2026-10-22T15:00:00.000Z" }
      ],
      documents: [],
      created_at: "2026-10-15T08:00:00.000Z",
      updated_at: "2026-10-23T11:00:00.000Z"
    },
    {
      id: "lead-1003",
      name: "DRS. BAMBANG HERMAWAN",
      nopen: "197005201996031004",
      nip: "197005201996031004",
      nik: "3273082005700002",
      birth_date: "1970-05-20",
      age: 56,
      phone: "081122334455",
      address: "Jl. Dago Asri II No. 19",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Coblong",
      branch: "BANDUNG",
      sk_type: "Prapensiun BUP 58",
      institution: "Kementerian Keuangan",
      pay_office: "BSI KCP Bandung Dago",
      pension_salary: 8950000,
      status: "follow_up",
      follow_up_date: todayIso,
      source: "Referral",
      assigned_to: "u-mkt-1",
      assigned_name: "ANDI PRATAMA",
      notes: "Berminat program BSI Mitraguna Prima+ Prapensiun Dekade Berkah (PP10).",
      activities: [
        { id: "act-3", type: "whatsapp", status: "follow_up", note: "Dikirimkan PDF simulasi BSI Prapensiun Rp320 Juta.", user_name: "ANDI PRATAMA", created_at: "2026-10-25T11:20:00.000Z" }
      ],
      documents: [],
      created_at: "2026-10-21T09:00:00.000Z",
      updated_at: "2026-10-25T11:20:00.000Z"
    },
    {
      id: "lead-1004",
      name: "LETKOL (PURN) SYAHRIAL NASUTION",
      nopen: "194411101968011009",
      nip: "194411101968011009",
      nik: "1271041011440002",
      birth_date: "1944-11-10",
      age: 81,
      phone: "081265001944",
      address: "Jl. Sei Serayu No. 42",
      province: "Sumatera Utara",
      city: "Kota Medan",
      district: "Medan Sunggal",
      branch: "MEDAN",
      sk_type: "Pensiun ASABRI",
      institution: "TNI AD / Kodam I BB",
      pay_office: "Bank Mandiri Taspen Medan",
      pension_salary: 5150000,
      status: "follow_up",
      follow_up_date: todayIso,
      source: "Database Asabri",
      assigned_to: "u-mkt-2",
      assigned_name: "BUDI SANTOSO",
      notes: "Masuk segmen Post Platinum (81 tahun), siap dokumen lengkap.",
      activities: [],
      documents: [],
      created_at: "2026-10-22T10:00:00.000Z",
      updated_at: "2026-10-25T14:00:00.000Z"
    },
    {
      id: "lead-1005",
      name: "DRA. RATNAWATI SIREGAR",
      nopen: "195502141980032005",
      nip: "195502141980032005",
      nik: "1271075402550004",
      birth_date: "1955-02-14",
      age: 71,
      phone: "081361112233",
      address: "Jl. Sisingamangaraja No. 210",
      province: "Sumatera Utara",
      city: "Kota Medan",
      district: "Medan Kota",
      branch: "MEDAN",
      sk_type: "Pensiun Sendiri",
      institution: "Dinas Pendidikan Sumut",
      pay_office: "POS Giro Medan",
      pension_salary: 4450000,
      status: "baru",
      follow_up_date: null,
      source: "Impor Master Taspen",
      assigned_to: null,
      assigned_name: null,
      notes: "Lead baru siap ditugaskan ke marketing cabang Medan.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T08:00:00.000Z",
      updated_at: "2026-10-26T08:00:00.000Z"
    },
    {
      id: "lead-1006",
      name: "DRS. ASEP SUNANDAR",
      nopen: "196403151988031002",
      nip: "196403151988031002",
      nik: "3273011503640003",
      birth_date: "1964-03-15",
      age: 62,
      phone: "081220112233",
      address: "Jl. Dago Asri No. 15",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Coblong",
      branch: "BANDUNG",
      sk_type: "Pensiun Sendiri",
      institution: "Dinas Pendidikan Kota Bandung",
      pay_office: "Bank BJB Cabang Utama",
      pension_salary: 4750000,
      status: "baru",
      follow_up_date: null,
      source: "Impor Master Taspen",
      assigned_to: null,
      assigned_name: null,
      notes: "Stok pool data prospek unassigned Cabang Bandung.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T08:30:00.000Z",
      updated_at: "2026-10-26T08:30:00.000Z"
    },
    {
      id: "lead-1007",
      name: "HJ. ENI ROHAENI",
      nopen: "196805201990032001",
      nip: "196805201990032001",
      nik: "3273086005680005",
      birth_date: "1968-05-20",
      age: 58,
      phone: "081321445566",
      address: "Jl. Buah Batu No. 88",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Lengkong",
      branch: "BANDUNG",
      sk_type: "Prapensiun BUP 60",
      institution: "Dinas Kesehatan Prov Jabar",
      pay_office: "Bank BJB Buah Batu",
      pension_salary: 5200000,
      status: "baru",
      follow_up_date: null,
      source: "Database PNS Aktif",
      assigned_to: null,
      assigned_name: null,
      notes: "Calon debitur prapensiun ASN, siap take over/top up.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T09:00:00.000Z",
      updated_at: "2026-10-26T09:00:00.000Z"
    },
    {
      id: "lead-1008",
      name: "IR. DADANG KURNIADI",
      nopen: "195908121985031004",
      nip: "195908121985031004",
      nik: "3273051208590001",
      birth_date: "1959-08-12",
      age: 67,
      phone: "081222998877",
      address: "Jl. Riau No. 104",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Bandung Wetan",
      branch: "BANDUNG",
      sk_type: "Pensiun Sendiri",
      institution: "Kementerian PUPR",
      pay_office: "Bank Mandiri Taspen Bandung",
      pension_salary: 4900000,
      status: "baru",
      follow_up_date: null,
      source: "Data Taspen",
      assigned_to: null,
      assigned_name: null,
      notes: "Pensiun murni, butuh dana renovasi rumah.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T09:30:00.000Z",
      updated_at: "2026-10-26T09:30:00.000Z"
    },
    {
      id: "lead-1009",
      name: "NENENG HASANAH, S.PD",
      nopen: "196611041989022002",
      nip: "196611041989022002",
      nik: "3273104411660002",
      birth_date: "1966-11-04",
      age: 60,
      phone: "081399887711",
      address: "Jl. Cihampelas No. 55",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Coblong",
      branch: "BANDUNG",
      sk_type: "Pensiun Sendiri",
      institution: "SMKN 1 Bandung",
      pay_office: "Bank BJB Tamansari",
      pension_salary: 4300000,
      status: "baru",
      follow_up_date: null,
      source: "Impor Master Taspen",
      assigned_to: null,
      assigned_name: null,
      notes: "Baru masuk masa purna bhakti, berminat simulasi BSI / AMS2.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T10:00:00.000Z",
      updated_at: "2026-10-26T10:00:00.000Z"
    },
    {
      id: "lead-1010",
      name: "MAYOR (PURN) H. ACHMAD HIDAYAT",
      nopen: "195101011974011003",
      nip: "195101011974011003",
      nik: "3273020101510001",
      birth_date: "1951-01-01",
      age: 75,
      phone: "081223456789",
      address: "Jl. Gatot Subroto No. 120",
      province: "Jawa Barat",
      city: "Kota Bandung",
      district: "Batununggal",
      branch: "BANDUNG",
      sk_type: "Pensiun ASABRI",
      institution: "TNI AD Purnawirawan",
      pay_office: "Bank BTPN Pensiun Bandung",
      pension_salary: 5800000,
      status: "baru",
      follow_up_date: null,
      source: "Database Asabri",
      assigned_to: null,
      assigned_name: null,
      notes: "Pensiunan ASABRI, siap dihubungi untuk program Platinum.",
      activities: [],
      documents: [],
      created_at: "2026-10-26T10:30:00.000Z",
      updated_at: "2026-10-26T10:30:00.000Z"
    }
  ];

  const sim1Result = calculatePreview({
    bank_key: "ams2",
    name: "H. SUPARMAN WIDJAJA",
    birth_date: "1953-04-12",
    salary: 4850000,
    take_over: 15000000,
    tata_laksana_pct: 3.5,
    plafond: 150000000,
    tenor: 96
  }, partner_parameters);

  const sim2Result = calculatePreview({
    bank_key: "ams2",
    name: "HJ. ENDANG SULISTYOWATI",
    birth_date: "1949-08-17",
    salary: 4200000,
    take_over: 0,
    tata_laksana_pct: 3.0,
    plafond: 110000000,
    tenor: 60
  }, partner_parameters);

  const sim3Result = calculatePreview({
    bank_key: "bsi_prapen",
    name: "DRS. BAMBANG HERMAWAN",
    birth_date: "1970-05-20",
    salary: 8950000,
    take_over: 25000000,
    tata_laksana_pct: 1.5,
    plafond: 320000000,
    tenor: 120,
    bsi_sub_product: "PP10",
    bsi_akad: "MMQ",
    bsi_skema: "Atribusi"
  }, partner_parameters);

  const simulations = [
    {
      id: "sim-2001",
      sim_no: "SIM-202610-0001",
      lead_id: "lead-1001",
      bank_key: "ams2",
      dapem: "TASPEN",
      result: sim1Result,
      status: "approved",
      created_by: "u-mkt-1",
      created_by_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      created_at: "2026-10-24T09:45:00.000Z"
    },
    {
      id: "sim-2002",
      sim_no: "SIM-202610-0002",
      lead_id: "lead-1002",
      bank_key: "ams2",
      dapem: "TASPEN",
      result: sim2Result,
      status: "approved",
      created_by: "u-mkt-1",
      created_by_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      created_at: "2026-10-19T14:10:00.000Z"
    },
    {
      id: "sim-2003",
      sim_no: "SIM-202610-0003",
      lead_id: "lead-1003",
      bank_key: "bsi_prapen",
      dapem: "TASPEN",
      result: sim3Result,
      status: "saved",
      created_by: "u-mkt-1",
      created_by_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      created_at: "2026-10-25T11:15:00.000Z"
    }
  ];

  const applications = [
    {
      id: "app-3001",
      app_no: "APP-202610-0001",
      sim_id: "sim-2001",
      lead_id: "lead-1001",
      lead_name: "H. SUPARMAN WIDJAJA",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      bank_key: "ams2",
      bank_name: "Koperasi Asia Madani Sejahtera (AMS2)",
      debtor_type: "PRA PLATINUM",
      dapem: "TASPEN",
      plafond: 150000000,
      tenor: 96,
      stage: "upload_dokumen",
      stage_index: 0,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: "ANDI PRATAMA", at: "2026-10-24T10:00:00.000Z" }
      },
      pending: {
        party: "admin_ops",
        type: "pemeriksaan",
        note: "Dokumen utama telah diunggah oleh Marketing, menunggu pemeriksaan Admin Operasional."
      },
      rejected: false,
      reject_reason: null,
      booking: null,
      checklist: buildChecklist(true),
      history: [
        { id: "h-1", action: "created", note: "Pengajuan dibuat dari persetujuan simulasi SIM-202610-0001", user_name: "ANDI PRATAMA", role: "marketing", at: "2026-10-24T10:00:00.000Z" },
        { id: "h-2", action: "submit_for_review", note: "Mengajukan dokumen untuk pemeriksaan Admin Operasional", user_name: "ANDI PRATAMA", role: "marketing", at: "2026-10-24T11:30:00.000Z" }
      ],
      created_at: "2026-10-24T10:00:00.000Z"
    },
    {
      id: "app-3002",
      app_no: "APP-202610-0002",
      sim_id: "sim-2002",
      lead_id: "lead-1002",
      lead_name: "HJ. ENDANG SULISTYOWATI",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      bank_key: "ams2",
      bank_name: "Koperasi Asia Madani Sejahtera (AMS2)",
      debtor_type: "PLATINUM",
      dapem: "TASPEN",
      plafond: 110000000,
      tenor: 60,
      stage: "booking_live",
      stage_index: 6,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: "ANDI PRATAMA", date: "2026-10-19" },
        pengajuan_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-20" },
        verifikasi_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-21" },
        approval_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-21" },
        penjadwalan_akad: { by_name: "RINA KARTIKA SARI", date: "2026-10-22" },
        akad_nasabah: { by_name: "RINA KARTIKA SARI", date: "2026-10-22" },
        booking_live: { by_name: "RINA KARTIKA SARI", date: "2026-10-23" }
      },
      pending: null,
      rejected: false,
      reject_reason: null,
      booking: {
        date: "2026-10-23",
        credit_no: "PK-AMS2-2026-08891",
        confirmed_by: "RINA KARTIKA SARI"
      },
      checklist: buildChecklist(true).map((d) => ({ ...d, status: "diterima" })),
      history: [
        { id: "h-21", action: "created", note: "Pengajuan dibuat dari SIM-202610-0002", user_name: "ANDI PRATAMA", role: "marketing", at: "2026-10-19T14:15:00.000Z" },
        { id: "h-22", action: "forward_bank", note: "Dokumen lengkap, diteruskan ke Koperasi AMS2", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-20T09:00:00.000Z" },
        { id: "h-23", action: "booking_live", note: "Kredit telah cair & aktif dengan No. PK-AMS2-2026-08891", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-23T11:00:00.000Z" }
      ],
      created_at: "2026-10-19T14:15:00.000Z"
    },
    {
      id: "app-3003",
      app_no: "APP-202610-0003",
      sim_id: "sim-2003",
      lead_id: "lead-1003",
      lead_name: "DRS. BAMBANG HERMAWAN",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      bank_key: "bsi_prapen",
      bank_name: "Bank Syariah Indonesia (BSI)",
      debtor_type: "PRAPENSIUN BUP 60",
      dapem: "TASPEN",
      plafond: 320000000,
      tenor: 120,
      stage: "booking_live",
      stage_index: 6,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: "ANDI PRATAMA", date: "2026-10-21" },
        pengajuan_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-22" },
        verifikasi_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-23" },
        approval_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-24" },
        penjadwalan_akad: { by_name: "RINA KARTIKA SARI", date: "2026-10-24" },
        akad_nasabah: { by_name: "RINA KARTIKA SARI", date: "2026-10-25" },
        booking_live: { by_name: "RINA KARTIKA SARI", date: "2026-10-25" }
      },
      pending: null,
      rejected: false,
      reject_reason: null,
      booking: {
        date: "2026-10-25",
        credit_no: "PK-BSI-2026-00412",
        confirmed_by: "RINA KARTIKA SARI"
      },
      checklist: buildChecklist(true).map((d) => ({ ...d, status: "diterima" })),
      history: [
        { id: "h-31", action: "created", note: "Pengajuan dibuat dari SIM-202610-0003", user_name: "ANDI PRATAMA", role: "marketing", at: "2026-10-21T10:00:00.000Z" },
        { id: "h-32", action: "forward_bank", note: "Dokumen lengkap, diteruskan ke BSI KC Bandung", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-22T09:00:00.000Z" },
        { id: "h-33", action: "booking_live", note: "Kredit telah cair & aktif dengan No. PK-BSI-2026-00412", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-25T11:00:00.000Z" }
      ],
      created_at: "2026-10-21T10:00:00.000Z"
    }
  ];

  const claims = [
    {
      id: "clm-4001",
      claim_no: "CLM-202610-0001",
      application_id: "app-3002",
      app_no: "APP-202610-0002",
      lead_name: "HJ. ENDANG SULISTYOWATI",
      bank_key: "ams2",
      bank_name: "Koperasi Asia Madani Sejahtera (AMS2)",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      booking_date: "2026-10-23",
      credit_no: "PK-AMS2-2026-08891",
      amount: 2200000,
      status: "PAID",
      notes: "Pengajuan klaim insentif pencairan Platinum Rp110 Juta.",
      revision_note: null,
      reject_reason: null,
      booking_proof: "foto_akad_endang.pdf",
      payment_proof: "bukti_transfer_endang.pdf",
      paid_at: "2026-10-24T10:00:00.000Z",
      paid_by: "RINA KARTIKA SARI",
      payment_note: "Lunas ditransfer ke rekening Budi/Andi.",
      history: [
        { id: "ch-1", action: "SUBMITTED", note: "Klaim diajukan oleh Marketing beserta foto akad", user_name: "ANDI PRATAMA", at: "2026-10-23T14:00:00.000Z" },
        { id: "ch-2", action: "PAID", note: "Klaim disetujui & dibayarkan (PAID)", user_name: "RINA KARTIKA SARI", at: "2026-10-24T10:00:00.000Z" }
      ],
      created_at: "2026-10-23T13:50:00.000Z"
    },
    {
      id: "clm-4002",
      claim_no: "CLM-202610-0002",
      application_id: "app-3003",
      app_no: "APP-202610-0003",
      lead_name: "DRS. BAMBANG HERMAWAN",
      bank_key: "bsi_prapen",
      bank_name: "Bank Syariah Indonesia (BSI)",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      booking_date: "2026-10-25",
      credit_no: "PK-BSI-2026-00412",
      amount: 4500000,
      status: "SUBMITTED",
      notes: "Pengajuan klaim insentif pencairan BSI Dekade Berkah Rp320 Juta.",
      revision_note: null,
      reject_reason: null,
      booking_proof: "foto_akad_bambang.pdf",
      payment_proof: null,
      paid_at: null,
      paid_by: null,
      payment_note: null,
      history: [
        { id: "ch-10", action: "SUBMITTED", note: "Klaim diajukan oleh Marketing beserta foto akad", user_name: "ANDI PRATAMA", at: "2026-10-25T14:00:00.000Z" }
      ],
      created_at: "2026-10-25T13:50:00.000Z"
    }
  ];

  const imports = [
    {
      id: "imp-5001",
      filename: "master_dapem_taspen_jabar_okt2026.csv",
      total_rows: 125,
      inserted: 122,
      skipped_duplicates: 3,
      error_count: 0,
      errors: [],
      user_name: "MUHAMMAD TEGUH PRANADA",
      created_at: "2026-10-15T07:30:00.000Z"
    }
  ];

  const audit_logs = [
    {
      id: "aud-1",
      user_id: "u-super-1",
      user_name: "MUHAMMAD TEGUH PRANADA",
      role: "super_admin",
      action: "system_init",
      entity: "enterprise_database",
      detail: "Inisialisasi database SQLite Enterprise & Parameter Mitra Dinamis v2.5.0",
      ip: "127.0.0.1",
      created_at: now
    }
  ];

  return {
    users,
    partner_parameters,
    parameter_proposals,
    leads,
    simulations,
    applications,
    claims,
    imports,
    lead_requests: [],
    audit_logs,
    meta: {
      provinces: INDONESIA_PROVINCES,
      statuses: ["baru", "follow_up", "proses", "berhasil", "gagal"],
      sk_types: ["Pensiun Sendiri", "Pensiun Janda/Duda", "Pensiun Yatim", "Prapensiun BUP 58", "Prapensiun BUP 60", "Pensiun ASABRI"],
      sources: ["Data Taspen", "Database Asabri", "Kunjungan Lapangan", "Referral", "Impor Master Taspen", "Walk-in"]
    }
  };
}

let stateCache = null;

function recordBniParameterSnapshot(state, legacy) {
  if (!Array.isArray(state.parameter_migration_snapshots)) {
    state.parameter_migration_snapshots = [];
  }
  if (
    legacy &&
    !state.parameter_migration_snapshots.some((s) => s.partner_key === "bank_bni" && s.migration_id === BNI_POLICY_VERSION)
  ) {
    state.parameter_migration_snapshots.push({
      migration_id: BNI_POLICY_VERSION,
      partner_key: "bank_bni",
      migrated_at: new Date().toISOString(),
      before_snapshot: structuredClone(legacy)
    });
  }
}

/** Upgrade fixture development. Production boot tetap hanya memvalidasi state. */
function ensureBniParameterUpgrade(state) {
  if (getBniFleksiConfig(state.partner_parameters?.bank_bni)) return false;
  state.partner_parameters = state.partner_parameters || {};
  recordBniParameterSnapshot(state, state.partner_parameters.bank_bni);
  state.partner_parameters.bank_bni = structuredClone(DEFAULT_PARTNER_PARAMETERS.bank_bni);
  return true;
}

/** Aktivasi oleh proses API penulis tunggal setelah tindakan Super Admin. */
export function activateLegacyBniFleksi(user, ip) {
  const legacy = getStore().partner_parameters.bank_bni;
  const existing = getBniFleksiConfig(legacy);
  if (existing?.active === true) return { mode: "already_active", partner: existing };
  if (!canActivateLegacyBniFleksi(legacy)) return null;

  const partner = createDefaultBniConfig();
  partner.maxInstallmentRatio = legacy.maxInstallmentRatio;
  partner.maxPlafondAbsolute = Math.min(partner.maxPlafondAbsolute, legacy.maxPlafondAbsolute);
  partner.maxTenorMonths = Math.min(partner.maxTenorMonths, legacy.maxTenorMonths);
  return withTransaction((state) => {
    const targetLegacy = state.partner_parameters.bank_bni;
    recordBniParameterSnapshot(state, targetLegacy);
    // Release lama tetap membaca parameter asli, termasuk active=false.
    targetLegacy.fleksi = partner;
    addAuditLog(user, "activate_bni_fleksi", "bank_bni", `Aktivasi kalkulator BNI Fleksi ${partner.policyVersion}`, ip);
    return { mode: "activated", partner };
  });
}

export function ensureStoreUpgrades(state) {
  // Demo fixture upgrades are never allowed to create accounts/transactions or mutate state on production boot.
  if (IS_PROD) { validateState(state, { production: true }); return false; }
  let changed = false;
  const defaultPwdHash = demoPasswordHash("Password123!");
  const legacySeedHashes = new Set([
    demoPasswordHash("admin123"),
    "50fab87845e64326b207768b12e5a58ffb989871b3ecb170e67532bb7d354f63"
  ]);

  for (const u of state.users || []) {
    if (legacySeedHashes.has(u.password_hash)) {
      u.password_hash = defaultPwdHash;
      changed = true;
    }
  }

  if (!state.users.some((u) => u.email === "admincabang@layananpensiunan.id")) {
    state.users.push({
      id: "u-branch-1",
      name: "DEDY KURNIAWAN (Admin Cabang All Bank)",
      email: "admincabang@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_branch",
      branch: "BANDUNG",
      bank_scope: "all_bank",
      phone: "081265001122",
      active: true,
      created_at: "2026-01-16T09:00:00.000Z"
    });
    changed = true;
  } else {
    const uBranch1 = state.users.find((u) => u.email === "admincabang@layananpensiunan.id");
    if (uBranch1 && !uBranch1.bank_scope) {
      uBranch1.bank_scope = "all_bank";
      changed = true;
    }
  }

  if (!state.users.some((u) => u.email === "admincabang.bsi@layananpensiunan.id")) {
    state.users.push({
      id: "u-branch-bsi-1",
      name: "FAUZI RACHMAN (Admin Cabang Khusus BSI)",
      email: "admincabang.bsi@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "admin_branch",
      branch: "BANDUNG",
      bank_scope: "bsi_only",
      phone: "081277008899",
      active: true,
      created_at: "2026-01-17T09:00:00.000Z"
    });
    changed = true;
  }

  if (Array.isArray(state.applications) && !state.applications.some((a) => a.id === "app-3003")) {
    state.applications.push({
      id: "app-3003",
      app_no: "APP-202610-0003",
      sim_id: "sim-2003",
      lead_id: "lead-1003",
      lead_name: "DRS. BAMBANG HERMAWAN",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      bank_key: "bsi_prapen",
      bank_name: "Bank Syariah Indonesia (BSI)",
      debtor_type: "PRAPENSIUN BUP 60",
      dapem: "TASPEN",
      plafond: 320000000,
      tenor: 120,
      stage: "booking_live",
      stage_index: 6,
      stages: APP_STAGES,
      stage_data: {
        upload_dokumen: { by_name: "ANDI PRATAMA", date: "2026-10-21" },
        pengajuan_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-22" },
        verifikasi_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-23" },
        approval_bank: { by_name: "RINA KARTIKA SARI", date: "2026-10-24" },
        penjadwalan_akad: { by_name: "RINA KARTIKA SARI", date: "2026-10-24" },
        akad_nasabah: { by_name: "RINA KARTIKA SARI", date: "2026-10-25" },
        booking_live: { by_name: "RINA KARTIKA SARI", date: "2026-10-25" }
      },
      pending: null,
      rejected: false,
      reject_reason: null,
      booking: {
        date: "2026-10-25",
        credit_no: "PK-BSI-2026-00412",
        confirmed_by: "RINA KARTIKA SARI"
      },
      checklist: buildChecklist(true).map((d) => ({ ...d, status: "diterima" })),
      history: [
        { id: "h-31", action: "created", note: "Pengajuan dibuat dari SIM-202610-0003", user_name: "ANDI PRATAMA", role: "marketing", at: "2026-10-21T10:00:00.000Z" },
        { id: "h-32", action: "forward_bank", note: "Dokumen lengkap, diteruskan ke BSI KC Bandung", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-22T09:00:00.000Z" },
        { id: "h-33", action: "booking_live", note: "Kredit telah cair & aktif dengan No. PK-BSI-2026-00412", user_name: "RINA KARTIKA SARI", role: "admin_ops", at: "2026-10-25T11:00:00.000Z" }
      ],
      created_at: "2026-10-21T10:00:00.000Z"
    });
    changed = true;
  }

  if (Array.isArray(state.claims) && !state.claims.some((c) => c.application_id === "app-3003")) {
    state.claims.push({
      id: "clm-4002",
      claim_no: "CLM-202610-0002",
      application_id: "app-3003",
      app_no: "APP-202610-0003",
      lead_name: "DRS. BAMBANG HERMAWAN",
      bank_key: "bsi_prapen",
      bank_name: "Bank Syariah Indonesia (BSI)",
      marketing_id: "u-mkt-1",
      marketing_name: "ANDI PRATAMA",
      branch: "BANDUNG",
      booking_date: "2026-10-25",
      credit_no: "PK-BSI-2026-00412",
      amount: 4500000,
      status: "SUBMITTED",
      notes: "Pengajuan klaim insentif pencairan BSI Dekade Berkah Rp320 Juta.",
      revision_note: null,
      reject_reason: null,
      booking_proof: "foto_akad_bambang.pdf",
      payment_proof: null,
      paid_at: null,
      paid_by: null,
      payment_note: null,
      history: [
        { id: "ch-10", action: "SUBMITTED", note: "Klaim diajukan oleh Marketing beserta foto akad", user_name: "ANDI PRATAMA", at: "2026-10-25T14:00:00.000Z" }
      ],
      created_at: "2026-10-25T13:50:00.000Z"
    });
    changed = true;
  }

  if (!state.users.some((u) => u.role === "sales_manager")) {
    state.users.push({
      id: "u-sm-1",
      name: "HENDRA WIJAYA",
      email: "salesmanager@layananpensiunan.id",
      password_hash: defaultPwdHash,
      role: "sales_manager",
      branch: "BANDUNG",
      phone: "081322003344",
      active: true,
      created_at: "2026-01-18T09:00:00.000Z"
    });
    changed = true;
  }

  if (
    !state.partner_parameters?.bank_capital ||
    state.partner_parameters.bank_capital.engine !== "capital_ps3"
  ) {
    state.partner_parameters = state.partner_parameters || {};
    state.partner_parameters.bank_capital = structuredClone(DEFAULT_PARTNER_PARAMETERS.bank_capital);
    changed = true;
  }

  if (
    !state.partner_parameters?.ams2 ||
    state.partner_parameters.ams2.plafondRoundingStep !== 100000
  ) {
    state.partner_parameters = state.partner_parameters || {};
    state.partner_parameters.ams2 = structuredClone(DEFAULT_PARTNER_PARAMETERS.ams2);
    changed = true;
  }

  if (!Array.isArray(state.parameter_migration_snapshots)) {
    state.parameter_migration_snapshots = [];
    changed = true;
  }

  if (
    !state.partner_parameters?.bank_mestika ||
    state.partner_parameters.bank_mestika.engine !== "mestika_tba"
  ) {
    state.partner_parameters = state.partner_parameters || {};
    state.partner_parameters.bank_mestika = structuredClone(DEFAULT_PARTNER_PARAMETERS.bank_mestika);
    changed = true;
  } else if (state.partner_parameters.bank_mestika.policyVersion !== MESTIKA_POLICY_VERSION) {
    if (
      !state.parameter_migration_snapshots.some(
        (s) => s.partner_key === "bank_mestika" && s.migration_id === MESTIKA_POLICY_VERSION
      )
    ) {
      state.parameter_migration_snapshots.push({
        migration_id: MESTIKA_POLICY_VERSION,
        partner_key: "bank_mestika",
        migrated_at: new Date().toISOString(),
        before_snapshot: structuredClone(state.partner_parameters.bank_mestika)
      });
    }
    state.partner_parameters.bank_mestika = resolveMestikaConfig(state.partner_parameters.bank_mestika);
    changed = true;
  }

  if (ensureBniParameterUpgrade(state)) {
    changed = true;
  }

  for (const inactiveKey of ["bank_mantap", "bank_mnc"]) {
    if (state.partner_parameters?.[inactiveKey] && state.partner_parameters[inactiveKey].active !== false) {
      state.partner_parameters[inactiveKey].active = false;
      changed = true;
    }
  }

  // Migrasi terarah & idempoten parameter BSI (PP3, PP10, PENSIUN) sesuai Bagian 5 command.md
  state.partner_parameters = state.partner_parameters || {};
  if (state.partner_parameters.schemaVersion !== BSI_SCHEMA_VERSION) {
    state.partner_parameters.schemaVersion = BSI_SCHEMA_VERSION;
    changed = true;
  }
  const currentBsi = state.partner_parameters.bsi_prapen;
  const needsBsiMigration =
    !currentBsi ||
    currentBsi.migrationId !== BSI_MIGRATION_ID ||
    currentBsi.schemaVersion !== BSI_SCHEMA_VERSION ||
    !currentBsi.products?.PP3 ||
    !currentBsi.products?.PP10 ||
    !currentBsi.products?.PENSIUN;

  if (needsBsiMigration) {
    if (
      currentBsi &&
      !state.parameter_migration_snapshots.some((s) => s.migration_id === BSI_MIGRATION_ID)
    ) {
      state.parameter_migration_snapshots.push({
        migration_id: BSI_MIGRATION_ID,
        partner_key: "bsi_prapen",
        migrated_at: new Date().toISOString(),
        before_snapshot: structuredClone(currentBsi)
      });
    }
    const { partner: migratedBsi } = buildMigratedBsiPartner(currentBsi || {});
    state.partner_parameters.bsi_prapen = migratedBsi;
    changed = true;
  }

  if (!Array.isArray(state.lead_requests)) {
    state.lead_requests = [];
    changed = true;
  }

  if (Array.isArray(state.leads) && !state.leads.some((l) => l.id === "lead-1006")) {
    state.leads.push(
      {
        id: "lead-1006",
        name: "DRS. ASEP SUNANDAR",
        nopen: "196403151988031002",
        nip: "196403151988031002",
        nik: "3273011503640003",
        birth_date: "1964-03-15",
        age: 62,
        phone: "081220112233",
        address: "Jl. Dago Asri No. 15",
        province: "Jawa Barat",
        city: "Kota Bandung",
        district: "Coblong",
        branch: "BANDUNG",
        sk_type: "Pensiun Sendiri",
        institution: "Dinas Pendidikan Kota Bandung",
        pay_office: "Bank BJB Cabang Utama",
        pension_salary: 4750000,
        status: "baru",
        follow_up_date: null,
        source: "Impor Master Taspen",
        assigned_to: null,
        assigned_name: null,
        notes: "Stok pool data prospek unassigned Cabang Bandung.",
        activities: [],
        documents: [],
        created_at: "2026-10-26T08:30:00.000Z",
        updated_at: "2026-10-26T08:30:00.000Z"
      },
      {
        id: "lead-1007",
        name: "HJ. ENI ROHAENI",
        nopen: "196805201990032001",
        nip: "196805201990032001",
        nik: "3273086005680005",
        birth_date: "1968-05-20",
        age: 58,
        phone: "081321445566",
        address: "Jl. Buah Batu No. 88",
        province: "Jawa Barat",
        city: "Kota Bandung",
        district: "Lengkong",
        branch: "BANDUNG",
        sk_type: "Prapensiun BUP 60",
        institution: "Dinas Kesehatan Prov Jabar",
        pay_office: "Bank BJB Buah Batu",
        pension_salary: 5200000,
        status: "baru",
        follow_up_date: null,
        source: "Database PNS Aktif",
        assigned_to: null,
        assigned_name: null,
        notes: "Calon debitur prapensiun ASN, siap take over/top up.",
        activities: [],
        documents: [],
        created_at: "2026-10-26T09:00:00.000Z",
        updated_at: "2026-10-26T09:00:00.000Z"
      },
      {
        id: "lead-1008",
        name: "IR. DADANG KURNIADI",
        nopen: "195908121985031004",
        nip: "195908121985031004",
        nik: "3273051208590001",
        birth_date: "1959-08-12",
        age: 67,
        phone: "081222998877",
        address: "Jl. Riau No. 104",
        province: "Jawa Barat",
        city: "Kota Bandung",
        district: "Bandung Wetan",
        branch: "BANDUNG",
        sk_type: "Pensiun Sendiri",
        institution: "Kementerian PUPR",
        pay_office: "Bank Mandiri Taspen Bandung",
        pension_salary: 4900000,
        status: "baru",
        follow_up_date: null,
        source: "Data Taspen",
        assigned_to: null,
        assigned_name: null,
        notes: "Pensiun murni, butuh dana renovasi rumah.",
        activities: [],
        documents: [],
        created_at: "2026-10-26T09:30:00.000Z",
        updated_at: "2026-10-26T09:30:00.000Z"
      },
      {
        id: "lead-1009",
        name: "NENENG HASANAH, S.PD",
        nopen: "196611041989022002",
        nip: "196611041989022002",
        nik: "3273104411660002",
        birth_date: "1966-11-04",
        age: 60,
        phone: "081399887711",
        address: "Jl. Cihampelas No. 55",
        province: "Jawa Barat",
        city: "Kota Bandung",
        district: "Coblong",
        branch: "BANDUNG",
        sk_type: "Pensiun Sendiri",
        institution: "SMKN 1 Bandung",
        pay_office: "Bank BJB Tamansari",
        pension_salary: 4300000,
        status: "baru",
        follow_up_date: null,
        source: "Impor Master Taspen",
        assigned_to: null,
        assigned_name: null,
        notes: "Baru masuk masa purna bhakti, berminat simulasi BSI / AMS2.",
        activities: [],
        documents: [],
        created_at: "2026-10-26T10:00:00.000Z",
        updated_at: "2026-10-26T10:00:00.000Z"
      },
      {
        id: "lead-1010",
        name: "MAYOR (PURN) H. ACHMAD HIDAYAT",
        nopen: "195101011974011003",
        nip: "195101011974011003",
        nik: "3273020101510001",
        birth_date: "1951-01-01",
        age: 75,
        phone: "081223456789",
        address: "Jl. Gatot Subroto No. 120",
        province: "Jawa Barat",
        city: "Kota Bandung",
        district: "Batununggal",
        branch: "BANDUNG",
        sk_type: "Pensiun ASABRI",
        institution: "TNI AD Purnawirawan",
        pay_office: "Bank BTPN Pensiun Bandung",
        pension_salary: 5800000,
        status: "baru",
        follow_up_date: null,
        source: "Database Asabri",
        assigned_to: null,
        assigned_name: null,
        notes: "Pensiunan ASABRI, siap dihubungi untuk program Platinum.",
        activities: [],
        documents: [],
        created_at: "2026-10-26T10:30:00.000Z",
        updated_at: "2026-10-26T10:30:00.000Z"
      }
    );
    changed = true;
  }

  for (const app of state.applications || []) {
    for (const d of app.checklist || []) {
      if (d.status === "lengkap") {
        d.status = "diterima";
        changed = true;
      }
    }
  }

  return changed;
}

export function getStore() {
  if (stateCache) return stateCache;
  const row = db.prepare("SELECT payload FROM kv_store WHERE collection = 'enterprise_state'").get();
  if (row?.payload) {
    try {
      const loaded = JSON.parse(row.payload);
      if (IS_PROD) validateState(loaded, { production: true });
      const changed = ensureStoreUpgrades(loaded);
      validateState(loaded, { production: IS_PROD });
      stateCache = loaded;
      if (changed) saveStore();
      return stateCache;
    } catch (error) {
      stateCache = null;
      throw new Error("APPLICATION_STATE_INVALID: data dipertahankan; pengisian ulang data demo diblokir.");
    }
  }
  if (IS_PROD) throw new Error("PRODUCTION_DATABASE_REQUIRED: state produksi tidak ditemukan.");
  stateCache = createInitialState();
  validateState(stateCache);
  saveStore();
  return stateCache;
}

let inTransaction = false;
let transactionDepth = 0;

function restoreStateInPlace(target, snapshot) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    return snapshot;
  }
  for (const key of Object.keys(target)) {
    delete target[key];
  }
  Object.assign(target, snapshot);
  return target;
}

export function saveStore() {
  if (!stateCache) return;
  validateState(stateCache, { production: IS_PROD });
  const now = new Date().toISOString();
  const payload = JSON.stringify(stateCache);
  if (inTransaction) {
    db.prepare(`
      INSERT INTO kv_store (collection, payload, updated_at)
      VALUES ('enterprise_state', ?, ?)
      ON CONFLICT(collection) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    `).run(payload, now);
    return;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`
      INSERT INTO kv_store (collection, payload, updated_at)
      VALUES ('enterprise_state', ?, ?)
      ON CONFLICT(collection) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    `).run(payload, now);
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch { /* ignore */ }
    throw err;
  }
}

export function withTransaction(workFn) {
  if (typeof workFn !== "function") {
    throw new TypeError("INVALID_TRANSACTION_CALLBACK: withTransaction memerlukan fungsi callback.");
  }
  if (workFn.constructor?.name === "AsyncFunction") {
    throw new TypeError("ASYNC_TRANSACTION_FORBIDDEN: withTransaction hanya menerima fungsi sinkron, bukan async/Promise.");
  }

  const store = getStore();
  const snapshot = structuredClone(store);
  const currentDepth = transactionDepth;
  const startedOuter = currentDepth === 0;
  const savepointName = `lp_sp_${currentDepth}`;

  if (startedOuter) {
    db.exec("BEGIN IMMEDIATE");
  } else {
    db.exec(`SAVEPOINT ${savepointName}`);
  }
  transactionDepth = currentDepth + 1;
  inTransaction = true;

  try {
    const result = workFn(store);
    if (result && (typeof result === "object" || typeof result === "function") && typeof result.then === "function") {
      throw new TypeError("ASYNC_TRANSACTION_FORBIDDEN: Callback withTransaction tidak boleh mengembalikan Promise.");
    }
    if (startedOuter) {
      validateState(stateCache, { production: IS_PROD });
      saveStore();
      db.exec("COMMIT");
      transactionDepth = 0;
      inTransaction = false;
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepointName}`);
      transactionDepth = currentDepth;
      inTransaction = transactionDepth > 0;
    }
    return result;
  } catch (err) {
    if (startedOuter) {
      try { db.exec("ROLLBACK"); } catch { /* ignore */ }
      transactionDepth = 0;
      inTransaction = false;
    } else {
      try {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepointName}`);
        db.exec(`RELEASE SAVEPOINT ${savepointName}`);
      } catch { /* ignore */ }
      transactionDepth = currentDepth;
      inTransaction = transactionDepth > 0;
    }
    stateCache = restoreStateInPlace(stateCache, snapshot);
    throw err;
  }
}

function insertAuditEventRow(entry, surface = "internal") {
  db.prepare(`
    INSERT INTO audit_events (id, surface, user_id, user_name, role, action, entity, detail, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.id,
    surface,
    entry.user_id,
    entry.user_name,
    entry.role,
    entry.action,
    entry.entity,
    entry.detail,
    entry.ip,
    entry.created_at
  );
}

export function addAuditLog(user, action, entity, detail, ip = "127.0.0.1") {
  const store = getStore();
  const entry = {
    id: `aud-${crypto.randomUUID()}`,
    user_id: user?.id || "system",
    user_name: user?.name || "System",
    role: user?.role || "system",
    action: String(action || ""),
    entity: String(entity || ""),
    detail: String(detail || ""),
    ip: String(ip || "127.0.0.1"),
    created_at: new Date().toISOString()
  };
  store.audit_logs.unshift(entry);
  if (store.audit_logs.length > 1000) store.audit_logs.length = 1000;
  insertAuditEventRow(entry, "internal");
  if (!inTransaction) {
    saveStore();
  }
}

export function addPublicAuditLog(action, entity, detail, ip = "127.0.0.1") {
  const entry = {
    id: `paud-${crypto.randomUUID()}`,
    user_id: "public-web",
    user_name: "Website Landing Page",
    role: "system",
    action: String(action || ""),
    entity: String(entity || ""),
    detail: String(detail || ""),
    ip: String(ip || "127.0.0.1"),
    created_at: new Date().toISOString()
  };
  insertAuditEventRow(entry, "public");
  return entry;
}

export function getAuditEvents({ surface = null, limit = 200 } = {}) {
  const safeLimit = Math.min(1000, Math.max(1, Number.parseInt(String(limit || 200), 10) || 200));
  if (surface) {
    return db
      .prepare("SELECT id, surface, user_id, user_name, role, action, entity, detail, ip, created_at FROM audit_events WHERE surface = ? ORDER BY created_at DESC, rowid DESC LIMIT ?")
      .all(String(surface), safeLimit);
  }
  return db
    .prepare("SELECT id, surface, user_id, user_name, role, action, entity, detail, ip, created_at FROM audit_events ORDER BY created_at DESC, rowid DESC LIMIT ?")
    .all(safeLimit);
}

export function saveUploadedFile(id, filename, mimeType, buffer) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("INVALID_FILE_ID: ID berkas unggahan wajib berupa teks non-kosong.");
  }
  db.prepare(`
    INSERT INTO uploaded_files (id, filename, mime_type, data, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, filename, mimeType, buffer, new Date().toISOString());
}

export function getUploadedFile(id) {
  return db.prepare("SELECT id, filename, mime_type, data, created_at FROM uploaded_files WHERE id = ?").get(id);
}

export function deleteUploadedFile(id) {
  return db.prepare("DELETE FROM uploaded_files WHERE id = ?").run(id);
}

export function getAllUploadedFiles() {
  const rows = db.prepare("SELECT id, filename, mime_type, data, created_at FROM uploaded_files").all();
  return rows.map((r) => ({
    id: r.id,
    filename: r.filename,
    mime_type: r.mime_type,
    created_at: r.created_at,
    data_base64: Buffer.from(r.data).toString("base64")
  }));
}

export function restoreUploadedFileFromBackup(id, filename, mimeType, dataBase64, createdAt) {
  const buffer = Buffer.from(dataBase64, "base64");
  db.prepare(`
    INSERT INTO uploaded_files (id, filename, mime_type, data, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET filename = excluded.filename, mime_type = excluded.mime_type, data = excluded.data, created_at = excluded.created_at
  `).run(id, filename, mimeType, buffer, createdAt || new Date().toISOString());
}

// ============================================================================
// ADMIN DAILY REPORT TABLES (Isolated from kv_store.enterprise_state)
// ============================================================================
function parseAdminDailyReportRow(row) {
  if (!row) return null;
  let metrics = {};
  let kendala = [];
  let tindak_lanjut = [];
  try { metrics = JSON.parse(row.metrics_json || "{}"); } catch { metrics = {}; }
  try { kendala = JSON.parse(row.kendala_json || "[]"); } catch { kendala = []; }
  try { tindak_lanjut = JSON.parse(row.tindak_lanjut_json || "[]"); } catch { tindak_lanjut = []; }
  return {
    id: row.id,
    report_date: row.report_date,
    period_mode: row.period_mode,
    admin_user_id: row.admin_user_id,
    admin_name: row.admin_name,
    admin_role: row.admin_role,
    area_key: row.area_key,
    area_label: row.area_label,
    bank_scope: row.bank_scope,
    metrics,
    kendala: Array.isArray(kendala) ? kendala : [],
    tindak_lanjut: Array.isArray(tindak_lanjut) ? tindak_lanjut : [],
    formatted_text: row.formatted_text,
    sent_channel: row.sent_channel,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function upsertAdminDailyReport(entry) {
  const now = new Date().toISOString();
  const id = entry.id || `adr-${crypto.randomUUID()}`;
  const reportDate = String(entry.report_date || "");
  const periodMode = entry.period_mode === "mtd" ? "mtd" : "daily";
  const adminUserId = String(entry.admin_user_id || "");
  const areaKey = String(entry.area_key || "ALL");

  db.prepare(`
    INSERT INTO admin_daily_reports (
      id, report_date, period_mode, admin_user_id, admin_name, admin_role,
      area_key, area_label, bank_scope, metrics_json, kendala_json, tindak_lanjut_json,
      formatted_text, sent_channel, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(report_date, period_mode, admin_user_id, area_key) DO UPDATE SET
      admin_name = excluded.admin_name,
      admin_role = excluded.admin_role,
      area_label = excluded.area_label,
      bank_scope = excluded.bank_scope,
      metrics_json = excluded.metrics_json,
      kendala_json = excluded.kendala_json,
      tindak_lanjut_json = excluded.tindak_lanjut_json,
      formatted_text = excluded.formatted_text,
      sent_channel = excluded.sent_channel,
      updated_at = excluded.updated_at
  `).run(
    id,
    reportDate,
    periodMode,
    adminUserId,
    String(entry.admin_name || ""),
    String(entry.admin_role || ""),
    areaKey,
    String(entry.area_label || ""),
    String(entry.bank_scope || "all_bank"),
    JSON.stringify(entry.metrics || {}),
    JSON.stringify(Array.isArray(entry.kendala) ? entry.kendala : []),
    JSON.stringify(Array.isArray(entry.tindak_lanjut) ? entry.tindak_lanjut : []),
    String(entry.formatted_text || ""),
    String(entry.sent_channel || "whatsapp_share"),
    now,
    now
  );

  return getAdminDailyReport({ reportDate, periodMode, adminUserId, areaKey });
}

export function getAdminDailyReport({ reportDate, periodMode = "daily", adminUserId, areaKey }) {
  const row = db.prepare(`
    SELECT id, report_date, period_mode, admin_user_id, admin_name, admin_role,
           area_key, area_label, bank_scope, metrics_json, kendala_json, tindak_lanjut_json,
           formatted_text, sent_channel, created_at, updated_at
    FROM admin_daily_reports
    WHERE report_date = ? AND period_mode = ? AND admin_user_id = ? AND area_key = ?
    LIMIT 1
  `).get(
    String(reportDate || ""),
    periodMode === "mtd" ? "mtd" : "daily",
    String(adminUserId || ""),
    String(areaKey || "ALL")
  );
  return parseAdminDailyReportRow(row);
}

export function listAdminDailyReports({ reportDate = null, periodMode = null, adminUserId = null, limit = 100 } = {}) {
  const safeLimit = Math.min(200, Math.max(1, Number.parseInt(String(limit || 100), 10) || 100));
  const where = [];
  const params = [];
  if (reportDate) {
    where.push("report_date = ?");
    params.push(String(reportDate));
  }
  if (periodMode) {
    where.push("period_mode = ?");
    params.push(periodMode === "mtd" ? "mtd" : "daily");
  }
  if (adminUserId) {
    where.push("admin_user_id = ?");
    params.push(String(adminUserId));
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const rows = db.prepare(`
    SELECT id, report_date, period_mode, admin_user_id, admin_name, admin_role,
           area_key, area_label, bank_scope, metrics_json, kendala_json, tindak_lanjut_json,
           formatted_text, sent_channel, created_at, updated_at
    FROM admin_daily_reports
    ${whereSql}
    ORDER BY report_date DESC, updated_at DESC
    LIMIT ?
  `).all(...params, safeLimit);
  return rows.map(parseAdminDailyReportRow);
}

export function getAdminReportSetting(settingKey) {
  const row = db.prepare(`
    SELECT setting_key, setting_value, updated_by_id, updated_by_name, updated_at
    FROM admin_report_settings
    WHERE setting_key = ?
    LIMIT 1
  `).get(String(settingKey || ""));
  return row || null;
}

export function setAdminReportSetting({ settingKey, settingValue, user }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO admin_report_settings (setting_key, setting_value, updated_by_id, updated_by_name, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_by_id = excluded.updated_by_id,
      updated_by_name = excluded.updated_by_name,
      updated_at = excluded.updated_at
  `).run(
    String(settingKey || ""),
    String(settingValue ?? ""),
    String(user?.id || "system"),
    String(user?.name || "System"),
    now
  );
  return getAdminReportSetting(settingKey);
}

