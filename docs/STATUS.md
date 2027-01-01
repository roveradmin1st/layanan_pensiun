# Status Server dan Kesiapan Operasional — Layanan Pensiunan

Tanggal acuan konteks server terkini: **17 Desember 2026** (Migrasi produksi darurat pasca-outage ransomware Biznet Gio 14–17 Des 2026 ke **Hostinger VPS KVM 2** `srv2284314.hstgr.cloud` / `189.30.161.236` telah **LIVE dan terverifikasi penuh** pada commit `a9e029fb1c8eb296c187aa7250a92af607e1a52b` dengan `status=active_verified`, `alignment=aligned`, `PID 10790` sebagai `lpapp`, serta **`18/18 server_doctor.py` LULUS (`server_checks_passed: true`)** di `https://srv2284314.hstgr.cloud/`).
Dasar fakta server: hasil pelaporan controller VPS (`lp-release` / `ops/server_release.py`) per 15 November 2026, verifikasi commit pada repository `https://github.com/roveradmin1st/layanan_pensiun.git`, serta catatan hardening host VPS per **22 November 2026**. Catatan audit sebelumnya (8–9 November 2026 pada rilis `c76e823`/`fe1025a`) dan persiapan awal (7 November 2026) dipertahankan di bawah sebagai riwayat historis bertanggal.

## 1. Kondisi Server Aktual yang Terkonfirmasi (Sinkronisasi 15–22 November 2026)

- **Baseline Produksi Aktif & Terverifikasi (`lp-release`):** Commit `6a791a34b4f90111fabe3e5ce55fef08a8395913` (`feat/repeatable-deployment-20261109`, `lp-release v1.1.0`, kontrak data `lp-production-20261109-v1`, controller melaporkan `status=active_verified`, `alignment=aligned`, `database_healthy=true`).
- **Posisi Branch `origin/main`:** `52ac0b883d903bca2dd35c3dd3ca43a8243d662f` (branch lama; jangan dipakai sebagai baseline produksi maupun pengembangan).
- **Proses, Runtime & Database Produksi Persisten:**
  - Layanan `layanan-pensiunan-api` berjalan di PM2 sebagai user `lpapp` (satu instance mode *fork*, Node `24.22.2`) pada `127.0.0.1:4000` di balik Nginx HTTPS (`https://139.190.106.136/`).
  - Membuka `/srv/layanan-pensiunan/shared/data/enterprise.sqlite` (+ `-wal` dan `-shm`) dengan dokumen BLOB tersimpan di dalam SQLite.
- **Hardening Host, Backup Offsite & Kapasitas Disk VPS (22 November 2026):**
  - **Ekspor Offsite & Uji Pemulihan Produksi:** Ekspor backup produksi terenkripsi GPG ke laptop pemilik + *restore drill* terisolasi atas snapshot `scheduled-20261122T121509Z-63b55ad7` **LULUS 100%**.
  - **Kapasitas Disk:** Pemangkasan manual 305 folder backup `scheduled-*` lama dan pembersihan 9 folder UAT/staging lama selesai; ruang bebas disk VPS menjadi **`44,26 GiB`** (**`23%` terpakai**).
  - **Hardening Host (`H-1` s.d. `H-4`):**
    - Izin `/var/lib/layanan-pensiunan/.pm2/dump.pm2.bak` diperketat ke `0600` dan folder `.pm2` ke `0750`, unit `pm2-lpapp.service` ditambah `UMask=0077` & `LimitCORE=0`, serta 2 orphan daemon PM2 dimatikan.
    - Skrip legacy `/srv/layanan-pensiunan/deploy.sh` dicabut izin eksekusinya (`0600`) dan file plaintext uji lama 7 Nov (`restored-diFHxTMa.sqlite`) dihapus.
    - Firewall UFW port `22/tcp` diubah menjadi `LIMIT IN`.
    - Nginx di-hardening: hanya `TLSv1.2 TLSv1.3`, `HTTP/2` aktif, `Gzip` penuh (`js/css/json/svg/webmanifest`), `upstream keepalive 16`, `Strict-Transport-Security`, `proxy_hide_header X-Powered-By`, serta perbaikan duplikasi `Cache-Control: no-store` pada `/assets/` dan `/brand/`.
  - **Pemeriksaan Kesehatan Server:** Seluruh **18/18 cek `server_doctor.py` LULUS (`server_checks_passed: true`)**.
- **Pemisahan Konteks User:** User SSH operator adalah `layananpensiunan`; user layanan adalah `lpapp` (`/var/lib/layanan-pensiunan/.pm2/`).

> **Catatan Historis Audit Awal (8 November 2026):** Pada audit 8 November 2026, `/srv/layanan-pensiunan/current` sempat mengarah ke rilis awal `layanan-pensiunan-c76e823-production` (`c76e823db5a047807bea77ad6c03f2985e62560b`), lalu dilanjutkan pembaruan fitur (`fe1025a`), isolasi Multi-SM (`355de87` / `7ad57a2`), hingga pemasangan controller `lp-release` pada baseline `6a791a34b4f90111fabe3e5ce55fef08a8395913`.

## 2. Peta Lokasi Server (VPS) dan Perannya

| Lokasi | Peran |
| --- | --- |
| `/home/layananpensiunan/layanan-pensiun-*` | Salinan sumber untuk persiapan/build terdahulu. **Bukan** penentu aplikasi yang sedang berjalan. |
| `/srv/layanan-pensiunan/current` | Penunjuk rilis produksi yang dipilih. Cocokkan juga dengan *working directory* proses. |
| `/srv/layanan-pensiunan/releases/` | Direktori rilis aplikasi; frontend hasil build berada di `frontend/dist`. |
| `/srv/layanan-pensiunan/shared/data/` | Database produksi persisten (`enterprise.sqlite`, `-wal`, `-shm`) beserta BLOB dokumen. |
| `/srv/layanan-pensiunan/backups/` | Arsip backup, termasuk data UAT sebelum aktivasi dan snapshot terjadwal. |
| `/etc/layanan-pensiunan/runtime.env` | Konfigurasi runtime rahasia, di luar Git (dilarang dibaca/disalin ke percakapan atau Git). |
| `/var/lib/layanan-pensiunan/.pm2/` | State PM2 milik akun layanan `lpapp`. |
| `/usr/local/lib/layanan-pensiunan/ops/` | Skrip operasional yang pernah dipasang; keberadaannya tidak membuktikan semuanya layak dipakai ulang. |

Salinan Git dalam HOME (`/home/layananpensiunan/`) pada saat audit 8 November 2026:

| Folder | HEAD | Posisi Git |
| --- | --- | --- |
| `layanan-pensiun-produksi-ac8af25` | `c76e823db5a0` | detached (nama foldernya bukan penentu versi kode) |
| `layanan-pensiun-update-01fa73b` | `01fa73b8fa4d` | detached |
| `layanan-pensiun-update-6df4925` | `6df4925e3731` | detached |
| `layanan-pensiun-uat` | `c693d42422da` | `fix/security-and-operational-integrity` |

- **Peringatan Symlink Data pada Rilis Lama:** Seluruh enam rilis yang tercatat dalam audit memiliki symlink `backend/data` menuju direktori `/srv/layanan-pensiunan/shared/data` yang sama. **Jangan menjalankan backend rilis lama untuk tes** karena proses itu dapat menulis ke database produksi. **Jangan memakai penghapusan rekursif yang mengikuti symlink** saat kelak membersihkan rilis.
- **Status Folder Persiapan/Arsip:** Folder `lp-production-prep-*`, `lp-migration-*`, `lp-restore-drill-*`, dan `lp-backup-downloads` adalah hasil persiapan/uji/arsip. Isinya tidak seluruhnya diperiksa dalam audit ini. Perlakukan sebagai **arsip tertunda** sampai dinilai satu per satu, bukan sebagai folder yang otomatis aman dihapus.

## 3. Prosedur yang Sudah Terbukti Bekerja vs. Rencana Otomasi / Alat Historis

| Komponen / Prosedur | Status Aktual & Aturan Penggunaan |
| --- | --- |
| **Aktivasi Manual Terkendali ke Rilis `c76e823` (Terbukti Bekerja)** | Aktivasi memakai `production_cutover.py` pernah gagal, lalu aktivasi diselesaikan melalui langkah manual yang diizinkan pemilik. Audit 8 November 2026 mengonfirmasi proses `lpapp` dan symlink `current` telah memakai rilis produksi `c76e823`. |
| **CI Validasi GitHub Actions & `ops/ci.py` (Terbukti Bekerja)** | CI validasi pada salinan database sementara sudah ada dan berjalan. Setiap perubahan yang gagal validasi wajib diperbaiki dahulu sebelum dipertimbangkan untuk rilis. |
| **Alur Kerja Update Terkendali (Prosedur Resmi)** | Alur baku: **pengembangan → pengujian → GitHub → CI berhasil → deployment saat diminta pemilik → verifikasi → catat versi** (lihat rincian di [SOP.md](SOP.md)). |
| **Snapshot Backup SQLite & Ekspor Terenkripsi (Terbukti pada Persiapan, Perlu Cek Berkala)** | Backup terenkripsi ke laptop pemilik dan uji pemulihan pernah berhasil pada tahap persiapan (bukti backup terdahulu, bukan jaminan salinan laptop sudah berisi transaksi produksi terbaru). Folder backup berkala terlihat pada audit, tetapi status timer dan keberhasilan backup terbaru harus diperiksa bila menjadi bagian tugas berikutnya. |
| **Deployment Rutin Satu Tombol (Rencana Otomasi — Belum Tersedia/Tervalidasi)** | Deployment rutin satu tombol adalah **sasaran perbaikan berikutnya**; belum terbukti tersedia dan aman untuk update produksi. Jangan menciptakan kesan setiap `git push` otomatis memperbarui VPS. |
| **Alat `ops/production_cutover.py` & Skrip Aktivasi Historis (Ditunda — Jangan Dipakai Ulang)** | Pemilik menunda riset/perbaikan alat deployment. Pembersihan data uji dan penyiapan akun adalah pekerjaan sekali saat transisi UAT ke produksi, bukan langkah rutin update aplikasi. **Jangan menjalankan ulang `production_cutover.py` atau skrip aktivasi historis untuk update rutin.** |
| **File `/srv/layanan-pensiunan/deploy.sh` (Belum Dinilai — Bukan Perintah Resmi)** | File `/srv/layanan-pensiunan/deploy.sh` ada di VPS, tetapi isi dan kesesuaiannya belum dinilai melalui audit 8 November 2026. **Jangan menganggap file itu perintah update resmi.** |

---

## 4. Riwayat Persiapan & Bukti Verifikasi Sebelumnya (Catatan Historis 7 November 2026)

> Bagian di bawah ini adalah catatan historis saat persiapan tanggal 7 November 2026 (sebelum aktivasi manual ke `c76e823` selesai dilakukan). Kandidat awal produksi disiapkan dengan 11 akun aktif dan 16 nonaktif sebagai riwayat persiapan, bukan hasil hitung akun terkini dari audit 8 November 2026.

Baseline patch: `01fa73b8fa4d433ab62cd15b3609fb46968c7155`, branch tugas `fix/production-readiness-20261109`.

Pemilik mengizinkan pelaksanaan perbaikan produksi dan SOP pada 7 November 2026 WIB. Pertahankan akun Super Admin utama, CEO dengan role super_admin dan seluruh bank, Agung Pambudi dengan role/cakupan yang sama, serta semua admin_ops/admin_branch. Daftar tersebut bukan batas lima akun. Selector email yang dikonfirmasi pemilik disimpan dalam policy privat, bukan source Git. Akun lain diusulkan nonaktif, bukan dihapus. Status aktif/nonaktif akun terlindungi tetap dipertahankan kecuali reaktivasi yang disetujui secara eksplisit. Konfirmasi terbaru pemilik: koreksi selector Agung berdasarkan inventory aktual, pertahankan role Sales Manager dan aktifkan kembali saat cutover.

Alur klaim yang disetujui pemilik: persetujuan dahulu, pembayaran kemudian dengan bukti transfer. Peluncuran 9 November memakai data nyata. Arsip UAT harus lengkap sebelum rencana pembersihan dijalankan.

### Perubahan di branch persiapan produksi (`fix/production-readiness-20261109`)

- Produksi tidak membuat database/data demo dan tidak mengganti state rusak dengan seed; pembaruan fixture hanya untuk development.
- Password scrypt dengan salt acak; migrasi hash lama setelah login sah; pembatasan login, revokasi token lama dan perubahan password saat pertama masuk.
- Berkas versi baru disimpan terpisah; penerimaan terikat versi/hash dan berkas asli. Perubahan berkas menggugurkan persetujuan sebelumnya.
- Klaim APPROVED terpisah dari PAID. Bukti pembayaran asli diperlukan dan nominal harus sesuai persetujuan.
- `ops/production.py` membuat inventory, rencana dan database calon produksi dari snapshot offline. Tidak ada perintah yang memasang atau membersihkan live DB.
- Backup SQLite terjadwal, pemeriksaan server, SOP dan CI pada data sementara.
- Nama cabang lama `PEMATNGSIANTAR` dan `BSI SIANTAR 2` dikenali sebagai `PEMATANGSIANTAR`, sesuai konfirmasi pemilik. API profil/pilihan SM menampilkan nama baku, tanpa mengubah role, bank_scope atau database kandidat yang telah dibuat. Dua Admin Cabang BSI tetap bsi_only. Pencatatan simulasi/pengajuan baru memakai nama cabang baku.
- `ops/check_candidate.py` menguji salinan fisik kandidat pada port loopback sementara. Semua akun aktif diuji login, gerbang password pertama, perubahan password pada salinan, restart kedua dan penolakan restore produksi. Checksum database kandidat serta file kredensial asli harus tetap identik; skrip tidak membaca runtime.env atau menjalankan PM2/Nginx.
- `ops/check_staged_release.py` memeriksa manifest/checksum rilis yang belum aktif, lalu menjalankannya dua kali dengan UID/GID lpapp dan salinan kandidat privat. Hanya link data dalam rilis yang belum aktif dipasang sementara dan kemudian dihapus; current, PM2, Nginx, runtime.env dan shared/data tidak diganti. Pengguna telah melaporkan UJI LPAPP BERHASIL pada VPS. Metadata root-owned tersimpan pada LPAPP-CHECK.json.
- `ops/production_cutover.py` memisahkan prepare dan apply (catatan 8 Nov 2026: aktivasi memakai alat ini sempat gagal dan akhirnya diselesaikan secara manual oleh operator atas izin pemilik; riset/perbaikan alat ini ditunda dan tidak dipakai untuk update rutin).

### Bukti dan batas verifikasi — 7 November 2026

