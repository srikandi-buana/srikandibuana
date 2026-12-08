# Riwayat konfigurasi Studio

## Fungsi

Studio → Rilis & Riwayat kini menampilkan metadata audit perubahan konfigurasi organisasi aktif. Sumbernya tabel `v9.audit_events` yang sudah ada; tidak memerlukan migrasi, kredensial baru, API GitHub/Vercel, atau mutasi database saat membuka halaman.

Termasuk enam jenis pengaturan: situs publik, profil publik, dokumen/kebijakan, teks halaman masuk, tema/warna dan kepadatan aplikasi. Filter jenis dan rentang tanggal WIB memakai GET; mengganti filter memulai ulang paginasi. Setiap halaman maksimal 25 catatan, dengan tautan catatan lebih lama dan kembali ke awal. Tidak mengklaim total global yang tidak dihitung.

Urutan stabil: `occurred_at DESC, id DESC`. Cursor menyertakan timestamp UTC enam digit pecahan detik dan UUID; tidak memakai offset yang dapat bergeser ketika audit baru masuk. Halaman bukan snapshot transaksi lintas-request: catatan baru harus dilihat dengan kembali ke awal. Input cursor/tanggal/jenis tidak valid menampilkan pesan tanpa menjalankan query data.

## Keamanan dan privasi

- Loader selalu memeriksa role `platform_admin` atau `organization_admin`, sebelum validasi filter/query.
- `organization_id` berasal dari sesi server, bukan parameter URL.
- Allowlist server memeriksa pasangan action + entity_id dan entity_type `system_setting`; tidak menjadi penjelajah audit bebas.
- Query tidak membaca before_state/after_state, email, nama akun atau konfigurasi mentah. UI hanya menampilkan jenis perubahan, waktu WIB, delapan karakter terakhir referensi akun dan UUID audit.
- Potongan ID bukan identitas unik atau nama penanggung jawab; untuk investigasi terotorisasi perlu pencocokan di sistem audit resmi.
- SQL diparameterisasi; tidak ada order/where bebas dari URL dan tidak ada cache lintas organisasi.
- Error layanan ditampilkan sebagai riwayat gagal dimuat, bukan daftar kosong. Aktor null ditampilkan sebagai tidak tercatat/sudah dihapus, bukan aktor fiktif.
- Tidak ada ekspor snapshot/rahasia dan tidak ada tombol untuk mengubah/menghapus audit.

## Bukan release registry

Riwayat ini **bukan** bukti Preview READY, commit yang sedang dipromosikan, persetujuan rilis, instalasi migrasi, pemulihan snapshot atau rollback deployment/database. Badge Approval & rollback tetap dikunci. Tautan Vercel diperbaiki ke proyek `admin-dashboard` yang digunakan; tidak ada panggilan API/token di browser.

## Pengujian

`npm run test:studio-history` mengeksekusi SQL loader sebenarnya pada PGlite dengan boundary autentikasi dimock: role negatif, organisasi lain, action/entity tidak diizinkan, 56 catatan dengan timestamp identik tanpa gap/duplikasi di tiga halaman, batas hari WIB, input invalid tanpa query, metadata-only dan gangguan DB.

`npm run test:studio-history-responsive` menjalankan komponen sebenarnya pada Chromium (Next Link dimock), 320/390/768/1200px: 25 baris, tanpa overflow, filter GET, navigasi next/awal/reset, serta state kosong/error/unavailable. Keduanya masuk quality gate.

Pengujian tersebut bukan authenticated UAT Neon/RLS. Hak baca audit pada runtime target belum diverifikasi untuk fitur ini; jika ditolak, halaman tetap menjelaskan gangguan. Tidak ada remote SQL, migrasi, email nyata atau perubahan Production dilakukan untuk implementasi ini.

## Ekspor metadata CSV

Form Ekspor metadata CSV memakai filter tersendiri dengan tanggal wajib; nilai awal mengikuti filter halaman atau tujuh hari terakhir dalam WIB. Paginasi halaman tidak diteruskan ke ekspor. Endpoint GET `/studio/rilis/ekspor` melakukan autentikasi admin sendiri (tidak mengandalkan layout Next), memakai organisasi dari sesi dan query allowlist yang sama.

