# Penyempurnaan UI/UX Global V9.2 — Audit, Peta Route, dan Status Implementasi
Tanggal audit: 2026-12-30 · Cakupan: repository `main` (V9.2), migrasi V9/komunitas, produksi `srikandibuana.vercel.app`.
Metode: pemetaan aktual route (`src/app/**`, 129 halaman), komponen (`src/components`), loader data (`src/lib`), server actions (`src/app/actions`), kontrak tes (`scripts/*`), dan dokumen kebenaran (`docs/USER-EXPERIENCE-ARCHITECTURE.md`, `docs/AUDIT-UX-GLOBAL.md`, `docs/AUDIT-KOMPONEN-UI.md`, `docs/AUDIT-INTERAKSI-APP.md`, `docs/ARSITEKTUR-KOMUNITAS.md`, `docs/JOURNEY-MAP.md`). Semua enam dokumen sumber ADA di repo.

Dokumen ini adalah **laporan OUTPUT AKHIR** untuk putaran Global UI/UX Refinement: temuan audit sebelum perubahan, prioritas P0–P3, peta route, komponen dipertahankan/diperbaiki, hasil pengujian, dan fitur yang belum tersedia. Kebijakan keanggotaan mengikuti keputusan terbaru (aktivasi otomatis via verifikasi email, nomor `KWT-YYYY-NNNN` otomatis, tanpa approval individu; Mitra & Pemangku Kepentingan jalur terpisah; role teknis oleh administrator berwenang).

---

## 1. Temuan audit sebelum perubahan

### P0 — Privasi & duplikasi fungsi (wajib)
| # | Temuan | Bukti |
|---|--------|-------|
| P0-1 | **Email dipakai sebagai fallback nama publik** di direktori — melanggar "jangan pernah menampilkan email sebagai identitas publik". | `src/lib/direktori-anggota.ts` baris `COALESCE(person.preferred_name, person.full_name, account.email) AS nama` |
| P0-2 | **Dua direktori dengan fungsi sama**: `/app/anggota/direktori` (loader `loadMemberDirectory`, daftar polos) vs `/app/daftar-anggota` (loader `loadDirektori`, 7 tab + filter + follow/favorit). | `src/app/app/(area)/anggota/direktori/page.tsx` + `src/app/app/(launcher)/daftar-anggota/page.tsx` |

### P1 — Kebijakan, aktivitas sosial, navigasi, pusat input
| # | Temuan | Bukti |
|---|--------|-------|
| P1-1 | **CTA keanggotaan menyalahi kebijakan aktivasi otomatis**: teks "melewati proses verifikasi dan pengesahan organisasi" + tombol "Permohonan Keanggotaan". | `daftar-anggota/page.tsx` seksi "Status keanggotaan" |
| P1-2 | **"Aktivitas" direktori memakai waktu login** (`account.last_login_at`) sebagai status aktivitas sosial — login ≠ aktivitas sosial; tanpa kontrol privasi kehadiran. | `direktori-anggota-cards.tsx` `labelAktivitas(loginTerakhir)` + titik hijau dari `loginTerakhir` |
| P1-3 | **Pengelompokan navigasi belum sesuai IA global**: Daftar Anggota/Komunitas/Forum di "Jelajahi"; Notifikasi di "Sosial"; Peta bidang di "Aplikasi". | `src/config/launcher-nav.ts` |
| P1-4 | **Pengaturan belum lengkap 01–10**: hanya 01, 02–04 (digabung "Tentang"), 05, 06, 09. Belum ada 07 Privasi, 08 Sosial, 10 Komunikasi (padahal rute `/app/preferensi-email` nyata). | `pengaturan/page.tsx` + `pengaturan-nav.tsx` |
| P1-5 | **Navigasi modul Aplikasi tidak disaring per permission** — semua item tampil untuk semua role (akses halaman tetap dijaga server-side, tetapi tautan mati muncul di sidebar). | `launcher-nav.ts` + `core-shell` tanpa filter izin |

