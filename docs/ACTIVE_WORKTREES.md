# Peta Worktree, Baseline Produksi & Checkpoint Tertunda

> **Penting untuk Semua AI Agent:**
> Karena workspace ini menggunakan pola **Git Worktree** di bawah `.ops-private/`, selalu periksa tabel ini dan jalankan perintah *preflight* sebelum membaca atau mengubah kode.

---

## 1. Perintah Preflight Wajib di Awal Sesi (Windows PowerShell 5.1)

```powershell
git -C d:\Projects\layanan_pensiunan worktree list
git -C d:\Projects\layanan_pensiunan for-each-ref --sort=-committerdate refs/heads --format="%(committerdate:short) %(objectname:short) %(refname:short)" | Select-Object -First 8
```

---

## 2. Status Folder Utama & Worktree Penting (Per 31 Desember 2026)

| Lokasi | Branch & Basis | Status & Aturan untuk AI |
| :--- | :--- | :--- |
| `.ops-private/worktree-ai-guardrails-20261231` | `chore/multi-ai-guardrails-20261231` (di atas `a8c3abf`) | **BASELINE TERBARU & BERSIH (Rekomendasi Titik Tolak Fitur Baru).** Memuat seluruh rilis s.d. 31 Des 2026 (`fix/leads-purge-sanitization-20261231`) + paket lengkap Multi-AI Anti-Halu Kit & `ops/check-invariants.mjs`. |
| `.ops-private/worktree-leads-purge-hardening-20261231` | `fix/leads-purge-sanitization-20261231` (`a8c3abf`) | Rilis fitur 31 Des 2026 (Safe Lead Purge, CSV/Input Hardening, Dependency Security `0` vuln, Landing Tahun Baru 2027, 20-route SEO SSG, Anti-AI-Slop Portal & Landing, Daily Report Admin). |
| `d:\Projects\layanan_pensiunan` *(Root Checkout)* | `feat/calc-bni-20261115` (`52e56f2`, **dirty**) | **JANGAN EDIT KODE APLIKASI DI SINI!** Folder root ini sengaja tidak di-reset untuk mengamankan perubahan lokal historis BNI Nov 2026. Hanya berkas pintu masuk instruksi AI (`AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursor/rules/`) yang disinkronkan di sini agar IDE otomatis memuat aturan terbaru. |
| `.ops-private/worktree-mantap-20261125` | `feat/calc-mantap-sipinpen-sieman-20261125` (di atas `abfccbd`, **dirty**) | **CHECKPOINT TERTUNDA — Kalkulator Bank Mandiri Taspen (`MANTAP_POLICY_VERSION = "mantap-ceo-20261127-v2"`).** Menunggu kelanjutan Uji Akhir & ACC Final CEO. Jangan dihapus/ditimpa; saat ACC turun wajib di-*rebase* ke baseline terbaru (menyertakan perbaikan Mestika `20bbadd` & rilis Des 2026). |
| `.ops-private/worktree-mantara-20261202` | `feat/calc-mantara-20261202` (di atas `20bbadd`, **dirty**) | **CHECKPOINT TERTUNDA — Kalkulator Mantara.** Memiliki perubahan lokal belum di-commit; jangan dihapus atau di-reset tanpa instruksi pemilik. |
| `.ops-private/worktree-ui-anti-slop-20261223` | `refactor/ui-anti-slop-portal-20261223` (di atas `e98db70`, **dirty**) | Worktree kerja refaktor `landing/` 24 Des 2026 (perubahan co-branding PT KEN, kontras `#046C4E`, dan maskot 1-`<img>` sudah terintegrasi ke lini rilis `a21cdb3` → `a8c3abf`, namun worktree lokal dipertahankan sampai pemilik meminta pembersihan). |
| `.ops-private/ken-finance` | Repo terpisah (`fix/auth-hardening-mfa-ux-20261231`) | **PROYEK BERBEDA (Sistem Keuangan Internal PT KEN).** Dilarang keras disentuh saat mengerjakan tugas `layanan-pensiunan`. |

---

## 3. Catatan Kontrak Kalkulator Penting (Agar Tidak Regresi Saat Merge/Rebase)

1. **Bank Mestika (`TBA-MSTK`, Commit `20bbadd` — Sudah Masuk di Baseline Terbaru):**
   - `MESTIKA_POLICY_VERSION = "tba-mstk-20261127-v2"`: `Reguler` (`10%` p.a., biaya `22%`) untuk usia `< 66 tahun` (`regulerMaxAgeYears: 66`); `Reguler Plus` (`12%` p.a., biaya `22%`) untuk usia `>= 66 tahun`.
   - Usia `>= 69 tahun` (selama sisa tenor ke `79 thn 11 bln` > `0`) **tidak ditolak** (`overall_ok: true`), hanya menampilkan **Notice Ketentuan Usia** (`age_notice: true`).
   - Sisa bulan tenor memakai `datedifMonthsCalendar()`; normalisasi DB lama (`65` → `66`) ditangani *in-memory* oleh `resolveMestikaConfig()`.
2. **Bank Mandiri Taspen (Draft Tertunda di `.ops-private/worktree-mantap-20261125`):**
   - Bebas istilah internal Excel (`Si Pin-Pen`, `Dragonite`, `Si EMan`, `(P63)`, `Core Banking Guard`, `Subsidi Bank`, `Flagging`, `SE BUS.PBU`).
   - 2 dasar penghasilan (`"mutasi"` DSR maks `87%` vs `"idpb"` DSR maks `95%`), Prapensiun minimal 3 tahun (`<= 36 bln`) sebelum BUP, Pensiun usia pengajuan `< 68 tahun` (hard reject `>= 68`) & lunas maks `75 tahun`, bunga berjenjang `< Rp200 Jt` = `10,95%` p.a. dan `Rp200 Jt–Rp500 Jt` = `9,39%` p.a.
   - Hanya lanjutkan di `.ops-private/worktree-mantap-20261125` bila pemilik secara eksplisit meminta melanjutkan sesi Uji Akhir CEO Mandiri Taspen.
