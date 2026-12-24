# V10_DOMAIN_KEUANGAN.md — Domain D3: Keuangan

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D3 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#2 dari 12 domain** — risiko operasional & kepatuhan tertinggi (uang, LPJ/RAT, tutup buku, Bab 28). Setelah D1. Antrian: D1 → **D3** → D5 → D4 → D6 → D8 → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** Bab 28 (`src/config/kebijakan-bab28.ts`, final 30 Nov 2026) · ADR-003/009 · UX §2.6/§3/§4 (T4/T6/T13) · Foundations §1/§5 · bukti Fase 0 (20 tabel keuangan terverifikasi).

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Jurnal & buku besar (`finance_journals/lines/accounts`) | **RETAIN** | Inti akuntansi; guard integritas 0018/0023; jangan disentuh ulang |
| Kas & bank (`finance_cash_accounts`, `bank_statement_mutations`) | **RETAIN** | Register kas/bank aktif; pemicu keamanan 0033 |
| Periode & tutup buku (`finance_periods`, `finance_book_closings`, 0034/0100/0104) | **RETAIN** | Kunci periode = pertahanan integritas; LPJ bulanan + RAT (Bab 28) |
| Anggaran (`finance_budgets/lines/revisions/commitments`, 0025/0026/0101) | **RETAIN** | Dimensi komitmen berfungsi |
| Iuran/kontribusi anggota (`finance_contribution_allocations`, 0027/0028) | **RETAIN + REFACTOR** | Bab 28: Rp 25.000/anggota/bulan tempo tgl 10 — UI status lunas harus query-live |
| Invoice & termin (`finance_invoices/lines/terms`, 0097) | **RETAIN** | Terhubung pesanan usaha (D4) |
| Bukti & pengesahan laporan (`finance_journal_evidence`, `finance_report_ratifications/signatures/signers`, 0102) | **RETAIN** | Pemisahan tugas teruji |
| Biaya operasional kantor (`finance_office_costs`, 0105) | **RETAIN** | Berfungsi |
| Rekonsiliasi bank (`bank_reconciliation`, `/app/keuangan/rekon-kas-bank`, impor mutasi) | **RETAIN + REFACTOR** | Gerbang impor langganan `bank` (5 aksi); state konflik/antrean perlu standar §7 |
| Pembayaran pesanan → jurnal (0031–0033/0098/0099 posting) | **CONSOLIDATE** (dgn D4) | ADR-009: `payment_channels` menyatu ke alur `business_order_payments` |
| Laporan keuangan (neraca, buku besar, neraca saldo, LPJ; 4 rute `/api/ekspor/*`) | **RETAIN + REFACTOR** | Setiap angka = query + periode; ekspor tercatat |
| Angka dashboard keuangan | **REFACTOR** | Aturan #2 UX: tanpa angka statis; traceable per baris |

---

## 1. Scope & goal
- **Scope:** kas/bank, jurnal, anggaran, iuran anggota, invoice, tutup periode, LPJ/RAT, bukti & pengesahan laporan, rekonsiliasi, ekspor laporan.
- **Goal:** setiap rupiah punya jejak (sumber → jurnal → laporan); periode terkunci setelah tutup; laporan bulanan (LPJ) + tahunan (RAT) sesuai Bab 28; angka yang ditampilkan selalu dapat ditelusuri.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Anggota | lihat iuran/status miliknya, unduh kuitansi | `self` |
| Kasir (`cashier`) | catat kas masuk/keluar | `organization`/pos |
| Bendahara (`treasurer`) | jurnal, anggaran, tutup buku, LPJ, rekonsiliasi, invoice | `organization` |
| Ketua (`chair`) | persetujuan laporan/RAT, tanda tangan | `organization` |
| Field coordinator | anggaran bidang | `field:<bidang>` |
| Org admin | akses pengawasan | `organization` |
**Pemisahan tugas permanen:** pembuat jurnal ≠ penyetuju buku tutup; penerima klaim ≠ verifikator (D4); penandatangan laporan dicatat per orang (`finance_report_signers`).

