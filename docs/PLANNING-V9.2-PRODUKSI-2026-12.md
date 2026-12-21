# Perencanaan Produk V9.2 — KWT Srikandi Buana
### Dokumen induk produksi · Desember 2026 · (SSOT — sumber kebenaran tunggal)

> **Catatan rekonstruksi (2026-12-16).** Berkas ini dibuat ulang setelah dokumen
> sebelumnya (1.433 baris) terhapus dari pohon kerja. Empat bagian arsitektur
> (Analisis Produk, Arsitektur V9.2, Peran & Perizinan, Tata Kelola) dipulihkan
> **apa adanya** dari salinan yang tersimpan. Bagian lanjutan (Status Terkini,
> NEXT 100 STEPS, Paradigma Baru, Bab 28, Lampiran) direkonstruksi dari catatan
> kerja dan **diperbarui dengan capaian nyata** sampai rilis #231.
> Referensi silang `(§28)` pada berkas lain menunjuk ke bagian **Bab 28** di
> dokumen ini (keputusan kebijakan yang masih tertunda).

---

## STATUS TERKINI (diperbarui 2026-12-30)

**Sisi produksi.**
- **V9.1 selesai penuh** — 331 proses, 213 fitur, 130 area kerja; 741 laporan QA berisi 1.017 temuan → 1.002 selesai, 15 PR/merge, GPT-5.5-PRO memverifikasi 40/40 layar.
- **V9.2 live di produksi** — Supabase `oscfapuuaeddqslahfme` s/d migrasi **0100 (103/103 berkas tercatat di ledger = 104 entri, 104 tabel v9)**; Vercel auto-deploy tiap merge `main` (terakhir `dpl_sjCLLDQh…` READY+PROMOTED, commit `2dbe7e58`).
- Rantai rilis selesai: **#224** workflow & approval, **#225** rilis & rollback, **#226** dashboard layout, **#227** impor mutasi bank + rekonsiliasi bank, **#228** Rincian Faktur (sub-ledger piutang/utang), **#230** pengembalian dana / pembalikan penerimaan / sengketa POS, **#231** posting jurnal penjualan POS otomatis, **#232** jurnal penutup tahunan + pengesahan laporan formal.
- Repo `srikandi-buana/srikandibuana` publik; branch kerja `arena/e48c5443-srikandibuana`; kualitas dijaga `tsc --noEmit` 0 + `npm run build` 0 + `test:core-shell-contract` (18 skrip verify) + uji domain per fitur + `test-fresh-install` (103 berkas migrasi).

