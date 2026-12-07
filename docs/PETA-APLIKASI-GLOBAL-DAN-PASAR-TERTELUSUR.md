# Peta Aplikasi Global & Pasar Komoditas Tertelusur — Srikandi Buana

> Dokumen riset dan pemetaan. Tujuan pendirian website/aplikasi, dirumuskan ulang sebagai
> **tujuan ganda**: (A) **operasional** kelompok yang tertib dan efisien, (B) **etalase dunia**
> yang memperkenalkan KWT Srikandi Buana ke pasar **komoditas tertelusur** (*traceable commodity*),
> dengan akhir yang diukur: (C) **manfaat besar dan keuntungan yang layak bagi anggota**.
>
> Sifat dokumen: analisis berbasis riset terbuka per Desember 2026, bukan nasihat hukum/ekspor.
> Angka dikutip dari sumber pada bagian Sumber Riset. Status modul mengikuti
> `docs/GLOBAL-FUNCTIONAL-AUDIT.md` dan implementasi nyata di repositori.

---

## 1. Ringkasan eksekutif

1. **Aplikasi yang lazim dipakai kelompok tani/koperasi di dunia jatuh ke 7 kategori** (bagian 2):
   keanggotaan & koperasi, manajemen kebun, ketertelusuran & sertifikasi, pemasaran & etalase,
   logistik & transaksi, pelatihan & advis, tata kelola & dokumen. Hampir tidak ada platform
   kecil yang menggabungkan ketujuhnya — Srikandi Buana V9 justru dirancang menggabungkannya.
2. **Diferensiasi yang bisa dijual ke dunia bukan "website", melainkan "kepercayaan"**:
   administrasi tertib (surat, rapat, notulen, keuangan native) yang terekam rapi adalah bukti
   operasional yang langka pada kelompok sejenis — dan bukti itulah bahan bakar pasar tertelusur.
3. **Pasar komoditas tertelusur sedang menjadi keharusan, bukan pilihan**: regulasi Eropa
   (EUDR) berlaku 30 Desember 2026 (30 Juni 2027 untuk usaha mikro/kecil) menuntut geolokasi
   per petak lahan untuk kopi, kakao, karet, sawit, kayu, dsb. Di Indonesia belum 10% kebun
   kakao yang siap. **Kelompok yang lebih dulu punya data petani-plot-batch akan menjadi
   pemasok pilihan**, dan menikmati harga yang lebih layak.
4. **Arah pengembangan yang disarankan** (bagian 4–5): tiga horizon —
   (1) *cerita + QR produk* memakai modul yang sudah ada,
   (2) *registri petani-plot-batch* (fondasi ketertelusuran & EUDR),
   (3) *portal pembeli & pembagian hasil* (patronage) — yang mengubah "manfaat" menjadi
   "keuntungan yang layak" secara terhitung.

---

## 2. Riset global — penggunaan aplikasi yang lazim

Tujuh kategori yang muncul berulang pada koperasi tani, kelompok petani swadaya, dan agribisnis
kecil-menengah di seluruh dunia:

