# KIT Eksekusi Migrasi 0133 + 0134 ke Neon Produksi (byte-exact, pola 0132)

Status: **SUDAH DIEKSEKUSI DI PRODUKSI (2026-12-24 malam) via connector Supabase `execute_query` (role `postgres`=owner) — bukti lengkap di `docs/publik/REGISTER_EKSEKUSI_DOKUMEN.md` §F.** Dokumen ini dipertahankan sebagai jejak + prosedur ulang (idempoten). **Koreksi fakta: DB produksi = Supabase (`oscfapuuaeddqslahfme`), BUKAN Neon — rujukan "Neon" di bawah ini historical/keliru; jalur CI `migrasi-produksi.yml` tetap ada sbg cadangan (dgn catatan: koneksi runtime bukan pemilik tabel → DDL via CI butuh string owner SUPABASE, bukan Neon).** Disusun 2026-12-24 (Langkah 91), dieksekusi (Langkah 93).
Eksekusi = **ADITIF, idempoten, tanpa DROP, tanpa backfill** (ADR-008 MIGRATE; aturan proteksi produksi V10 #1–#3 dilalui HANYA dgn izin eksplisit).

## Urutan yang DISARANKAN (jujur)

1. **Merge PR #331 (T3) dulu** → kode produksi mengenal KEDUA set kolom (0133 klasifikasi + 0134 review) dgn mode kompatibilitas yang sudah teruji.
2. Baru eksekusi **0133**, lalu **0134** (satu sesi SQL Editor Neon). Bila 0133 dieksekusi lebih dulu pun AMAN (kode main kini sudah mem-probe kolom), tetapi fitur review baru aktif penuh setelah #331 merged + 0134 masuk.

## Verifikasi keaslian (jalankan di repo / cocokkan)

| File | SHA-256 byte-exact |
|---|---|
| `db/migrations/0133_document_center_classification.sql` | `86a01dbfdbe2816d0c43a19a9ea9adcf5b37d4d6c2b3a6f3220e806a9fcf521b` |
| `db/migrations/0134_document_review_workflow.sql` | `526e4fa3cb92947649023e24019b4b1880dfa8e39ad398b5af2c348c52b412e5` |

Kedua file SUDAH terbukti di PGlite (postgres nyata): fresh-install penuh **140 file = 140 entri ledger** · apply-ulang **idempoten** · CHECK **menolak nilai ngawur** · **baris lama tetap NULL** (tanpa backfill).

## Langkah eksekusi (Neon SQL Editor, project produksi — JANGAN hapus project, aturan #6)

1. **Pra-cek** (boleh diulang; read-only):
   ```sql
   SELECT name FROM v9.schema_migrations WHERE name IN ('0133_document_center_classification.sql','0134_document_review_workflow.sql');
   -- Harap: 0 baris (belum pernah) — bila sudah ada 2 baris, STOP: sudah pernah diterapkan.
   SELECT count(*) FROM information_schema.columns WHERE table_schema='v9' AND table_name='file_assets' AND column_name IN ('document_class','title','description','publisher_label','document_date','review_status','reviewed_by','reviewed_at','review_note','published_at');
   -- Harap: 0 (atau jumlah sebagian bila pernah parsial — laporkan dulu, jangan lanjut otomatis).
   ```
2. **Tempel & jalankan ISI PERSIS** `0133_document_center_classification.sql` (utuh, termasuk `INSERT ... schema_migrations`), lalu **ISI PERSIS** `0134_document_review_workflow.sql`. Keduanya idempoten — bila ragu, jalankan ulang tidak merusak (ON CONFLICT DO NOTHING + IF NOT EXISTS + duplicate_object).
3. **Pasca-cek** (wajib, read-only):
   ```sql
   SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='file_assets' AND column_name IN ('document_class','title','description','publisher_label','document_date','review_status','reviewed_by','reviewed_at','review_note','published_at') ORDER BY 1;
   -- Harap: 10 baris.
   SELECT name FROM v9.schema_migrations WHERE name LIKE '013%' ORDER BY name;
   -- Harap: memuat 0133 + 0134.
   SELECT conname FROM pg_constraint WHERE conname IN ('file_assets_document_class_check','file_assets_title_length_check','file_assets_description_length_check','file_assets_review_status_check','file_assets_review_note_length_check') ORDER BY 1;
   -- Harap: 5 baris.
   SELECT count(*) FILTER (WHERE document_class IS NOT NULL) AS terklasifikasi, count(*) FILTER (WHERE review_status IS NOT NULL) AS dalam_review, count(*) AS total FROM v9.file_assets;
   -- Harap pasca-migrasi: terklasifikasi=0, dalam_review=0, total=utuh (TANPA backfill — memang 0 sampai pengguna mengklasifikasi).
   ```
4. **Verifikasi aplikasi** (setelah deploy main terbaru): buka `/app/berkas` sebagai akun berizin → filter kelas + badge "Belum terklasifikasi" tampil (bukan lagi catatan mode kompatibilitas); unggah 1 PDF uji kelas "Publik" → respons "MENUNGGU REVIEW"; cek `v9.audit_events` memuat `review_status='menunggu'`.

## Yang TIDAK dilakukan kit ini

- Tanpa DROP/DELETE/UPDATE data apa pun; tanpa menyentuh tabel/bucket lain; tanpa RLS; tanpa backfill massal (#D1).
- Tidak membuka akses publik apa pun (render publik `file_assets` = T8/#E8).
- Sandbox tidak memegang koneksi Neon (env DB tidak ada di sandbox) — karena itu eksekusi dilakukan USER di SQL Editor, atau user menghubungkan connector Neon bila menghendaki saya yang menjalankan.
