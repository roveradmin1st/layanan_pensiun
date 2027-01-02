# Peta Arsitektur & Kontrak Kode Anti-Halu — Layanan Pensiunan

> **Bacaan Wajib Semua Model AI (Termasuk Model Ringan / Gratisan)**
> Dokumen ini adalah peta GPS kode aktual per baseline `a8c3abf` (**31 Desember 2026**). Jangan menebak nama file, tabel database, role, atau paket `npm` di luar yang tertulis di sini.

---

## 1. Ringkasan Arsitektur Runtime (3 Aplikasi dalam 1 Repo)

| Paket | Lokasi | Stack Aktual | Aturan Isolasi Keras |
| :--- | :--- | :--- | :--- |
| **Backend API** | `backend/` | Node.js `24` (`.node-version`), ESM (`"type": "module"`), Express `4`, SQLite native **`node:sqlite`** (`DatabaseSync`) | **HANYA 1 proses `fork`** (`lpapp` di `127.0.0.1:4000`) karena state utama di-cache di memori proses. **HANYA 5 paket npm** (lihat Bagian 2). |
| **Portal Internal (CRM)** | `frontend/` | React `18`, Vite `5`, Tailwind CSS `3`, Radix UI, Axios, React Router `v7` (`BrowserRouter`) | Memanggil `/api/*` melalui `frontend/src/lib/api.js` (`withCredentials: true` + header CSRF `X-Requested-With: XMLHttpRequest`). |
| **Landing Page Publik + SEO SSG** | `landing/` | React `18`, Vite `5` + Prerender SSG 20 rute (`landing/scripts/prerender.mjs`), Tailwind CSS `3`, `lucide-react` | **100% terisolasi dari `frontend/`**. Dilarang mengimpor `frontend/src/*`. Hanya boleh memanggil **`GET /api/public/config`** dan **`POST /api/public/leads`** (Vhost publik Nginx menolak `/api/*` lain dengan `404`). |

- **Bukan PostgreSQL & Bukan Docker di Produksi:** Berkas `database/schema.postgres.sql`, `docker-compose.yml`, serta `index.html` + `assets/` di root adalah artefak rancangan awal/legacy. **Jangan** menulis query PostgreSQL (`pg`, `$1`, `TIMESTAMPTZ`) atau mengubah Docker untuk fitur produksi.
- **Target Server Produksi Aktual:** **Hostinger VPS KVM 2** (`https://srv2284314.hstgr.cloud/` / `189.30.161.236`, Ubuntu `24.04`, user layanan `lpapp`, rilis dikelola root controller `/usr/local/bin/lp-release` & diverifikasi `ops/server_doctor.py`). IP lama `139.190.106.136` (Biznet Gio) sudah pensiun sejak migrasi DRP 17 Des 2026.

---

## 2. Daftar Putih Dependensi (`npm` Allowlist — Dilarang Mengarang Import!)

Model AI **DILARANG KERAS** melakukan `import` paket yang tidak ada di daftar berikut:

1. **`backend/package.json` (HANYA 5 paket runtime):**
   - `express`, `cookie-parser`, `cors`, `jsonwebtoken`, `multer`
   - **Gunakan modul bawaan Node 24 untuk sisanya:**
     - Database SQLite → `import { DatabaseSync } from "node:sqlite"` (**BUKAN** `better-sqlite3`, `sqlite3`, `pg`, `prisma`, `sequelize`, `knex`).
     - Hashing password & token → `node:crypto` (`scrypt`, `randomBytes`, `timingSafeEqual` di `backend/src/security/passwords.js` — **BUKAN** `bcrypt` / `bcryptjs`).
     - Arsip `.zip` & parser `.xlsx` → `node:zlib` (`backend/src/utils/zip-builder.js` & `lead-import-parser.js` — **BUKAN** `adm-zip`, `jszip`, `xlsx`, `exceljs`).
     - HTTP/Testing → `node:test`, `node:assert/strict`, `fetch` bawaan Node 24 (**BUKAN** `jest`, `mocha`, `supertest`, `axios` di backend).
     - Tanggal WIB & ID → `backend/src/utils/time-wib.js` & `crypto.randomUUID()` (**BUKAN** `moment`, `dayjs`, `date-fns`, `uuid`).