Batas: maksimum **31 hari inklusif** dan **500 catatan**. Query tunggal membaca maksimal 501 baris untuk mendeteksi kelebihan. Bila lebih dari 500, respons 422 meminta rentang/jenis dipersempit; tidak mengunduh hasil parsial seolah lengkap. Parameter/tanggal/cursor tidak valid menghasilkan 400 sebelum SQL, gangguan layanan 503, tanpa detail internal. Respons kesalahan berupa JSON dengan pesan Bahasa Indonesia; bukan file CSV kosong. Untuk error otorisasi, mekanisme sesi tetap mengarahkan pengguna ke jalur masuk/akses yang sesuai.

CSV berisi UUID audit, label jenis konfigurasi yang dipetakan server, waktu WIB/UTC dan referensi akun pendek. Tidak menyertakan snapshot, email, token atau nilai konfigurasi. UTF-8 BOM, kutip RFC 4180 dan baris CRLF dipakai agar karakter Indonesia terbaca di spreadsheet. Sel yang berpotensi menjadi formula dinetralisasi dengan apostrof; quoting saja tidak cukup. Tidak menjamin kompatibilitas setiap aplikasi spreadsheet atau menjadi arsip TTE tersertifikasi. CSV kosong tetap memiliki header; jumlah baris disampaikan melalui `X-Export-Row-Count`.

Respons memakai `Content-Disposition: attachment`, `Cache-Control: private, no-store, max-age=0` dan `X-Content-Type-Options: nosniff`. Perlindungan cache tidak menghapus file yang sudah diunduh: admin bertanggung jawab atas penyimpanan/distribusi data internal tersebut. Ekspor ini read-only dan tidak menambahkan audit event unduhan karena tidak ingin membuat klaim jejak unduh tanpa mutasi dan izin yang telah diuji.

Tes yang diperluas mengeksekusi handler route dan query sebenarnya pada PGlite: scope organisasi/role, batas tepat 500 vs 501, rentang wajib/maksimum, cursor/parameter ganda, zero rows, status/header MIME/attachment/cache, BOM, non-disclosure dan kegagalan DB. Tes browser memverifikasi form required, unduhan attachment dengan endpoint boundary dimock, tanpa cursor, serta state disabled saat data unavailable pada empat ukuran layar. Belum diuji dengan sesi Neon nyata atau aplikasi Excel/LibreOffice desktop.

## Penyempurnaan unduhan di halaman

Dengan JavaScript aktif, formulir ekspor kini mengunduh lewat fetch same-origin/no-store, lalu menyerahkan Blob CSV ke browser. Pengguna tetap berada di Studio jika server menolak rentang/kuota, sesi diarahkan ulang, role ditolak, respons bukan CSV, jaringan terputus, respons kosong atau ukuran melebihi 2 MiB. Pesan lokal tidak menampilkan body HTML/JSON/provider mentah. Nama file dibentuk dari tanggal yang sudah divalidasi, bukan header filename arbitrer.

Form menunjukkan proses, menonaktifkan submit ganda dan mempertahankan input. Tombol batal menghentikan permintaan di browser; tidak menjanjikan query server yang sudah berjalan ikut dibatalkan. Setelah pembatalan pengguna dapat mencoba ulang, dan hasil permintaan lama tidak mengganti status permintaan baru. URL Blob dibersihkan setelah jendela unduhan atau saat komponen dilepas; request aktif dibatalkan ketika unmount. Pemberitahuan sukses hanya menyatakan file disiapkan dan meminta pengguna memeriksa browser, bukan mengklaim file pasti tersimpan pada disk.

Validasi maksimal 31 hari dilakukan lokal untuk umpan balik cepat dan tetap wajib di server. Batas 500 catatan, organisasi/role dan allowlist tetap divalidasi server. Tanpa JavaScript, fallback GET native tetap tersedia; error endpoint dapat tampil sebagai JSON sebagaimana dijelaskan di atas.

Regresi Chromium juga menguji error 422/503/403, gangguan jaringan, redirect sesi, HTML mentah, respons kosong/oversize, pembatalan, retry sebelum respons lama selesai, input tidak hilang, tidak berpindah halaman, required/range guard, filename aman dan pembersihan Object URL. Endpoint ekspor tetap dimock pada tes browser; pengujian handler sebenarnya menggunakan PGlite, bukan Neon terautentikasi.
