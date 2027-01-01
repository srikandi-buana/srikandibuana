# V10_DOMAIN_SEKRETARIAT_DOKUMEN.md — Domain D6: Sekretariat & Dokumen

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D6 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#5 dari 12 domain** — fitur hasil remediasi P0 (cetak/serah-terima dokumen mobile) + koreksi temuan audit (klaim tabel `digital_signatures` salah nama). Antrian: D1 ✅ → D3 ✅ → D5 ✅ → D4 ✅ → **D6** → D8 → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-005 · UX §2.6/§3/§4 (T7/T14) · Foundations §1/§2 · addendum Fase 0 (0093/0094 diterapkan) · bukti produksi 13 tabel.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Surat (`secretariat_letters` + `secretariat_letter_dispositions` 0106) | **RETAIN** | Alur surat masuk/keluar + disposisi berfungsi |
| Rapat & notulen (`secretariat_meetings`, `minutes`, `meeting_attendance`, `meeting_decisions`) | **RETAIN** | Kehadiran + keputusan tercatat |
| Dokumen & generator (`secretariat_documents`, `document_files`, `document_generations` [revisi + `content_sha256`]) | **RETAIN** | Generator template + jejak revisi |
| **Tanda tangan digital** (`secretariat_document_endorsements` — dual signature secretary+chair, `verification_token`) | **RETAIN + REFACTOR** | Mekanisme nyata; **koreksi**: klaim RINGKASAN 32 "v9.digital_signatures" = tabel TIDAK ADA (salah nama) — mekanisme = endorsements + hash; tambah uji verifikasi publik |
| Verifikasi surat publik (`/verifikasi-surat/[token]`) | **RETAIN + REFACTOR** | Hasil harus tegas valid/tidak + makna (UX §2.1) |
| **Cetak dokumen mobile** (`secretariat_document_print_grants` — 0093, remediasi P0) | **REBUILD-APPLY ✓ → RETAIN + verifikasi penerimaan** | Tabel kini ADA; token sekali-pakai + kedaluwarsa |
| **Serah-terima dokumen** (`secretariat_document_handover_logs` — 0094) | **REBUILD-APPLY ✓ → RETAIN + verifikasi penerimaan** | Log ≠ bukti kirim (klausa jujur di skema) |
| OCR (`document_ocr_runs` — 0114) | **RETAIN** | Hasil parsial dilaporkan jujur |
| Arsip dokumen | **RETAIN** | Tanpa DELETE (aturan §18.2) |
| Impor sekretariat (`secretariat-import`) | **RETAIN + INVESTIGATE** | Validasi impor massal perlu audit |

---

## 1. Scope & goal
- **Scope:** surat masuk/keluar + disposisi, rapat & notulen, dokumen resmi (generator, revisi, tanda tangan ganda, verifikasi publik), cetak mobile, serah-terima, OCR, arsip.
- **Goal:** setiap dokumen resmi punya jejak lengkap (siapa menyusun, menandatangani, mengesahkan, menyerahkan) dan keasliannya dapat diperiksa publik kapan pun.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Sekretaris (`secretary`) | kelola surat/notulen/dokumen; tanda tangan **Penyusun** | `organization` |
| Ketua (`chair`) | tanda tangan **Penanggung Jawab** + finalisasi | `organization` |
| Org admin | akses penuh sekretariat | `organization` |
| Anggota | lihat dokumen terbit | sesuai hak |
| Publik | verifikasi surat via token | token |
**Aturan dual signature (0050):** setiap dokumen resmi ditandatangani **berurutan** secretary lalu chair; hanya pemegang penugasan peran aktif (policy `document-endorsement-policy.ts`); penerima serah-terima ≠ pelaksana (audit).

## 3. Data (13 tabel terverifikasi produksi)
`secretariat_letters` + `secretariat_letter_dispositions` · `secretariat_meetings` + `secretariat_minutes` + `secretariat_meeting_attendance` + `secretariat_meeting_decisions` · `secretariat_documents` + `secretariat_document_files` + `secretariat_document_generations` (`revision_no`, `content_sha256`) + `secretariat_document_endorsements` (`content_sha256`, `verification_token`, `signer_role`) + `secretariat_document_print_grants` (token_hash, `expires_at`, `consumed_at`) + `secretariat_document_handover_logs` (action `planned|follow_up`; **log bukan bukti kirim**) · `document_ocr_runs`. Terhubung: `file_assets/file_blobs` (D12), `meeting_email_recipients` (email), `field_document_links` (D5).
**Koreksi temuan (audit D6):** **`v9.digital_signatures` TIDAK ADA** — di repo (tidak ada file migrasi memuatnya) maupun produksi; klaim RINGKASAN langkah 32 = salah nama. Mekanisme tanda tangan digital yang benar: `secretariat_document_endorsements` + `secretariat_document_generations.content_sha256` + `verification_token` (perbandingan hash → "isi dokumen telah berubah"). Fitur berfungsi; hanya namanya yang keliru didokumentasikan.

