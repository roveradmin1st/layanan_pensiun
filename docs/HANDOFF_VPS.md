# Serah terima VPS — dashboard dan koreksi progres

Target: **app.layananpensiunan.id**, Hostinger `srv2284314.hstgr.cloud` (`189.30.161.236`). Cabang `fix/dashboard-progress-20270101`, basis `4af13d3` di atas `a8c3abf`. Gunakan SHA 40 karakter dari bukti push cabang tersebut, bukan `main`, nama folder atau SHA merge PR. Dokumen ini disiapkan sebelum push; **bukan bukti CI atau aktivasi**. Bukti lokal di [STATUS.md](STATUS.md), kontrak di [ARCHITECTURE_MAP.md](ARCHITECTURE_MAP.md), prosedur di [RUNBOOK.md](RUNBOOK.md).

## Batas tugas

Rilis kode saja, tanpa migrasi, backfill, perubahan konfigurasi atau koreksi data aktual. Pertahankan `lp-production-20261109-v1`, akun, role, relasi, wilayah, bank, parameter, dokumen BLOB, SQLite dan WAL. Jangan jalankan pengujian mutasi, membuka DB, membaca rahasia, memakai `deploy.sh`, `production_cutover.py`, mengubah direktori aktif atau memasang ulang controller. Jangan menghapus pengajuan yang dianggap dummy oleh agen.

## Urutan operasi

1. Pada [Actions validasi](https://github.com/roveradmin1st/layanan_pensiun/actions/workflows/validate.yml), cocokkan cabang, event `push`, `head_sha` persis dan kesimpulan `success`. Jika gagal, tidak terverifikasi atau artefak kedaluwarsa, **berhenti**. Unduh `runtime-release-<SHA>` dari run itu. Ekstrak ZIP di laptop, unggah hanya `release-<SHA>.tar.gz` ke folder operator melalui SSH terverifikasi. Jangan mengganti paket dengan hasil build lokal.
2. Dengan akses operator resmi, pastikan host benar. Catat status awal dan pemeriksaan kesehatan tanpa PII. Pastikan backup terverifikasi mutakhir, ruang cukup, proses dan `current` cocok, satu backend `lpapp` mode fork di `127.0.0.1:4000`, database sehat dan commit aktif merupakan leluhur kandidat. Jika rilis divergen, status tidak sehat atau tidak ada bukti, hentikan dan laporkan. Jika SHA sudah aktif, verifikasi saja.

```bash
sudo /usr/local/bin/lp-release status
sudo python3 -I /usr/local/lib/layanan-pensiunan/ops/server_doctor.py
```

3. Isi variabel di shell operator dengan **nilai sebenarnya** dari langkah pertama. Gunakan controller terpasang, bukan skrip dalam arsip.

```bash
lp_commit='<SHA_PENUH_TERVERIFIKASI>'
lp_archive='<PATH_ABSOLUT_ARSIP_DI_FOLDER_OPERATOR>'
sudo /usr/local/bin/lp-release plan --archive "$lp_archive" --commit "$lp_commit"
```

4. Lanjut hanya jika `plan_ready`, commit, `previous_commit`, rilis sebelumnya dan kontrak data cocok. `CURRENT_PID_MISMATCH` berarti berhenti, bukan mengganti symlink. Untuk `no_op_already_active`, lewati apply. Aktivasi me-restart satu backend sebentar; koordinasikan waktu dengan operator.

```bash
sudo systemd-run --unit="lp-release-${lp_commit}" --collect --wait \
  --property=Type=oneshot --property=TimeoutStartSec=900 \
  /usr/local/bin/lp-release apply --archive "$lp_archive" --commit "$lp_commit"
```

5. Periksa lagi `lp-release status` dan `server_doctor.py` seperti langkah 2. Wajib `active_verified`, `alignment=aligned`, `active_commit` persis, `database_healthy=true`, PID tunggal `lpapp` sesuai `current`, HTTPS dan `server_checks_passed=true`. Laporkan SHA, URL run, ID receipt, waktu WIB, PID, hasil doctor dan backup tanpa rahasia. Jika sesi terputus, periksa unit dan receipt yang sama sebelum melakukan apa pun; jangan ulang apply secara buta.

## Penerimaan dan pemulihan

Minta pemilik memeriksa secara baca-saja: tanggal dan realisasi bulan berjalan WIB terpisah dari sepanjang waktu, tren enam bulan, biaya PAID tetap masuk, Ditolak/Dibatalkan tidak hijau, serta detail Progres tampil sebagai modal tengah beranimasi halus. Seluruh role pemilik yang berhak melihat pengajuan berstatus **Ditolak Bank** dapat melihat kartu **Ulangi Pengajuan** (`reopen_application`, menyalin data & BLOB dokumen ke pengajuan `upload_dokumen` baru tanpa mengubah riwayat penolakan asli dan mengunci duplikasi ulangi). Hanya Super Admin/CEO dan Admin Ops melihat panel koreksi dalam cakupannya (`correct_booking_rejected`, `cancel_application`, `restore_application`). Pembatalan dapat dipulihkan bila tidak memicu booking ganda; hapus permanen (`DELETE /api/applications/:id` — Pilihan B) hanya diizinkan untuk data uji (`is_dummy === true`) yang sudah dibatalkan, tidak memiliki klaim (aktif, `PAID`, maupun `REJECTED`), dan tidak dirujuk pengajuan ulang aktif (membersihkan BLOB dokumen eksklusif `uploaded_files` serta melepas tautan simulasi tanpa menghapus simulasi; bila terkunci proteksi, tombol tampil nonaktif beserta alasannya). Booking salah yang benar-benar ditolak dikoreksi, bukan dihapus. Jangan menguji tombol mutasi pada data produksi.

Jika gagal, pertahankan data terbaru dan periksa receipt pemulihan otomatis controller. Hanya kode kompatibel dapat dipulihkan melalui jalur resmi. Versi lama tidak memahami `cancelled_at`, `reopened_to_app_no`/`reopened_from_id`, dan `meta.purged_application_numbers`; bila sudah ada mutasi pasca-rilis, rollback buta ke kode lama dapat menghitung ulang booking batal, membuka kunci pengajuan ulang ganda, atau memakai ulang nomor yang dihapus. Hentikan, eskalasi dan utamakan perbaikan ke depan (*forward fix*). **Jangan restore database lama.**
