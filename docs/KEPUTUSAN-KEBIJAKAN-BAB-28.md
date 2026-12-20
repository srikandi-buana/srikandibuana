# Keputusan Kebijakan Bab 28 — Lembar Kesepakatan (DRAF KERJA)

> **Status: DRAF — BELUM ditetapkan.** Contoh di bawah *belum mengikat*. Angka final
> diisi pada kolom **"Hasil kesepakatan"** setelah rapat pengurus, lalu status tiap
> butir diubah menjadi **✔ TETAP** dan nilai diinput ke aplikasi (buka kunci fitur
> Gelombang M). Rujukan: `(§28)` di `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`.

## Cara memakai lembar ini

1. Keempat butir cukup dibahas dalam **satu rapat pengurus** (± 30 menit).
2. Tiap butir menyediakan **"Contoh siap pakai"** (opsi paling sederhana) dan
   **"Alternatif"**. Pilih salah satu, atau ubah angkanya sesuai kesepakatan.
3. Tulis hasil di kolom **"Hasil kesepakatan (diisi saat rapat)"** — angka persis,
   tanggal berlaku, dan pihak yang menyetujui.
4. Tandai **✔ TETAP** di bawah butir yang sudah disepakati. Setelah itu nilai
   diinput ke aplikasi sesuai petunjuk **"Ke mana diinput"**.

---

## 1. Kebijakan pajak

**Pertanyaan:** apakah KWT dikenai PPN / pajak final, dan siapa yang memungut?

**Konteks:** KWT Srikandi Buana berskala UMKM. Selama bukan Pengusaha Kena Pajak
(PKP) — umumnya omzet di bawah ± Rp 4,8 miliar/tahun — secara umum **tidak
memungut PPN**. Bila berbentuk badan usaha yang terdaftar, PPh Final UMKM 0,5%
dari omzet bruto (PP 55/2022) dibayar dari kas organisasi. *(Untuk kepastian
hukum, konfirmasikan ke konsultan pajak atau KPP setempat.)*

**Contoh siap pakai (paling mudah):**
- Status: **BUKAN PKP — tidak memungut PPN** pada setiap penjualan.
- PPh Final UMKM **0,5% dari omzet bruto** (bila badan usaha terdaftar) dibayar
  dari kas organisasi dan dicatat sebagai **Beban Pajak** — TIDAK dipotong dari
  penjualan harian kasir.
- Akun **2-1200 Utang Pajak** dipakai hanya sebagai penampung antara saat masa
  pajak berjalan sampai setor (bila nanti ada kewajiban setor).

**Alternatif:** menjadi PKP (memungut PPN, menerbitkan faktur pajak) — hanya bila
omzet mendekati ambang atau mitra/donor menuntut faktur pajak; pembukuannya jauh
lebih berat.

**Hasil kesepakatan (diisi saat rapat):**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Status PKP / non-PKP | | | |
| Tarif & dasar pemungutan | | | |

**Ke mana diinput di aplikasi:**
- Catatan status pajak → **dokumen ini** (rujukan audit internal).
- Akun **2-1200 Utang Pajak** (bagan akun 29 akun, sudah ada; aktifkan pemakaiannya).
- Laporan pajak (TaxReports) dibuka saat **Gelombang M** mengikuti keputusan ini.

**Status butir:** [ ] ✔ TETAP (tanggal: ............)

---

## 2. Besaran iuran anggota

**Pertanyaan:** berapa iuran wajib, kapan jatuh tempo, dan bagaimana dana dicatat?

**Contoh siap pakai:**
- Iuran wajib **Rp 25.000 / anggota / bulan**, dibayar paling lambat **tanggal 10**.
- Iuran kegiatan/program (arisan, tabungan benih, dll.) **terpisah** — nominalnya
  ditetapkan per kegiatan lewat rapat, bukan bagian dari iuran wajib.
- Tunggakan dicatat apa adanya sebagai **piutang anggota**; **tanpa denda otomatis**
  kecuali rapat memutuskan lain.
- Seluruh penerimaan iuran dicatat ke akun **4-1200 Kontribusi Anggota** (sudah ada),
  lalu dialokasikan per anggota.

**Alternatif:** iuran bertingkat (anggota biasa Rp 10.000 / pembina Rp 50.000),
atau iuran tahunan sekali bayar (contoh Rp 300.000/tahun).

**Hasil kesepakatan (diisi saat rapat):**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Nominal iuran wajib | Rp | | |
| Jatuh tempo | tanggal | | |
| Perlakuan tunggakan/denda | | | |