- 33 tes Python lulus: 11 untuk calon produksi, 6 untuk backup/doctor/ekspor, 2 untuk siklus proses rilis sementara, dan 14 untuk persiapan/pergantian/pemulihan. Node nyata dipakai pada salinan uji rilis; pengujian mutasi Nginx/PM2 memakai seam layanan palsu serta perpindahan direktori/file nyata di folder sementara. Termasuk seluruh WAL/SHM lama terarsip sebagai satu direktori, tidak tercampur dengan data baru, kegagalan antarpemindahan direktori/startup/health/save/doctor, source yang berubah sebelum maintenance maupun sebelum stop selesai, serta larangan rollback setelah akses mungkin terbuka. Input pengguna baru dalam simulasi kegagalan pembukaan tetap terjaga.
- 52 tes backend lulus, termasuk penolakan DB produksi hilang/rusak tanpa seed, restart tidak memunculkan demo, scrypt, pembatasan login, revokasi sesi, gerbang ganti password, berkas asli/versi/hash dan pembayaran klaim dengan bukti. Tambahan regresi alias Siantar membuktikan penugasan SM berhasil, akun BSI tetap ditolak pada bank lain dan kedua peran tetap ditolak di MEDAN. Suite API keamanan/RBAC/regresi bisnis serta smoke produksi juga lulus.
- Build frontend serta 5 alur Chromium 155 lulus menggunakan data sintetis: login/gerbang password pertama, Pengaturan dengan restore nonaktif, pemilihan SM Siantar, penerimaan satu dokumen, serta APPROVED kemudian PAID dengan bukti. Integrasi plan → kandidat → semua login aktif → ganti password pada salinan → restart kedua lulus, dengan checksum kandidat/kredensial asli tetap sama. Screenshot/result tersedia pada `artifacts/browser/` lokal dan tidak masuk Git.
- Perintah lengkap awal: `python3 ops/ci.py --browser --system-chromium`, dengan npm ci dari lockfile, di cloud Node 24.22.1/Python 3.12. Validasi lengkap alat cutover lulus memakai flag `--skip-install`; setelah penyempurnaan fsync/guard, seluruh 33 tes operasi diulang dan lulus. Backend/frontend/dependensi runtime tidak berubah dari c76e823. Pin rilis/VPS Node 24.22.2. GitHub [run #3](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42374639256) untuk c76e823 Success 1m27s dan [run #4](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42377290829) untuk alat 5c71d41 Success 1m9s, diamati dari halaman publik.
- Validasi actionlint, parser unit systemd dan jadwal timer Asia/Jakarta lulus. Uji GPG AES256 enkripsi/dekripsi dengan checksum identik lulus pada byte sintetis.
- `npm audit --omit=dev`: backend 0 advisory, frontend 2 moderate pada react-router/react-router-dom (advisory redirect dan SSR hydration). Aplikasi memakai SPA BrowserRouter, bukan SSR hydration; penggunaan Link/navigate yang diperiksa menunjuk path internal. Temuan tetap dicatat, belum dianggap tertutup. Perbaikan yang ditawarkan npm melibatkan major v7; tidak dijalankan `audit fix --force`. Jadwalkan upgrade teruji setelah patch ini ditinjau. Build/dev dependency tidak termasuk angka audit produksi tersebut; Vite devserver tidak boleh dipasang sebagai server produksi.
- Pemulihan dari patch `c76e823` ke `01fa73b` tidak cukup dengan mengganti kode: hash password, identitas berkas dan kontrak persetujuan telah berubah. Setelah data produksi baru masuk, jangan memulihkan database lama secara otomatis karena dapat menghilangkan transaksi baru.
- Cabang default `main` sebelumnya tertinggal dari baseline bisnis; jangan deploy `main` lama atau force-push.
- Inventory VPS saat persiapan (7 Nov 2026): 27 akun (2 Super Admin termasuk CEO, 3 Admin Operasional, 5 Admin Cabang, 8 Sales Manager, 9 Marketing), 32 leads, 2 permintaan leads, 9 pengajuan, 14 simulasi, 5 klaim, 51 dokumen. Roster aktual dan policy tetap privat di luar Git. Rencana persiapan mempertahankan 11 akun dan menonaktifkan 16 lainnya.
- Backup manual VPS pada tahap persiapan dilaporkan berhasil dan metadata menunjukkan integrity ok, jumlah data sesuai inventory dan 51 dokumen. GPG VPS versi 2.4.4 tersedia. Pengguna sudah mengunduh arsip terenkripsi beserta checksum ke laptop (`CHECK_SUM COCOK`), lalu mengunggah kembali salinan laptop ke folder uji privat pada VPS (`UJI PEMULIHAN BERHASIL`).
- Pemilik menyampaikan hasil simulasi sudah diperiksa dan klien mengizinkan pemakaian untuk saat ini meski masih ada kendala. Daftar kendala akan dikumpulkan selama minggu pertama operasional lalu ditangani bersama. Jangan menyatakan semua bug telah selesai.


---

## 5. Status Pengembangan Fitur Operasional & Validasi Database Nyata (8–9 November 2026)

**Branch Tugas:** `feat/operational-ux-and-import-routing` (`2c20fd20c9272968c5da64f5dfb42e05ffad4e36`) dan branch perbaikan CI `fix/release-operational-ux-20261108` (`fe1025a94ebcb9ca6b078fa57e00287015ff8dc0`), berbasis commit rilis `c76e823db5a047807bea77ad6c03f2985e62560b`.

### Fitur yang Dikembangkan:
1. **In-App Document Preview Popup (Animasi Ringan):**
   - Komponen `FilePreviewModal.jsx` dan `Progress.jsx` ditingkatkan. Dokumen nasabah kini dibuka langsung di dalam aplikasi melalui modal responsif dengan animasi transisi halus (`animate-in fade-in-0 zoom-in-95 duration-200`) tanpa membuka tab peramban baru.
   - Admin dapat menyetujui (`Terima Dokumen`) atau menolak (`Tolak Dokumen`) langsung dari dalam modal preview.
2. **Unduh Semua Dokumen (.zip) Khusus Admin:**
   - Dibuat utilitas `backend/src/utils/zip-builder.js` murni Node.js (`node:zlib`) tanpa paket eksternal (zero-dependency).
   - Menghasilkan format PKZIP standar (Local Header, Central Directory, EOCD) dengan CRC-32 akurat dan sanitasi nama berkas anti-path traversal.
   - Tombol "Unduh Semua (.zip)" pada `Progress.jsx` mengunduh berkas dengan format nama kanonikal `Dokumen_Pengajuan_<NAMA_NASABAH>_<APP_NO>.zip`.
3. **Engine Impor Database Multi-Sheet & Smart Header:**
   - Dibuat parser `backend/src/utils/lead-import-parser.js` yang mendukung format `.xlsx` (ekstraksi ZIP native) dan `.csv`.
   - **Smart Header Detection:** Secara cerdas mendeteksi letak baris header (baris 0, 1, 2, dst.) dan mengabaikan banner/judul atau baris kosong di bagian atas file.
   - **Multi-Sheet Parsing:** Memindai seluruh lembar kerja (*sheet*) yang memuat data leads dan mengabaikan sheet non-data (seperti RAC/instruksi).
   - **Normalisasi Kontak & Nominal Riil:**
     - Menormalkan nomor HP berawalan 8 (`813...` → `0813...`), kode negara `+62`/`62`, nomor ganda (`62813.../62813...`), dan nomor yang digabung dengan NIK (`0813... & 1272...`).
     - Menangani pemisah desimal koma Indonesia (`5.225.500,00`), pemisah ribuan koma US (`111,565,606.33`), trailing tab/spasi, dan angka floating-point.
     - Mengekstrak tanggal lahir dari serial Excel, teks usia (`61 Tahun 5 bulan...`), maupun 18 digit NIP PNS.
     - Memetakan nama outlet/cabang (`KC PEMATANGSIANTAR PERINTIS`, `KCP PEMATANGSIANTAR SUTOMO`, `KCP INDRAPURA`, `Kemenag Simalungun`, `Kemenag Humbahas`) ke cabang kanonikal `PEMATANGSIANTAR`.
   - **Distribusi Leads:** Terhubung dengan Sales Manager cabang dan dialokasikan ke marketing via mode *round-robin*, antrean SM (*sm_queue*), atau *branch_pool*.
4. **Proteksi Kerahasiaan Nominal Insentif Marketing & SM:**
   - Nominal insentif disembunyikan (`null`, `amount_fixed: false`, label "Menunggu penetapan Admin") dari akun Marketing dan Sales Manager pada klaim berstatus DRAFT/SUBMITTED.
   - Admin Operasional / Super Admin memiliki input dan tombol "Tetapkan Nominal" (`POST /api/claims/:id/action` dengan `action: "set_amount"`).
   - Nominal insentif yang telah ditetapkan (*fixed*) baru akan tampil di akun Marketing dan Sales Manager.

### Hasil Validasi Pengujian:
- **Pengujian Database Riil Klien (`Sutomo_&_Perintis_-_Potensi_Pra_dan_Pensiun_OK_3.xlsx`):**
  - Berkas riil memuat 14 sheet (`Dataku`, `SLA Realtime Sutomo`, `SLA Realtime Perintis`, `Kemenag Simalungun`, `Kemenag Humbahas`, `PreApp 3 cbg`, `Pre App PerintisSutomo`, `PreApp Sutomo`, `PreApp Perintis`, `PreApp Indrapura`, `SLA Sutomo`, `SLA Perintis`, `SLA Indrapura`, dan 1 sheet RAC non-data).
  - Hasil ekstraksi: **945 calon debitur unik** berhasil diurai secara akurat tanpa error.
  - Seluruh nomor HP berhasil dinormalisasi ke awalan `08`, nominal gaji/plafond terkonversi ke integer bersih, dan seluruh outlet Siantar/Indrapura/Simalungun terpetakan ke `PEMATANGSIANTAR`.
- **Rangkaian Backend Test Suite:** **58 dari 58 pengujian LULUS 100%** (`tests 58, suites 0, pass 58, fail 0`).
- **Rangkaian Frontend Build:** `vite build` selesai sukses tanpa error (2599 modul terkompilasi bersih).

### Perbaikan jalur rilis setelah pemeriksaan CI lengkap (8–9 November 2026)

- Pemeriksaan terpisah atas commit fitur `2c20fd20c9272968c5da64f5dfb42e05ffad4e36` (`origin/feat/operational-ux-and-import-routing`) menjalankan `python3 ops/ci.py --skip-install --browser --system-chromium`. Sebanyak 33 tes operasi, build frontend, dan 58 tes backend lulus, tetapi suite API terintegrasi (`backend/tests/security-and-api.test.mjs`) berhenti pada perbandingan nominal klaim: respons Marketing sudah disamarkan menjadi `null`, sementara respons Admin tetap berisi nominal tersimpan. Karena itu, hasil 58 tes backend saja belum membuktikan seluruh CI lulus.
- Tes API diperbarui pada commit `fe1025a94ebcb9ca6b078fa57e00287015ff8dc0` (branch `fix/release-operational-ux-20261108`) untuk membandingkan nominal sebelum/sesudah permintaan ditolak melalui sudut pandang Admin yang sama, sekaligus memeriksa penyamaran pada endpoint detail/list/pengajuan, penolakan penetapan nominal oleh Marketing/SM, penetapan nominal oleh Admin tanpa mengubah status pembayaran, dan larangan mengubah nominal setelah PAID. Tidak ada kode runtime aplikasi atau database produksi yang diubah oleh perbaikan ini.
- Pemicu push workflow validasi (`.github/workflows/validate.yml`) mencakup seluruh branch, termasuk branch fitur. Workflow tetap hanya mempunyai izin `contents:read` dan tidak melakukan deployment.
- **Bukti CI GitHub Actions (8–9 November 2026):** Commit `fe1025a94ebcb9ca6b078fa57e00287015ff8dc0` pada branch `fix/release-operational-ux-20261108` telah lulus CI GitHub Actions dengan status **Success**: [run #42497169863](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42497169863).
- **Insiden Regresi Aktivasi & Status VPS per 9 November 2026:**
  - Sempat terjadi insiden di mana `/srv/layanan-pensiunan/current` menunjuk `layanan-pensiunan-2c20fd2-production`, sedangkan proses yang mendengarkan port `4000` masih berjalan dari `layanan-pensiunan-c76e823-production/backend` (mengubah symlink `current` saja tidak mengganti proses PM2).
  - Pada **9 November 2026**, pemilik melaporkan fitur sudah berjalan sesuai harapan setelah instruksi aktivasi diperbaiki. Sesuai aturan audit, **keluaran teknis PID/`current` pasca-aktivasi belum diterima di percakapan ini**, sehingga laporan tersebut dicatat sebagai laporan pemilik (belum diklaim sebagai verifikasi pemeriksaan server langsung sampai output `PID`/`cwd`/`current` diperiksa).
  - Backup terakhir yang dilaporkan sebelum aktivasi berisi `27 users, 225 leads, 1 application, 2 simulations, 1 claim, 9 files` (snapshot historis saat itu, bukan batas statis untuk transaksi baru berikutnya).

---

## 6. Audit Keamanan Otoritas, Isolasi Multi-Sales Manager & Sinkronisasi Admin (9 November 2026)

**Basis Kode:** Dibangun langsung di atas commit terverifikasi `fe1025a94ebcb9ca6b078fa57e00287015ff8dc0` (`origin/fix/release-operational-ux-20261108`).

### Lingkup Perubahan Aplikasi (`backend/` & `frontend/`):
1. **Isolasi Multi-Sales Manager dalam Satu Cabang (`backend/src/server.js`):**
   - Menghapus celah `PUSAT JAKARTA` pada `isGlobalBranchScope` sehingga hanya `super_admin` dan `admin_ops` yang memiliki cakupan nasional.
   - Menambahkan helper otorisasi tim (`isMarketingInSmTeam`, `isOwnedByAnotherSm`, `isLeadInSmScope`, `resolveSmForMarketing`, `canAccessLead`, `canAccessSimulation`, `canAccessApplication`, `canAccessClaim`, `canAccessImportBatch`, `scopeLeads`).
   - Pada cabang dengan banyak Sales Manager (Multi-SM), setiap `sales_manager` diisolasi secara ketat hanya pada anggota tim marketing miliknya (`mkt.manager_id === sm.id`) dan antrean pribadinya (`sales_manager_id === sm.id`), sehingga tidak dapat melihat atau mengubah pencapaian, prospek, simulasi, pengajuan, klaim, maupun akun marketing milik Sales Manager lain di cabang yang sama.
   - Menyembunyikan metrik rahasia perusahaan (`est_gross_revenue` / Gross Fee 4% dan `net_company_profit`) menjadi `null` pada `GET /api/dashboard` untuk peran non-pusat (`sales_manager`, `admin_branch`, `marketing`).
   - Memperbaiki perhitungan `mSims` pada `marketing_leaderboard` agar mencocokkan `s.marketing_id === m.id`, menambahkan atribut `manager_id` & `manager_name`, serta menambahkan blok `team_summary` bagi `sales_manager`.
2. **Sinkronisasi Kewenangan Admin Operasional & Admin Cabang:**
   - Mendukung penugasan prospek langsung ke antrean Sales Manager tertentu (`sm:<id>`) pada `POST /api/leads/assign` dan `PATCH /api/leads/:id`.
   - Mendukung distribusi impor database multi-SM yang adil pada `POST /api/imports` (termasuk fallback ke antrean SM jika SM target belum memiliki marketing aktif, serta penguncian `target_manager_id` otomatis saat `sales_manager` melakukan impor).
   - Melindungi antrean milik SM lain saat persetujuan `POST /api/lead-requests/:id/approve`.
   - Mengunci unggah ulang dokumen (`POST /api/applications/:id/documents/:key`) pada pengajuan yang sudah berstatus `DISBURSED`, `COMPLETED`, atau `REJECTED`.
   - Menjaga sinkronisasi mutasi `manager_id` pada `PATCH /api/users/:id` sehingga prospek aktif yang belum cair otomatis diperbarui `sales_manager_id` dan `sales_manager_name`-nya ke SM baru.
3. **Penyelarasan Antarmuka Frontend (`frontend/src/`):**
   - Membatasi rute `/audit` hanya untuk `centralOnly` (`super_admin`, `admin_ops`) pada `App.js` dan menyembunyikan kartu Gross Fee 4% / Net Profit / tautan Audit di `Dashboard.jsx` untuk peran cabang.
   - Menambahkan opsi `Antrean SM: <Nama>` (`sm:<id>`) dan badge `(SM: <Nama>)` pada `Leads.jsx`, `AssignDialog.jsx`, dan `LeadDetailSheet.jsx`, serta membuka tab `Permintaan Data Marketing` secara *read-only* bagi `sales_manager` dan `admin_branch`.
   - Mengunci pilihan target impor bagi `sales_manager` ke tim sendiri pada `ImportLeads.jsx`.
   - Menambahkan badge pihak (`ADMIN CABANG`, `SALES MANAGER`) dan filter cabang bagi `admin_ops` pada `Progress.jsx`.
   - Mengatur tampilan detail klaim menjadi *read-only* bagi `sales_manager` pada `Claims.jsx` dan membatasi tombol edit user bagi `sales_manager` hanya untuk anggota timnya di `Users.jsx`.

### Bukti Pengujian Lokal (9 November 2026):
- **Suite Isolasi Multi-SM & RBAC Baru (`node --test backend/tests/sm-isolation-and-rbac.test.mjs`):** **6/6 pengujian LULUS 100%** (mencakup isolasi cabang Multi-SM antara SM1/SM2/SM-BSI, proteksi finansial dashboard, penugasan `sm:<id>`, kuota permintaan prospek tanpa mencuri antrean SM lain, mutasi `manager_id`, batas cabang & bank `bsi_only` vs `all_bank`, serta stage lock dokumen `409` pada status `booking_live`).
- **Rangkaian Backend Test Suite Lengkap (`npm --prefix backend test`):** **64/64 pengujian LULUS 100%** (`tests 64, suites 0, pass 64, fail 0`).
- **Suite Keamanan & API Terintegrasi (`backend/tests/security-and-api.test.mjs` pada backend sementara):** **LULUS 100%** (`ALL SECURITY, RBAC, BUSINESS RULE & REGRESSION TESTS PASSED (100%)`), termasuk kontrak penyamaran nominal klaim dari `fe1025a`.
- **Frontend Production Build (`npm --prefix frontend run build`):** **LULUS** (`vite build` selesai bersih tanpa error).
- **Kerahasiaan Folder `Blue_Print/`:** Folder `Blue_Print/` ditarik dari pelacakan Git (`git rm -r --cached Blue_Print` dan ditambahkan ke `.gitignore`) atas instruksi pemilik agar dokumen rahasia perusahaan hanya tersimpan di lokal dan tidak di-push ke GitHub.

---

## 7. Perbaikan Kalkulator Simas Marketing & Otomasi Deployment Rutin (9 November 2026)

### A. Perbaikan Kalkulator Simas untuk Marketing (Commit `7ad57a2`)
- **Masalah:** Pada akun Marketing, input tanggal transaksi kalkulator BSI Pra Pensiun tidak menampilkan otomatis perhitungan Biaya Asuransi Simas dan rekomendasi batas maksimal plafond, padahal pada akun Super Admin muncul normal.
- **Penyebab:** Endpoint `GET /api/calculator-limits` membatasi pengiriman tabel tarif `simas_decreasing_rates` dan `multipliers` hanya untuk `super_admin` dan `admin_ops`. Akibatnya, pada frontend akun Marketing objek tarif bernilai `undefined` sehingga perhitungan otomatis terhambat.
- **Perbaikan:** Menambahkan peran `marketing` dan `sales_manager` ke dalam allowlist pengiriman data referensi tarif Simas pada `GET /api/calculator-limits`.
- **Hasil:** Perhitungan otomatis biaya asuransi Simas dan rekomendasi plafond pada akun Marketing berjalan konsisten dan akurat. CI lulus dan perubahan telah diterima.

### B. Otomasi Jalur Deployment Rutin (Branch `feat/repeatable-deployment-20261109`)
Sesuai arahan teknis `Blue_Print/command.md` (9 November 2026) dan hasil temuan audit CI 9 November 2026, dibangun satu jalur rilis terisolasi pada branch tugas `feat/repeatable-deployment-20261109` (belum dipasang pada VPS produksi dan belum di-merge ke default branch sampai seluruh tahapan verifikasi selesai):
1. **Pengemas Runtime Bersih (`ops/package_release.py`):**
   - Mengemas kode produksi ke dalam arsip deterministik `.tar.gz` tanpa menyertakan symlink.
   - Menggunakan allowlist ketat (`backend/src`, `backend/package.json`, `backend/package-lock.json`, `backend/node_modules`, `frontend/dist`, `.node-version`, `ecosystem.config.cjs`, `release-manifest.json`).
   - Larangan ketat (denylist): `.git`, `*.sqlite*`, `backend/data`, `.env*`, `*.private.json`, `*.pem`, `*.key`, `tests/`, `ops/`.
   - Menghasilkan manifest dengan checksum SHA256 per file dan kontrak data `lp-production-20261109-v1`.
2. **Konfigurasi PM2 Produksi (`ops/ecosystem.config.cjs`):**
   - Mendefinisikan proses `layanan-pensiunan-api` tepat 1 instance mode `fork` pada `127.0.0.1:4000` dengan `cwd: __dirname`.
3. **Pengendali Rilis Server (`ops/server_release.py` / Target `/usr/local/bin/lp-release`):**
   - Pengendali milik `root` dengan sub-perintah: `status`, `plan`, `apply`.
   - Memuat dan memvalidasi `/etc/layanan-pensiunan/runtime.env` (`parse_runtime_env` / `load_runtime_env`) tanpa ekspansi shell dan tanpa mencetak secret, memastikan `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=4000`, dan `JWT_SECRET` server yang sah digunakan baik saat startup rilis baru maupun saat rollback.
   - Menjalankan seluruh operasi PM2 secara terpusat sebagai `lpapp` (`run_as_app`) dari home layanan `/var/lib/layanan-pensiunan` (`PM2_HOME=/var/lib/layanan-pensiunan/.pm2`).
   - Memastikan perlindungan zero-data-loss: database persisten `/srv/layanan-pensiunan/shared/data/enterprise.sqlite` tidak pernah ditimpa/di-reset. Symlink `backend/data` selalu diarahkan ke `shared/data`.
   - Menolak `CURRENT_PID_MISMATCH` pada tahap `status`, `plan`, maupun `pre_stop` di `apply` (termasuk regresi `current -> 2c20fd2` sementara proses berjalan dari `c76e823/backend`) tanpa menghentikan layanan aktif.
   - Mencakup pemulihan otomatis (`failed_code_restored`) untuk seluruh kegagalan pasca-stop (kegagalan `pm2 start`, timeout readiness port 4000, ketidakcocokan HTML/API 401/403, kegagalan switch `current`, maupun kegagalan `pm2 save` / verifikasi `dump.pm2`), serta memverifikasi ulang proses, `current`, dan `dump.pm2` sebelum menulis receipt `active_verified` atau `failed_code_restored` (atau `MANUAL_RECOVERY_REQUIRED` bila verifikasi pemulihan juga gagal).
4. **Alur Kerja Deployment GitHub Actions (`.github/workflows/deploy.yml`):**
   - Dipicu via `workflow_dispatch` dengan input `commit_sha` yang dikirim melalui variabel environment (`INPUT_SHA`) sebelum divalidasi sebagai 40-karakter heksadesimal.
   - Mewajibkan `DEPLOY_SSH_KNOWN_HOSTS` terverifikasi (tanpa fallback `ssh-keyscan`).
   - Menargetkan GitHub Environment `production` dengan *concurrency group* global `production-deployment` (`cancel-in-progress: false`).
5. **Pembaruan CI & Pengujian Mandiri:**
   - `.github/workflows/validate.yml` memakai SHA resmi `actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02` (`v4.6.2`).
   - `ops/ci.py` menyalin seluruh direktori data (`shutil.copytree`) agar WAL/SHM sidecars persisten, menginjeksikan symlink `ops`, `.github`, dan `docs` ke dalam sandbox isolasi, menguji pembuatan paket rilis, ekstraksi ke direktori terpisah, dan 2 kali *cold start* produksi menggunakan Node nyata pada database sintetis.
   - `ops/server_release.py` mendeteksi runtime Node via `PATH` aktif runner (`actions/setup-node` toolcache) secara dinamis sebelum fallback sistem, tanpa membatasi PATH statis.
   - Suite Python (`ops/tests/test_deployment_automation.py`) mengisolasi seam layanan PM2/OS tanpa kebocoran patch mock antar-`subTest` dan menguji seluruh skenario gagal/rollback serta eksekusi paket nyata dengan Node.
   - Suite Node.js (`backend/tests/deployment-automation.test.mjs`) menggunakan `resolveRepoRoot()` dinamis dan lulus 6/6; total rangkaian pengujian backend (`npm --prefix backend test`): **70/70 pengujian backend LULUS 100%**.
   - **Hasil CI GitHub Actions Terverifikasi (9 November 2026):**
     - Run #19 (commit `28e7759`): **SUCCESS** (1m 40s) — URL: `https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42598038239`.
     - Run #20 (PR #2): **SUCCESS** (1m 45s) — URL: `https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42598048958`.
     - Artifact rilis terverifikasi: `runtime-release-28e7759e69d39ac85af0b12b9eadcc6e01c41a67` (2.8 MB, terbukti bebas dari `.env`, database, testing, maupun skrip operator).

### C. Pengambilalihan perbaikan pemilihan paket (9 November 2026)

- Pemilik meminta perbaikan dilanjutkan dan diterapkan ke VPS. Branch tugas
  `fix/deploy-artifact-selection-20261109` dibuat dari `8168589`; tidak mengubah
  kode bisnis, akun, password atau database produksi.
- CI push `8168589` [42598468454](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42598468454)
  dan PR #2 [42598479042](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/42598479042)
  diperiksa melalui halaman GitHub publik dan keduanya Success.
- Workflow deploy kini memilih successful **push** run, memverifikasi event,
  `headSha` dan conclusion sebelum download, serta meminta nama archive tepat.
  Ini mencegah pemilihan paket PR terbaru yang memakai SHA merge berbeda.
- Uji regresi menjalankan Bash asli dari langkah workflow dengan CLI GitHub
  sintetis: PR lebih baru dari push, event/SHA/conclusion salah, tidak ada run
  sukses, dan nama archive salah. Tidak memakai koneksi GitHub/SSH atau data VPS.
- Validasi lokal `python3 ops/ci.py --skip-install --browser --system-chromium`
  pada Node **24.22.2** dan Python 3.12 lulus: 46 tes operasi, 70 tes backend,
  suite API keamanan/RBAC/bisnis, build frontend, kandidat sintetis, ekstraksi
  paket dengan dua cold start, serta alur browser sintetis. Dependensi lockfile
  sama dengan checkout validasi sebelumnya. Actionlint juga lulus.
- Ditunda: `ops/production_cutover.py` (alat bootstrap satu kali yang gagal saat aktivasi awal 8 Nov 2026), `/srv/layanan-pensiunan/deploy.sh` (izin eksekusi dicabut ke `0600` pada hardening 22 Nov 2026).

---

## 8. Hardening Keamanan Aplikasi & Optimasi Backup/Database (22 November 2026 — Branch `fix/security-hardening-and-backup-20261122`)

Berdasarkan temuan audit pada `Blue_Print/command.md` (22 November 2026), branch terisolasi `fix/security-hardening-and-backup-20261122` dibangun tepat di atas baseline produksi aktif `6a791a34b4f90111fabe3e5ce55fef08a8395913` (**belum dipasang ke VPS produksi** sampai lulus GitHub CI dan dieksekusi via `lp-release` + instalasi operator `server_backup.py`):

1. **Parser Impor XLSX (`backend/src/utils/lead-import-parser.js`):** Filter entry XML relevan (`xl/sharedStrings.xml`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/worksheets/*.xml`) dilakukan *sebelum* `zlib.inflateRawSync()`, batas akumulasi dekompresi maksimal **32 MB** (maks 16 MB per entry, maks 30 entry XML, maks 200 header ZIP), serta pembatasan referensi sel `r="([A-Z]{1,3})(\d+)"` dan `MAX_COLUMNS = 256` agar sel rusak/ekstrem seperti `<c r="ZZZZZZ1">` tidak membekukan *event loop*.
2. **Validasi Skema Parameter Mitra Non-BSI (`backend/src/server.js`):** Validasi whitelist `ALLOWED_PARTNER_KEYS` dan validator `validateAndApplyPartnerUpdate()` pada `PUT /api/calc/params/:partnerKey` dan `POST /api/calc/params/proposals/:id/decide` yang menolak key berbahaya (`__proto__`, `constructor`, `prototype`), properti identitas yang berubah, angka negatif/`NaN`, dan `tiers` non-array/kosong.
3. **Escaping SVG/PDF & Header Keamanan Unduhan (`backend/src/engines/calc-engine.js`, `backend/src/server.js`):** Menambahkan `escapeXml()` pada seluruh interpolasi teks `generateSimulationSvgBuffer()`, memastikan `escapePdfText()` digunakan di `generateSimulationPdfBuffer()`, serta memasang `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, dan `Cache-Control: no-store` pada `/api/simulations/:id/pdf` & `/png`.
4. **Pembatasan Payload & State Bloat (`backend/src/server.js`):** Menurunkan limit `express.json` global menjadi `128kb`, menyaring `createdSim.input` dengan `SIMULATION_INPUT_WHITELIST`, dan membatasi panjang `note`, `notes`, `reason`, `admin_notes` maksimal `2.000` karakter.
5. **Sanitasi `Content-Disposition` & Proteksi Endpoint `/api/backup` (`backend/src/server.js`, `frontend/src/pages/Settings.jsx`):** Menerapkan `sanitizeSafeFilename()` di seluruh endpoint unggah dan header unduhan `Content-Disposition`, menonaktifkan `GET /api/backup` pada `IS_PROD` (`403 Forbidden`), serta menambahkan `capabilities.web_backup = !IS_PROD` untuk menonaktifkan tombol Unduh Backup pada UI produksi.
6. **Kompaksi Backup `VACUUM` & Retensi Terjadwal (`ops/server_backup.py`):** Menambahkan `isolation_level=None` + `VACUUM` pada worker salinan backup sebelum `integrity_check` dan SHA-256 (mengeliminasi `freelist_count` tanpa menyentuh DB produksi live), serta menambahkan `prune_scheduled_backups()` yang mempertahankan **48 backup `scheduled-*` terbaru** + **1 backup `scheduled-*` terakhir per hari kalender WIB (`Asia/Jakarta`) untuk 14 hari terakhir** sambil melindungi mutlak target `latest-verified.json`, seluruh `backup_ref` di `releases/receipts/*.json`, dan seluruh file/folder di luar `scheduled-*`.
   - **Catatan Instalasi VPS:** Karena `ops/` masuk denylist paket `lp-release`, pembaruan `/usr/local/lib/layanan-pensiunan/ops/server_backup.py` dipasang secara terpisah oleh operator root dengan verifikasi SHA-256 (lihat [RUNBOOK.md](RUNBOOK.md)).
7. **Eliminasi Serialisasi JSON Ganda (`backend/src/db/database.js`):** `withTransaction()` memakai `structuredClone(store)` untuk snapshot rollback in-memory dan menulis `saveStore()` satu kali tepat sebelum `COMMIT` transaksi terluar; `addAuditLog()` menunda `saveStore()` saat `inTransaction === true`.

---

## 9. Pengembangan & Finalisasi Landing Page Publik (23 November 2026 — Branch `feat/landing-page-20261122`)

Dibangun di atas commit `24849af0ef32e8f471aa4fe229138f1b663b6e52` (branch hardening 22 November 2026) dan **belum dipasang ke VPS produksi** (menunggu CI hijau dan instruksi deployment resmi pemilik):

1. **Isolasi Permukaan Publik & Capture Leads (`landing/`, `backend/src/routes/public-leads.js`, `backend/src/server.js`, `ops/ci.py`, `ops/package_release.py`):**
   - Permukaan publik `landing/` terpisah total dari aplikasi CRM internal (`frontend/src`) dan diisolasi via header `X-LP-Surface: public-landing` sehingga jalur internal `/api/*` selain `POST /api/public/leads` mengembalikan `404`.
   - `POST /api/public/leads` dilindungi limit payload `8KB`, *rate limiter* IP (`5 req / 15 menit`), *honeypot* (`company_website`), verifikasi Cloudflare Turnstile opsional/terpaksa via DI, sanitasi *formula-injection*, anti-enumerasi duplikat, serta mempertahankan kontrak data `lp-production-20261109-v1` (`activities: []`, segmentasi usia prapensiun vs pensiun).
2. **Desain & Konten Publik (`landing/src/`):**
   - Gerbang pembuka logo resmi dan maskot pemandu **Peni** (`mascot-intro-salam.webp` / `mascot-intro-point.webp`) dengan kalkulator simulasi awal awam (Pensiun Murni, Prapensiun dengan input Tanggal Pensiun/TMT, Take Over, Cek Cabang 7 Kanwil), dukungan tombol Back via History API, serta berbagi ringkasan estimasi ke WhatsApp keluarga.
   - Halaman Profil Perusahaan resmi **PT Kolaborasi Ekosistem Nusantara (KEN)**: jargon *flagship* bersama maskot Peni, 3 standar anti-penipuan & batas kewenangan terhadap bank mitra, nilai kerja **PRIMA**, peta garis wilayah Indonesia interaktif tanpa kotak (32 provinsi BAKOSURTANAL + 30 titik layanan 7 Kanwil), 6 tahap pendampingan, pembaca Edukasi (6 topik), FAQ, Karir, Mitra & Portofolio bertahap, serta *embed* Google Maps kantor Pematangsiantar dan kontak WhatsApp resmi Peni (`0851 2114 2064`).
3. **Verifikasi Lokal & Final QC (23 November 2026):**
   - **Full Regression Suite Backend (`npm --prefix backend test`):** **80/80 pengujian LULUS 100%** (termasuk `tests/public-landing-leads.test.mjs`).
   - **Build Produksi Landing (`npm --prefix landing run build`):** Lulus (`dist/assets/index-CrZqTLbD.css 38,60 kB`, `index-C6mHPv1l.js 341,45 kB`, `0` aset yatim, `0` kelas CSS mati).
   - **Audit Keamanan, Aksesibilitas & Browser QC (`http://127.0.0.1:4174/`):** `0` *sink* `innerHTML`/`dangerouslySetInnerHTML`, `9/9` tautan eksternal `noopener noreferrer`, *timeout* `15 detik` pada `fetch`, `0` label tanpa `for`, `0` error konsol dan `0` *horizontal overflow* pada Desktop (`1280×900`) maupun Mobile (`390×844`).
   - **GitHub Actions CI (`validate.yml` — Commit `4342a3789bdc104cf0ce6478c49e896ef2d34d53`):** **SUCCESS** (`event=push`, Ubuntu 24.04) — Run [#45184031754](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/45184031754), artefak `runtime-release-4342a3789bdc104cf0ce6478c49e896ef2d34d53` (`4,21 MB`). Pemilik melaporkan `https://layananpensiunan.id` dan `https://www.layananpensiunan.id` telah aktif pada rilis `4342a3789bdc104cf0ce6478c49e896ef2d34d53`.
4. **Optimasi Tahap 2 Landing Page (23 November 2026 — Belum Dipasang ke VPS hingga CI Hijau & Disetujui):**
   - **Kompresi 2 Logo Brand PNG → WebP (`landing/public/brand/`, `landing/index.html`, `landing/src/config/site-content.js`):** `layanan-pensiunan-logo-vertical.webp` (`19,6 KB`, turun dari `391,6 KB`) dan `layanan-pensiunan-logo-horizontal.webp` (`17,7 KB`, turun dari `299,6 KB`) — total `37,3 KB` (hemat `653,9 KB` / `-94,6%`); `favicon.png` dan `pwa-192x192.png` dipertahankan PNG.
   - **Meta OpenGraph Absolut & Canonical (`landing/index.html`):** `og:image` & `twitter:image` diubah ke `https://layananpensiunan.id/brand/og-preview.jpg` serta ditambahkan `og:url` dan `<link rel="canonical" href="https://layananpensiunan.id/" />`.
   - **Atribusi Sumber Iklan UTM (`landing/src/App.jsx`):** Membaca `utm_source`, `utm_medium`, `utm_campaign` sekali saat kunjungan awal dengan sanitasi ketat (`/[a-zA-Z0-9_-]{1,40}/`) lalu menyertakan `[Sumber: ...]` pada `notes` (`POST /api/public/leads`) tanpa mengubah skema backend maupun kontrak database.
   - **Verifikasi Lokal Tahap 2:** Build `landing/` lulus, **80/80** `npm --prefix backend test` lulus (`0` fail), serta uji pratinjau browser + verifikasi SQLite sementara memastikan logo `.webp`, meta absolut, dan sanitasi UTM (normal & karakter berbahaya) bekerja tepat.

---

## 10. Gelombang 1 (P0) — Core Data Integrity, Parser, Branch Routing & Mobile/Landing UX (24 November 2026 — Branch `fix/p0-core-integrity-and-ux-20261124`)

Dibangun secara terisolasi murni di atas commit produksi aktif `0f9d43e73119f8db263b629b0a18042477d9321c` (`feat/landing-page-20261122`, tanpa mencampur cabang Kalkulator BNI yang tetap dijaga untuk Gelombang 2) dan **belum dipasang ke VPS produksi** (menunggu verifikasi CI GitHub Actions hijau, pembukaan `GET /api/public/config` pada Nginx publik VPS, serta instruksi deployment pemilik):

1. **Integritas Database & Anti Boot-Brick (`backend/src/db/database.js`, `backend/src/server.js`):**
   - Seluruh pembuatan ID entitas berbasis `Date.now()` (`sim-`, `lead-`, `app-`, `clm-`, `imp-`, `prop-`, `ldoc-`, `aud-`, `h-`, `act-`, `req-`, `ch-`) diganti menggunakan `crypto.randomUUID()` bebas tabrakan.
   - `withTransaction()` menolak callback `async`/Promise secara deterministik, mendukung transaksi bersarang dengan SQLite `SAVEPOINT` + pemulihan properti objek *in-place* (`restoreStateInPlace`) sehingga referensi `stateCache` tidak pernah terlepas (*detached*), dan menjalankan `validateState(stateCache, { production: IS_PROD })` sebelum menulis ke SQLite (`saveStore()` dan pra-commit `withTransaction()`) sehingga state rusak tidak pernah ter-commit ke disk.
   - `saveUploadedFile()` menggunakan `INSERT` murni tanpa menimpa BLOB dokumen milik entitas lain; unggahan ulang bukti klaim (`booking` / `payment`) memakai `booking_file_id` / `payment_file_id` berbasis UUID baru dengan *fallback* kompatibilitas mundur untuk data produksi lama.
2. **Parser XLSX & Impor Leads Skala Besar (`backend/src/utils/lead-import-parser.js`, `backend/src/server.js`):**
   - Ekstraksi sel `<c .../>` *self-closing* diperbaiki agar sel kosong berformat tanpa isi tidak menelan sel berikutnya pada baris yang sama.
   - Pembacaan arsip ZIP XLSX mendukung direktori pusat (*End of Central Directory* `0x06054b50` + *Central Directory* `0x02014b50`, bit 3 *Data Descriptor*) untuk file hasil ekspor *streaming* (Google Sheets / LibreOffice) dengan *fallback* *Local File Header* yang aman.
   - Urutan *unescaping* entitas XML diperbaiki satu lintasan (`&amp;` diproses paling akhir) sehingga string seperti `&amp;lt;` tidak mengalami *double-unescape*.
   - Pemetaan header gaji diperketat (mengecualikan header mengandung `plafon*`, `os pokok`, `pinjaman`, `kredit`) dan *fallback* nomor HP kosong diubah dari `"080000000000"` menjadi `""`.
   - `POST /api/imports` menggunakan struktur `Set` berkinerja `O(R + L)` untuk deduplikasi (mengabaikan string kosong `""` pada cek duplikat nomor HP), dan seluruh endpoint paginasi (`/api/simulations`, `/api/leads`, `/api/applications`, `/api/claims`, `/api/audit-logs`) dibatasi `page >= 1` dan `1 <= page_size <= 200`.
3. **Zona Waktu WIB (`Asia/Jakarta`), Aktuaria & Routing Cabang (`backend/src/utils/time-wib.js`, `backend/src/engines/calc-engine.js`, `backend/src/config/branches.js`, `backend/src/routes/public-leads.js`, `backend/src/server.js`):**
   - Helper terpusat `todayWibIso()`, `yearMonthWibCompact()`, dan `isoTimestampToWibDate()` menggantikan pemotongan tanggal UTC `toISOString().slice(0, 10)` di seluruh kalkulator, pencatatan klaim/simulasi/pengajuan, kuota permintaan leads harian, dan leads publik (bebas pergeseran tanggal pukul `00:00–06:59 WIB`).
   - `evaluateAms2Core` menggunakan `addMonthsClamped()` untuk tanggal jatuh tempo kredit sehingga simulasi pada tanggal 31 tidak lagi kehilangan 1 bulan tenor maksimum akibat luapan kalender JS `setMonth`.
   - Pencocokan cabang di `branches.js` menggunakan batas kata (`\b`) dan pengurutan alias dari terpanjang ke terpendek sehingga `"KOTA SOLOK"` masuk ke `"PADANG"` (bukan `"SOLO"`), `"BANJARBARU"` masuk ke `"BANJARMASIN"` (bukan `"TASIKMALAYA"`), dan kota yang benar-benar tidak dikenali pada `public-leads.js` jatuh ke `"PUSAT JAKARTA"`.
4. **UI Mobile CRM, Kalkulator & Optimasi Aset (`frontend/src/`):**
   - `ListCard` pada `frontend/src/components/common/index.jsx` merender `{footer || children}` serta mendukung item `meta` baik berupa tuple `[label, value]` maupun string tunggal (memulihkan tampilan 6 halaman mobile CRM dan memunculkan kembali tombol `Ubah Akun` di `Users.jsx`).
   - Template WhatsApp di `SimExtras.jsx` menambahkan percabangan eksplisit `bsi.sub_product === "PENSIUN"`, dan tombol `"Ulangi dari 0"` (beserta tombol reset per bank) di `Calculator.jsx` membersihkan parameter URL `?lead=` agar simulasi baru tidak salah menempel pada nasabah sebelumnya.
   - Kedua logo PNG di `frontend/public/brand/` dioptimasi ukurannya dan dilayani melalui `<picture>` WebP + fallback PNG di `Logo.jsx` tanpa memutus referensi yang ada.
5. **Landing Page Runtime Turnstile, Ergonomi Lansia & Pembersihan Dependensi (`landing/`, `docs/RUNBOOK.md`):**
   - Endpoint baru `GET /api/public/config` dibuka pada *Public Surface Guard* (`X-LP-Surface: public-landing`) untuk mengembalikan `{ turnstile_site_key: process.env.TURNSTILE_SITE_KEY || "" }` secara dinamis saat *runtime*, dan dibaca otomatis oleh `landing/src/App.jsx` bila *build-time key* kosong (dokumentasi `location = /api/public/config` ditambahkan pada [RUNBOOK.md](RUNBOOK.md)).
   - `landing/index.html` menempatkan blok `<noscript>` di atas *splash screen* (`z-index: 100000`) serta menyediakan kartu *fallback* CSS otomatis `5,5 detik` apabila jaringan/skrip lambat memuat.
   - Kontras teks abu-abu tipis ditingkatkan memenuhi standar keterbacaan lansia WCAG AA (`>= 4,5:1`), target sentuh tombol *header* diperbesar (`>= 42–44px`), komponen `CorporateView` dipisah dengan `React.lazy` (bundle awal turun dari `341,45 kB` menjadi `240,18 kB`), dan pemutaran `.mp3` ditunda sepenuhnya (`preload="none"`, tanpa `src` awal, default suara nonaktif) hingga pengguna mengaktifkan suara.
   - Ke-17 dependensi tak terpakai di `landing/package.json` dihapus sehingga `npm audit --omit=dev` pada `landing/` mencapai **`0 vulnerabilities`**.
6. **Verifikasi Lokal Pra-Push (24 November 2026):**
   - Suite unit & integrasi backend (`npm --prefix backend test`, termasuk suite baru `tests/p0-core-integrity-20261124.test.mjs`): **84/84 pengujian LULUS 100%** pada database sementara.
   - Suite HTTP keamanan, RBAC, dan aturan bisnis (`node backend/tests/security-and-api.test.mjs`): **LULUS 100%**.
   - Uji peramban E2E produksi sintetis (`node ops/browser-smoke.mjs`): **LULUS 100%** (*login/password gate*, pengaturan produksi, penugasan supervisor Siantar, *review* dokumen individual, dan persetujuan/pembayaran klaim).
   - Build produksi `frontend/` dan `landing/` serta audit kerentanan `landing/` (`0 vulnerabilities`): **LULUS 100%**.
   - **GitHub Actions CI & Aktivasi VPS (24 November 2026):** Run [#45361118775](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/45361118775) (**SUCCESS**, artefak `runtime-release-918e0b42347db5e5b2ab53955135ba37cb488f36`, `3,21 MiB`). Rilis `918e0b42347db5e5b2ab53955135ba37cb488f36` dilaporkan pemilik sudah **LIVE di VPS** (`status=active_verified`, `18/18 server_doctor` hijau, dan `GET /api/public/config` aktif pada Nginx `layananpensiunan.id`).

---

## 11. Gelombang 2 — Integrasi Bersih Modul Kalkulator BNI (24 November 2026 — Branch `feat/wave2-bni-integration-20261124`)

Dibangun di worktree terisolasi murni di atas baseline produksi aktif `918e0b42347db5e5b2ab53955135ba37cb488f36` (`fix/p0-core-integrity-and-ux-20261124`), mem-porting varian BNI paling mutakhir dari `feat/bni-demo-ceo-20261119` (`b9b4172`) beserta aset logo resmi BNI (`logo-bni.png`, `logo-bni-mark.png`, `logo-bni-pdf.jpg`) tanpa mengubah `landing/`, `/api/public/*`, patch hardening `6381be5`, maupun perbaikan P0 `918e0b42`, dan **belum dipasang ke VPS produksi** (menunggu CI hijau dan instruksi deployment pemilik):

1. **Mesin Hitung & Kompatibilitas Produksi BNI (`backend/src/config/bni-product-config.js`, `backend/src/engines/bni-calc-engine.js`, `backend/src/config/default-parameters.js`, `backend/src/db/database.js`):**
   - Mendukung penuh BNI Fleksi Reguler (Kode 1) dan BNI Fleksi Pra Purna (Kode 4) dengan Skema AJK CAR Menurun, subsidi premi s.d. `150 permil`, jadwal Pra Purna (`bni_disbursement_date`, `bni_tmt_pensiun_date`), rekomendasi plafon & tenor otomatis, blokir angsuran/tabungan/prapensiun, serta penolakan eksplisit `UNAVAILABLE` untuk produk/kombinasi yang belum terkonfirmasi.
   - Menjaga *read-only* SQLite boot pada mode produksi (`IS_PROD`): database produksi lama yang masih menyimpan konfigurasi `bank_bni` versi `partner_bank` (`active: false`) tetap dapat boot bersih tanpa mutasi otomatis hingga Super Admin mengeksekusi `POST /api/calc/params/bank_bni/activate` (`{ confirm: true }`) yang menyimpan `partner_parameters.bank_bni.fleksi` secara aman dan kompatibel untuk rollback.
2. **Penutupan 4 Jebakan Keamanan & Integritas Gelombang 2:**
   - **SVG XSS & PDF `permil` ASCII (`backend/src/engines/calc-engine.js`):** Seluruh interpolasi dinamis pada blok SVG `if (isBniFleksi)` dibungkus `escapeXml(...)`; seluruh teks permil pada PDF BNI beraksen oranye (`/ImBni` `/DCTDecode`) menggunakan teks ASCII `permil` agar tidak hilang menjadi spasi oleh `escapePdfText()`.
   - **`SIMULATION_INPUT_WHITELIST` BNI (`backend/src/server.js`):** Mendaftarkan seluruh field resmi BNI (`bni_product_code`, `bni_insurance_scheme`, `insurance_scheme`, `bni_dbr_pct`, `dbr_pct`, `bni_disbursement_date`, `bni_tmt_pensiun_date`, `blokir_angsuran_count`, `blokir_tabungan_count`, `blokir_prapensiun_count`) sehingga `POST /api/simulations` mempertahankan atribut BNI sambil tetap memangkas field liar.
   - **Validasi Parameter BNI & Dual-Control (`backend/src/server.js`):** `sanitizeBniParamUpdates()` dan `validateAndApplyPartnerUpdate()` memanggil `hasForbiddenKeys()` (rekursif) dan menolak payload berbahaya / terkunci dengan `HTTP 400` (`err.status = 400`, bukan `500`), baik pada `PUT /api/calc/params/bank_bni` langsung maupun pada persetujuan proposal `POST /api/calc/params/proposals/:id/decide` di dalam `withTransaction()`.
   - **Zona Waktu WIB & UUID Non-Kolisi (`backend/src/engines/bni-calc-engine.js`, `backend/src/engines/calc-engine.js`, `backend/src/server.js`):** Seluruh default tanggal proses memakai `todayWibIso()` (`Asia/Jakarta`), dan seluruh ID entitas tetap memakai `crypto.randomUUID()` (0 sisa `Date.now()` ID).
3. **Frontend BNI Selaras P0 (`frontend/src/`):**
   - `Logo.jsx` mempertahankan `<picture>` `.webp`/`.png` untuk logo utama sekaligus menambahkan varian `PartnerLogo` BNI (`lockup`, `pill`, `icon`).
   - `Calculator.jsx` dan `ResultView.jsx` menampilkan alur kalkulator & hasil akhir BNI lengkap dengan `detachLeadQueryParam()` pada seluruh tombol reset termasuk `resetBniFleksiForm`.
   - `SimExtras.jsx` menambahkan template ringkasan WhatsApp khusus BNI Fleksi sambil mempertahankan cabang P0 `bsi.sub_product === "PENSIUN"`, dan `Settings.jsx` menambahkan panel konfigurasi/aktivasi BNI sambil mempertahankan proteksi `user.capabilities?.web_backup === false`.
4. **Verifikasi Lokal Pra-Push (24 November 2026):**
   - Suite unit & integrasi backend (`npm --prefix backend test`, mencakup 10 suite presisi workbook BNI `tests/bni-calculator.test.mjs` dan 3 suite keamanan Gelombang 2 `tests/bni-wave2-security-20261124.test.mjs`): **97/97 pengujian LULUS 100%** pada database sementara.
   - Suite HTTP keamanan, RBAC, dan aturan bisnis (`node backend/tests/security-and-api.test.mjs`): **LULUS 100%**.
   - Uji peramban E2E produksi sintetis (`node ops/browser-smoke.mjs`): **LULUS 100%**.
   - Build produksi `frontend/` (`2599 modul`) dan `landing/` (`0` perubahan pada `landing/`): **LULUS 100%**.
   - **GitHub Actions CI & Aktivasi VPS (24 November 2026):** Run [#45374413150](https://github.com/roveradmin1st/layanan_pensiun/actions/runs/45374413150) (**SUCCESS**, commit `c1af10047abf89875ce5af16d4c39dc850d12dfe`). Rilis `c1af10047abf89875ce5af16d4c39dc850d12dfe` dilaporkan pemilik sudah **LIVE dan terverifikasi penuh di VPS** (`status=active_verified`, `18/18 server_doctor` hijau, kedua surface CRM & `layananpensiunan.id` berjalan mulus).

---

## 12. Gelombang 3 (P1) — Hardening Auth/CSRF, RBAC `bsi_only`, UU PDP, UX PWA & Pipeline `ops/` (24 November 2026 — Branch `fix/wave3-p1-security-rbac-uupdp-20261124`)

Dibangun di worktree terisolasi murni di atas baseline produksi aktif `c1af10047abf89875ce5af16d4c39dc850d12dfe` (`feat/wave2-bni-integration-20261124`) dan **belum dipasang ke VPS produksi** (menunggu verifikasi CI GitHub Actions `validate.yml` hijau, sinkronisasi operator root atas berkas `ops/server_release.py` & `ops/server_doctor.py` yang berubah, serta instruksi deployment pemilik):

1. **Hardening Auth, Cookie `HttpOnly` & CSRF (`backend/src/server.js`, `backend/src/security/login-limiter.js`, `frontend/src/lib/api.js`, `frontend/src/context/AuthContext.jsx`):**
   - Menghentikan penyimpanan dan pembacaan `lp_access_token` di `sessionStorage` pada `frontend/src/lib/api.js` dan `AuthContext.jsx` (sesi web bergantung penuh pada cookie `lp_token` `HttpOnly; Secure; SameSite=Lax` via `withCredentials: true`).
   - Mengunci penandatanganan & verifikasi JWT ke `algorithms: ["HS256"]` dan menambahkan batas usia sesi absolut `MAX_SESSION_AGE_SECONDS` (default 7 hari melalui klaim `sid_iat`) pada `POST /api/auth/refresh` (menolak `401 SESSION_MAX_AGE_EXCEEDED` bila terlampaui).
   - Menambahkan middleware proteksi CSRF pada seluruh mutasi internal (`POST`/`PUT`/`PATCH`/`DELETE` di `/api/*` selain `/api/public/*`): menolak `Sec-Fetch-Site: cross-site`, memvalidasi `Origin` bila hadir, dan mewajibkan header `X-Requested-With: XMLHttpRequest` (dikirim otomatis oleh instance axios `api.js`).
   - Memisahkan `forgotPasswordLimiter` dan `changePasswordLimiter` dari `loginLimiter` sehingga *flood* `/api/auth/forgot-password` tidak mengunci login karyawan sah, menerapkan normalisasi subnet IPv6 `/64` (`normalizeClientIp`) pada `LoginLimiter` & `PublicLeadLimiter`, serta memasang rate limiter pada `POST /api/auth/change-password`.
2. **Pengetatan RBAC, Isolasi `bsi_only` & Integritas Dokumen/Audit (`backend/src/server.js`, `backend/src/db/database.js`, `backend/src/routes/public-leads.js`, `frontend/src/lib/api.js`, `frontend/src/components/pwa/FilePreviewModal.jsx`):**
   - Pada `PATCH /api/users/:id`, hak mengubah `password` dan status `active` akun dicabut dari `admin_branch` dan `sales_manager` (eksklusif `super_admin` dan `admin_ops`, menolak `403 CREDENTIAL_CHANGE_FORBIDDEN`).
   - Isolasi `isBsiScopedUser(user)` diterapkan konsisten pada `canAccessLead()` dan `scopeLeads()` (termasuk pemblokiran lead milik marketing/SM `all_bank`, lead dengan simulasi/pengajuan non-BSI, serta pool unassigned usia `> 70`), disertai validasi tipe string ketat pada `PATCH /api/leads/:id` (menolak *Type Confusion* seperti `name: 12345` dengan `HTTP 400`).
   - `POST /api/claims/:id/proof` dikunci setelah status `APPROVED` maupun `PAID` (`409 CLAIM_PROOF_LOCKED`) kecuali alur revisi resmi yang tercatat di riwayat & audit log; ditambahkan `requireRoles` + audit log pada `POST /api/simulations/:id/approve` dan `DELETE /api/documents/:id`, serta pencatatan audit pada seluruh endpoint unduh dokumen KYC sensitif (`GET /api/documents/:id/download`, `GET /api/applications/:id/documents/:key`, `GET /api/claims/:id/file/:type`).
   - Memisahkan penyimpanan log audit publik ke tabel SQLite `audit_events` (*append-only*, kolom `surface = 'public' | 'internal'`, dengan endpoint `GET /api/audit-events` khusus `super_admin`/`admin_ops`) sehingga trafik `/api/public/leads` tidak dapat menggulung 1.000 entri `store.audit_logs` internal.
   - Memaksakan ekstensi berkas resmi sesuai hasil *magic bytes* `detectSafeDocumentType` (`enforceDetectedExtension`) pada seluruh endpoint unggahan, membatasi MIME `Blob` pada `openFile()` (`application/pdf`, `image/png`, `image/jpeg`), dan menutup otomatis `FilePreviewModal` beserta pencabutan `blob:` URL saat event `auth:logout` terpanggil.
3. **Kepatuhan UU PDP & Penyempurnaan UX PWA (`landing/`, `frontend/`):**
   - Form konsultasi pada `landing/` (`App.jsx`, `GameIntro.jsx`) menambahkan modal ringkas *Pemberitahuan Privasi & Pelindungan Data Pribadi (UU No. 27 Tahun 2022)* beserta *checkbox* persetujuan eksplisit wajib centang sebelum kirim; backend `POST /api/public/leads` memvalidasi `pdp_consent === true` dan menyimpan `consent_at` & `consent_version` (`UU-PDP-2026-v1`) pada entitas lead.
   - PWA `frontend/` menambahkan `AppErrorBoundary`, pemulihan otomatis satu-kali `vite:preloadError` pasca-rilis, validasi `Content-Type` sebelum caching `/assets/*` pada `sw.js` (mencegah cache fallback `text/html`), mengganti *auto-reload* paksa `controllerchange` di `pwa.js` menjadi banner pembaruan non-destruktif (`PwaUpdateBanner`), memisahkan `recharts` secara *lazy-load* (`FinancialTrendChart.jsx`), dan memperbaiki loncatan kursor tengah pada `CurrencyInput.jsx`.
4. **Hardening Pipeline `ops/` (`.github/workflows/deploy.yml`, `ops/server_release.py`, `ops/server_doctor.py`):**
   - `.github/workflows/deploy.yml`: memindahkan staging unggahan arsip di VPS ke direktori privat `~/.lp-deploy-staging` (`chmod 700`) dan membungkus eksekusi `lp-release apply` dengan `systemd-run --wait --collect` (fallback aman bila `sudo -n systemd-run` tidak tersedia).
   - `ops/server_release.py` (`v1.2.0`): menambahkan re-verifikasi `manifest["commit"] == target_commit` dan checksum arsip pasca-backup & akuisisi lock (anti-TOCTOU), deteksi `startswith("skipped")` pada `execute_backup_safely()`, serta `safe_cleanup_release_dir()` yang memutus symlink `backend/data` sebelum `shutil.rmtree` dan menolak penghapusan bila `backend/data` bukan symlink.
   - `ops/server_doctor.py`: memperluas `database_worker()` dan cek `production_database_and_credentials` untuk memverifikasi izin berkas `0600` (tanpa izin grup/publik & bukan symlink) pada `enterprise.sqlite` (tetap `18/18` cek).
   - **Catatan Instalasi VPS:** Karena `ops/` tidak termasuk arsip `lp-release`, berkas `ops/server_release.py` dan `ops/server_doctor.py` disinkronkan terpisah oleh operator root dengan verifikasi SHA-256 setelah CI hijau.
5. **Verifikasi Lokal Pra-Push (24 November 2026):**
   - Seluruh suite unit & integrasi backend (`97` test eksisting + `10` test baru `tests/wave3-p1-security-rbac-uupdp-20261124.test.mjs`): **107/107 pengujian LULUS 100%** pada database sementara.
   - Suite HTTP keamanan, RBAC, dan integritas operasional (`node backend/tests/security-and-api.test.mjs`): **LULUS 100%** pada salinan sementara.
   - Uji peramban E2E produksi sintetis (`node ops/browser-smoke.mjs` dengan cookie `HttpOnly` tanpa `sessionStorage` token): **LULUS 100%**.
   - Build produksi `frontend/` (`FinancialTrendChart` + `vendor-charts` terpisah *lazy-load*) dan `landing/` (modal & persetujuan UU PDP): **LULUS 100%**.

### Catatan Memori Pekerjaan Selanjutnya (Lokal)

- **Audit Rumus Excel Bank Mandiri Taspen (`Si Pin-Pen v8.3.1 Dragonite` & `Si EMan v5.1`):** Analisis mendalam seluruh rumus, tabel tarif asuransi, bunga efektif, grace period, serta temuan anomali spreadsheet telah selesai didokumentasikan secara lokal. Implementasi & uji lokal kalkulator Bank Mandiri Taspen ditunda terpisah setelah rilis Gelombang 3 (P1) ini rampung dan terverifikasi.

---

## 12. Penyelarasan Akurasi Kalkulator Bank Mestika & Paritas Multi-Role (27 November 2026 — Lokal, Belum Di-deploy ke VPS)

**Branch Tugas Terisolasi:** `fix/calc-mestika-20261127` (worktree `.ops-private/worktree-mestika-20261127`, berpijak langsung di atas baseline produksi aktif `abfccbdfac61998e6fc06f0fdd242c19efa3400e` — Wave 3 P1 aktif penuh beserta `ops/server_release.py` v1.2.0 & `ops/server_doctor.py`).

### A. Akar Masalah & Keputusan Kebijakan CEO (27 November 2026)
1. **Batas Usia Produk `Reguler` (10% p.a.) vs `Reguler Plus` (12% p.a.):**
   - Sebelumnya `regulerMaxAgeYears` bernilai `65`, sehingga debitur kelahiran 1961 (usia `65 thn 0 bln` s.d. `65 thn 11 bln`, contoh: Ibu Damennaria Purba `02-06-1961` pada transaksi `27-11-2026` → `65 thn 5 bln`) masuk ke `Reguler Plus` (`12%` p.a., Maks Plafond `Rp365.838.213`).
   - Sesuai rumus workbook sumber `TBA-MSTK 1.0` (`Sheet1!C9`: `=IF(Sheet2!C7<66,"Reguler",IF(Sheet2!C7<69,"Reguler Plus","melebihi usia"))`), PDF Kalkulator Official Bank Mestika `versi 1.5`, dan persetujuan CEO (**Point 1: Yes**), batas usia `Reguler` (`10%` p.a.) dikoreksi menjadi **`< 66 tahun`** (`0` s.d. `65 thn 11 bln`), dan `Reguler Plus` (`12%` p.a.) berlaku mulai **`>= 66 tahun`**.
   - Hasil rekonsiliasi kasus Ibu Damennaria Purba (`Gaji IDPB Rp4.500.000`, `Plafond Rp407.300.000`, `Tenor 173 bln`) kini **100% identik (`Rp0` selisih)** dengan PDF Calc Official Mestika `v1.5`: Maks Plafond `Rp407.391.698`, Angsuran `Rp4.453.997`, Biaya Pencairan `Rp89.606.000`, Retensi `Rp13.361.992`, Total Potongan `Rp102.967.992`, Sisa Bersih `Rp304.332.008`, Sisa Gaji `Rp46.003`.
2. **Perlakuan Usia `>= 69 Tahun` (Point 2 CEO: Tidak Ditolak, Hanya Notice / Warning):**
   - Debitur berusia `>= 69 tahun` (selama sisa masa kredit menuju batas usia lunas `79 thn 11 bln` masih positif) **tidak lagi ditolak (`errors` kosong, `overall_ok: true`)**, tetap dihitung pada skema `Reguler Plus` (`12%` p.a.), dapat disimpan, dicetak PDF/SVG, dan diajukan ke proses berkas (`POST /api/simulations/:id/approve`), disertai banner **Notice Ketentuan Usia** pada form kalkulator, ringkasan hasil, daftar validasi, PDF, SVG, dan AI Summary.
3. **Paritas 100% Lintas Seluruh 5 Role & Kompatibilitas Read-Only Production Boot:**
   - Ditambahkan `resolveMestikaConfig()` (`policyVersion: "tba-mstk-20261127-v2"`) sehingga database produksi lama yang masih menyimpan `regulerMaxAgeYears: 65` tanpa `policyVersion` otomatis ternormalisasi ke `66` secara *in-memory* tanpa menulis ke SQLite saat *cold boot* produksi, sembari tetap menghormati kustomisasi eksplisit Super Admin berikutnya.
   - `GET /api/calc/limits` (`server.js`) kini mengekspor parameter operasional lengkap `bank_mestika` sehingga hasil rekomendasi *live* di UI (`Calculator.jsx`) dan API server (`/api/calc/max`, `/api/calc/preview`) terbukti **100% identik pada seluruh 5 role** (`super_admin`, `admin_ops`, `admin_branch`, `sales_manager`, `marketing`), dengan isolasi ketat akun `bsi_only` tetap terjaga.
   - Perhitungan sisa bulan menuju batas usia lunas diselaraskan ke semantik `DATEDIF(..., "m")` Excel (`datedifMonthsCalendar`) agar bebas selisih `+1` bulan pada tanggal proses akhir bulan (`29/30/31`).

### B. Bukti Pengujian Lokal & Status Rilis (27 November 2026)
- **Pengujian Lokal (Telah Dieksekusi & Lulus 100%):**
  - Suite backend lengkap (`109/109` tes termasuk `tests/mestika-calculator-multi-role.test.mjs`): **LULUS 100%** (mencakup Golden Vector Damennaria Purba & AMIR, transisi `65 thn 11 bln` vs `66 thn 0 bln`, alur Notice Usia `>= 69 thn` hingga `approve`, serta uji paritas E2E 5 role pada mode `NODE_ENV=production` di atas simulasi DB produksi lama dan pasca-perubahan parameter Super Admin).
  - Suite keamanan & RBAC terintegrasi (`backend/tests/security-and-api.test.mjs` pada sandbox sementara): **LULUS 100%** (5/5 tahap).
  - Build produksi `frontend/` (`vite build`, 2601 modul) dan `landing/` (`vite build`, 1584 modul): **LULUS 100%**.
- **GitHub Actions CI & VPS Produksi:** Commit `20bbadda233a3e0485a0436bf86796ac00964c37` telah lulus GitHub Actions `validate.yml` Run #44 (`https://github.com/roveradmin1st/layanan_pensiun/actions/runs/45980368219`).

---

## 13. Kepemilikan Langsung Sales Manager (Two-Track) & Backup Unggah Dokumen Tim (3 Desember 2026 — Commit `0f68587`)

**Branch Tugas:** `fix/sm-direct-application-upload-20261203` (`0f6858720c3021b1bb70b40f76f63601084021f6`, berpijak langsung di atas `20bbadda233a3e0485a0436bf86796ac00964c37`):
- Mendukung 2 jalur pengajuan berkas & klaim pada peran Sales Manager: **Jalur 1 (Milik Langsung SM / `owner_type: "sales_manager"`)** bagi SM yang memproses nasabah sendiri tanpa marketing (termasuk penyelamatan otomatis pengajuan produksi lama dengan `marketing_id === sm.id`), serta **Jalur 2 (Backup Tim / `owner_type: "marketing"`)** di mana SM dapat membantu mengunggah & mengirim berkas anggota timnya tanpa mengambil alih kepemilikan data maupun klaim Marketing.
- Rangkaian pengujian `tests/sm-direct-and-team-upload.test.mjs` lulus penuh (`113/113` tes backend) dan telah terdorong ke `origin`.

---

## 14. Pemilihan Database per Kota & Domisili, Kontak Ganda Nasabah, serta Pusat Tarik & Distribusi Otomatis Produktif (4–5 Desember 2026 — Branch `feat/leads-city-contacts-autodist-20261204`)

**Basis Kode:** Dibangun bersih di atas commit `0f6858720c3021b1bb70b40f76f63601084021f6` (`origin/fix/sm-direct-application-upload-20261203`) sehingga seluruh perbaikan Wave 1–3, Bank Mestika (`20bbadd`), dan SM Two-Track Upload (`0f68587`) tetap terbawa 100%.

### A. Lingkup Perubahan Aplikasi (`backend/` & `frontend/`)
1. **Pemilihan Database Berdasarkan Kota & Deteksi Kota Domisili Marketing (`branches.js`, `server.js`, `Leads.jsx`, `CityDatabaseModal.jsx`, `Users.jsx`):**
   - Menambahkan peta kota/kabupaten kanonikal per cabang (`BRANCH_CITIES`), normalisasi pencocokan kota (`doCitiesMatch`), serta perbaikan bug *fallback* statis `"Kota Bandung"` pada impor/input menjadi inferensi cerdas `inferCityFromLeadContext()` (dan pembersihan non-destruktif artefak `"Kota Bandung"` pada cabang non-Bandung).
   - Menambahkan atribut opsional `domicile_city` pada profil `user` (dapat diatur via `PATCH /api/auth/domicile` oleh Marketing maupun melalui pengelolaan Pengguna oleh Admin/SM, tervalidasi di dalam cakupan cabang).
   - Menambahkan dropdown **Filter Kota** pada tabel Database Leads untuk seluruh 5 role, serta modal **Pilih Database Kota** (`POST /api/leads/claim-by-city`) bagi Marketing untuk mengambil mandiri database dari Pool Cabang / Antrean SM pembina sesuai kota domisili (kuota maks `5 data/hari WIB`, *anti-hoarding guard* `<= 15` data baru, patuh batas cabang, isolasi Multi-SM, dan `bsi_only`), sekaligus menyimpan otomatis kota domisili Marketing untuk sebaran otomatis berikutnya.
2. **Kontak Nasabah 2 Tampilan Kondisional — Nomor HP & Telepon (`lead-import-parser.js`, `public-leads.js`, `LeadContactDisplay.jsx`, `LeadFormDialog.jsx`, `LeadDetailSheet.jsx`):**
   - Mendukung penyimpanan terpisah `mobile_phone` (No. HP/WA seluler `08...`) dan `telephone` (Telepon rumah/kantor kode area `021/061/0622...` atau kontak kedua), sambil menjaga `phone` utama tetap sinkron dan mengklasifikasikan data produksi lama secara *on-the-fly* (`resolveLeadContacts`) tanpa mutasi SQLite saat *cold boot* produksi.
   - Parser impor `.xlsx`/`.csv` mendeteksi 2 kolom kontak terpisah (`Nomor HP` & `Telepon`) maupun 1 kolom gabungan (`0622-21456 / 081376504596`).
   - Antarmuka menampilkan kedua nomor bila keduanya diinput, atau **hanya salah satu saja** (tanpa baris/label kosong) apabila salah satu tidak diinput.
3. **Pusat Tarik Data (`Recall`) & Distribusi Otomatis Leads Berbasis Produktivitas (`lead-distribution-engine.js`, `server.js`, `AutoDistributeModal.jsx`):**
   - Khusus `super_admin` dan `admin_ops` melalui tombol utama **Distribusi Otomatis Leads** di halaman Database Leads (wajib melewati tahap **Simulasi Pratinjau / `dry_run: true`** sebelum eksekusi transaksi atomik):
     - **Tarik Data ke Pool (`POST /api/leads/recall`):** Mengumpulkan leads mengendap (`baru` atau opsional `follow_up` macet `>= N` hari) menjadi satu di Pool Terpusat. Dilengkapi **Hard Lock 100%** yang melindungi mutlak seluruh leads berstatus `proses`/`berhasil` atau yang memiliki Pengajuan Berkas (`applications`, termasuk *Direct SM*), Simulasi `approved`, maupun Klaim (`claims`).
     - **Distribusi Otomatis Produktif (`POST /api/leads/auto-distribute` & upgrade `POST /api/imports`):** Menilai skor produktivitas objektif (`Top Performer`, `Produktif`, `Belum Dapat Data`, vs `Kurang Produktif` berbasis endapan `stalled_untouched_baru >= 2 hari`), melewati akun kurang produktif, memprioritaskan kecocokan `lead.city` ↔ `user.domicile_city` di dalam cabang & `bank_scope` yang sah, serta menyediakan mode penugasan terarah ke Tim SM / Marketing produktif pilihan.

### B. Bukti Verifikasi Lokal Pra-Push (5 Desember 2026)
- **Full Backend Regression & E2E Suite (`npm --prefix backend test`, termasuk `tests/leads-city-contacts-autodist.test.mjs`):** **115/115 pengujian LULUS 100%** (`0` gagal).
- **Suite Keamanan HTTP, RBAC & Integritas Operasional (`backend/tests/security-and-api.test.mjs` pada sandbox terisolasi):** **LULUS 100%** (5/5 tahap).
- **Build Produksi:** `frontend/` (`2604` modul) dan `landing/` (`1584` modul) **LULUS 100%** tanpa error.
- **GitHub Actions CI (`validate.yml`):** Run **#47 LULUS (`completed / success`)** — `https://github.com/roveradmin1st/layanan_pensiun/actions/runs/47383282701` (`4fd8ba67b2cdfe7bc8185a47abb72077158f69db`).

---

## 15. Perbaikan UX Mobile iPhone & Alur 1-Klik `AutoDistributeModal` + Edge Case Kelurahan Pool Cabang (5 Desember 2026 — Branch `fix/autodist-mobile-ux-20261205`)

**Basis Kode:** Dibangun bersih di atas commit produksi `4fd8ba67b2cdfe7bc8185a47abb72077158f69db` (`origin/feat/leads-city-contacts-autodist-20261204`). Tidak mengubah skrip `ops/` root-owned maupun kontrak database `lp-production-20261109-v1`.

### A. Lingkup Perbaikan
1. **Anti-Overflow Dialog di iOS Safari (`frontend/src/components/ui/dialog.jsx`):** Menambahkan `grid-cols-1 overflow-x-hidden [&>*]:min-w-0` pada `DialogPrimitive.Content` (serta `z-10` pada tombol tutup) agar `<select>` / konten panjang tidak pernah melebarkan modal keluar batas layar HP.
2. **Rombak Tata Letak 3-Lapis & Auto-Preview 1-Klik (`frontend/src/components/leads/AutoDistributeModal.jsx`):**
   - Header tetap (*sticky*) dengan *segmented tab switcher* netral (`bg-slate-100` / tab aktif `bg-white`, bebas warna CTA oranye agar tidak dikira tombol eksekusi).
   - Body *scrollable* dengan 3 kartu ringkasan responsif dan `<select>` bertipe `w-full max-w-full truncate` berlabel ringkas.
   - Footer *sticky* selalu terlihat di layar HP tanpa perlu *scroll*, dilengkapi **Live Auto-Preview (`dry_run: true`, *debounce* `200ms` dengan *stale-request guard*)**, bar status jumlah data siap ditarik/disebar, tombol eksekusi 1-klik berlabel dinamis (`Tarik {N} Data ke Pool Sekarang` / `Sebarkan {N} Data Sekarang`), dan tombol sekunder `Hitung Ulang`.
3. **Stabilitas & Layout Sticky `CityDatabaseModal.jsx` (`frontend/src/components/leads/CityDatabaseModal.jsx`):** Membungkus `poolCities` dengan `useMemo` agar pilihan kota tidak ter-reset saat *re-render*, serta menerapkan layout `max-h-[90dvh] overflow-x-hidden` dengan footer *sticky*.
4. **Edge Case Klaim Kelurahan Lokal Pool Cabang Sendiri (`backend/src/server.js`):** Pada `POST /api/leads/claim-by-city`, jika nama daerah/kelurahan (seperti `Pagar Batu`, `Ujung Padang`, `Banjar`) nyata berada pada Pool cabang Marketing sendiri, klaim tetap diizinkan (`HTTP 200`) tanpa menimpa `domicile_city` dengan kata alias cabang lain; klaim lintas cabang tetap ditolak `HTTP 400`.
5. **Pengujian Regresi & Mobile Viewport (`backend/tests/leads-city-contacts-autodist.test.mjs`, `ops/browser-smoke.mjs`):** Menambahkan uji regresi klaim kelurahan lokal `Pagar Batu` & `Ujung Padang` vs penolakan lintas cabang `Medan`, serta uji Playwright *mobile viewport* iPhone `390×844` (verifikasi `0` *horizontal overflow*, *auto-preview* aktif otomatis, tombol eksekusi *sticky* terlihat di viewport, dan eksekusi 1-klik sukses `HTTP 200`).

---

## 16. Implementasi MoM Tim Nias — Akses Permintaan Data Marketing, Save as Draft Dua Lapis, & Referral Link Landing Page (8 Desember 2026 — Branch `feat/mom-nias-requests-draft-referral-20261208`)

**Basis Kode & Worktree Terisolasi:** Dibangun bersih di `.ops-private/worktree-mom-nias-20261208` di atas commit `70f6d04` (`ops/hostinger-migration-20261217` ← `a9e029f`). Tidak menambah top-level collection baru pada SQLite (kontrak data `lp-production-20261109-v1` tetap 100% terjaga, *cold boot* `NODE_ENV=production` tetap *read-only*).

### A. Lingkup Perubahan & 10 Pengaman Konflik Logika Lintas Codebase
1. **Menu & Akses "Permintaan Data Marketing" untuk Akun Marketing (`server.js`, `App.js`, `AppLayout.jsx`, `Leads.jsx`, `Dashboard.jsx`):**
   - Menambahkan menu navigasi langsung **Permintaan Data Marketing** (`/permintaan-data`), tab **Permintaan Data Marketing** beserta `MarketingRequestsPanel`, dan tombol **Permintaan Data Marketing** di halaman `/leads` bagi akun `marketing`.
   - Menyatukan kuota harian (`getMarketingDailyQuotaState`) antara **Pilih Database Kota** (`POST /api/leads/claim-by-city`) dan **Permintaan Data Marketing** (`POST /api/lead-requests` + reservasi status `PENDING`) maksimal **5 data/hari WIB** (mencegah celah 5+5=10), mendukung `bank_bni`, serta menjaga paritas `bsi_only` (usia `<= 70` & isolasi bank non-BSI) dan mengecualikan lead *Direct SM*.
2. **Fitur "Save as Draft" Dua Lapis End-to-End (`server.js`, `CalcDraftBar.jsx`, `Calculator.jsx`, `Simulations.jsx`, `Progress.jsx`, `LeadDetailSheet.jsx`):**
   - **Lapis 1 (Kalkulator Simulasi):** `POST/PATCH/DELETE /api/simulations/draft` (disimpan di `store.simulations` dengan `status: "draft"`, `sim_no: DRF-...`, sanitasi `_ui_draft` anti *prototype-pollution* & batas 16 KB, stub `result` aman agar tidak merusak render, ditolak `HTTP 400` pada `/pdf`, `/png`, `/ai-summary`, `/approve`, dikeluarkan dari `total_simulations` & skor produktivitas, serta *in-place upgrade* `DRF-` → `SIM-` saat difinalisasi via `draft_id`).
   - **Lapis 2 (Form Pengajuan Berkas):** `POST /api/applications/draft`, `PATCH /api/applications/:id/draft`, dan `{ as_draft: true }` pada `POST /api/simulations/:id/approve` (disimpan di `store.applications` dengan `is_draft: true`, `pending.type: "draft"`, filter `stage=draft`, form edit data nasabah/pengajuan + catatan draft di `AppDetail`, dikeluarkan dari `pipeline_value` & skor produktivitas hingga `submit`, **terlindungi 100%** dari Recall lewat `buildProtectedLeadSets`, diblokir dari `forward`/`advance` sebelum `submit`, dan mewajibkan plafond/tenor > 0 + 8 berkas PDF lengkap saat `submit`).
3. **Referral Link Landing Page & Kategori "Leads Tertarik" (`referral.js`, `public-leads.js`, `server.js`, `lead-distribution-engine.js`, `ReferralLinkCard.jsx`, `AutoDistributeModal.jsx`, `Users.jsx`, `landing/src/App.jsx`, `landing/src/components/GameIntro.jsx`):**
   - Kode referral deterministik (`LP-XXXXXXXX` dari `user.id`, tanpa mutasi DB *cold boot*) aktif bagi **`marketing`** dan **`sales_manager`** melalui kartu **Link Referral Landing Page Saya** (`https://layananpensiunan.id/?ref=<CODE>` + 1-klik Salin & Bagikan WA).
   - Landing page menangkap `?ref=` (persisten di `sessionStorage`), memanggil `GET /api/public/config?ref=<CODE>` (tanpa perubahan konfigurasi Nginx), menampilkan badge **Konsultan Pendamping Resmi**, dan mengirim `referral_code` pada `POST /api/public/leads` sambil menjaga 100% respons publik `PUBLIC_LEAD_SUCCESS_RESPONSE` dan isolasi bundle publik (`landing/dist` bebas path API internal).
   - Lead dari referral otomatis ter-mapping ke pemilik link dengan status **`tertarik` ("Leads Tertarik")**, mendukung **Direct SM (`owner_type: "sales_manager"`)** yang terisolasi dari pool bawahan, **Auto-Claim** bila nomor HP ada di *unassigned pool*, **Anti-Hijack** bila sudah dimiliki petugas lain/pipeline aktif, dan **Proteksi Recall** (kebal recall standar; hanya dapat ditarik jika Admin Pusat mencentang `include_stalled_tertarik` DAN idle tanpa follow-up **`>= 14 hari`**).

### B. Bukti Verifikasi Lokal (8 & 17 Desember 2026)
- **Full Backend Test Suite (`npm --prefix backend test`, 19 berkas termasuk `tests/mom-nias-requests-draft-referral.test.mjs` & `tests/public-landing-leads.test.mjs`):** **118/118 pengujian LULUS 100%** (`0` gagal).
- **Suite Keamanan & RBAC HTTP (`backend/tests/security-and-api.test.mjs` pada sandbox disposable):** **LULUS 100%** (5/5 tahap).
- **Build Produksi (`VITE_BACKEND_URL=""`):** `frontend/` (`2606` modul) & `landing/` (`1584` modul) **LULUS 100%** tanpa error.
- **Playwright Browser Smoke (`node ops/browser-smoke.mjs`):** **BROWSER PASSED** (termasuk login produksi, review dokumen, klaim PAID, dan mobile `390×844` `AutoDistributeModal`).
- **Playwright E2E Fitur MoM Tim Nias (disposable production server + static/proxy `landing/dist`):** **8/8 cek LULUS**.

---

## 17. Migrasi Darurat Produksi ke Hostinger VPS KVM 2 & Penyiapan Alat DRP (17 Desember 2026 — Branch Ops `ops/hostinger-migration-20261217`)

**Latar Belakang Insiden:** Sejak Senin, 14 Desember 2026 pukul 06:45 WIB hingga Kamis, 17 Desember 2026 siang, infrastruktur lama Biznet Gio (`139.190.106.136`) terdampak gangguan besar (*ransomware outage*) yang membekukan I/O disk VM (`Nginx 504` & `SSH banner exchange timeout`) serta mengunci akses Google SSO portal domain. Atas keputusan CEO & pemilik, produksi dimigrasikan ke **Hostinger VPS KVM 2** yang independen (`AS47583`).

### A. Bukti Verifikasi Server Langsung (17 Desember 2026, 12:54 WIB)
- **Host & Jaringan Produksi Baru:**
  - **FQDN Publik Aktif (HTTPS TLS Let's Encrypt):** `https://srv2284314.hstgr.cloud/` (berlaku s.d. `2027-03-17`, `snap.certbot.renew.timer` aktif, HSTS `max-age=63072000`, HTTP/2).
  - **IPv4 / IPv6 Dedicated:** `189.30.161.236` / `2a02:4780:59:2fb6::1` (Ubuntu `24.04.5 LTS`, 2 vCPU AMD EPYC, `7,8 GiB` RAM, `93,44 GiB` ruang disk bebas dari `96 GiB` NVMe).
  - **Vhost Publik Terisolasi (`layananpensiunan.id` & `www.layananpensiunan.id`):** Sudah siap di `/etc/nginx/sites-enabled/layanan-pensiunan-public` (`X-LP-Surface: public-landing`, hanya mengizinkan `POST /api/public/leads` & `GET /api/public/config`, menolak `/api/*` lain dengan `404`).
- **Receipt Rilis Awal Hostinger (`lp-release status` — `op-bootstrap-1797486847-1a600fba`):**
  - `status`: **`active_verified`** (`alignment: aligned`, `controller_version: 1.2.0`), `active_commit`: **`a9e029fb1c8eb296c187aa7250a92af607e1a52b`**, `PID 10790` user `lpapp` (`1` fork `127.0.0.1:4000`, `Node v24.22.2`).
- **Database Produksi & Pemeriksaan Kesehatan (`18/18 server_doctor.py` LULUS):**
  - Dipulihkan dari arsip offsite terenkripsi `layanan-pensiunan-20261122T130851Z-a4ec2f9f.sqlite.gpg` secara interaktif oleh pemilik tanpa eksposur passphrase (`38` users / `28` aktif, `287` leads, `149` simulations, `6` applications, `16` files, mode `0600` `lpapp:lpapp`, `integrity: ok`).
  - Seluruh **18/18 cek `server_doctor.py` LULUS (`server_checks_passed: true`)**.

### B. Penambahan Alat Operasi DRP (`ops/hostinger-migration-20261217` — Commit `70f6d04`, CI Run #49998564673 SUCCESS)
- `ops/server_doctor.py` (+ unit test di `ops/tests/test_server_doctor_export.py`): Mendukung konfigurasi opsional *root-owned* `/etc/layanan-pensiunan/doctor.json` (`public_host` & `cert_path`) dengan *fallback* penuh ke IP lama `139.190.106.136` agar 100% *backward-compatible*.
- `ops/provision_ubuntu2404.sh`, `ops/bootstrap_first_release.py`, dan `ops/unlock_and_launch.sh`: Pipeline *idempotent* penyiapan server Ubuntu 24.04 baru dari nol, dekripsi interaktif aman, dan aktivasi rilis pertama yang 100% selaras dengan `lp-release`.

---

## 18. Fitur Daily Report Admin (Opsi A — Generator Grup WhatsApp) & Penguatan Mixed-Case `/API/*` (`CWE-178`) (23 Desember 2026 — Branch `feat/admin-auto-report-20261223`)

**Basis Kode & Worktree Terisolasi:** Dibangun bersih di `.ops-private/worktree-admin-report-20261223` langsung di atas rilis produksi aktif Hostinger VPS `d70b2de9f240de77560b1f129666d2d92c3bb8f9` (`feat/mom-nias-requests-draft-referral-20261208`). Tidak menambah dependensi `npm` baru, tidak mengubah skrip `ops/` root-owned, dan **tidak menyentuh `kv_store.enterprise_state`** maupun `state-schema.js` (kontrak data `lp-production-20261109-v1` tetap 100% terjaga; *cold boot* produksi tetap *read-only* terhadap `kv_store`).

### A. Lingkup Perubahan
1. **Tabel SQLite Terpisah (`backend/src/db/database.js`):** Menambahkan tabel `admin_daily_reports` (*unique upsert* pada `(report_date, period_mode, admin_user_id, area_key)`) dan `admin_report_settings` beserta helper berparameter yang terpisah dari `kv_store.enterprise_state` dan otomatis ikut tersalin oleh `server_backup.py`.
2. **Engine Laporan & Formatter WA (`backend/src/utils/admin-report-builder.js`):**
   - Menegakkan isolasi peran `PORTAL_ADMIN_ROLES` (`super_admin`, `admin_ops`, `admin_branch`), penguncian cabang untuk `admin_branch`, isolasi ketat `bsi_only`, dan tanggal bisnis **WIB (`Asia/Jakarta`, UTC+7)**.
   - Menghitung otomatis `1. AKTIVITAS PORTAL` (`Simulasi/Pengajuan By Admin` per individu pelapor vs `Mandiri` dari SM/Marketing), `2. HASIL PENGAJUAN` (`Reguler (All Produk)` + `Platinum (All Produk)` = `Total Pengajuan`, `Total Approved`, `Total Akad/Booking`), serta *auto-draft* `3. KENDALA` & `4. TINDAK LANJUT` bebas PII (patuh UU PDP).
   - Validator ketat link undangan Grup WA (`https://chat.whatsapp.com/...`) dan sanitasi poin (`<= 10` poin, `<= 500` karakter/poin).
3. **API & Hardening Mixed-Case `/API/*` (`backend/src/server.js`):**
   - Menambahkan `GET /api/admin-reports/generate`, `POST /api/admin-reports` (metrik selalu dihitung ulang di server), `GET /api/admin-reports/history`, dan `PUT /api/admin-reports/settings` (khusus `super_admin`).
   - Menormalisasi `req.path.toLowerCase()` pada header keamanan, *Public Surface Guard*, middleware CSRF, `requireAuth`, dan fallback SPA untuk menutup celah `CWE-178`.
4. **Antarmuka Portal (`frontend/src/`):**
   - Guard `isPortalAdmin` di `format.js`, rute `/laporan-admin` di `App.js`, menu sidebar `Daily Report Admin` di `AppLayout.jsx`, tombol pintas di `Dashboard.jsx`, dan halaman `AdminAutoReport.jsx` (bar kepatuhan CEO, filter Tanggal WIB/Area/Harian-MTD, editor Kendala & Tindak Lanjut, pengaturan Link Grup WA khusus CEO, pratinjau gelembung WA langsung, tombol **Kirim ke WhatsApp**, **Auto-Copy & Buka Grup WA**, **Salin Teks Saja**, **Simpan Laporan**, dan tabel riwayat tersimpan).

### B. Bukti Verifikasi Lokal Pra-Push (23 Desember 2026)
- **Full Backend Regression & E2E Suite (`npm --prefix backend test`, 20 berkas termasuk `tests/admin-auto-report.test.mjs`):** **121/121 pengujian LULUS 100%** (`0` gagal).
- **Suite Keamanan & RBAC HTTP (`backend/tests/security-and-api.test.mjs` pada salinan disposable):** **LULUS 100%** (5/5 tahap).
- **Build Produksi:** `frontend/` (`2607` modul, `AdminAutoReport` lazy `23,69 kB` / gzip `6,92 kB`) dan `landing/` (`1584` modul) **LULUS 100%**.
- **Status VPS Hostinger:** Belum dideploy dari mesin lokal; serah-terima teknis disiapkan untuk Tim AI Agent VPS Hostinger via `lp-release` setelah GitHub Actions `validate.yml` (`event: push`) lulus dan menerbitkan artifact `runtime-release-<SHA>`.

---

## 19. Refaktor UI/UX Anti-AI-Slop Portal Internal & Branding Login PT KEN + Peni (24 Desember 2026 — Branch `refactor/ui-anti-slop-portal-20261223`)

**Basis Kode & Worktree Terisolasi:** Dibangun bersih di `.ops-private/worktree-ui-anti-slop-20261223` langsung di atas commit `a232d9190b014f126b91eda01908c9b624f6c318` (`origin/feat/admin-auto-report-20261223`). Perubahan **100% frontend (`frontend/src/` + `frontend/public/brand/`)**; tidak mengubah `backend/`, `landing/`, `ops/`, dependensi `npm`, maupun kontrak database SQLite `lp-production-20261109-v1`.

### A. Lingkup Perubahan
1. **Halaman Login (`frontend/src/pages/Login.jsx`) & Aset Resmi (`frontend/public/brand/`):**
   - Mengisi panel kanan desktop `AuthShell` dengan latar batu hangat `#EFECE6`, **logo resmi PT KEN** (`logo-pt-ken.png`), *watermark* siluet halus (`logo-mark-silhouette.png`), dan potret **Peni** (`peni-salam.webp`), serta *co-brand* proporsional pada tampilan mobile (`390×844`) dengan `grid-cols-1 overflow-x-clip` dan `min-w-0` (bebas *horizontal overflow*).
2. **Standarisasi Visual Anti-AI-Slop, Kontras WCAG AA, & Bebas Overflow (29 berkas `frontend/src/`):**
   - Palet hangat `#F6F5F2`, aksen hijau `#046C4E`, CTA `#351080`, *header* solid tenang, penghapusan *eyebrow*/emoji/*gradient* berlebih, dan peningkatan kontras teks `>= 4.5:1` di seluruh 14 rute Portal Internal (`InstallGate`, `Login`, `ForgotPassword`, `ResetPassword`, `Dashboard`, `Leads`, `ImportLeads`, `Calculator`, `Simulations`, `Progress`, `Claims`, `AdminAutoReport`, `Users`, `AuditLog`, `Settings`).
   - Perbaikan tata letak responsif `Settings.jsx` (konversi input nominal ke `CurrencyInput` & bebas *overflow*), `ImportLeads.jsx` (susunan kartu bertumpuk agar seluruh 8 kolom tabel riwayat utuh di `1440×900`), `AdminAutoReport.jsx` (tombol WA responsif), dan penggantian referensi ikon `<Sparkles />` di `AutoDistributeModal.jsx` dengan `<ArrowLeftRight />`.

### B. Bukti Verifikasi Lokal Pra-Push (23–24 Desember 2026)
- **Build Produksi:** `npm --prefix frontend run build` (`vite build`, `2607` modul) **LULUS** (`exit 0`).
- **Audit Visual, Kontras, Overflow & ErrorBoundary (Playwright `1440×900` + `390×844`):** **32/32 pemeriksaan LULUS** (14 rute Admin + 2 rute Marketing × 2 viewport; `pageErrors: 0`, `failedErrorBoundary: 0`, `failedOverflow: 0`, `failedContrast: 0`, `failedImgs: 0`).
- **E2E Browser Smoke (`node ops/browser-smoke.mjs`):** **BROWSER PASSED** (`exit 0`, data sintetis).
- **Guard Statis Frontend & PWA (`wave3-p1-security-rbac-uupdp-20261124.test.mjs`) & Suite Regresi Backend Penuh (`npm --prefix backend test`):** **10/10** & **121/121 LULUS** (`0` gagal).
- **Status VPS Hostinger:** Belum dideploy dari mesin lokal; serah-terima teknis disiapkan untuk AI Agent VPS Hostinger via `lp-release` setelah GitHub Actions `validate.yml` (`event: push`) lulus dan menerbitkan artifact `runtime-release-<SHA>`.


---

## 20. Rilis Safe Lead Purge, Hardening Input, Keamanan Dependensi & Landing Page Edisi Tahun Baru 2027 (31 Desember 2026 — Branch `fix/leads-purge-sanitization-20261231`)

**Basis Kode:** Dibangun di atas `a21cdb347b3fa75e249f7f9f697c889374fc491c` (`feat(seo)` 20 rute SSG). Tidak mengubah skrip `ops/` root-owned dan kontrak data `lp-production-20261109-v1` tetap terjaga.

### A. Lingkup Perubahan
1. **`FEAT-LP-01` Safe Lead Delete & Bulk Purge:** `DELETE /api/leads/:id` dan `POST /api/leads/bulk-delete` khusus `super_admin` & `admin_ops`, alasan wajib 5–240 karakter, proteksi `HTTP 409 LEAD_PROTECTED` (`buildProtectedLeadSets` + status `proses`/`berhasil`), transaksi atomik (hapus BLOB eksklusif `uploaded_files`, `sim.lead_id = null`, `allocated_count` dipertahankan, audit log), serta dialog `DeleteLeadsDialog.jsx` di `Leads.jsx` & `LeadDetailSheet.jsx`.
2. **`BUG-LP-02` & `BUG-LP-03`:** Sanitasi karakter kontrol ASCII & formula CSV multiline (`lead-import-parser.js`), penolakan `< >` (`HTTP 400`) pada `name`/`city` di endpoint langsung, serta `pdp_consent_version: "UU-PDP-2026-v1"` pada `GET /api/public/config` yang disinkronkan di `landing/src/App.jsx`.
3. **`SEC-LP-04` & Kesiapan 2027:** `axios@1.22.0`, `react-router-dom@7.18.8`, patch `semver` (`npm audit --omit=dev` = `0` di `backend/`, `frontend/`, `landing/`); tanggal lokal WIB bebas pergeseran UTC (`Progress.jsx`, `bsiPensiunSimas.js`, `lead-import-parser.js`); generator nomor dokumen anti-bentrok `nextUniqueDocNo()` (`DRF-`, `SIM-`, `APP-`, `REQ-`, `CLM-`).
4. **Landing Page (`landing/`):** Pemulihan Gerbang Logo Terbelah (*Tirai Fajar 2027*) SSR-safe, panggung tengah 1 layar bebas *ghosting* (1 elemen `<img>`), ornamen & animasi Tahun Baru (kembang api garis halus, pita, kilau `2027`) yang dikendalikan sakelar `SEASONAL_THEME_2027`, sapaan suara `voice-welcome-2027.mp3` tersinkron per kalimat, co-branding `logo-pt-ken.png`, kontras WCAG AA `#046C4E`, dan perbaikan konflik `popstate` tombol *Back* dari rute SEO. Rekaman `Demo-Peni-dengan-musik` **ditunda** ke proyek berikutnya.

### B. Bukti Verifikasi Lokal (31 Desember 2026)
- `npm --prefix backend test`: **123/123 LULUS** (waktu nyata & simulasi `2027-01-01 00:05 WIB`, `TZ=UTC`).
- `backend/tests/security-and-api.test.mjs` (sandbox disposable): **LULUS 5/5**.
- `node ops/browser-smoke.mjs --system-chromium`: **BROWSER PASSED**.
- Build `frontend/` (2618 modul) & `landing/` (1583 modul + 20 rute SSG + `404.html` + `sitemap.xml`): **LULUS**.
- Audit Playwright 4 layar (`1366×640`, `1440×900`, `1024×768`, `390×844`): `0` gagal kontras, `0` overflow, `0` gambar rusak, `0` error hidrasi.
- **Status VPS Hostinger:** Belum dideploy dari mesin lokal; arahan `lp-release` diserahkan ke Tim AI DevOps setelah GitHub Actions `validate.yml` (`event: push`) lulus.


---

## 21. Kandidat dashboard dan koreksi progres (1 Januari 2027 — `fix/dashboard-progress-20270101`)

Basis `4af13d3` di atas `a8c3abf`. Kontrak produksi tetap `lp-production-20261109-v1`, tanpa migrasi, backfill, atau tindakan terhadap nasabah. Perhitungan bulan berjalan WIB dipisahkan dari sepanjang waktu; tren enam bulan dan pertumbuhan 30 hari memakai transaksi nyata. Imbal jasa adalah estimasi 4%; biaya PAID tetap dihitung dan hasil dapat negatif. Pengajuan batal, ditolak atau draft tidak dihitung sebagai booking aktif. Koreksi, batal, pulihkan dan hapus dummy terbatas pada Super Admin (termasuk CEO) serta Admin Ops. Tidak ada penghapusan paksa atau berantai. Lihat [kontrak](ARCHITECTURE_MAP.md) dan [serah terima VPS](HANDOFF_VPS.md).

**Bukti lokal Windows sebelum push:**

- `node ops/check-invariants.mjs`: lulus untuk 91 berkas sumber. Tes baru `application-delete-and-dashboard-accuracy.test.mjs`: 12/12 lulus dan terdaftar dalam `npm test`.
- `npm.cmd --prefix backend test` satu kali: 136/137 lulus. P0-4 mencapai batas startup server disposable 25 detik sebelum pemeriksaan HTTP. Uji ulang terisolasi `node --test backend/tests/p0-core-integrity-20261124.test.mjs`: 4/4 lulus, termasuk P0-4 dalam 3,1 detik, tanpa mengubah kode atau batas waktu. Ini bukan hasil 137/137 dalam satu putaran.
- `npm.cmd --prefix frontend run build`: lulus (`2619` modul, `vite build`).
- `npm.cmd --prefix landing run build`: lulus (`1583` modul + `9` modul SSR, prerender 20 rute kanonis + `404.html` + `sitemap.xml`).
- `node ops/browser-smoke.mjs --system-chromium`: **BROWSER PASSED** (`exit 0`, data sintetis, termasuk alur pembatalan, pemulihan, koreksi ke ditolak, penghapusan indikator hijau booking, dan pengecekan viewport ponsel `390x844`).
- **Status CI & VPS:** Belum terverifikasi CI dan belum diaktifkan di VPS Hostinger sampai `validate.yml` (`event: push`) pada SHA final cabang ini lulus dan artefak `runtime-release-<SHA>` diaktifkan melalui `/usr/local/bin/lp-release`.

### Tambahan Fitur "Ulangi Pengajuan", Hapus Dummy Pilihan B & Modal Tengah Progres (`reopen_application`, 2 Januari 2027)
- Menambahkan aksi `reopen_application` pada `POST /api/applications/:id/action` (terbuka untuk seluruh role yang berhak mengakses pengajuan terkait) guna menyalin pengajuan berstatus **Ditolak Bank** ke pengajuan baru di tahap `upload_dokumen` dengan nomor baru (`APP-YYYYMM-NNNN`), menyalin seluruh dokumen & BLOB SQLite (`uploaded_files`) ke `file_id` baru, memulihkan status lead menjadi `proses`, mempertahankan pengajuan lama sebagai riwayat `ditolak` (`reopened_to_app_no`) tanpa booking ganda, dan mengunci duplikasi ulangi (HTTP `409` jika sudah pernah diulangi atau terlindungi klaim aktif/PAID).
- Memperbarui aturan hapus permanen pengajuan (`DELETE /api/applications/:id`, khusus `super_admin`/CEO & `admin_ops` — Pilihan B): mengizinkan penghapusan permanen data uji yang sudah dibatalkan & ditandai `is_dummy === true` selama **tidak memiliki klaim** (aktif, `PAID`, maupun `REJECTED`) dan tidak dirujuk pengajuan ulang aktif, dengan pembersihan atomik BLOB dokumen eksklusif `uploaded_files` dan pelepasan tautan simulasi tanpa menghapus data simulasi.
- UI/UX `Progress.jsx`, `ApplicationCorrectionDialog.jsx`, & `dialog.jsx`: mengubah detail progres dari drawer pinggir kanan menjadi **modal tengah beranimasi halus** (`zoom-in-95` + `slide-in-from-top-[48%]` + `backdrop-blur`), menambahkan kartu khusus **Ulangi Pengajuan** di bagian atas pengajuan ditolak bank (auto-buka pengajuan baru setelah berhasil dibuat), serta selalu menampilkan kejelasan status/petunjuk tombol **Hapus permanen** (termasuk tombol *disabled* beserta alasan bila terkunci proteksi).
- **Bukti lokal Windows (worktree):**
  - `node ops/check-invariants.mjs`: **LULUS** (91 berkas sumber).
  - `npm.cmd --prefix backend test`: **143/143 LULUS, 0 gagal** (termasuk 6 tes baru `tests/reopen-application.test.mjs` & pembaruan Pilihan B pada `tests/application-delete-and-dashboard-accuracy.test.mjs`).
  - `npm.cmd --prefix frontend run build`: **LULUS** (`2619` modul).
  - `npm.cmd --prefix landing run build`: **LULUS** (`1583` modul + `9` modul SSR, 20 rute SSG).
  - `node ops/browser-smoke.mjs --system-chromium`: **BROWSER PASSED** (`exit 0`, termasuk verifikasi posisi horizontal modal tengah & kemunculan tombol `action-delete_application` pada dummy dibatalkan).
  - UAT lokal terhadap salinan DB backup VPS: `APP-202611-0006` → `APP-202701-0015` (8/8 PDF tersalin & dapat diunduh `HTTP 200`), `APP-202611-0005` (`"contoh"`, dummy dari simulasi) terverifikasi `can_delete: true`, dan `APP-202612-0008` (memiliki riwayat klaim) tetap terlindungi `HAS_CLAIM` dengan indikator tombol terkunci yang eksplisit.