2. **`landing/package.json` (HANYA 3 paket runtime):**
   - `react`, `react-dom`, `lucide-react` (**BUKAN** `axios`, `react-router-dom`, atau komponen `../frontend/src/*`).
3. **`frontend/package.json`:**
   - React 18, `react-router-dom`, `axios`, `@tanstack/react-query`, `lucide-react`, `recharts`, `sonner`, `clsx`, `tailwind-merge`, `class-variance-authority`, dan komponen `@radix-ui/*` yang sudah terdaftar di `frontend/package.json`.

---

## 3. Arsitektur Data Hybrid (`node:sqlite` + In-Memory Store)

Kontrak data produksi: **`lp-production-20261109-v1`** pada file `backend/data/enterprise.sqlite` (mode `WAL`).
Penyimpanan dibagi menjadi **2 mekanisme** di `backend/src/db/database.js`:

### A. State JSON di Memori (`kv_store` → `collection = 'enterprise_state'`)
- Dibaca lewat **`getStore()`** (mengembalikan objek di memori) dan disimpan ke SQLite lewat **`saveStore()`** atau **`withTransaction((store) => { ... })`**.
- **9 Koleksi Array Wajib (`backend/src/db/state-schema.js`):**
  `users`, `leads`, `lead_requests`, `applications`, `simulations`, `claims`, `imports`, `audit_logs`, `parameter_proposals`
  *(ditambah objek `meta` dan `partner_parameters`)*.
- **Aturan Cold-Boot Produksi (Sangat Kritis):**
  - Saat `NODE_ENV === "production"`, `database.js` **menolak jalan** bila file SQLite hilang/rusak (`PRODUCTION_DATABASE_REQUIRED` / `PRODUCTION_DATABASE_INVALID`) dan **tidak pernah membuat seed/demo user**.
  - Saat *cold boot* produksi, **jangan pernah menulis/memutasi `kv_store`**. Bila ada penambahan parameter bank/kebijakan baru, buat fungsi **normalisasi in-memory** (contoh: `resolveMestikaConfig()` di `default-parameters.js` atau `getBniFleksiConfig()` di `bni-product-config.js`).

### B. Tabel SQLite Relasional Terpisah (di file `enterprise.sqlite` yang sama)
1. `uploaded_files (id, filename, mime_type, data BLOB, created_at)` → Dokumen KTP/SK/bukti klaim disimpan sebagai BLOB (`saveUploadedFile`, `getUploadedFile`, `deleteUploadedFile`).
2. `audit_events (id, surface, user_id, user_name, role, action, entity, detail, ip, created_at)` → Log audit append-only (`addAuditLog`, `addPublicAuditLog`).
3. `admin_daily_reports` & `admin_report_settings` → Riwayat laporan harian WA Admin & link grup WA (`upsertAdminDailyReport`, `listAdminDailyReports`, `getAdminReportSetting`, `setAdminReportSetting`).

---

## 4. Kontrak Role (RBAC), Cakupan Cabang, & Isolasi BSI

Hanya ada **5 string `role`** yang sah di `state-schema.js` (jangan mengarang role `admin`, `ceo`, `user`, atau `bsi_only` sebagai `user.role`!):