## 4. Workflow
1. **Surat:** terima/catat → disposisi (ke unit/orang + tenggat) → tindak lanjut → arsip; nomor surat = identifier dilindungi.
2. **Rapat:** undangan → notulen + kehadiran + keputusan → distribusi email (`meeting_email_recipients`) → arsip.
3. **Dokumen resmi:** sumber (surat/laporan/field-report) → generator template → `document_generations` (revisi + `content_sha256`) → **tanda tangan ganda berurutan** (secretary → chair; token verifikasi terbit) → terbit → verifikasi publik `/verifikasi-surat/[token]` (hash cocok = VALID; berubah = **"TIDAK VALID — isi dokumen telah berubah"**).
4. **Cetak mobile (0093):** server menerbitkan grant sekali-pakai (hash token, kedaluwarsa) → peramban membuka tampilan cetak **tanpa memindahkan bearer token**.
5. **Serah-terima (0094):** rencana serah (`planned` + `planned_at`) → tindak lanjut (`follow_up` + `completed_at`); catatan jujur: **bukan** bukti pengiriman/penerimaan.
6. **OCR:** unggah → `document_ocr_runs` (hasil parsial apa adanya) → data dipakai form/arsip.

## 5. UI & navigasi
`/app/sekretariat/*` (19 halaman: surat, disposisi, notulen, arsip, dokumen, ocr, ekspedisi, impor, verifikasi, …) + mobile `secretariat*` (letters, meetings, documents, draft, finalization) + publik `/verifikasi-surat/[token]`, `/dokumen`. **REFACTOR:** hasil verifikasi publik = bahasa tegas (UX §2.1); state cetak/serah-terima memakai standar §8.

## 6. API & kontrak
Mobile: `/api/mobile/secretariat/*` (10 rute: documents/letters/meetings + draft/finalization/handover/print) — kontrak mundur (Foundations §2). Identifier: nomor surat, `verification_token`, `token_hash` cetak. Format PDF dokumen = kontrak dilindungi.

## 7. Mobile
6 layar secretariat (letters/meetings/documents/draft/finalization + workspace) — teruji (`test-mobile-secretariat-*` 6 berkas). **REFACTOR Fase 5:** alur serah-terima lapangan + cetak offline (grant token kedaluwarsa = perilaku jelas saat offline).

## 8. State model & validation
12 state wajib; kritis: **conflict** (dokumen direvisi saat proses tanda tangan → hash lama ditolak, jangan menimpa), **partial data** (OCR parsial), **permission denied** (non-peran menandatangani → ditolak + jalur), **error** (token cetak kedaluwarsa/terpakai → pesan jelas + langkah lanjut). Validasi: revisi harus berurutan; grant cetak `expires_at > created_at`; handover CHECK konsistensi (skema 0094).

## 9. Error handling
Verifikasi publik gagal = hasil tegas (bukan halaman kosong); tanda tangan hash tidak cocok = **"TIDAK VALID — isi dokumen telah berubah sejak ditandatangani"** (bahasa permanen); OCR gagal = dilaporkan apa adanya.

