# PLANNING — OPERASIONAL (kerja ulang langkah 28 ke atas)

> 🚀 **PROGRAM V10.0 dimulai 30 November 2026** (Master Execution Prompt — Global Rebuild &
> System Rearchitecture). Eksekusi bertahap Fase 0–8; artefak di `docs/v10/`.
> **Fase 0 (Forensic Baseline) SELESAI**: `docs/v10/V10_FORENSIC_BASELINE.md` — temuan P0:
> parity migrasi GAGAL (5 file/9 tabel absen di produksi, fitur sensor IoT/citra lahan/
> pembayaran digital tidak berfungsi di produksi). **✅ REMEDIASI P0 SELESAI (30 Nov 2026,
> persetujuan eksplisit):** 5 migrasi diterapkan ke produksi + ledger `0082` dinormalkan +
> paritas ledger 127 = file 127 (diff nol) terverifikasi; koreksi klaim di bawah (entri 49–51).
> **Fase 1 (Architecture Decision Record) SELESAI**: `docs/v10/V10_ARCHITECTURE_DECISION_RECORD.md`
> — 9 ADR (auth RETAIN, otorisasi RETAIN+REFACTOR, DB Supabase tunggal, deploy+parity gate,
> modular monolith, navigasi V9.2, konsolidasi ledger migrasi, MIGRATE bertahap schema legacy
> komunitas/pesan, konsolidasi pembayaran) + klasifikasi SELECTIVE REBUILD per area +
> register DECISION PENDING. **Fase 2 (Product & UX Specification) SELESAI**:
> `docs/v10/V10_PRODUCT_UX_SPECIFICATION.md` — 8 pengalaman per peran, role matrix 13 peran ×
> 12 domain, task matrix 15 pekerjaan, navigation model (publik/app/studio/mobile), content
> model + terminologi, state model 12 state (bukti: 2 loading/2 error dari 152 halaman →
> komponen sb-skeleton/sb-empty/sb-error-state wajib), aksesibilitas WCAG 2.2 AA, open
> product questions. **Fase 3 (Technical Foundation) SELESAI**:
> `docs/v10/V10_TECHNICAL_FOUNDATION.md` (source of truth 12 konsep, kontrak yang dilindungi,
> strategi frontend/backend/database) + `docs/v10/V10_TECHNICAL_STANDARDS.md` (aturan wajib
> kontributor) + alat **`scripts/verify-migration-parity.mjs`** (gerbang parity — menemukan &
> menormalkan 19 file tanpa self-registration ledger; rantai kini 127=127 diff nol).
> **Fase 4 (Selective Rebuild per Domain) — DOKUMEN TUNTAS 12/12** (D1…D12 semua
> `V10_DOMAIN_<X>.md`). **Implementasi Fase 4 BERJALAN (batch 1, 30 Nov 2026):**
> perbaikan isolasi kuasa terdelegasi (`session.ts` — filter `organization_id`),
> guardrail D11 (non-eksekusi injeksi + batas izin penanya + saringan peran riwayat),
> 3 uji deterministik baru (`verify-tanya-guardrails`, `verify-tenant-isolation`,
> `verify-approval-delegation`) + **bukti uji asap produksi read-only**
> (`docs/v10/V10_ACCEPTANCE_SMOKE_EVIDENCE.md` §1–5): 13 tabel alur P0 SIAP,
> ledger 127=127. **Uji jalur-tulis DIJALANKAN 30 Nov 2026 (disetujui user)** —
> §6 bukti: sensor alert sekali+pulih, greenness server, klaim→pembayaran
> (creator≠verifier + audit ganda), dual-sign + verifikasi valid/TIDAK VALID,
> grant cetak sekali-pakai, serah-terima; guard DB aktif terbukti; data uji
> terisolasi `uji-v10-smoke` berlabel V10SMOKE (tanpa hapus). **DEPLOY produksi
> 30 Nov 2026 (disetujui user): `dpl_FrnWehmTmfokQkZXWJFDr7eNm5xz` dari main
> `47fc113` = READY/PROMOTED — kode batch 1 (isolasi delegasi + guardrail
> Tanya Srikandi) kini LIVE.** Sisa jujur §6.4: e2e HTTP/UI, blob Cloudinary,
> rantai jurnal+approval posting, notifikasi. **Uji deterministik lanjutan
> (30 Nov 2026, batch 2 per domain):** 6 verifier baru (`test:checkin-conflict`,
> `test:cross-field-access`, `test:payment-claim-guards`, `test:studio-guardrails`,
> `test:finance-guards`, `test:identity-guards`) + 2 perbaikan kode teruji:
> guard **konflik check-in ganda** (409 per kegiatan/hari di `/api/mobile/checkins`)
> dan **jejak ekspor** (`studio.data.exported` + `studio.config_history.exported`);
> status kewajiban uji per domain tercatat jujur di 12 dokumen domain.
> **DEPLOY produksi 30 Nov 2026 (disetujui user, opsi 3): `dpl_EovKXLpxgrX4ZB63vYgQWiRWenRi`
> dari main `ca3356b` = READY/PROMOTED (build ~29 dtk cache hit; alias
> `srikandibuana.vercel.app` + 2; cron `activity-email` tetap) — guard konflik
> check-in ganda + jejak ekspor kini LIVE; tanpa migrasi (ledger 127=127).
> Rollback = redeploy `dpl_FrnWehmTmfokQkZXWJFDr7eNm5xz`.**
> **Uji deterministik batch 3 (30 Nov 2026, penutup kewajiban 12 domain):**
> 5 verifier baru (`test:paywall-guards` D2, `test:approval-conflicts` D7,
> `test:moderation-notifications` D8, `test:training-chain` D9,
> `test:public-traceability` D10+D3) — semua kewajiban "wajib tambah" 12 dokumen
> domain kini tercakup uji atau ditandai jujur gugur/tunda. **Batch 4
> (30 Nov 2026):** `test:dashboard-traceability` (D7 — 39 widget → 18 tabel
> sumber, tanpa angka statis) + **lingkungan e2e lokal** (`test:e2e-stack`:
> PostgreSQL asli embedded + instalasi segar 127 migrasi + Next.js asli;
> `test:e2e-http`: 9 pemeriksaan HTTP/UI nyata — render→daftar→masuk→navigasi→
> 401 jujur) yang menutup §6.4-1 (cakupan: lokal, bukan produksi) + perbaikan
> `db.ts`: `V9_DATABASE_SSL=disable` eksplisit (bawaan tetap TLS `require`).
> Sisa terbuka: peran pengampu (D9 — fitur belum ada), komisi afiliasi
> (D4 — fitur belum ada), Cloudinary blob, jurnal+approval posting penuh,
> notifikasi (§6.4), e2e terhadap produksi (Fase 7). **Fase 5 `V10_MOBILE_*`
> DIMULAI (30 Nov 2026):** `V10_MOBILE_CONTRACTS.md` (golden contract 45 rute,
> amplop `{ok,pesan}`, auth bearer opak) + `V10_MOBILE_MIGRATION.md` (ADR-008:
> perbandingan ≥2 lapisan kompatibilitas → view baca + cermin tulis satu-arah;
> invarian dual-read; gerbang golden per endpoint; arsip tanpa DROP) +
> `test:mobile-golden-contract` (regresi golden) + `test:mobile-migration-map`
> (peta 28/28 tabel legacy cocok DDL, status saat itu `in-progress` — kini
> `done` setelah batch I; pilot `komunitas.kategori` berpenanda `migrated`). **Batch B (30 Nov 2026,
> migrasi 0122+ DIMULAI):** `0122_v9_forum_categories_compat.sql` (pilot
> ADR-008 Tahap A: `v9.forum_categories` + backfill idempoten + trigger cermin
> satu arah legacy→v9 + GRANT + self-registration ledger; parity 128=128) +
> `test:mobile-dual-read` (invarian data sama: backfill identik, cermin
> INSERT/UPDATE/DELETE, paritas akhir — PASS) + **Fase 6 QA**: `V10_QA_PLAN.md`
> (piramida 7 lapis + pintu rilis) + `V10_SECURITY_ASSESSMENT.md` (kontrol
> teruji + 7 celah jujur) + **§6.4-4 notifikasi** dituntaskan lokal:
> `test:notifikasi-serah-terima` (route nyata + gerbang surat final: notif ke
> finalized_by, tanpa notif diri sendiri, fire-and-forget) — sisi alert sudah
> diuji `test-sensor-iot`. Sisa jujur §6.4: Cloudinary unggah nyata (butuh
> kunci — DP), jurnal+approval posting penuh produksi (menunggu izin; lokal
> `test-business-payment-posting` ✅), Tahap B migrasi per endpoint (**pilot
> kategori Tahap B ✅ 0123 — view + cermin dua arah; `test:mobile-dual-write` 8/8**;
> **inti forum ✅ 0124 — topik+balasan Tahap A+B, `test:forum-dual-write` 7/7,
> guard moderasi hidup, RETURNING id diperbaiki**; **lapisan sosial ✅ 0125 —
> 5 tabel + 11 situs ON CONFLICT→WHERE NOT EXISTS, `test:social-dual-write`
> 6/6**; **lapisan moderasi ✅ 0126 — laporan+laporan_akun, kontrak exception
> & do-nothing dijaga, `test:laporan-dual-write` 9/9**; **sisa klaster
> komunitas ✅ 0127 — pengumuman+agenda+lampiran+riwayat_sosial, polos tanpa
> patch kode, `test:wadah-dual-write` 7/7**; **batang PESAN ✅ 0128 — 6 tabel,
> kontrak DO NOTHING + UPSERT (CTE) dijaga, `test:pesan-dual-write` 7/7).
> **Batch I (batch terakhir) ✅ 0129 — Tahap A+B TUNTAS:** 8 tabel pesan.*
> terakhir (permintaan, preferensi, blokir, kehadiran, langganan_push,
> email_ringkasan, reaksi, pin) + **6 situs luputan batch H dikonversi**
> (ON CONFLICT pada view = error; sapuan `grep -A30 "INSERT INTO <schema>.<tabel>"`
> wajib) + **koreksi tabrakan nama fungsi `v9.mirror_attachment_*` 0127 vs
> 0128** (tubuh lintas domain tertimpa → semua unggah lampiran kabar komunitas
> gagal; fungsi pesan → `mirror_msg_attachment_*`), `test:pesan-sisa-dual-write`
> 8/8 + `test:form-interactions` 21/21 (L diselaraskan kebijakan
> creator≠verifier: swa-moderasi DITOLAK). **Peta 28/28 migrated, status
> `done`.** **Tahap C DIMULAI (batch 1 pilot kategori) ✅** — 23 situs baca
> `komunitas.kategori` → `v9.forum_categories` langsung (alias kolom, bentuk
> hasil identik; klaster tanpa situs tulis), `test:tahap-c-kategori` 6/6
> (arah tulis Tahap C terbukti: tulis v9 langsung → cermin arsip → view lama
> terbaca; jalur rollback hidup; RESTRICT terjaga) + golden kontrak identik.
> **Tahap C batch 2 (klaster topik+balasan) ✅** — 91 situs
> `komunitas.topik`/`komunitas.balasan` di 13 file → `v9.forum_topics`/`v9.forum_replies`
> langsung (string-persis per pernyataan + parser sadar-literal; AS nama-lama
> menjaga bentuk baris) — `test:tahap-c-topik` 7/7 (guard moderasi hidup di
> jalur v9) + golden identik; view lama tetap jalur rollback.
> **Tahap C batch 3 (klaster sosial) ✅** — 115 situs 5 tabel sosial di 21
> file → `v9.community_*`/`forum_likes` langsung (binding alias per literal
> utuh + daftar persis; literal campur pesan.* terjaga) — `test:tahap-c-sosial`
> 7/7 (do-nothing & cascade terjaga) + golden identik; view lama tetap jalur rollback.
> **Tahap C batch 4 (klaster moderasi) ✅** — 16 situs `laporan`/`laporan_akun`
> → `v9.forum_reports`/`community_account_reports` langsung — `test:tahap-c-moderasi`
> 6/6 (kontrak exception 0126 + guard terjaga di jalur v9); regresi Tahap C-2
> pada alur lapor konten ditemukan & diperbaiki (catatan jujur Langkah 65).
> **Tahap C batch 5 (klaster wadah) ✅** — 21 situs 4 tabel wadah
> → `v9.community_announcements`/`community_agenda`/`forum_attachments`/`community_social_history`
> langsung — `test:tahap-c-wadah` 7/7 (soft-delete & cascade terjaga) + golden identik.
> **Tahap C batch 6 (klaster pesan trunk) ✅** — 173 situs 6 tabel pesan trunk
> (`percakapan`/`peserta`/`pesan`/`pembaca`/`lampiran`/`sembunyi`) di 14 file →
> `v9.messages_threads`/`messages_participants`/`messages`/`messages_reads`/
> `messages_attachments`/`messages_hidden` langsung (AS nama-lama + binding alias
> per literal — kolom rest ber-nama sama tak tersentuh) — `test:tahap-c-pesan-trunk`
> 7/7 + golden identik; **bug pra-ada 0129 `preferensi_view_write` (`NEW.updated_at`)
> terbukti di main@5423030 & diperbaiki migrasi 0130**.
> **Paket kesiapan deploy produksi ✅** — `docs/operasi/RENCANA-DEPLOY-PRODUKSI.md`
> (audit read-only: ledger produksi = 0121, gap 9 migrasi 0122–0130; ≥35 situs ON CONFLICT
> pada view di kode terdeploy → Opsi A jendela tunggal vs Opsi B dua-langkah; runbook rollback;
> template persetujuan) + `smoke:produksi` (READ-ONLY). Eksekusi menunggu persetujuan eksplisit.
> Tahap berikutnya: Tahap C sisa klaster (pesan rest — PR terpisah) / eksekusi deploy produksi (butuh izin eksplisit) / Fase 7 — menunggu arahan.
> Antrian langkah 54–56 tetap di-pause.
> Rencana 100 langkah V9.2 di bawah = konteks historis sampai keputusan arsitektur Fase 1.

