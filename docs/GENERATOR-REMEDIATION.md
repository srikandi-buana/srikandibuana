# Perbaikan generator dokumen — 29 November 2026

> Catatan tahap awal. Alur pengesahan kini diperluas sesuai kebijakan Ketua/Sekretaris dalam [DOCUMENT-ENDORSEMENTS.md](DOCUMENT-ENDORSEMENTS.md). Pernyataan finalisasi tanpa pengesahan di bawah menjelaskan perilaku sebelum fitur receipt/QR; hasil generator sekarang perlu pengesahan pejabat melalui akunnya, bukan finalisasi generik. Sampel PDF draf tetap draf dan tidak menjadi surat yang disahkan.

## Bug konkret yang ditemukan

1. Action menyimpan snapshot organisasi dengan properti database `legal_name`/`short_name`, sedangkan tipe dan halaman cetak mengharapkan `legalName`/`shortName`. Ini membuat identitas kop berpotensi kosong. Penulisan baru kini memakai `GeneratedDocumentContent` bertipe eksplisit dan memetakan properti; pembacaan menormalisasi format lama tanpa mengubah histori.
2. Builder memakai `??` untuk variabel sumber yang diinisialisasi sebagai string kosong. Dokumen baru tanpa sumber dapat memperoleh judul, tanggal, dan penyusun kosong. Kini fallback memakai pengecekan string kosong untuk sumber.
3. Tujuan output tidak dijelaskan terpisah dari tujuan surat, hak akses aplikasi, dan pengiriman. Tidak ada bukti bahwa generator mengirim otomatis; UI kini menjelaskan batasnya, bukan mengklaim pengiriman.
4. Cetakan sebelumnya merender semua bagian sebagai daftar label/isian dan menambahkan footer nama organisasi sebagai pengganti nama penandatangan. Renderer baru menata setiap jenis dokumen dan memakai nama/jabatan dari isian.
5. Kontainer workspace dengan overflow/tinggi tetap berisiko memotong hasil cetak panjang. Mode print kini melepaskan clipping ancestor, menghilangkan layout sibling di luar lembar, dan membiarkan lembar mengalir ke halaman berikutnya.
6. Error redirect dapat membuang konteks dokumen/sumber dan pesan invalid menuju index yang tidak menampilkannya. Error generator kini kembali ke template yang benar dengan document/source UUID valid dipertahankan. Isi ketikan yang belum tersimpan belum dipulihkan otomatis sesudah redirect error.

## Alur output yang sekarang dijelaskan

1. Penulis dengan izin `secretariat:documents:write` memilih template, mengisi data, klasifikasi, dan rencana penerima.
2. Save menulis register, snapshot isi/revisi, rencana penyerahan, checksum, dan audit. Setelah berhasil, browser diarahkan ke `/app/sekretariat/dokumen/{id}/cetak`.
3. Halaman hasil menunjukkan nomor referensi/revisi, lokasi register, penerima yang direncanakan, cara penanganan, dan batas akses.
4. Akun pada organisasi yang sama memerlukan izin `secretariat:read` untuk membuka halaman hasil. Klasifikasi `terbatas` juga memerlukan role platform_admin, organization_admin, chair atau secretary. Ini bukan akses untuk seluruh anggota/mitra.
5. Cetak/Simpan PDF membuka dialog browser. Pengguna memilih printer atau tujuan PDF sendiri. PDF tidak otomatis terunggah ke Cloudinary dan tidak otomatis menjadi lampiran register.
6. Finalisasi adalah perubahan status register, bukan tanda tangan elektronik atau bukti pengiriman. Penyerahan manual baru dilakukan oleh pengurus setelah dasar penyerahan, klasifikasi, isi dan pengesahan diperiksa.

**Rencana penerima bukan grant akses.** Menuliskan nama/instansi tidak membuat akun, tidak memberikan akses portal, tidak mengirim email/WhatsApp, dan tidak membuktikan penerima sudah memperoleh dokumen. Dokumen lama tanpa metadata distribusi menampilkan status belum tercatat dan perlu direvisi bila ingin dilengkapi.

## Template dan desain

- SK: kop, judul/tentang, pertimbangan/dasar, keputusan, tempat/tanggal penetapan, blok penandatangan.
- Undangan: nomor/perihal, penerima, paragraf pengantar, tabel waktu/tempat, agenda bernomor, penutup dan tanda tangan.
- Surat keluar: penerima/alamat, perihal, salam dan isi korespondensi, lampiran dan tanda tangan.
- Notulen: identitas rapat, agenda/peserta, pembahasan, keputusan/tindak lanjut, blok notulis dan pimpinan.
- Laporan: bagian isi terstruktur dan blok penyusun.
- Permohonan narasumber: tujuan, rincian kegiatan, materi, kontak PIC dan penandatangan.

Tidak dibuat tanda tangan, nomor resmi, dasar keputusan, atau pengesahan palsu. Draf tetap berlabel belum disahkan. Contoh `docs/examples/generator-undangan-draf.pdf` hanya memakai DATA UJI dan tidak merupakan surat resmi.

## Pengujian

- `npm run typecheck`: PASS.
- `npm run test:core-shell-contract`: PASS, termasuk kontrak sumber dan laporan bidang.
- `npm run test:document-generator`: PASS. Mengeksekusi SQL save generator sebenarnya dengan migrasi register dan generation pada PGlite; keenam template dibuat/direvisi, snapshot kop/distribusi tersimpan, organisasi lain ditolak, histori immutable, audit rollback atomik, format snapshot lama ditampilkan, input distribusi divalidasi dan teks HTML di-escape.
- `npm run build`: PASS.
- `npm run test:document-layout`: PASS. Komponen lembar asli + CSS build diuji di Chromium pada 320/768/1200px untuk enam template; tidak meluber horizontal, kop tampil, output PDF dibuat. Laporan panjang fixture menghasilkan 7 halaman. Browser harness bukan UAT terautentikasi atau bukti pengiriman.
- `npm run test:workspace-responsive`: PASS, regresi top bar/direktori 320–1440px.

Untuk browser harness, install dependensi terisolasi sesuai `docs/TOPBAR-ACTION-DIRECTORY.md`, jalankan build, lalu `npm run test:document-layout`. Tambahkan `WRITE_DOCUMENT_SAMPLE=1` untuk menghasilkan ulang contoh PDF.

## Batas release

Perubahan belum diterapkan ke Production. Tidak ada perubahan database/role/data pengguna. Metadata distribusi bersifat tambahan dalam JSON revisi sehingga tidak memerlukan tabel/migrasi baru, tetapi baseline migrasi generator 0040–0042 dan hak runtime yang sesuai tetap diperlukan. Test memakai role/schema lokal terkontrol, bukan Neon Production. UAT operator tetap diperlukan untuk source prefill, izin runtime, simpan/revisi/finalisasi, PDF, dan penyerahan manual yang benar.
