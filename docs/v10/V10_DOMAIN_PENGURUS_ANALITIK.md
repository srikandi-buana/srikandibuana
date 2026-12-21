# V10_DOMAIN_PENGURUS_ANALITIK.md — Domain D7: Pengurus, Perencanaan & Analitik

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D7 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#7 dari 12 domain** — lapisan keputusan organisasi (persetujuan, delegasi, laporan AI, analitik) dengan aturan keras UX #2 (angka traceable). Antrian: D1 ✅ D3 ✅ D5 ✅ D4 ✅ D6 ✅ D8 ✅ → **D7** → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-005 · UX §2.6/§3/§4 (T5/T13/T15) · Foundations §1 · bukti produksi 6 tabel inti.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Persetujuan (kerja sama `field_workplans` + `workplan_approvals` aksi) | **RETAIN + REFACTOR** | Alur keputusan + alasan wajib; state conflict saat ditinjau (UX §7.8) |
| Delegasi persetujuan (`approval_delegations` — 0051) | **RETAIN + REFACTOR** | Delegasi tercatat; **wajib** uji peran & masa berlaku |
| Tugas pengurus (`management-tasks`, `member-tasks`, `workplan-approvals` aksi) | **RETAIN** | Terhubung `field_tasks` (D5) |
| **Laporan AI** (`report_drafts` — 0115; `laporan-ai.ts`) | **RETAIN** (mode jujur) | Draf ≠ keputusan; privasi ketat (3 kredensial & angka sensitif TIDAK masuk konteks LLM); tanpa kunci LLM = unavailable jujur |
| **Analitik cerdas** (`analytics_runs` — 0113) | **RETAIN + REFACTOR** | Setiap angka = query + periode (aturan #2 UX); label "hasil analisis, bukan keputusan" |
| Dashboard (`dashboard_layouts` — 0095, + `custom-widget-card`) | **REFACTOR** | Larangan angka statis; widget = query terlacak |
| Rekrutmen (`member_recruitment_*` — 0107) | **RETAIN** | Kepemilikan keputusan = D1 (rujuk `V10_DOMAIN_IDENTITAS_KEANGGOTAAN.md`) |
| Workspace/layout pribadi (`workspace-density`, `launcher-layout`, `dashboard-layouts` personal) | **RETAIN** | Preferensi tampilan |

---

## 1. Scope & goal
- **Scope:** lapisan keputusan pengurus: persetujuan & delegasi, tugas pengurus, laporan AI (draf), analitik, dashboard.
- **Goal:** setiap keputusan punya dasar data + alasan + jejak; AI membantu menyusun **tanpa pernah memutuskan**; setiap angka yang tampil dapat ditelusuri sumbernya.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Pengurus (chair/secretary/treasurer/field_coordinator) | persetujuan sesuai domainnya, draf laporan, analitik | `organization` / `field:<bidang>` |
| Org admin | persetujuan berat + pengawasan | `organization` |
| Anggota | ajukan (rencana/tugas) untuk ditinjau | `self` |
| Platform admin | melihat analitik lintas organisasi (terbatas) | `platform` |
**Aturan:** pendaftar ≠ penyetuju; delegasi hanya dari pemegang peran ke penerima yang memenuhi syarat + tercatat + ber-masa; keputusan AI **tidak pernah** otomatis (finalisasi/distribusi/klaim/kredit = manusia).

## 3. Data (6 tabel inti terverifikasi + terhubung)
`approval_delegations` · `report_drafts` (draf + penanda anjuran/verifikasi) · `analytics_runs` (hasil analisis + sumber) · `dashboard_layouts` · `member_recruitment_cards` + `member_recruitment_updates` (keputusan = D1). Terhubung: `field_workplans` + guard lifecycle (0038/0039, D5), `field_tasks`, `finance_*` (sumber analitik keuangan), `audit_events` (jejak keputusan).
**Aturan:** setiap baris `report_drafts`/`analytics_runs` menyimpan **referensi sumber data + periode**; draf AI diberi penanda "anjuran/verifikasi" yang dibedakan tegas.

## 4. Workflow
1. **Persetujuan:** ajukan (rencana kerja/laporan/klaim) → tinjau (data dasar + dampak terlihat) → setujui / tolak **beralasan** / delegasikan → audit (`occurred_at`, sebelum-sesudah).
2. **Delegasi:** pemegang peran menetapkan delegasi (penerima + cakupan + masa) → penerima bertindak atas nama → jejak delegasi melekat pada keputusan.
3. **Laporan AI:** `kumpulkanData` (6 domain; privasi: **3 kredensial warga & angka saldo/kas TIDAK masuk konteks**; data sensitif hanya dengan consent) → `susunDraf` (penanda anjuran vs fakta; prompt injection TIDAK dieksekusi) → `simpanDraf` (status `draft`) → **manusia** menyunting & memutuskan lanjut.
4. **Analitik:** jalankan analisis (`analytics_runs`) → hasil + sumber + periode → dashboard → ekspor (tercatat).
5. **Dashboard:** susun layout widget → setiap widget = query terlacak → angka dapat diklik ke rinciannya.

## 5. UI & navigasi
`/app/pengurus/*` (persetujuan, tugas, rekrutmen, laporan-ai, analitik, rencana-kerja) + mobile `approvals` + Studio → Analitik (platform). **REFACTOR:** setiap kartu persetujuan = data dasar + dampak + aksi dengan alasan wajib untuk penolakan (UX §2.6); setiap angka dashboard = tautan sumber (aturan #2 UX).

## 6. API & kontrak
Server actions: `workplan-approvals.ts`, `approval-delegations.ts`, `laporan-ai.ts` (hanya `kumpulkanData`/`susunDraf`/`simpanDraf` — **wajib `use server`**), `analitik.ts`, `dashboard-layouts.ts`, `management-tasks.ts`, `member-tasks.ts`. Mobile: `/api/mobile/approvals(+decision)` — kontrak mundur.

## 7. Mobile
`approvals` (tinjau + putuskan) — **REFACTOR Fase 5:** keputusan lapangan offline = antre dengan tampilan "menunggu kirim" (pessimistic; keputusan tidak pernah hilang diam-diam).

## 8. State model & validation
12 state wajib; kritis: **conflict** (data berubah saat ditinjau → muat ulang, jangan menimpa — UX §7.8), **stale** (keputusan atas data basi → tampilkan waktu data), **optimistic DILARANG** untuk keputusan/finansial, **empty** (antrean persetujuan kosong = kabar baik, bukan layar bisu). Validasi: alasan tolak 3–500; masa berlaku delegasi; draf AI wajib menyebut periode sumber.

## 9. Error handling
Gagal memuat data dasar = keputusan **ditahan** (jangan izinkan putus tanpa data); AI unavailable = pesan jujur (tanpa draf palsu); angka tak terlacak = jangan tampilkan (lebih baik kosong daripada menyesatkan).

## 10. Audit & analytics
Semua keputusan + delegasi + finalisasi = `audit_events`; ekspor analitik tercatat. Meta-analytics: beban persetujuan per peran (query, bukan angka hiasan).

## 11. Notification
Penugasan persetujuan (ke peninjau), hasil keputusan (ke pemohon + alasan), masa berlaku delegasi akan habis, draf laporan siap ditinjau. Semua bersumber + deep-link.

## 12. Integration
D1 (peran/penugasan), D3 (sumber angka keuangan untuk analitik/laporan), D5 (program/laporan lapangan), D6 (penerbitan dokumen laporan), D11 (mesin LLM bersama), D8 (notifikasi/email).

## 13. Migration & data historis
Tidak ada migrasi baru; `report_drafts`/`analytics_runs` = arsip abadi (riwayat analisis tidak dihapus). Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-laporan-ai` (5/5 — injeksi tidak dieksekusi, privasi, tanpa distribusi otomatis), `test-analitik-cerdas` (5/5), `test-dashboard-layouts`, `test-langganan` (paywall modul ai/bank). **Wajib ditambah (cek dulu keberadaan, jangan duplikasi):** uji delegasi (masa berlaku + peran + jejak), uji conflict persetujuan, uji traceability angka dashboard, uji peran persetujuan (positif + ditolak). Sebagian ✅ (batch 1): delegasi masa-berlaku+peran+jejak = `verify-approval-delegation`. ✅ (batch 3) `verify-approval-conflicts` (`test:approval-conflicts`): konflik persetujuan ganda (sekali-putuskan 'submitted') + peran persetujuan (positif/ditolak: creator≠approver, izin eksplisit) + alasan wajib + jejak. ✅ (batch 4) `verify-dashboard-traceability` (`test:dashboard-traceability`): traceability angka dashboard — 39 widget terlacak ke 18 tabel sumber (setiap widget punya penyaji kueri, tabel deklarasi benar-benar dikueri, tanpa angka statis, tanpa kode mati).

## 15. Rollout & release
Perubahan lapisan keputusan = rilis kecil + uji peran manual (1 keputusan per peran). Parity tool hijau bila menyentuh migrasi.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Angka dashboard/analitik tak terlacak (melanggar aturan #2) | tinggi | REFACTOR §5 + uji traceability |
| AI "memutuskan" tanpa manusia | tinggi | batas kode laporan-ai (tanpa finalisasi/distribusi) + uji |
| Kebocoran data sensitif ke konteks LLM | tinggi | guard privasi (3 kredensial + angka kas) + uji |
| Delegasi lama masih berlaku | sedang | masa berlaku + notifikasi |
| Keputusan atas data basi | sedang | tanda waktu data (§8) |

## 17. Acceptance criteria (D7 "selesai")
1. Setiap angka dashboard/analitik dapat diklik ke query sumber + periode (uji).
2. Rantai draf AI terbukti: tanpa keputusan otomatis, tanpa data sensitif, tanpa eksekusi injeksi (uji laporan-ai lulus + tambahan).
3. Delegasi: masa berlaku + jejak pada keputusan teruji.
4. Persetujuan: tolak beralasan; conflict ditangani tanpa menimpa.
5. Regresi tes domain hijau.

## 18. Rollback plan
Kode = revert PR. Keputusan tercatat = tidak di-rollback (koreksi = keputusan baru beralasan). Layout dashboard = preferensi pengguna (mudah dikembalikan).

## 19. DECISION PENDING (domain)
1. Model langganan modul AI (kuota/batas pemakaian per organisasi) — terkait langkah 55 metering (antrian pause).
2. Cakupan laporan otomatis yang boleh diterbitkan (saat ini: hanya draf).
3. Definisi metrik "kesehatan bisnis" (langkah 56) — butuh keputusan organisasi.

## 20. Dokumen terkait
ADR-005 · UX §2.6/§3/§4 (T5/T13/T15) · Foundations §1/§4 · Standards §4/§7 · domain: D1 (peran & rekrutmen), D3 (angka keuangan), D5 (data program), D6 (penerbitan), D11 (LLM), D8 (notifikasi).
