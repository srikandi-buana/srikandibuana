# Panduan Pengurus — Alur Cetak Label & Input Data Dashboard

Panduan singkat untuk pengurus dan pengelola KWT Srikandi Buana setelah
perapian dashboard (PR #99): lembar cetak kini hanya di dashboard, dan semua
pengisian data memakai jendela/modal.

## 1. Mencetak label kemasan & label lot

- Label **tidak lagi** tersedia di halaman publik. Halaman publik
  (`/produk/...`, `/lot/...`) hanya menampilkan informasi dan QR.
- Cetak label dari dashboard:
  - **Label kemasan produk**: Produk → baris produk → **"Cetak QR kemasan"**
    (atau buka `/app/bidang/usaha/label/produk/<slug>`).
  - **Label lot panen**: daftar Lot panen → baris lot → **"Cetak label lot"**
    (atau buka `/app/bidang/usaha/label/lot/<slug>`).
- Tekan tombol **"Cetak label kemasan" / "Cetak label lot"** di pojok halaman
  label, lalu pilih printer. Kertas label 88 mm; gunakan garis potong pada
  desain. Satu lembar memuat 6 stiker.
- Tautan lama `/produk/.../qr` dan `/lot/.../qr` otomatis mengarah ke halaman
  label di dashboard — tetap membutuhkan login pengelola.
- Label memuat QR yang mengarah ke halaman publik produk/lot. Label **bukan
  sertifikat ketertelusuran**; jangan menyebutnya sebagai sertifikat.

## 2. Mengisi data memakai modal (jendela)

Semua formulir input kini berupa tombol yang membuka jendela (modal):

- **Tambah produk** (halaman Produk), **Sunting** pada tiap baris produk.
- **Tambah gudang**, **Catat mutasi stok** (Gudang & Persediaan).
- **Tambah lot panen**, **Sunting** lot.
- **Buat pesanan**, **Tambah pelanggan** (Pelanggan & Pesanan).
- **Catat mitra/peluang/perjanjian/milestone** (Usaha & Kemitraan).
- **Registrasi petak, siklus budidaya, kunjungan, panen** (Pertanian).
- **Buat rencana kerja, program, indikator, kegiatan** (Operasional).
- **Sesi pelatihan, peserta, kehadiran, penilaian** (Pelatihan).
- **Ajukan penugasan** (Tim).

Cara pakai: klik tombolnya → isi jendela → **Simpan** → tutup jendela. Tekan
`Esc` atau klik area gelap untuk membatalkan. Tombol status (mis. "Mulai
pelaksanaan", "Batalkan", pilihan status di baris) tetap langsung di daftar
karena hanya satu langkah.

## 3. Tampilan daftar baru

Daftar produk, lot, dan pesanan kini ringkas: nama + kode + badge status +
harga/stok singkat + tautan aksi. Detail panjang ada di jendela **Sunting**.

## 4. Kuitansi pembayaran POS

Kuitansi tetap dicetak dari halaman penerimaan POS; kini cetaknya benar-benar
hanya memunculkan kuitansi (bug kertas kosong sudah diperbaiki).

## 5. Hal yang perlu diingat

- Halaman label bersifat internal (perlu login). Konsumen cukup memindai QR
  kemasan menuju halaman publik.
- Data contoh (produk SB-*, 3 lot, dokumen contoh) masih ada untuk latihan;
  hapus hanya bila disepakati rapat.

## 6. Menerima pendaftaran (3 jalur terpisah)

Sekarang ada tiga jalur keterlibatan yang dicatat **terpisah** — jangan dicampur. Calon mengisi lewat **satu Popup Pendaftaran** di halaman `/pendaftaran` (pilih jalur di dalam popup; tidak ada formulir terpencar):

1. **Keanggotaan Resmi** (`Keanggotaan` di menu, atau `/pendaftaran/keanggotaan`): jalur formal
   dengan verifikasi identitas, persetujuan, dan pengesahan. Hanya jalur ini yang menghasilkan
   status keanggotaan.
2. **Komunitas & Partisipasi** (`/pendaftaran/komunitas`): pencatatan ringan (nomor `KMT-...`)
   untuk undangan kegiatan. **Peserta komunitas bukan anggota resmi.**
3. **Mitra & Pemangku Kepentingan** (`/pendaftaran/mitra`): keterlibatan lembaga (nomor `MIT-...`)
   lengkap dengan bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen yang dicatat
   sendiri-sendiri.

Semua pengajuan terlihat di **Sekretariat → Pendaftaran** (`/app/sekretariat/pendaftaran`) dalam
tiga daftar berdampingan lengkap dengan nomor pencatatan dan status (Baru / Ditindaklanjuti /
Diarsipkan). Nomor pencatatan dipakai saat berkomunikasi dengan calon.