| `user.role` | Peran Bisnis | Helper & Batas Akses |
| :--- | :--- | :--- |
| `super_admin` | Super Admin & CEO | Akses global lintas cabang & seluruh mitra bank; satu-satunya yang berhak menyetujui proposal parameter bank & pengaturan grup WA laporan harian. |
| `admin_ops` | Admin Operasional Pusat | Akses lintas cabang (`isGlobalBranchScope` = `true`), kelola user, impor/distribusi/hapus aman leads, verifikasi dokumen, klaim `APPROVED` → `PAID`, audit log, laporan harian. |
| `admin_branch` | Admin Cabang | Termasuk `isPortalAdmin` & `isAdmin`, tetapi **terkunci pada cabangnya sendiri** (`canAccessBranch`) dan tunduk pada `bank_scope`. |
| `sales_manager` | Sales Manager (SM) | Mengelola tim `marketing` bawahannya (`isMarketingInSmTeam`) **DAN** memiliki jalur pengajuan/leads langsung (**Direct SM**: `owner_type: "sales_manager"`), terisolasi penuh dari SM lain di cabang yang sama (`isOwnedByAnotherSm`). |
| `marketing` | Petugas Marketing | Hanya mengakses leads yang ditugaskan kepadanya / referral miliknya, meminta data (`lead_requests`), membuat simulasi, draft/pengajuan kredit, dan mengajukan klaim insentif. |

- **Isolasi `bank_scope: "bsi_only"`:** Akun dengan `user.bank_scope === "bsi_only"` (mis. Admin Cabang BSI) **hanya** boleh melihat parameter, simulasi, leads, pengajuan, klaim, dan angka laporan milik mitra **`bsi_prapen`** (`canAccessBank`, `canBsiUserAccessLead`).
- **Alias Cabang Pematangsiantar:** String cabang legacy `PEMATNGSIANTAR` dan `BSI SIANTAR 2` otomatis dinormalisasi ke wilayah `PEMATANGSIANTAR` (`backend/src/config/branches.js`), dengan `bank_scope` tetap terpisah.

---

## 5. Peta File & Landmark Baris (Gunakan `StartLine`–`EndLine`, Jangan Baca Utuh!)

Untuk file berukuran besar (>300 baris), baca hanya rentang baris yang dibutuhkan:

### A. `backend/src/server.js` (~7.700 baris — Monolit Router & Guard)
| Rentang Baris | Isi / Tanggung Jawab |
| :--- | :--- |
| `1 – 305` | Konstanta, CORS, limit body JSON (`8kb` auth/public, `128kb` API), security headers, `nextUniqueDocNo()`, Public Surface Guard (`X-LP-Surface`), `/api/public/config`, `/api/public/leads`, CSRF guard (`X-Requested-With`), normalisasi `req.path.toLowerCase()`. |
| `308 – 454` | Cookie sesi JWT (`HttpOnly`, `Secure` di prod), `requireAuth`, `requireRoles`, rate limiter login/sandi, `validateDomicileCityForBranch`. |
| `458 – 870` | Helper RBAC & isolasi (`canAccessBranch`, `canAccessBank`, `canAccessLead`, `canAccessSimulation`, `canAccessApplication`, `canAccessClaim`, `scopeLeads`). |
| `875 – 1016` | Endpoint `/api/auth/*` (`login`, `quick-role` khusus non-prod, `logout`, `refresh`, `me`, `domicile`, `change-password`, `forgot-password`, `reset-password`). |
| `1020 – 1309` | Endpoint `GET /api/dashboard` (agregasi KPI sesuai role, cabang, & `bank_scope`). |
| `1314 – 2286` | `/api/bsi-pensiun`, `GET /api/banks`, `GET /api/calc/limits` (wajib paritas 5 role kecuali `bsi_only`), `/api/calc/params/*` & dual-control proposal parameter. |
| `2310 – 4175` | `POST /api/calc/max`, `POST /api/calc/preview`, serta CRUD & ekspor PDF/SVG `/api/simulations/*`. |
| `4179 – 5200` | `/api/leads/*` (list, filter, assign, auto-distribute, recall, pilih kota, `bulk-delete` & `DELETE /api/leads/:id` dengan guard `HTTP 409 LEAD_PROTECTED`, aktivitas, dokumen) & `/api/lead-requests/*`. |
| `5203 – 5565` | `/api/imports/*` (impor massal `.xlsx` multi-sheet & `.csv` via `lead-import-parser.js`). |
| `5566 – 6400` | `/api/applications/*` (pipeline 8 tahap, simpan draft 2-lapis `/draft`, unggah/preview/review dokumen terikat versi & SHA-256, unduh `.zip`). |
| `6402 – 6818` | `/api/claims/*` (`APPROVED` terpisah dari `PAID`; pencairan wajib bukti transfer & kecocokan nominal). |
| `6820 – 7228` | `/api/users/*` (manajemen akun, aktivasi, relasi SM–Marketing, domisili/cabang). |
| `7230 – 7443` | `/api/admin-reports/*` (generator & riwayat Daily Report Admin WhatsApp). |
| `7445 – 7700` | `/api/audit-logs`, `/api/audit-events`, `/api/backup` (`403` di prod), dan fallback SPA. |

