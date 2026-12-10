# Audit UX Global — Srikandi Buana

Tanggal: 2026-11-30 · Metode: pemindaian statis otomatis atas 117 halaman (`src/app/**/page.tsx`) + 67 komponen (`src/components`), pemindaian database menu (`v9.system_settings` → `public_site.navigation`), dan tinjauan manual halaman forum/komunitas. **Batasan:** audit ini berbasis kode, bukan pengujian pengguna atau analytics — belum ada data perilaku pengguna nyata.

## Ringkasan skor

| Metrik | Sebelum perbaikan | Sesudah (putaran ini) |
|---|---|---|
| Tombol rakitan inline (`rounded-full bg-[var(--sb-primary…)]`) | 5 file | **0** |
| Input rakitan inline (`rounded-xl border…`) | 11 tempat (3 file) | **0** (memakai `.sb-input`) |
| Istilah internal di UI ("Rumah Komunitas", "zona wadah") | 2 tempat | **0** |
| Statistik forum di halaman Komunitas (salah zona) | ya | **tidak** (pindah ke `/forum`) |
| Duplikasi href menu publik | 35 href, ≥6 duplikat | **dibersihkan** (2 item ganda dihapus: `layanan-2-1`, `layanan-3-1`) |
| `/forum` tampil di menu navigasi | **tidak** | **ya** — item "Forum diskusi" di grup Organisasi, bersebelahan dengan "Komunitas" |

## Temuan berprioritas

### P1 — Arsitektur informasi & navigasi (global, berat)
1. **Menu publik berisi duplikat href dan tidak memuat `/forum`**. *Status: SELESAI (2026-11-30) — item `Forum diskusi` (/forum) ditambahkan di grup Organisasi dengan deskripsi yang membedakan wadah (Komunitas) vs percakapan (Forum); deskripsi usang `/komunitas` diperbaiki; 2 item duplikat dihapus (`layanan-2-1` Hak data pribadi = anchor sama dengan Kebijakan privasi; `layanan-3-1` Pusat bantuan = ganda dengan grup Informasi); `Masuk ruang kerja` diperbaiki `external:false`. Duplikat lintas-grup yang disengaja (Kemitraan di Organisasi & Program dsb.) dipertahankan untuk discoverability.*
2. **Dua forum aktif untuk pengguna login**: `/forum` (baru) dan `/app/anggota/komunitas` (modul lama, dikunci kontrak `verify-core-shell-contract`). *Status: SELESAI (2026-12-06) — dengan izin revisi pin, kedua forum menyatu jadi SATU forum di `/forum` (migrasi 0069, kontrak inti diperbarui tanpa mengurangi jaminan: akses akun terdaftar, moderasi berbasis peran, kendali konten milik sendiri, antrean laporan, kendali laju per penulis). Tabel `v9.member_community_*` (kosong) dilepas; fiturnya (jenis topik, sunting/tarik/ajukan ulang, lapor, moderasi, apresiasi) pindah ke skema `komunitas`; `/app/anggota/komunitas` kini redirect ke `/forum`; antrean moderasi di `/forum/laporan`.*
3. **Tidak ada journey map resmi** (pengunjung → Kontributor → anggota aktif; pengurus → sekretariat/keuangan). Alur inti berfungsi, tetapi tidak dirancang & diuji sebagai satu perjalanan. *Status: SELESAI (2026-12-06) — `docs/JOURNEY-MAP.md` memuat lima perjalanan (A akuisisi, B keanggotaan, C keseharian, D pengurus, E pemulihan akses) dengan touchpoint/status/uji per tahap, register gap (G1 uji lintas-perjalanan, G2 uji tinjauan sekretariat, G3 uji responsive, G4 subdomain komunitas, G5 angka hiasan), dan peta uji per fragmen.*