## 3. Data (20 tabel kanonik — terverifikasi produksi)
`finance_accounts` (bagan akun) · `finance_journals` + `finance_journal_lines` + `finance_journal_evidence` · `finance_cash_accounts` · `finance_periods` · `finance_budgets` + `finance_budget_lines` + `finance_budget_revisions` + `finance_budget_commitments` · `finance_contribution_allocations` · `finance_invoices` + `finance_invoice_lines` + `finance_invoice_terms` · `finance_book_closings` · `finance_office_costs` · `finance_report_ratifications` + `finance_report_signatures` + `finance_report_signers` · `bank_statement_mutations`.
Terhubung lintas domain: `business_order_payments` (D4, posting 0099), `audit_events`. **Aturan:** tanpa DELETE/UPDATE nilai historis (guard 0018/0024); koreksi = jurnal koreksi; `occurred_at` untuk audit.

## 4. Workflow
1. **Kas harian:** transaksi (iuran/penjualan/pengeluaran) → register kas/bank → jurnal otomatis (pemicu 0023/0033 menjaga konsistensi) → buku besar.
2. **Iuran anggota (Bab 28):** kewajiban Rp 25.000/anggota/bulan, tempo **tgl 10**; alokasi `finance_contribution_allocations` (guard 0028); status lunas = query per anggota.
3. **Anggaran:** rencana → revisi → komitmen (0101 dimensi) → realisasi; guard 0026 mencegah komitmen lewat periode terkunci.
4. **Tutup periode:** cek kelengkapan → tutup bulan (`finance_book_closings`, 0104) → **LPJ bulanan**; tutup tahun (0100) → **RAT**; setelah terkunci, periode tolak mutasi baru (0034).
5. **Bukti & pengesahan:** unggah bukti (`finance_journal_evidence`) → laporan → pengesahan + tanda tangan (`report_ratifications/signatures/signers` — pembuat ≠ pengesah).
6. **Rekonsiliasi bank:** impor mutasi (gerbang langganan `bank`) → cocokkan dengan jurnal → selisih dilaporkan apa adanya (tanpa auto-match yang mengarang).
7. **Ekspor:** buku-besar, laporan-bulanan, laporan, neraca-saldo (4 rute `/api/ekspor/*`) — setiap ekspor tercatat.

## 5. UI & navigasi
`/app/keuangan/*` (15 halaman: kas, jurnal, buku-besar, neraca-saldo, laporan-bulanan, LPJ, tutup-buku, anggaran, invoice, rekon-kas-bank, biaya-kantor, bukti, …) · kontribusi anggota (`/app` area anggota + mobile `contributions`) · pintasan dari dashboard pengurus. **Aturan V9.2** dijaga. **REFACTOR:** setiap kartu angka memuat "sumber + periode" yang dapat diklik (aturan #2 UX); status iuran anggota = query live.

## 6. API & kontrak
4 rute ekspor `/api/ekspor/*` (buku-besar, laporan-bulanan, laporan, neraca-saldo) — format CSV/XLSX/PDF dilindungi (Foundations §2). `/api/mobile/contributions` (GET riwayat + status) — kontrak mundur. Operasi kas = server actions (`finance*.ts`, `bank-reconciliation.ts`) dengan `requireIdentity`.

## 7. Mobile
`contributions.tsx` (iuran: status, riwayat, kuitansi) — RETAIN; **REFACTOR Fase 5:** kontribusi kasir lapangan dengan **offline queue** (UX §7.10–11; aksi finansial tetap pessimistic + konfirmasi) → ✅ (2026-12-24) fondasi antrean Pass 1 (`docs/v10/D5_D3_OFFLINE_QUEUE.md`): `contribution_draft` = draft lokal yang TIDAK PERNAH dikirim otomatis (`AUTO_SEND_KINDS.contribution_draft=false`, teruji), konfirmasi pengguna saat daring; integrasi layar kasir mobile = Pass 2 (repo mobile).i).

## 8. State model & validation
Wajib 12 state; yang kritis: **conflict** (periode ditutup saat mengisi jurnal → tolak dengan alasan, jangan timpa), **validation** (nominal, akun, periode), **failed network** (aksi kasir = idempotent + retry aman; **tanpa optimistic** untuk uang — UX §7.6), **stale data** (laporan wajib menampilkan periode + waktu ekstraksi).

## 9. Error handling
Selisih rekonsiliasi dilaporkan apa adanya (bukan "dibersihkan"); penolakan guard periode/anggaran menyebut penyebabnya; ekspor gagal = pesan + retry tanpa file setengah jadi.

## 10. Audit & analytics
Setiap mutasi kas/jurnal = `audit_events` (`occurred_at`) + referensi sumber; tutup buku & pengesahan = audit tersendiri. Analytics: arus kas, realisasi anggaran, kesehatan finansial (menuju langkah 56) — **semua angka = query + periode**, draf AI (`laporan-ai`) tidak pernah menjadi keputusan.