## 10. Audit & analytics
Setiap tanda tangan/terbitan/cetak/serah-terima = `audit_events` (`occurred_at`, aktor, sebelum-sesudah); impor massal tercatat. Analytics: volume surat/dokumen per periode = query (aturan #2).

## 11. Notification
Surat masuk/disposisi (ke penerima), tenggat tindak lanjut, tanda tangan menunggu (ke chair), serah-terima terjadwal. Semua bersumber + tautan deep-link.

## 12. Integration
D5 (field-report sebagai sumber dokumen), D3 (laporan keuangan diterbitkan), D8/email (`meeting_email_recipients`, outbox), file pipeline (PDF, unggahan), verifikasi publik (origin `DOCUMENT_VERIFICATION_ORIGIN`).

## 13. Migration & data historis
0093/0094 sudah diterapkan produksi (remediasi P0). Tidak ada migrasi baru; dokumen terbit + endorsement = arsip abadi. Migrasi bebas berikutnya = **0122**. Tabel `digital_signatures` **tidak perlu dibuat** — mekanisme yang ada sudah benar (koreksi dokumentasi, bukan skema).

## 14. Testing (ada + wajib)
Ada: `test-document-generator`, `test-document-endorsements`, `test-document-endorsement-layout`, `test-document-archive`, `test-document-layout`, `test-ocr-dokumen`, `test-mobile-secretariat-*` (6). **Wajib ditambah:** uji asap produksi cetak + serah-terima pasca-remediasi (§17.5), uji verifikasi publik (hash berubah = TIDAK VALID), uji token cetak sekali-pakai/kedaluwarsa, uji peran tanda tangan (hanya secretary/chair aktif). Sebagian ✅ (uji jalur-tulis #287): verifikasi publik hash berubah = TIDAK VALID, token cetak sekali-pakai/kedaluwarsa. ✅ (2026-12-23) **`test:d6-ttd-deterministik`** (7 kelompok): hash isi KANONIK deterministik (`document-content-hash.ts` — perbaikan nyata: `content_json` jsonb mengurutkan ulang kunci sehingga hash `JSON.stringify` lama tak dapat direproduksi dari baris tersimpan; generasi baru memakai serialisasi kanonik — dokumen lama tidak terpengaruh karena verifikasi membandingkan nilai tersimpan, bukan menghitung ulang) + **peran tanda tangan AKTIF penuh** (`valid_from <= now()` & `valid_until` ditegakkan di 5 guard: aksi web ×2, lib ×2, rute mobile finalisasi — dulu hanya `is_active`; penugasan kadaluwarsa/belum berlaku kini DITOLAK, teruji SQL asli vs PGlite) + kontrak sumber. Sisa jujur: asap serah-terima produksi (§17.1 — butuh izin menulis data produksi).

## 15. Rollout & release
Dokumen resmi = sensitif → rilis kecil + smoke (1 dokumen: generate → ttd ganda → verifikasi publik → cetak → serah). Parity tool hijau.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Dokumen berubah setelah ditandatangani tetap "valid" | tinggi | perbandingan `content_sha256` + uji §14 |
| Log serah-terima disalahartikan bukti kirim | sedang | klausa jujur skema + copy UI |
| Token cetak bocor/dipakai ulang | sedang | hash-only + sekali pakai + kedaluwarsa |
| Fitur cetak/serah-terima tak teruji produksi pasca-remediasi | tinggi | acceptance §17.5 |
| Dokumen/klaim nama tabel salah (preseden 32) | rendah | aturan #14 + audit domain ini |

## 17. Acceptance criteria (D6 "selesai")
1. Rantai lengkap 1 dokumen nyata teruji **di produksi**: generate → dual-sign → verifikasi publik (valid & TIDAK VALID setelah perubahan) → cetak mobile (grant sekali-pakai) → serah-terima.
2. Hanya pemegang peran aktif secretary/chair yang dapat menandatangani (uji otomatis).
3. Hasil verifikasi publik tegas + bermakna (UX §2.1).
4. Koreksi nama `digital_signatures` tercatat di RINGKASAN (aturan #14).
5. Regresi tes domain hijau; parity tool hijau.

## 18. Rollback plan
Kode = revert PR. Dokumen/endorsement = tanpa DELETE; pencabutan terbitan = status + alasan + audit (bukan penghapusan). Grant cetak kedaluwarsa sendiri (risiko minimal).

## 19. DECISION PENDING (domain)
1. Retensi dokumen elektronik & lampiran (kebijakan arsip organisasi).
2. Sertifikat elektronik berskala penuh (TTE tersertifikasi) — saat ini "tanda tangan digital ringan" berbasis hash; opsi TTE resmi butuh keputusan organisasi + regulasi.
3. Impor massal: batas aman & validasi berlapis.

## 20. Dokumen terkait
Addendum Fase 0 (remediasi 0093/0094) · ADR-005 · UX §2.1/§2.6/§3/§4 (T7/T14) · Foundations §1/§2 · Standards §4/§5 · domain: D5 (sumber laporan), D3 (laporan diterbitkan), D8 (email), D12 (file).
