# Srikandi Buana — Global UX & Arsitektur Produk
**Versi:** 1.0 · **Tanggal:** 6 Desember 2026  
**Status:** Draft fondasi review; bukan izin perubahan kebijakan organisasi atau migrasi database.

## 1. Keputusan arah

Srikandi Buana dibangun sebagai **satu ekosistem organisasi dengan beberapa ruang kerja yang dirancang menurut pekerjaan dan kewenangan**. Bukan sekadar website profil yang diberi dashboard, dan bukan kumpulan aplikasi yang masing-masing mempunyai akun, master data, menu, dan aturan akses sendiri.

Prinsip:
1. Satu identitas, banyak konteks. Person, akun, membership, jabatan formal, penugasan tim, role, permission, dan scope adalah entitas berbeda.
2. Satu sumber data otoritatif. Domain mempunyai pemilik data; UI tidak membuat salinan master.
3. Aplikasi menjalankan pekerjaan; Studio mengelola konfigurasi produk; Control Console mengelola operasi teknis.
4. Otorisasi dilakukan di server. Menyembunyikan menu bukan kontrol keamanan.
5. Workflow lebih utama daripada banyak halaman. Setiap proses menjelaskan pemilik, status, pihak berikutnya, tenggat, bukti, dan tindakan berikutnya.
6. Desain sistem boleh global, implementasi harus bertahap dan dapat diuji.
7. Tidak ada data fiktif di produksi.

**Argumen terhadap big-bang rewrite:** mengganti UI, route, auth, domain data, dan database serentak menumpuk risiko. Kesalahan sulit dilokalisasi, route yang dipakai bisa putus, data ganda muncul, dan rollback sulit. Karena itu, arsitektur dan standar desain ditetapkan secara global, tetapi penerapannya dilakukan per perjalanan pengguna yang selesai dari ujung ke ujung.

Tidak dilakukan: memindahkan autentikasi demo, password demo, wildcard permission, atau localStorage operasional dari arsip demo; menjalankan installer database kosong pada database berisi data; mengganti provider, route, atau source-of-truth tanpa bukti, rencana migrasi, test, dan rollback; mengaktifkan layar yang belum memiliki backend nyata; atau membuat akun login otomatis hanya karena permohonan keanggotaan disetujui.

## 2. Baseline teramati dan batas bukti

### Fakta yang diperiksa
- Repository: `srikandi-buana/srikandibuana`, default branch `main`.
- Commit `main` yang diperiksa: `7873e0e6dd6e8107ed5879a49ede76f8894bef3f` pada 6 Desember 2026.
- Source saat ini memakai Next.js 16, React 19, TypeScript, PostgreSQL melalui Neon SQL-over-HTTP / postgres.js, dan sesi server-side.
- Public shell mengambil konfigurasi navigasi dari pengaturan situs dan memiliki mega-menu desktop serta mobile drawer.
- Registry aplikasi mendefinisikan workspace Pengurus, Sekretariat, Keuangan, Bidang, Anggota, POS, Pusat Berkas, Studio, dan Portal Eksternal. Registry bukan bukti semua modul lengkap atau siap produksi.
- Commit 6 Desember memisahkan `/komunitas` sebagai wadah anggota, pengumuman, dan agenda dari `/forum` sebagai ruang percakapan. Batas domain ini dipertahankan.
- Homepage menggunakan query database untuk ringkasan organisasi, bidang, produk publik, dan kegiatan publik. Empty state tidak boleh diisi data contoh.
- Pemeriksaan akses Vercel yang tersedia tidak menemukan project yang terhubung ke repository ini. Commit produksi, environment, database aktif, dan deployment yang melayani domain belum bisa dicocokkan melalui akses ini.
- GitHub status untuk commit yang diperiksa menampilkan pemeriksaan Vercel sukses. Itu tidak membuktikan bahwa akun Vercel saat ini dapat mengelola project, bahwa domain memakai commit yang sama, atau bahwa UAT produksi sudah lulus.

### Audit baseline 4 Desember 2026
Dokumen audit mencatat skor pemindaian situs publik 70/100; Leads & Conversion 31/100; Search Visibility 67/100; Speed & Mobile 87/100; PageSpeed mobile 86/100; 14 isu pada tujuh halaman. Ini hasil alat pada tanggal audit, bukan pengukuran baru atau usability test.

