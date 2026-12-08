# Composer widget Beranda Aplikasi

## Lingkup

Studio → Dashboard menyediakan composer **khusus Beranda Aplikasi `/app`**:
- Urutkan enam widget terpasang: Pilih aplikasi, Tugas, Aplikasi bidang, Agenda, Persetujuan dan Pintasan notifikasi.
- Pilih satu atau dua kolom desktop. Ponsel/tablet di bawah breakpoint desktop tetap satu kolom.
- Tombol Naik/Turun yang bisa dioperasikan dengan keyboard, preview susunan tanpa data pengguna, reset lokal dan penyimpanan eksplisit.
- Banner dan ringkasan angka tetap berada di atas. Semua widget wajib tercantum tepat sekali dalam konfigurasi; tidak menyediakan hide/delete widget.

Tidak memerlukan migrasi: memakai `v9.system_settings` dengan key `launcher_layout`, visibility internal. Hanya admin platform/organisasi dapat menyimpan untuk organisasi aktif, dengan revisi optimistic-lock dan audit atomik `launcher_layout.settings.updated`. Data/aktor berasal dari identitas server. Form stale ditolak; audit gagal membatalkan setting. Konfigurasi salah/tidak dikenal dinormalisasi ke susunan aman.

## Keamanan dan penerapan

`LauncherWidgetGrid` menyusun ReactNode yang sudah diproduksi halaman server menurut allowlist; tidak menjalankan HTML, URL, SQL atau nama komponen dari JSON. DOM mengikuti urutan konfigurasi—bukan hanya CSS order—sehingga urutan baca dan fokus sejalan. Jika node widget null karena akses tidak diizinkan, tidak dibuat slot kosong.

Query, scope, canAccessApp, indikator coming-soon, `canReadAnyField` dan `canReadAnyApprovals` pada Beranda tidak diperluas. Layout tidak memberi role, mengaktifkan aplikasi, mengubah unit, membagikan data atau menggantikan pemeriksaan server. Konten widget terpasang dipertahankan. Grid baru bukan masonry; tinggi baris mengikuti widget tertinggi sehingga dapat ada ruang kosong pada desktop.

Pembacaan setting dibatasi organization_id tanpa shared global cache. Jika read gagal, Beranda memakai default sementara dan menampilkan peringatan khusus layout; state gangguan sumber data masing-masing widget tetap terpisah. Di Studio, editor dinonaktifkan bila setting tidak dapat dibaca. Pengaturan disimpan satu organisasi, bukan per pengguna/per peran. Riwayat metadata/CSV Studio memasukkan jenis Layout Beranda melalui allowlist baru; tidak menampilkan JSON mentah.

Ini **bukan** dashboard builder bebas, widget registry dinamis, layout per peran, filter/audience baru, atau layout dashboard Pengurus/Sekretariat/Keuangan/domain lain. Badge builder lanjutan tetap dikunci. Tabel/grants target tidak diubah dan keberhasilan persistensi Neon/RLS tidak diasumsikan.

## Pengujian

- `test:launcher-layout`: PGlite menjalankan SQL action sebenarnya, validasi permutation/kolom, admin-only, tenant spoofing, initial/stale conflict, reset/update, audit rollback, fallback dan kontrak guard server Beranda.
- `test:launcher-layout-responsive`: komponen editor dan grid asli pada Chromium; action/router dimock. 320/390/768/1200px, move/reset tanpa simpan tersembunyi, submit, disabled/unavailable, DOM order, null widgets, satu/dua kolom dan tanpa overflow. Satu overflow tombol reload pada 320px ditemukan dan diperbaiki sebelum lulus.
- Regresi riwayat juga memeriksa audit launcher hanya terbaca pada organisasi yang benar.

Tidak ada remote SQL, migrasi, email, secret atau Production diubah dalam pekerjaan ini. UAT ketika akses operasional tersedia: admin menyimpan susunan, refresh/login ulang, cek beberapa peran dan organisasi lain, dua tab konflik, viewport mobile, serta gangguan setting vs gangguan data widget secara terpisah. Sampai itu dilakukan, bukti yang tersedia adalah implementasi dan tes lokal, bukan penerimaan deployment.
