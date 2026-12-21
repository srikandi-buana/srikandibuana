# V10_DOMAIN_PELATIHAN.md — Domain D9: Pelatihan & Literasi

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D9 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#9 dari 12 domain** — domain lengkap dengan cakupan moderat (risiko operasional lebih rendah dari D1–D8). Antrian: D1 ✅ D3 ✅ D5 ✅ D4 ✅ D6 ✅ D8 ✅ D7 ✅ D2 ✅ → **D9** → D10 → D11 → D12.
**Basis:** ADR-005 · UX §2.3/§3/§4 · Foundations §1 · bukti produksi 5 tabel.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Sesi pelatihan (`training_sessions` + `training_enrollments`) | **RETAIN** | Pendaftaran + kehadiran terlacak |
| Asesmen & sertifikat (`training_assessments`, `training_certificates`) | **RETAIN** | Hasil belajar + penerbitan sertifikat tercatat |
| Tutorial/materi (`training_tutorials` — 0110; `training-tutorials` aksi) | **RETAIN + REFACTOR** | Mobile `materials` hanya `status='published'` (draf tidak bocor); state materi perlu standar §8 |
| Kehadiran pelatihan (mobile `/api/mobile/trainings/attendance`) | **RETAIN + REFACTOR** | Parity dengan check-in D5 (aturan offline) |
| Materi + pengampu (D8 `pesan-bidang`, D5 kegiatan) | konsultasi lintas domain | — |

---

## 1. Scope & goal
- **Scope:** perencanaan & penyelenggaraan pelatihan, pendaftaran/kehadiran, asesmen, sertifikat, tutorial/materi belajar (publikasi ke anggota & mobile).
- **Goal:** anggota mudah menemukan & mengikuti pelatihan; hasil belajar (asesmen/sertifikat) punya jejak; materi terbit hanya bila memang siap.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Anggota | ikuti pelatihan, akses materi `published`, lihat sertifikat miliknya | `self` |
| Pengampu/pengurus | kelola sesi, asesmen, terbitkan materi | `organization` / `field:<bidang>` |
| Org admin | kelola program pelatihan | `organization` |
**Aturan:** materi `draft` **tidak pernah** bocor ke anggota (teruji); penerbit sertifikat ≠ peserta; kehadiran tidak pernah diklaim tanpa bukti (aturan jujur D5 berlaku).

## 3. Data (5 tabel terverifikasi produksi)
`training_sessions` · `training_enrollments` · `training_assessments` · `training_certificates` · `training_tutorials` (status `draft|published`, slug divalidasi). Terhubung: `member_checkins` (D5 — kehadiran fisik), `file_assets` (materi), `notification_deliveries` (D8).
**Aturan:** tanpa DELETE riwayat pelatihan; sertifikat = arsip abadi.

## 4. Workflow
1. **Perencanaan:** susun seselaras bidang → jadwal `training_sessions` → publikasi.
2. **Pendaftaran:** anggota daftar (`training_enrollments`) → konfirmasi → kehadiran (API mobile attendance / check-in D5).
3. **Pembelajaran:** materi `training_tutorials` (draf → terbit) → akses anggota/mobile (`/api/mobile/materials` — `published` only).
4. **Asesmen & sertifikat:** nilai `training_assessments` → kelulusan → `training_certificates` (nomor + penerbit tercatat).
5. **Notifikasi:** undangan/pengingat sesi, materi baru terbit, sertifikat terbit (bersumber).

## 5. UI & navigasi
Publik: `/pelatihan` (daftar terbuka) · Anggota: `/app` area materi + mobile `materials`, `trainings/attendance` · Pengurus: kelola pelatihan di `/app/pengurus` atau bidang terkait. **REFACTOR:** state materi (kosong/draf/terbit) mengikuti standar §8.

## 6. API & kontrak
`/api/mobile/materials` (GET daftar + `?slug=` detail; **hanya `published`** — kontrak dilindungi), `/api/mobile/trainings/attendance`. Aksi: `training.ts`, `member-training.ts`, `training-tutorials.ts`. Slug materi = identifier publik.

## 7. Mobile
`materials` (materi belajar) + attendance — parity dijaga (Standards §9). **Fase 5:** unduh materi untuk baca offline (status unduhan eksplisit).

## 8. State model & validation
12 state wajib; kritis: **empty** (belum ada materi/kegiatan = ajakan jelas), **stale** (jadwal berubah → tanda waktu), **validation** (slot penuh, nilai di luar rentang), **failed network** (pendaftaran = idempotent + retry). Validasi: slug unik; status materi hanya `draft|published`.

## 9. Error handling
Akses materi draf oleh anggota = **404/403 jelas** (draf tidak pernah terekspos); kehadiran ganda = ditolak beralasan; sertifikat belum terbit = status jujur.

## 10. Audit & analytics
Penerbitan materi, perubahan nilai asesmen, penerbitan sertifikat = audit (`occurred_at`). Analytics: keikutsertaan & kelulusan per periode = query (aturan #2).

## 11. Notification
Undangan/pengingat sesi (sumber: `training_sessions`), materi terbit, sertifikat siap. Semua bersumber + deep-link.

## 12. Integration
D5 (check-in kehadiran), D8 (notifikasi/pengumuman), D12 (file materi), D3 (biaya pelatihan → anggaran, bila ada).

## 13. Migration & data historis
Tidak ada migrasi baru; riwayat pelatihan & sertifikat = arsip abadi. Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-training-tutorials`, `verify-mobile-training-cancel`. **Wajib tambah:** uji materi draft tidak bocor (sudah ada sebagian di `test-mobile-member` — perluas), uji pendaftaran → kehadiran → sertifikat rantai penuh, uji peran pengampu. ✅ (batch 3) `verify-training-chain` (`test:training-chain`): rantai pendaftaran→kehadiran→sertifikat penuh (slot registered|waitlisted, enum kehadiran + perekam + audit, izin terbit, kelayakan 'hadir', unik) + materi draft tidak bocor (published-only di `/api/mobile/materials`). Sisa jujur: peran pengampu — belum ada implementasi peran terpisah (penerbitan sertifikat memakai izin `field:pelatihan:certificate:issue`); kewajiban uji gugur sampai peran dibangun.

## 15. Rollout & release
Rilis kecil; smoke: 1 sesi → daftar → materi terbit → asesmen → sertifikat. Parity tool hijau bila menyentuh migrasi.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Materi draf bocor ke anggota | sedang | uji published-only (permanen) |
| Sertifikat tanpa asesmen nyata | sedang | rantai data + audit |
| Kehadiran diklaim tanpa bukti | sedang | aturan jujur (D5) berlaku |

## 17. Acceptance criteria (D9 "selesai")
1. Rantai penuh sesi → pendaftaran → kehadiran → asesmen → sertifikat teruji.
2. Materi `draft` tidak dapat diakses anggota (uji web + mobile).
3. Statistik pelatihan = query + periode.
4. Regresi tes domain hijau.

## 18. Rollback plan
Kode = revert PR; data pelatihan/sertifikat tanpa rollback penghapusan (koreksi = entri baru beralasan).

## 19. DECISION PENDING (domain)
1. Kebijakan sertifikat digital publik (verifikasi online seperti dokumen D6?) — butuh keputusan organisasi.
2. Kurikulum standar antar-bidang.

## 20. Dokumen terkait
ADR-005 · UX §2.3/§3/§4 · Foundations §1 · Standards §4/§9 · domain: D5 (kehadiran), D8 (pengumuman), D12 (file).
