# Top bar Tambah dan direktori tindakan layanan

## Masalah yang diperbaiki

Tautan `/app/cepat` di AppShell sebelumnya memakai `hidden ... sm:inline-flex`, sehingga tidak ada pada ponsel. Halaman tujuan hanya menawarkan enam form cepat dan tidak menyediakan akses lintas layanan. Kasir juga tidak memuat registri Bidang Usaha karena query dibatasi ke organization:read atau field scope saja.

## Implementasi

- Tombol Tambah selalu tampil. Di ponsel memakai ikon plus dengan accessible name/title; teks Tambah tampil mulai sm. Ukuran wordmark dan gap top bar dipadatkan agar kontrol tidak tumpang tindih pada 320px.
- Enam form cepat tetap memakai server action operasional, bukan data demo.
- Direktori tindakan baru menampilkan pencarian, filter Semua/Dapat menambah/Dapat mengelola, pengelompokan layanan, dan tautan Tambah serta Lihat/Kelola.
- Tombol Tambah menuju form cepat atau anchor form modul jika tersedia. Tautan kelola membuka register modul: pengguna harus memilih catatan sebelum mengubah, membatalkan, mengarsipkan, atau menghapus sesuai kemampuan modul.
- Direktori dihasilkan di server dari identity. Izin baca dan mutasi dibedakan; sebagian endpoint memerlukan dua izin sekaligus (manage + domain write). Role khusus Studio diperiksa secara eksplisit.
- Hanya bidang aktif pada registry organisasi dan cakupan akun yang mendapat pintasan operasional. Bidang nonaktif ditampilkan sebagai keterangan, bukan tombol aktif. Query registri kasir hanya menambahkan Bidang Usaha, tidak memberi izin membaca data bidang.
- Registry gagal dimuat tidak dianggap sebagai semua bidang aktif: pintasan bidang/POS disembunyikan, pesan gangguan ditampilkan, sementara layanan non-bidang sesuai izin tetap dapat ditemukan.
- Route layouts dan server actions tetap batas otorisasi. Tidak ada endpoint mutasi baru atau penghapusan global.
- Anchor input mempunyai scroll margin agar tidak tersembunyi di belakang sticky top bar.

Fixture administrator dengan empat bidang aktif menghasilkan 53 entri tindakan/navigasi. Ini **bukan** 53 layanan baru, bukan inventaris seluruh mutasi, dan bukan bukti semua operasi Production berhasil.

## Pengujian

- `npm run test:service-actions`: PASS; role administrator, secretary, treasurer, member, cashier, field staff, external viewer, izin parsial, registry kosong/nonaktif, tujuan route dan anchor form.
- `npm run typecheck`: PASS.
- `npm run test:core-shell-contract`: PASS.
- `npm run build`: PASS.
- Chromium responsive harness: PASS pada 320, 360, 390, 640, 768, 1024, 1440px. Memeriksa tombol terlihat/dalam viewport, tidak overlap dengan kontrol top bar lain, klik menuju /app/cepat, pencarian/filter, dan href Tambah Jurnal.

Browser harness merender **komponen AppShell dan direktori asli** dengan stylesheet production build. Next Link/navigation, auth action, serta search context diganti adaptor pengujian; identity dan registry berupa fixture. Ini membuktikan responsivitas/interaksi komponen, **bukan** login/CRUD Neon atau pengujian perangkat fisik/Safari.

### Mengulang responsive harness

Dari repository root pada Linux x64, sesudah `npm ci`:

```sh
npm install --prefix .cache/responsive-test --no-package-lock --ignore-scripts esbuild playwright-core @sparticuz/chromium
npm run build
npm run test:workspace-responsive
```

Untuk uji responsif seluruh halaman nyata (`npm run test:responsive-pages`), dependensi yang sama dipakai untuk menjalankan Chromium; database lokal (PGlite + pglite-socket) dan build produksi dibangun sendiri oleh skripnya, jadi `npm ci --include=dev` sudah cukup sebagai prasyarat.

Dependensi browser disimpan di .cache yang diabaikan Git; tidak dimasukkan ke dependency runtime atau CI standar. Harness menggunakan Chromium dan library NSS yang dibundel paket browser. CI standar menjalankan test direktori tanpa memerlukan binary browser.

## Batas yang masih berlaku

- Belum deploy ke Production dan belum mengaktifkan field registry/data/schema di database pengguna.
- Direktori adalah pintasan, bukan implementasi seluruh CRUD yang belum ada. Hapus tetap tergantung jenis catatan; jurnal posted harus dikoreksi melalui pembalikan, bukan dihapus.
- Form Builder, rekonsiliasi bank, invoice, refund/posting otomatis POS, sebagian builder Studio, dan grant dataset portal eksternal masih belum selesai. Tidak diberi pintasan mutasi palsu.
- Browser UAT terautentikasi serta uji jaringan/role/schema runtime masih merupakan gerbang release.
