# V10_ACCEPTANCE_SMOKE_EVIDENCE.md — Bukti Uji Asap Penerimaan Produksi (Fase 4)

**Tanggal:** 30 November 2026 · **Metode:** SELECT read-only via Supabase Management API (project `oscfapuuaeddqslahfme`) · **Sifat:** TIDAK ada operasi tulis — murni inspeksi.
**Kaitan:** acceptance criteria "uji asap produksi" pada `V10_DOMAIN_BIDANG_LAPANGAN.md` (D5), `V10_DOMAIN_UNIT_USAHA.md` (D4), `V10_DOMAIN_SEKRETARIAT_DOKUMEN.md` (D6).

---

## 1. Cakupan pemeriksaan (read-only)

Empat alur P0 + kesehatan ledger, pada **13 tabel produksi terverifikasi** (nama persis dari `information_schema`):

| Alur | Tabel | Pemeriksaan |
|---|---|---|
| Sensor (D5) | `sensor_devices`, `sensor_readings`, `sensor_alerts` | jumlah, keaktifan, `last_seen`/`received_at`, integritas relasi (orphan) |
| Citra (D5) | `field_imagery_captures`, `field_imagery_annotations` | jumlah, keterkaitan capture→annotasi, `greenness`, `asset_id` |
| Pembayaran (D4) | `payment_channel_claims` → `business_order_payments` | rantai klaim→verifikasi→pembayaran, referensi menggantung, `creator ≠ verifier` (`approved_by` vs `received_by`) |
| Cetak & serah (D6) | `secretariat_document_print_grants`, `secretariat_document_handover_logs`, `secretariat_document_endorsements` | grant terpakai/kedaluwarsa, serah-terima selesai, `content_sha256`+`verification_token` |
| Ledger | `v9.schema_migrations` + `information_schema` | jumlah entri, jumlah tabel `v9`, migrasi terbaru |

## 2. Hasil (30 Nov 2026, apa adanya)

| Pemeriksaan | Hasil |
|---|---|
| Sensor | devices 0 · readings 0 · alerts 0 · orphan 0 · `last_reading_at` NULL |
| Citra | captures 0 · annotations 0 · orphan 0 · greenness 0 |
| Pembayaran | claims 0 (verified 0, pending 0) · payments 0 · dangling 0 · creator=verifier 0 |
| Cetak & serah | print_grants 0 · consumed 0 · expired-unconsumed 0 · handover_logs 0 · endorsements 0 · verifiable 0 |
| Ledger | **127 entri = 127 file migrasi** ✅ · tabel `v9` = 135 · terbaru `0121_organization_applications.sql` |

## 3. Kesimpulan jujur (tanpa klaim berlebih)

1. **Struktur produksi SIAP**: 13 tabel alur P0 ada, relasi & ledger sehat (127=127), tanpa data yatim (trivial 0 karena data kosong).
2. **Data operasional NOL** di keempat alur — belum ada bukti penerimaan/unggah/posting/cetak nyata yang bisa dibaca. Dengan itu, **acceptance criteria "uji asap produksi" D5/D4/D6 BELUM terpenuhi penuh**; bagian yang terpenuhi = kesiapan skema + integritas.
3. **Uji jalur-tulis** (unggah → publish → terima; posting → verifikasi → lunas; dokumen final → cetak → serah terima) **membutuhkan persetujuan eksplisit terpisah** (aturan proteksi produksi #1) + keputusan strategi data uji (organisasi uji vs data nyata). **DECISION PENDING.**

## 4. Perbaikan repo pada batch yang sama (Fase 4 implementasi #1)

| Perbaikan | File | Kaitan |
|---|---|---|
| **Isolasi kuasa terdelegasi** — query konsumsi delegasi kini memfilter `delegation.organization_id = assignment.organization_id` (sebelumnya kuasa terdelegasi bisa dipakai lintas organisasi) | `src/lib/session.ts` | D2 kewajiban "uji isolasi lintas organisasi"; D7 "uji masa berlaku/delegasi" |
| Prompt Tanya Srikandi: 2 aturan eksplisit — **non-eksekusi injeksi prompt** + **batas izin penanya** (AI tidak menaikkan hak / tidak beraksi atas nama pengguna) | `src/lib/tanya-srikandi.ts` | D11 kewajiban |
| Pertahanan berlapis: riwayat percakapan disaring ke peran `user`/`assistant` (anti-sisipan pesan `system`) | `src/lib/tanya-srikandi.ts` | D11 |
| Uji deterministik baru (kontrak sumber, tanpa dependensi): `scripts/verify-tanya-guardrails.mjs`, `scripts/verify-tenant-isolation.mjs`, `scripts/verify-approval-delegation.mjs` (+ entri npm `test:tanya-guardrails`, `test:tenant-isolation`, `test:approval-delegation`) | `scripts/` | D11/D2/D7 "wajib tambah" |
| Regresi | `test-tanya-srikandi` **5/5 PASS** · `tsc --noEmit` bersih · 3 verifier baru **PASS** | — |

## 5. Langkah berikut (butuh keputusan)
1. **Persetujuan uji jalur-tulis produksi** (terbatas cakupan) + strategi data uji → melengkapi acceptance criteria D5/D4/D6.
2. Uji deterministik lanjutan per dokumen domain (D6 asap cetak, D12 jejak ekspor, dst.).
3. Fase 5 `V10_MOBILE_*` bila diarahkan.
