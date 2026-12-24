# V10_DOMAIN_BIDANG_LAPANGAN.md — Domain D5: Bidang & Operasi Lapangan

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D5 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#3 dari 12 domain** — memuat fitur hasil remediasi P0 (sensor IoT, citra lahan) yang butuh penerimaan resmi + operasi lapangan berisiko (offline). Setelah D1/D3. Antrian: D1 ✅ → D3 ✅ → **D5** → D4 → D6 → D8 → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-005 · UX §2.6/§3/§4 (T8) · Foundations §1/§5 · addendum Fase 0 (remediasi P0) · bukti produksi 25 tabel.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Registri bidang (`field_applications`, unik per-organisasi sejak 0121) | **RETAIN** | Kunci struktural; `field_key` = kontrak identifier |
| Struktur & tim (`field_team_assignments`, `field_structure_terms`, `field_module_toggles`) | **RETAIN** | Berfungsi; toggles modul per bidang |
| Program & siklus (`field_programs`, `field_program_indicators`, guard 0035–0037) | **RETAIN** | Lifecycle guard teruji |
| Rencana kerja (`field_workplans`, 0038/0039) | **RETAIN** | Terhubung persetujuan D7 |
| Tugas lapangan (`field_tasks`, attachments, comments, `field_task_discussion`) | **RETAIN + REFACTOR** | Offline queue + state sync wajib (UX §7.10–11) |
| Formulir dinamis (`field_forms`, versions, submissions, form-builder 0088) | **RETAIN** | Builder + ekspor berfungsi |
| Anggaran bidang (`field_budget_links`, `field_budget_line_programs`) | **RETAIN** | Tertaut keuangan D3 |
| Dokumen lapangan (`field_document_links`) | **RETAIN** | Tertaut sekretariat D6 |
| **Sensor IoT** (`sensor_devices/readings/alerts` — 0117, hasil remediasi P0) | **REBUILD-APPLY ✓ → RETAIN + verifikasi penerimaan** | Tabel kini ADA di produksi; butuh uji asap produksi (§17) |
| **Citra lahan/drone** (`field_imagery_captures/annotations` — 0118) | **REBUILD-APPLY ✓ → RETAIN + verifikasi penerimaan** | Sama; statistik warna jujur (bukan diagnosis) |
| Check-in anggota (`member_checkins` — 0116) | **RETAIN + REFACTOR** | GPS jujur; offline queue |
| Pertanian (`agriculture_plots/cycles/harvests/visits`) | **RETAIN** | Rantai traceability produk (ke D4) |
| Konsol bidang UI (`FieldSensorSection`, `CitraConsole`, `FieldPembayaranSection` dkk.) | **RETAIN + REFACTOR** | Standar 12 state + polling jujur |

---

## 1. Scope & goal
- **Scope:** operasi lapangan per bidang (`field_key`): program, tugas, formulir, anggaran bidang, dokumen, sensor IoT, citra lahan, check-in, pertanian.
- **Goal:** kerja lapangan tercatat apa adanya (termasuk saat sinyal buruk), data sensor/citra tidak diklaim lebih dari yang diukur, setiap angka program dapat ditelusuri.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Anggota bidang | tugas/check-in/formulir miliknya | `field:<bidang>` + `self` |
| Field staff | `field:<bidang>:data:write` (isi data lapangan) | `field:<bidang>` |
| Field coordinator | `field:<bidang>:manage` (sensor, status, hapus capture) | `field:<bidang>` |
| Pengurus (chair/org_admin) | persetujuan program/anggaran bidang | `organization` |
Batas: hapus capture butuh `:manage` + alasan 3–500 (aturan citra); status sensor diubah beralasan; token sensor ditampilkan sekali (hash-only).

## 3. Data (25 tabel terverifikasi produksi)
`field_applications` (registri; PK `(organization_id, field_key)` sejak 0121) · `field_team_assignments` · `field_structure_terms` · `field_module_toggles` · `field_programs` + `field_program_indicators` · `field_workplans` · `field_activities` · `field_tasks` + `field_task_attachments` + `field_task_comments` · `field_forms` + `field_form_versions` + `field_form_submissions` · `field_budget_links` + `field_budget_line_programs` · `field_document_links` · `field_imagery_captures` + `field_imagery_annotations` · `sensor_devices` + `sensor_readings` + `sensor_alerts` · `member_checkins` · `agriculture_plots` + `agriculture_cycles` + `agriculture_harvests` + `agriculture_visits`.
**Aturan:** semua ber-`organization_id` + `field_key`; pembacaan sensor **apa adanya** (nilai mustahil DITOLAK, bukan "dibersihkan"); statistik citra = angka warna **bukan diagnosis tanaman**; check-in tidak pernah mengklaim "hadir" tanpa bukti GPS.