Audit yang sama membandingkan arsip demo 81 route dengan clean rebuild 14 route. Selisih itu bukan berarti 67 fitur hilang: arsip lama memuat layar demo, state lokal, dan pola auth yang tidak layak menjadi fondasi produksi. Audit lama juga tidak menggantikan pemeriksaan source dan deployment `main` terkini.

### Belum terverifikasi
- Apakah deployment domain memakai commit `main` terkini.
- Apakah migration ledger seluruh environment cocok dengan file migrasi saat ini.
- Apakah email aktivasi, upload file, backup/restore, notifikasi, dan permission scope bekerja di produksi.
- Apakah seluruh app registry telah memiliki halaman, backend, dan workflow lengkap.
- Apakah legalitas, struktur, mandat, kontak, program, statistik, dan konten publik telah disahkan.

Setiap temuan harus ditandai `verified-source`, `verified-test`, `verified-production`, `blueprint-target`, atau `unverified`. Target blueprint tidak boleh ditampilkan sebagai implementasi yang sudah terbukti.

## 3. Arsitektur produk

```text
SRIKANDI BUANA
├── Website Publik
│   ├── Profil, bidang, program, kegiatan, kabar, galeri
│   ├── Produk (hanya katalog yang telah dipublikasikan)
│   ├── Bergabung: anggota resmi / kontributor komunitas
│   ├── Kemitraan kelembagaan, kontak, bantuan, privasi
├── Identity & Access Core
│   ├── Person, Account, Session
│   ├── Membership, Appointment, Team/Project Assignment
│   └── Role Grant, Permission, Scope
├── Shared Work Platform
│   ├── App Registry, Context Resolver
│   ├── Workflow, Approval, Pusat Pekerjaan Saya
│   ├── Search, Notification, Help
│   └── File Service, Audit, Jobs, Reporting
├── Workspace Operasional
│   ├── Pengurus, Sekretariat, Keuangan
│   ├── Aplikasi Bidang, Portal Anggota, POS
│   └── Portal Pemerintah / NGO / Mitra
├── Studio Pengelola
│   └── Website, App, Form, Dashboard, Workflow, Theme, Release
└── Technical Control Console
    └── Health, Deployment, Logs, Integrations, Security, Backup
```

### Arsitektur teknis yang disarankan
Pertahankan **modular monolith** di atas Next.js dan PostgreSQL yang sudah digunakan sampai ada bukti bahwa microservices diperlukan. Setiap domain mempunyai modul, service, tabel/schema, kontrak, dan pemilik data sendiri. Domain tidak boleh saling menulis tabel secara bebas. Pemecahan service terpisah baru dipertimbangkan bila ada kebutuhan skala, isolasi, deployment independen, atau profil beban yang terbukti.

### Domain dan pemilik data

| Domain | Sumber kebenaran | Batas integrasi |
|---|---|---|
| Identity/session | Identity service | Akun bukan bukti status anggota/jabatan |
| Person/membership | Organization & Membership | Bidang tidak menyalin Buku Induk |
| Struktur/bidang formal | Organization Registry | Sumbernya keputusan organisasi dan masa berlaku |
| Workflow/tasks | Shared Work | Record tetap dimiliki domain asal |
| Surat/rapat/notulen | Secretariat | Histori dan data terbatas dijaga |
| Lahan/budidaya/panen | Agriculture | Domain pertanian menjadi master |
| Kelas/pelatihan | Training | Peserta, presensi, evaluasi satu sumber |
| Produk/pesanan | Commerce | POS adalah kanal transaksi |
| Persediaan | Inventory movement ledger | Saldo dihitung dari pergerakan |
| Jurnal/saldo | Finance & Accounting | Hanya Finance service menulis ledger |
| Konten publik | CMS | Draft, preview, publish, revision terpisah |
| Lampiran | File service | Unduhan harus lolos pemeriksaan scope |
| Komunitas | Community | Wadah anggota, pengumuman, agenda |
| Forum | Forum | Topik, balasan, moderasi; identitas bersama |
| Audit/notifikasi | Shared platform | Actor, waktu, correlation ID, retry/idempotency |