| # | Kategori lazim | Contoh platform global | Kebiasaan baik yang umum |
|---|---|---|---|
| 1 | **Keanggotaan & operasi koperasi** — registri anggota, iuran/simpanan, pembagian hasil (*patronage*/SHU), tata kelola | Coop Manager, AgVantage/Agris (grain co-op AS), Wild Apricot (kecil) | Pembagian hasil dicatat per transaksi anggota, bukan "loyalty point"; keputusan & rapat terdokumentasi |
| 2 | **Manajemen kebun/lahan** — catatan tanam, aktivitas, biaya, panen | AGRIVI (50+ negara), FarmOS (open source), FieldView/Cropwise | Catatan lapangan dibuat saat kejadian (<60 detik/hp), siap audit; mode luring untuk area tanpa sinyal |
| 3 | **Ketertelusuran & sertifikasi** — asal-usul, batch, sertifikat, mutu | Cropster (kopi/kakao: mutu + batch + dokumen ekspor), TraceX, Farmer Connect, AgriChain | Tiga tingkat ketertelusuran: **asal (petak/GPS) → batch/lot → produk (QR)**; "mil pertama menentukan segalanya" |
| 4 | **Pemasaran & etalase digital** — katalog, cerita produk, sertifikasi di halaman produk | GrownBy (koperasi milik petani AS, 900+ petani), e-katalog KWT di Indonesia | Halaman produk memuat foto, label sertifikat, dan **ruang cerita petani**; pembayaran digital |
| 5 | **Logistik & transaksi** — pesanan, pembayaran, stok, pengiriman | Modul baku AGRIVI/FarmERP; POS koperasi | Harga & pembayaran transparan; jejak mutasi barang nyata |
| 6 | **Pelatihan & advis** — materi, tugas, notifikasi, cuaca | DigiFarm (Kenya, bundel advis+mikrokredit, hasil +15%), modul training semua platform | Pelatihan berbasis praktik + pendampingan berkelanjutan (pola yang terbukti pada KWT Indonesia) |
| 7 | **Tata kelola & dokumen** — surat, keputusan, arsip, keuangan | Jarang tersedia pada platform kecil; koperasi besar memakai ERP mahal (SAP/Oracle) | Digitalisasi dokumen = syarat kepercayaan mitra & pembeli |

**Angka pembanding**: pasar *farm management software* dikuasai model cloud (48,2% pangsa 2025);
78% pengelola kedelai Brasil sudah memakai aplikasi seluler untuk pekerjaan lapangan
(Mordor Intelligence, 2026). Koperasi kecil umumnya membelanjakan US$100–400/bulan untuk
platform inti (Cooperatives.com, 2026). Platform yang berorientasi ekspor menuntut
ketertelusuran berbasis standar **GS1** (GTIN/GLN, EPCIS 2.0, QR *GS1 Digital Link*) yang kelak
menjadi *digital product passport* (TRST01, 2026; HS-traceability, 2026).

