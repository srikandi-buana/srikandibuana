# V10_ARCHITECTURE_DECISION_RECORD.md — Keputusan Arsitektur Srikandi Buana V10.0

**Fase:** 1 — Architecture Decision Record (Master Execution Prompt V10.0)
**Tanggal:** 30 November 2026 · **Status:** AKTIF (dokumen keputusan; implementasi menyusul per fase)
**Basis bukti:** [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) (PR #275, merge `6e7f138`) + inventaris kode 30 Nov 2026.
**Prinsip dokumen ini:** setiap keputusan = keputusan, **bukan implementasi**. Baris yang bertanda `DECISION PENDING` sengaja belum diputuskan dan disebutkan bukti yang diperlukan. Membuat dokumen ini **tidak mengubah arsitektur produksi** (aturan §18.9/§18.15).

**Skala biaya** (perkiraan, bukan komitmen): **S** ≤ 1 hari kerja · **M** 2–5 hari · **L** > 1 minggu.

---

## 0. Ringkasan keputusan

| ADR | Subjek | Keputusan | Klasifikasi | Biaya |
|---|---|---|---|---|
| 001 | Autentikasi | **Pertahankan auth kustom V9** (sesi + scrypt + pepper) | RETAIN | S (audit) |
| 002 | Otorisasi | **Pertahankan `requireIdentity`/`can` + role_assignments**; formalisasi permission matrix | RETAIN + REFACTOR | M |
| 003 | Database utama | **Supabase Postgres `srikandi-buana` via `V9_DATABASE_URL`** sebagai satu-satunya database aplikasi | RETAIN | S |
| 004 | Deployment | **GitHub `main` → Vercel** + aturan rilis terkendali (migrasi duluan, parity gate) | RETAIN + REFACTOR | M |
| 005 | Arsitektur | **Modular monolith** dengan batas domain per §1 | RETAIN | S (konvensi) |
| 006 | Navigasi | **Pertahankan prinsip V9.2** (pemisahan input/output; publik/privat/mobile) | RETAIN | S |
| 007 | Migrasi DB | **Satu sumber kebenaran `v9.schema_migrations`** + parity check CI + naming ketat | REFACTOR | M |
| 008 | Schema legacy `komunitas.*`/`pesan.*` | **MIGRATE bertahap ke `v9`** (tanpa drop; kompatibilitas selama transisi) | MIGRATE | L |
| 009 | Pembayaran | **Integrasikan `payment_channels` (0119) ke alur `business_payments`** yang sudah ada | INVESTIGATE → CONSOLIDATE | M |

---

## 1. Domain boundary & peta domain (bounded contexts)

Sumber: 85 server actions, 82 route `/api`, 152 halaman, 126 tabel `v9`. Batas domain dipakai untuk ownership kode, uji, dan urutan rebuild (Fase 4–5) — **bukan** pemisahan deploy (tetap monolit).

| # | Domain | Cakupan fungsional | Aksi server (contoh) | Tabel inti `v9` | Layar mobile |
|---|---|---|---|---|---|
| D1 | **Identitas & Keanggotaan** | registrasi, login, verifikasi email, aktivasi anggota, profil orang, keanggotaan, peran, onboarding organisasi | `auth`, `register-account`, `gabung-registration`, `membership*`, `member-*`, `registration-pathways`, `portal-grants`, `management-assignments`, `onboarding-organisasi` | `user_accounts`, `sessions`, `people`, `memberships`, `membership_interests`, `role_assignments`, `organization_applications`, `password_reset_tokens`, `login_rate_limits` | `login`, `register`, `onboarding`, `profile*`, `admin-users` |
| D2 | **Organisasi & Struktur** | organisasi, unit, pengaturan dasar | `studio-units`, `account-settings` | `organizations`, `organization_units`, `organization_subscriptions`, `system_settings` | `settings-*` |
| D3 | **Keuangan** | jurnal, kas, buku besar, invoice, anggaran, tutup buku, LPJ/RAT, rekonsiliasi bank, bukti | `finance*` (7), `bank-reconciliation` | `finance_*` (≈20 tabel: jurnal/kas/invoice/anggaran/tutup-buku/evidence) | `contributions` |
| D4 | **Unit Usaha (Bisnis)** | katalog, inventori, lot, pesanan, pembayaran pesanan, mitra/afiliasi, pembelian pemasok | `business*` (7) | `products`, `product_variants`, `product_lots`, `product_orders`, `business_order_payment*` (receipts/posting/returns/idempotency), `sales_partners`, `purchases` | `products` |
| D5 | **Bidang & Operasi Lapangan** | program/tugas/anggaran/hasil lapangan, formulir, citra lahan, sensor IoT, check-in | `field-*` (6), `agriculture`, `citra-lahan`, `sensor`, `member-tasks` | `field_*` (program/tasks/forms/budgets/documents), `field_imagery_*`, `sensor_*`, `member_checkins` | `checkin`, `tasks`, `materials` |
| D6 | **Sekretariat & Dokumen** | surat masuk/keluar, disposisi, koreksi, notulen, arsip, dokumen final, OCR, serah-terima, cetak mobile | `secretariat-*` (7), `document-endorsements`, `ocr-dokumen`, `forms` | `secretariat_*` (≈13), `document_ocr_runs`, `secretariat_document_print_grants`, `secretariat_document_handover_logs` | `secretariat*` (6 layar) |
| D7 | **Pengurus, Perencanaan & Analitik** | tugas pengurus, rencana kerja + persetujuan, delegasi, analitik, laporan AI, tata letak dashboard | `management-tasks`, `workplan-approvals`, `approval-delegations`, `analitik`, `laporan-ai`, `dashboard-layouts`, `workspace-density` | `workplan*`, `analytics_runs`, `report_drafts`, `dashboard_layouts` | `approvals` |
| D8 | **Komunitas & Komunikasi** | forum, komunitas, suka/balasan, chat/pesan, notifikasi, web-push | `komunitas`, `komunitas-kelola`, `forum`, `pesan-bidang`, `notifications` | **legacy**: `komunitas.*` (14), `pesan.*` (14, termasuk `langganan_push`); `v9.notification*` | `community*`, `messages*`, `notifications`, `forum*` |
| D9 | **Pelatihan** | pelatihan, tutorial, kehadiran | `training`, `training-tutorials`, `member-training` | `training_*` | `trainings/attendance` |
| D10 | **Situs Publik & CMS** | landing, halaman CMS, kabar, kebijakan, FAQ, galeri, transparansi, kontak, kemitraan, verifikasi surat/anggota | `public-*`, `website-pages`, `login-page-content`, `public-policies`, `partnership-inquiries` | `website_pages`, `partnership_inquiries` | — (web) |
| D11 | **Asisten AI (Tanya Srikandi)** | tanya-jawab, ringkasan, analitik generatif, laporan AI | `tanya-srikandi`, `laporan-ai` | `tanya_*` | `tanya` |
| D12 | **Platform & Studio** | konfigurasi aplikasi, tema, modul, workflow, template, rilis, langganan platform, ekspor data, email engine | `studio-*` (7), `design-theme`, `editor-media`, `email-controls`, `activity-email`, `launcher-layout`, `langganan` | `studio_*`, `workflow_configurations`, `application_templates`, `file_assets`, `file_blobs`, `email_*` | `more`, `settings-notifications` |

**Aturan batas (modular monolith, ADR-005):** (a) satu domain memiliki tabel yang ia kelola; akses tabel domain lain melewati aksi server domain tersebut atau modul `src/lib` yang diekspor, bukan query silang bebas; (b) tidak ada antrian/layanan terpisah — semua satu deploy; (c) tabel bersama (`file_assets`, `audit_events`, `system_settings`) dimiliki D12/infra dengan kontrak API internal.

---

## 2. Ownership data

| Kelompok data | Owner | Status | Catatan |
|---|---|---|---|
| `v9.*` (126 tabel) | domain sesuai §1 | produksi | skema aplikasi kanonik |
| `komunitas.*` (14) | D8 | **legacy aktif** | ratusan referensi kode; target MIGRATE ke `v9` (ADR-008) |
| `pesan.*` (14) | D8 | **legacy aktif** | chat + `langganan_push` web-push; target MIGRATE (ADR-008) |
| `auth`, `storage`, `realtime`, `net`, `vault`, `supabase_migrations` | infrastruktur Supabase | jangan sentuh | `auth` tidak dipakai aplikasi (ADR-001) |
| Ledger `v9.schema_migrations` (122 entri) | D12/infra | kanonik | konsolidasi ADR-007 |

---

## ADR-001 — Autentikasi: PERTAHANKAN kustom V9 (RETAIN)

**Konteks.** Auth berjalan di `v9.user_accounts` + `v9.sessions` (cookie `SESSION_COOKIE`), hash scrypt + pepper `V9_HASH_PEPPER`, verifikasi email, `password_reset_tokens`, `login_rate_limits`, kompatibilitas legacy (0020). Supabase Auth tersedia di project tapi **tidak dipanggil aplikasi**.

**Keputusan.** **RETAIN** sistem autentikasi kustom V9. Tidak ada penggantian teknologi auth di V10.0.

**Alternatif yang dibandingkan:**

| Kriteria | A. Pertahankan kustom (DIPILIH) | B. Migrasi ke Supabase/Neon Auth | C. Hybrid bridge (auth baru + tabel lama) |
|---|---|---|---|
| Data existing | 100% kompatibel | butuh migrasi `user_accounts`/`sessions` + reset token | dual-write berisiko |
| Kompatibilitas mobile | 52 endpoint `/api/mobile/*` tetap | ulang kontrak API | dua kontrak paralel |
| Keamanan | scrypt+pepper memadai; perlu audit ulang | tergantung vendor | luas serangan ganda |
| Migrasi/reversibilitas | tidak ada | berisiko tinggi, sulit dibalik | sedang |
| Biaya/waktu | S | L | M–L |
| Kepatuhan aturan V10 | sesuai larangan #4 | dilarang tanpa migration plan | kompleks |

**Dampak & rencana.** Audit keamanan sesi/token masuk Fase 2 (Security Assessment). Perbaikan inkremental yang diperbolehkan (tanpa ganti sistem): rotasi pepper terencana = `DECISION PENDING` (butuh uji rehash massal). **Kriteria penerimaan:** tidak ada kode auth baru di Fase 4–7; audit Fase 2 menemukan ≤ temuan kritis yang diremediasi bertahap.

---

## ADR-002 — Otorisasi: PERTAHANKAN pola `requireIdentity` + formalisasi (RETAIN + REFACTOR)

**Konteks.** `AppIdentity{userId, organizationId, memberId, role, scope, permissions}` dari `role_assignments` (13 peran, scope organization/unit/self/field, `delegated_powers`); `can(identity, permission)` + `requireIdentity(permission)` konsisten di 85 aksi server.

**Keputusan.** **RETAIN** pola & model data. **REFACTOR** (M, Fase 3): (a) dokumentasikan **permission matrix** tunggal (`V10_TECHNICAL_FOUNDATION.md`) sebagai sumber kebenaran; (b) generator uji hak-akses per peran; (c) audit IDOR/cross-scope menyeluruh di Fase 6.

**Alternatif.** (A) Pertahankan + formalisasi (DIPILIH — kecil biaya, konsisten) vs (B) library RBAC eksternal (CASL dsb.) — ditolak: mengganti pola 85 aksi tanpa keamanan tambahan terbukti vs (C) policy engine/OPA — ditolak untuk V10 (biaya L, kebutuhan belum ada).

**Risiko.** Temuan uji silang bisa memaksa perbaikan permission — itu masuk backlog P0 keamanan saat ditemukan, bukan ditunda.

---

## ADR-003 — Database: Supabase Postgres sebagai satu-satunya DB aplikasi (RETAIN)

**Konteks (bukti).** Runtime aplikasi **hanya membaca `V9_DATABASE_URL`** (`src/lib/db.ts`); migrasi 0120/0121 terverifikasi di project `srikandi-buana` (`oscfapuuaeddqslahfme`). Env bernama Neon (`NEON_*`, `POSTGRES_*`, `DATABASE_URL*`) ada di Vercel tetapi **tidak terbaca kode `src/`**. Status project Neon di akun = **tidak dapat diverifikasi dari sesi audit** (Fase 0 §11).

**Keputusan.** **RETAIN** Supabase Postgres (`srikandi-buana`) sebagai database aplikasi tunggal untuk V10.0. Jangan memindahkan database; jangan menghapus project Neon (larangan #6).

**Alternatif yang dibandingkan:**

| Kriteria | A. Supabase Postgres (DIPILIH) | B. Neon sebagai primary | C. Hybrid (Supabase + Neon terbagi) |
|---|---|---|---|
| Bukti pemakaian saat ini | `V9_DATABASE_URL` → Supabase; ledger & data di sana | belum ada bukti aplikasi memakai | tidak ada bukti |
| Data existing | tidak pindah | butuh migrasi penuh + uji | split-brain |
| Operasional (backup, pitr, dashboard) | satu konsol | satu konsol | dua konsol |
| Biaya/waktu | S | L | L |
| Reversibilitas | tidak ada perubahan | sulik | sulit |

**DECISION PENDING — peran env `NEON_*`/`POSTGRES_*`/`DATABASE_URL*`.** *Bukti yang diperlukan:* riwayat penambahan env var Vercel (siapa/kapan), akses dashboard Neon (daftar project + branch), grep repo historis (`git log -S NEON_PROJECT_ID`). *Dampak jika tertunda:* nol bagi operasi (tidak dipakai kode); risiko hanya bila komponen eksternal (mis. Supabase Auth bridge/Vercel integration) bergantung padanya — jangan hapus sampai bukti lengkap.

**Keamanan data (sesuai baseline).** RLS `v9` tetap nonaktif **selama** tidak ada grant ke `anon`/`authenticated` dan semua query melewati `v9_app` dari server — status ini wajib dipantau parity check (ADR-007). Mengaktifkan RLS massal **dilarang** tanpa policy design + uji (larangan #7); jika kelak ada direktori publik langsung-ke-DB, policy baru dirancang saat itu.

**Gerbang produksi:** validasi backup/PITR Supabase **wajib** sebelum remediasi P0 dan setiap migrasi produksi (Fase 7).

---

## ADR-004 — Deployment & rilis terkendali (RETAIN + REFACTOR)

**Keputusan.** **RETAIN** rantai GitHub `main` → Vercel (Node 26.x, region `sin1`, cron `/api/cron/activity-email` 01:00 UTC). **REFACTOR** proses rilis (Fase 7) menjadi:

1. **Urutan wajib:** migrasi idempoten (backward-compatible) → deploy kode → verifikasi smoke (`/api/healthz` + uji inti) → catat deployment id.
2. **Parity gate CI:** sebelum merge ke `main`, bandingkan hasil rantai `db/migrations` dengan skema produksi (query `information_schema` + ledger) — gap = block merge (ini yang akan menangkap kasus 0117–0119).
3. **Rollback:** Vercel `promote` deployment sebelumnya + migrasi yang selalu bisa dijalankan ulang (`IF NOT EXISTS`); tidak ada migrasi destruktif (larangan #3).
4. Deploy docs tetap memicu pipeline (bukti: PR #274) — diterima, biaya build kecil.

**Alternatif.** (A) Rilis manual penuh (sekarang, tanpa gate — DITOLAK: terbukti membiarkan gap produksi) vs (B) pipeline terkendali + parity gate (DIPILIH) vs (C) GitOps penuh + environment staging terpisah — **DECISION PENDING** untuk environment QA/staging (butuh project Supabase kedua yang disetujui + budget; `srikandi-buana-mobile-qa` kandidatnya, status DECISION PENDING).

---

## ADR-005 — Arsitektur: modular monolith (RETAIN)

**Keputusan.** Satu aplikasi Next.js + satu aplikasi Expo; modul = folder domain (§1). Konvensi yang ditetapkan untuk Fase 3: (a) batas domain ditegakkan lewat struktur `src/lib/<domain>/` + aksi server per domain; (b) tabel lintas-domain hanya via API domain pemilik; (c) tidak ada microservices/message-broker di V10.0 (biaya operasional tak terbukti perlu). **Alternatif** microservices/dinolkan dengan alasan: skala organisasi (5 akun aktif), biaya, kesulitan operasional; opsi dipertimbangkan ulang hanya bila bukti beban menuntut.

---

## ADR-006 — Navigasi publik / privat / mobile (RETAIN)

**Keputusan.** **RETAIN** tiga lapis: (a) publik `/` + `/forum` + `/masuk` `/gabung` (akuisisi & transparansi); (b) privat `/app` + `/studio` dengan **prinsip V9.2**: `/app/profil` = output, `/app/pengaturan` = input, `/app/aktivitas` & `/app/riwayat` = read-only; (c) mobile = mirror pengalaman anggota (D1–D9) + admin terbatas. Perubahan IA hanya jika `V10_PRODUCT_UX_SPECIFICATION.md` (Fase 2) membuktikan perlu. Dilarang: tombol dekoratif, angka dashboard statis, notifikasi tanpa sumber kejadian — menjadi kriteria penerimaan UX Fase 2/5.

---

## ADR-007 — Migrasi DB: satu sumber kebenaran + parity (REFACTOR)

**Konteks.** 127 file vs 122 entri ledger; nama ledger `0082_mobile_push_tokens` tanpa `.sql`; **prefix ganda 0031, 0032, 0056, 0085** (dua file terledger per nomor) dan **0093, 0094** (satu terledger + satu tidak); sejarah kedua `supabase_migrations` (23 entri nama ad-hoc).

**Keputusan.**
1. **`v9.schema_migrations` = satu-satunya ledger kanonik.** `supabase_migrations.schema_migrations` dijadikan arsip riwayat (**jangan dihapus** — larangan #2/risiko jejak audit).
2. **Naming:** `NNNN_snake_case.sql`, nomor unik menaik; pemeriksaan CI menolak nomor ganda/entri ledger tanpa `.sql`.
3. **Parity check** (ADR-004) memverifikasi: setiap file ↔ entri ledger ↔ tabel aktual ada.
4. **Remediasi P0** (menunggu persetujuan eksplisit): terapkan `0117`, `0118`, `0119`, `0093_secretariat_document_mobile_print_grants`, `0094_secretariat_document_handover_logs` (idempoten) + `UPDATE` nama ledger `0082` → `0082_mobile_push_tokens.sql` (terarah, bukan hapus).

**Alternatif.** (A) Dua ledger dibiarkan (DITOLAK: drift terbukti) vs (B) konsolidasi ke `v9.schema_migrations` (DIPILIH) vs (C) pindah ke `supabase_migrations` bawaan — DITOLAK: 122 entri aplikasi + guard trigger bergantung ledger `v9`, biaya L tanpa untung terbukti.

**Kriteria penerimaan:** skema produksi == hasil rantai migrasi (query parity hijau), 0 prefix ganda baru, dokumentasi RINGKASAN langkah 49/51 dikoreksi.

---

## ADR-008 — Schema legacy `komunitas.*` & `pesan.*` (MIGRATE bertahap)

**Konteks.** Forum/chat lama masih dipakai ratusan titik kode (`komunitas.topik/suka/balasan/kategori/ikuti_*/anggota_komunitas`, `pesan.pesan/peserta/percakapan/langganan_push`). Fitur ini hidup di produksi dan dipakai mobile (`forum/*`, `messages/*`).

**Keputusan.** **MIGRATE bertahap ke `v9`** dengan urutan: (1) pemetaan field-per-field di `V10_PRODUCT_UX_SPECIFICATION.md`/`V10_TECHNICAL_FOUNDATION.md`; (2) tabel `v9` baru (mis. `v9.forum_*`, `v9.messages_*`) + **lapisan kompatibilitas** (view atau dual-read) selama transisi; (3) pindahkan kode domain D8 per endpooint; (4) setelah N rilis tanpa baca lama, schema lama diarsipkan — **tanpa DROP** (larangan #3/8).

**Alternatif yang dibandingkan:**

| Kriteria | A. MIGRATE bertahap (DIPILIH) | B. RETAIN permanen di schema lama | C. REBUILD modul baru + impor data |
|---|---|---|---|
| Konsistensi ownership (§2) | tercapai | drift abadi (2 basis data mental) | tercapai |
| Risiko regresi | sedang, terkendali per langkah | rendah jangka pendek | tinggi (ulang semua uji) |
| Kompatibilitas mobile | dual-read menjaga kontrak | aman | perubahan kontrak besar |
| Biaya | L (bertahap) | S (tapi bunga teknis) | L sekaligus |
| Reversibilitas | tinggi (lama tetap ada) | — | rendah |

**DECISION PENDING — jadwal & pemetaan field lengkap** (butuh keluaran Fase 2/4 per domain D8). Sampai saat itu **tidak ada perubahan** schema lama.

---

## ADR-009 — Pembayaran digital: konsolidasi dengan `business_payments` (INVESTIGATE → CONSOLIDATE)

**Konteks.** Subsistem pembayaran pesanan sudah ada: `business_order_payment_receipts/idempotency/concurrency_guard/returns/posting` (0031–0033, 0098–0099) + `finance_invoices` (0097). Migrasi 0119 (`payment_channels`, `payment_channel_claims`) menambah kanal QRIS/VA + klaim — **belum di produksi** (P0).

**Keputusan.** Setelah 0119 diterapkan (P0), **INVESTIGATE** tumpang-tindih lalu **CONSOLIDATE**: `payment_channels` menjadi referensi kanal yang dirujuk `business_payments`/`business_order_payment_*` (FK/kontrak tunggal), **bukan** sistem pembayaran paralel. Rincian skema = bagian Fase 4 (domain D3/D4). Hindari dua jalur "pembayaran" yang tidak saling kenal.

**Alternatif.** (A) konsolidasi di atas `business_payments` (DIPILIH — data existing, alur posting/akuntansi sudah teruji) vs (B) platform pembayaran independen (DITOLAK: biaya L, memecah ledger kas).

---

## 3. Klasifikasi SELECTIVE REBUILD per area (§3 mandat)

Biaya: S/M/L (§0). Fase = tempat pengerjaan menurut mandat.

| Area | Klasifikasi | Kondisi aktual (bukti Fase 0) | Alasan & dampak | Risiko/dependensi | Biaya | Fase |
|---|---|---|---|---|---|---|
| Rantai migrasi + ledger `v9` | **REFACTOR** | 127 vs 122; prefix ganda; 2 sejarah | disiplin bagus, parity rusak → gap produksi | butuh akses produksi untuk remediasi | M | 3 (alat) + P0 |
| Migrasi tertunda 0093/0094/0117/0118/0119 | **REBUILD-APPLY** | 9 tabel absen di produksi | 4 fitur tidak berfungsi | persetujuan eksplisit; uji ulang setelah apply | S | **P0** |
| Auth kustom V9 | **RETAIN** | terbukti dipakai penuh | larangan ganti; risiko migrasi > untung | audit keamanan Fase 2 | S | 2/6 |
| Otorisasi `requireIdentity`/`can` | **RETAIN + REFACTOR** | konsisten 85 aksi | formalisasi matrix + uji peran | temuan IDOR bisa naik ke P0 | M | 3/6 |
| Audit trail | **RETAIN** | CTE guard, `occurred_at`, 165 baris | jangan diubah pola | — | S | — |
| UI system `sb-*` + shell | **RETAIN** | token warna/jarak lengkap | basis V10 sudah baik | spesifikasi Fase 2 mungkin menuntut tweak | S–M | 2/5 |
| IA/navigasi (publik/privat/mobile) | **RETAIN** | V9.2 konsisten | prinsip dipertahankan | validasi UX Fase 2 | S | 2 |
| Dashboard & analitik | **REFACTOR** | ada `dashboard_layouts`; risiko angka statis | aturan "angka = query", tanpa dekorasi | dependensi data event | M | 5 |
| Forum/chat legacy (`komunitas`/`pesan`) | **MIGRATE** | schema lama aktif ratusan titik | ownership & konsistensi (ADR-008) | kontrak mobile; dual-read | L | 4–5 |
| Web-push (`pesan.langganan_push`) | **MIGRATE** (bersama D8) | tabel legacy | ikut migrasi chat | VAPID tetap | S (bagian L) | 4–5 |
| Mobile push (`mobile_push_tokens`) | **RETAIN** | tabel `v9` + endpoint ada | berfungsi | — | S | — |
| Sensor IoT | **REBUILD-APPLY** | kode hijau, tabel absen | P0 | persetujuan | S | P0 → 4 |
| Citra lahan | **REBUILD-APPLY** | kode hijau, tabel absen | P0 | persetujuan | S | P0 → 4 |
| Pembayaran digital QRIS/VA | **REBUILD-APPLY + CONSOLIDATE** | kode hijau, tabel absen; `business_payments` sudah ada | P0 + ADR-009 | tumpang-tindih kanal | M | P0 → 4 |
| Cetak/serah-terima dokumen mobile | **REBUILD-APPLY** | kode hijau, tabel absen | P0 | persetujuan | S | P0 |
| Modul keuangan (jurnal/LPJ/tutup buku) | **RETAIN** | 20+ tabel; Bab 28 final | inti bisnis; jangan sentuh | verifikasi angka di Fase 4 | S | 4 (verifikasi) |
| Unit usaha (produk/lot/pesanan) | **RETAIN + INVESTIGATE** | 0053–0099 map | aman; cek tumpang-tindih pembayaran | ADR-009 | M | 4 |
| Sekretariat (surat/notulen/arsip/OCR) | **RETAIN** | 13 tabel + ocr runs | berfungsi | 2 fitur mobile bermasalah (P0) | S | 4 |
| Pelatihan | **RETAIN** | training_* lengkap | berfungsi | — | S | — |
| Situs publik & CMS | **RETAIN** | website_pages + halaman publik | berfungsi | konten = tanggung jawab redaksi | S | 2 |
| Tanya Srikandi & AI | **RETAIN** | mode unavailable jujur; tanpa kunci LLM di env | perilaku honest benar | kunci API = DECISION PENDING | S | 5 (opsional) |
| Notifikasi & email | **REFACTOR** | ada `email_controls`, `activity-email` | aturan "notifikasi = ada sumber kejadian" | audit event sourcing | M | 5 |
| File storage (Cloudinary + `file_blobs`) | **RETAIN + INVESTIGATE** | kredensial tak terlihat di env | jangan ubah; temukan sumber konfigurasi | lokasi kredensial | S | 2/3 |
| Harness tes & CI | **REFACTOR** | 13 base fail; tes buta parity | parity test + stub responsif | `.cache/responsive-test` | M | 3/6 |
| Aplikasi mobile (Expo) | **RETAIN + REFACTOR** | 49 tsx; mirror anggota | sinkron dengan spesifikasi Fase 2 | aturan "jangan abaikan mobile" | M | 5 |
| Pipeline deploy Vercel | **REFACTOR** | auto-deploy tanpa gate | parity gate + urutan migrasi | akses CI | M | 3/7 |
| Studio & konfigurasi platform | **RETAIN** | studio_* + workflow | berfungsi | — | S | — |
| Dokumentasi | **REFACTOR** | program V10 berjalan | 19 dokumen saling rujuk | konsistensi | M | 0–8 |

---

## 4. Kriteria penerimaan lintas fase (ringkas)

- **P0 (remediasi):** 5 migrasi diterapkan + ledger `0082` benar + query parity produksi hijau + 4 fitur (sensor, citra, pembayaran, cetak/serah-terima) lulus uji asap produksi + RINGKASAN dikoreksi.
- **Fase 2:** spesifikasi UX menyetujui setiap layar "siap/tidak" dengan alasan; aturan tanpa-tombol-dekoratif terverifikasi per layar.
- **Fase 3:** parity test di CI; permission matrix; `tsc`+build+tes inti hijau.
- **Fase 4–5:** per domain: kriteria penerimaan per fitur (§6 tiap dokumen domain), kompatibilitas mobile terbukti.
- **Fase 6:** tidak ada tes yang disembunyikan; laporan kegagalan jujur.
- **Fase 7:** migration runbook + rollback teruji + backup valid sebelum rilis.
- **Fase 8:** owner tiap domain ditetapkan; `V10_GOVERNANCE_DECISIONS.md` final.

---

## 5. Register DECISION PENDING

| # | Item | Bukti yang diperlukan | Dampak bila tertunda | Aturan terkait |
|---|---|---|---|---|
| 1 | Remediasi P0 (5 migrasi + ledger 0082) | **persetujuan eksplisit user** | 4 fitur tetap mati di produksi | §18.1 |
| 2 | Peran env `NEON_*`/`POSTGRES_*` | riwayat env Vercel, dashboard Neon, `git log -S` | nol operasional (tidak dipakai kode) | §18.6 |
| 3 | Status project Neon (branch/dependensi) | akses dashboard Neon | nol; jangan sentuh | §2.11 |
| 4 | Supabase `srikandi-buana-mobile-qa` | project_ref + audit setara | QA mobile tanpa target paritas | §18.13 |
| 5 | Kredensial Cloudinary (lokasi konfigurasi) | telusuri `system_settings`/runtime | risiko operasional berkas | — |
| 6 | Kunci LLM API (Tanya/analitik) | keputusan bisnis: aktifkan atau pertahankan honest-mode | fitur AI tetap "unavailable" (jujur) | §18.10 |
| 7 | Environment staging/QA (ADR-004 opsi C) | persetujuan project DB kedua + biaya | rilis tanpa staging | — |
| 8 | Rotasi pepper `V9_HASH_PEPPER` | desain rehash massal + uji | keamanan statis | ADR-001 |
| 9 | Pemetaan field D8 legacy (ADR-008) | keluaran Fase 2/4 | migrasi chat tertunda | — |
| 10 | Backup/PITR Supabase | bukti konfigurasi backup | **gerbang** semua migrasi produksi | Fase 7 |

> **UPDATE 30 November 2026:** DECISION PENDING **#1 (remediasi P0) SELESAI** atas persetujuan eksplisit user — 5 migrasi diterapkan ke produksi + ledger `0082` dinormalkan + paritas 127=127 terverifikasi. Bukti: addendum [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) §5.

---

## 6. Risiko keputusan & reversibilitas

| Keputusan | Risiko utama | Reversibilitas |
|---|---|---|
| ADR-001 RETAIN auth | temuan audit lama belum tuntas | tinggi (tidak ada perubahan) |
| ADR-003 Supabase tunggal | ketergantungan satu vendor | sedang (standar Postgres, ekspor memungkinkan) |
| ADR-007 konsolidasi ledger | salah UPDATE entri 0082 | tinggi (UPDATE terarah; backup dulu) |
| ADR-008 MIGRATE chat | regresi kontrak mobile | tinggi (lama dipertahankan sampai selesai) |
| ADR-009 konsolidasi pembayaran | tumpang-tindih alur kas | sedang (sebelum 0119 live, masih bisa desain ulang) |

---

## 7. Dokumen terkait (tautan silang)

- Fase 0: [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) — bukti yang mendasari dokumen ini.
- Menyusul: `V10_PRODUCT_UX_SPECIFICATION.md` (Fase 2) · `V10_TECHNICAL_FOUNDATION.md` (Fase 3) · `V10_DOMAIN_*` (Fase 4) · `V10_MOBILE_*` (Fase 5) · `V10_QA_*` · `V10_SECURITY_ASSESSMENT.md` (Fase 6) · `V10_RELEASE_*` · `V10_OPERATIONS_RUNBOOK.md` (Fase 7) · `V10_GOVERNANCE_DECISIONS.md` (Fase 8).
- Riwayat V9.2 (jangan dirusak): `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`, `PLANNING.md`.

*Keputusan di atas ditinjau ulang hanya dengan bukti baru yang tercatat di dokumen ini. Dokumen ≠ implementasi; setiap baris rencana akan dibuktikan saat Fase 3–7 berjalan.*