## 4. Model identitas dan tiga jalur bergabung

| Konsep | Arti |
|---|---|
| Person | Orang nyata |
| Account | Kredensial login |
| Membership | Hubungan orang dengan KWT |
| Appointment | Jabatan formal dari keputusan organisasi dan masa berlaku |
| Team assignment | Keterlibatan di bidang/proyek |
| Community membership | Keanggotaan di wadah komunitas digital |
| Role grant | Kemampuan pada suatu scope |
| Permission | Aksi yang diperbolehkan |
| Scope | Batas data: organisasi, bidang, proyek, record, diri sendiri |

Satu orang dapat punya banyak relasi dan role pada konteks/periode berbeda. Perubahan salah satunya tidak otomatis mengubah yang lain.

### A. Ajukan Keanggotaan Resmi
Tujuan: mengajukan status keanggotaan organisasi sesuai aturan organisasi. Form awal ringkas dan mengumpulkan data minimum. Alur: permohonan → diterima sistem → pemeriksaan Sekretariat → keputusan pihak berwenang yang berbeda dari reviewer → diterima/ditolak/perlu perbaikan → Buku Induk. Keputusan resmi tercatat sebagai sumber status. Keanggotaan tidak otomatis membuat akun login; account linking/invitation adalah workflow terpisah.

### B. Gabung sebagai Kontributor Komunitas
Tujuan: ikut wadah komunitas digital tanpa mengajukan status anggota resmi KWT. Pendaftaran akun sederhana, persetujuan aturan komunitas, dan verifikasi email sesuai kebijakan. Label selalu “Kontributor Komunitas”, bukan “Anggota Resmi KWT”. Kontributor yang ingin menjadi anggota resmi memulai permohonan terpisah; akun dapat ditautkan setelah identitas diverifikasi.

### C. Ajukan Kemitraan
Untuk organisasi, instansi, lembaga, atau mitra usaha. Form mencatat kategori institusi, tujuan, kontak penanggung jawab, dan ringkasan usulan. Tidak otomatis membuat role anggota atau akses portal. Portal mitra hanya diberikan setelah relasi, tujuan, data, scope, masa berlaku, serta pemberi persetujuan ditetapkan.

**CTA harus terpisah:** “Ajukan Keanggotaan Resmi”, “Gabung sebagai Kontributor”, dan “Ajukan Kemitraan”. Satu tombol “Daftar” untuk tiga maksud adalah desain yang salah.

### Otorisasi
- Default deny; grant harus eksplisit.
- Server memeriksa scope pada halaman, server action, API, query, export, download, dan background job.
- Proses yang mensyaratkan segregasi tugas tidak boleh disetujui oleh pembuatnya sendiri.
- Perubahan role/scope harus segera memengaruhi akses.
- External share mencantumkan pemilik data, penerima, tujuan, proyek/perjanjian, dataset, hak baca/komentar/unduh, masa berlaku, pencabutan, dan audit.
- Akses teknis tidak memberi kewenangan keputusan organisasi.

## 5. Arsitektur navigasi

### Website publik
Top navigation dibatasi ke tujuh kelompok:
1. Beranda
2. Tentang Kami
3. Bidang & Program
4. Kabar & Galeri
5. Produk
6. Kemitraan
7. Bergabung

Footer dan halaman khusus memuat kontak, FAQ, bantuan, privasi, dan ketentuan. Produk hanya ditampilkan bila katalog, harga, stok, dan publikasinya nyata. Kontak, nomor WhatsApp, email, alamat, dan akun sosial hanya memakai informasi terverifikasi.

### Aplikasi internal
Setelah login:
- satu aplikasi yang sah → masuk langsung ke aplikasi itu;
- lebih dari satu aplikasi → launcher dengan konteks terakhir yang masih valid;
- belum memiliki penugasan → pesan status akses dan langkah tindak lanjut, bukan dashboard palsu.

Global shell memuat logo/organisasi, context switcher bila diperlukan, pencarian sesuai permission, notifikasi, bantuan, akun, preferensi, dan keluar. Sidebar hanya menampilkan navigasi aplikasi aktif.

