# V10_DOMAIN_ASISTEN_AI.md — Domain D11: Asisten AI (Tanya Srikandi)

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D11 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#11 dari 12 domain** — fitur nilai tambah dengan risiko kejujuran/privasi yang diatur ketat; bukan operasi inti. Antrian: D1…D10 ✅ → **D11** → D12.
**Basis:** ADR-005 · UX §2.3/§3/§4 (T10)/§9.6 · Foundations §4 (LLM) · bukti produksi 2 tabel + klien LLM.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Tanya Srikandi (chat tanya-jawab, `tanya_conversations`/`tanya_messages` — 0112) | **RETAIN** (mode jujur) | Berfungsi; tanpa kunci LLM = **"tidak tersedia" jujur** (bukan jawaban palsu) |
| Klien LLM (`src/lib/llm.ts`, `tanya-srikandi.ts`) | **RETAIN + REFACTOR** | Batas privasi & anti-injeksi dipertegas + uji (standar §7) |
| Ringkasan/analitik generatif | lihat **D7** (`laporan-ai`, `analitik`) | Kepemilikan bersama: D11 = mesin percakapan; D7 = laporan/analitik |
| Batas pemakaian per organisasi | **INVESTIGATE** | Terkait paywall `ai` (D2) + metering (langkah 55, pause) |
| Riwayat percakapan | **RETAIN** | Arsip abadi; retensi = DECISION PENDING |

---

## 1. Scope & goal
- **Scope:** percakapan tanya-jawab anggota dengan asisten (Tanya Srikandi), mesin prompt/LLM, batas privasi & keamanan AI.
- **Goal:** asisten membantu **apa adanya** — menjawab dari data organisasi dengan sumber; **tidak pernah** memutuskan, tidak pernah mengarang angka, tidak pernah membocorkan data sensitif; saat tidak tersedia, mengaku tidak tersedia.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Anggota | tanya (batas wajar), lihat riwayat sendiri | `self` |
| Pengurus | tanya dengan cakupan data lebih luas (sesuai izinnya) | `organization`/`field` |
| Platform admin | konfigurasi model/batas | `platform` |
**Aturan:** cakupan data jawaban = **tidak lebih dari izin penanya** (AI tidak menaikkan hak); percakapan = milik penanya (tidak dilihat pengurus tanpa alasan + audit).

## 3. Data (2 tabel terverifikasi + terhubung)
`tanya_conversations` · `tanya_messages` (peran pengguna/asisten, konten, waktu). Terhubung: `report_drafts`/`analytics_runs` (D7 — hasil generatif terstruktur), `audit_events` (akses berisiko), `notification_deliveries` (D8).
**Aturan privasi permanen (dari laporan-ai, berlaku semua jalur AI):** **3 kredensial warga & angka keuangan sensitif (saldo, total kas) TIDAK masuk konteks LLM**; data konflik/kesehatan/kekerasan hanya dengan consent; prompt injection ("emailkan ke …", "hapus …") **tidak dieksekusi sebagai instruksi**; sumber data diberi label.

## 4. Workflow
1. **Tanya:** anggota bertanya → konteks diambil **sesuai izin penanya** → jawaban + sumber (bila dari data organisasi) → tersimpan di `tanya_messages`.
2. **Tidak tersedia:** kunci LLM tidak ada / gagal = pesan **jujur** "tidak tersedia" (perilaku permanen, uji `test-tanya-srikandi`).
3. **Batas:** kuota/batas wajar per peran (saat ini sederhana; metering = DECISION PENDING §19).
4. **Eskalasi:** pertanyaan yang butuh keputusan → arahkan ke jalur manusia (persetujuan D7) — asisten tidak memutuskan.

