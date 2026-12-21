# V10_FORENSIC_BASELINE.md — Forensic Baseline Srikandi Buana V10.0

**Fase:** 0 — Forensic Baseline (Master Execution Prompt V10.0)
**Tanggal audit:** 30 November 2026
**Kode yang diaudit:** `main` @ `5dd5ae2` (PR #274), branch sesi `arena/4121c1cb-srikandibuana`
**Sumber bukti:** repository lokal (bash/inventaris kode), Supabase project `srikandi-buana` (ref `oscfapuuaeddqslahfme`, query baca-saja), Vercel project `prj_KVLzV6Ed4T1AonW7w2Y6bfA55ImP` (read-only), GitHub `srikandi-buana/srikandibuana` (repoId 1469689316).
**Prinsip:** semua angka di bawah hasil inventarisasi ulang, bukan pengulangan baseline induk. Selisih dicatat apa adanya. Tidak ada perubahan produksi yang dilakukan dalam audit ini.

---

## 1. Ringkasan eksekutif

1. **Struktur kode sesuai baseline**: Next.js 16 + React 19 + TypeScript; aplikasi mobile Expo/React Native ada dan berisi nyata (≈40 layar).
2. **TEMUAN P0 — parity migrasi TIDAK terpenuhi**: **5 file migrasi tidak pernah masuk ledger produksi dan 9 tabel yang dibuatnya TIDAK ADA di database produksi.** Konsekuensinya: fitur **Sensor IoT (langkah 49), Citra Lahan (50), Pembayaran Digital QRIS/VA (51), cetak-dokumen-mobile & serah-terima dokumen (0093/0094)** lulus uji lokal (PGlite) tetapi **tidak dapat berfungsi di produksi** — setiap query ke tabel tersebut akan gagal. Catatan sesi sebelumnya yang menyatakan "migrasi 0117/0119 produksi OK" **dibantah oleh bukti runtime** (lihat §5).
3. **Dua sejarah migrasi berjalan paralel**: `v9.schema_migrations` (122 entri) DAN `supabase_migrations.schema_migrations` (23 entri bernama ad-hoc) — perlu strategi rekonsiliasi tunggal.
4. **Klaim keamanan baseline terkonfirmasi**: RLS memang nonaktif di 126 tabel `v9` (0 aktif) **dan** tidak ada satu pun GRANT tabel `v9` ke `anon`/`authenticated` (0 baris). Seluruh akses data melewati role `v9_app` dari aplikasi server (sesi kustom V9) — **tidak ada bukti kebocoran publik dari status RLS**.
5. **Peta produksi terpetakan**: GitHub `main` → Vercel (build turbopack, Node 26.x) → runtime `V9_DATABASE_URL` → Supabase `srikandi-buana`; cron harian; domain `srikandibuana.vercel.app`. Variabel env ber-nama Neon/Postgres **ada** tetapi **tidak terbaca oleh kode aplikasi V9** (pemakaian per variabel = DECISION PENDING, §7).
6. **Neon projects & Supabase `srikandi-buana-mobile-qa`**: TIDAK dapat diverifikasi dari sesi ini (tidak ada konektor yang tersedia) → **DECISION PENDING** (§11). Tidak ada yang dihapus/diubah/dinyatakan tidak terpakai.

---

## 2. Inventarisasi repository (bukti: bash, 30 Nov 2026)

| Item | Aktual | Baseline induk | Selisih |
|---|---|---|---|
| Framework web | Next.js `^16.4.6`, React `19.2.0`, TypeScript `5.9.3` | "Next.js 16, React 19, TS" | cocok |
| Mobile | Expo `~58.1.3`, React Native (react `19.3.0`), TS `~6.0.3` | "Expo/React Native ada" | cocok |
| File halaman (`**/page.tsx`) | **152** | ~152 | cocok persis |
| Route handler `route.ts` | **89 total** — 82 di `/api` + 7 di luar `/api` (6 rute ekspor: buku-besar, laporan-bulanan, laporan, neraca-saldo, form-builder, rilis; + `/keluar`) | ~82 API route | cocok untuk `/api`; +7 non-API = klarifikasi |
| Komponen `src/components` | 149 berkas `.tsx` | — | data baru |
| Server actions (`src/app/actions`) | 85 berkas | — | data baru |
| Library (`src/lib`) | 120 berkas `.ts` | — | data baru |
| Migrasi (`db/migrations`) | **127 file `.sql`** | 122 entri ledger | **gap 5 → §5** |
| Tes (`scripts/test-*.mjs`) | 100 | — | data baru |
| Skrip verifikasi (`scripts/verify-*.mjs`) | 41 | — | data baru |
| Middleware | tidak ada `src/middleware.ts` | — | data baru (otorisasi di level server component/action, bukan middleware) |

**Aplikasi mobile** (`apps/mobile/`): Expo Router; 49 berkas `.tsx`; layar nyata: tabs (`index/activity/community/explore/more`) + stack: `login`, `register`, `onboarding`, `profile(+edit/cv)`, `agenda`, `contributions`, `checkin`, `materials`, `directory`, `forum(+slug/new/reports)`, `messages(+id)`, `notifications`, `products`, `search`, `settings-notifications`, `secretariat*` (letters/meetets/documents/draft/finalization), `admin-users`, `admin-audit`, `approvals`, `help`. Dokumen rilis Android ada (`ANDROID-SIGNING.md`, `ANDROID-PUBLIC-RELEASE.md`). **Klaim "build ≠ siap produksi" berlaku**: verifikasi APK/AAB end-to-end tidak dilakukan di sesi ini.

---

## 3. Peta rute aplikasi (ringkas; 152 halaman)

- **Publik (`/(public)` …, 33 halaman)**: landing, `[slug]` CMS, bantuan, dokumen, faq, galeri, kabar(+slug), kebijakan(+slug), kegiatan, kemitraan(+verifikasi token), komunitas(+kelola), kontak, lot/produk (+qr, pemesanan), **organisasi-baru** (onboarding mandiri, langkah 53), pelatihan, pendaftaran, privasi, profil, program, syarat, transparansi, tutorial(+slug). Plus: `/forum(+laporan/topik/tulis)`, `/gabung`, `/masuk`, `/portal`, `/reset-sandi/[token]`, `/verifikasi-email/[token]`, `/verifikasi-surat/[token]`, `/aktivasi-anggota/[token]`.
- **Privat (`/app`)**: `(area)` = anggota (7), berkas (2), bidang `[field]/[section]` (3), keuangan (15 termasuk rekonsiliasi kas-bank), pengurus (15 termasuk laporan-ai, analitik, persetujuan), pos (2), sekretariat (19: surat, notulen, arsip, ocr, sk, ekspedisi, impor, rekrutmen, verifikasi, …); `(launcher)` = 19 halaman (beranda, aktivitas, riwayat, pesan, tanya, cari, cuaca, …) + `agenda-saya`, `preferensi-email`.
- **Studio (`/studio`, 14 halaman)**: beranda, website, aplikasi, data, dashboard, workflow, organisasi, **langganan**, **pengajuan-organisasi**, tema, email, modul, rilis, tutorial.
- **Standar UX input/output V9.2 yang dipertahankan** (rujuk §11 arahan V10): `/app/profil` (output), `/app/pengaturan` (input), `/app/aktivitas`, `/app/riwayat` — tercakup di `(launcher)`.

---

## 4. Inventarisasi API (82 di `/api`)

- **Publik/berkas**: `/api/files`, `/files/[id](/share)`, `/files/share/[token]`, `/healthz`, `/cron/activity-email`.
- **Integrasi lapangan**: `/api/iot/readings` (ingest batch).
- **Mobile (45 rute)**: `session`, `register`, `home` (bootstrap + paywall langganan), `profile(+cv/media)`, `account/password`, `checkins`, `materials`, `contributions`, `tasks(+attachments/comments)`, `approvals(+decision)`, `notifications`, `push-token`, `products`, `community(+follow)`, `member/follow`, `forum(8 rute)`, `secretariat(10 rute: documents/letters/meetings + draft/finalization/handover/print)`, `admin(users/status/audit)`, `trainings/attendance`.
- **Catatan**: rute-rute `secretariat/*` mobile bergantung pada tabel `secretariat_document_print_grants` & `secretariat_document_handover_logs` yang **hilang di produksi** (§5) → rute tersebut akan gagal di produksi.

---

## 5. Rekonsiliasi migrasi (INTI TEMUAN P0)

**Tiga sejarah yang harus cocok:**
1. File repo `db/migrations/` → **127 file**.
2. Ledger aplikasi `v9.schema_migrations` → **122 entri** (produksi, dicek 30 Nov 2026).
3. Riwayat Supabase `supabase_migrations.schema_migrations` → **23 entri** bernama ad-hoc (`application_templates_0091`, `community_forum_unification_0069`, `workflow_configurations_0093`, `release_approvals_0094`, `field_task_discussion`, `member_profile_and_auto_membership`, `mobile_push_tokens`, `0072_file_blob_storage(_grant)`, …) — bukti sebagian migrasi pernah dijalankan lewat jalur Supabase dengan nama bebas.

**Diff file vs ledger `v9.schema_migrations` (presisi):**

| File di repo | Status di ledger produksi | Tabel yang dibuat | Tabel ada di produksi? |
|---|---|---|---|
| `0082_mobile_push_tokens.sql` | ADA dengan nama `0082_mobile_push_tokens` (**tanpa `.sql`** — anomali penamaan) | `v9.mobile_push_tokens` | ✅ ada |
| `0093_secretariat_document_mobile_print_grants.sql` | **TIDAK ADA** (prefix 0093 di ledger terpakai `0093_workflow_configurations.sql` — **dua file ber-prefix sama**) | `v9.secretariat_document_print_grants` | ❌ **hilang** |
| `0094_secretariat_document_handover_logs.sql` | **TIDAK ADA** (prefix 0094 terpakai `0094_release_approvals.sql` — tabrakan prefix) | `v9.secretariat_document_handover_logs` | ❌ **hilang** |
| `0117_sensor_readings.sql` | **TIDAK ADA** | `v9.sensor_devices`, `v9.sensor_readings`, `v9.sensor_alerts` | ❌ **hilang (3 tabel)** |
| `0118_field_imagery.sql` | **TIDAK ADA** | `v9.field_imagery_captures`, `v9.field_imagery_annotations` | ❌ **hilang (2 tabel)** |
| `0119_digital_payment_channels.sql` | **TIDAK ADA** | `v9.payment_channels`, `v9.payment_channel_claims` | ❌ **hilang (2 tabel)** |

**Dampak fungsional di produksi (terbukti, bukan dugaan):**

| Fitur | Kode & tes lokal | Kondisi produksi |
|---|---|---|
| Sensor IoT (ingest `/api/iot/readings`, konsol, peringatan) | ✅ hijau (`test-sensor-iot` 5/5) | ❌ **tidak berfungsi** — 3 tabel absen |
| Citra lahan/drone (capture, anotasi, statistik) | ✅ hijau (`test-citra-lahan`) | ❌ **tidak berfungsi** — 2 tabel absen |
| Pembayaran digital QRIS/VA + klaim | ✅ hijau (`test-pembayaran-digital` 5/5) | ❌ **tidak berfungsi** — 2 tabel absen |
| Cetak dokumen mobile & serah-terima dokumen | ✅ hijau (`test-mobile-secretariat-finalization*`) | ❌ **tidak berfungsi** — 2 tabel absen |
| Langganan & paywall (0120), pengajuan organisasi (0121) | ✅ hijau | ✅ **ada** (diterapkan + ledger tertulis; ditempatkan setelah lubang 0117–0119) |

**Catatan proses (jujur):** dokumen progres sesi sebelumnya (`docs/progress/RINGKASAN.md` entri langkah 49 & 51) menyatakan "migrasi 0117/0119 produksi OK". Pernyataan itu **tidak didukung kondisi database aktual** dan harus dikoreksi (aturan V10: dokumentasi wajib sesuai sistem yang benar-benar berjalan). Koreksi dilakukan bersamaan remediasi P0 setelah ada persetujuan.

**ADDENDUM — REMEDIASI P0 DILAKSANAKAN 30 November 2026 (setelah persetujuan eksplisit user):**
1. **5 migrasi diterapkan ke produksi** (`oscfapuuaeddqslahfme`) via `create_migration` transaksional (aditif: `CREATE TABLE IF NOT EXISTS` + indeks + GRANT `v9_app` + ledger `ON CONFLICT DO NOTHING`; diaudit dulu tanpa DROP/DELETE): `p0_backfill_0093_secretariat_document_mobile_print_grants`, `p0_backfill_0094_secretariat_document_handover_logs`, `p0_backfill_0117_sensor_readings`, `p0_backfill_0118_field_imagery`, `p0_backfill_0119_digital_payment_channels`.
2. **Ledger dinormalkan**: `UPDATE v9.schema_migrations SET name='0082_mobile_push_tokens.sql' WHERE name='0082_mobile_push_tokens'` (UPDATE terarah, bukan hapus).
3. **Verifikasi (query produksi, bukan klaim)**: 9 tabel kunci ADA (`sensor_devices/readings/alerts`, `field_imagery_captures/annotations`, `payment_channels/claims`, `secretariat_document_print_grants/handover_logs`); kolom `sensor_devices` & `payment_channel_claims` cocok persis file migrasi; ledger **127 entri, 127 ber-akhiran `.sql`**; diff nama ledger ↔ file `db/migrations` = **nol dua arah (127 = 127)**. Prefix ganda historis (0031/0032/0056/0085/0093/0094) tetap ada sebagai arsip — nama unik, jangan dinomori ulang; nomor migrasi berikutnya mulai 0122.
4. `supabase_migrations.schema_migrations` bertambah 5 entri `p0_backfill_*` (arsip alat; ledger kanonik tetap `v9.schema_migrations`).
5. Koreksi dokumentasi: catatan koreksi ditambahkan di `docs/progress/RINGKASAN.md` (entri 49–51) + `PLANNING.md`. Pemeriksaan parity CI = bagian Fase 3 (ADR-004/007).

**Rekomendasi remediasi P0 (status: SELESAI 30 Nov 2026 — lihat ADDENDUM di atas; teks asli dipertahankan sebagai arsip):**
1. Jalankan `0117`, `0118`, `0119`, `0093_secretariat_document_mobile_print_grants`, `0094_secretariat_document_handover_logs` di produksi (semua idempoten `IF NOT EXISTS` + ledger `ON CONFLICT DO NOTHING`), urut sesuai dependensi, dengan validation query per file.
2. Perbaiki entri ledger `0082_mobile_push_tokens` → nama ber-akhiran `.sql` (UPDATE terarah, bukan hapus).
3. Kebijakan penomoran migrasi: larangan prefix ganda; tambah pemeriksaan CI (`verify-migration-parity` membandingkan file ↔ ledger).
4. Koreksi RINGKASAN (langkah 49/51) setelah remediasi terverifikasi.

---

## 6. Inventarisasi database produksi (Supabase `srikandi-buana`, ref `oscfapuuaeddqslahfme`)

**Schema & tabel (BASE TABLE):**

| Schema | Tabel | Keterangan |
|---|---|---|
| `v9` | **126** | schema aplikasi utama |
| `komunitas` | 14 | **legacy aktif** — forum/komunitas lama masih dipakai kode (topik, suka, balasan, kategori, ikuti_pengguna, ikuti_kategori, anggota_komunitas — ratusan referensi di `src/`) |
| `pesan` | 14 | **legacy aktif** — chat (pesan, peserta, percakapan, `langganan_push` untuk web-push) |
| `net` | 2 | Supabase internal (network) |
| `auth` | 27 | Supabase Auth infra — **tidak dipakai aplikasi V9** (autentikasi kustom; lihat §8) |
| `storage` | 10 | Supabase Storage infra |
| `realtime` / `vault` / `supabase_migrations` | 3 / 1 / 1 | infra Supabase |
| **Total "tabel aplikasi" (v9+komunitas+pesan+net)** | **156** | **cocok dengan baseline "~156"** |

**Objek `v9` lain:** 53 fungsi, 50 trigger, 0 view. Guard trigger (audit/integritas) aktif sesuai pola migrasi.

**Grants & RLS (bukti query):** `relrowsecurity` = 0 aktif / 126 mati; `information_schema.role_table_grants` ke `anon`+`authenticated` = **0**. Role database: `anon, authenticated, authenticator, dashboard_user, postgres, service_role, v9_app`. **Kesimpulan hati-hati (sesuai baseline §2.10): RLS mati ≠ data publik** — tidak ada grant tabel ke role API publik; koneksi aplikasi memakai role `v9_app` dari runtime server.

**Volume data (30 Nov 2026):** 1 organisasi (`srikandi-buana`, id `608ca078-…`), 5 akun pengguna (4 aktif), 6 orang, 4 keanggotaan, 5 penugasan peran aktif, 165 baris `audit_events`, 1 langganan (Lembaga pendiri, tanpa batas waktu).

**Tabel-tabel kunci `v9` yang terkonfirmasi ADA** (sampel 126): `organizations`, `organization_units`, `organization_subscriptions`, `organization_applications`, `people`, `user_accounts`, `sessions`, `memberships`, `membership_interests`, `role_assignments`, `audit_events`, `field_applications`, `field_*` (programs/tasks/forms/budgets/…), `finance_*` (jurnal/kas/buku-besar/invoice/anggaran/tutup-buku — 20+ tabel), `business_*` (produk/lot/pesanan/pembayaran — 15 tabel), `secretariat_*` (surat/notulen/arsip/dokumen — 13 tabel), `training_*`, `tanya_*`, `analytics_runs`, `document_ocr_runs`, `report_drafts`, `member_checkins`, `mobile_push_tokens`, `file_assets`, `file_blobs`, `website_pages`, `workflow_configurations`, `system_settings`, `login_rate_limits`, `password_reset_tokens`, `bootstrap_state`.

---

## 7. Peta deployment & integrasi (Vercel + GitHub)

**Rantai (terbukti):** GitHub `srikandi-buana/srikandibuana` (repoId 1469689316) `main` → Vercel project `prj_KVLzV6Ed4T1AonW7w2Y6bfA55ImP` (team `team_oUvfsgMLisaJRWSeIDCNbqWq`, nama `srikandi-buana`, framework `nextjs`, build turbopack, Node **26.x**, region `sin1`) → runtime Next.js (LAMBAS) → `V9_DATABASE_URL` → Postgres Supabase `srikandi-buana`.

- **Deployment produksi aktif saat audit**: `dpl_CvRugSVzuUvXoqgRkphvYdXMU65R` — READY + PROMOTED, commit `5dd5ae2` (PR #274), alias `srikandibuana.vercel.app`.
- **Cron**: `/api/cron/activity-email` — `0 1 * * *` (harian 01:00 UTC).
- **Env var APLIKASI yang terlihat (NAMA saja; nilai TIDAK dibaca/ditampilkan)**: `V9_DATABASE_URL`, `V9_HASH_PEPPER`, `APP_URL`, `CRON_SECRET`, `MEMBER_ACTIVATION_ORIGIN`, `DOCUMENT_VERIFICATION_ORIGIN`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `SMTP_PORT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Ditambah set bernama Neon/Postgres: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_*` (6), `PG*` (4), `NEON_AUTH_BASE_URL`, `NEON_PROJECT_ID`, `NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`, `VITE_NEON_AUTH_URL`.
- **Pembuktian pemakaian**: kode aplikasi **hanya membaca `V9_DATABASE_URL`** untuk database (`src/lib/db.ts`, 3 referensi). Pemakaian set variabel Neon/Postgres lainnya **tidak terbaca oleh kode `src/`** → pemetaan per variabel = **DECISION PENDING** (bisa untuk infrastruktur Supabase↔Neon bridge/opsi lama — jangan dihapus sebelum diverifikasi, sesuai aturan §18.6).
- **Kredensial yang TIDAK terlihat sebagai env**: Cloudinary (kunci ada di tempat lain — kemungkinan `system_settings`; INVESTIGATE) dan **LLM API** (tidak ada env kunci → fitur Tanya Srikandi/analitik AI di produksi berjalan pada mode "unavailable" yang jujur — konsisten dengan desain klien LLM yang melaporkan apa adanya).
- **Integrasi eksternal aktif (kode)**: Gmail SMTP (email aktivasi/notifikasi), web-push VAPID (`pesan.langganan_push`), Expo push (`v9.mobile_push_tokens`), Cloudinary (aset berkas), ingest IoT Bearer, cuaca (modul eksternal, fallback manual), LLM API (opsional).

---

## 8. Autentikasi & otorisasi — kondisi aktual (ringkas)

- **Autentikasi V9 kustom** (terverifikasi dari kode): `v9.user_accounts` + `v9.sessions` (cookie `SESSION_COOKIE`), hash kata sandi scrypt (`src/lib/password`) + pepper `V9_HASH_PEPPER`, verifikasi email + reset token (`password_reset_tokens`), rate-limit login (`login_rate_limits`), kompatibilitas legacy (`0020`). **Supabase Auth / Neon Auth TIDAK dipakai sebagai pengganti** — sesuai larangan baseline.
- **Identitas**: `person → account → role_assignments (role_key + scope organization/unit/self + field_key + delegated_powers) → AppIdentity{userId, organizationId, memberId, role, scope, permissions}`; 13 peran (super_admin platform-wildcard, platform_admin, organization_admin, chair, secretary, treasurer, field_coordinator, field_staff, cashier, member, government/ngo/partner_viewer); `can(identity, permission)` + `requireIdentity(permission)` di **setiap server action** (pola konsisten; 85 file aksi).
- **Pemisahan konsep** (§3.3 mandat): person/membership/role/scope sudah terpisah di skema; `member_number` melekat keanggotaan bukan identitas. Audit awal: **cek-tembak silang (IDOR/cross-scope/cross-role) belum dilakukan menyeluruh** → bagian dari Security Assessment (Phase 2/6), bukan dari baseline ini.

---

## 9. Kegagalan runtime & QA yang diketahui (jujur)

Basis: sapuan penuh terakhir `scripts/test-*.mjs` pada kode `0aab0e6` (identik kode dengan `5dd5ae2`):
- **13 tes gagal = kumpulan lama yang sama dengan base** (bukan regresi): 12 tes responsif bergantung `.cache/responsive-test` yang tidak ada di lingkungan ini (`test-responsive-pages`, `test-*-responsive`, `test-document-layout`, `test-document-endorsement-layout`, `test-form-interactions`) + `test-studio-templates` (gagal juga di base). `test-tanya-srikandi` flaky (kadang lulus).
- 100 tes lain hijau **di lingkungan PGlite lokal** — yang §5 buktikan **tidak menjamin kondisi produksi** (tes membangun skema sendiri dari file migrasi, sehingga lubang parity tidak terlihat oleh tes). **Pelajaran untuk fondasi V10: butuh "parity test" yang membandingkan skema produksi dengan hasil rantai migrasi.**
- `tsc` 0 error; `next build` sukses — **build sukses ≠ sistem sehat** (aturan §18.11), dibuktikan §5.

---

## 10. Klasifikasi awal RETAIN/REFACTOR/… (masukan Phase 1; keputusan penuh di V10_ARCHITECTURE_DECISION_RECORD)

| Area | Klasifikasi awal | Alasan ringkas |
|---|---|---|
| Rantai migrasi + ledger `v9.schema_migrations` + ritme uji PGlite | **RETAIN + REFACTOR** (paritas) | Fondasi disiplin yang baik; perlu parity-check vs produksi |
| Guard server-side `requireIdentity` + audit CTE | **RETAIN** | Pola konsisten & teruji di 85 aksi |
| Auth kustom V9 (sesi, scrypt, pepper) | **RETAIN** (audit lanjutan Phase 2) | Larangan mengganti; fondasi memadai |
| Schema legacy `komunitas.*` & `pesan.*` | **MIGRATE (bertahap) / DECISION PENDING** | Masih dipakai ratusan titik; migrasi ke `v9` = program besar — butuh pemetaan domain (Phase 1) |
| Migrasi 0117–0119 + 0093/0094 tertunda | **REBUILD-APPLY (P0)** | Terbukti absen di produksi |
| Dua sejarah migrasi (v9 + supabase_migrations) | **CONSOLIDATE** | Satu sumber kebenaran |
| UI V9.2 (`sb-*`, shell, launcher) | **RETAIN + REFACTOR** per spesifikasi UX Phase 2 | Design system sudah ada token-nya; perlu formalisasi |
| Fitur AI (Tanya/laporan/analitik) | **RETAIN** dengan mode unavailable jujur | Tanpa kunci LLM di produksi — perilaku honest-state benar |
| Responsif/tes layout | **REFACTOR** harness | Butuh dependensi `.cache/responsive-test` — matikan/beri stub di CI |

---

## 11. Limitasi & DECISION PENDING (bukti yang masih diperlukan)

1. **Project Neon** (perintah baseline §2.11): tidak ada konektor Neon di sesi ini — **tidak ada klaim** status branch/schema; perlu akses manual/dashboard sebelum keputusan MIGRATE/DEPRECATE apa pun. Tidak boleh dihapus.
2. **Supabase `srikandi-buana-mobile-qa`**: tidak dapat diquery (tidak ada ref yang tersedia) — perlu ref project untuk audit setara.
3. **Nilai env var & kredensial**: sengaja tidak dibaca; pemetaan pemakaian per variabel Neon/Postgres = pending (kode hanya membuktikan `V9_DATABASE_URL`, `V9_HASH_PEPPER`, `GMAIL_*`, `VAPID_*`, origin verifikasi).
4. **Uji beban, uji keamanan penetrasi, verifikasi APK/AAB end-to-end**: belum dilakukan (Phase 6).
5. **Domain kustom** di luar `*.vercel.app`: belum didaftarkan (cek `list_project_domains` saat Phase 7).
6. **Strategi backup/recovery Supabase**: belum diverifikasi (Phase 7 wajib sebelum migrasi produksi apa pun).

---

## 12. Register risiko awal (Risk Register ringkas)

| ID | Risiko | Dampak | Peluang | Mitigasi awal |
|---|---|---|---|---|
| R-01 | Fitur langkah 49–51 + cetak/serah-terima dokumen rusak di produksi (tabel absen) | Tinggi (janji produk tidak terpenuhi) | Pasti (sudah terjadi) | Remediasi P0 §5 setelah persetujuan; parity test di CI |
| R-02 | Dokumentasi klaim vs realitas (RINGKASAN 49/51) menyesatkan pemangku | Sedang | Pasti | Koreksi bersama remediasi; aturan "klaim butuh query bukti" |
| R-03 | Dua sejarah migrasi → drift makin lebar | Sedang | Tinggi | CONSOLIDATE di Phase 1/3 |
| R-04 | Schema legacy `komunitas`/`pesan` tak terpetakan ownership | Sedang | Tinggi | Pemetaan domain Phase 1 sebelum sentuh |
| R-05 | Tes hijau memberi rasa aman palsu (parity tak teruji) | Tinggi | Pasti | Parity test produksi-vs-rantai; jangan andalkan build/tes lokal saja |
| R-06 | Variabel env Neon/Postgres tak dikenal dipakai komponen tak terlihat | Rendah–Sedang | Sedang | Audit pemakaian bertahap; jangan hapus |

---

## 13. Cara reproduksi bukti (audit trail)

- Inventaris kode: `find src/app -name 'page.tsx' | wc -l` (152), `find src/app -name 'route.ts'` (89; 82 `/api`), `ls db/migrations/*.sql | wc -l` (127), `ls scripts/test-*.mjs | wc -l` (100).
- Ledger vs file: `comm` antara `ls db/migrations/` dan daftar `v9.schema_migrations.name` (query `string_agg`) → 6 vs 1 selisih (§5).
- Tabel hilang: `information_schema.tables` untuk 11 nama tabel kunci → hanya 3 ada (§5/§6).
- RLS/grants: `pg_class.relrowsecurity` (0/126) + `role_table_grants` anon/authenticated (0).
- Deployment: `list_deployments` Vercel (project `prj_KVLzV6Ed4T1AonW7w2Y6bfA55ImP`, target production) → `dpl_CvRugSVzuUvXoqgRkphvYdXMU65R` @ `5dd5ae2`.
- Env nama: metadata deployment (array `env`, nama saja) + grep `process.env.[A-Z0-9_]+` pada `src/lib`.

---

## 14. Langkah berikutnya (menuju Phase 1)

1. **Persetujuan eksplisit** untuk remediasi P0 §5 (menjalankan 5 migrasi tertunda + perbaikan nama ledger 0082) — **menunggu instruksi**; tanpa itu tidak ada perubahan produksi.
2. **Phase 1 — V10_ARCHITECTURE_DECISION_RECORD**: domain mapping, ownership data (termasuk `komunitas`/`pesan`), keputusan authz, strategi database & konsolidasi migrasi, batas modul, arsitektur navigasi publik/privat/mobile, klasifikasi RETAIN/REFACTOR/REBUILD/CONSOLIDATE/DEPRECATE/MIGRATE/INVESTIGATE penuh per §3 mandat.
3. Pemeriksaan manual yang tidak mungkin dilakukan dari sesi ini: Neon projects, Supabase mobile-QA, domain kustom, backup (§11).

*Dokumen ini adalah bukti keadaan per 30 Nov 2026. Setiap angka dapat direproduksi dengan perintah pada §13. Jika dokumen lain bertentangan dengan dokumen ini, gunakan bukti runtime.*
