# V10_TECHNICAL_STANDARDS.md — Aturan Wajib untuk Semua Kontributor

**Fase:** 3 — Technical Foundation (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Status:** **WAJIB** untuk setiap perubahan kode/dokumen/produksi mulai sekarang. Dilanggar = PR ditolak.
**Pasangan:** [`V10_TECHNICAL_FOUNDATION.md`](./V10_TECHNICAL_FOUNDATION.md) (keputusan teknis) · sumber aturan UX: [`V10_PRODUCT_UX_SPECIFICATION.md`](./V10_PRODUCT_UX_SPECIFICATION.md).

---

## 1. Cakupan & penegakan
- Berlaku untuk: kode (`src/`, `apps/mobile/`, `scripts/`, `db/migrations/`), dokumentasi, dan setiap operasi produksi.
- Penegakan: review PR (aturan §18.15) + alat (`verify-migration-parity`, `tsc`, tes) + daftar periksa §12.
- **Produksi** (Supabase `srikandi-buana`, Vercel): hanya dengan persetujuan eksplisit user, tercatat di PR/dokumen (aturan §18.1).

## 2. Git & PR
1. Satu topik per PR; deskripsi menjawab *mengapa*, bukan hanya *apa*; cantumkan bukti uji yang dijalankan.
2. Judul/isi PR tanpa rahasia (kata sandi/token/connection string — larangan permanen).
3. Operasi produksi: **creator ≠ verifier** — yang menjalankan ≠ yang memverifikasi hasil (pemisahan tugas; setara penerima klaim ≠ verifikator).
4. Setiap perubahan produksi tercatat: apa yang dijalankan, verifikasi apa yang dilakukan, hasilnya (angka/query, bukan "seharusnya OK").
5. Jangan sembunyikan kegagalan tes (aturan §18.12): daftar base-fail yang diketahui boleh disebut **dengan jujur** sebagai pembanding; regresi baru = blok merge.

## 3. Kode TypeScript & penamaan
1. TS strict; hindari `any` (pakai tipe atau `unknown` + pengecekan).
2. Penamaan: berkas `kebab-case.ts(x)`; fungsi/variabel `camelCase` (domain lokal boleh istilah Indonesia konsisten — ikuti sekitarnya); komponen `PascalCase`; konstanta `SCREAMING_SNAKE` hanya untuk env/konstanta modul.
3. Server action di `src/app/actions/<domain>.ts` dengan `use server` wajib; fungsi murni di `src/lib/<domain>/`.
4. Impor lintas domain: hanya lewat ekspor modul domain pemilik — **jangan query tabel domain lain langsung** (ADR-005).
5. Tanpa tombol/tautan tanpa perilaku (aturan UX #1) — termasuk di kode: jangan render kontrol yang handler-nya kosong/disabled permanen.

## 4. Otorisasi (paling sering dilanggar — periksa dua kali)
1. **Setiap server action** diawali `requireIdentity('<izin>')` (atau alasan tertulis mengapa publik). Tanpa kecuali "untuk sementara".
2. Izin baru wajib: (a) ditambahkan ke matrix di bawah; (b) punya uji peran (positif + `permission denied`); (c) disebut di PR.
3. Semua query ber-scope `organization_id`; scope `field:<bidang>`/`unit`/`self` ditegakkan di server, bukan hanya UI.
4. Pemisahan tugas permanen: pendaftar ≠ penyetuju; penerima klaim ≠ verifikator; pembuat ≠ penyetuju aksi berdampak.
5. `permission denied` tampil menjelaskan jalur akses (§7.9 UX) — jangan redirect diam atau halaman kosong.

**Permission matrix (sumber kebenaran; ringkasan per-peran lengkap = UX §3):**

| Grup izin (contoh) | Pemegang inti | Catatan |
|---|---|---|
| `field:<bidang>:manage` / `:data:write` / `:read` | field_coordinator / field_staff / anggota bidang | scope per bidang |
| `field:usaha:business:write`, `pos:sell` | cashier, field_staff, treasurer | klaim ≠ verifikasi klaim |
| keuangan (jurnal/tutup buku/LPJ) | treasurer (+ chair persetujuan) | audit wajib |
| sekretariat (surat/dokumen) | secretary, org_admin | terbitan punya verifikasi publik |
| keanggotaan/rekrutmen | org_admin, chair | jalur komunitas ≠ jalur formal |
| platform (studio/langganan/pengajuan org) | super_admin, platform_admin | perubahan = konfirmasi + audit |
| profil/preferensi sendiri | semua peran | scope `self` |

*(Ekspansi detail per aksi menyusul sebagai tabel penuh di Fase 4 per domain; aturan ini yang mengikat sekarang.)*

## 5. SQL & migrasi — aturan keras
1. **Nomor migrasi baru mulai `0122`**, unik, menaik; nama `NNNN_snake_case.sql`; **larangan prefix ganda** untuk file baru.
2. **Self-registration wajib** — setiap file migrasi diakhiri persis:
   ```sql
   INSERT INTO v9.schema_migrations (name, checksum)
   VALUES ('<nama-file-lengkap>.sql', 'sha256:<slug-deskriptif>')
   ON CONFLICT (name) DO NOTHING;
   ```
   Nama ledger = nama file **termasuk `.sql`** (temuan Fase 3: 19 file lama tidak patuh → menyebabkan anomali `0082`).
3. **Idempoten**: `CREATE TABLE/INDEX ... IF NOT EXISTS`; `ON CONFLICT DO NOTHING`; aman dijalankan ulang.
4. **Aditif**: `DROP`/`DELETE`/`TRUNCATE`/perubahan destruktif = DILARANG (aturan §18.2–3). Perubahan struktur = proposal terpisah + persetujuan.
5. Sebelum PR merge: `node scripts/verify-migration-parity.mjs` **hijau** + `node scripts/test-fresh-install.mjs` hijau bila menyentuh `db/migrations/`.
6. Eksekusi SQL jarak jauh (tool): satu pernyataan per panggilan; multi-clause `ALTER TABLE ... , ...` dalam SATU pernyataan (tanpa `;`); parameter tak bertipe → cast eksplisit (`::text`); `jsonb_to_recordset` → nama field record quoted camelCase (KEY cocok case-sensitive).
7. Audit: kolom waktu audit = **`occurred_at`** (bukan `created_at`).

## 6. Testing
1. Setiap fitur/perbaikan = tes di `scripts/test-*.mjs` (PGlite + harness `fresh-install-schema.mjs`); rantai migrasi uji = file migrasi **asli**.
2. Uji wajib mencakup: otorisasi (peran benar + ditolak), validasi jujur, dan batas/limit yang diklaim.
3. Sapuan penuh sebelum merge besar; laporkan hasil apa adanya. Base-fail yang diketahui (12 tes responsif `.cache/responsive-test` + `test-studio-templates`; `test-tanya-srikandi` flaky) disebut sebagai pembanding — **bukan alasan menutup regresi**.
4. Build sukses ≠ sehat (aturan §18.11): klaim "berfungsi" butuh bukti uji/verifikasi, bukan `next build` saja.

## 7. UI & state
1. Setiap layar data memenuhi **state model 12** (UX §7): loading (skeleton), empty, error, partial, stale, optimistic (hanya aksi mudah-dibalik), validation, conflict (jangan menimpa diam-diam), permission denied, offline/online, sinkronisasi, failed network.
2. Komponen standar wajib dipakai: `sb-skeleton`, `sb-empty`, `sb-error-state`, `sb-offline-banner`, `sb-sync-status` (Fase 5 menyediakan; sampai saat itu minimal perilakunya konsisten).
3. **V9.2 dipertahankan**: `/app/profil` output · `/app/pengaturan` input · `/app/aktivitas` & `/app/riwayat` read-only.
4. **Dilarang**: tombol dekoratif; angka dashboard statis (setiap angka = query + periode yang bisa ditelusuri); notifikasi tanpa sumber kejadian.
5. Tone status hanya dari token: `success | warning | danger | info | neutral | accent`.
6. Terminologi mengikuti tabel istilah UX §6.3.

## 8. Aksesibilitas (WCAG 2.2 AA)
1. Keyboard penuh + fokus terlihat + skip-link; hierarki heading benar; `lang="id"`.
2. Kontras teks ≥ 4.5:1, komponen ≥ 3:1; target sentuh ≥ 44 px (utamanya mobile).
3. Form: label terkait input; error `aria-describedby` + ringkasan `role="alert"`; notifikasi/toast `aria-live`.
4. Gambar/dokumen: alt/teks judul. Uji sampel keyboard + screen reader masuk daftar periksa "layar siap" (UX §10).

## 9. Kompatibilitas mobile
1. Setiap fitur anggota baru dinilai untuk `apps/mobile` (aturan §18.13): tersedia, atau tampil alasan jujur + alternatif web — jangan diam.
2. Kontrak `/api/mobile/*` tidak berubah tanpa kompatibilitas mundur (Foundations §2).
3. Aksi lapangan (check-in, tugas) wajib mempertimbangkan **offline queue + status sinkron** (UX §7.10–11).

## 10. Dokumentasi
1. **Dokumen = kondisi nyata** (aturan §18.14): klaim "berfungsi/terpasang/produksi OK" wajib didukung query/uji yang bisa direproduksi. Rencana ditulis sebagai rencana.
2. Perubahan perilaku = perbarui dokumen terkait di PR yang sama (`docs/v10/*`, `PLANNING.md`, `docs/progress/RINGKASAN.md`).
3. Koreksi temuan lama ditandai eksplisit (pola blok koreksi RINGKASAN) — jangan sunyi-sunyi mengubah riwayat.

## 11. Keamanan & rahasia
1. Rahasia (password/token/secret/connection string) tidak pernah masuk kode, commit, dokumen, log, atau chat.
2. Jangan ubah status RLS/grant tanpa policy design + uji jalur akses (aturan §18.7); pantau baseline "0 grant anon/authenticated".
3. Env var baru: didokumentasikan (nama + tujuan) di `V10_TECHNICAL_FOUNDATION.md`; jangan hapus env yang tak dikenal (DECISION PENDING).
4. Token/OTP: simpan hash saja (pola `sens_*`, `token_hash`); tampilkan sekali.

## 12. Daftar periksa PR (tempel di deskripsi)
- [ ] Tujuan & alasan jelas; tanpa rahasia
- [ ] Otorisasi: `requireIdentity` ada di tiap aksi baru; izin masuk matrix; uji peran ditambahkan
- [ ] Migrasi (bila ada): `0122+` unik, idempoten, aditif, self-registration `.sql`, parity tool hijau
- [ ] Tes baru lulus; sapuan jujur (sebutkan regresi/base-fail)
- [ ] UI: 12 state yang relevan terpenuhi; tanpa tombol dekoratif/angka statis/notifikasi tanpa sumber
- [ ] Aksesibilitas sampel lolos; mobile dinilai
- [ ] Dokumen terkait diperbarui; klaim didukung bukti
- [ ] Operasi produksi (bila ada): persetujuan eksplisit + creator≠verifier + catatan verifikasi

---

*Pelanggaran aturan ini = risiko produksi nyata (precedent: gap parity 0117–0119 yang membuat 4 fitur mati di produksi selama berminggu-minggu tanpa terdeteksi). Aturan ini hidup — perubahan aturan = revisi dokumen ini lebih dulu, lewat PR.*
