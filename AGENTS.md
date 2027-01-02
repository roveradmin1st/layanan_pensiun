# Working Agreement & Kontrak Anti-Halu Multi-AI — Layanan Pensiunan

> **⚠️ ATURAN #0 — CEK WORKTREE DULU SEBELUM BACA / EDIT KODE APA PUN!**
> 1. Folder root `d:\Projects\layanan_pensiunan` menahan draft historis (`feat/calc-bni-20261115`, Nov 2026) — **DILARANG membaca atau mengedit kode aplikasi dari root lama tersebut!**
> 2. Kerjakan tugas pada **git worktree bersih** di `.ops-private/worktree-<nama-tugas>` yang berpijak di atas commit terbaru (lihat daftar & perintah preflight di `docs/ACTIVE_WORKTREES.md`), dan **jangan pernah menyentuh `.ops-private/ken-finance`** (aplikasi keuangan terpisah).
> 3. **WAJIB BACA `docs/ARCHITECTURE_MAP.md`** sebelum menulis kode agar tidak mengarang paket `npm`, tabel database, endpoint, atau role fiktif.
> 4. Sebelum menyatakan pekerjaan selesai, **WAJIB** jalankan dari dalam worktree aktif:
>    - **Di Windows Lokal (PowerShell 5.1):**
>      - `node ops/check-invariants.mjs` *(pemeriksa cepat anti-halu < 1 detik)*
>      - `node --test backend/tests/<file-tes-relevan>.test.mjs` *(saat koding)*, lalu `npm.cmd --prefix backend test`, `npm.cmd --prefix frontend run build`, dan `npm.cmd --prefix landing run build` *(sebelum commit/push)*.
>      - **JANGAN** menjalankan `python3 ops/ci.py` di Windows native karena `ops/server_*.py` memakai modul POSIX Linux (`fcntl`, `pwd`) — `ops/ci.py` dijalankan di Linux/WSL atau GitHub Actions (`ubuntu-24.04`), dan **dilarang** menghapus `fcntl`/`pwd` dari `ops/*.py`!

---

## 1. Kesepakatan Kerja & Otorisasi (Working Agreement)

Bahasa kerja pemilik adalah **Bahasa Indonesia**. Baca `docs/ARCHITECTURE_MAP.md`, `docs/ACTIVE_WORKTREES.md`, `docs/STATUS.md` (bagian terbaru), `docs/SOP.md`, dan `docs/RUNBOOK.md` sebelum mengubah atau merilis proyek ini.

- **Jelaskan Tujuan & Cakupan Lebih Dulu:** Jelaskan tujuan dan lingkup pasti sebelum mengubah aplikasi. Untuk pertanyaan/audit murni, berikan analisis tanpa mengubah file. Jangan menyimpulkan izin `git push` / `merge` / *deploy* VPS dari izin edit lokal, dan jangan berulang kali meminta izin untuk langkah yang sudah disetujui dalam percakapan.
- **Kembangkan di Branch/Worktree Tugas Pendek:** Periksa *dirty work* lebih dulu dan jaga seluruh perubahan milik pemilik. VPS adalah target rilis; dilarang mengedit kode aplikasi yang sedang berjalan atau menjalankan tes destruktif di VPS.
- **Arsitektur Runtime Produksi:** Ubuntu `24.04` (Hostinger VPS `https://srv2284314.hstgr.cloud/` / `189.30.161.236`), Node `24` (`.node-version`), Express `4` + SQLite bawaan **`node:sqlite`**, React/Vite (`frontend/` portal internal & `landing/` SSG publik terisolasi), Nginx, PM2 sebagai `lpapp` (**tepat 1 proses backend mode `fork`** di `127.0.0.1:4000` karena state disimpan di memori proses).
- **Kode dan Data Terpisah:** Deployment tidak pernah me-reset/me-restore database (`/srv/layanan-pensiunan/shared/data/enterprise.sqlite`, kontrak `lp-production-20261109-v1`). Pertahankan seluruh data nasabah, BLOB dokumen, akun, password (`scrypt`), role, status aktif, relasi SM–Marketing, wilayah, `bank_scope`, dan parameter bank.
- **Jalur Validasi & Rilis Terbukti:**
  - Validasi lengkap menggunakan `python3 ops/ci.py` (membuat salinan database sementara; suite keamanan HTTP memutasi state dan dilarang keras diarahkan ke VPS).
  - Paket rilis dibangun di Linux dengan versi Node sesuai `.node-version` dan lockfile via GitHub Actions (`.github/workflows/validate.yml` → `runtime-release-<SHA>`).
  - Aktivasi VPS hanya melalui controller resmi *root-owned* `/usr/local/bin/lp-release` (`ops/server_release.py`) + verifikasi `ops/server_doctor.py`. **Dilarang** memakai ulang alat historis satu kali `ops/production_cutover.py` atau `/srv/layanan-pensiunan/deploy.sh`.
