# Pengesahan generator dan QR verifikasi

Tanggal: 29 November 2026. Implementasi lokal; tidak ada deployment atau migrasi produksi yang dijalankan.

## Kebijakan yang disepakati

- Ketua menjadi penandatangan utama.
- Sekretaris boleh mengesahkan undangan (TPL-UND) dan surat keluar administratif rutin (TPL-KEL, klasifikasi routine).
- Surat strategis, keputusan/SK, mandat, perjanjian harus Ketua. Template lain sementara juga hanya Ketua; tidak ada kewenangan sekretaris yang diasumsikan untuk laporan, notulen, atau permohonan narasumber.
- TPL-KEL default strategis; pejabat harus secara eksplisit memilih administrasi rutin bila memang sesuai. Klasifikasi ini pernyataan pejabat yang diaudit, bukan klasifikasi makna surat oleh AI.
- Administrator platform/organisasi tidak otomatis mendapat kewenangan menandatangani. Tidak ada input nama bebas untuk menggantikan identitas pejabat yang benar-benar menyetujui melalui akunnya.

## Alur operator

1. Susun draf menggunakan generator; isi penerima, nomor resmi, tanggal, dan konten. Penyimpanan bukan pengesahan.
2. Buka Register Dokumen → halaman cetak hasil generator. Ketua/Sekretaris membuka dengan akun sendiri dan memeriksa revisi tersebut.
3. Pilih jenis kewenangan, centang pernyataan pemeriksaan, klik **Sahkan & buat QR verifikasi**. Nomor resmi wajib tersedia.
4. Status menjadi final bersamaan dengan receipt pengesahan dan audit. Nama/jabatan pengesah pada hasil cetak berasal dari identitas akun, bukan nama yang diketik di template.
5. Cetak atau simpan PDF melalui browser. QR, URL verifikasi, ID, waktu WIB, dan SHA-256 revisi sumber disertakan. PDF belum otomatis menjadi attachment Cloudinary dan tidak dikirim email/WhatsApp.
6. Pemindai QR membuka `/verifikasi-surat/{token}`. Token acak 256-bit; bukan nomor urut yang mudah ditebak.
7. Revisi isi/unggahan yang membuka draf kembali atau pengarsipan membuat QR lama tidak berlaku untuk dokumen terkini. Setelah diperiksa perlu pengesahan ulang; receipt lama tidak ditimpa/dihapus.

## Jaminan dan batas

- Ini **pengesahan organisasi berbasis akun**, BUKAN tanda tangan elektronik tersertifikasi, tanda tangan kriptografis PDF/PAdES, atau pengganti PSrE. Tidak dibuat klaim legalitas bersertifikat.
- SHA-256 adalah hash JSON revisi sumber yang sudah disimpan, bukan hash byte PDF yang dihasilkan browser. Metadata register yang relevan juga diikat melalui snapshot receipt.
- QR adalah akses ke catatan pengesahan, bukan pengaman fisik yang tidak bisa disalin. Penerima harus mencocokkan domain, identitas, referensi dan revisi. Halaman publik memperingatkan bahwa QR bisa ditempel pada PDF/foto berbeda; jangan menganggap QR membuktikan semua piksel atau teks pada salinan.
- Halaman publik hanya metadata: organisasi, referensi register, revisi, identitas/jabatan/waktu pengesah, ID, dan hash revisi. Tidak mengembalikan judul, nomor surat resmi, isi, lampiran, atau daftar penerima. Token tidak memberikan akses cetak/isi dokumen.
- Verifikasi memeriksa status final, organisasi aktif, finalized_by/at, generation terbaru, hash, serta snapshot nomor/judul/tanggal/visibilitas/referensi. Kegagalan database adalah **belum dapat diverifikasi**, bukan hasil sah/tidak sah palsu.
- Perubahan terikat organisasi dan versi data yang diperiksa; stale generation/version, status bukan draf, nomor kosong, dan hak yang tidak sesuai ditolak.
- Finalisasi generik lama diblokir untuk dokumen yang mempunyai generasi. Dokumen final lama tanpa receipt tidak dianggap telah memiliki pengesahan QR; buat revisi untuk pengesahan baru. Finalisasi berkas manual tetap fitur terpisah, bukan pengesahan QR.
- Pengesahan generator saat ini untuk **internal/terbatas**. Publikasi file website terpisah dan tidak diaktifkan otomatis; ini mencegah sebuah unggahan PDF lama/tidak sesuai tiba-tiba menjadi publik ketika revisi JSON disahkan. Penerima surat tetap bisa menerima PDF secara manual tanpa membuka akses aplikasi.
- Pencabutan praktis dilakukan melalui revisi/pengarsipan yang sudah diaudit. Belum ada fitur pencabutan receipt independen, permintaan masuk/inbox pengesahan, OTP/reautentikasi khusus, atau notifikasi otomatis ke Ketua.

