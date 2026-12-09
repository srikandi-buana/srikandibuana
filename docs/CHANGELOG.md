# Catatan Perubahan

## 2026-12-09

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