- **Kerahasiaan & Bukti Aktual:**
  - Dilarang mencetak `.env`, `/etc/layanan-pensiunan/runtime.env`, token, private key, nilai cookie, policy privat, atau `pm2 env` / `pm2 jlist`.
  - Status deployment berasal dari bukti aktual `server_doctor.py` / `lp-release status` dan proses `PID` `lpapp`, bukan nama folder atau chat lama. Bedakan dengan jujur antara tes lokal, GitHub Actions, dan verifikasi VPS.
- **Perlindungan Akun Produksi:** Lindungi Super Admin utama dan CEO (CEO memakai role `super_admin`), Agung Pambudi tetap pada role `sales_manager` (aktif sesuai konfirmasi pemilik), serta pertahankan seluruh akun `admin_ops` dan `admin_branch`. Pilih akun berdasarkan ID/email eksak, jangan pernah *fuzzy matching* nama.

---

## 2. Alur Baku 7 Tahap & Rujukan Cepat Dokumen

**`pengembangan → pengujian → GitHub → CI berhasil → deployment saat diminta pemilik → verifikasi → catat versi`**

| Dokumen | Fungsi & Kapan Dibaca |
| :--- | :--- |
| `docs/ARCHITECTURE_MAP.md` | **Peta kode anti-halu:** allowlist paket `npm`, skema hybrid `kv_store` + SQLite, 5 role + `bsi_only`, landmark baris `server.js`, & 10 hukum keras. |
| `docs/ACTIVE_WORKTREES.md` | **Peta branch & worktree:** titik tolak baseline terbaru (`a8c3abf`+) serta checkpoint kalkulator yang sedang ditunda (`Mantap`, `Mantara`). |
| `docs/STATUS.md` | Catatan status bertanggal & receipt verifikasi terbaru (baca 100 baris paling bawah untuk rilis terakhir, bagian atas untuk peta server). |
| `docs/SOP.md` & `docs/RUNBOOK.md` | SOP kolaborasi harian, perlindungan data produksi, dan perintah operasional `lp-release` / backup GPG / `server_doctor.py`. |
| `Blue_Print/command.md` | Instruksi dinamis lokal pemilik *(periksa banner atasnya: pastikan instruksi ditujukan untuk `layanan-pensiunan`, bukan proyek terpisah `ken-finance`)*. |

---

## 3. Ringkasan Pagar Anti-Halu (Detail Lengkap di `docs/ARCHITECTURE_MAP.md`)

1. **Allowlist Paket Ketat:** `backend/` **hanya** memiliki 5 dependency (`express`, `cookie-parser`, `cors`, `jsonwebtoken`, `multer`) + modul `node:*` Node 24 (`node:sqlite`, `node:crypto`, `node:zlib`, `node:test`). `landing/` **hanya** memakai `react`, `react-dom`, `lucide-react`. Jangan mengarang import library eksternal.
2. **Isolasi `landing/` vs `frontend/`:** `landing/` dilarang mengimpor berkas dari `frontend/` dan hanya boleh memanggil `GET /api/public/config` serta `POST /api/public/leads`.
3. **5 Role Sah & Scope:** `ROLES = ["super_admin", "admin_ops", "admin_branch", "sales_manager", "marketing"]` (tidak ada role `admin`, `ceo`, atau `user`; isolasi BSI memakai `user.bank_scope === "bsi_only"`).
4. **Invarian Keamanan & Bisnis:** Selalu normalisasi `req.path.toLowerCase()` pada guard Express (`CWE-178`), gunakan tanggal bisnis WIB (`todayWibIso()`), gunakan `nextUniqueDocNo()` untuk penomoran dokumen, jaga *cold boot* produksi tetap *read-only* terhadap `kv_store`, dan gunakan sintaks PowerShell 5.1 yang sah di Windows (`; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`, bukan `&&`).