### P2 — Konsistensi komponen (global, sedang)
4. **31 halaman tidak memakai `@/components/ui`** (23 modul `/app`, 8 publik). Bukan semuanya bermasalah (halaman sederhana/QR cukup tanpa kartu), tetapi tidak ada aturan yang mencegah penyimpangan baru. *Rekomendasi: kaidah kontribusi "halaman baru memakai `ui.tsx` + `sb-btn`/`sb-input`", ditambah pengujian yang menandai kelas tombol rakitan.*
5. **14 file memuat warna hex hardcoded** di className (di luar token `--sb-*`). Sebagian milik shell lama yang sudah konsisten dipakai, sebagian inkonsistensi murni.
6. 48/67 komponen memakai ukuran teks literal (`text-[13px]` dst.) — praktik de-facto seluruh situs; dianggap *sistem yang ada*, bukan penyimpangan per halaman. Konsolidasi ke skala tipe (opsional, risiko lebar).

### P3 — Terminologi (global, ringan)
7. "Kontributor" sudah konsisten untuk istilah pendaftaran; sisa istilah internal desain ("Rumah Komunitas", "zona wadah") sudah dibersihkan dari UI pada putaran ini. Pantau lewat kaidah: **istilah dokumentasi tidak boleh tampil di label UI**.

### P4 — Cakupan & konten (ringan)
8. 2 halaman publik tanpa metadata (halaman QR cetak — wajar untuk halaman cetak, pertahankan).
9. Halaman statis tanpa metadata di `/app` (4 halaman) — tercakup layout; opsional dilengkapi.

## Perbaikan yang dieksekusi pada putaran ini (2026-11-30)
- `/forum` ditulis ulang mengikuti pola halaman situs (`sb-shell` + `PageHeader` + `Card` + `ui.tsx` + `sb-btn`); tombol rakitan dihapus.
- `/komunitas` memakai `PageHeader` standar; label internal "Rumah Komunitas" dihapus; statistik dikembalikan ke zona wadah (Anggota, Moderator, Pengumuman, Agenda); statistik forum (Topik/Balasan/Kategori) pindah ke `/forum`.
- Tautan silang dua arah: `/komunitas` ⇄ `/forum` (aksi `PageHeader` + `Notice`).
- `forum-tulis-form`, `forum-balasan-form`, `komunitas/kelola`: 11 input → `.sb-input`, 4 tombol → `.sb-btn sb-btn-primary`.
- Data layer: `KomunitasWadahData.statistik` menjadi `WadahStatistik` (anggota/moderator/pengumuman/agenda).

## Rencana lanjutan (belum dikerjakan)
1. ~~Restrukturisasi `public_site.navigation`~~ — SELESAI (lihat Temuan P1-1).
2. ~~Pengalihan `/app/anggota/komunitas` → `/forum`~~ — SELESAI (2026-12-06, lihat Temuan P1-2): satu forum tunggal, redirect + penyatuan data/fitur (0069).
3. Aturan otomatis yang menandai tombol & input rakitan baru — SELESAI: `scripts/verify-ui-consistency.mjs` (dijalankan di baterai kontrak).
4. ~~Audit serupa untuk 66 halaman modul `/app` (keuangan, sekretariat, bidang usaha) secara mendalam~~ — SELESAI (2026-12-07): `docs/AUDIT-INTERAKSI-APP.md` (statis + DOM browser + probe interaksi; 4 aksi tanpa konfirmasi dan 2 halaman tanpa umpan balik diperbaiki).

## Putaran Global UI/UX Refinement (2026-12-30)

Laporan lengkap (temuan P0–P3, peta route lama→baru, komponen dipertahankan/diperbaiki, hasil pengujian, fitur belum tersedia): **`docs/UX-REFINEMENT-V9.2-2026-12-30.md`**.