## 4. Workflow
1. **Program:** rencana → indikator → kegiatan (`field_activities`) → tugas → laporan → evaluasi; guard lifecycle (0035–0037) mencegah perubahan pada program tutup.
2. **Tugas lapangan:** penugasan → kerja (lampiran + komentar + diskusi) → selesai; saat offline → antre (§8) → sinkron.
3. **Sensor IoT:** perangkat daftar (token `sens_*`, hash disimpan) → ingest `POST /api/iot/readings` (Bearer, batch 1–20, 12 metrik, validasi batas kewajaran) → ambang per perangkat (tanpa bawaan yang dikarang) → pelanggaran buka `sensor_alerts` + notifikasi **hanya saat transisi** → pulih = `closed_at`.
4. **Citra lahan:** unggah via `POST /api/files` (kategori `citra-lahan`, ≤3 MiB) → capture (waktu, ketinggian 0–10.000 m, sumber, petak opsional) → anotasi poligon 3–64 titik → statistik warna diukur di peramban + dihitung ulang server → ringkasan perubahan antar waktu ("perubahan warna, bukan diagnosis").
5. **Check-in:** jenis kegiatan|pelatihan|rapat|mandiri; GPS + akurasi (bbox Indonesia; akurasi 1–5000 m); cap 20/hari → 429 jujur.
6. **Pertanian:** petak → siklus → panen → kunjungan; jadi sumber traceability produk (D4).

## 5. UI & navigasi
`/app/bidang/[field]/[section]` (konsol per bidang: program, tugas, anggaran, hasil, **citra**, **sensor**, pertanian, formulir, dokumen) + mobile: `checkin`, `tasks`, `materials`. Polling sensor 30 detik dengan label jujur; galeri citra + kanvas anotasi. **REFACTOR:** standar state §8 untuk semua konsol.

## 6. API & kontrak
`POST /api/iot/readings` (kontrak perangkat — dilindungi; skema batch tidak berubah), `GET /api/sensor/readings` (konsol), `/api/mobile/checkins` (GET riwayat + POST), `/api/mobile/tasks(+attachments/comments)`, `/api/files` (pipeline unggah). Kontrak identifier: `field_key`, `device_code`.

## 7. Mobile
`checkin.tsx` (izin/GPS gagal dilaporkan apa adanya), `tasks`, `materials`. **REFACTOR Fase 5:** antrean offline untuk check-in + tugas; status sinkron per entri (Tertunda/Terkirim/Gagal); aksi finansial tidak optimistic.

## 8. State model & validation
12 state wajib; kritis: **offline/sync** (check-in, tugas), **conflict** (check-in ganda, capture diedit bersamaan — jangan menimpa diam-diam), **partial data** (ingest batch sebagian gagal → laporkan per baris), **stale** (pembacaan sensor: "diperbarui X lalu"). Validasi: waktu catat tak boleh masa depan/>30 hari; poligon ternormalisasi 0..1; catatan maksimum per kolom.

## 9. Error handling
Nilai di luar batas kewajaran = ditolak **beralasan** (sensor rusak/typo); GPS tidak valid = pesan terus terang (`validasiTitikGps`); tanpa ambang = "tanpa ambang" (tanpa klaim); kegagalan sinkron tidak menghilangkan entri antrean.

## 10. Audit & analytics
Audit sebelum-sesudah untuk: status/threshold/token sensor (tanpa rahasia), hapus capture (alasan wajib), status tugas. Analytics: indikator program = query per periode; statistik citra = angka warna dengan penanda "bukan diagnosis".

## 11. Notification
`sensor.peringatan` **hanya saat transisi** aman→melanggar (berulang tak digandakan); tugas ditugaskan; check-in anomali (opsional). Semua bersumber ke baris + `occurred_at`.

