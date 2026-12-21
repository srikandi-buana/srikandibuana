# V10_DOMAIN_UNIT_USAHA.md — Domain D4: Unit Usaha (Bisnis)

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D4 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#4 dari 12 domain** — konsolidasi pembayaran (ADR-009) + fitur hasil remediasi P0 (kanal QRIS/VA) butuh keputusan arsitektur yang diikat implementasi. Antrian: D1 ✅ → D3 ✅ → D5 ✅ → **D4** → D6 → D8 → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-009 (CONSOLIDATE pembayaran) · UX §2.4–2.5/§3/§4 (T4/T13) · Foundations §1/§2 · addendum Fase 0 (0119 diterapkan) · bukti produksi 19 tabel business + 2 payment.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Katalog (`business_products`, `business_product_images`, `business_product_stock`, `business_warehouses`) | **RETAIN** | Katalog + stok berfungsi |
| Lot & traceability (`business_product_lots`, rantai 0060/0062 — dari pertanian D5) | **RETAIN** | Jejak asal-usul produk (QR lot) |
| Ulasan produk publik (`business_product_reviews`, 0109) | **RETAIN** | Moderasi sudah ada |
| Pesanan (`business_orders`, `business_order_items`, `business_milestones`, `business_order_payment_*` [payments/receipts/idempotency/disputes/refunds], guard 0032/0033) | **RETAIN + REFACTOR** | Inti; alur status pesanan perlu dokumen state (§8) |
| **Pembayaran pesanan → register kas** (0031/0032/0033/0098/0099 posting) | **RETAIN** (kanonik) | Penerimaan uang yang benar; pemicu keamanan 0033 |
| **Kanal QRIS/VA + klaim** (`payment_channels`, `payment_channel_claims` — 0119, remediasi P0) | **REBUILD-APPLY ✓ → CONSOLIDATE (ADR-009)** | Tabel ADA; wajib menyatu ke `business_order_payments`, bukan sistem paralel |
| Inventori (`business_inventory_movements`) | **RETAIN** | Pergerakan stok tercatat |
| CRM mitra (`business_partners`, `business_agreements`, `business_opportunities`, `business_customers`) | **RETAIN** | Kemitraan + penawaran |
| Afiliasi (`sales_partners`*, `affiliate_clicks`, `partner_commissions` — 0062-era) | **RETAIN + INVESTIGATE** | Model komisi perlu verifikasi angka (aturan #2 UX) |
| Pembelian pemasok (`purchases`, `supplier_invoices`, `supplier_ledger` — 0063) | **RETAIN** | Sisi belanja; terhubung D3 |
| Halaman publik lot/produk (`/lot/[slug]`+qr, `/produk`, pemesanan) | **RETAIN + REFACTOR** | Status ketersediaan = query live |

---

## 1. Scope & goal
- **Scope:** katalog, stok & lot, pesanan & pembayaran (tunai/transfer + kanal QRIS/VA), inventori, mitra/afiliasi, pembelian pemasok, etalase publik.
- **Goal:** setiap rupiah penjualan punya jejak ke register kas D3; klaim "sudah bayar" tidak pernah menjadi pembayaran sebelum diverifikasi manusia; produk dapat ditelusuri asalnya.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Publik | lihat katalog/lot/ulasan, ajukan pesanan | publik |
| Kasir / field staff | `pos:sell`, catat pesanan & pembayaran | `field:usaha` |
| Field coordinator | `field:usaha:manage` (kelola kanal, stok) | `field:usaha` |
| Bendahara | verifikasi klaim `field:usaha:business:write` | `organization` |
| Mitra (`partner_viewer`) | akses miliknya (pesanan/komisi/dokumen) | scope mitra |
**Pemisahan tugas permanen:** penerima klaim **tidak boleh** memverifikasi klaimnya sendiri; verifikator ≠ pembuat pembayaran. Pesanan wajib `fulfilled` untuk klaim (tagihan terkunci).

## 3. Data (19 tabel business + 2 payment — terverifikasi produksi)
`business_products` + `business_product_images` + `business_product_stock` + `business_warehouses` · `business_product_lots` · `business_product_reviews` · `business_orders` + `business_order_items` + `business_milestones` · `business_order_payments` (+ receipts/idempotency/disputes/refunds) · `business_inventory_movements` · `business_partners` + `business_agreements` + `business_opportunities` + `business_customers` · `purchases` + `supplier_invoices` + `supplier_ledger` · `payment_channels` + `payment_channel_claims`. Terhubung: `finance_*` (D3 — posting jurnal), `agriculture_*` (D5 — asal lot).
**Aturan:** klaim ≠ pembayaran (status jujur `menunggu_verifikasi|diterima|ditolak`); idempotensi pembayaran unik (0032); tanpa verifikasi otomatis; stok tidak boleh minus (guard).

## 4. Workflow
1. **Produksi → lot:** panen (D5) → lot produk → QR traceability (`/lot/[slug]/qr`) → stok.
2. **Pesanan:** komposer pesanan → item + total → status (draft → placed → fulfilled) → tagihan terkunci saat `fulfilled`.
3. **Pembayaran:** (a) tunai/transfer → `business_order_payments` ke register kas/bank aktif (0099 posting; pemicu 0033 menjaga batas) + kuitansi; (b) **QRIS/VA**: pelanggan klaim + bukti transfer unik → antrean `menunggu_verifikasi` → verifikator **manusia** membandingkan mutasi bank/e-wallet **nyata** → diterima = INSERT `business_order_payments` + klaim terkaitkan `payment_id` + audit ganda (`payment_claim.approved` + `business_order_payment.recorded`) / ditolak = alasan 3–500 + audit `payment_claim.rejected`.
4. **Pengembalian/sengketa:** refunds/disputes (0098-era) dengan alasan + audit.
5. **Mitra/afiliasi:** penawaran → kesepakatan → pesanan mitra → komisi (INVESTIGATE pembuktian angka).
6. **Pemasok:** pembelian → invoice pemasok → buku pemasok → jurnal D3.

## 5. UI & navigasi
Publik: `/produk`, `/lot/[slug]` (+`/qr`), `/pemesanan` — status stok/lot = query live (aturan #2). Bidang usaha: konsol "Pembayaran Digital" (`FieldPembayaranSection` + `PembayaranConsole` — kelola kanal + antrean klaim + terima/tolak), katalog/inventori/pesanan (`field-business-*` sections), POS. Mobile: `products`. **REFACTOR:** alur klaim → verifikasi diberi state model eksplisit (§8).

## 6. API & kontrak
`/api/mobile/products` (kontrak mundur), `/api/public-product-reviews`-style actions, server actions `business*.ts`, `pembayaran-digital.ts`, `public-product-reviews.ts`. Identifier: `order_id`+`field_key`+`organization_id` (FK komposit), `payment_reference` = label kanal. 4 rute ekspor keuangan mencakup data penjualan (D3).

## 7. Mobile
`products.tsx` (katalog) — RETAIN; **Fase 5:** POS kasir lapangan dengan offline queue (pessimistic + konfirmasi), status pesanan.

## 8. State model & validation
12 state wajib; kritis: **optimistic DILARANG** untuk pembayaran/klaim (UX §7.6); **conflict** (verifikasi klaim sementara pesanan berubah — jangan menimpa); **partial data** (unggahan bukti gagal sebagian); **stale** (register kas dipakai verifikator lain → muat ulang sebelum posting); **validation** (nominal > 0 & ≤ batas; bukti wajib gambar/PDF unik). Status klaim = mesin tiga status (CHECK skema 0119) — UI tidak boleh menawarkan status lain.

## 9. Error handling
Verifikasi klaim gagal posting = transaksi dibatalkan utuh (klaim tetap `menunggu_verifikasi`); idempotency key mencegah bayar ganda; batas pemicu 0033 → pesan jelas; kehabisan stok = ditolak beralasan.

## 10. Audit & analytics
Ganda untuk klaim diterima (`payment_claim.approved` + `business_order_payment.recorded`); penolakan klaim; perubahan kanal; penyesuaian stok. Analytics: penjualan, komisi, omzet per periode — **angka = query + periode**; pembukuan kanonik tetap D3.

## 11. Notification
Klaim baru (ke verifikator), klaim diterima/ditolak (ke pelanggan + alasan), pesanan berstatus, stok menipis (opsional, bersumber). Semua tautan ke objek.

## 12. Integration
D3 (posting jurnal kas — kanonik), D5 (asal lot dari panen), D10 (etalase publik), D1 (peserta/mitra), file pipeline (bukti transfer, gambar QRIS kategori `qris`), email/push.

## 13. Migration & data historis
0119 diterapkan produksi (remediasi P0). **Migrasi konsolidasi ADR-009 menyusul** (usulan `0122+`): referensi kanal pada `business_order_payments` / referensi `payment_id` yang sudah ada di klaim = jembatan saat ini; rancangan akhir di dokumen ini §19. Data pesanan/pembayaran = arsip abadi (tanpa DELETE).

## 14. Testing (ada + wajib)
Ada: `test-pembayaran-digital` (5/5), `test-business-payment-posting`, `test-business-payment-refunds`, `test-product-lot`, `test-product-traceability`, `test-public-product-reviews` (era 0109), tes pesanan/inventori terkait. **Wajib ditambah:** uji asap produksi klaim QRIS/VA pasca-remediasi (§17.5), uji pemisahan tugas klaim (otomatis), uji konflik verifikasi ganda, uji komisi afiliasi (traceability angka). ✅ (2026-11-29) `verify-payment-claim-guards` (`test:payment-claim-guards`): pemisahan tugas klaim + konflik verifikasi ganda (sekali-putuskan + FOR UPDATE). Sisa jujur: komisi afiliasi — **fitur belum ada** di kode/migrasi (scope §5.5 masih "INVESTIGATE pembuktian angka"); kewajiban uji GUGUR sampai fitur komisi dibangun (dokumentasi jujur, aturan 10/14). Asap produksi klaim = uji jalur-tulis #287.

## 15. Rollout & release
Konsolidasi pembayaran = migrasi + kode dalam **dua langkah** (migrasi aditif dulu [0122+], lalu kode; urutan ADR-004) — rollback per langkah. Uji asap produksi: 1 klaim nyata kecil end-to-end.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Dua jalur "pembayaran" tidak saling kenal (0119 vs business_order_payments) | tinggi | CONSOLIDATE ADR-009 (§17.2) |
| Klaim lolos tanpa mutasi nyata | tinggi | verifikasi manusia + CHECK skema + pemisahan tugas |
| Bayar ganda / posting ganda | tinggi | idempotensi 0032 + pemicu 0033 + uji |
| Angka komisi afiliasi tak terlacak | sedang | INVESTIGATE (§19) |
| Klaim fitur QRIS/VA "siap" tanpa uji produksi | sedang | acceptance §17.5 |

## 17. Acceptance criteria (D4 "selesai")
1. Satu jalur pembayaran kanonik: klaim QRIS/VA yang diterima selalu mendarat di `business_order_payments` + register kas + `payment_id` terkait + audit ganda — **teruji end-to-end**.
2. Desain konsolidasi ADR-009 ditetapkan (skema referensi kanal + migrasi `0122+` yang diusulkan) dan dijalankan berurutan.
3. Pemisahan tugas klaim teruji otomatis (penerima klaim tidak bisa memverifikasi).
4. Etalase publik menampilkan status live (bukan katalog mati).
5. Regresi tes domain hijau; parity tool hijau (untuk migrasi konsolidasi).

## 18. Rollback plan
Migrasi konsolidasi bersifat aditif (kolom/FK nullable) → rollback = kembali ke jembatan `payment_id` yang ada sekarang; kode = revert PR; data pembayaran tanpa rollback penghapusan (koreksi = refund/dispute beralasan).

## 19. DECISION PENDING (domain)
1. **Rancangan akhir konsolidasi ADR-009**: kolom `channel_id` di `business_order_payments` vs tabel jembatan — butuh keputusan teknis di PR migrasi (dua alternatif akan dibandingkan saat itu).
2. Kanal pembayaran online yang didukung (QRIS/VA saja? e-wallet lain?) — UX §9.2.
3. Model komisi afiliasi (persentase, basis penghitungan) + pembuktian angkanya.

## 20. Dokumen terkait
ADR-009 + addendum Fase 0 (remediasi 0119) · UX §2.4–2.5/§3/§4 (T4/T13) · Foundations §1/§2 · Standards §4/§5 · domain: D3 (register kas & jurnal — kanonik), D5 (asal lot), D10 (etalase), D1 (mitra).
