# Penyempurnaan Studio — 29 November 2026

## Perubahan

### Website Studio
- Editor membaca empat kunci system_settings dari organizationId identitas server dengan izin cms:publish. Pembaca situs publik tetap tidak diubah.
- Sebelumnya editor memakai pembaca publik ber-slug tetap dan fallback diam-diam; sekarang kegagalan database menutup editor dan menampilkan pemuatan ulang, bukan menyediakan nilai bawaan untuk menimpa data.
- Database berhasil dibaca tetapi kunci belum ada: nilai awal normalisasi tetap tersedia, dengan badge belum disimpan. Kunci yang ada ditandai tersimpan; badge bukan verifikasi kesamaan setiap token formulir dengan database.
- Navigasi anchor identitas/navigasi, halaman masuk, dan kebijakan. Penjelasan bahwa penyimpanan masing-masing editor tidak memiliki staging/preview terpisah. URL website tetap situs utama, bukan preview tenant.

### Application Studio
- Administrator platform/organisasi dapat mengubah is_enabled empat bidang yang sudah terdaftar, bukan membuat/menghapus rute atau mengubah role.
- Alasan 10–1000 karakter, konfirmasi kode bidang, validasi status dan versi di server.
- Query berparameter membatasi organisasi, mengunci aplikasi/unit terkait, menolak versi lama/no-op, dan melarang aktivasi dengan unit nonaktif.
- Perubahan dan audit dalam satu statement PostgreSQL; kegagalan audit membatalkan perubahan.
- Riwayat 20 perubahan terbaru dalam organisasi aktif, waktu WIB, serta kondisi riwayat gagal dimuat yang terpisah.
- Kegagalan memuat registry ditampilkan sebagai —, bukan angka nol palsu.
- Sakelar registry bukan kill switch universal: hanya memengaruhi alur yang membaca is_enabled. Tidak mencabut sesi/role, menghapus data, memasang layanan baru, atau mengaktifkan unit.

## Validasi lokal
- npm run test:studio-controls: PASS. PGlite mengeksekusi SQL aktual: isolasi tenant, stale version, no-op, penolakan unit nonaktif, transisi status, audit, rollback jika audit gagal, pembacaan setting tenant; validasi input dan allowlist role juga diuji.
- npm run typecheck: PASS.
- npm run test:core-shell-contract: PASS.
- npm run build: PASS (134 halaman).
- npm run test:studio-responsive: PASS pada 320/360/390/640/768/1024/1440px. Chromium merender komponen formulir asli dengan mock server action/navigation: buka konfirmasi, validasi HTML, isi, submit, feedback, tanpa overflow. Bukan E2E akun login atau bukti koneksi produksi. Memakai dependensi browser opsional .cache/responsive-test seperti harness workspace.
- Test studio-controls ditambahkan ke quality workflow. Test browser opsional dijalankan lokal, tidak ditambahkan ke CI tanpa dependensi browser.

## Batas
Tidak ada migrasi baru, deploy, perubahan environment, atau penulisan produksi. Hak database produksi dan alur akun nyata masih perlu UAT setelah deployment. Builder halaman generik/revisi, cloning template, widget layout, workflow generik, dan approval/rollback rilis belum diimplementasikan dan tetap ditandai belum tersedia. Theme Manager dan editor publik yang sudah ada dipertahankan; tidak ada klaim seluruh Studio sudah sempurna.
