# Catatan Perubahan

## 2026-12-09

### Added
- **Susulan Daftar Anggota** (migrasi **0078** `komunitas.favorit_profil` + `komunitas.laporan_akun`, sudah di produksi): **Favorit profil** (penanda pribadi — tombol bintang di kartu direktori & profil publik, tab "Favorit"), **Laporkan akun** (popup alasan + keterangan dari profil publik; satu laporan terbuka per pasangan; kendali laju 30 detik), dan **Laporan Pengguna** (`/app/pengurus/laporan-akun` — menu administratif pengurus berwenang untuk memproses/menandai selesai laporan, aturan moderasi sama dengan forum).
- **Status aktivitas publik** pada kartu direktori ("Aktif hari ini / N hari lalu") dan **Komunitas diikuti** pada kartu & profil publik.
- **Konten milik sendiri: hapus, edit, dan simpan** — penulis kini dapat **menyunting** (popup Simpan perubahan) dan **menghapus** (konfirmasi dialog) topik, balasan, dan kabar miliknya sendiri; `hapusTopik`/`hapusBalasan` (forum) dan `ubahKabar`/`hapusKabar` (feed) tercatat di audit; sunting/tarik kini memperbarui halaman topik langsung (`revalidatePath` slug).
- **Halaman Daftar Anggota** (`/app/daftar-anggota`, menu Jelajahi) — direktori terpusat pengguna dengan statistik riil (total pengguna, anggota resmi, peserta komunitas, aktif 30 hari), pencarian nama, saringan wilayah (provinsi/kabupaten/kecamatan/desa), bidang & keahlian, status keanggotaan, dan urutan (nama/terbaru/aktivitas). Tab: Daftar Anggota, Anggota Resmi, Peserta Komunitas, Pengurus Organisasi, Mengikuti, Pengikut + tautan Permohonan Keanggotaan.
- **Follow pengguna** (migrasi **0077** `komunitas.ikuti_pengguna`, sudah diterapkan ke produksi) — tombol Ikuti/Mengikuti antarpengguna yang **terpisah** dari "Bergabung" (keanggotaan) dan dari ikut komunitas.

### Changed
- Pemisahan status pengguna disatukan dalam **satu identitas akun**: "Anggota resmi" (keanggotaan terverifikasi) vs "Peserta komunitas" dibedakan lewat status & relasi, bukan akun terpisah; data pribadi (telepon/email) tidak tampil di direktori.

