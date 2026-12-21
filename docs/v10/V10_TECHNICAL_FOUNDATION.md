# V10_TECHNICAL_FOUNDATION.md — Fondasi Teknis Srikandi Buana V10.0

**Fase:** 3 — Technical Foundation (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Status:** AKTIF — dasar implementasi Fase 4+. Dokumen ≠ implementasi; setiap keputusan punya bukti.
**Basis:** [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) (PR #275 + addendum #278) · [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) (PR #276) · [`V10_PRODUCT_UX_SPECIFICATION.md`](./V10_PRODUCT_UX_SPECIFICATION.md) (PR #277).
**Pasangan wajib:** [`V10_TECHNICAL_STANDARDS.md`](./V10_TECHNICAL_STANDARDS.md) — aturan wajib semua kontributor.

---

## 1. Source of truth per konsep

Setiap konsep punya **satu** tabel/sumber kanonik. Akses lintas domain hanya lewat aksi server domain pemilik (ADR-005).

| Konsep | Sumber kanonik | Domain | Aturan |
|---|---|---|---|
| **Identity** (siapa) | `v9.people` (orang) + `v9.user_accounts` (akun) + `v9.sessions` | D1 | Identitas ≠ akun ≠ keanggotaan; `user_accounts.id` = subjek audit/otorisasi |
| **Organization** | `v9.organizations` + `v9.organization_units` | D2 | Semua data operasional ber-scope `organization_id` (wajib di setiap query) |
| **Membership** (hubungan) | `v9.memberships` + `v9.membership_interests` | D1 | `member_number` melekat keanggotaan, bukan identitas (mandat §3.3) |
| **Permission** | `v9.role_assignments` (`role_key`, `scope`, `field_key`, `delegated_powers`) | D1 | Satu sumber = matrix di `V10_TECHNICAL_STANDARDS.md` §4; `requireIdentity(permission)` di setiap aksi |
| **Workflow** | `v9.workflow_configurations` + `v9.workplan_*` + `v9.approval_delegations` | D7 | Perubahan workflow = aksi tercatat; delegasi selalu ber-jejak |
| **Content** | `v9.website_pages` (publik) + tabel konten per domain (`training_tutorials`, `secretariat_documents`, …) | D10/D6/D9 | Konten publik punya pemilik + tanggal perbarui |
| **File** | `v9.file_assets` (metadata + tanda tangan) + `v9.file_blobs` (isi) + Cloudinary (aset media) | D12 | Satu pipeline unggah (`POST /api/files`); kategori wajib; aset tak dipakai ≥2 capture = aturan domain terkait |
| **Notification** | `v9.notification*` + `v9.notification_delivery_log` (0111) + `pesan.langganan_push` (web-push legacy) + `v9.mobile_push_tokens` | D8/D12 | **Setiap notifikasi wajib punya sumber kejadian** (baris data pemicu) + `occurred_at` |
| **Transaction** (uang) | `v9.finance_*` (jurnal/kas/buku besar/invoice/anggaran/tutup buku) + `v9.business_order_payments` + `v9.payment_channel_claims` | D3/D4 | Klaim ≠ pembayaran; setiap mutasi kas = jejak `audit_events` + kuitansi |
| **Audit** | `v9.audit_events` (`occurred_at`, sebelum-sesudah, aktor) | D12/infra | Wajib untuk semua aksi berdampak; tanpa DELETE riwayat |
| **Analytics** | `v9.analytics_runs` + `v9.report_drafts` + `v9.dashboard_layouts` | D7 | **Setiap angka dashboard = query yang dapat ditelusuri** (periode + sumber); draf AI ≠ keputusan |
| **Configuration** | `v9.system_settings` + `v9.studio_*` + `src/config/*` (kode) | D12 | Konfigurasi berdampak-luas: konfirmasi + pratinjau + audit; env var = rahasia operasional, bukan konfigurasi produk |

---

## 2. Kontrak lama yang WAJIB dipertahankan (tanpa perubahan melanggar)

| Kontrak | Isi | Pemelihara |
|---|---|---|
| **API mobile** | 52 endpoint `/api/mobile/*` (session, register, home, profile, checkins, materials, contributions, tasks, approvals, notifications, push-token, products, community, forum×8, secretariat×10, admin×3, trainings) | Perubahan = versi baru + kompatibilitas mundur; uji kontrak di `scripts/test-mobile-*` |
| **Deep link** | Notifikasi/email → langsung ke objek sumber (aturan #3 UX); token verifikasi: `/aktivasi-anggota/[token]`, `/verifikasi-email/[token]`, `/verifikasi-surat/[token]`, `/kemitraan/verifikasi/[token]`, `/reset-sandi/[token]` | Jangan ubah bentuk URL tanpa pengalihan |
| **Format berkas** | PDF dokumen/surat/laporan (dengan verifikasi hash), CSV/XLSX ekspor keuangan & data, gambar bukti (JPEG/PNG), JSON API | Perubahan format = dokumen versi + penerimaan lama tetap terbaca |
| **Identifier** | `ORG-TAHUN-NOMOR` (pengajuan organisasi), `PR-YYYY-NNNNNN` (pengadaan), `field_key` (bidang, unik per-organisasi sejak 0121), `member_number`, nomor surat, `device_code` sensor, token `sens_*` (hanya hash disimpan) | Jangan ganti pola; data historis = arsip abadi |
| **Data historis** | Seluruh isi `v9.*` + legacy `komunitas.*`/`pesan.*` + `audit_events` | **Tanpa DELETE** (aturan §18.2); koreksi = entri baru + jejak |
| **Sesi & cookie** | `SESSION_COOKIE`, pola login/reset/verifikasi email | Ikut ADR-001 (RETAIN) |
| **Cron** | `/api/cron/activity-email` harian 01:00 UTC | Jangan ubah jadwal tanpa catatan operasional |

---

## 3. Teknologi frontend

| Aspek | Keputusan | Bukti/kondisi kini |
|---|---|---|
| Web | Next.js `^16.4.6` + React `19.2.0` + TS `5.9.3`, App Router, server actions | produksi berjalan |
| Mobile | Expo `~58.1.3` (React Native, react `19.3.0`), Expo Router, TS `~6.0.3` | `apps/mobile` 49 tsx |
| Design system | Kit `sb-*` berbasis token (warna/jarak/Tone `success\|warning\|danger\|info\|neutral\|accent`), komponen domain (`field-*`, `business-*`, `crud-tables`, `data-table`, shell `app-shell`/`core-shell`) | **REFACTOR Fase 5**: tambah `sb-skeleton`, `sb-empty`, `sb-error-state`, `sb-offline-banner`, `sb-sync-status` (spesifikasi §7 UX) |
| Aksesibilitas | WCAG 2.2 AA (baseline UX §8) | ARIA ±377 pemakaian; checklist per layar |
| State management | Server state = server components + actions (tanpa store global); state lokal form; cache router Next.js | hindari state global yang menyimpan data server |
| Form handling | Server action + validasi ganda (client UX + server otoritatif); error inline + ringkasan (§7.7 UX) | pola konsisten 85 aksi |
| Data fetching | Server components untuk baca; `fetch` route handler untuk polling/bridge (mis. sensor 30 dtk); mobile = REST `/api/mobile/*` | tanpa GraphQL |
| Testing | `scripts/test-*.mjs` (100) + `scripts/verify-*.mjs` (41) berbasis **PGlite** + harness `fresh-install-schema.mjs`; uji layar responsif (12, butuh `.cache/responsive-test`) | **parity tool**: `scripts/verify-migration-parity.mjs` (baru, §6) |
| Observability | `audit_events` (bisnis), `notification_delivery_log` (pengiriman), log Vercel (runtime), `analytics_runs` (analitik) | error ID di pesan error pengguna (§7.3 UX) |

---

## 4. Teknologi backend

| Aspek | Keputusan |
|---|---|
| Routing | Route handler `/api/*` (82) untuk API/publik/cron/iot; server components + actions untuk UI privat; tanpa middleware otorisasi (guard di tiap aksi — ADR-002) |
| Service layer | Modul `src/lib/<domain>/` (120 berkas); fungsi murni teruji + aksi server sebagai gerbang |
| Transaction boundary | **Satu pernyataan SQL** = satu batas transaksi (CTE atomik; pola provisioning 0121). Multi-aksi = beberapa pernyataan berurutan dengan kegagalan eksplisit; jangan andalkan transaksi diam-diam lintas pernyataan |
| Validation | Zod/skema manual di aksi (server otoritatif) + validasi UI; parameter SQL **wajib bertipe** (`::text` dll.); `jsonb_to_recordset` cocokkan KEY case-sensitive → nama record quoted camelCase |
| Authorization | `requireIdentity(permission)` + `can()` per aksi; scope org/unit/self/field; penerima ≠ pembuat untuk persetujuan/klaim; matrix = `V10_TECHNICAL_STANDARDS.md` §4 |
| Error handling | Pesan bahasa manusia (tanpa stack/SQL ke pengguna); kegagalan parsial dilaporkan per bagian (§7.4 UX); angka/hasil jujur (tanpa default palsu) |
| Logging | `audit_events` untuk dampak bisnis (kolom `occurred_at`); console terstruktur untuk runtime; **tanpa rahasia** di log |
| Background job | Vercel Cron (`/api/cron/activity-email`); tanpa queue eksternal; job baru = cron route + uji idempoten |
| Email | Gmail SMTP (`GMAIL_USER`/`GMAIL_APP_PASSWORD`/`SMTP_PORT`), outbox `activity_email_outbox` + kontrol `activity_email_controls` |
| File processing | Pipeline `POST /api/files` (tanda tangan berkas, kategori, batas ukuran); Cloudinary untuk media; OCR dokumen (`document_ocr_runs`); PDF generator sekretariat |
| Integrasi | Ingest IoT (`POST /api/iot/readings`, Bearer perangkat); LLM API (`src/lib/llm.ts` — **mode unavailable jujur** bila tanpa kunci); cuaca (fallback manual); web-push VAPID; Expo push |

---

## 5. Strategi database

| Aspek | Kebijakan |
|---|---|
| Schema ownership | `v9` = kanonik (owner per domain, ADR §2). `komunitas.*`/`pesan.*` = legacy D8 dalam masa **MIGRATE** (ADR-008) — jangan ditambah objek baru di sana. `auth/storage/realtime/net/vault` = infrastruktur Supabase, jangan sentuh |
| Naming convention | Tabel `snake_case` jamak; kolom `snake_case`; indeks `<tabel>_<kolom>_idx`; trigger/function deskriptif; migrasi **`NNNN_snake_case.sql` dengan nomor unik menaik — berikutnya `0122`**; nama ledger **WAJIB identik dengan nama file termasuk `.sql`** |
| Migration policy | (1) idempoten (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`); (2) **self-registration ledger wajib** — setiap file mengakhiri `INSERT INTO v9.schema_migrations(name, checksum) VALUES ('<nama-file>.sql', 'sha256:<slug>') ON CONFLICT (name) DO NOTHING;`; (3) aditif — **tanpa DROP/DELETE/TRUNCATE**; perubahan struktur = fase terpisah yang disetujui; (4) `scripts/verify-migration-parity.mjs` wajib hijau; (5) prefix ganda historis (0031/0032/0056/0085/0093/0094) = arsip, **jangan dinomori ulang** |
| Seed strategy | Seed pendiri bersifat idempoten & tercatat (pola `organization_subscriptions` langganan pendiri); seed data contoh = terpisah jelas dan tidak pernah masuk produksi tanpa keputusan |
| Soft delete / arsip | **Tanpa DELETE data** (aturan §18.2): status aktif/pensiun/ditutup + alasan; arsip = baris tetap ada (pola `finance_account_cash_register_archive_guard`) |
| Retensi | `audit_events`, transaksi keuangan, dokumen = abadi. Retensi chat/forum = **DECISION PENDING** (open question §9.6 UX) |
| Backup / restore | **Gerbang produksi** (ADR-003): backup/PITR Supabase wajib diverifikasi sebelum rilis Fase 7 (DECISION PENDING #10). Restore drill = bagian Fase 7 |
| Index policy | Indeks = bagian dari file migrasi (bukan tambahan terpisah); partial index untuk antrian (`WHERE closed_at IS NULL` dsb.); ukuran ulang indeks saat volume > 1 juta baris (Fase 6 beban) |
| Keamanan | RLS `v9` **nonaktif + 0 grant anon/authenticated** = baseline aman (bukti Fase 0); monitor di parity check; aktifkan RLS hanya dengan policy design + uji (aturan §18.7). Semua koneksi aplikasi = role `v9_app` |

---

## 6. Alat parity migrasi (hasil nyata Fase 3)

**`scripts/verify-migration-parity.mjs`** (dihijaukan 30 Nov 2026):
```
node scripts/verify-migration-parity.mjs                     # rantai lokal: file == ledger, semua .sql
node scripts/verify-migration-parity.mjs --ledger nama.txt   # runbook produksi: ekspor nama ledger vs file repo
```
- **Temuan pertama alat ini (bukti nilai gerbang):** 19 file tidak self-register dengan benar — 11 tanpa INSERT ledger + 8 menulis nama tanpa `.sql` (akar anomali `0082`). Dinormalkan dengan checksum persis produksi (19 file, hanya baris ledger, nol perubahan skema); `test-fresh-install.mjs` tetap PASS (127 file dari DB kosong).
- **Runbook rilis (Fase 7):** `SELECT name FROM v9.schema_migrations` di produksi → simpan per baris → jalankan mode `--ledger` → **wajib diff nol** sebelum/sesudah deploy.

---

## 7. Fondasi permission (ringkas; detail aturan = Standards §4)

- 13 `roleKey` × scope (`platform` wildcard, `organization`, `unit`, `self`, `field:<bidang>`) + `delegated_powers` (delegasi tercatat).
- Pola: `requireIdentity('<izin>')` di **setiap** server action; `can(identity, '<izin>')` untuk UI (menyembunyikan ≠ mengamankan — server tetap otoritatif).
- Pemisahan tugas permanen: pendaftar ≠ penyetuju; penerima klaim ≠ verifikator klaim; creator ≠ verifier untuk aksi produksi.
- Permission matrix resmi + cara menambah izin baru: `V10_TECHNICAL_STANDARDS.md` §4.

---

## 8. DECISION PENDING (lanjutan + baru)

| # | Item | Bukti yang diperlukan | Sumber |
|---|---|---|---|
| 1 | Backup/PITR Supabase + restore drill | konfigurasi backup + uji restore | ADR §5 #10 (gerbang Fase 7) |
| 2 | Peran env `NEON_*`/`POSTGRES_*` | riwayat env Vercel, dashboard Neon | ADR §5 #2 |
| 3 | Project Neon & Supabase `srikandi-buana-mobile-qa` | akses dashboard / project_ref | ADR §5 #3–4 |
| 4 | Kredensial Cloudinary (lokasi) | telusuri `system_settings`/runtime | ADR §5 #5 |
| 5 | Kunci LLM API (aktifkan atau pertahankan honest-mode) | keputusan bisnis | ADR §5 #6 |
| 6 | Environment staging/QA | persetujuan DB kedua | ADR §5 #7 |
| 7 | Retensi chat/forum | kebijakan organisasi | UX §9.6 |
| 8 | Observability lanjutan (error tracking eksternal?) | keputusan biaya vs kebutuhan | baru — cukup audit_events + log Vercel untuk V10.0 |

---

## 9. Dokumen terkait

- [`V10_TECHNICAL_STANDARDS.md`](./V10_TECHNICAL_STANDARDS.md) — aturan wajib kontributor (pasangan dokumen ini).
- [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) — ADR-001…009 + domain D1–D12 + klasifikasi rebuild.
- [`V10_PRODUCT_UX_SPECIFICATION.md`](./V10_PRODUCT_UX_SPECIFICATION.md) — state model, role/task matrix, daftar periksa layar siap.
- Menyusul: `V10_DOMAIN_*` (Fase 4), `V10_MOBILE_*` (Fase 5), `V10_QA_*`/`V10_SECURITY_ASSESSMENT.md` (Fase 6), `V10_RELEASE_*`/`V10_OPERATIONS_RUNBOOK.md` (Fase 7), `V10_GOVERNANCE_DECISIONS.md` (Fase 8).

*Fondasi ini sah untuk Fase 4. Perubahan atas fondasi = dokumen ini direvisi lebih dulu, lalu kode.*