**Pelajaran untuk Srikandi Buana**: (a) seluler-sederhana adalah keharusan (literasi digital
adalah hambatan #1 KWT — LPPM ITK 2025; Agrimas 2026); (b) "cerita petani + label sertifikat"
di halaman produk adalah pola lazim pemasaran langsung (GrownBy; Farmer Connect *Thank My
Farmer* — QR → peta & cerita petani); (c) catatan yang dibuat saat kejadian, bukan di akhir
bulan, adalah yang membuat data layak dipercaya pembeli.

---

## 3. Pemetaan yang lebih jelas — modul Srikandi Buana ↔ tujuan ganda

Keterangan kolom: **Ops** = operasional internal (A) · **Dunia** = etalase/pasar tertelusur (B) ·
**Anggota** = manfaat & keuntungan (C) · Status: ● ada ○ sebagian ◐ coming soon (jujur per audit).

| Modul / aplikasi (V9.2) | Kategori global lazim | Peran Ops (A) | Peran Dunia (B) | Manfaat anggota (C) | Status |
|---|---|---|---|---|---|
| **Website Publik** — profil, produk, kegiatan, formulir, kontak | #4 Etalase | Publikasi informasi resmi | **Wajah kelompok ke dunia**: profil desa, produk lokal, potensi unggulan | Cerita & citra produk anggota naik | ● (fitur produk/kegiatan dapat diaktifkan di Studio) |
| **Anggota / Portal** — dashboard, profil publik, tugas, agenda | #1 Keanggotaan | Data anggota tunggal, penugasan | Profil petani/anggota publik = bahan cerita & ketertelusuran | Layanan cepat, transparan, "dilayani bukan mengurus" | ● |
| **Pengurus** — eksekutif, persetujuan, keputusan | #7 Tata kelola | Keputusan & delegasi terdokumentasi | Bukti tata kelola sehat bagi mitra/pembeli | Kepastian aturan main | ● |
| **Sekretariat** — surat, ekspedisi, rapat, notulen, presensi, SK, generator+QR | #7 + #3 | Administrasi tertib (ini justru kekuatan) | Naskah/QR tervalidasi = sinyal profesionalisme; register dokumen | Bukti keputusan & hak anggota | ● |
| **Keuangan** — COA/jurnal, kas-bank, laporan, iuran, piutang-utang | #1 + #5 | Pembukuan native, transparansi | Laporan siap-mitra (calon syarat kemitraan) | Dasar **pembagian hasil (SHU/patronage)** yang adil | ● (rekonsiliasi bank, sub-ledger, patronage ◐) |
| **Bidang Pertanian** — program, kegiatan, data operasional, formulir | #2 Manajemen kebun | Rencana kerja, kegiatan, laporan lapangan | Jejak praktik budidaya = bahan ketertelusuran | Keterampilan & produktivitas naik | ○ (registri petak/GPS belum ada) |
| **Pelatihan** (bidang) + **Komunitas** | #6 Pelatihan | Materi, agenda, kehadiran | Kapasitas anggota = nilai jual kolektif | Keterampilan = pendapatan tambahan | ● |
| **Usaha** — produk, pesanan, inventori, katalog | #4 + #5 | Katalog, stok, pesanan internal | **Inti etalase dunia**: produk + stok + harga | Penjualan terorganisasi, bagian hasil tercatat | ○ |
| **POS** — kasir, pembayaran, bukti bayar | #5 Transaksi | Penjualan tunai di lokasi | Bukti transaksi nyata (konteks pasar) | Pembayaran cepat & tercatat | ○ (posting otomatis ke buku besar ◐) |
| **Berkas** — pusat berkas, berbagi terkendali | #3 + #7 | Arsip legalitas (STD-B, akta, sertifikat) | Lampiran bukti bagi pembeli/audit | Dokumen hak anggota aman | ● |
| **Portal Eksternal** | #4 B2B | Berbagi data terbatas ke mitra | **Jalur masuk pembeli/pasar komoditas tertelusur** | Akses pasar tanpa perantara | ◐ (registry grant belum penuh) |
| **Studio** — CMS, tema, registry aplikasi | — | Kustomisasi mandiri | Cepat menyesuaikan tampilan etalase | — | ○ |

**Bacaan singkat peta**: kolom A (operasional) sudah **kuat dan jarang dimiliki** aplikasi
sekelasnya — tata kelola + keuangan native + sekretariat dalam satu ekosistem. Kolom B
(etalase dunia) sudah punya **wajah** (website publik, produk, profil), tetapi belum punya
**bukti ketertelusuran** (petak → batch → QR). Kolom C (manfaat anggota) baru menjadi
"keuntungan yang layak" bila kolom B selesai: harga produk naik karena terbukti, dan
pembagian hasil terhitung dari keuangan yang sudah native.

---

## 4. Peta jalan menuju pasar komoditas tertelusur

### Horizon 1 — "Cerita & QR" (memakai yang sudah ada, minggu–bulan)
1. Aktifkan **etalase produk** di website publik (sakelar fitur di Studio) + lengkapi halaman
   produk dengan foto, asal dusun, **cerita petani** (dari profil anggota publik), dan label
   mitra (Rainforest Alliance / Care Peduli) sebagaimana adanya.
2. **QR per produk/lot sederhana** → halaman publik produk/batch (infrastruktur QR sudah ada
   di generator surat; pola sama dipakai untuk kemasan). Ini pola *Thank My Farmer*
   (Farmer Connect) yang terbukti menaikkan kepercayaan pembeli.
3. Dokumentasi kegiatan panen & olahan ke modul kegiatan/bidang (sudah tersedia) — "foto,
   daftar hadir, kegiatan" justru diminta materi pertemuan 27 Nov sebagai bukti kegiatan.
4. Standarkan **satu produk unggulan** per kelompok (rekomendasi berulang pada pendampingan
   KWT: produk unggulan = identitas & daya saing — DPRD DIY, 2025).

### Horizon 2 — "Registri petani-plot-batch" (fondasi data, 1–6 bulan)
5. **Registri petani ↔ petak**: titik GPS (cukup 1 titik untuk lahan <4 ha; poligon ≥4 ha),
   luas, komoditas, dokumen lahan/STD-B — disimpan sebagai data operasional + berkas.
   *Inilah "mil pertama" yang menentukan segalanya* (TRST01): tanpa ini, impor data
   hilir-hulu tidak bisa dipulihkan oleh perangkat lunak mana pun.
6. **Alur panen → batch → penjualan**: setiap panen dicatat (tanggal, jumlah, petak asal),
   batch menggabungkan asal-usul, produk/kemasan menunjuk batch. Modul usaha + bidang
   cukup menjadi tulang punggungnya tanpa sistem baru.
7. **Pisahkan & tandai** produk tertelusur vs umum (prinsip *segregation*; *mass balance*
   konvensional tidak diakui EUDR). Data ini sekaligus menyiapkan format GeoJSON bila kelak
   menembus rantai ekspor (EUDR: berlaku 30 Des 2026 untuk operator menengah-besar,
   30 Jun 2027 untuk mikro-kecil; kopi & kakao termasuk 7 komoditasnya).

### Horizon 3 — "Pasar & pembagian hasil" (6–18 bulan)
8. **Portal pembeli (B2B)** memakai Portal Eksternal: katalog tertelusur, volume, jadwal
   panen, dokumen legalitas untuk verifikasi *due diligence* pembeli — akses terbatas sesuai
   peran (fitur sudah direncanakan di blueprint, implementasi grant perlu diselesaikan).
9. **QR *GS1 Digital Link*-style** per lot → *product passport* sederhana (asal, tanggal,
   praktik, sertifikat, cerita petani). Standar GS1 memudahkan diterima pembeli ekspor.
10. **Pembagian hasil yang layak**: transaksi anggota (produk masuk, penjualan, jasa) tercatat
    di keuangan native → laporan **SHU/patronage** per anggota di akhir periode. Inilah mekanisme
    "keuntungan yang layak" yang dipakai koperasi maju dunia (AgVantage, Coop Manager) dan
    yang membedakannya dari sekadar "titip jual".
11. **Perluasan kemitraan** (Dinas/BPP/mitra) memakai dokumen & laporan yang sudah tersedia —
    syarat umum pendampingan dan sertifikasi sukarela (Rainforest Alliance dkk.) yang menjadi
    bahan *due diligence* pembeli.

---

## 5. Manfaat & keuntungan anggota — bagaimana diukur

| Janji | Mekanisme di aplikasi | Ukuran keberhasilan (KPI jujur) |
|---|---|---|
| Produk dijual lebih layak | Etalase + cerita + QR tertelusur (H1–H3) | Harga rata-rata produk unggulan vs harga tengkulak; jumlah pembeli berulang |
| Tidak lagi lewat perantara | Pesanan langsung (usaha/POS) + portal pembeli | % omzet dari kanal langsung |
| Pembagian hasil yang adil | Keuangan native → laporan SHU per anggota | SHU/anggota/tahun; % anggota penerima |
| Keterampilan naik → pendapatan naik | Pelatihan + komunitas + tugas | Jumlah pelatihan tuntas; produk baru anggota/bulan |
| Administrasi yang membela anggota | Sekretariat + dokumen + keputusan | Waktu layanan dokumen; sengketa/sertifikasi terbantu arsip |
| Akses informasi pasar | Website publik + notifikasi | Kunjungan halaman produk; jumlah permintaan masuk (formulir) |

Prinsip penilaian tetap: **aksi dulu, angka kemudian** — setiap horizon dimulai dari
penggunaan nyata oleh anggota, bukan dari penyempurnaan teknis.

---

## 6. Gap yang harus disebut apa adanya

- **Belum ada**: registri petak/GPS, entitas batch/lot, halaman produk QR per lot, modul
  pembagian hasil (patronage), portal pembeli penuh, mode luring aplikasi lapangan.
- **Sebagian**: etalase produk (ada fitur, perlu konten nyata), POS→buku besar otomatis,
  sub-ledger piutang/usia tagihan (lihat audit fungsional).
- **Risiko adopsi**: literasi digital anggota adalah hambatan terbesar pada seluruh studi KWT
  Indonesia — solusinya pendampingan berkelanjutan, antarmuka sederhana, dan satu pemilik
  peran digital di pengurus (bukan semua anggota mengoperasikan sistem).
- **Batas klaim**: dokumen ini bukan kepatuhan EUDR (perlu konfirmasi importir UE/penasihat
  resmi); sertifikat sukarela (Rainforest Alliance dkk.) tidak menggantikan bukti geolokasi.

---

## 7. Sumber riset

1. Cooperatives.com — *Cooperative Management Software* (pembanding patronage, biaya US$100–400/bln) — https://cooperatives.com/wiki/cooperative-management-software
2. Mordor Intelligence — *Farm Management Software Market* (cloud 48,2%; 78% pengelola Brasil memakai seluler) — https://www.mordorintelligence.com/industry-reports/farm-management-software-market
3. Internet Policy Review — *Digital CSA: GrownBy* (koperasi milik petani, ruang cerita & label sertifikat, biaya 2%) — https://policyreview.info/articles/analysis/digital-community-supported-agriculture
4. TRST01 — *Traceability Knowledge Centre* (3 tingkat ketertelusuran; GS1/EPCIS; "mil pertama") — https://trst01.com/traceability-knowledge-centre
5. TraceX — *Regenerative Agriculture for Coffee: EUDR-ready* (aplikasi lapangan luring, paspor produk QR; klaim vendor) — https://tracextech.com/regenerative-agriculture-for-coffee/
6. CompassList — *Farmer Connect: Thank My Farmer* (QR → cerita & peta petani) — https://www.compasslist.com/insights/farmer-connect-blockchain-powered-platform-tracing-coffee-beans-from-field-to-cup
7. HS-traceability (GitHub) — contoh nyata GS1 Digital Link QR untuk ekspor — https://github.com/Himalayan-Supervores-NAgro/HS-traceability
8. Impex Trade Tools — *Panduan EUDR ekspor komoditas RI* (geolokasi, STD-B, segregation) — https://tools.impex.id/blog/panduan-regulasi-eudr-ekspor-komoditas-ri-2026-09-26
9. Hindia Timur — *EUDR for Indonesian Coffee and Cacao* (98,6% kopi & 99,6% kakao rakyat; 30 Des 2026 / 30 Jun 2027) — https://www.hindiatimur.com/blog/eudr-coffee-cacao-indonesia/
10. Kontan — *Belum 10% Kebun Kakao Penuhi EUDR* (20 Nov 2026) — https://industri.kontan.co.id/news/belum-10-kebun-kakao-penuhi-eudr-ekspor-indonesia-ke-eropa-terancam
11. Kemenko Perekonomian (via mediakompeten) — nilai ekspor terdampak ±US$7 miliar; sistem BIG — https://www.mediakompeten.co.id/indonesia-siapkan-eksportir-eudr
12. eudrindonesia.com — *How EUDR Applies to Indonesian Coffee Exporters* (koordinat 6 digit; titik/petakan) — https://eudrindonesia.com/how-eudr-applies-coffee-exporters-indonesia/
13. LPPM ITK — digitalisasi KWT Daun Sop Ceria (e-katalog + pendampingan; hambatan literasi digital) — https://lppm.itk.ac.id/detail-hasil-pengabdian/pemanfaatan-teknologi-digital-untuk-pemasaran-dan-manajemen-usaha-tani-di-rt-41-kilo-21-balikpapan
14. Agrimas (Polije) — pelatihan digital marketing KWT berbasis marketplace (2026) — https://agrimas.polije.ac.id/index.php/journal/article/view/75
15. PROFICIO (UTP Surakarta) — implementasi teknologi tepat guna KWT (pemahaman digital 32%→84%) — https://ejournal.utp.ac.id/index.php/JPF/article/view/6063
16. DPRD DIY — KWT Sekar Wangi (produk unggulan + pemasaran digital + kemitraan) — https://www.dprd-diy.go.id/kwt-sekar-wangi-dinilai-potensial-komisi-b-tekankan-penguatan-kemitraan-dan-pemasaran-digital/
17. Repositori ini — `docs/GLOBAL-FUNCTIONAL-AUDIT.md`, `docs/V9.2-V9.1-DOMAIN-INTEGRATION-MATRIX.md`, MASTER BLUEPRINT V9.1 (status modul & batas klaim).
