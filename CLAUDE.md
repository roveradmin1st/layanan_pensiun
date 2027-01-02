# CLAUDE.md — Kontrak Kerja & Peta Anti-Halu (Layanan Pensiunan)

Bahasa kerja pengguna adalah **Bahasa Indonesia**. Sebelum membaca atau mengubah kode apa pun, patuhi urutan wajib berikut:

1. **Baca Kontrak Induk & Peta Kode:**
   - [`AGENTS.md`](AGENTS.md) — Kesepakatan kerja, otorisasi, alur rilis 7 tahap, dan aturan perlindungan data produksi.
   - [`docs/ARCHITECTURE_MAP.md`](docs/ARCHITECTURE_MAP.md) — Peta GPS seluruh modul (`backend/`, `frontend/`, `landing/`), landmark baris `server.js`, skema hybrid `node:sqlite` + *in-memory store*, allowlist dependency, 5 role RBAC, dan 10 Hukum Keras Anti-Halu.
   - [`docs/ACTIVE_WORKTREES.md`](docs/ACTIVE_WORKTREES.md) — Peta git worktree aktif & baseline terbaru.

2. **Peringatan Keras Routing Worktree:**
   - Checkout root `d:\Projects\layanan_pensiunan` menahan draft historis (`feat/calc-bni-20261115`) yang **tidak boleh diedit/di-reset**.
   - Selalu bekerja di dalam worktree tugas bersih di `.ops-private/worktree-*` yang bercabang dari baseline produksi terbaru (lihat `docs/ACTIVE_WORKTREES.md`), dan jangan pernah menyentuh `.ops-private/ken-finance` (proyek berbeda).

3. **Ringkasan Invarian Anti-Halu:**
   - **Runtime:** Node `24` (`.node-version`), ESM, Express `4` + **`node:sqlite`** (`DatabaseSync`), 1 proses `fork` (`lpapp`) dengan *in-memory state* (`getStore()` / `saveStore()`). Bukan PostgreSQL, bukan Prisma, bukan Docker di produksi.
   - **Dependency Ketat:** `backend/` hanya memakai `express`, `cookie-parser`, `cors`, `jsonwebtoken`, `multer` + built-in `node:*`. `landing/` hanya memakai `react`, `react-dom`, `lucide-react` dan dilarang mengimpor `frontend/` atau memanggil `/api/*` selain `GET /api/public/config` & `POST /api/public/leads`.
   - **Keamanan & Akurasi:** Gunakan `req.path.toLowerCase()` pada semua guard Express, tanggal bisnis WIB (`todayWibIso()`), nomor dokumen `nextUniqueDocNo()`, dan nominal Rupiah bulat (`INTEGER`).

4. **Verifikasi Wajib Sebelum Klaim Selesai:**
   - Jalankan `node ops/check-invariants.mjs` dan `node --test backend/tests/<file-tes-relevan>.test.mjs` di dalam worktree aktif.
   - Jangan melakukan `git push`, `git merge`, atau deployment ke Hostinger VPS tanpa permintaan eksplisit pemilik.
