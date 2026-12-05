# Diagnosis workspace — 29 November 2026

## Batas dan metode

Pemeriksaan read-only terhadap halaman publik/live `/` dan `/app`, metadata deployment Vercel berdasarkan domain pengguna, source pada branch sesi (baseline ed396a0), dokumen audit sebelumnya, serta eksekusi regression scripts lokal. Tidak menggunakan sesi browser operator, tidak menguji CRUD terautentikasi, tidak membaca secret, dan tidak mengubah Production/database. Temuan source bukan otomatis bukti insiden runtime Production.

## Baseline terverifikasi sekarang

- Domain https://srikandibuana.vercel.app dimiliki project `admin-dashboard` (`prj_MfuJUUQQo4nlDtgOnUimyulsoPgN`), bukan project lama `srikandi-buana-v9`.
- Deployment domain: `dpl_dhE3PRt4Xx8BhHf9pTUAJfdVB6fV`, READY/PROMOTED, production, commit `2b94f281ae834d23a8f618c28d002bcc5b65e0ea`, branch `feat/v9.2-production-integration`.
- `/app` tanpa cookie berakhir di `/masuk`; ini kontrol autentikasi yang benar, bukan bukti workspace rusak.
- Metadata deployment mencantumkan nama V9_DATABASE_URL, V9_HASH_PEPPER dan tiga variabel Cloudinary. Keberadaan nama tidak membuktikan nilai, koneksi, schema, atau grants benar.
- Beranda live menampilkan empty state agenda dan produk; ini tidak membuktikan tabel internal kosong atau query berhasil.
- Gambar metadata live masih memakai host `srikandi-buana.vercel.app`, sesuai baseline lama. Perbaikan lokal/Preview tidak otomatis hadir di Production.

## Diagnosis terurut

### 1. Kesenjangan release (terkonfirmasi)

Domain masih menyajikan commit Production di atas. Register rehabilitasi mencatat perubahan tahap 1 dan Preview terpisah. Jangan menganggap hasil QA/Preview atau source branch sesi sebagai kemampuan domain live. Tahap 1 utamanya SEO/SOP, bukan penyelesaian seluruh workflow workspace.

Tindakan: buat release ledger per fitur yang memuat exact SHA, migrasi prasyarat, Preview UAT, persetujuan, dan hasil smoke test Production. Jangan mempromosikan semua branch QA sekaligus.

### 2. Fitur memang belum diimplementasikan/diaktifkan (terkonfirmasi di source)

- `src/components/app-shell.tsx`: popover notifikasi menjelaskan layanan belum diaktifkan.
- `src/app/app/(launcher)/notifikasi/notifikasi-client.tsx`: pusat notifikasi belum operasional.
- `src/app/app/(area)/keuangan/kas-bank/page.tsx`: rekonsiliasi bank belum tersedia.
- `src/app/app/(area)/keuangan/piutang-utang/page.tsx`: sub-ledger invoice coming soon.
- `src/app/app/(area)/keuangan/pengaturan/page.tsx`: sebagian kontrol akuntansi coming soon.
- `src/app/app/(area)/pos/page.tsx`: posting otomatis ke buku besar belum tersedia; kuitansi tidak sama dengan jurnal penjualan.

Tindakan: publikasikan katalog kapabilitas Aktif/Terbatas/Belum tersedia; jangan menguji tombol terkunci sebagai bug CRUD. Selesaikan satu workflow end-to-end sebelum menambah permukaan aplikasi.

### 3. Hak akses efektif hanya satu penugasan (terkonfirmasi di source; dampak akun perlu UAT)

`src/app/actions/auth.ts` dan `src/lib/session.ts` mengurutkan role lalu mengambil `LIMIT 1`. `permissionsFor()` menghasilkan izin dari satu role tersebut. Akun multi-penugasan tidak mendapat gabungan role atau pemilih konteks organisasi/unit. Contoh: secretary + treasurer diprioritaskan secretary, sehingga tidak mendapat izin tulis keuangan treasurer.

Ini bisa menjelaskan menu/tindakan yang hilang walaupun operator merasa sudah punya role tambahan. Perilaku tersebut belum dibuktikan terjadi pada akun pengguna. Jangan memperbaiki dengan wildcard atau union lintas organisasi: tetapkan model active assignment/context terlebih dahulu dan uji penolakan akses.

### 4. Ketergantungan data awal dan migrasi (prasyarat source; keadaan Production belum diperiksa ulang)

