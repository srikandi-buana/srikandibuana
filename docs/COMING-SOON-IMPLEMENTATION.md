# Implementasi fitur coming soon

## Perubahan pada branch sesi

Pusat notifikasi tugas menggantikan placeholder dengan sumber `v9.field_tasks` yang sebenarnya. Inbox dibatasi ke akun penerima, organisasi aktif, dan cakupan izin tugas. Menampilkan maksimal 100 tugas belum/proses, prioritas, tenggat WIB, serta status baca personal dari server. Tidak membuat data contoh, tidak menyamakan baca dengan penyelesaian, dan tidak mengklaim menyediakan email/push.

Status baca disimpan melalui server action dengan autentikasi dan pengecekan ulang organisasi/penerima/izin/status. Insert receipt dan audit `notification.read` berlangsung dalam satu statement atomik. Retry tidak membuat receipt atau audit ganda. Kegagalan pembacaan ditampilkan sebagai gangguan sumber, bukan daftar kosong. Popover lonceng mengarahkan ke inbox tanpa mengklaim jumlah unread yang belum diambil dari server.

## Prasyarat release — belum dijalankan

1. Siapkan database Preview terisolasi dengan schema baseline yang sesuai.
2. Terapkan `db/migrations/0044_task_notification_reads.sql` menggunakan prosedur migrasi resmi. Migrasi tidak otomatis dijalankan oleh aplikasi.
3. Periksa role runtime: butuh SELECT pada field_tasks dan task_notification_reads, INSERT pada task_notification_reads dan audit_events, beserta hak sequence audit yang sesuai schema. Gunakan grant terbatas; jangan menggunakan owner sebagai solusi kegagalan izin.
4. Tabel receipt baru belum mempunyai RLS. Jangan memasukkan migrasi ini ke rollout tenant-isolation/RLS tanpa menambahkan kebijakan organization + user, konteks transaksi, dan uji role runtime pada workstream tersebut. Pengamanan branch ini mengikuti baseline aplikasi: server-scoped SQL.
5. Browser UAT dua akun dan dua organisasi: penugasan, baca, refresh/login ulang, klik ulang, tugas ditutup/dipindah, serta sumber database tidak tersedia. Pastikan audit dan receipt sesuai. Tidak ada data organisasi lain terbuka.
6. Review keamanan, CI exact-head, dan persetujuan release sebelum deploy Production. Font kini dibundel lokal; build tidak memerlukan Google Fonts.
7. Untuk kontrol periode, terapkan baseline migrasi 0034 pada Preview dan verifikasi izin role runtime. Editor nama/mandat memakai tabel field_applications yang sudah ada; tidak memerlukan migrasi baru.

## Bukti pengujian lokal

- `npm run typecheck`: PASS.
- `npm run test:core-shell-contract`: PASS.
- `npm run test:organization-reporting`: PASS.
- `npm run test:notifications`: PASS; menjalankan SQL aplikasi dan migrasi pada PostgreSQL embedded PGlite. Meliputi isolasi organisasi, penerima lain, penolakan scope, persistence status baca, retry idempotent, pengecualian tugas tertutup, dan rollback receipt ketika audit gagal.
- `npm run build`: PASS setelah Plus Jakarta Sans variable Latin dibundel lokal dengan next/font/local dan lisensi OFL disertakan.
- `npm run test:operational-controls`: PASS; SQL server action periode + trigger migrasi 0034 dan SQL editor bidang diuji pada PGlite.
- Integrasi Neon/role runtime dan browser UAT: belum dijalankan. PGlite tidak membuktikan network, grants Neon, atau RLS Production.

## Fitur coming soon lain yang BELUM selesai

Label pengunci tetap dipertahankan dengan sengaja sampai implementasinya tersedia:

- Keuangan: rekonsiliasi/import mutasi bank, invoice/piutang-utang, jurnal penutup/pengesahan tahunan, refund, posting POS otomatis. Memerlukan desain transaksi, idempotency, jurnal pembalikan dan uji saldo/stok.
- Bidang: Form Builder, relasi dokumen, anggaran/realisasi formal; editor struktural unit/role/status belum dibuat (editor nama/mandat sudah tersedia).
- Studio: CMS halaman/revisi, widget layout, toggle submodul, template/cloning, editor tata kelola, workflow builder, approval/rollback rilis.
- Portal eksternal: registry grant dataset dan pembuktian batas akses penerima.

Dokumen ini bukan klaim seluruh coming soon sudah selesai. Tidak ada migrasi, grant, alias, environment atau deployment Production yang diubah dalam pekerjaan ini.

## Implementasi lanjutan pada sesi ini

- Halaman kontrol keuangan kini memuat form buat periode, tutup, dan buka kembali; pembacaan selalu organization-scoped. Kegagalan sumber menonaktifkan form dan menampilkan gangguan. Hasil mutasi menggunakan redirect server action yang sudah ada.
- Penutup periode wajib berbeda dari pembuat, dan pembuka kembali berbeda dari penutup. SQL memeriksa syarat tersebut, bukan hanya menyembunyikan tombol.
- Memperbaiki bug penutupan ulang: action sebelumnya menghapus metadata pembukaan terakhir, yang ditolak trigger saat periode ditutup kembali. Kini histori pembukaan dipertahankan.
- Pengaturan bidang: nama resmi, nama singkat, dan mandat dapat diedit ketua/administrator; koordinator tidak diberi kewenangan struktural melalui wildcard field. Update memakai optimistic version, organization scope, dan audit atomik. Unit/role/status tidak dapat diubah lewat endpoint ini.
- Uji SQL: overlap periode, jurnal belum posted, penguncian tanggal header/baris jurnal, close/reopen/reclose, pemisahan petugas, tenant negatif, stale update, dan rollback audit. Tes ini bukan browser E2E atau review keamanan independen.
- Migrasi notifikasi memberi SELECT/INSERT saja pada tabel receipt kepada v9_app, tanpa UPDATE/DELETE.

## Smoke test build lokal

Server `next start` dijalankan dari hasil production build, lalu dihentikan setelah pengujian. `/masuk` memberikan HTTP 200 dan mereferensikan font media lokal. Tanpa cookie, `/app/notifikasi`, `/app/keuangan/pengaturan`, dan `/app/bidang/pertanian/pengaturan` memberikan HTTP 307 ke `/masuk`. Ini hanya membuktikan rendering halaman masuk dan guard anonim, bukan keberhasilan alur terautentikasi. Lingkungan lokal tidak memiliki koneksi Neon; beberapa public data menggunakan fallback yang tercatat di log. Tidak disajikan sebagai Preview operasional siap pakai.

## Penyelesaian tambahan: kepadatan per aplikasi

Density tabel/kontrol standar per aplikasi kini tersedia di Design & Theme dengan penyimpanan internal organization-scoped pada system_settings, admin-only, revision check dan audit atomik. Lihat docs/WORKSPACE-DENSITY.md untuk lingkup, tes dan batas UAT. Tidak memerlukan migrasi baru dan tidak mengklaim builder lain selesai.
