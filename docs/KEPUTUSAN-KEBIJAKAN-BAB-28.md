# Keputusan Kebijakan Bab 28 — DITETAPKAN 30 November 2026

> **Status: ✔ TETAP — ditetapkan 30 November 2026** (keputusan organisasi; contoh
> siap pakai pada lembar kesepakatan diadopsi apa adanya). Nilai di bawah adalah
> kebijakan yang **berlaku** dan sudah diinput ke aplikasi — sumber kebenaran kode:
> `src/config/kebijakan-bab28.ts` (catatan bagan akun, halaman iuran/laporan/
> pengaturan, FAQ & profil publik membaca dari sana). Tanda tangan rapat formal
> dapat menyusul di tabel paling bawah.
>
> **Perubahan kebijakan** hanya lewat keputusan organisasi baru yang dicatat di
> dokumen ini, lalu disinkronkan ke `src/config/kebijakan-bab28.ts`. Rujukan:
> `(§28)` di `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`.

## Ringkasan keputusan

| No | Butir | Keputusan yang berlaku |
| :--- | :--- | :--- |
| 1 | Pajak | Bukan PKP — tidak memungut PPN; PPh Final UMKM 0,5% (bila badan usaha terdaftar) dibayar dari kas organisasi, dicatat sebagai beban |
| 2 | Iuran anggota | Rp 25.000 / anggota / bulan, jatuh tempo tanggal 10; tunggakan = piutang anggota, tanpa denda otomatis; iuran kegiatan terpisah |
| 3 | Pengesahan laporan | LPJ bulanan: Ketua + Bendahara; laporan tahunan (RAT): Ketua + Bendahara + Pembina; laporan donor terpisah |
| 4 | HPP | Rata-rata bergerak (moving average) |

---

## 1. Kebijakan pajak

**Keputusan yang berlaku:**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Status PKP / non-PKP | **Bukan PKP — tidak memungut PPN** | 30 November 2026 | Keputusan organisasi (sesi kerja) |
| Tarif & dasar pemungutan | **PPh Final UMKM 0,5% dari omzet bruto** (bila badan usaha terdaftar) — dibayar dari kas organisasi, dicatat sebagai beban, tidak dipotong dari penjualan harian | 30 November 2026 | Keputusan organisasi (sesi kerja) |

- Akun **2-1200 Utang Pajak** dipakai hanya sebagai penampung antara saat masa
  pajak berjalan sampai setor (bila ada kewajiban setor).
- Laporan pajak (TaxReports, Gelombang M) mengikuti keputusan ini.
- *Catatan:* keputusan ini praktik umum UMKM; untuk kepastian hukum dapat
  dikonfirmasikan ke konsultan pajak/KPP setempat tanpa mengubah nilai di atas.

**Status butir:** [x] ✔ TETAP (30 November 2026)

---

## 2. Besaran iuran anggota

**Keputusan yang berlaku:**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Nominal iuran wajib | **Rp 25.000 / anggota / bulan** | 1 Desember 2026 | Keputusan organisasi (sesi kerja) |
| Jatuh tempo | **tanggal 10** setiap bulan | 1 Desember 2026 | Keputusan organisasi (sesi kerja) |
| Perlakuan tunggakan/denda | **Tunggakan dicatat sebagai piutang anggota; tanpa denda otomatis** (denda hanya bila rapat memutuskan lain) | 1 Desember 2026 | Keputusan organisasi (sesi kerja) |

- Iuran kegiatan/program (arisan, tabungan benih, dll.) **terpisah** — nominalnya
  ditetapkan per kegiatan lewat rapat, bukan bagian dari iuran wajib.
- Seluruh penerimaan iuran dicatat ke akun **4-1200 Kontribusi Anggota** lalu
  dialokasikan per anggota (menu `/app/keuangan/iuran`).
- Konfigurasi member_contributions (penagihan otomatis, Gelombang M) mengikuti
  keputusan ini.

**Status butir:** [x] ✔ TETAP (30 November 2026)

---

## 3. Pengesahan laporan keuangan formal

**Keputusan yang berlaku:**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Penandatangan LPJ bulanan | **Ketua + Bendahara** (dua tanda tangan) | 30 November 2026 | Keputusan organisasi (sesi kerja) |
| Penandatangan laporan tahunan | **Ketua + Bendahara + Pembina** (tiga tanda tangan, pada RAT) | 30 November 2026 | Keputusan organisasi (sesi kerja) |
| Format/lampiran wajib | **LPJ bulanan + laporan tahunan (RAT)**; laporan untuk donor diterbitkan terpisah mengikuti format donor — tidak menggantikan LPJ internal | 30 November 2026 | Keputusan organisasi (sesi kerja) |

- Buku periode **tidak boleh ditutup** sebelum LPJ dengan rentang tanggal yang
  sama disahkan (sudah dijaga sistem).
- Pemilihan **akun pengguna** penandatangan tetap dilakukan pengurus di
  **Kontrol Akuntansi** (`v9.finance_report_signers`) — kebijakan ini menetapkan
  *perannya*, sistem mencatat *orangnya*.

**Status butir:** [x] ✔ TETAP (30 November 2026)

---

## 4. Kebijakan HPP (harga pokok penjualan)

**Keputusan yang berlaku:**

| Butir | Kesepakatan | Berlaku mulai | Disetujui |
| :--- | :--- | :--- | :--- |
| Metode HPP | **Rata-rata bergerak (moving average)** | 30 November 2026 | Keputusan organisasi (sesi kerja) |

- Aturan: harga pokok per unit = (nilai persediaan sebelum + nilai pembelian) ÷
  (jumlah unit sebelum + jumlah unit masuk); setiap penjualan memakai harga
  rata-rata terakhir saat itu. Perubahan harga pembelian **tidak mengubah** harga
  pokok penjualan yang sudah terjadi.
- *Catatan jujur:* modul persediaan bernilai HPP belum dibangun (Gelombang M).
  Keputusan ini **mengunci metode** yang wajib diimplementasikan saat modul
  dibangun — tanpa beralih ke FIFO tanpa keputusan organisasi baru.

**Status butir:** [x] ✔ TETAP (30 November 2026)

---

## Tanda tangan kesepakatan

Ditetapkan melalui keputusan organisasi pada sesi kerja **30 November 2026**
(contoh siap pakai diadopsi apa adanya). Tanda tangan rapat pengurus dapat
menyusul:

| Peran | Nama | Tanda tangan | Tanggal |
| :--- | :--- | :--- | :--- |
| Ketua | | | |
| Bendahara | | | |
| Pembina/Penasihat | | | |