### B. Modul Backend Pendukung (`backend/src/`)
- **Config Mitra Bank:**
  - `config/default-parameters.js` → Master parameter `ams2`, `bsi_prapen`, `bank_capital`, `bank_mantap`, `bank_mnc`, `bank_bni`, `bank_mestika` + `resolveMestikaConfig()`.
  - `config/bsi-product-config.js` & `config/bsi-pensiun-simas-20260629.js` → Skema v2 BSI (`PP3`, `PP10`, `PENSIUN`) & tabel premi Simas Jiwa.
  - `config/bni-product-config.js` → Konfigurasi BNI Fleksi Pensiun & Pra-Pensiun.
  - `config/branches.js` → Master cabang, kota/kabupaten, dan normalisasi alias cabang.
- **Engines:**
  - `engines/calc-engine.js` (~4.500 baris) → `calculateMax` (`L2407`), `calculatePreview` (`L2877`), `evaluateBsiScenario` (`L1775`), `datedifMonthsCalendar` (`L88`), `generateSimulationPdfBuffer` (`L3542`), `generateSimulationSvgBuffer` (`L4364`).
  - `engines/bni-calc-engine.js` → Engine kalkulator BNI Fleksi.
  - `engines/bsi-pensiun-preview.js` → Validasi kalkulator BSI Pensiun Berkah.
  - `engines/lead-distribution-engine.js` → Mesin auto-distribusi berbasis produktivitas & recall leads.
- **Routes Terpisah, Security & Utils:**
  - `routes/public-leads.js` → Validasi publik `POST /api/public/leads`, persetujuan UU PDP (`UU-PDP-2026-v1`), anti-spam, atribusi `?ref=`.
  - `routes/bsi-pensiun-preview.js` → Sub-router `/api/bsi-pensiun`.
  - `security/passwords.js` (`scrypt`), `security/login-limiter.js`, `security/application-documents.js`.
  - `utils/time-wib.js` (`todayWibIso`, `yearMonthWibCompact`), `utils/lead-import-parser.js` (`.xlsx`/`.csv` + sanitasi CSV injection), `utils/zip-builder.js` (PKZIP murni `node:zlib`), `utils/admin-report-builder.js`, `utils/referral.js`.

### C. Frontend Portal (`frontend/src/`) & Landing Publik (`landing/src/`)
- **Rute Portal (`frontend/src/App.js`):** `/login` (dengan `InstallGate` PWA), `/install`, `/lupa-sandi`, `/reset-password`, `/dashboard`, `/leads`, `/permintaan-data`, `/impor`, `/kalkulator`, `/kalkulator/bsi-pensiun-validasi`, `/simulasi`, `/progress`, `/klaim`, `/laporan-admin`, `/pengguna`, `/audit`, `/pengaturan`.
- **Halaman Besar Frontend (baca bertarget!):** `pages/Calculator.jsx` (~7.400 baris) + `components/calc/ResultView.jsx` (~1.900 baris), `pages/Settings.jsx`, `pages/Progress.jsx`, `pages/Leads.jsx`, `pages/AdminAutoReport.jsx`.
- **Landing Publik (`landing/src/`):** `App.jsx` (form lead publik + `?ref=` + sakelar `SEASONAL_THEME_2027`), `components/GameIntro.jsx` (maskot Peni 1 elemen `<img>` bebas ghosting), `components/CorporateView.jsx` (co-brand PT KEN, kontras WCAG AA `#046C4E`), `components/IndonesiaBranchMap.jsx`, `components/SeoRouteView.jsx` + `config/seo-routes.js` (20 halaman SSG).