## 12. Integration
D3 (anggaran bidang), D4 (panen → traceability produk), D6 (dokumen lapangan), D8 (`pesan-bidang` grup bidang), D9 (materi pelatihan), file pipeline (Cloudinary/aset), push (mobile). Ingest IoT = integrasi eksternal dengan token perangkat.

## 13. Migration & data historis
0117/0118 sudah diterapkan produksi (remediasi P0 — bukti di addendum Fase 0). Tidak ada migrasi baru; pembacaan sensor = data deret waktu yang **tidak** diringkas/diubah; retensi data sensor = **DECISION PENDING** (§19). Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-sensor-iot` (5/5), `test-citra-lahan` (5/5), `test-field-forms`, `test-field-form-export`, `test-field-budgets`, `test-field-documents`, `test-field-modules`, `test-field-structure`, `test-pilot-kegiatan-bidang`, `test-pesan-bidang`, `test-mobile-member` (check-in). **Wajib ditambah:** uji asap produksi sensor/citra pasca-remediasi (§17.5), uji offline queue (Fase 5), uji konflik check-in ganda, uji peran lintas bidang (bidang A tidak boleh baca bidang B). ✅ (2026-11-29) `verify-checkin-conflict` + `verify-cross-field-access` (guard konflik check-in ganda DITAMBAHKAN di `/api/mobile/checkins` — tolak 409 untuk kegiatan yang sama per hari). ✅ (2026-12-24) **fondasi antrean offline Pass 1** (`docs/v10/D5_D3_OFFLINE_QUEUE.md` desain 3 alternatif → A; `src/lib/offline-queue.ts` antrean murni + status jujur tertunda/terkirim/gagal; `sb-offline-banner`/`sb-sync-status` pertama terpasang di app-shell; `npm run test:offline-queue` PASS 6/6; kontrak 409 check-in = replay idempoten tanpa migrasi). Sisa jujur: integrasi antrean di layar mobile (Pass 2, repo mobile); asap produksi = uji jalur-tulis #287.

## 15. Rollout & release
Fitur lapangan = rilis kecil + uji perangkat nyata minimal 1 (sensor) + smoke produksi setelah deploy. Parity tool hijau. Kontrak ingest IoT tidak berubah tanpa kompatibilitas mundur.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Fitur sensor/citra tak teruji di produksi pasca-remediasi | tinggi | acceptance §17.5 (uji asap produksi) |
| Data lapangan hilang saat offline | tinggi | offline queue + status sync (Fase 5) |
| Angka "analisis" citra disalahartikan diagnosis | sedang | label jujur permanen; copy dijaga |
| Check-in ganda/konflik | sedang | cap harian + aturan conflict §8 |
| Lintas bidang bocor (scope) | tinggi | uji peran per bidang (§14) |

## 17. Acceptance criteria (D5 "selesai")
1. Konsol sensor: pembacaan masuk dari `/api/iot/readings` → tampil ≤30 dtk; transisi peringatan notifikasi sekali; pulih menutup alert — **teruji di produksi** (bukan hanya PGlite).
2. Konsol citra: unggah → capture → anotasi → statistik terhitung ulang server; label "bukan diagnosis" tampil.
3. Check-in/tugas memiliki antrean offline + status sinkron yang teruji (Fase 5).
4. Uji peran lintas bidang hijau (A tidak baca B).
5. Regresi tes domain hijau; parity tool hijau.

## 18. Rollback plan
Kode = revert PR. Data sensor/citra/check-in = tanpa DELETE → koreksi via entri baru + alasan; capture dapat dihapus dengan alasan + audit (guard). Kontrak ingest dipertahankan → perangkat lapangan tidak perlu di-flash.

## 19. DECISION PENDING (domain)
1. Retensi/pengarsipan data sensor deret waktu (volume besar) — butuh kebijakan organisasi.
2. Ambang bawaan per jenis target? — **saat ini TIDAK ADA** (keputusan jujur; berubah hanya dengan bukti agronomi resmi).
3. Integrasi perangkat sensor merek pihak ketiga (format ingest alternatif)?

## 20. Dokumen terkait
Addendum remediasi P0 (Fase 0 §5) · ADR-005 · UX §2.6/§3/§4 (T8) · Foundations §1/§4 · Standards §4/§5/§9 · domain: D4 (traceability panen), D3 (anggaran), D8 (pesan-bidang), D6 (dokumen).