### Pusat Pekerjaan Saya
Titik kerja lintas modul, bukan salinan record. Tab: Perlu Tindakan Saya, Tugas Saya, Menunggu Pihak Lain, Perlu Revisi, Terlambat, Selesai, Riwayat. Setiap item menunjukkan proses/nomor, pemohon, pemilik aktif, unit/scope, status, tenggat, prioritas, pembaruan terakhir, bukti, dan next action. Klik membuka record di aplikasi domain asal.

## 6. Struktur workspace

### Pengurus Harian
Ringkasan Organisasi; Struktur & Kepengurusan; Bidang & Tim; Program Kerja; Agenda & Rapat; Persetujuan; Tugas Pengurus; Laporan & Indikator; Dokumen Keputusan; konfigurasi sesuai mandat. Dashboard memprioritaskan keputusan tertunda, agenda, status bidang, progres program, tindak lanjut, dan ringkasan keuangan yang boleh dilihat.

### Sekretariat
Ringkasan; Permohonan & Verifikasi Keanggotaan; Buku Induk; Struktur/SK/Riwayat Jabatan; Surat Masuk; Surat Keluar; Agenda & Rapat; Presensi; Notulen & Keputusan; Dokumen & Arsip; Template; Ekspedisi; Laporan. Nomor surat otomatis tidak boleh diklaim ada sebelum generator resmi diuji. Notulen siap ditinjau bukan persetujuan atau tanda tangan sah.

### Keuangan & Akuntansi
Ringkasan; Anggaran; Permintaan Dana; Kas & Bank; Penerimaan; Pembayaran; Jurnal; Buku Besar; Neraca Saldo; Rekonsiliasi; Laporan; Pengaturan Periode/Akun. Ledger native: double-entry, journal seimbang, idempotency, immutable setelah posting, reversal/adjustment terkendali, period lock. Kebijakan COA, fiskal, basis pengakuan, dan format laporan perlu persetujuan. Bidang/POS tidak menulis langsung ke jurnal.

### Aplikasi Bidang
Shell sama, domain berbeda. Menu standar: Ringkasan; Perencanaan; Program & Kegiatan; Tugas & Tim; Data Operasional; Formulir; Dokumen & Bukti; Anggaran & Realisasi; Laporan & Evaluasi; Pengaturan.
- Organisasi & Keanggotaan: partisipasi, minat, keterampilan, kaderisasi.
- Pertanian & Produksi: lahan, komoditas, siklus, budidaya, produksi, panen, mutu, pascapanen.
- Pemberdayaan & Pelatihan: kebutuhan, kelas, materi, narasumber, peserta, presensi, evaluasi.
- Usaha & Kemitraan: produsen, HPP, produk, stok, pesanan, pelanggan, penjualan, perjanjian.
Nama dan mandat resmi bidang berasal dari keputusan organisasi.

### Portal Anggota
Profil/status pribadi; agenda yang dibagikan; kegiatan/kontribusi; tugas/undangan relevan; dokumen sesuai hak; bantuan dan permintaan koreksi data. Data anggota lain tidak terlihat secara default.

### POS
Touch-first; katalog dan harga sah; keranjang; pembayaran; struk; shift; lokasi/perangkat; status jaringan; antrean offline; sinkronisasi; konflik; idempotency key. Transaksi belum diterima server harus berstatus “Menunggu Sinkronisasi”, bukan saldo final.

### Portal Pemerintah / NGO / Mitra
Bukan dashboard generik. Setiap pihak menerima data berdasar share grant yang disetujui; tanpa akses database langsung. Default tidak ada akses.

### Studio & Control Console
Studio mengelola website, halaman, menu, katalog aplikasi, formulir, dashboard, workflow, tema, preview, publikasi. Control Console hanya untuk operasi teknis seperti deployment, health, log, integrasi, jobs, security, backup. AdminLTE (bila dipakai) harus terisolasi. Payload Admin bukan Website Studio.

## 7. Sistem desain visual

Arah visual: **organik, modern, bersih, profesional, hangat, tepercaya**. Pertahankan hijau dan aksen emas; hindari hijau pekat di semua elemen, emas berlebihan, dekorasi daun klise, terlalu banyak kartu, dan radius besar pada semua komponen. Plus Jakarta Sans sudah ada di source, jadi normalisasi skala tipografi daripada memasang font berbeda.