**Ke mana diinput di aplikasi:**
- Menu **Iuran & alokasi kontribusi** `/app/keuangan/iuran` (alokasi per anggota
  sudah dibangun — `v9.finance_member_contribution_allocations`, migrasi 0027).
- Nominal ditetapkan di rapat lalu menjadi acuan input penerimaan bulanan
  (akun 4-1200 Kontribusi Anggota).

**Status butir:** [ ] ✔ TETAP (tanggal: ............)

---

## 3. Pengesahan laporan keuangan formal

**Pertanyaan:** siapa penandatangan dan format pengesahannya?

**Contoh siap pakai:**
- **Laporan bulanan (LPJ)** disahkan **dua tanda tangan: Ketua + Bendahara**.
- **Laporan tahunan (RAT)** disahkan **tiga tanda tangan: Ketua + Bendahara + Pembina**.
- **Tanpa penandatangan donor** — bila ada laporan untuk donor, diterbitkan terpisah
  mengikuti format permintaan donor, tidak menggantikan LPJ internal.
- Buku periode **tidak boleh ditutup** sebelum LPJ dengan rentang tanggal yang sama
  disahkan (sudah dijaga sistem — penguncian periode).

**Alternatif:** satu penandatangan (Ketua) untuk laporan internal + dua untuk
eksternal; atau menambah Sekretaris sebagai penandatangan ketiga.

**Hasil kesepakatan (diisi saat rapat):**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Penandatangan LPJ bulanan | | | |
| Penandatangan laporan tahunan | | | |
| Format/lampiran wajib | | | |

**Ke mana diinput di aplikasi:**
- **Pengaturan → penandatangan laporan** (`v9.finance_report_signers`: posisi +
  label peran + akun pengguna — sudah dibangun langkah 28).
- Pengesahan per laporan lewat menu laporan keuangan (ratifikasi LPJ), yang menjadi
  syarat penutupan buku.

**Status butir:** [ ] ✔ TETAP (tanggal: ............)

---

## 4. Kebijakan HPP (harga pokok penjualan)

**Pertanyaan:** metode **rata-rata bergerak** atau **FIFO**?

**Contoh siap pakai: RATA-RATA BERGERAK (moving average).**
- Alasan: paling sederhana untuk pembukuan KWT — harga pokok dihitung ulang setiap
  kali ada pembelian masuk; **tidak perlu melacak lot/batch** per pembelian.
- Aturan: harga pokok per unit = (nilai persediaan sebelum + nilai pembelian) ÷
  (jumlah unit sebelum + jumlah unit masuk); setiap penjualan memakai harga
  rata-rata terakhir saat itu.
- Perubahan harga pembelian **tidak mengubah** harga pokok penjualan yang sudah
  terjadi (konsisten & mudah diaudit).

**Alternatif: FIFO** — lebih akurat saat harga bergejolak tajam dan lebih teliti
untuk audit donor, tetapi wajib mencatat lot per pembelian (lebih repot).

**Catatan jujur:** modul persediaan bernilai HPP belum dibangun (bagian Gelombang M).
Keputusan ini **mengunci metode** yang akan diimplementasikan nanti.

**Hasil kesepakatan (diisi saat rapat):**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Metode HPP | rata-rata bergerak / FIFO | | |

**Ke mana diinput di aplikasi:**
- Konfigurasi metode persediaan produk (diinput saat Gelombang M dibangun,
  mengikuti keputusan ini). Sampai saat itu, tercatat di dokumen ini.

**Status butir:** [ ] ✔ TETAP (tanggal: ............)

---

## Proses menetapkan (ringkas)

1. Masukkan butir 1–4 ke agenda **rapat pengurus** — satu rapat cukup.
2. Tiap butir: pakai contoh siap pakai, ubah angkanya, atau pilih alternatif →
   tulis ke tabel "Hasil kesepakatan" (angka + tanggal berlaku + yang menyetujui).
3. Tandai ✔ TETAP pada butir yang sudah disepakati.
4. Simpan dokumen ini (atau sampaikan hasilnya) — nilai selanjutnya diinput ke
   aplikasi: akun pajak aktif, acuan iuran, penandatangan laporan, dan (saat
   Gelombang M) metode HPP dikunci sesuai kesepakatan.

**Tanda tangan kesepakatan (opsional tapi disarankan):**

| Peran | Nama | Tanda tangan | Tanggal |
| :--- | :--- | :--- | :--- |
| Ketua | | | |
| Bendahara | | | |
| Pembina/Penasihat | | | |
