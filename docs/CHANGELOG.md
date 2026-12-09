# Catatan Perubahan

## 2026-12-09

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