### P2 — Kelengkapan sosial & feed
| # | Temuan | Bukti |
|---|--------|-------|
| P2-1 | Aktivitas belum memuat **Kabar/postingan saya** (jenis `status` ada di `komunitas.topik`), **Pengikut baru / Mengikuti** (tabel `komunitas.ikuti_pengguna` ada sejak 0077), dan filter kategori. | `member-aktivitas.ts` (topik+balasan+apresiasi saja) |
| P2-2 | Profil tanpa **Bagikan profil** dan **statistik sosial** (pengikut/mengikuti — data nyata 0077). | `profil-client.tsx` |
| P2-3 | Beranda: pemisahan visual Kabar vs Forum sudah ada (FeedCard badge jenis); **pengumuman resmi** belum punya jenis konten khusus → perlu penanda jujur, bukan jenis palsu. | `komunitas-cards.tsx` `FeedCard` |

### P3 — Ringan
| # | Temuan |
|---|--------|
| P3-1 | Dokumentasi audit putaran sebelumnya perlu ditambahi putaran ini (kriteria 13). |
| P3-2 | Istilah "Aktif" statistik Buku Induk = login 30 hari (definisi) — pertahankan, wajib diberi label definisi di UI (sudah ada di widget prototype; halaman nyata menyusul mengikuti keputusan Bab 28). |

---

## 2. Peta route lama → baru

| Route lama | Route kanonik | Perlakuan |
|---|---|---|
| `/app/anggota/direktori` | `/app/daftar-anggota` | **Redirect permanen** (kompatibilitas URL lama dijaga) |
| `/app/anggota/profil` (profil mandiri) | `/app/profil` | Redirect — sudah ada sebelumnya ✓ |
| `/app/anggota/komunitas` | `/forum` | Redirect — putaran sebelumnya ✓ |
| `/app/anggota/profil/[personId]` | tetap | Profil anggota lain (read-only) |
| `/app/anggota/{agenda,tugas,kontribusi}` | tetap | Ruang Pribadi (nav) |
| `/app/sekretariat/anggota` | tetap (Buku Induk) | Rute `/app/sekretariat/keanggotaan` = butuh keputusan rename (tercatat di AUDIT-IMPLEMENTASI prototipe) |

Tidak ada route yang dihapus seluruhnya — seluruh alamat lama tetap merespons (redirect).

## 3. Komponen kanonik — dipertahankan
`CoreShell`, `AppShell`, `WorkspaceHero`, `WorkspaceTabs`, `FeedCard` (+`KabarComposer`), `Card`/`PageHeader`/`Notice`/`Badge`/`EmptyState` (`ui.tsx`), `Modal`/`ModalForm`/`ConfirmButton` (`act.tsx`), `sb-btn`, `sb-input`, `DataTable` (pola tabel), `DirektoriGrid`, `PengaturanNav`, `ProfilEditor`, `ProfileCvCard`, `AccountSecurityCard`, `IkutiButton`, `profil-aksi-sosial` (follow/favorit/lapor — 0077/0078). **Tidak ada komponen baru yang menggantikan komponen kanonik yang sudah tersedia.**

## 4. Komponen yang diperbaiki pada putaran ini
`direktori-anggota-cards` (status aktivitas sosial), `launcher-nav` (grup IA + filter izin), `daftar-anggota/page.tsx` (CTA keanggotaan), `pengaturan/page.tsx` + `pengaturan-nav` (seksi 01–10), `member-aktivitas` (kabar + hubungan sosial), `profil-client` (bagikan + statistik sosial).

## 5. Keputusan kebijakan yang dikonfirmasi konsisten dengan implementasi
- Aktivasi otomatis + `KWT-YYYY-NNNN` (0071 idempotent) ✓; tidak ada approval individu di jalur ini ✓.
- Satu akun, dua status (anggota resmi vs peserta komunitas) — dipertahankan, **Follow ≠ Bergabung** ✓.
- Follow/favorit/lapor = fitur berjalan (0077/0078) — dipertahankan tanpa perubahan kebijakan.
- Email TIDAK tampil sebagai identitas publik (dibereskan pada putaran ini — P0-1).
- Personal status, DM = belum aktif (tanpa fungsi palsu) — tetap.

## 6. Hasil pengujian (Fase 7 — QA, 2026-12-30)