**Capaian modul Keuangan (lengkap hingga rilis #231).**
- Jurnal native: draft → submitted → approved → posted; **pemisahan tugas dijaga database** (penyetuju ≠ pembuat); jurnal posted permanen (koreksi via jurnal pembalik).
- Register kas/bank/e-wallet, workflow persetujuan, penguncian periode (tutup-buka per periode), perencanaan anggaran + realisasi, alokasi iuran anggota, sub-ledger faktur + termin jatuh tempo + umur tagihan, impor mutasi bank + rekonsiliasi, register kuitansi POS (BYR-) + pengembalian dana (RET-) + pembalikan penerimaan + sengketa (SGK-), dan **posting jurnal penjualan POS otomatis setelah pembayaran disahkan** (jurnal debit register kas/bank, kredit Pendapatan Penjualan Produk 4-1000, sebesar kuitansi persis; pengesah ≠ penerima uang).
- Bagan akun 29 akun siap pakai (aset, kewajiban, ekuitas, pendapatan, beban) + jurnal umum kas/bank/iuran.

**Capaian rilis #232 — jurnal penutup tahunan & pengesahan laporan formal (2026-12-30).**
- Jurnal penutup `TUTUP-YYYY` (tanggal 31-Des, satu per tahun buku) menutup pendapatan (Dr) & beban (Cr) ke ekuitas **3-1100 Saldo Dana Operasional**; lahir sebagai draf → disetujui penyetuju berbeda dari pembuat → diposting = pengesahan laporan keuangan tahunan (terpisah dari penguncian periode). Koreksi hanya via jurnal pembalik (guard 0100 + indeks unik per tahun).
- **Perbaikan bug pra-ada ikut dirilis**: rantai CTE "insert jurnal → update totals dalam satu statement" tidak pernah bekerja (snapshot Postgres; CTE modifikasi data tidak saling melihat) — `createFinanceJournalDraft` & `createFinanceReversalJournal` berakhir bertotal 0 tanpa audit. Diperbaiki via trigger `finance_journal_lines_totals_sync` (0100) yang memelihara total_debit/total_credit induk, plus baca ulang CTE yang terlihat. Regresi tercakup `test:finance-year-end-closing`.
- Uji `test:finance-year-end-closing` 4 bagian: lib murni, skema 0100, aksi nyata (draf lengkap 5 baris, setahun sekali, ditolak: jurnal-pending/kosong/ekuitas-hilang/periode-terkunci), guard + audit + ledger.

**Capaian rilis #233 — paritas migrasi produksi (2026-12-30).**
- Backfill ledger produksi: 9 migrasi era 0057–0070 dibukukan (`0057–0059`, `0065–0070`) setelah audit objek per objek — 0058/0065/0066/0067/0068/0069 ternyata sudah diterapkan (tapi tak tercatat), 0059 efeknya termaktub oleh 0069 (unifikasi forum menjatuhkan `v9.member_community_*`), 0057 sudah berlaku, dan **0070 benar-benar dijalankan** (fungsi `v9.richtext_from_plain` + konversi konten ke HTML). 10 nama era CLI ditemukan; 9 dinormalkan dengan akhiran `.sql` (0054, 0055, 0056_website_page_cms, 0076–0081), sisanya `0082_mobile_push_tokens` sengaja dibiarkan apa adanya sebagai entri yatim piatu terdokumentasi.
- **Perbaikan bug laten `0070_wysiwyg_richtext.sql`**: `to_jsonb(NULL)` strict → `jsonb_set` strict → `setting_value` NULL (menabrak NOT NULL) saat kunci `profileContent`/`hero` tidak ada pada baris `public_site` produksi. Dibungkus `COALESCE(..., 'null'::jsonb)` — semantik identik (kunci absen tetap tak disentuh).
- Status paritas: **103/103 berkas migrasi = tercatat di ledger produksi (104 entri)**; satu-satunya sisa = entri yatim piatu `0082_mobile_push_tokens` (berkasnya hilang dari repo sejak era fixture; tabel `v9.mobile_push_tokens` masih ada di produksi, tak dirujuk kode aplikasi mana pun — dibiarkan, didokumentasikan).

**Capaian rilis #235 — anggaran disahkan, komitmen belanja, & dimensi program/sumber dana jurnal (2026-12-30).**
- **Komitmen belanja per baris anggaran** (`v9.finance_budget_commitments`, referensi `KMT-YYYY-NNNNNN`): pengikatan dana dengan ketersediaan `plafon − realisasi terposting − komitmen terbuka` dijaga trigger `check_finance_budget_commitment_availability`; siklus **ikat → selesaikan (dengan jurnal terposting yang menautkan anggaran sama) → bebaskan (dengan alasan tercatat)**; isi immutable, tanpa DELETE (audit), tutup anggaran ditolak selama masih ada komitmen terbuka (perpanjangan guard 0026).
- **Riwayat revisi anggaran** (`v9.finance_budget_revisions`): setiap perubahan header & rincian (dibuat/diubah/diajukan/disetujui/ditolak/ditutup) tercatat otomatis oleh trigger dengan snapshot jsonb — melengkapi persetujuan formal yang sudah ada (0025/0026).
- **Dimensi program/sumber dana pada jurnal**: `finance_journals.program_id` (FK komposit → `field_programs`) + `funding_source` (≤160 karakter) di composer jurnal (create/update/pembalik menyalin dimensi jurnal asal); jurnal hanya boleh menautkan anggaran berstatus **approved** (guard `validate_finance_journal_budget_link`, defense-in-depth di atas CTE `valid_budget`).
- UI: kolom **Komitmen & Tersedia** pada rincian anggaran, panel komitmen (ikat/selesaikan/bebaskan), riwayat perubahan per anggaran, tagging program & sumber dana pada composer jurnal. Uji `test:finance-budget-commitments` 5 bagian (skema, fixture, guard DB, aksi komitmen, guard tutup + revisi) — hijau bersama `test:finance-year-end-closing` (rantai uji diperbarui 0009+0101).

**Marker tersisa (belum terbuka).**
- pendingControls **Kontrol akuntansi** (1): alur lampiran bukti transaksi + persetujuan laporan formal (anggaran/komitmen/dimensi jurnal sudah dibuka pada rilis #235).
- Marker ComingSoon bidang non-keuangan: Biaya Operasional Kantor, Laporan Bulanan, Prakiraan Cuaca, ekspor spreadsheet, papan rekrutmen, Arsip Dokumen, Bantuan AI, obrolan grup, ulasan agribisnis, tutorial/video, dron & sensor lahan, dsb. (lihat lampiran).

---

## ANALISIS PRODUK SAAT INI

### A. Aplikasi Web

#### 🏛️ Profil Organisasi
*   **Detail:** Menampilkan identitas Srikandi Buana (skala produksi pascapanen, edukasi, kemitraan), alamat (RT 002/005 Muktiharjo Kidul), legalitas (Akta Yayasan No. 15/2025), serta galeri kegiatan.
*   **Objek:** `organizations`, `organization_profiles`, `organization_documents`, `organization_gallery`.

#### 📱 Aplikasi Anggota (Member Area)
*   **Beranda & Agenda:** Ringkasan profil, iuran, training, dan rencana kerja pribadi.
*   **Absensi Presensi:** Rekap kehadiran kegiatan (PresensiEvent, PresensiRecord).
*   **Kegiatan & Rencana Kerja:** Lihat + aksi pada rencana kerja pribadi.
*   **Pusat Pelatihan:** Materi pelatihan dan sertifikat digital.

#### 💼 Bidang Usaha
*   **Dasbor:** Total produk, pelanggan, pesanan (POS & Manual), pendapatan.
*   **Stok & Persediaan:** Master produk, kategori, gudang, dan stok.
*   **Pesanan & Pembayaran:** OrderItems, PaymentReceipts, SalesInvoices, Refunds.
*   **Pelanggan:** Master Customer.

#### 🌾 Bidang Tani
*   **Data Lahan:** Master lahan/kebun.
*   **Tanam & Panen:** CropCycles, PlantingRecords, HarvestRecords, dan Logging.
*   **Cuaca & IoT:** WeatherLogs dan SensorReadings (integrasi masa depan).
*   **Rencana Tanam:** Mapping waktu tanam.

#### 🐟 Bidang Perikanan
*   **Budidaya:** Kolam, siklus ikan, tebar benih.
*   **Kualitas Air & Pakan:** WaterQualityLogs, FeedingLogs.
*   **Panen Ikan:** FishHarvests.

#### 🐔 Bidang Peternakan
*   **Kandang & Hewan:** LivestockUnits, HealthLogs, FeedingLogs.
*   **Produksi:** EggCollections, MortalityRecords.

#### 📦 Bidang Distribusi
*   **Pengiriman:** Shipments, ShipmentItems.
*   **SOP Logistik:** Prosedur pengemasan & pengantaran.

#### 🎓 Bidang Pelatihan
*   **Kursus:** CourseModules, Lessons, Quiz, Attendance.
*   **Kelas & Sertifikat:** TrainingClasses, TrainingCertificates (PDF).

#### 💻 Bidang AI & IT
*   **Brainstorming:** UserResearchRequests.
*   **Dukungan IT:** Laporan kerusakan & antivirus (ITSupportTicket).

#### 📝 Bidang Publikasi
*   **Konten:** PressReleases, BlogPosts, Infographics.
*   **Penulis:** BlogAuthorProfiles.

#### 🎨 Bidang Kreatif
*   **Portofolio:** CreativeProjects.
*   **Aset Digital:** MediaAssets, BannerTemplates.

#### 💰 Bidang Keuangan
*   **Transaksi:** Jurnal Umum (Kas/Bank/Iuran), Kasbon, Pembayaran Vendor.
*   **Pajak & Anggaran:** TaxReports, BudgetPlans.
*   **Audit:** AuditTrail (Notifikasi ke Super Admin).

#### 🤵 Sekretariat
*   **Arsip Digital:** Sertifikat Legalitas, Dokumen Legalitas, Data Pemilik Rekening.
*   **Keanggotaan:** MemberRoles, MemberLocations, MemberCertifications, Export CSV.
*   **Mitra & Vendor:** VendorContracts, PermitApplications.

#### 🛡️ Admin Area
*   **Manajemen Pengguna:** Master User, Block/Unblock, Detail Profil.
*   **Master Data:** FieldOptions (Dropdown Global).
*   **Audit Log:** Log Aktivitas Sistem.
*   **Laporan:** ReportTemplates, DataVisualization.

---

### 📱 B. Aplikasi Android

#### 📱 Aplikasi Mobile Member
*   **Fungsi:** Profil digital, absensi GPS, jadwal kegiatan, materi training, iuran.
*   **Teknologi:** React Native / Expo (Server push notifikasi, biometrik, offline sync).

#### 👑 Aplikasi Mobile Super Admin
*   **Fungsi:** Akses penuh (Manajemen User, Audit Log) secara mobile.

---

## ARSITEKTUR V9.2 YANG AKAN DIKERJAKAN

### 1. Backend & Database (Supabase)
Menggunakan PostgreSQL (Skema `v9`) dengan **175+ tabel** terstruktur:
*   **Identity & Auth:** `user_accounts`, `auth_sessions`, `role_assignments`.
*   **Transaction:** `business_orders`, `finance_cash_bank_journals`, `member_contributions`.
*   **Audit:** `audit_events` (untuk melacak setiap perubahan data penting).

### 2. Desain UI/UX (Modern & Profesional)
*   **Dashboard:** Sidebar kiri (Menu Lengkap), Header (Notifikasi & Profil), Main Area (Statistik Cards, Tabel Data, Grafik Interaktif).
*   **Tema:** Warna Bersih (Netral), Aksen Hijau Tosca & Biru Tua. Dark Mode Support.
*   **Komponen:** Tabel interaktif (Sortir & Filter), Form Wizard, Modal Konfirmasi, Toast Notifikasi.

### 3. Integrasi AI (Fitur Unggulan)
*   **AI Chatbot:** "Tanya Srikandi" (Menggunakan LLM API).
*   **Analitik Cerdas:** Prediksi Hasil Panen (Berdasarkan data historis), Deteksi Anomali Keuangan.
*   **OCR Dokumen:** Scan KTP/Akta untuk input otomatis.

### 4. Standar Keamanan (V9.2 Hardened)
*   **Role-Based Access Control (RBAC):** 9 Peran dengan Hak Akses ketat.
*   **Data Privacy:** Enkripsi data sensitif (No. HP, Alamat) di level database.
*   **Backup:** Backup otomatis harian ke Cloud Storage.

---

## SISTEM PERAN DAN PERIZINAN

Sistem menggunakan matriks peran baku dengan hak akses `can(...)` di frontend dan `requirePermission(...)` di backend.

| Peran | Hak Akses Utama |
| :--- | :--- |
| **Super Admin** | Akses penuh ke seluruh sistem & audit log. |
| **Platform Admin** | Manajemen platform & organisasi (tanpa akses sensitif finansial). |
| **Organization Admin** | Manajemen internal anggota, program, & operasional. |
| **Field Coordinator** | Koordinasi lapangan (Tani, Perikanan, Peternakan). |
| **Treasurer (Bendahara)** | Keuangan, laporan keuangan, & persetujuan anggaran. |
| **Secretary (Sekretaris)** | Dokumen legal, surat, & arsip digital. |
| **Member (Anggota)** | Akses area anggota, presensi, & profil pribadi. |
| **Government Viewer** | Akses baca-saja untuk laporan transparansi publik. |
| **NGO / Partner Viewer** | Akses baca-saja untuk kolaborasi & kemitraan. |

---

## TATA KELOLA YANG AMAN

1.  **Audit Trail:** Setiap transaksi keuangan dan perubahan data sensitif tercatat permanen dalam `audit_events`.
2.  **Validasi Input:** Sanitasi input ketat di frontend dan backend (Zod Validation).
3.  **Manajemen Error:** Penanganan error global dengan pesan yang ramah pengguna.
4.  **Verifikasi Dua Faktor:** Wajib untuk akun Super Admin dan Bendahara.

---

## NEXT 100 STEPS (rekonstruksi + status nyata)

> Struktur gelombang kerja V9.2. Gelombang yang sudah tuntas ditandai ✓
> beserta rilisnya; antrian berikutnya adalah urutan prioritas yang benar.

### Gelombang A — Fondasi (TUNAS) ✓ selesai
1. ✓ Skema `v9` + tabel inti identitas & membership (0001–0008).
2. ✓ Profil organisasi, galeri, dokumen legal.
3. ✓ Area anggota: beranda, agenda, presensi, kegiatan, pelatihan.
4. ✓ Struktur bidang (usaha, tani, perikanan, peternakan, distribusi, pelatihan, AI/IT, publikasi, kreatif).
5. ✓ Admin area: master user, field options, audit log, laporan.

### Gelombang B — Transaksi & Keuangan native (TUNAS) ✓ selesai
6. ✓ Jurnal kas/bank/iuran native + guard integritas (0017–0018).
7. ✓ Register kas/bank/e-wallet + guard (0019, 0023–0024).
8. ✓ Anggaran perencanaan & realisasi (0025–0026).
9. ✓ Alokasi iuran anggota (0027–0028).
10. ✓ Penguncian periode keuangan (0034).
11. ✓ Kuitansi pembayaran POS BYR- + idempotensi + guard konkurensi (0031–0033).

### Gelombang C — Operasional produksi (TUNAS) ✓ selesai
12. ✓ Pesanan POS + stok reservasi + fulfillment.
13. ✓ Master pelanggan, produk, kategori, gudang, stok.
14. ✓ Data lahan, siklus tanam, panen, cuaca (tani); kolam, kualitas air, pakan, panen (ikan); kandang, kesehatan, produksi (ternak).
15. ✓ Distribusi: shipment + SOP logistik.

### Gelombang D — Studio & tata kelola (TUNAS) ✓ selesai
16. ✓ Website Studio, Field Templates, Mobile Builder, Workflow Configurations (0093).
17. ✓ Rilis & rollback: release approvals + skema + smoke (0094, rilis #225).
18. ✓ Dashboard layout per peran (0095, rilis #226).

### Gelombang E — Keuangan lanjutan (TUNAS) ✓ selesai
19. ✓ Impor mutasi bank + rekonsiliasi bank (0096, rilis #227).
20. ✓ Rincian Faktur: sub-ledger piutang/utang + termin + umur tagihan (0097, rilis #228).
21. ✓ Pengembalian dana / pembalikan penerimaan / sengketa POS (0098, rilis #230).
22. ✓ Posting jurnal penjualan POS otomatis setelah pembayaran disahkan (0099, rilis #231).

### Gelombang F — Kontrol akuntansi formal (ANTRIAN — prioritas berikutnya)
23. ✓ **Tutup buku per periode yang dilaporkan + laporan dikunci** — penutupan berjangkar pada LPJ yang disahkan (rentang tanggal persis sama, referensi TB-YYYY-NNNNNN); buku ditutup = laporan dikunci + jurnal rentang tertutup beku; buka kembali beralasan (0104, rilis #238). Perbaikan hak akses v9_app yang terlewat pada tabel 0101/0102 (0103).
24. ✓ **Jurnal penutup tahunan** — saldo pendapatan/beban ditutup ke ekuitas Saldo Dana Operasional (3-1100) via jurnal TUTUP-YYYY (source_type 'closing'), mengikuti alur persetujuan formal; setelah posting, periode terakhir ditutup untuk mengunci saldo awal periode baru (0100 + penguncian 0034).
25. ✓ **Anggaran yang disahkan** — persetujuan formal anggaran + riwayat perubahan + komitmen belanja (0101, rilis #235).
26. ✓ **Dimensi program/sumber dana pada jurnal** — tagging program & sumber dana (0101, rilis #235).
27. ✓ **Alur lampiran bukti transaksi** — unggah/tautan bukti pada tiap transaksi (0102, rilis #236).
28. ✓ **Persetujuan laporan keuangan formal** — tanda tangan pengesahan laporan; kursi penandatangan dikonfigurasi pengurus (maks 3), angka laporan dibekukan (snapshot LPJ-YYYY-NNNNNN), Sah setelah seluruh kursi menandatangani, dapat dibatalkan beralasan (lihat Bab 28) (0102, rilis #236).

### Gelombang G — Pelaporan & transparansi
29. ✓ Laporan Bulanan otomatis (Neraca, Laba Rugi, Arus Kas) dari jurnal posted — halaman `/app/keuangan/laporan-bulanan` (pilih bulan + navigasi bulan), perhitungan di `src/lib/finance-monthly-reports.ts` (Neraca seimbang dengan baris "saldo laba belum ditutup", Arus Kas metode langsung atas register kas/bank/e-wallet) (rilis #239).
30. ✓ Ekspor spreadsheet (XLSX/CSV) untuk semua tabel laporan — penulis XLSX minimal tanpa dependensi (`src/lib/xlsx.ts`, ZIP STORED+CRC32, teks literal anti formula-injection) + CSV aman (`src/lib/report-export.ts`); rute `/ekspor` pada Laporan Bulanan (Neraca+Laba Rugi+Arus Kas), Laporan periode, Neraca Saldo, dan Buku Besar (rilis #240).
31. ✓ Laporan transparansi publik (Government Viewer) yang aman — halaman `/transparansi` (fitur `transparencyReport`) menampilkan HANYA laporan berstatus `ratified` (maks 24) dengan angka snapshot beku + tabel per akun, penandatangan sebagai `role_label` + tanggal saja (TANPA nama/PII/transaksi), plus info tutup buku (TB-`closed`/`reopened`); tanpa migrasi baru (baca 0102/0104).
32. ✓ Ringkasan anggaran vs realisasi per program — halaman `/app/keuangan/anggaran/ringkasan` (filter tahun buku): plafon budget disahkan/ditutup per program (pemetaan `field_budget_line_programs`) vs realisasi jurnal posted terhubung baris anggaran + komitmen terbuka + sisa plafon + % realisasi, baris "tanpa program", realisasi non-anggaran (jurnal bertag program tanpa tautan anggaran) sebagai informasi.

### Gelombang H — Produktivitas kantor
33. ✓ Biaya Operasional Kantor (register beban operasional) — `/app/keuangan/biaya-kantor` (filter bulan + kategori): register biaya rutin kantor (utilitas/ATK/sewa/transport/konsumsi/pemeliharaan/komunikasi/lainnya, referensi `BOK-YYYY-NNNNNN`) dengan siklus draf → dibukukan (jurnal `office_cost` draft: Dr akun beban / Cr kas-bank-e-wallet, mengikuti alur persetujuan 2 orang) / dibatalkan beralasan; immutability tanpa DELETE, guard akun beban-aktif & aset-aktif (0105).
34. ✓ Arsip Dokumen terpusat (indeks + pencarian).
35. ✓ Surat & disposisi sekretariat lanjutan.
36. ✓ Prakiraan Cuaca (integrasi data eksternal).
37. ✓ Papan rekrutmen anggota baru.

### Gelombang I — Interaksi & komunitas
38. 🟢 Obrolan grup per bidang.
39. 🟢 Ulasan agribisnis publik (moderasi).
40. 🟢 Tutorial & video pembelajaran.
41. 🟢 Notifikasi push web + mobile yang konsisten.

### Gelombang J — Kecerdasan (AI)
42. 🟢 "Tanya Srikandi" chatbot (LLM API).
43. 🟢 Analitik cerdas: prediksi hasil panen, deteksi anomali keuangan.
44. 🟢 OCR dokumen (KTP/Akta) untuk input otomatis.
45. 🟢 Bantuan AI untuk penyusunan laporan.

### Gelombang K — Mobile (React Native / Expo)
46. 🟢 Mobile Member: profil digital, absensi GPS, jadwal, materi belajar, iuran.
47. 🟢 Mobile Super Admin: manajemen pengguna & audit log.
48. 🟢 Push notifikasi server, biometrik, offline sync.

### Gelombang L — Integrasi lapangan
49. 🟢 Sensor IoT kolam & lahan (SensorReadings realtime).
50. 🟢 Drone & citra lahan (pemetaan).
51. 🟢 Integrasi pembayaran digital (QRIS/VA — kanal + verifikasi klaim terhadap mutasi nyata).

### Gelombang M — Kesiapan investasi & monetisasi (lihat Paradigma Baru)
52. 🟢 Model langganan (tier: Dasar/Pro/Lembaga) + paywall modul premium — tanpa gateway; keputusan langganan manual super admin + audit; operasi inti tidak pernah dikunci.
53. 🟢 Onboarding mandiri organisasi baru (self-serve) — pengajuan publik + keputusan super admin + provision lengkap (unit, bidang, admin, langganan Dasar); kunci bidang kini unik per organisasi.
54. ⬜ Halaman harga & landing komersial.
55. ⬜ Metering pemakaian (pengguna, transaksi, penyimpanan).
56. ⬜ Laporan kesehatan bisnis internal (MRR, churn, biaya infra).

*(Urutan 57–100 mengikuti pola yang sama: tiap fitur = migrasi + aksi bergerbang izin + UI + uji otomatis + ritual rilis — lihat "Cara Kerja Rilis" di bawah.)*

---

## PARADIGMA BARU: EVALUASI PRODUK & POTENSI INVESTASI

### A. Evaluasi produk (posisi Desember 2026)
*   **Kekuatan:** satu aplikasi menutup siklus penuh KWT — dari lahan/kolam/kandang sampai POS, kas/bank, faktur, sampai laporan; keuangan berbasis jurnal dengan tata kelola setara aplikasi akuntansi (pemisahan tugas, permanensi posting, penguncian periode, audit trail).
*   **Bukti:** 102 tabel produksi, 1.017 temuan QA diselesaikan sampai 15 tersisa, uji otomatis per domain, deploy berulang tanpa drama.
*   **Kesenjangan:** kontrol akuntansi formal (Gelombang F), laporan otomatis (G), dan jalur mobile (K) belum selesai — ini penentu kesiapan dijual.

### B. Potensi investasi
*   **Pasar:** ribuan KWT/UMP/lembaga sosial di Indonesia masih memakai buku manual + spreadsheet; kebutuhan pelaporan ke donor/pemerintah mendorong adopsi.
*   **Moat:** data operasional + keuangan terintegrasi (sulit ditinggalkan), template bidang yang bisa dikonfigurasi (0093), jejak audit yang dipercaya.
*   **Risiko:** biaya edukasi pengguna; kesiapan mobile; keputusan kebijakan tertunda (Bab 28).

### C. KUNCI NASIB: Profitabilitas, Investasi, Monetisasi
1.  **Profitabilitas (bagi pengguna KWT).** Aplikasi harus menaikkan laba KWT: POS + stok + kasbon + HPP (beban 5-1000) membuat laba usaha terukur nyata; laporan otomatis menghemat waktu bendahara. Ukuran: laba kotor per bidang naik, waktu tutup buku turun.
2.  **Investasi (bagi pembeli/pemodal).** Dokumen ini + jejak QA + arsitektur beruji adalah paket due-diligence; struktur RBAC 9 peran dan audit trail = syarat lembaga.
3.  **Monetisasi (jalur pendapatan platform).** Langganan bertingkat (Dasar untuk KWT kecil, Pro untuk multi-bidang, Lembaga untuk donor/pemerintah), modul premium (AI, integrasi bank, mobile), dan layanan onboarding/pelatihan. Prasyarat: Gelombang F+G tuntas agar nilai langganan terbukti.

### D. QUESTIONS OPEN → TRUTH (yang sudah berubah menjadi fakta)
| Dulu (pertanyaan terbuka) | Kini (kebenaran terpasang) |
| :--- | :--- |
| Struktur keuangan seperti apa? | Jurnal native beruji + COA 29 akun siap pakai; koreksi hanya via jurnal pembalik. |
| Apakah role cukup untuk tata kelola? | 9 peran dimatrikskan + hak akses `can(...)` + gerbang izin server action. |
| Bagaimana mencegah kecurangan? | Pemisahan tugas dijaga database, audit permanen, penguncian periode. |
| POS bisa langsung masuk laporan? | Ya — kuitansi BYR- terpisah dari jurnal; setelah pembayaran disahkan, jurnal penjualan terposting otomatis. |
| Bagaimana penanganan uang kembali? | Register RET- (pengembalian dana) + pembalikan penerimaan + sengketa SGK-. |

---

## BAB 28 — KEPUTUSAN KEBIJAKAN (§28) — DITETAPKAN 30 NOVEMBER 2026

Referensi `(§28)` pada berkas lain menunjuk ke bagian ini. Keempat keputusan
**DITETAPKAN 30 November 2026** (keputusan organisasi; contoh siap pakai pada
lembar kesepakatan diadopsi apa adanya) — nilai final tercatat di
`docs/KEPUTUSAN-KEBIJAKAN-BAB-28.md` dan diinput ke aplikasi lewat
`src/config/kebijakan-bab28.ts` (sumber kebenaran tunggal):

1.  **Kebijakan pajak** — **bukan PKP, tidak memungut PPN**; PPh Final UMKM 0,5%
    dari omzet bruto (bila badan usaha terdaftar) dibayar dari kas organisasi dan
    dicatat sebagai beban. Akun Utang Pajak (2-1200) aktif bila ada kewajiban
    setor; TaxReports (Gelombang M) mengikuti keputusan ini.
2.  **Besaran iuran anggota** — **Rp 25.000 / anggota / bulan, jatuh tempo
    tanggal 10**; tunggakan dicatat sebagai piutang anggota tanpa denda otomatis;
    iuran kegiatan terpisah. Konfigurasi member_contributions (Gelombang M)
    mengikuti keputusan ini.
3.  **Pengesahan laporan keuangan formal** — LPJ bulanan: **Ketua + Bendahara**;
    laporan tahunan (RAT): **Ketua + Bendahara + Pembina**; laporan donor
    terpisah mengikuti format donor. Pengurus memilih akun penggunanya di Kontrol
    Akuntansi (`v9.finance_report_signers`).
4.  **Kebijakan HPP** — **rata-rata bergerak (moving average)**. Modul persediaan
    (Gelombang M) wajib mengimplementasikan metode ini.

Perubahan kebijakan hanya lewat keputusan organisasi baru yang dicatat di
`docs/KEPUTUSAN-KEBIJAKAN-BAB-28.md`, lalu disinkronkan ke
`src/config/kebijakan-bab28.ts`.

---

## CARA KERJA RILIS (dipakai setiap fitur)

1.  **Pemetaan** — baca sumber fakta (migrasi lama, aksi terkait, komponen pola).
2.  **Rancang** — migrasi baru (tabel + guard trigger + grants + ledger `schema_migrations`), lib murni, server action bergerbang izin + audit, UI `sb-*` mobile-first, uji otomatis (lib + skema + aksi nyata PGlite + guard/audit/ledger).
3.  **QA wajib** — `tsc` 0, `build` 0, `test:core-shell-contract`, uji domain baru+regresi, `test-fresh-install`, sapuan istilah terlarang.
4.  **Ritual git** — `fetch` + `reset --mixed origin/main` + `add` eksplisit (cek diff ter-cache tiap berkas, jangan bawa drift sesi paralel) + commit + push + PR + `gh pr merge --merge` (perintah terpisah) + verifikasi `gh pr view --json state,mergedAt,mergeCommit`.
5.  **Produksi** — jalankan migrasi via Supabase (`execute_query`, pecah per bagian), audit hasil (kolom/grants/indeks/trigger/ledger/tabel_v9), verifikasi deploy Vercel `READY+PROMOTED`.

---

## LAMPIRAN — PETA MIGRASI & RUJUKAN TEKNIS

*   **Migrasi:** `db/migrations/0001…0099` (102 berkas; `test-fresh-install.mjs` membuktikan instalasi kosong lengkap).
*   **Pilar Keuangan:** `0017` jurnal core + guard status, `0018` draft-kosong wajib, `0019` register kas/bank, `0025–0026` anggaran, `0034` penguncian periode, `0093` workflow configurations, `0096` mutasi bank, `0097` faktur, `0098` pengembalian/sengketa, `0099` posting otomatis POS.
*   **Kunci menjaga keamanan data:** gunakan `requirePermission` di server action, `AuditTrail` untuk mutasi data, dan `FieldOptions` untuk dropdown global.
*   **Standar QA:** uji tiap fitur = lib murni + skema + aksi nyata (shim `getV9Sql`/`requireIdentity`/`redirect`) + guard trigger + audit + ledger utuh.
*   **Dokumen pendamping:** `docs/KEPUTUSAN-KEBIJAKAN-BAB-28.md`, `docs/ARSITEKTUR-KOMUNITAS.md`, `docs/MATRIKS-ROLE-WORKFLOW-FINAL-V1.md`, `docs/DEPLOY-SUPABASE-VERCEL.md`, `docs/V9_OPERATIONALIZATION.md`.
