# V10_DOMAIN_PLATFORM_STUDIO.md — Domain D12: Platform & Studio

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D12 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF — **PENUTUP rangkaian dokumen domain (12/12)**
**Prioritas:** **#12 dari 12 domain** — operasi platform (admin), risiko terkontrol tetapi dampak konfigurasi luas. Antrian selesai: D1…D11 ✅ → **D12**.
**Basis:** ADR-005 · UX §2.7/§3/§4 (T11/T12/T13) · Foundations §1/§4 · bukti produksi 11 tabel.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Pusat berkas (`file_assets` + `file_blobs` + `file_share_links` — 0043/0072) | **RETAIN + INVESTIGATE** | Pipeline unggah + tanda tangan berkas berfungsi; **lokasi kredensial Cloudinary = DECISION PENDING** |
| Email engine (`activity_email_outbox/preferences/settings/tests` + `email-controls`) | **RETAIN + REFACTOR** | Outbox = sumber kejadian (aturan #3 UX); aturan event-sourcing ditegakkan |
| Template aplikasi (`application_templates` — 0091; `application_menu_layouts`) | **RETAIN** | Studio templates; `test-studio-templates` = base-fail yang diketahui |
| Workflow (`workflow_configurations` — 0093) | **RETAIN + REFACTOR** | Konfigurasi alur; perubahan = audit + pratinjau |
| Studio modul/rilis/aplikasi (`studio-*` aksi: modules, releases, applications, workflows, units) | **RETAIN + REFACTOR** | Perubahan berdampak-luas: konfirmasi + pratinjau + audit (UX §2.7) |
| Tema & desain (`design-theme`, `editor-media`) | **RETAIN** | Token-driven (mendukung keputusan UX §9.7) |
| Ekspor data platform (2 rute non-API: studio data + rilis ekspor) | **RETAIN + REFACTOR** | Setiap ekspor tercatat (siapa, apa, kapan) |
| Langganan organisasi (UI Studio) | lihat **D2** (data) | Studio = antarmuka; aturan "keputusan langganan, bukan pembayaran" |
| Pengajuan organisasi (UI Studio) | lihat **D2/D1** | — |
| Konfigurasi sistem (`system_settings`) | lihat **D2** | Bersama |

---

## 1. Scope & goal
- **Scope:** operasi platform oleh admin: pusat berkas, email engine, template & menu, workflow, modul/rilis aplikasi, tema, ekspor data.
- **Goal:** platform dapat dikonfigurasi dengan aman (setiap perubahan berdampak-luas terkendali + tercatat); berkas & email punya jejak; ekspor tidak pernah sunyi.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Super admin | ubah konfigurasi, rilis, template, tema, ekspor | `platform` |
| Platform admin | melihat + sebagian ubah (mis. pratinjau) | `platform` |
| Org admin | memakai template/mengelola berkas organisasinya | `organization` |
**Aturan:** perubahan berdampak-luas (tema global, workflow, menu) = konfirmasi eksplisit + pratinjau + audit; ekspor data = tercatat; creator ≠ verifier untuk operasi produksi (Standards §2.3).

## 3. Data (11 tabel terverifikasi produksi)
`file_assets` (metadata + tanda tangan + kategori) + `file_blobs` (isi) + `file_share_links` (berbagi terbatas) · `activity_email_outbox` + `activity_email_preferences` + `activity_email_settings` + `activity_email_tests` · `application_templates` + `application_menu_layouts` · `workflow_configurations` · `meeting_email_recipients` (jembatan D6). Terhubung: `system_settings` (D2), `dashboard_layouts` (D7), `organization_subscriptions` (D2).
**Aturan:** berkas tidak pernah dihapus fisik saat "dihapus" di UI (arsip + status); email = turunan kejadian (bukan sumber kebenaran); template = kode/konfigurasi berversi.

## 4. Workflow
1. **Berkas:** unggah (`POST /api/files`: kategori, batas ukuran, tanda tangan) → `file_assets` + `file_blobs` → dipakai domain lain → berbagi via `file_share_links` (berlaku terbatas) → arsip.
2. **Email:** kejadian → outbox → kirim (SMTP Gmail) → status kirim + `email_settings`/`preferences` menghormati pilihan pengguna → `email_tests` untuk uji kirim.
3. **Template & menu:** susun template (`application_templates`) + tata letak menu (`application_menu_layouts`) → pratinjau → terbit (audit).
4. **Workflow:** konfigurasi alur (`workflow_configurations`) → pratinjau → aktif (audit; uji `verify-governance-workflows`).
5. **Rilis modul:** kelola modul aplikasi → rilis (`studio-releases`) → tercatat + dikomunikasikan.
6. **Ekspor:** permintaan ekspor (data studio/rilis) → berkas hasil + **jejak ekspor**.

## 5. UI & navigasi
`/studio/*` (Beranda, Website, Aplikasi, Data+ekspor, Dashboard, Workflow, Organisasi, Langganan, Pengajuan-organisasi, Tema, Email, Modul, Rilis, Tutorial). **REFACTOR:** semua aksi berdampak-luas memakai pola konfirmasi + pratinjau + audit; pusat berkas memakai state standar §8.

## 6. API & kontrak
Rute ekspor non-API (studio data, rilis ekspor) + `POST /api/files` (kontrak pipeline dilindungi) + `/api/files/[id](/share)` + `file_share_links` token. Aksi: `studio-*.ts` (6), `design-theme.ts`, `editor-media.ts`, `email-controls.ts`, `activity-email.ts`, `website-pages.ts` (D10). Format ekspor = kontrak (Foundations §2).

## 7. Mobile
Admin mobile terbatas (`admin-audit`, `more`) — parity untuk yang relevan; konfigurasi platform utama = web.

## 8. State model & validation
12 state wajib; kritis: **conflict** (dua admin mengubah konfigurasi — jangan menimpa), **error** (unggah gagal/terlalu besar — pesan jelas), **partial data** (ekspor parsial dilaporkan), **stale** (pratinjau vs terbit — tampilkan waktu). Validasi: batas ukuran/jenis berkas; token share berlaku terbatas; konfigurasi workflow valid sebelum aktif.

## 9. Error handling
Kirim email gagal = status + retry (outbox tidak hilang); ekspor gagal = tanpa file setengah jadi; unggah ditolak = alasan (ukuran/jenis).

## 10. Audit & analytics
Semua perubahan konfigurasi/tema/workflow/rilis/ekspor = `audit_events`; pemakaian berkas & email = query periode (aturan #2).

## 11. Notification
Rilis/permukaan konfigurasi penting → notifikasi ke admin terkait (bersumber); email transaksional = produk D8 yang memakai engine ini.

## 12. Integration
Semua domain (berkas & email dipakai lintas domain), D2 (langganan/pengajuan UI), D8 (notifikasi memakai engine), D10 (tema situs), Cloudinary (media — kredensial DECISION PENDING).

## 13. Migration & data historis
Tidak ada migrasi baru; berkas & outbox = arsip. Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-studio-controls`, `test-studio-history` (+responsive), `test-studio-releases`, `test-studio-units`, `test-studio-templates` (**base-fail yang diketahui**), `test-email-studio-responsive`, `test-workflow-configurations`, `verify-cloudinary-file-service`, `verify-file-center-contract`, `verify-governance-workflows`. **Wajib tambah:** uji jejak ekspor, uji `file_share_links` kedaluwarsa, uji konflik konfigurasi. ✅ (2026-11-29) `verify-studio-guardrails` (`test:studio-guardrails`): jejak ekspor (audit `studio.data.exported` + `studio.config_history.exported` DITAMBAHKAN) + `file_share_links` kedaluwarsa/cabut/kuota. Sisa jujur: uji konflik konfigurasi (rollback simultan).

## 15. Rollout & release
Perubahan platform = rilis kecil + pratinjau; ekspor/perubahan berdampak-luas = jadwal + pemberitahuan; parity tool bila menyentuh migrasi.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Konfigurasi berdampak-luas tanpa pratinjau | tinggi | pola konfirmasi+pratinjau+audit (§4) |
| Ekspor data sunyi (tanpa jejak) | tinggi | aturan jejak ekspor + uji |
| Kredensial Cloudinary tak terlacak (DECISION PENDING) | sedang | INVESTIGATE (ADR §5 #5) |
| `file_share_links` bocor/terlalu lama | sedang | masa berlaku + uji §14 |
| Email outbox diandalkan sebagai data | rendah | aturan: kejadian = sumber |

## 17. Acceptance criteria (D12 "selesai")
1. Setiap aksi berdampak-luas Studio = konfirmasi + pratinjau + audit (uji).
2. Setiap ekspor = jejak tercatat (uji).
3. Pusat berkas: unggah → pakai → bagikan → arsip teruji; share link kedaluwarsa berperilaku benar.
4. Email outbox: gagal kirim tidak menghilangkan entri (uji).
5. Regresi tes domain hijau (kecuali `test-studio-templates` base-fail yang dilaporkan jujur).

## 18. Rollback plan
Kode/konfigurasi = revert PR + konfigurasi sebelumnya (berversi/audit); berkas/outbox = arsip tanpa DELETE.

## 19. DECISION PENDING (domain)
1. **Lokasi kredensial Cloudinary** (env? `system_settings`?) — INVESTIGATE (gerbang sebelum perubahan pipeline media).
2. Kebijakan `file_share_links` (masa berlaku default, akses anonim).
3. Strategi rilis & komunikasi perubahan platform ke organisasi pengguna (Fase 8 governance).

## 20. Dokumen terkait
ADR-005 · UX §2.7/§3/§4 (T11/T12/T13) · Foundations §1/§4 · Standards §4/§5 · domain: D2 (langganan/pengajuan), D8 (email/notifikasi), D10 (tema situs), semua domain (berkas). **Dokumen domain Fase 4 TUNTAS 12/12** — lanjut ke implementasi bertahap + Fase 5.