| Pengujian | Hasil |
|---|---|
| `tsc --noEmit` | **0 error** |
| `next build` | **berhasil** |
| 29 kontrak `scripts/verify-*.mjs` | **29/29 lulus** — termasuk `verify-ui-consistency` (244 file .tsx bersih), `verify-registration-pathways-contract` (keanggotaan otomatis + No ID), `verify-member-profile-visibility` & `verify-komunitas-feed-contract` (diperbarui mengikuti direktori kanonik & CTA baru) |
| `test:responsive-pages` | **PASS — 129 rute × 320/360/768/1200/1440px** (harness dinaikkan ke standar 360/768/1200/1440, 320 dipertahankan sebagai batas terketat) — tanpa overflow horizontal, tabel terjaga, navigasi berlipat benar |
| `test:form-interactions` | 11/14 — **baseline tidak berubah** (G/I/H = butir luar yang sudah diketahui sejak sesi sebelumnya; bukan regresi) |
| `test:auto-membership` | **8 pemeriksaan lulus** (aktivasi otomatis + No ID + CV terstruktur) |
| `test:member-onboarding` | **PASS** (migrasi 0046–0053, tenant guard, rotasi token, audit rollback, rate limit) |
| `test:member-email` | **PASS** (aksi server + PostgreSQL nyata, batas SMTP mock, verifikasi tautan sekali-pakai) |
| `test:member-experience-responsive` | **PASS** pada 320/390/768/1200px (profil pribadi/publik, portal, tanda terima, aktivasi, undangan staf) |

## 7. Status implementasi & fitur yang belum tersedia

### Selesai pada putaran ini
1. **P0-1** — Fallback email sebagai nama publik dihapus (`COALESCE(preferred_name, full_name, 'Anggota')`); kontrak memastikan direktori tidak menyentuh kontak.
2. **P0-2** — Direktori tunggal: `/app/anggota/direktori` → **redirect** `/app/daftar-anggota`; tautan dashboard & profil [personId] diperbarui; jaminan kontrak dipertahankan (loader, tautan profil, tanpa kontak).
3. **P1-1** — CTA keanggotaan sesuai kebijakan: "diaktifkan otomatis setelah verifikasi email (KWT-YYYY-NNNN terbit sendiri), tanpa persetujuan perorangan; jalur Mitra terpisah" + tombol "Lihat status keanggotaan saya".
4. **P1-2** — Status aktivitas direktori kini dari **aktivitas sosial publik nyata** (kabar/topik/balasan/apresiasi — GREATEST transaksi `komunitas.*`), bukan waktu login; label kasar ("Aktif berkomunitas hari ini/minggu ini/…") demi privasi kehadiran.
5. **P1-3/5** — Navigasi global A–E sesuai IA (Jelajahi · Sosial & Komunitas · Ruang Pribadi · Preferensi · Aplikasi) + **filter izin efektif server-side** (`can(identity, permission)` — item modul hanya tampil untuk sesi berizin; akses halaman tetap dijaga server-side).
6. **P1-4** — Pengaturan **01–10**: 01 Profil pribadi, 02 Pendidikan, 03 Pengalaman, 04 Keterampilan (anchor per blok dalam editor CV dengan simpan tersendiri), 05 Akun, 06 Keamanan, **07 Privasi** & **08 Sosial** (status pengembangan jujur — tanpa kontrol palsu), **09 Notifikasi** (dalam aplikasi — status pengembangan jujur), **10 Komunikasi** (preferensi email aktivitas nyata). Indikator "Belum disimpan" sudah ada; ditambah **guard `beforeunload`** saat ada perubahan belum tersimpan.
7. **P2-1** — Aktivitas berkategori + filter URL (Semua/Postingan/Diskusi/Komentar/Apresiasi/Hubungan sosial): **Kabar saya** dipisah dari **Topik forum saya**; **Hubungan sosial** (pengikut baru + mengikuti) dari data follow nyata `komunitas.ikuti_pengguna`.
8. **P2-2** — Profil: tombol **Bagikan profil** (salin tautan + umpan balik) + **statistik sosial** (pengikut/mengikuti nyata) di header profil kanonik.

### Fitur yang BELUM tersedia (jujur, tanpa kontrol palsu)
- Personal status & direct message — menunggu backend percakapan (tetap ditandai di UI).
- Kendali privasi kehadiran granular & visibilitas per bagian profil — menunggu backend preferensi (07 Privasi menjelaskan statusnya).
- Pengaturan sosial massal (08 Sosial) — follow/favorit/lapor berjalan langsung dari direktori & profil.
- Riwayat sosial di `/app/riwayat` — membutuhkan audit hubungan sosial yang persisten (baru transaksi aktif yang tersedia).
- Rename `/app/sekretariat/anggota` → `/app/sekretariat/keanggotaan` — **butuh keputusan** (tercatat di AUDIT-IMPLEMENTASI prototipe).