## Database dan deployment

- Migrasi baru: `db/migrations/0045_secretariat_document_endorsements.sql`, setelah fondasi 0008 dan generator 0040.
- Receipt append-only dengan trigger melarang UPDATE/DELETE. Role pengesah dan jenis kewenangan dibatasi CHECK. Receipt, perubahan final, dan audit dibuat satu statement; audit gagal membatalkan semuanya.
- Aplikasi memerlukan SELECT/INSERT atas tabel endorsement dan izin generator/audit/register yang sudah ada. Periksa grants environment aktual sebelum UAT.
- `DOCUMENT_VERIFICATION_ORIGIN` opsional, HTTPS tanpa kredensial. Default `https://srikandibuana.vercel.app`. URL QR tidak diambil dari header Host/request yang tidak dipercaya.
- **Endpoint verifikasi dan aplikasi pengesahan harus memakai database yang sama.** Untuk staging/preview ber-database sendiri, set origin ke domain HTTPS staging yang sesuai; QR default production tidak akan menemukan receipt staging. UI menampilkan domain target.
- Endpoint tidak masuk sitemap, noindex/nofollow/noarchive, no-store dan no-referrer. Token bukan kredensial untuk isi dokumen, tetapi tetap jangan memasukkannya ke analytics pihak ketiga.
- Sebelum migrasi tersedia, receipt tidak dapat dibaca; halaman cetak menampilkan peringatan, watermark draf, dan tombol pengesahan dinonaktifkan. Tidak ada status sukses yang dibuat di memori saja.

## Pengujian lokal

- `npm run test:document-endorsements`: PASS. PGlite memakai migrasi 0008/0040/0045 serta SQL aplikasi aktual. Mencakup ketua/sekretaris, penolakan admin/tenant/versi/revisi salah/nomor kosong, pembatasan jenis, status final ganda, receipt immutable, metadata verifikasi yang tidak membocorkan isi, invalidasi revisi/metadata/arsip, rollback jika audit gagal. QR PNG dibuat dan dibaca kembali menggunakan jsQR.
- `npm run test:document-endorsement-layout`: PASS pada enam template, 320/768/1200px, identitas akun pada blok pengesahan, QR yang didekode dari screenshot hasil render, PDF tanpa clipping, serta laporan panjang enam halaman. Fixture singkat SK, undangan, surat keluar, dan permohonan narasumber masing-masing tetap satu halaman A4. Semua data fixture bertanda simulasi tidak berlaku, bukan pengesahan nyata.
- `npm run test:document-generator`, `npm run test:core-shell-contract`, `npm run build`, `npm run test:document-layout`, `git diff --check`: PASS.
- Test SQL/QR masuk quality workflow; browser harness opsional memakai dependensi `.cache/responsive-test` yang sama dengan pengujian layout sebelumnya.
- Belum ada UAT akun Ketua/Sekretaris dengan database deployment nyata. Tidak ada migrasi produksi, perubahan environment, deployment Vercel, atau penandatanganan surat organisasi sungguhan dalam sesi ini.