POS memerlukan Bidang Usaha aktif, produk sesuai syarat, dan gudang aktif untuk barang berstok. Finance memerlukan bagan akun/rekening yang sesuai. Profil/akun, keanggotaan aktif, serta penugasan role adalah entitas berbeda.

Audit 28 November mencatat banyak tabel operasional kosong dan data legacy belum dimigrasikan. Itu bukti historis, bukan hitungan database saat ini. Jangan mengisi dashboard dengan demo untuk menutupi kekosongan. Lakukan rekonsiliasi aggregate dan dry-run import sebelum menulis data.

### 5. Kegagalan satu query dapat melumpuhkan ringkasan dashboard (terkonfirmasi di source)

`src/app/app/(area)/pengurus/page.tsx` menjalankan beberapa query dengan `Promise.all` dalam satu try/catch. Assignment ke seluruh hasil baru dilakukan setelah semuanya berhasil. Satu kegagalan membuat hasil panel lain yang sebenarnya berhasil ikut tidak dipakai. Layout pengurus juga menggabungkan sumber badge dengan Promise.all.

Tindakan: pisahkan boundary query berdasarkan panel, tampilkan unavailable per sumber dan jangan ubah kegagalan menjadi nol. `Promise.allSettled` atau helper result terstruktur dapat dipakai tanpa melemahkan authorization.

### 6. Observability tidak cukup untuk menemukan query penyebab (terkonfirmasi di source)

Banyak catch hanya mencatat nama error (`NeonDbError`, dll.), tanpa tahap operasi, SQLSTATE yang diizinkan, atau correlation ID. Ini aman dari kebocoran pesan mentah, tetapi membuat schema/grant/type mismatch sulit dibedakan.

Tindakan: tambahkan logging terstruktur server-side dengan operation, deployment SHA, correlation ID, dan allowlisted SQLSTATE; jangan catat SQL parameter, session token, URL database atau PII. UI menampilkan referensi insiden aman.

### 7. Riwayat upload parsial dan isolasi tenant (belum diverifikasi ulang runtime)

Audit sebelumnya mencatat Cloudinary menerima aset sementara metadata Neon gagal. Uji ulang satu upload di Preview, pastikan file_assets dan audit tersimpan, lalu list/download/share. Jangan mengulang upload buta atau menghapus aset lama.

Register sebelumnya juga mencatat RLS Production 0/63 dan QA 63/63. Ini risiko keamanan terpisah, bukan bukti bahwa RLS sedang menyebabkan kegagalan live. `src/lib/db.ts` sesi masih memakai Neon langsung tanpa konteks transaksi tenant. Jangan aktifkan RLS Production sebelum seluruh query dan role runtime kompatibel.

## Hasil pengujian sesi ini

- `npm run test:organization-reporting`: PASS.
- `npm run test:core-shell-contract`: PASS, termasuk lifecycle, secretariat, Cloudinary contract, file center, locked feature, dan SEO contract.
- Scripts tersebut memeriksa kontrak source (banyak memakai assert/regex); bukan bukti transaksi database, cookie browser, Cloudinary delivery, atau workflow lintas role benar-benar berhasil.
- Typecheck/build dan browser E2E belum dijalankan pada sesi ini. Tidak mengklaim login/CRUD live lulus.

## Urutan remediasi yang dapat diterima

1. Ambil satu reproduksi terarah dari operator: URL, role/konteks aktif, tindakan, pesan, waktu WIB, hasil yang diharapkan; jangan minta password/cookie.
2. Cocokkan exact deployment dan telusuri operasi yang gagal, bukan hanya status READY.
3. Di database/Preview terisolasi, verifikasi schema dan runtime role dengan probe metadata aman; uji login → create → refresh → edit → refresh → approval bila relevan.
4. Prioritaskan file lifecycle, tugas/kegiatan, dan satu alur finance/POS; buktikan metadata/jurnal/stok/audit, termasuk kegagalan parsial dan retry.
5. Pisahkan kegagalan panel dashboard dan tambahkan correlation logging; tutup dengan pengujian injeksi kegagalan satu sumber.
6. UAT matriks role + konteks organisasi/unit + akses negatif sebelum controlled release. Migrasi RLS tetap workstream terpisah dengan persetujuan Production.

Kesimpulan: workspace belum dapat disebut matang hanya karena halaman render dan build READY. Bukti menunjukkan gabungan gap rilis, fitur yang memang belum aktif, model single-assignment, prasyarat data, serta failure isolation dan observability yang terbatas. Akar insiden spesifik pengguna masih memerlukan reproduksi terautentikasi; tidak ada dasar untuk menyatakan satu penyebab tunggal sudah terbukti.