### Added
- **Pendiri boleh memoderasi kontennya sendiri** — peran super_admin (Super User / Pendiri) kini dapat memoderasi (Terbitkan/Sembunyikan/Tolak/**Hapus**) topik & balasan miliknya sendiri lewat panel moderasi; moderator biasa tetap dilarang (jaminan moderasi 0069 berlaku). Migrasi **0076** mengganti fungsi penjaga `komunitas_topik_guard`/`komunitas_balasan_guard` dengan pengecualian peran (sudah diterapkan ke produksi), dan aksi moderasi memuat pengecualian yang sama.

### Changed
- **Hasil pendaftaran `/gabung` tampil sebagai jendela informasi (modal)** — bukan lagi di atas input formulir. Judul + pesan + nomor pendaftaran + langkah lanjutan tampil pada dialog `Modal` (sumber perilaku dialog tunggal) dengan tombol Masuk/Akun & profil dan Tutup; panel singkat "Pendaftaran berhasil" tersisa di halaman dengan tombol Lihat detail.

### Added
- **Lampiran kabar lengkap — tautan, foto, dan dokumen.** Komposer kabar di Beranda menerima tautan (1, kartu host+tautan), foto (maks 4, jpeg/png/webp, kisi di feed), dan dokumen (maks 2 — pdf/docx/xlsx/pptx, 3 MiB per berkas, chip berkas + Unduh). Lampiran tersimpan di tabel `komunitas.lampiran` (migrasi 0075, sudah diterapkan ke produksi) lewat penyimpanan berkas organisasi; pratinjau foto & chip lampiran bisa dilepas sebelum terbit; gagal unggah satu berkas tidak menggagalkan kabar (pesan per-lampiran); tanda tangan berkas disaring sebelum terbit.
- **Tab Postingan profil memakai kartu feed yang sama** (`FeedCard`) — postingan tampil seragam dengan feed komunitas, lengkap dengan lampirannya (sumber elemen tunggal sesuai prinsip MSG-123).

### Changed
- **Hero/banner desktop naik sejajar kartu anggota sidebar** — konten halaman desktop (≥640px) kini mulai pada garis yang sama dengan kartu anggota di sidebar kiri (`pt-2.5`); ponsel & tablet tidak berubah. Kontrak feed memuat pin lampiran kabar; tes form mendapat kasus K (kabar + tautan + foto end-to-end); harness tes responsif anggota memagari modul server komunitas.

### Added
- Input topik forum berpindah ke **popup "Mulai Diskusi"** (`ForumTulisPopup`) di atas pola baku `ModalForm` — pemicu komposer feed (input + Posting), tombol kosong "Tulis topik pertama", dan CTA "Buat Topik Sekarang" membuka dialog yang sama. Rute `/forum/tulis` dialihkan ke `/forum`.
- `ModalForm` diperluas dua kemampuan kompatibel: `renderTrigger(open)` (pemicu kustom, mis. bar komposer) dan `children` sebagai fungsi `(close) => ReactNode` (tutup dialog setelah aksi sukses).
- CRUD forum disempurnakan dari **sumber elemen global yang sama**: sunting topik/balasan + laporan kini popup `ModalForm` (galat di dialog, sukses menutup + refresh); tarik topik/balasan dan hapus moderasi memakai `ConfirmButton` (konfirmasi dialog).

### Fixed
- Selektor uji kasus F dibatasi ke lingkup dialog (tombol "Terapkan" editor bentrok dengan tombol terapkan penyaring forum).

### Changed
- `/forum/tulis` kini pengalihan; `EmptyState` menerima `actionNode` (aksi kustom seperti tombol popup) di samping `action` tautan; kontrak feed komunitas memuat pin popup CRUD sumber-tunggal.

### Added
- `WorkspaceHero` + `HeroStat` (`src/components/workspace-hero.tsx`): satu widget hero untuk seluruh permukaan Jelajahi (Beranda, Komunitas, Forum, Produk) — padding `p-6 sm:p-9`, skala judul, chip statistik, dan perlakuan dekoratif seragam dari satu sumber.
- `WorkspaceTabs` (`src/components/workspace-tabs.tsx`): satu widget tab/penyaring pill (tinggi 38px seragam) untuk direktori Komunitas, tab Forum, kategori Produk, dan kategori Dokumen.
- API data tunggal `loadKatalogProduk` (`src/lib/produk-data.ts`) dan `loadDokumenPublik` (`src/lib/dokumen-data.ts`) — dipakai halaman ruang kerja + seksi produk landing; katalog publik lama mempertahankan kueri inline pin-nya.

### Fixed
- Forum tidak lagi membungkus `sb-shell` di dalam shell dashboard (padding ganda): konten forum kini segaris dengan seluruh halaman ruang kerja (`pb-10`, gutter `sb-main-col`).

### Changed
- Permukaan Produk & Dokumen dibangun ulang dari widget/API bersama; rail 320px + gap 5 seragam di Beranda/Komunitas/Forum; kontrak perpindahan sosial diperluas memuat pin widget & API sumber tunggal.

### Added
- Forum & Produk pindah ke lingkungan dashboard "layaknya Komunitas": `/app/produk` (katalog anggota dengan saringan mutu aktif+terbit) dan Forum kini berjalan di shell dashboard (CoreShell + autentikasi) — sidebar Jelajahi memuat Beranda/Komunitas/Forum/Produk/Pencarian.
- Halaman Dokumen publik pindah ke lingkup dashboard (pengurus): `/app/dokumen` (`secretariat:read`) menampilkan dokumen final-berklasifikasi-publik; rute lama `/dokumen` dialihkan.
- Landing page memperkenalkan lapisan sosial (Forum & Komunitas) dengan statistik agregat nyata + CTA sesuai status masuk; sakelar `home.social` pada skema pengaturan situs.

### Changed
- Ruang publik bersih dari forum/produk/dokumen: item mega-menu & footer dinonaktifkan (kode bawaan + setelan live tercatat di audit `public_site.settings.updated`); sitemap tidak lagi mengiklankan `/dokumen`.
- `/produk` dan `/produk/pemesanan` dialihkan ke `/app/produk`; detail produk `/produk/[slug]` + label QR tetap publik (ketertelusuran produk).
- Kontrak standalone baru: `verify-dashboard-social-move-contract.mjs`.

### Fixed
- Penghitung rute uji responsif kini 127 rute (bertambah 2 rute dashboard).



### Added
- Lapisan sosial komunitas mengikuti rujukan UI/UX 2026-12-09: `/app/beranda` (feed dengan komposer kabar + interaksi suka/komentar/bagikan nyata), `/app/komunitas` (direktori komunitas dengan tab Semua/Populer/Terbaru/Saya Ikuti, pencarian, dan tombol Ikuti/Mengikuti nyata), serta redesain konten `/forum` (hero, tab, kartu topik bermedia kategori, rail Topik Populer/Kategori/Promo) — seluruhnya berbasis data `komunitas` nyata tanpa angka dekoratif.
- Migrasi 0074: jenis topik `status`, kategori `kabar-anggota`, dan tabel `komunitas.ikuti_kategori` (ikuti komunitas lintas peran untuk pemilik akun terverifikasi).
- Aksi `buatKabar` + `toggleIkutiKategori` (kendali laju dengan kunci penasihat seperti topik); kontrak `verify-komunitas-feed-contract.mjs` (pola standalone, di luar rantai 18-pin).
- Rilis sebelumnya pada hari yang sama: ruang anggota (Profil output berkelanjutan, Pusat Pengaturan berbagi sumber data, Aktivitas sosial, Riwayat administratif) sesuai docs/USER-EXPERIENCE-ARCHITECTURE.md.

### Changed
- Navigasi shell mengikuti struktur rujukan (Jelajahi/Sosial/Ruang Pribadi/Preferensi/Aplikasi); tombol topbar "Tambah" menjadi "Buat".
- `verify-dashboard-modal-contract` menyesuaikan arsitektur dialog satu-sumber (Modal di act.tsx) tanpa mengurangi jaminan aksesibilitas (role dialog, aria-modal, Escape, kunci scroll, backdrop).

### Fixed
- Penghitung rute uji responsif kini 125 rute (bertambah 2 rute lapisan sosial).
