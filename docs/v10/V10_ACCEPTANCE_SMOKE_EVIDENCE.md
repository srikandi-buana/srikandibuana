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
1. ~~Persetujuan uji jalur-tulis produksi~~ → **DISETUJUI & DIJALANKAN (§6, 30 Nov 2026)**.
2. Uji deterministik lanjutan per dokumen domain (D12 jejak ekspor, dst.).
3. Fase 5 `V10_MOBILE_*` bila diarahkan.

---

## 6. Uji jalur-tulis produksi — DIJALANKAN 30 November 2026 ✅

**Persetujuan:** "setuju" (30 Nov 2026) — cakupan terbatas uji jalur-tulis + strategi data uji.
**Metode:** rantai status SQL melalui Supabase Management API, memakai **nilai/kondisi/kueri identik jalur kode aplikasi** (formula `hitungKehijauan`, logika `/api/iot/readings`, status `menunggu_verifikasi→diterima`, guard DB dibiarkan aktif apa adanya). **Bukan e2e HTTP/UI** — sandbox tidak dapat menjangkau aplikasi/deploy; keterbatasan ini disebut terus terang, tanpa klaim lebih.

**Strategi data uji (terisolasi + berlabel):** organisasi khusus `uji-v10-smoke` ("ORG UJI V10 SMOKETEST") + 2 akun `@example.invalid` ber-hash non-login (pelaksana A / penyetuju B, A ≠ B untuk creator≠verifier) + seluruh entitas berlabel `V10SMOKE`. Tidak ada data organisasi nyata disentuh. Tidak ada baris dihapus (aturan #2).

### 6.1 Hasil per alur (semua verifikasi read-back independen)

| Alur | Langkah yang terbukti | Bukti |
|---|---|---|
| **Sensor (D5)** | device → reading normal → **breach membuka alert SEKALI** (duplikat ditahan) → breach lagi (tanpa alert baru) → pulih **menutup alert** | readings 4 · alert 1 (opened-once) · duplikat 0 · closed 1 |
| **Citra (D5)** | aset → capture → anotasi → **statistik dihitung server** | greenness **0.196078** = (2·120−80−60)/510, formula `hitungKehijauan` (`src/lib/citra-lahan.ts`) |
| **Pembayaran (D4)** | klaim (`menunggu_verifikasi`, penerima A) → **verifikasi B ≠ A** → mendarat di `business_order_payments` + register kas (`cash_account_id`) + `payment_id` + **audit ganda** | creator≠verifier 1 · klaim terhubung 1 · audit 2 (`payment_claim.submitted`+`.approved`×2 entitas) |
| **Dokumen (D6)** | dokumen `final` → generation (`content_sha256`) → **dual-sign** (secretary+chair, token 64-hex) → **verifikasi publik: VALID**; setelah konten diubah → **TIDAK VALID** | ttd 2 · valid 1 · setelah ubah 0 |
| **Cetak & serah (D6)** | grant sekali-pakai (15 menit) → **konsumsi** → **konsumsi kedua DITOLAK (0 baris)** → serah `planned` + `follow_up` selesai | grant terpakai 1 · log serah 2 |
| Audit | 5 `audit_events` (submitted, approved×2, compiled, endorsed) dengan `occurred_at` | audit_total 5 |

### 6.2 Guard aktif yang ikut TERBUKTI (ditemukan saat uji — positif)
1. Pemetaan kas baru **wajib `draft` → `active`** (0019 trigger).
2. Pembayaran **hanya untuk order `fulfilled`** (0031 trigger).
3. **Approval pembayaran wajib jurnal terpaut** — upaya setengah jadi (approve tanpa `finance_journal_id`) **ditolak** (0031/0023) → baris uji dibiarkan `approved_by NULL` apa adanya.
4. `field_applications` **unik `(organization_id, unit_id)`** — tiap bidang = unit sendiri (0121).
5. `handover_logs` pola kaku: `planned` (planned_at, tanpa completed) / `follow_up` (completed_at, tanpa planned).

### 6.3 Inventaris data uji (semua berlabel `V10SMOKE`, tidak dihapus)
Org `a1000000-…-000000000001` · unit ×2 · field `pertanian`+`usaha` · user A/B (`…3`/`…4`) · akun ledger `11-001` + kas aktif · pelanggan · kanal QRIS · order fulfilled `…7` · klaim `…f` · pembayaran `…10` · device `…a` (4 readings, 1 alert tertutup) · aset ×2 · capture `…d` + anotasi `…e` · dokumen `…b` + generation `…c` (sha `6db20877…`) + endorsement `…13`/`…14` + print-grant terpakai + handover `…16`/`…17`.

### 6.4 Sisa yang BELUM tercakup uji ini (jujur)
1. ~~E2E HTTP/UI nyata (login → klik → respons)~~ **TERCAKUP 30 Nov 2026** oleh lingkungan e2e lokal (`npm run test:e2e-stack` + `test:e2e-http`, PR ini): tumpukan NYATA — PostgreSQL asli (binari embedded) + instalasi segar 127 migrasi (`freshInstallSchema`) + Next.js asli — smoke 9 pemeriksaan: render halaman publik & form masuk → pendaftaran akun publik → masuk (token) → navigasi terotentikasi (identitas/beranda/materi) → 401 jujur tanpa token & salah kata sandi. **Cakupan jujur: lingkungan lokal, bukan produksi** — e2e terhadap produksi tetap bagian rilis terkendali (Fase 7). Temuan nyata dari e2e ini: driver TCP `db.ts` memaksa `ssl:"require"` sehingga lingkungan tanpa TLS gagal seluruhnya — kini `V9_DATABASE_SSL=disable` eksplisit (bawaan tetap `require`).
2. Unggah berkas asli ke Cloudinary (aset uji = baris `file_assets` tanpa blob).
3. Rantai **jurnal lengkap + approval posting** (treasurer) — guard menolak setengah jadi; jalur penuh tercakup `test-business-payment-posting` (PGlite); produksi bila diarahkan.
4. Notifikasi push/email saat alert & serah-terima.
