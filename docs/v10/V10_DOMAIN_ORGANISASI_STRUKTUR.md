# V10_DOMAIN_ORGANISASI_STRUKTUR.md — Domain D2: Organisasi & Struktur

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D2 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#8 dari 12 domain** — fondasi multi-tenant (semua data ber-scope organisasi) + paywall langganan (langkah 52). Antrian: D1 ✅ D3 ✅ D5 ✅ D4 ✅ D6 ✅ D8 ✅ D7 ✅ → **D2** → D9 → D10 → D11 → D12.
**Basis:** ADR-005 · UX §2.8/§3 · Foundations §1 · langkah 52/53 (teruji) · bukti produksi.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Organisasi (`organizations` — termasuk seed pendiri) | **RETAIN** | Multi-tenant inti; `organization_id` di semua query |
| Unit (`organization_units` — 7 unit standar + registri bidang) | **RETAIN** | Provision 0121; dapat disesuaikan per organisasi |
| Struktur bidang (`field_applications` unik per-organisasi sejak 0121; `field_structure_terms`, `field_module_toggles`) | **RETAIN** | Kunci `(organization_id, field_key)`; kontrak identifier `field_key` |
| **Langganan platform** (`organization_subscriptions` — 0120; paket Dasar/Pro/Lembaga) | **RETAIN + REFACTOR** | Paywall modul `ai\|bank\|mobile`; **operasi inti TIDAK PERNAH dikunci**; label jujur "keputusan langganan, bukan pembayaran" |
| Pengajuan organisasi (`organization_applications` + `organization_application_reference_seq` — 0121) | **RETAIN** | Self-serve + keputusan manusia; hash sandi hanya saat `menunggu` |
| Bootstrap (`bootstrap_state` — admin pertama) | **RETAIN** | Pemasangan awal; sekali jalan |
| Pengaturan dasar (`system_settings`) | **RETAIN + REFACTOR** | Perubahan berdampak-luas: konfirmasi + pratinjau + audit (UX §2.7) |
| Studio unit (`studio-units` aksi) | lihat **D12** | Konfigurasi platform |

---

## 1. Scope & goal
- **Scope:** identitas organisasi, unit & struktur bidang, langganan platform, pengajuan organisasi baru, pengaturan dasar, bootstrap.
- **Goal:** setiap organisasi terisolasi rapi (data + struktur + langganan); organisasi baru dapat berdiri sendiri dengan keputusan manusia; paywall jujur tanpa pernah mengunci operasi inti.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Super/platform admin | setujui/tolak pengajuan organisasi, kelola langganan (`setLanggananOrganisasi`), lihat semua | `platform` |
| Org admin | kelola unit, struktur bidang, pengaturan organisasi | `organization` |
| Chair | melihat pengaturan | `organization` |
| Anggota | melihat struktur (unit/bidang) | `organization` |
**Aturan:** penolakan pengajuan wajib beralasan 3–500; perubahan langganan = keputusan + audit (bukan "pembayaran"); seed pendiri tidak pernah terkunci.

## 3. Data (terverifikasi produksi)
`organizations` (slug, UUID `608ca078-…` = pendiri `srikandi-buana`) · `organization_units` · `field_applications` (PK `(organization_id, field_key)`; `UNIQUE (organization_id, route)` sejak 0121) + `field_structure_terms` + `field_module_toggles` (D5 bersama) · `organization_subscriptions` (tier + status `aktif|masa_tenggang|berakhir` + `valid_until` + pemberi + alasan; CHECK konsisten; **tanpa hak DELETE**) · `organization_applications` (nomor `ORG-TAHUN-NOMOR` via `organization_application_reference_seq`; `admin_password_hash` NULL setelah keputusan) · `bootstrap_state` · `system_settings`.
**Aturan:** setiap tabel operasional lain WAJIB ber-`organization_id`; nama/nomor organisasi = identifier dilindungi.