Token semantik awal (nilai usulan, wajib uji kontras):
| Token | Nilai awal |
|---|---|
| brand-primary | `#38571A` |
| brand-deep | `#123D32` |
| brand-accent | `#D58400` |
| surface-page | `#F7F8F5` |
| surface-card | `#FFFFFF` |
| surface-muted | `#EEF1E9` |
| text-primary | `#17211A` |
| text-secondary | `#59645B` |
| border-default | `#DDE3D9` |

State success/warning/danger/info dan focus-ring dibuat sebagai token terukur. Status tidak boleh dibedakan lewat warna saja; pakai label dan ikon.

Standardisasi komponen:
- Button: primary, secondary, tertiary, destructive, icon-only.
- Form: label, wajib, bantuan, error, disabled, sukses, draft/saved.
- Table: search, filter, sort, pagination, row action, empty, responsive list.
- Status: draft, terkirim, ditinjau, revisi, disetujui, ditolak, terlambat, arsip, sync-pending.
- Dialog/drawer: Escape, focus trap, restore focus, konfirmasi aksi destruktif.
- Timeline/audit: aktor, waktu, perubahan, catatan, bukti.
- Loading, empty, error, permission denied, offline, sync states.
- KPI selalu memiliki definisi, sumber, periode, scope, dan freshness.

Responsif:
| Ukuran | Pola |
|---|---|
| Desktop ≥1280 | Sidebar aplikasi, topbar, konten grid |
| Laptop 1024–1279 | Sidebar diciutkan, tabel prioritas kolom |
| Tablet 768–1023 | Sidebar drawer, grid 1–2 kolom |
| Ponsel ≤767 | Mobile drawer, navigasi ringkas, form satu kolom |
| POS | Kontrol besar, alur singkat, status jaringan jelas |

Uji viewport 320, 360, 390, 768, 1024, 1280, 1440 px; tanpa horizontal overflow. Target WCAG 2.2 AA untuk perjalanan inti, dengan pengujian keyboard, screen reader, zoom, kontras, reduced motion, dan fokus manual.

## 8. Workflow lintas domain

### Keanggotaan resmi
```text
Permohonan → Submitted → Review Sekretariat → Revisi bila perlu
→ Keputusan pihak berwenang → Approved/Rejected
→ Buku Induk + audit → Account linking/invitation terpisah
```

### Kontributor komunitas
```text
Daftar kontributor → verifikasi akun/email → setujui aturan
→ Community membership → /komunitas dan /forum sesuai kebijakan
→ moderasi dan pelaporan
```
Tidak membuat membership resmi, jabatan, atau role organisasi.

### Kemitraan
```text
Intake institusi → review → pembahasan/dokumen
→ persetujuan → relasi aktif → share grant terbatas
→ evaluasi, expiry, atau revoke
```

### Bidang
```text
Mandat & target → rencana → pengajuan → pemeriksaan/persetujuan
→ penugasan → pelaksanaan → data & bukti → review
→ laporan → evaluasi & tindak lanjut
```

### Keuangan
```text
Permintaan → pemeriksaan anggaran/dokumen → persetujuan
→ pembayaran/penerimaan → posting Finance service
→ rekonsiliasi → laporan dan penguncian periode
```

## 9. Route dan kompatibilitas

- Inventaris route dari tree repository saat ini; jangan mengandalkan daftar route arsip lama.
- Route aktif tidak dipindah tanpa mapping, redirect, dan regression test.
- App registry menjadi sumber launcher/menu; route belum aktif harus jujur ditandai terkunci/coming soon.
- Public navigation, app launcher, context switcher, menu aplikasi, dan Control Console adalah lapisan berbeda.
- Jangan gabungkan halaman yang tampak mirip sebelum pemilik record dan workflow dipastikan.
- Komunitas tetap wadah partisipasi; Forum tetap diskusi. Jangan satukan kembali keduanya.

## 10. Tahapan dan release gates

### Phase 0 — Source of truth & keselamatan (P0)
Cocokkan repository/branch/commit, project Vercel/domain/deployment, environment dan database aktif; audit migration ledger dan file migrasi; inventaris route dan fitur current-main → production; rekonsiliasi role/permission/scope; peta data ownership; backup/restore drill; baseline typecheck, lint, build, integration, E2E, responsive, accessibility, security pada Node yang sesuai package engine.

