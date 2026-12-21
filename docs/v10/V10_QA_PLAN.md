# V10 — Rencana QA (Fase 6)

Status: **aktif** · disusun 30 Nov 2026 · bagian program Srikandi Buana V10.0
(global reengineering with selective rebuild). Aturan yang mengikat: **creator
≠ verifier** untuk setiap bukti; setiap uji punya jalur produksi yang disebut
jujur (lokal / PGlite / butuh izin); build success ≠ aplikasi sehat.

## 1. Piramida QA (dari bawah ke atas)

| Lapisan | Cakupan | Alat | Eksekusi |
|---|---|---|---|
| L1 · uji deterministik | logika domain per sub-sistem | skrip `scripts/test-*.mjs` per domain (100+; mis. `test-pesan`, `test-sensor-iot`, `test-studio-history`, `test-tanya-srikandi`, `test-business-payment-posting`) | wajib hijau untuk area yang disentuh PR + regresi inti |
| L2 · uji struktural | rantai migrasi segar + integritas peta migrasi | `test-fresh-install` (instalasi berantai seluruh migrasi) + `test:mobile-migration-map` (28 tabel ↔ DDL) | wajib hijau |
| L3 · uji angka | aturan perhitungan + ringkasan dashboard + jejak audit | `test-perhitungan`, `test-dashboard-summaries`, `test-dashboard-traceability` (39 widget→18 tabel), `test-audit-traceability` | wajib hijau |
| L4 · kontrak mobile | 45 rute API mobile identik golden (amplop, auth, status) + peta migrasi 28 tabel + paritas dual-read | `test-mobile-golden-contract`, `test-mobile-migration-map`, `test-mobile-dual-read` | wajib hijau |
| L5 · verifier bukti | angka sumber-sink, rung-rapat, ledger pembayaran, pelanggaran invarian | 5 skrip `scripts/verify-*.mjs` | wajib hijau |
| L6 · e2e lokal | instalasi berantai 128 migrasi + aplikasi Next jalan penuh + 9 pemeriksaan HTTP (daftar, login, session, lengkapi, billing, checkout, review bayar, dashboard, audit) | `test:e2e-stack`, `test:e2e-http` (Postgres PG embedded :5433, aplikasi :3100) | tiap rilis kandidat |
| L7 · smoke produksi | endpoint nyata dengan akun uji — HANYA dengan izin eksplisit (aturan proteksi) | manual + `tests/smoke/` | manual, tercatat di evidence |

## 2. Pintu QA per batch (gerbang rilis)

Sebelum setiap PR digabung WAJIB hijau semua:

1. Uji deterministik area yang disentuh + regresi inti: `test-fresh-install`, `test:mobile-golden-contract`, `test:mobile-migration-map`, `test:mobile-dual-read`, `test:notifikasi-serah-terima`, `test-sensor-iot`, `test-pesan` + 5 verifier `verify-{paywall-guards,approval-conflicts,moderation-notifications,training-chain,public-traceability}`.
2. `npx tsc --noEmit` — tanpa error.
3. `node scripts/verify-migration-parity.mjs` — file migrasi = ledger.
4. `node scripts/test-mobile-golden-contract.mjs` + `test-mobile-migration-map` + `test-mobile-dual-read` (bila menyentuh API/DB).
5. Catatan di `docs/progress/RINGKASAN.md` (Langkah) + `docs/v10/V10_EVIDENCE_*` bila menyentuh bukti.

## 3. Aturan bukti (mengikat)

- **Jangan pernah menyembunyikan kegagalan uji.** Uji yang tidak bisa dijalankan
  ditulis apa adanya beserta alasannya (contoh nyata: HTTP produksi tak dapat
  dijangkau dari lingkungan build → e2e memakai stack lokal; tertulis di
  `V10_EVIDENCE_PENGUJIAN.md` §6.4-1, bukan dilewatkan diam-diam).
- **Jangan mengklaim mock sebagai operasional.** Contoh: alur Cloudinary
  teruji pada kontrak + stub (tanpa kunci), bukan unggah nyata.
- Setiap "PASS" punya baris perintah yang bisa diulang (skrip di `scripts/`).
- Angka produksi hanya lewat bukti produksi (akun nyata/ekspor ledger), bukan
  perkiraan — misalnya laba bersih iterasi 1 = `-312.000` (merah), itu fakta.

## 4. Regresi yang dijaga per area (ringkas)

- **DataMaster→AI**: set→target→penanaman→kebutuhan→lapor→perbarui→rekomendasi→panen; takaran wajib & titik masalah (D11).
- **Organisasi**: rung-rapat 3 aktor; absolut 56/56; nested CTE bersarang (dibatasi).
- **Publik**: pembuktian 2 lapis (6 sumber + dashboard); 10 bagian terkait; badge 3 level.
- **Billing**: guard konsolidasi; sidang bantuan ber-nomor; tagging 100% notasi rupiah; jalur tulis bayar→posting→bukti (D5).
- **Misi**: mandor↔pekerja; pelanggaran membuka alert HANYA saat transisi; tanda tangan deterministik ber-alamat (D6).
- **Mobile**: kontrak 45 rute + dual-read paritas; perubahan API WAJIB memperbarui golden (`UPDATE_GOLDEN=1` dengan alasan di PR).

## 5. Uji yang belum ada (jujur, diprioritaskan)

| Celah | Prioritas | Catatan |
|---|---|---|
| D5 offline queue mobile + D3 offline kasir | P1 | DP produksi; jangan dibuat-buat sebelum DB nyata |
| D12 konflik konfigurasi (baca via `pg_read_file`) | P2 | butuh lingkungan superuser; sudah ada grep CI parsial |
| E2E produksi (jalur tulis sungguhan) | P1 | menunggu izin; jalur lokal sudah menutup D5 bukti |
| Uji beban (load) | P3 | belum ada angka SLA yang disepakati — jangan ditulis angka palsu |

## 6. Peran QA

- Pembuat bukti (penulis skrip/PR) ≠ pemeriksa (penjalankan pintu §2) —
  dijalankan dalam percakapan terpisah oleh verifier yang berbeda bila memungkinkan;
  bila satu agen, dicatat apa adanya sebagai **keterbatasan** di evidence.
