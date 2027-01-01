# D5_D3_OFFLINE_QUEUE.md — Antrean Offline (Check-in & Kontribusi) — Desain + Fondasi

> V10 · Fase 5 (REFACTOR bertahap) · berlaku 2026-12-24. Dasar: UX §7.10–11,
> `V10_DOMAIN_BIDANG_LAPANGAN.md` §17.3 (antrean offline check-in/tugas),
> `V10_DOMAIN_KEUANGAN.md` §"kontribusi kasir lapangan dengan offline queue".
> Status: **Pass 1 (fondasi + kontrak) dikerjakan; Pass 2 (integrasi klien mobile)
> menyusul di repo mobile** — "kerja repo bertahap (status offline jujur)".

## 1. Kebutuhan (ringkas, dari spesifikasi)

- Aksi aman saat luring **diantre** (check-in, kontribusi draft); aksi berisiko
  **dinonaktifkan dengan alasan**; deteksi kembali-daring → tawarkan sinkron (UX §7.10).
- Status sinkron **per entri**: `Tertunda / Terkirim / Gagal` (D5 §"REFACTOR Fase 5").
- **Aksi finansial tidak optimistic** — kontribusi = draft lokal + konfirmasi saat
  daring; tidak pernah diterapkan otomatis (aturan D5/D3).

## 2. Alternatif yang dibandingkan (wajib >1 solusi)

| Opsi | Isi | Kelebihan | Kekurangan |
|---|---|---|---|
| **A (dipilih)** | Antrean klien (`localStorage`) + transport per-entri + status jujur; replay memakai **id idempoten klien** | Sederhana, teruji murni, tanpa perubahan skema; check-in SUDAH idempoten alami (409 "sudah absen" = sukses-duplikat) | Kapasitas storage klien terbatas; butuh integrasi di klien mobile |
| B | Service-worker Background Sync penuh | Sinkron otomatis tanpa buka aplikasi | Dukungan iOS Safari terbatas; kompleksitas tinggi untuk nilai serupa |
| C | Tolak saat offline dengan pesan jujur (status quo) | Nol kode | Tidak memenuhi D5/D3 |

**Keputusan: A**, bertahap: Pass 1 = pustaka antrean murni + banner status jujur +
kontrak replay; Pass 2 = integrasi layar mobile (repo mobile) memakai kontrak ini.

## 3. Kontrak replay (server yang sudah ada — TANPA migrasi)

Check-in `POST /api/mobile/checkins` body `{kind, refId, note, latitude, longitude,
accuracyM}` → `201` tersimpan; **`409` "Anda sudah absen untuk kegiatan ini hari ini"**
= replay idempoten (sudah tercatat) → antrean menandai **terkirim (duplikat)** — jujur,
tanpa menulis ganda. `429` batas harian & `4xx` validasi = gagal jujur + `lastError`.
Kontribusi = **draft lokal saja** (`contribution_draft`, `autoSend=false`) — tidak
pernah dikirim otomatis; konfirmasi pengguna saat daring = langkah terpisah (pessimistic).

## 4. Status per entri (sumber kejadian nyata, bukan hiasan)

| Status | Arti | Sumber |
|---|---|---|
| `tertunda` | menunggu sinkron / menunggu konfirmasi Anda | antrean lokal |
| `terkirim` | diterima server (termasuk duplikat yang sudah tercatat) | hasil transport |
| `gagal` | percobaan terakhir gagal + `lastError` jujur | hasil transport |

## 5. Implementasi Pass 1 (repo ini)

- `src/lib/offline-queue.ts` — antrean murni (storage injectable; idempoten per id
  klien; FIFO; `flush(transport)` per entri; JSON rusak = antrean kosong, tidak crash).
- `src/lib/use-online-status.ts` + `src/components/offline-banner.tsx` — komponen
  standar **`sb-offline-banner`/`sb-sync-status`** pertama (Standards §7.2): angka
  dari antrean nyata + status `navigator.onLine` nyata; tampil hanya saat luring atau
  ada antrean (tanpa hiasan). Terpasang di `app-shell`.
- `scripts/test-offline-queue.mjs` (`npm run test:offline-queue`) — 9+ kelompok:
  idempotensi id, FIFO, sukses/duplikat/gagal, draft finansial tak pernah auto-kirim,
  pemulihan storage rusak, kontrak banner.