### Kepatuhan batasan eksekusi
Tidak ada fitur berjalan yang dihapus (direktori lama = redirect, loader dipertahankan); kebijakan keanggotaan tidak diubah; riwayat migrasi tidak disentuh (0 migrasi baru); tanpa operasi database destruktif; tanpa perubahan kredensial; halaman tetap fungsional (bukan mockup); kompatibilitas URL lama dijaga.

### Putaran redesain direktori (2026-12-30 — permintaan pengguna)
Visual Daftar Anggota disesuaikan dengan desain acuan pengguna:
- **Filter Anggota** — satu dropdown **Wilayah = provinsi** ("Semua wilayah" — **bukan per-desa**); **Data Minat & Keterampilan** = multi-pilih kategori ganda (toggle Minat/Keterampilan + chip yang dapat dilepas, saringan = SALAH SATU nilai terpilih per kategori) + "Reset filter".
- **Bilah alat** — pencarian "Cari nama anggota atau nama pengguna…", "N anggota ditemukan", pengalih tampilan **kumpulan/daftar**, "Urutkan: Relevansi/Nama/Terbaru/Aktivitas komunitas" (aktivitas = transaksi sosial, bukan login).
- **Kartu anggota** — avatar inisial, nama (tautan profil), lencana status, "Wilayah: {provinsi}", pil peran pengurus, baris **Minat** & **Keterampilan** (+N), penanda aktivitas kasar (kebijakan privasi tetap), favorit + Ikuti.
- **Sidebar** — Status keanggotaan (CTA "Lihat status keanggotaan saya") · Ikuti & diikuti · **Tentang Data Minat & Keterampilan** (kartu info hijau).
- Data: `DirektoriItem.keterampilan` dari `v9.person_skills.skill_label`; opsi dari data riil (`person_interests`, `person_skills`).
- QA putaran ini: tsc 0 · build ✓ · kontrak member-profile-visibility & komunitas-feed & ui-consistency (245 file) & registration-pathways ✓ · responsive-pages 129 rute × 320/360/768/1200/1440 PASS.

### Putaran perbaikan direktori + redesain detail anggota (2026-12-31)
- **Perbaikan (P0 runtime)** — `/app/daftar-anggota` tidak memuat kartu: `ORDER BY` memakai alias output (`aktivitas_sosial_pada`) di dalam ekspresi CASE (dilarang PostgreSQL) → loader melempar → direktori selalu kosong. Diperbaiki dengan mengulang ekspresi `GREATEST(...)` transaksi sosial di ORDER BY. **Tes regresi runtime baru `test:direktori`** (`scripts/test-direktori-anggota.mjs`) membuktikan bug sebelum diperbaiki (kartu kosong) dan mengunci hasil setelahnya: kartu termuat + 8 kombinasi filter + detail anggota (7 tab + gerbang kontak) — semuanya terhadap basis data nyata.
- **Redesain Detail Anggota** (mengikuti desain acuan pengguna) — hero hijau + kartu anggota digital (level Gold = tingkat desain kartu), ringkasan keanggotaan (Status/Level/Masa Berlaku/Lama Bergabung dari data riil `v9.memberships`), tab **Profil · Keanggotaan · Pendidikan · Pengalaman · Keterampilan · Komunitas · Riwayat Aktivitas**, Informasi Utama (foto + 8 bidang), Statistik Anggota (postingan/kontribusi/komunitas — data riil), Aktivitas Terbaru (lini masa peristiwa nyata: komunitas, topik, keanggotaan, pembuatan akun), kartu Kontak/Alamat/Organisasi, dan pemberitahuan "hubungi Sekretariat untuk perubahan data resmi".
- **Privasi kontak dijaga** — email/telepon hanya tampil untuk **pemilik profil & Sekretariat** (`loadKontakProfil` di modul terpisah + gerbang `secretariat:read`); sesama anggota melihat pesan privasi jujur. Kontrak `verify-member-profile-visibility` diperluas (gerbang kontak, modul terpisah, pesan jujur).
- QA putaran ini: tsc 0 · build ✓ · **29/29 kontrak** ✓ · `test:direktori` ✓ (runtime) · responsive-pages 129 rute × 5 lebar ✓ · member-experience-responsive ✓.