## 4. Workflow
1. **Pendirian (seed):** organisasi pendiri + 7 unit + 4 registri bidang + langganan Lembaga tanpa batas waktu (idempoten).
2. **Pengajuan organisasi baru:** `/organisasi-baru` (honeypot + persetujuan + sandi ≥12) → nomor `ORG-TAHUN-NOMOR` → review super admin Studio → **provision CTE atomik** (org + akun admin + peran + unit + bidang + langganan Dasar + audit) / tolak beralasan → pengajuan ulang diterima setelah ditolak (unik parsial).
3. **Struktur:** org admin menyesuaikan unit/bidang (tambah/rename; **tanpa menghapus yang masih dipakai** — aturan #8) → toggles modul per bidang.
4. **Langganan:** platform admin menetapkan (Dasar/Pro/Lembaga; masa berlaku; alasan) → paywall modul `ai|bank|mobile` aktif sesuai; `masa_tenggang` = jalan + peringatan terbuka; `berakhir` = terkunci dengan alasan jujur; **operasi inti tidak pernah dikunci**; tanpa baris = `dasar`; tabel hilang = tidak mengunci (sentinel).

## 5. UI & navigasi
Publik: `/organisasi-baru`, `/studio/pengajuan-organisasi` (admin), `/studio/langganan` (super admin mengubah, platform admin melihat; label jujur) · Pengurus → Pengaturan: kartu "Langganan platform" · `/app/pengaturan` (pengaturan dasar organisasi). **REFACTOR:** pratinjau dampak untuk perubahan berdampak-luas (UX §2.7).

## 6. API & kontrak
Aksi: `onboarding-organisasi.ts` (ajukan + keputusan), `langganan.ts` (`setLanggananOrganisasi`), `studio-units.ts`, `account-settings.ts`, `field-settings` (D5). Kontrak identifier: `ORG-TAHUN-NOMOR`, `field_key`, slug organisasi. Gerbang paywall: `src/lib/subscription.ts` (dipakai aksi AI/bank/mobile — kontrak antar-modul).

## 7. Mobile
`admin-users` (sebagian), `settings-*` — pengaturan organisasi utama di web. **Aturan:** bila paywall mobile aktif (`paywall:true` di bootstrap `/api/mobile/home`), pesan = alasan jujur (sudah berlaku).

## 8. State model & validation
12 state wajib; kritis: **conflict** (pengaturan diubah dua admin — jangan menimpa), **empty** (daftar pengajuan kosong), **error** (slug/nomor bentrok → pesan jelas), **stale** (status langganan: tampilkan `valid_until` + waktu cek). Validasi: nama unit unik per organisasi; `valid_until` konsisten dengan status (CHECK skema); alasan 3–500.

## 9. Error handling
Paywall menolak = **alasan jujur** (paket apa yang dibutuhkan; operasi inti tetap jalan); provision gagal = atomik batal utuh (CTE); nomor urut habis = dilaporkan, tidak mengarang.

## 10. Audit & analytics
Provision organisasi (`organization.provisioned`), keputusan pengajuan (`organization_application.approved/rejected`), perubahan langganan (`subscription.changed`, sebelum-sesudah), perubahan struktur/pengaturan = audit. Analytics: jumlah organisasi aktif, distribusi paket = query (aturan #2).

## 11. Notification
Keputusan pengajuan organisasi (ke pelamar + alasan), perubahan langganan (ke org admin), masa tenggang berakhir. Bersumber + deep-link.

## 12. Integration
D1 (akun admin hasil provision), D5 (registri bidang), D12 (Studio + template), D7 (analitik lintas organisasi), langganan membatasi: D11 (ai), D3 (bank), mobile (D5/Fase 5).

## 13. Migration & data historis
0120/0121 sudah produksi (terverifikasi). Perubahan struktur organisasi = tanpa DELETE (nonaktifkan + alasan). Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-langganan` (5/5 + stub untuk tes lama), `test-onboarding-organisasi` (5/5 — termasuk kunci multi-tenant), `test-field-structure`, `test-fresh-install` (bootstrap). **Wajib tambah:** uji isolasi multi-tenant lintas organisasi (org A tidak baca org B) untuk modul inti, uji paywall "operasi inti tidak terkunci", uji conflict pengaturan. Sebagian ✅ (batch 1): isolasi lintas organisasi = `verify-tenant-isolation`. ✅ (batch 3) `verify-paywall-guards` (`test:paywall-guards`): paywall premium-only + "operasi inti tidak terkunci" + sentinel + konflik pengaturan (optimistic lock versi).

## 15. Rollout & release
Perubahan D2 berdampak semua organisasi → rilis kecil + smoke (1 pengajuan + 1 perubahan langganan) + parity tool. Tidak ada perubahan produksi tanpa persetujuan.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Kebocoran data lintas organisasi | tinggi | uji isolasi §14; `organization_id` wajib di query |
| Paywall mengunci operasi inti | tinggi | aturan permanen + uji |
| Seed pendiri terkunci perubahan langganan | sedang | seed "tanpa batas waktu" + uji regresi |
| Pengaturan berdampak-luas tanpa pratinjau | sedang | REFACTOR §5 |
| Nomor `ORG-TAHUN-NOMOR` bentrok | rendah | sequence DB + uji |

## 17. Acceptance criteria (D2 "selesai")
1. Uji isolasi lintas organisasi hijau untuk modul inti (keuangan, keanggotaan, dokumen).
2. Paywall: modul premium sesuai paket; operasi inti tidak pernah terkunci (uji).
3. Rantai pengajuan → provision → tolak teruji ulang end-to-end.
4. Setiap perubahan pengaturan berdampak-luas = konfirmasi + pratinjau + audit.
5. Regresi tes domain hijau; parity tool hijau.

## 18. Rollback plan
Kode = revert PR. Data langganan/pengajuan = riwayat permanen (koreksi = entri baru beralasan). Perubahan struktur = nonaktifkan, bukan hapus.

## 19. DECISION PENDING (domain)
1. Paket & harga langganan publik (halaman `/harga` — antrian langkah 54, masih pause).
2. Metering pemakaian modul premium (langkah 55) — definisi unit pengukuran.
3. Batas jumlah unit/bidang per paket (saat ini: tanpa batas).

## 20. Dokumen terkait
ADR-005 · UX §2.7/§2.8/§3 · Foundations §1/§5 · Standards §4/§5 · domain: D1 (provision akun), D5 (bidang), D12 (Studio), D11/D3 (modul premium), Fase 7 (release).