> ⚠️ **Rekonstruksi 2026-11-30.** Berkas kerja ini (dan `docs/progress/RINGKASAN.md`) pernah
> hilang dari workspace karena reset sandbox — keduanya tidak pernah dilacak git. Isi di
> bawah direkonstruksi dari catatan sesi; bagian yang tidak dipastikan tidak dikarang.
> **Rencana induk 100 langkah + status gelombang** yang terlacak ada di
> `docs/PLANNING-V9.2-PRODUKSI-2026-12.md` — rujukan utama, jangan dirusak.
> Keputusan kebijakan §28 **sudah ditetapkan (30 November 2026)** — nilai final di
> `docs/KEPUTUSAN-KEBIJAKAN-BAB-28.md`, sumber kebenaran kode
> `src/config/kebijakan-bab28.ts`; rujukan Bab 28 di `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`.

## STATUS LANGKAH (28–46)

- [x] 28. **Verifikasi dokumen** — stamp VERIFIED + `v9.document_verifications`; publikasi: status `verified` saja.
- [x] 29. **Laporan bulanan & ekspor spreadsheet** — Neraca/Laba Rugi/Arus Kas otomatis + XLSX/CSV (`src/lib/xlsx.ts`, `src/lib/report-export.ts`).
- [x] 30. **Laporan transparansi publik** — `/transparansi` (hanya `ratified`, snapshot beku, tanpa PII).
- [x] 31. **Pengadaan & permintaan belanja** — `v9.procurement_requests` (PR-YYYY) + `v9.procurement_items`.
- [x] 32. **Tanda tangan digital ringan** — `v9.digital_signatures` (SHA-256 dokumen + verifikasi ulang).
- [x] 33. **Papan pengumuman & pengesahan pengurus** — `v9.announcements` (ANN-) + `v9.announcement_approvals` (2-tahap).
- [x] 34. **Data alat & pemeliharaan** — `v9.equipment_assets` + `v9.equipment_maintenances`.
- [x] 35. **Laporan kegiatan warga** — `v9.member_activity_reports` (LKW-) + pengesahan pengurus.
- [x] 36. **Halaman publik bidang** (okupansi–produksi–musim) — `/bidang/[slug]`.
- [x] 37. **Ekspor & arsip laporan publik** — PDF sederhana (tanpa dependensi) + `v9.public_report_exports`.
- [x] 38. **Penyuntingan halaman publik** — `v9.public_page_drafts` + 5 strategi halaman.
- [x] 39. **Pusat keamanan** — checklist + audit log gabungan (`/app/admin/keamanan`).
- [x] 40. **Perintah untuk agen mobile** — `/agent.md` publik (aturan agen mobile; dibaca aplikasi).
- [x] 41. **Notifikasi push web (VAPID)** — `src/lib/pesan-push.ts`, `v9.push_subscriptions`.
- [x] 42. **Asisten keuangan "Tanya Srikandi"** — chatbot anggaran + hati nurani (`tanya`), larangan merah (`v9` privasi/pembukuan).
- [x] 43. **Analitik cerdas** — `v9.analytics_runs` (kuadrat-terkecil, anomali median; `JANGAN mengarang`).
- [x] 44. **OCR dokumen** — `v9.document_ocr_runs` (`src/lib/ocr-dokumen.ts`, ambang kepercayaan).
- [x] 45. **Bantuan AI laporan pengurus** — `v9.report_drafts` (`src/lib/laporan-ai.ts`; privasi warga; `JANGAN mengarang`).
- [x] 46. **Mobile member** — profil digital, absensi GPS, jadwal, materi, iuran (lihat 40; `v9.member_checkins` + `/api/mobile/checkins` + `/api/mobile/materials`; aplikasi Expo in-repo `apps/mobile` dgn `checkin.tsx` & `materials.tsx`; GPS jujur apa adanya; PR #256; `scripts/test-mobile-member.mjs` 5/5).
- [x] 47. **Mobile Super Admin** — manajemen pengguna & audit log (lihat butir 47 di atas; PR #258).
- [x] 48. **Push notifikasi server, biometrik, offline sync** (lihat butir 48 di bawah; PR #260).
- [x] 49. **Sensor IoT kolam & lahan** — perangkat + token, ingest pembacaan, ambang & peringatan, konsol (lihat butir 49 di bawah; PR #262).
- [x] 50. **Drone & citra lahan** — unggah citra, anotasi petak, statistik warna & perubahan antar waktu (lihat butir 50 di bawah; PR #264).
- [x] 51. **Pembayaran digital (QRIS/VA)** — kanal QRIS/VA + klaim & verifikasi pembayaran terhadap mutasi nyata (lihat butir 51 di bawah; PR #266).

## Gelombang A–J — selesai ✓

Gelombang A (fondasi) s/d J (kecerdasan/AI) tuntas — lihat `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`
"NEXT 100 STEPS" untuk rincian langkah 1–45 per gelombang.

## Gelombang K — Aplikasi Mobile (TUNTAS)

- [x] 46. **Mobile Member** — profil digital, absensi GPS, jadwal & materi, iuran (lihat 40).
- [x] 47. **Mobile Super Admin** — manajemen pengguna & audit log (`/api/mobile/admin/users` + `/users/status` + `/audit`; layar `admin-users.tsx` & `admin-audit.tsx`; guard `membership:activate`; alasan wajib + audit sebelum-sesudah + sesi dicabut; PR #258; `scripts/test-mobile-admin.mjs` 5/5; tanpa migrasi baru).
- [x] 48. **Push notifikasi server, biometrik, offline sync** (lihat 41; kawat `tugas.penugasan` di `management-tasks.ts`; `BiometricGate` + `expo-local-authentication`; cache luring baca-saja `offline-cache.ts`; perbaikan bug batas check-in zona waktu; PR #260; `scripts/test-mobile-push-biometrik-luring.mjs` 5/5).

> ✅ **Gelombang K (Aplikasi Mobile) — TUNTAS** (46, 47, 48). Berikutnya: Gelombang L (integrasi lapangan) atau M (monetisasi) — sesuai prioritas pengurus; kebijakan Bab 28 sudah ditetapkan (30 Nov 2026) → Gelombang M siap dibuka.

> Catatan: aplikasi Expo nyata ada di `apps/mobile/` (in-repo) — SDK 58, `@srikandi-buana/mobile`,
> `src/mobile-api.ts`. Langkah 40 memuat aturan agen mobile; iuran & profil sudah berfungsi di aplikasi.

> RINGKASAN diperbarui: 28–53 — **Gelombang K (aplikasi mobile) TUNTAS**; **Gelombang L (integrasi lapangan) TUNTAS**;
> **Gelombang M (monetisasi) berjalan** dgn 52 langganan 🟢 + 53 onboarding mandiri organisasi 🟢 (multi-tenant dibuka).
> Berikutnya: 54 halaman harga & landing komersial.

## Gelombang L — Integrasi Lapangan (berjalan)

- [x] 49. **Sensor IoT kolam & lahan (SensorReadings realtime)** — `v9.sensor_devices` + `v9.sensor_readings` + `v9.sensor_alerts` (migrasi 0117; token perangkat `sens_...` hanya-hash, batch 1–20, validasi jujur 12 metrik, ambang per perangkat TANPA bawaan; peringatan transisi aman→melanggar + tutup saat pulih; `POST /api/iot/readings` + konsol "Sensor IoT" di bidang dgn polling jujur 30 detik; guard `field:<bidang>:manage`; PR #262; `scripts/test-sensor-iot.mjs` 5/5).
- [x] 50. **Drone & citra lahan (pemetaan)** — `v9.field_imagery_captures` + `v9.field_imagery_annotations` (migrasi 0118; unggah via `POST /api/files` kategori `citra-lahan`, capture bertaut petak opsional, anotasi poligon 3–64 titik ternormalisasi; statistik warna R/G/B + indeks kehijauan kasar (2G−R−B)/(2×255) diukur dari piksel nyata di peramban, **bukan diagnosis tanaman**; ringkasan perubahan antar waktu dgn keterangan "perubahan warna, bukan diagnosis"; konsol "Citra Lahan" di bidang; PR #264; `scripts/test-citra-lahan.mjs` 5/5).
- [x] 51. **Pembayaran digital (QRIS/VA)** — kanal QRIS/VA milik organisasi + verifikasi klaim pembayaran (PR #266): `v9.payment_channels` + `v9.payment_channel_claims` (migrasi 0119; gambar QRIS nyata via aset berkas kategori `qris`; klaim "sudah bayar" + bukti transfer unik per klaim — **klaim BUKAN pembayaran**; status jujur `menunggu_verifikasi|diterima|ditolak`; verifikasi **manusia terhadap mutasi bank/e-wallet nyata** — terima = catat `business_order_payments` ke register aktif (pemicu 0033 tetap berlaku) + klaim terkait + audit ganda, tolak beralasan 3–500; **penerima klaim tidak boleh memverifikasi klaimnya sendiri**; pesanan wajib `fulfilled`; konsol "Pembayaran Digital" di bidang usaha; PR #266; `scripts/test-pembayaran-digital.mjs` 5/5).

## Gelombang M — Monetisasi (berjalan; lihat dokumen induk)

- [x] 52. **Model langganan + paywall modul premium** — Dasar/Pro/Lembaga (PR #270): `v9.organization_subscriptions` (migrasi 0120; satu catatan per organisasi, CHECK konsisten, tanpa DELETE; seed pendiri `srikandi-buana` = Lembaga tanpa batas waktu — tidak ada yang tiba-tiba terkunci) + `src/config/subscription-plans.ts` (progresif dasar ⊂ pro ⊂ lembaga) + `src/lib/subscription.ts` (`cekModulLangganan`: `masa_tenggang` = jalan+peringatan, `berakhir`/lewat tanggal = modul premium terkunci, **operasi inti TIDAK PERNAH dikunci**; sentinel tabel hilang = tidak mengunci). **Tanpa gateway pembayaran** — penagihan manual di luar platform; kolom mencatat *keputusan langganan, bukan pembayaran* (audit `subscription.changed` sebelum-sesudah). Gerbang server: modul **ai** (Tanya Srikandi, draf laporan AI, analitik cerdas), **bank** (5 aksi impor/rekonsiliasi mutasi), **mobile** (bootstrap `/api/mobile/home`, pesan paywall terbuka). Aksi `setLanggananOrganisasi` (guard super admin) + UI Studio → "Langganan & Paket" + kartu "Langganan platform" di Pengurus → Pengaturan. PR #270; `scripts/test-langganan.mjs` 5/5.
- [x] 53. **Onboarding mandiri organisasi baru (self-serve)** — PR #273: halaman publik `/organisasi-baru` (form + honeypot + hash kata sandi ter-hash hanya selama menunggu) → keputusan super admin di Studio → "Pengajuan Organisasi" (tidak otomatis; tolak wajib beralasan) → provision atomik: organisasi + akun administrator aktif + peran `organization_admin` + 7 unit + 4 registri bidang + langganan Dasar + audit `organization.provisioned`. `v9.organization_applications` (migrasi 0121; nomor `ORG-TAHUN-NOMOR`, unik parsial email/slug pending) + **perbaikan multi-tenant `v9.field_applications`** (kunci unik global → per organisasi). PR #273; `scripts/test-onboarding-organisasi.mjs` 5/5.
- 54. Halaman harga & landing komersial.
- 55. Metering pemakaian (pengguna, transaksi, penyimpanan).
- 56. Laporan kesehatan bisnis internal (MRR, churn, biaya infra).

## Aturan Tetap (ringkas; rinci di dokumen induk "Cara Kerja Rilis")

1. Tiap fitur = migrasi (tabel + guard trigger + grants + ledger `schema_migrations`) + lib murni + server action bergerbang izin + audit + UI `sb-*` + uji otomatis (lib + skema + aksi nyata PGlite + guard/audit/ledger).
2. QA wajib: `tsc` 0, `build` 0, `verify-core-shell-contract`, uji domain baru + regresi, `test-fresh-install`, sapuan istilah terlarang.
3. Ritual git: commit hanya berkas tugas (`langkah-NN-04XX`), PR body via `--body-file`, `gh pr merge` perintah terpisah, verifikasi merge.
4. Produksi: migrasi via Supabase `execute_query` (ledger `checksum` + `ON CONFLICT DO NOTHING`), audit hasil, Vercel deploy READY+PROMOTED.
5. Jangan pernah merusak: fungsi/komponen yang sudah ada; daftar lengkap lihat dokumen induk.

## Milestone (dari dokumen induk — tetap berlaku)

- **Hari ke-5**: ✔ keputusan kebijakan §28 diputuskan pengurus — **4/4 butir** (pajak, iuran, penandatangan laporan, HPP), ditetapkan 30 November 2026.
- **Hari ke-10**: Gelombang K selesai (mobile member + super admin + push) → aplikasi bisa dipakai anggota.
- **Hari ke-15**: Gelombang L dibuka bila hardware/sumber data tersedia.
- **Hari ke-20**: uji beban + audit keamanan ulang.
- **Hari ke-25**: Gelombang M (monetisasi) disiapkan.
- **Hari ke-30**: demo untuk calon pembeli/pemodal (due-diligence paket).

## Rencana cadangan (bila API eksternal ditolak/dibatasi)

1. LLM API → mode statistik lokal (analitik sudah lokal) + antrean tugas manual.
2. Data cuaca eksternal → input manual warga + arsip lokal (sudah ada).
3. Push notification → email (sudah ada) + notifikasi in-app.
4. OCR → unggah + input manual (sudah ada).
5. Vercel/Supabase → self-host Docker (lihat `docs/DEPLOY-SUPABASE-VERCEL.md`).