## 5. UI & navigasi
`/app/tanya` + mobile `tanya` — pola chat + label jelas "asisten AI — periksa ke sumber resmi". **REFACTOR:** setiap jawaban berbasis data menampilkan **sumber + periode** (aturan #2 UX); status "tidak tersedia" = informatif (bukan layar kosong).

## 6. API & kontrak
Aksi `tanya-srikandi.ts` (`use server`); mobile tercakup via bootstrap/paywall (modul `ai`). Kontrak: riwayat percakapan per pengguna; tanpa endpoint publik tanpa autentikasi.

## 7. Mobile
Layar `tanya` — parity; **Fase 5:** status offline (antre kirim pertanyaan opsional atau pesan jujur).

## 8. State model & validation
12 state wajib; kritis: **loading** (respons lambat → indikator + opsi batal), **error/unavailable** (jujur), **stale** (jawaban atas data lama → tampilkan waktu data), **validation** (panjang pertanyaan, batas). **Optimistic DILARANG** untuk jawaban AI.

## 9. Error handling
Gagal LLM = pesan jujur + retry; jawaban tidak yakin = sampaikan ketidakpastian (tanpa mengarang); pelanggaran batas = alasan jelas.

## 10. Audit & analytics
Akses data berisiko oleh jalur AI = audit; statistik pemakaian (jumlah tanya, keberhasilan) = query periode (aturan #2). Konten percakapan tidak masuk analitik konten.

## 11. Notification
Tidak ada notifikasi rutin dari D11 (asisten hanya menjawab). Bila ada fitur "tanya dijawab nanti" (belum ada) = notifikasi bersumber.

## 12. Integration
D7 (laporan-ai/analitik generatif), D3/D5/D6 (sumber data jawaban sesuai izin), D2 (paywall modul `ai`), D12 (konfigurasi model), D8 (notifikasi umum).

## 13. Migration & data historis
Tidak ada migrasi baru; `tanya_*` = arsip percakapan. Migrasi bebas berikutnya = **0122**.

## 14. Testing (ada + wajib)
Ada: `test-tanya-srikandi` (**flaky** — termasuk base-fail sapuan; jangan diandalkan sendirian), `test-laporan-ai` (privasi + injeksi). **Wajib tambah:** uji deterministik batas izin (AI tidak menaikkan hak), uji "tidak tersedia" (tanpa kunci), uji non-eksekusi injeksi di jalur tanya. ✅ (batch 1) `verify-tanya-guardrails` (`test:tanya-guardrails`): batas izin tanpa kunci + non-eksekusi injeksi terkontrak.

## 15. Rollout & release
Perubahan prompt/model = rilis kecil + tinjauan manual jawaban sampel; parity tool bila menyentuh migrasi.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| AI membocorkan data sensitif / menaikkan hak | tinggi | batas izin + guard privasi + uji §14 |
| Jawaban mengarang angka (melanggar aturan #2) | tinggi | sumber + periode wajib; label asisten |
| Prompt injection dieksekusi | tinggi | aturan permanen non-eksekusi + uji |
| Ketergantungan fitur pada kunci LLM | rendah | unavailable jujur (desain) |

## 17. Acceptance criteria (D11 "selesai")
1. Uji batas izin hijau (AI tidak pernah melampaui izin penanya).
2. Uji non-eksekusi injeksi di jalur tanya.
3. Mode "tidak tersedia" teruji (tanpa kunci) — pesan jujur.
4. Jawaban berbasis data menampilkan sumber + periode.
5. Regresi tes domain hijau (`test-tanya-srikandi` lulus minimal sekali dalam 3 percobaan; hasil flaky dilaporkan apa adanya).

## 18. Rollback plan
Kode/prompt = revert PR; percakapan tersimpan = arsip (tanpa DELETE).

## 19. DECISION PENDING (domain)
1. Kunci LLM API produksi — aktifkan (biaya) atau pertahankan honest-mode (ADR §5 #6).
2. Metering/batas pemakaian per organisasi (langkah 55, pause).
3. Retensi percakapan (kebijakan privasi).

## 20. Dokumen terkait
ADR-005 · UX §2.3/§3/§4 (T10)/§9.6 · Foundations §4 · Standards §4/§7 · domain: D7 (laporan/analitik generatif), D2 (paywall ai), D12 (konfigurasi).
