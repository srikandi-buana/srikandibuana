# MOBILE_QA_CHECKLIST.md — Sesi QA Perangkat Nyata (Eksekusi untuk User/Tim)

> V10 · 2026-12-24. **Provenance jujur:** mandat "mobile-QA (6 item)" merujuk
> `PROGRAM-REKAYASA-ULANG-V10.md` §2.1 — dokumen itu **tidak ada di repo**. Checklist
> ini diturunkan dari sumber nyata yang tercatat di repo:
> **`apps/mobile/ANDROID-PUBLIC-RELEASE.md`** (gerbang rilis resmi; §3 "Runtime and
> device acceptance") + cakupan rilis yang disetujui di dokumen yang sama. Bila 6 item
> mandat asli berbeda cakupan, checklist ini perlu disesuaikan setelah dokumennya
> tersedia.
>
> Status: **belum pernah dikerjakan** — "No live-account or physical-device QA has
> been completed yet" (`ANDROID-PUBLIC-RELEASE.md` §3). Eksekusi = perangkat nyata +
> akun nyata (di luar jangkauan sandbox); dokumen ini membuat sesi QA-nya siap jalan.

## 0. Persiapan

- Perangkat: **≥1 Android fisik** + **perangkat/API level kedua** (mis. Android 10 & 14).
- Build: APK kandidat dari workflow **Android public APK candidate** (setelah environment
  `android-public-apk-signing` disiapkan pemilik) — lihat `apps/mobile/ANDROID-SIGNING.md`.
- Akun uji disetujui: 1 **anggota** + 1 **pengurus** (alur yang diizinkan) — creator ≠
  verifier untuk uji persetujuan; siapkan juga kasus yang **harus ditolak**.
- Jaringan: normal + lambat (throttle 3G) + mode pesawat (luring).

## 1. Siklus hidup aplikasi (gerbang §3 butir 1)

| # | Langkah | Hasil yang diharapkan | Bukti |
|---|---|---|---|
| 1.1 | Install bersih → buka | Terpasang, layar masuk tampil, tanpa crash | screenshot |
| 1.2 | Masuk (akun anggota) → aplikasi utama | Sesi aktif; data tampil | screenshot |
| 1.3 | Registrasi akun baru (jalur komunitas) | Form tampil; email verifikasi terkirim (sumber kejadian) | screenshot + email |
| 1.4 | Biarkan sesi kedaluwarsa → aksi apa pun | Pesan jujur "sesi kedaluwarsa", minta masuk ulang | screenshot |
| 1.5 | Keluar (sign-out) → coba aksi | Kembali ke layar masuk; sesi tak bisa dipakai | screenshot |
| 1.6 | Update/upgrade dari versi lama | Data lokal selamat; sesi dijelaskan apa adanya | catatan versi |
| 1.7 | Navigasi back + keyboard + safe area | Kembali tidak keluar paksa; keyboard tak menutup input; aman dari notch | screenshot |

## 2. Jaringan buruk / luring (gerbang §3 butir 1; terkait D5/D3 Pass 1)

| # | Langkah | Hasil yang diharapkan | Bukti |
|---|---|---|---|
| 2.1 | Mode pesawat → buka tugas/material | Cache baca-saja tampil dengan **stempel waktu jujur** (`offline-cache.ts`) | screenshot |
| 2.2 | Luring → check-in / aksi tulis | **Ditolak dengan alasan jujur** atau diantre dgn status `Tertunda` (bila klien memakai antrean `offline-queue.ts`) — TIDAK ada klaim "terkirim" palsu | screenshot |
| 2.3 | Kembali daring | Sinkron ditawarkan / aksi terkirim dengan status `Terkirim`/`Gagal` jujur per entri | screenshot |
| 2.4 | Throttle 3G → muat daftar | Skeleton/state loading jujur; gagal jaringan = pesan beda dari gagal kredensial | screenshot |

## 3. Media, izin & lampiran (gerbang §3 butir 2)

| # | Langkah | Hasil yang diharapkan | Bukti |
|---|---|---|---|
| 3.1 | Kamera/galeri/pemilihan dokumen | Izin diminta dg konteks; ditolak = pesan jujur, bukan crash | screenshot |
| 3.2 | Rekam audio + putar ulang | Berfungsi di perangkat | catatan |
| 3.3 | Unggah/unduh lampiran (tugas/pesan) | Ukuran/tipe divalidasi; gagal = dilaporkan apa adanya | screenshot |

## 4. Asap berbasis peran (gerbang §3 butir 3) — **wajib dua arah**

| # | Langkah | Hasil yang diharapkan | Bukti |
|---|---|---|---|
| 4.1 | Anggota: profil, pesan, forum, agenda, tugas | **Diizinkan** sesuai cakupan MVP | screenshot |
| 4.2 | Anggota: akses alur pengurus (admin-users/approvals) | **Ditolak** dg pesan jalur akses (bukan halaman kosong) | screenshot |
| 4.3 | Pengurus: approvals subset yang didukung | Diizinkan; **pendaftar ≠ penyetuju** ditegakkan | screenshot |
| 4.4 | Backend: panggilan API langsung dgn bearer anggota ke rute admin | **403** (kontrak golden) — bukan 200 | log status |

## 5. Batasan yang HARUS tampil jujur (cakupan rilis yang disetujui)

Rilis pertama **tidak** mengiklankan: keuangan/POS, alur sekretariat/administratif penuh,
kotak notifikasi organisasi umum, paritas web penuh, dan pengiriman push native yang andal.
Layar yang menyebut kemampuan tak tersedia **harus mengatakannya apa adanya** (aturan:
jangan klaim placeholder operasional). Verifikasi setiap layar terkait.

## 6. Tanda terima (gerbang §4 — operational sign-off)

| Item | Isi |
|---|---|
| Hasil penerimaan | Tanggal, penguji, perangkat, versi APK + checksum |
| Keterbatasan diketahui | Salin dari §5 + temuan sesi |
| Kepemilikan dukungan/insiden | Nama/peran |
| Rollback plan | Versi sebelumnya + langkah uninstall-install |
| Kompatibilitas backend produksi | Migrasi & API utk commit rilis persis (bukan mock/preview) |

## 7. Yang SUDAH terotomasi (tidak perlu diulang manual)

Kontrak 45 rute API mobile (golden) · test-mobile-member/admin/push-opt-in ·
test:mobile-tasks/security · e2e-http 9/9 · `mobile-quality.yml` (typecheck, Expo Doctor,
export bundle). QA manual = sisanya yang memang tak bisa diotomatiskan: perangkat nyata,
izin perangkat, jaringan buruk, dan akun nyata.