### Penyatuan Detail Anggota ke UI ruang kerja global (2026-12-31)
Halaman Detail Anggota sebelumnya memakai bungkus sendiri (`max-w-5xl` + padding ganda) sehingga terlihat seperti "tempelan" di dalam ruang kerja. Kini menyatu penuh dengan sistem UI workspace/Ruang Pribadi:
- Pembungkus `pb-10` lebar penuh (tanpa max-w/padding sendiri) — sama seperti Beranda/Aktivitas/Daftar Anggota.
- **WorkspaceHero** (satu-satunya widget hero) — eyebrow "Total Detail Anggota", judul nama anggota, avatar + mahkota level, chip HeroStat (Status keanggotaan/Level/Masa berlaku/Lama bergabung), aksi "← Daftar Anggota" (HeroAction).
- **WorkspaceTabs** (satu-satunya widget tab) untuk 7 bagian (Profil · Keanggotaan · Pendidikan · Pengalaman · Keterampilan · Komunitas · Riwayat Aktivitas).
- Ritme kartu workspace (rounded-2xl border-line bg-white) + grid `lg:grid-cols-[minmax(0,1fr)_320px]` seperti Daftar Anggota: kolom utama = pane tab; sidebar = Kartu Anggota · Statistik Anggota · Aktivitas Terbaru.
- Konten & kebijakan tidak berubah (kontak tergerbang pemilik/Sekretariat, statistik & lini masa data riil).
- QA: tsc 0 · build ✓ · kontrak visibilitas/komunitas/ui-consistency ✓ · `test:direktori` ✓ · responsive-pages 129 rute × 5 lebar ✓.

### Modernisasi kartu direktori — tampilan daftar & grid (2026-12-31)
Kartu anggota pada Daftar Anggota didesain ulang agar **modern, profesional, rapi, dan menarik**, dengan bahasa visual yang sama untuk mode **grid** dan **daftar (list)**:
- **Grid** — hiasan gelombang hijau lembut di sudut kanan-atas (SVG dekoratif `--sb-primary-50/100/200`), kartu `rounded-2xl` dengan bayangan halus + hover (border primer-200, bayangan naik), dan menu titik-tiga (Lihat profil · Salin tautan profil).
- **Bidang Minat & Keterampilan** — kotak `bg-primary-50/70` bertepi lembut; grid dua kolom bersekat (pada list: dua baris bertumpuk); chip pil putih (`border-line bg-white`) untuk nilai minat/keterampilan + chip `+N`; "Belum diisi" tetap tampil jujur.
- **Header seragam** — avatar lingkaran hijau lembut, nama tebal tertaut profil, badge status ("Anggota resmi"/"Peserta komunitas"), "Wilayah: ..." berikon pin; pill peran pengurus (hijau outline).
- **Footer konsisten** — jejak aktivitas publik (titik hijau/abu + label apa adanya: "Aktif berkomunitas …" / "Belum ada aktivitas publik"), tombol favorit (bintang) + tombol "Ikuti"/"Mengikuti" (`sb-btn`).
- Privasi dipertahankan: tanpa kontak di kartu; label aktivitas tetap kasar (bukan waktu login).