## 11. Notification
Pengingat iuran (tempo tgl 10 — bersumber ke jatuh tempo nyata), notifikasi persetujuan laporan, peringatan periode akan ditutup. Setiap notifikasi = tautan ke objek + `occurred_at` (aturan #3 UX).

## 12. Integration
D4 (pembayaran pesanan → posting jurnal 0099; klaim QRIS/VA → `business_order_payments`), D1 (iuran per keanggotaan aktif), Bab 28 (`src/config/kebijakan-bab28.ts`: PPh Final UMKM 0,5% (2–1200), iuran 25rb tgl 10, LPJ bulanan + RAT, HPP rata-rata bergerak, **tanpa PPN**), ekspor PDF/CSV, email notifikasi.

## 13. Migration & data historis
Tidak ada migrasi baru untuk D3 sekarang. Perubahan akun/bagan akun = proposal terpisah. Data historis finansial = arsip abadi (tanpa DELETE). Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-finance-book-closing`, `test-finance-budget-commitments`, `test-finance-evidence-ratification`, `test-finance-invoices`, `test-finance-monthly-reports`, `test-finance-year-end-closing`, `test-bank-reconciliation`, `test-journey-member`, `check-finance.ts`. **Wajib ditambah:** uji angka LPJ/RAT terhadap query sumber (traceability aturan #2), uji conflict periode-tutup, uji offline/failed-network kasir (Fase 5), uji peran (kasir/bendahara/ketua). ✅ (2026-11-29) `verify-finance-guards` (`test:finance-guards`): trigger periode-tutup + jejak `finance_period.closed` + peran write≠approve. Sebagian ✅ (batch 3) `verify-public-traceability`: traceability LPJ/RAT — penutupan buku berjangkar laporan disahkan dengan rentang tanggal persis sama + angka beku publik dari ratifikasi. Sisa jujur: offline kasir (Fase 5).

## 15. Rollout & release
Domain paling sensitif → rilis kecil + smoke manual (1 transaksi kas → jurnal → laporan) + parity tool. Urutan migrasi→deploy→smoke (ADR-004). Tak ada perubahan produksi tanpa persetujuan eksplisit.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Angka laporan tak dapat ditelusuri (melanggar aturan #2) | tinggi | REFACTOR §5; uji traceability |
| Salah posting pembayaran pesanan ke jurnal (tumpang-tindih D4) | tinggi | CONSOLIDATE ADR-009 sebelum perluasan |
| Periode terkunci tapi mutasi lolos | tinggi | guard 0034/0026; uji conflict |
| Beban offline kasir lapangan hilang | sedang | offline queue Fase 5 |
| Perubahan Bab 28 mengubah perhitungan | sedang | config terpusat `kebijakan-bab28.ts` + uji regresi angka |

## 17. Acceptance criteria (D3 "selesai")
1. Setiap angka di halaman keuangan/dashboard dapat diklik ke sumber query + periode (uji traceability hijau).
2. LPJ bulanan & RAT terbukti diturunkan dari data periode terkait (bukan angka kirim-sendiri).
3. Tutup periode menolak mutasi dengan pesan jelas (uji conflict).
4. Matrix peran keuangan (kasir/bendahara/ketua) teruji positif + ditolak.
5. Ekspor 4 rute berformat lama tetap + tercatat; regresi tes domain hijau; parity tool hijau.

## 18. Rollback plan
Kode/UI = revert PR. Data finansial = **tanpa rollback penghapusan**; koreksi = jurnal koreksi + audit. Perubahan format ekspor = versi ganda selama transisi.

## 19. DECISION PENDING (domain)
1. Kanal pembayaran online yang didukung setelah ADR-009 (QRIS/VA saja?) — UX §9.2.
2. Laporan kesehatan bisnis (langkah 56) — definisi metrik resmi organisasi.
3. Kebijakan arsip dokumen keuangan digital (retensi lampiran bukti).

## 20. Dokumen terkait
Bab 28 (`src/config/kebijakan-bab28.ts`) · ADR-003/004/009 · UX §2.6/§3/§4 (T4/T6/T13) · Foundations §1/§4/§5 · Standards §4/§5 · dokumen domain: D4 (pembayaran — CONSOLIDATE), D1 (iuran per keanggotaan), D7 (laporan AI/analitik).
