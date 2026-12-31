# GitHub Copilot Instructions — Layanan Pensiunan

Gunakan **Bahasa Indonesia** saat berkomunikasi dengan pemilik proyek. Patuhi [`AGENTS.md`](../AGENTS.md), [`docs/ARCHITECTURE_MAP.md`](../docs/ARCHITECTURE_MAP.md), dan [`docs/ACTIVE_WORKTREES.md`](../docs/ACTIVE_WORKTREES.md) sebagai sumber kebenaran tunggal.

## Aturan Paling Kritis (Anti-Halu)

1. **Periksa Worktree Aktif Lebih Dulu:** Jangan mengedit kode aplikasi di root checkout lama (`feat/calc-bni-20261115`). Kerjakan perubahan pada git worktree terbaru di `.ops-private/worktree-*` sesuai `docs/ACTIVE_WORKTREES.md` (dan abaikan `.ops-private/ken-finance`).
2. **Jangan Mengarang Paket `npm`:**
   - `backend/` hanya memiliki **5 paket** (`express`, `cookie-parser`, `cors`, `jsonwebtoken`, `multer`). Database memakai `node:sqlite` (`DatabaseSync`), password memakai `node:crypto` (`scrypt`), ZIP/XLSX memakai `node:zlib`, dan tes memakai `node:test`.
   - `landing/` hanya memiliki **3 paket** (`react`, `react-dom`, `lucide-react`).
   - Produksi **tidak** memakai PostgreSQL (`pg`), `better-sqlite3`, `bcrypt`, `prisma`, atau Docker.
3. **Isolasi 3 Aplikasi (`backend/`, `frontend/`, `landing/`):**
   - `landing/` **dilarang keras** mengimpor berkas dari `frontend/` dan hanya boleh memanggil `GET /api/public/config` serta `POST /api/public/leads`.
4. **State Hybrid & Cold Boot:**
   - State utama disimpan sebagai JSON di memori (`getStore()` / `saveStore()` → `kv_store.enterprise_state`) ditambah tabel relasional `uploaded_files` (BLOB), `audit_events`, dan `admin_daily_reports` / `admin_report_settings` di `backend/src/db/database.js`.
   - *Cold boot* `NODE_ENV=production` dilarang membuat data seed/demo dan dilarang menulis ke `kv_store` (gunakan normalisasi *in-memory*).
5. **RBAC, Keamanan & Tanggal WIB:**
   - Hanya ada 5 role: `super_admin`, `admin_ops`, `admin_branch`, `sales_manager`, `marketing` + isolasi `user.bank_scope === "bsi_only"`.
   - Selalu normalisasi `req.path.toLowerCase()` di guard Express (`CWE-178`), gunakan helper waktu WIB (`backend/src/utils/time-wib.js`), dan gunakan `nextUniqueDocNo()` untuk nomor dokumen.
6. **Wajib Verifikasi Otomatis:**
   - Sebelum selesai, jalankan `node ops/check-invariants.mjs` dan `node --test backend/tests/<tes-relevan>.test.mjs`. Jangan `git push` atau deploy ke VPS tanpa instruksi eksplisit pemilik.