---

### D. Kontrak dashboard dan koreksi pengajuan (cabang `fix/dashboard-progress-20270101`)

- `backend/src/utils/application-predicates.js` menyatukan status efektif: batal (`cancelled_at`) → ditolak (`rejected` atau tahap `ditolak`) → draft (`is_draft` atau `pending.type === "draft"`) → tahap yang tersimpan. Hanya `isBookingLiveApp` menandakan booking aktif; jangan gunakan `stage_index` atau sisa objek booking sebagai bukti. Berlaku untuk KPI, produktivitas, laporan dan kelayakan klaim. Status lead dihitung ulang saat tindakan relevan dari seluruh pengajuan tidak batal, dengan prioritas booking sah, aktif, ditolak, lalu draft. Tidak ada penulisan ulang saat startup.
- `GET /api/dashboard` menyaring data menurut role, cabang, tim dan bank sebelum memanggil `backend/src/utils/dashboard-metrics.js`. `as_of_wib` dan `period` menandai kalender laporan. `growth`/`growth_30d` berisi 30 hari (`baru`, `kumulatif` termasuk saldo awal). `financial_trend` berisi enam bulan termasuk bulan berjalan. Booking memakai `booking.date` atau `stage_data.booking_live.date`; klaim `PAID` memakai `paid_at`. Transaksi tanpa tanggal valid tidak diberi tanggal hari ini. Semua `PAID` dalam cakupan tetap merupakan biaya sepanjang waktu, juga untuk pengajuan ditolak atau tidak ditemukan.
- `financials.mtd_booking_volume` dan `mtd_booking_count`, realisasi target, rincian bank/cabang serta `mtd_paid_incentives` hanya bulan berjalan sampai hari ini WIB. `total_booking_volume`, `booking_count`, `total_paid_incentives` dan peringkat marketing aktif adalah sepanjang waktu; `aktivitas_7h` hanya tujuh hari kalender non-sistem. Target pusat Rp5 miliar, cabang Rp1 miliar, SM Rp500 juta dan marketing Rp250 juta. Hanya pusat mendapat estimasi imbal jasa 4% dan laba setelah insentif (dapat negatif), bukan laporan laba akuntansi.
- `super_admin` (termasuk CEO) dan `admin_ops` dalam cakupan mendapat kapabilitas koreksi penuh dan `correction_state`; role pemilik lain hanya mendapat `{ correction_state, can_reopen }` untuk aksi `reopen_application` pada pengajuan ditolak. `POST /api/applications/:id/action` menerima `correct_booking_rejected`, `cancel_application` (opsional `dummy: true`, bawaan false), `restore_application`, serta `reopen_application` (menyalin pengajuan ditolak ke pengajuan baru di `upload_dokumen` lengkap dengan BLOB dokumen baru). Kirim `note` 5–240 karakter, `confirm_app_no` persis dan `expected_state` dari respons terakhir. `DELETE /api/applications/:id` memakai `reason` sebagai ganti `note`. HTTP 409 `APPLICATION_PROTECTED`: tampilkan alasan dan baca ulang data, jangan mengulangi mutasi otomatis. Klaim aktif, status asing dan bukti pembayaran mengunci tindakan; pemulihan tidak boleh membuat booking kedua untuk lead yang sama.
- Koreksi menjadi ditolak menyimpan `prior_booking` internal, menonaktifkan booking dan mencatat tahap penolakan. Batal menyimpan tahap, dokumen, relasi dan histori; filter `stage=cancelled` khusus pusat. Hapus permanen (`DELETE /api/applications/:id`) hanya untuk data uji (`is_dummy === true`) yang sudah dibatalkan tanpa klaim (baik aktif, `PAID`, maupun `REJECTED`) dan tanpa referensi pengajuan ulang aktif; penghapusan membersihkan BLOB dokumen eksklusif `uploaded_files` dan melepas tautan simulasi tanpa menghapus data simulasi. Tidak ada force, massal atau cascade. Nomor tersimpan di `meta.purged_application_numbers`; riwayat tindakan dan audit atomik. Kontrak data tetap `lp-production-20261109-v1`.