### Audit global tombol & visual kartu (2026-12-31)
**1. Tombol tidak lagi terlalu oval.** Radius `.sb-btn` global diubah dari `999px` (stadium) menjadi `var(--sb-radius-btn) = 12px` (radius baru di token), sehingga semua tombol aksi/CTA standar seragam modern. Tombol aksi kustom ikut diseragamkan `rounded-xl` (12px): topbar (+ Buat), pencarian & Masuk (publik), CTA hero/publik, aksi dash-kit, kendali tabel data (cari/ekspor/tambah), aksi produk (sunting/hapus), toggle minat di profil, pemicu akun, pratinjau tema (studio), aksi di atas permukaan gelap (profil/bidang/hero masuk), dan tombol status tugas. Kendali menyerupai masukan (cari tabel, pilih urutan) memakai `rounded-sb-sm` (10px) agar serasi dengan `.sb-input`. **Tetap pill/lingkaran dengan sengaja**: chip/tag/badge/status, grup segmen tab (WorkspaceTabs, filter direktori, rentang dashboard, tab masuk/daftar), tombol ikon lingkaran, avatar, dan titik indikator. **Warna tidak diubah** (tanpa konflik warna) kecuali satu perbaikan: hover tombol "+ Buat" yang mati (sama dengan warna dasar) menjadi `--sb-primary-200`.
**2. Visual kartu kotak/persegi → landscape.** Foto feed komunitas (tunggal & mosaik) menjadi `aspect-[3/2]`; foto galeri produk menjadi `aspect-[4/3]` (menyamai foto utama yang sudah landscape); visual kartu produk beranda `aspect-[5/4]` → `aspect-[3/2]`. Pratinjau foto profil tetap persegi (konvensi avatar, bukan kartu visual).
**Temuan ikutan diperbaiki** — (a) empat kasus `test:form-interactions` yang usang dipulihkan (G sunting produk, H hapus produk + konfirmasi, I siklus tautan berbagi, N favorit → laporkan akun): locator disinkronkan dengan UI saat ini + benih berkas uji; kini **14/14 lulus** (sebelumnya 10/14 — gagal sebelum putaran ini, dibuktikan lewat uji tanpa perubahan). (b) Pemeriksaan CSRF same-origin rute berkas dibetulkan: mencocokkan header `Origin` terhadap Host/X-Forwarded-Host (bukan `request.url` yang bisa memakai host internal dev server) — `src/lib/request-origin.ts`. (c) Tombol "Bagikan" tidak lagi menampilkan pesan gagal menyesatkan saat papan klip ditolak — tautan tetap dibuat dengan pesan "Salin tautan secara manual".

Hasil pengujian putaran ini: tsc 0 · build ✓ · **29/29 kontrak** ✓ · `test:form-interactions` **14/14 PASS** · `test:direktori` ✓ · `test:responsive-pages` 129 rute × 5 lebar ✓ · `test:member-experience-responsive` ✓.

### Penyatuan foto profil & hero ke satu sumber (2026-12-10 — permintaan pengguna)
- **Masalah**: foto profil anggota tersimpan di `v9.person_profiles` (`avatar_asset_id`, `banner_asset_id`) tetapi tidak terhubung ke tampilan mana pun — kartu direktori, feed, forum, struktur pengurus, studio, editor, dan menu akun masih memakai inisial; hero memakai gambar statis.
- **Satu sumber data** — `v9.person_profiles.avatar_asset_id` (foto) & `banner_asset_id` (hero). **Satu pembangun URL** — `src/lib/foto-orang.ts` (`urlBerkasTampil`/`urlFotoProfil`/`urlHeroOrang` → `/api/files/{id}?disposition=inline`). **Satu komponen avatar** — `Avatar` di `src/components/ui.tsx` (props `photoSrc`, fallback inisial).
- **Pengait data**: identitas sesi (`session.ts`/`identity.ts`) membawa `avatarAssetId` (topbar, menu akun, komposer kabar); `direktori-anggota.ts`, 3 loader `komunitas-feed.ts`, `community-forum.ts` (topik + balasan), serta kueri struktur pengurus & studio organisasi membawa `avatar_asset_id`/`banner_asset_id` via LEFT JOIN `v9.person_profiles`.
- **Tampilan**: seluruh kartu avatar (direktori, feed, forum, topik+balasan, struktur, studio, editor, komposer) + pill menu akun menampilkan foto nyata bila ada (fallback inisial seperti semula); hero profil pribadi & Detail Anggota memakai `banner_asset_id` (fallback `/images/komunitas.jpg`).
- **Batas sengaja**: hero publik beranda tetap dari Pengaturan Situs lewat endpoint anonim `/api/public-site/banner/{id}` (domain auth berbeda, tidak disatukan); tanpa migrasi DB — kolom sudah ada sejak migrasi 0071.
- **QA**: 29 kontrak ✓ · `test:direktori` ✓ · `test:form-interactions` 14/14 ✓ · responsif 129 rute × 5 lebar ✓ · tsc 0 · build ✓.

### Status deployment
_(Diperbarui setelah merge ke main — lihat komentar PR.)_