Ringkasan eksekusi:
- **P0-1** fallback email sebagai nama publik dihapus dari direktori (identitas publik: nama pilihan/nama legal/label "Anggota").
- **P0-2** direktori ganda disatukan — `/app/anggota/direktori` kini redirect permanen ke `/app/daftar-anggota` (kanonik); tautan dashboard & profil diperbarui; kontrak visibilitas diperbarui tanpa mengurangi jaminan.
- **P1** CTA keanggotaan sesuai aktivasi otomatis (KWT-YYYY-NNNN, tanpa approval individu; mitra terpisah); status aktivitas sosial = transaksi `komunitas.*` nyata (bukan waktu login), label kasar demi privasi kehadiran; navigasi global A–E + filter izin efektif (`can`) untuk modul Aplikasi; Pengaturan lengkap 01–10 (07/08/09 = status pengembangan jujur; 10 Komunikasi = preferensi email nyata) + guard `beforeunload` formulir.
- **P2** Aktivitas berkategori + filter URL (Kabar/Topik forum/Komentar/Apresiasi/Hubungan sosial nyata); Profil: Bagikan profil + statistik sosial (pengikut/mengikuti).
- **QA**: 29 kontrak ✓ · tsc 0 · build ✓ · responsif 129 rute × 320/360/768/1200/1440 ✓ · auto-membership 8/8 · member-onboarding/email ✓ · member-experience-responsive 320/390/768/1200 ✓ · form-interactions 11/14 (baseline G/I/H = butir luar, tidak berubah).
- **Redesain direktori (2026-12-30)** — filter wilayah (provinsi, bukan per-desa) + multi-pilih Minat & Keterampilan, pencarian + tampilan kumpulan/daftar + urutan relevansi, kartu minat/keterampilan, sidebar tiga kartu. QA: kontrak ✓ · responsif 129 rute × 5 lebar ✓.
- **Perbaikan direktori + detail anggota (2026-12-31)** — bug ORDER BY (alias output dalam ekspresi) yang membuat direktori kosong diperbaiki + dikunci tes runtime `test:direktori`; Detail Anggota didesain ulang (hero kartu, 7 tab, statistik & lini masa data riil) dengan kontak tergerbang pemilik/Sekretariat. QA: 29 kontrak ✓ · runtime ✓ · responsif ✓.
- **Detail Anggota menyatu dengan UI workspace (2026-12-31)** — bungkus `max-w-5xl` (kesan tempelan) dihapus; halaman kini memakai WorkspaceHero + WorkspaceTabs + ritme kartu + grid sidebar yang sama dengan halaman Ruang Pribadi lain. QA: kontrak ✓ · runtime ✓ · responsif ✓.
- **Audit global tombol & visual kartu (2026-12-31)** — radius `.sb-btn` global 999px → 12px (tombol aksi seragam `rounded-xl`, kendali masukan 10px; chip/tag/segmen tab/lingkaran tetap); visual kartu kotak → landscape (feed `3/2`, galeri produk `4/3`); warna tanpa konflik (+ perbaikan hover mati tombol Buat); pemeriksaan CSRF same-origin rute berkas dibetulkan ke Host/X-Forwarded-Host (`lib/request-origin.ts`); `test:form-interactions` dipulihkan 10/14 → **14/14** (kasus G/I/H/N usang). QA: 29 kontrak ✓ · direktori ✓ · responsif ✓.
- **Modernisasi kartu direktori list & grid (2026-12-31)** — `DirektoriKartu` (komponen kanonik, diperbarui di tempat) tampil lebih modern & rapi: hiasan gelombang hijau lembut (grid), menu titik-tiga (lihat profil/salin tautan), kotak Minat & Keterampilan `bg-primary-50/70` dua kolom bersekat + chip pil putih `+N`, header seragam, footer jejak aktivitas + favorit/Ikuti, hover halus. QA: kontrak ✓ · `test:direktori` runtime ✓ · responsif 129 rute × 5 lebar ✓.
- **Penyatuan foto profil & hero (2026-12-10)** — satu sumber `v9.person_profiles` (`avatar_asset_id`/`banner_asset_id`) + satu pembangun URL `lib/foto-orang.ts` + satu komponen `Avatar` (`photoSrc`): direktori, feed, forum (topik & balasan), struktur pengurus, studio, editor, komposer kabar, dan pill menu akun kini menampilkan foto nyata dengan fallback inisial; hero profil pribadi & Detail Anggota memakai banner profil (hero publik tetap Pengaturan Situs, endpoint anonim terpisah). QA: 29 kontrak ✓ · direktori ✓ · form-interactions 14/14 ✓ · responsif ✓.