## 6. Sepuluh Hukum Keras Anti-Halu (Wajib Dipatuhi Sebelum Menulis Kode)

1. **Cek Worktree Dulu:** Jangan pernah mengedit kode di folder root `d:\Projects\layanan_pensiunan` yang masih menahan draft lama `feat/calc-bni-20261115`. Bekerjalah di worktree tugas aktif di `.ops-private/worktree-*` (lihat `docs/ACTIVE_WORKTREES.md`).
2. **Nol Paket Fiktif:** Jangan menambah `import` di luar `package.json` masing-masing folder (`backend` = 5 paket + `node:*`; `landing` = 3 paket).
3. **Isolasi Penuh `landing/`:** Jangan mengimpor apa pun dari `frontend/` ke `landing/`, dan jangan memanggil `/api/*` selain `/api/public/config` & `/api/public/leads` dari `landing/`.
4. **Normalisasi Path Lowercase (`CWE-178`):** Di setiap middleware/guard keamanan Express, selalu gunakan `const lowerPath = req.path.toLowerCase()` (jangan `req.path.startsWith("/api/")` mentah karena `/API/...` dapat mem-bypass guard case-sensitive).
5. **Waktu Bisnis WIB (`Asia/Jakarta`):** Jangan memakai `new Date().toISOString().slice(0, 10)` untuk tanggal bisnis/usia/laporan (meleset 1 hari pukul `00:00–06:59 WIB`). Gunakan `todayWibIso()` dari `backend/src/utils/time-wib.js` atau formatter tanggal lokal WIB.
6. **Penomoran Dokumen Anti-Bentrok:** Gunakan `nextUniqueDocNo()` untuk nomor `DRF-`, `SIM-`, `APP-`, `REQ-`, `CLM-` (jangan memakai `array.length + 1` yang bentrok setelah penghapusan data).
7. **Presisi Uang & Sanitasi Input:** Simpan dan hitung nominal Rupiah sebagai bilangan bulat (`Math.round` / `roundHalfUp`), tolak angka negatif (`validateNonNegativeFields`), dan sanitasi teks/nama dari karakter kontrol, `< >`, serta formula CSV (`=`, `+`, `-`, `@`).
8. **Paritas 5 Role Kalkulator:** Perubahan parameter operasional mitra bank wajib diekspor konsisten melalui `GET /api/calc/limits` untuk seluruh 5 role (`super_admin`, `admin_ops`, `admin_branch`, `sales_manager`, `marketing`), sambil menjaga isolasi `bsi_only`.
9. **Disiplin PowerShell 5.1 (Windows Lokal):** Gunakan `npm.cmd` / `npx.cmd` dan rangkai perintah dengan `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }` (**jangan pernah** memakai `&&` atau utilitas bash `head`/`tail`/`grep`/`rm -rf` di PowerShell 5.1).
10. **Verifikasi Wajib Sebelum Klaim Selesai (Bedakan Windows Lokal vs Linux CI!):**
    - **Di Windows Lokal (PowerShell 5.1):** Jalankan `node ops/check-invariants.mjs` (< 1 detik) dan `node --test backend/tests/<file-tes-relevan>.test.mjs` (saat iterasi), serta `npm.cmd --prefix backend test`, `npm.cmd --prefix frontend run build`, dan `npm.cmd --prefix landing run build` sebelum commit/push. *(Jika worktree baru belum memiliki `node_modules`, jalankan `npm.cmd --prefix backend ci --omit=dev`, dll.).*
    - **Jangan Jalankan `python3 ops/ci.py` di Windows Native:** Skrip `ops/server_*.py` sengaja memakai modul khusus Linux (`fcntl`, `pwd`) untuk *file-locking* & *privilege check* Ubuntu 24.04 (`validate.yml` GitHub Actions / WSL). **Dilarang keras** mengubah/menghapus `fcntl` atau `pwd` di `ops/*.py` hanya agar jalan di Windows!