**Gerbang:** tidak ada migrasi production atau perubahan auth besar sebelum kecocokan skema, backup, dan rollback terbukti.

### Phase 1 — Fondasi UX global (P1)
Design tokens, component library, global workspace shell, app launcher, context switcher, Pusat Pekerjaan Saya, search/notifications/help, penyederhanaan public IA dan tiga CTA, pengujian lintas role/responsive.

**Gerbang:** tidak ada menu/link palsu; semua aksi menghasilkan state dan umpan balik yang jelas.

### Phase 2 — Sekretariat & keanggotaan end-to-end (P1)
Permohonan → review → keputusan → Buku Induk → audit; account linking/invitation terpisah; surat/rapat/notulen dengan lampiran, history, review, laporan dan export; uji reviewer dan approver berbeda.

### Phase 3 — Satu bidang pilot (P2)
Pilih bidang dengan mandat/pemilik data resmi; selesaikan rencana → tugas → formulir/data → bukti → review → laporan; baru replikasi pola.

### Phase 4 — Finance native (P2, risiko tinggi)
Sahkan kebijakan akuntansi; implementasikan ledger double-entry, posting, reversal, idempotency, reconciliation, period lock, audit; tes pada DB development; minta persetujuan manusia sebelum production.

### Phase 5 — Commerce/POS, portal eksternal, Studio (P2–P3)
Commerce, inventory ledger, POS offline queue, explicit sharing grants, portal scoped, CMS publication lifecycle, dan Studio secara bertahap.

### Release gate untuk setiap rilis
Build/typecheck pada Node yang sesuai; unit/integration/E2E; browser desktop/tablet/mobile; WCAG 2.2 AA manual+otomatis; permission negative tests; backup/restore dan rollback; observability dan incident plan; persetujuan manusia pada perubahan organisasi, finance, security, dan production.

### Definition of Done per modul
Tujuan dan pemilik data jelas; route/navigasi terdaftar; CRUD sesuai kebutuhan; persistensi database nyata; validasi dan auth server-side; scope tests positif/negatif; workflow dan audit; search/filter/sort/pagination; loading/empty/error/success/denied states; notifikasi/follow-up; export sesuai izin; responsive/accessibility; critical-path tests; dokumentasi; migrasi, backup, rollback, release notes.

## 11. Metrik keberhasilan

Target usulan, bukan hasil saat ini:
| Metrik | Target |
|---|---|
| Permission leak pada tes negatif | 0 |
| Critical workflow lulus E2E sebelum rilis | 100% |
| Menu tampil tetapi tidak berfungsi | 0 |
| KPI tanpa sumber/definisi/periode/scope | 0 |
| Core journey tanpa overflow pada viewport target | 100% |
| Core task selesai tanpa bantuan admin | ≥90% setelah usability baseline diukur |
| Pendaftaran anggota resmi tercampur kontributor | 0 |
| Transaksi ganda saat retry/sync | 0 |
| Modul produksi dengan mock-only mutation | 0 |

Usability test mencakup pengunjung, kontributor komunitas, sekretariat, pengurus, bendahara, koordinator bidang, anggota, dan kasir sesuai modul tersedia.

## 12. Keputusan yang harus berasal dari organisasi

Developer tidak boleh menciptakan: nama/mandat/struktur/jabatan/masa berlaku; kriteria dan pihak pengesah anggota; dokumen legalitas yang boleh dipublikasikan; kontak resmi; aturan moderasi; kebijakan COA/periode/limit persetujuan; metrik dampak publik; penerima dan cakupan akses data pemerintah/NGO/mitra.

Setiap keputusan dicatat dengan konteks, opsi, rekomendasi, pemilik, tanggal, status persetujuan, dan dampak teknis.

## 13. Batas branch ini

Branch ini hanya menambahkan dokumen fondasi UX/arsitektur. Tidak ada perubahan source aplikasi, database/schema/migration ledger, environment/credentials, domain/Vercel, branch `main`, atau deployment produksi. Implementasi kode berikutnya dilakukan melalui branch dan PR terpisah dengan bukti tes.