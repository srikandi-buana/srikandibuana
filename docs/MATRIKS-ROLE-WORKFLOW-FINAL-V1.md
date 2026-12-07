# Matriks Role & Workflow Final Srikandi Buana — v1.0

| | |
|---|---|
| **Status** | Rancangan operasional v1.0 — untuk ditetapkan Pengurus |
| **Sifat dokumen** | Standar operasional tunggal (single source of truth) role, kewenangan, dan rantai kerja aplikasi. **Bukan pengganti keputusan jabatan formal organisasi** (SK pengurus, AD/ART, mandat resmi). |
| **Berlaku untuk** | Seluruh pengguna aplikasi Srikandi Buana: Ketua, Sekretariat, Bendahara, Koordinator Bidang, Anggota Tim, Kasir, Anggota KWT, Mitra/Eksternal, Admin Organisasi, dan Pengelola Sistem |
| **Ruang lingkup** | Registry jabatan & penugasan · Matriks role–permission–data scope · Rantai kerja per aplikasi · Matriks persetujuan & eskalasi · Pilot uji alur kegiatan bidang · Peta penerapan |
| **Siklus revisi** | Ditinjau setiap pergantian pengurus atau setelah pilot; revisi hanya melalui penetapan Pengurus |

> **Aturan pembacaan.** Dokumen ini menjawab empat pertanyaan: (1) *siapa* yang memegang jabatan apa, (2) *apa* yang boleh ia buat/periksa/setujui/kerjakan/tutup dan pada *data apa*, (3) *bagaimana* pekerjaan mengalir antar pelaku, (4) *ke mana* pekerjaan dinaikkan bila macet. Setiap aturan pada dokumen ini dipetakan ke mekanisme nyata di aplikasi (kunci izin, tabel, modul) sehingga dapat diuji, bukan sekadar prinsip.

---

## 0. Dasar dan Sumber

Dokumen ini **tidak dibuat dari asumsi**. Sumber yang dipakai:

| Sumber | Isi yang dipakai |
|---|---|
| **MASTER BLUEPRINT V9.1** (`MASTER_BLUEPRINT_SRIKANDI_BUANA_V9_1_NUMBERING_CORRECTED.md`) | Spesifikasi induk & tata kelola produk: bab 1.3–1.4 (bidang resmi & siklus kerja wajib), bab 7 (workflow & aturan persetujuan), bab 8 (struktur formal, registry bidang), bab 9.12 (dashboard per audience), bab 13 (identitas, role binding, RBAC + scope), bab 20–20.1 (keamanan & separation of duties), bab 21.3 (document generator), bab 25 (roadmap implementasi), bab 27 (instruksi wajib developer), bab 28 (keputusan yang belum ditetapkan) |
| Keputusan pemilik proyek (2026-11-30) | Baseline matriks kewenangan (Bagian 2.1), 7 prinsip yang tidak boleh dilanggar, urutan pekerjaan 1–6 |
| Basis data produksi `v9.organization_units` & `v9.field_applications` (seed struktural yang disahkan) | Registry 7 unit organisasi + 4 bidang dengan **mandat resmi** masing-masing (Lampiran B) |
| `db/migrations/0001_v9_identity_and_membership.sql` | Registry 12 peran aplikasi resmi (`role_key`), kontrak penugasan (`scope_kind`, `valid_from/valid_until`, `conditions`) |
| `src/lib/session.ts` — `permissionsFor()` & resolusi identitas | Matriks izin nyata per peran, batas data (organisasi/unit/dirinya), masa berlaku penugasan yang benar-benar dijalankan saat login |
| `src/lib/service-actions.ts` | Katalog menu/layanan aplikasi + kunci izin baca/tulis per modul |
| `docs/V9.2-V9.1-DOMAIN-INTEGRATION-MATRIX.md`, `docs/V9_OPERATIONALIZATION.md` | Peta domain V9.1: keanggotaan, sekretariat, 4 aplikasi bidang, pertanian, pelatihan, usaha, keuangan double-entry, portal |
| `docs/standards/SOP-PENGEMBANGAN-PENGELOLAAN-WEBSITE.md` | Prinsip minim akses, klasifikasi data, perubahan terkontrol |
| Fitur tanda tangan digital dua tahap (migrasi 0045 + 0050) | Contoh pola "pengaju ≠ penyetuju" yang sudah berjalan (Sekretaris Penyusun → Ketua Penanggung Jawab) |

**Peta penomoran dokumen ini ↔ Blueprint V9.1:**

| Dokumen ini | Blueprint V9.1 |
|---|---|
| Bagian 1 — Registry jabatan & penugasan | Bab 1.3, 8.1–8.3 (Approved Field Registry, effective dating), Bab 13.1 (Appointment, role binding) |
| Bagian 2 — Matriks role, permission, data scope | Bab 13.2–13.5 (konteks ganda, RBAC + scope, akses eksternal), Bab 9.12, Bab 20 (klasifikasi data) |
| Bagian 3 — Rantai kerja | Bab 7.1–7.4 (elemen & aturan workflow), Bab 1.4 (siklus kerja wajib bidang) |
| Bagian 4 — Persetujuan & eskalasi | Bab 20.1 (separation of duties), Bab 7.4 (alasan + timestamp, delegasi tercatat) |
| Bagian 5 — Pilot uji | Bab 25 (Phase 3–5), Bab 26 (acceptance tests), Bab 27 (instruksi wajib) |
| Bagian 6 — Peta penerapan | Bab 25 (roadmap bertahap), Bab 9.12 (dashboard = tahap akhir) |
| Bagian 1.5 — Keputusan belum ditetapkan | Bab 28 (wajib berstatus "Belum ditetapkan") |

Dokumen organisasi yang telah diserahkan pengguna **dinyatakan telah disahkan/disepakati** (Bab 8.3, klarifikasi 22 November 2026); atribut yang tidak tercantum ditandai "belum tercatat" **tanpa** menurunkan status pengesahannya.

---

## Prinsip yang Tidak Boleh Dilanggar

Tujuh prinsip berikut mengikat seluruh Bagian 2–6. Kolom kanan menunjukkan mekanisme yang menjalankan (atau akan menjalankan) prinsip tersebut.

| # | Prinsip | Dijalankan oleh |
|---|---|---|
| P1 | **Satu orang = satu akun**, meskipun memegang beberapa jabatan/penugasan | `v9.user_accounts` per `person_id`; penugasan ganda = banyak baris `v9.role_assignments` (role binding) pada satu akun, masing-masing dengan Appointment & periode (Blueprint 13.1–13.2). ⚠️ *Saat ini resolusi identitas memilih satu peran per sesi — perbaikannya mengikuti model **context switcher** (Gap G2).* |
| P2 | **Hak akses mengikuti penugasan dan masa berlaku**, bukan pilihan pengguna | `role_assignments.is_active`, `valid_from`, `valid_until` — sudah dijalankan saat login (`session.ts`); `conditions` (jsonb) untuk syarat tambahan; effective dating (Blueprint 8.3) |
| P3 | **Pengaju tidak otomatis menjadi penyetuju pekerjaannya sendiri** | Blueprint 7.4 & 20.1; dipetakan per alur di Bagian 3–4; contoh berjalan: TTD digital dua tahap (Penyusun ≠ Penanggung Jawab), maker-checker jurnal keuangan |
| P4 | **Koordinator hanya mengendalikan bidangnya** | `scope_kind='unit'` + `scope_unit_id` → `field_key`; izin `field:{bidang}:*` hanya untuk bidangnya (Blueprint 13.3: *scope membatasi data*) |
| P5 | **Ketua mengawasi tanpa mengerjakan seluruh operasional** | Ketua = penyetuju lintas bidang & pengawas (bukan pelaksana default) — Blueprint 8.2 & 9.12. ⚠️ *Gap G1: saat ini Ketua memegang `*` semua izin.* |
| P6 | **Pengelola sistem tidak otomatis memperoleh akses data rahasia organisasi** | Blueprint 20: *"Platform admin tidak otomatis memperoleh akses bisnis penuh."* ⚠️ *Gap G1: `platform_admin` saat ini memegang `*` — harus dipisah.* |
| P7 | **Semua tindakan penting mempunyai histori dan penanggung jawab** | Blueprint 7.1 & 20 (audit per aksi); `v9.audit_events`, `v9.activity_events`, receipt TTD digital, jurnal tak-terhapuskan (koreksi via pembalikan) |

---

# Bagian 1 — Registry Jabatan dan Penugasan Organisasi

## 1.1 Struktur organisasi (terkunci)

Struktur di bawah adalah **seed struktural yang disahkan di dalam sistem** (tabel `v9.organization_units` + `v9.field_applications`, dengan mandat masing-masing bidang). Tidak ada jabatan lain yang diakui aplikasi di luar daftar ini tanpa revisi dokumen ini.

Sesuai Blueprint 8.1–8.2: kerangka Pengurus Harian = Ketua, Wakil Ketua *(jika ditetapkan)*, Sekretaris, Bendahara; setiap bidang = Koordinator Bidang, wakil/sekretaris bidang *(jika diperlukan)*, anggota tim; **Tim Ad Hoc** = tim sementara dengan tanggal mulai/selesai. **Bidang ≠ jabatan dan ≠ tim ad hoc** — bidang adalah unit kerja berkelanjutan. Posisi bertanda *"jika ada/ditetapkan"* **tidak boleh dianggap disahkan** (Blueprint 8.1) — statusnya dicatat di Bagian 1.5.

| No | Unit | Kunci | Jenis | Mandat |
|---|---|---|---|---|
| 1 | Pengurus Harian | `pengurus-harian` | executive | Pimpinan organisasi (Ketua) |
| 2 | Sekretariat | `sekretariat` | secretariat | Administrasi, dokumen, rapat, keanggotaan operasional |
| 3 | Keuangan & Akuntansi | `keuangan` | finance | Pencatatan, pembukuan, pertanggungjawaban keuangan |
| 4 | Bidang Organisasi & Keanggotaan | `organisasi` | field | *"Mengelola partisipasi, komunikasi, penguatan organisasi, kaderisasi, kebutuhan anggota, dan koordinasi internal."* |
| 5 | Bidang Pertanian & Produksi | `pertanian` | field | *"Mengelola lahan/petak, komoditas, kalender tanam, budidaya, kunjungan lapangan, produksi, panen, pascapanen, kualitas, dan sarana pertanian."* |
| 6 | Bidang Pemberdayaan & Pelatihan | `pelatihan` | field | *"Merencanakan dan mengukur peningkatan pengetahuan, keterampilan, dan kapasitas anggota melalui pelatihan, asesmen, evaluasi, dan tindak lanjut."* |
| 7 | Bidang Usaha & Kemitraan | `usaha` | field | *"Mengembangkan usaha dan mengelola produk, produsen, HPP, katalog, stok, pesanan, pasar, mitra, proposal, perjanjian, dan milestone kerja sama."* |

## 1.2 Registry peran aplikasi (role_key resmi)

Daftar peran berikut adalah daftar **final** yang diizinkan basis data (CHECK `role_key`, migrasi 0001). Kolom "Jabatan organisasi" memetakan peran ke bahasa organisasi sesuai baseline keputusan pemilik proyek.

| Jabatan organisasi | `role_key` | Unit | Lingkup data bawaan |
|---|---|---|---|
| Ketua | `chair` | Pengurus Harian | Organisasi (pengawasan & persetujuan) |
| Sekretaris / Sekretariat | `secretary` | Sekretariat | Organisasi (administrasi) |
| Bendahara | `treasurer` | Keuangan & Akuntansi | Organisasi (keuangan) |
| Koordinator Bidang | `field_coordinator` | Bidang masing-masing | Unit/bidang (`scope_kind='unit'`) |
| Anggota Tim | `field_staff` | Bidang masing-masing | Unit/bidang, terbatas pada tugas |
| Kasir (POS) | `cashier` | Bidang Usaha & Kemitraan | Penjualan POS |
| Anggota KWT | `member` | — (keanggotaan) | Data pribadi (`scope_kind='self'`) |
| Mitra/Eksternal — Pemerintah | `government_viewer` | — | Portal publik terbatas |
| Mitra/Eksternal — NGO | `ngo_viewer` | — | Portal publik terbatas |
| Mitra/Eksternal — Rekanan | `partner_viewer` | — | Portal publik terbatas |
| Admin Organisasi | `organization_admin` | Pengurus Harian | Organisasi (operasional sistem internal) |
| Pengelola Sistem | `platform_admin` | — (teknis) | Sistem — **tanpa akses data rahasia organisasi** (P6, lihat Gap G1) |

## 1.3 Registry penugasan (kontrak yang mengikat)

Setiap penjabat dicatat dalam `v9.role_assignments` dengan kontrak:

| Field | Arti | Aturan |
|---|---|---|
| `user_id` | Akun orangnya | Satu orang satu akun (P1) — jabatan ganda = penugasan ganda pada akun yang sama |
| `role_key` | Jabatan (tabel 1.2) | Wajib dari daftar resmi |
| `scope_kind` + `scope_unit_id` | Batas data: `organization` / `unit` / `self` | Koordinator & Anggota Tim wajib `unit` + `scope_unit_id` bidangnya (P4) |
| `conditions` | Syarat tambahan (jsonb) | Untuk pembatasan khusus yang disebut SK (mis. ambang nilai persetujuan) |
| `valid_from`, `valid_until` | **Masa tugas** | Wajib diisi dari SK; sistem otomatis menolak akses di luar masa berlaku (P2) |
| `is_active` | Status aktif | Dinonaktifkan saat berhenti/tanpa SK |

**Satu penugasan = satu baris.** Seorang Sekretaris yang juga Koordinator Pelatihan memegang DUA baris penugasan pada SATU akun.

**Kontrak registry bidang (Blueprint 1.3 & 8.3 — wajib):** setiap bidang resmi memiliki `field_id` permanen, nama resmi persis dokumen pengesahan, kode, mandat, **dasar keputusan (jenis, nomor, tanggal, tautan dokumen)**, tanggal efektif, status (`draft` / `menunggu pengesahan` / `aktif` / `dibekukan` / `berakhir` / `diarsipkan`), koordinator & susunan tim. Nama bidang di seluruh aplikasi, dashboard, laporan, dan dokumen **bersumber dari registry tunggal**. Penggabungan/pemecahan/perubahan nama/mandat/penutupan memerlukan dasar keputusan baru; perubahan **tidak menghapus** histori transaksi/program/dokumen — record lama tetap terhubung ke identitas & periode yang berlaku saat itu (effective dating).

## 1.4 Status data penempatan — MENUNGGU DOKUMEN YANG DISAHKAN

Sesuai prinsip *"jabatan tidak boleh dibuat dari asumsi"*, **registry penjabat (nama orang, SK penetapan, masa tugas) belum diisi**. Saat ini basis data hanya memuat satu akun bootstrap Admin Organisasi. Pengisian dilakukan setelah Pengurus menetapkan SK pengurus/penugasan, memakai **Templat SK (Lampiran C)**:

- Isi: Nama → `people.full_name` + akunnya; Jabatan → `role_key`; Unit/Bidang → `scope_unit_id`; Masa tugas → `valid_from`/`valid_until`; Nomor & tanggal SK → dokumen di Register Dokumen (generator TPL-SK) lalu dikutip pada `conditions`.
- Yang mewajibkan: **tanpa SK tercatat, sebuah penugasan tidak boleh diaktifkan.** Aplikasi akan menolak akses di luar masa berlaku secara otomatis.

## 1.5 Keputusan resmi yang BELUM ditetapkan (wajib berstatus "Belum ditetapkan")

Sesuai Blueprint Bab 28, hal-hal berikut **tidak boleh diasumsikan** oleh pengembang — aplikasi menyediakan tempat pengisian, dan menampilkan status **"Belum ditetapkan"** sampai keputusan resmi tersedia. **Formulir isian untuk pemilik/organisasi: [`KEPUTUSAN-KEBIJAKAN-BAB-28.md`](KEPUTUSAN-KEBIJAKAN-BAB-28.md)** (9 butir, kotak keputusan per butir, tindak lanjut aplikasi):

| # | Keputusan yang belum ditetapkan | Dampak ke dokumen ini |
|---|---|---|
| 1 | Daftar jabatan & masa kepengurusan resmi | Bagian 1.4 (registry penjabat kosong menunggu SK) |
| 2 | Prosedur persetujuan kegiatan & penggunaan dana | Bagian 4 = **baseline operasional** yang wajib diratifikasi |
| 3 | Iuran/kontribusi anggota & status kewajibannya | Modul Keuangan (iuran) |
| 4 | Data pribadi yang boleh diakses pemerintah/NGO/mitra | Bagian 2.3 & Gap G6 |
| 5 | Status legalitas & dokumen publik yang boleh diterbitkan | Rantai 3.6 (publikasi) |
| 6 | Produk/komoditas yang benar-benar dijual | Rantai 3.5 |
| 7 | Kebijakan harga, stok, retur, metode pembayaran | Rantai 3.5 & POS |
| 8 | Indikator & laporan yang disepakati tiap program/mitra | Bagian 5 (laporan pilot) |
| 9 | Retensi data, persetujuan publikasi foto, pengelolaan data anggota | Kebijakan data (Blueprint 20) |

**Aturan main:** sediakan konfigurasi dan tempat pengisian; jangan mengarang kebijakan organisasi (Blueprint 27.18). Status bidang yang telah disahkan **tidak boleh diturunkan** hanya karena suatu kolom belum tercatat (Blueprint 8.3).

---

# Bagian 2 — Matriks Role, Permission, dan Data Scope

## 2.1 Matriks kewenangan operasional (baseline v1.0)

Kolom = jenis kewenangan. Isi sel = ruang lingkup kewenangan peran tersebut. Tabel ini **baseline yang ditetapkan pemilik proyek**; baris bertanda *(tambahan)* adalah peran turunan sistem yang disarankan untuk disahkan bersama.

| Role | Membuat pekerjaan | Memeriksa | Menyetujui | Melaksanakan | Menutup / mengarsipkan |
|---|---|---|---|---|---|
| **Ketua** | Keputusan organisasi | Laporan lintas bidang | Keputusan sesuai mandat | Pengawasan | Pengesahan akhir & arsip keputusan |
| **Sekretariat** | Administrasi dan dokumen | Kelengkapan administrasi | Sesuai kewenangan (TTD Penyusun) | Administrasi organisasi | Pengarsipan dokumen & register |
| **Bendahara** | Catatan keuangan | Bukti dan transaksi | Sesuai kewenangan (draf jurnal) | Pembayaran/pembukuan | Penutupan periode (oleh petugas berbeda) |
| **Koordinator Bidang** | Program dan kegiatan | Hasil tim | Batas mandat bidang | Mengelola kegiatan | Penutupan kegiatan bidang |
| **Anggota Tim** | Laporan pekerjaan | — | — | Tugas yang diberikan | — |
| **Anggota KWT** | Permohonan dan partisipasi | — | — | Kegiatan anggota | — |
| **Mitra/Eksternal** | Tanggapan dan dokumen yang diizinkan | Sesuai penugasan | — | Aktivitas kerja sama | — |
| **Kasir (POS)** *(tambahan)* | Pesanan penjualan | — | — | Transaksi POS & pembayaran | Rekonsiliasi ke Bendahara |
| **Admin Organisasi** *(tambahan)* | Penugasan pengurus, aktivasi anggota | — | Sesuai kewenangan administratif | Operasional sistem internal | — |
| **Pengelola Sistem** *(tambahan)* | — (teknis sistem) | — | — | Pemeliharaan sistem | — (**tanpa** baca data rahasia — P6) |

> Peringatan resmi tetap berlaku: *rancangan kewenangan operasional ini bukan pengganti keputusan jabatan formal organisasi.*

## 2.2 Matriks izin aplikasi (permission keys nyata)

Diambil dari `permissionsFor()` (`src/lib/session.ts`) — ini yang benar-benar dijalankan aplikasi hari ini.

| Role | Izin (permission keys) | Catatan |
|---|---|---|
| `chair`, `organization_admin`, `platform_admin` | `*` (semua) | ⚠️ Gap G1 — akan dipecah (2.5) |
| `secretary` | `secretariat:*`, `documents:*`, `files:*`, `cms:publish`, `approval:read`, `field:read`, `organization:read`, `finance:read`, `membership:activate`, `member:community:moderate` | Dapat **membaca** keuangan (laporan), mengaktifkan anggota, memoderasi komunitas |
| `treasurer` | `finance:*`, `files:upload`, `files:read`, `files:share`, `approval:read`, `organization:read` | Tidak punya izin menyetujui dokumen/kegiatan |
| `field_coordinator` | `field:{bidang}:*`, `files:upload`, `files:read`, `files:share`, `approval:submit`, `finance:request` | **Terikat bidangnya** (P4); tanpa bidang: `field:read`, `approval:submit` |
| `field_staff` | `field:{bidang}:read`, `field:{bidang}:activity:write`, `files:upload`, `files:read`, `files:share` | Membuat laporan/kegiatan di bidangnya; tidak mengubah rencana/program |
| `cashier` | `pos:sell`, `catalog:read`, `files:upload`, `files:read` | Hanya penjualan POS |
| `member` | `member:self`, `files:upload`, `files:read`, `files:share` | Data pribadi + tugas yang dialokasikan |
| `government_viewer`, `ngo_viewer`, `partner_viewer` | `portal:read`, `documents:read` | Dokumen berstatus publik saja |

Dua aturan mutlak model izin (Blueprint 13.4): (1) pola RBAC + **scope-aware authorization** — penamaan kunci saat ini (mis. `secretariat:read`) dipetakan ke pola Blueprint (`members.view.organization` dsb.) saat implementasi G1–G3; (2) **izin diperiksa di server** untuk setiap halaman, server action, API, ekspor, akses berkas, dan pekerjaan latar — *menyembunyikan tombol di UI hanyalah kenyamanan tampilan, bukan mekanisme keamanan.*

## 2.3 Batas data (data scope)

| Lingkup | Isi | Siapa |
|---|---|---|
| **Organisasi** | Seluruh data operasional organisasi | Ketua (pengawasan), Sekretariat (administrasi), Bendahara (keuangan), Admin Organisasi |
| **Unit/Bidang** (`scope_kind='unit'`) | Rencana, program, kegiatan, tugas, tim, dan data teknis bidangnya saja | Koordinator Bidang, Anggota Tim — **hanya bidang sendiri** (P4) |
| **Dirinya** (`scope_kind='self'`) | Profil, tugas yang dialokasikan, komunitas | Anggota KWT, Mitra (akun terbatas) |
| **Publik** | Website, katalog produk, dokumen berstatus `publik` | Siapa saja (tanpa akun) |

Aturan tambahan: data keuangan bersifat **rahasia organisasi** — hanya `finance:*`, `finance:read`, dan Ketua yang boleh membaca; Mitra/Pengelola Sistem tidak termasuk (P6). Dokumen `terbatas` hanya untuk Ketua/Admin/Sekretaris (sudah berjalan di Register Dokumen). **Klasifikasi data resmi (Blueprint 20):** `public` · `internal` · `confidential` · `restricted` — ekspor/unduh massal memerlukan izin khusus.

## 2.4 Matriks akses menu/aplikasi (ringkas)

Dari katalog `service-actions.ts` (izin baca → boleh melihat; izin tulis → boleh mengubah):

| Aplikasi/Menu | Baca oleh | Tulis oleh |
|---|---|---|
| Keanggotaan & Penugasan pengurus | `organization:read` | `organization:tasks:write` (penugasan) |
| Surat masuk & keluar, Rapat | `secretariat:read` | `secretariat:letters:write` / `secretariat:meetings:write` |
| Notulen & presensi | `secretariat:read` | (melalui rapat terpilih) |
| Register dokumen & Generator dokumen | `secretariat:read` / `secretariat:documents:write` | `secretariat:documents:write` |
| Keuangan (bagan akun, kas/bank, jurnal, anggaran, periode, penerimaan, pengeluaran, iuran, laporan) | `finance:read` | `finance:accounts:write`, `finance:journal:write`, `finance:budget:write`, `finance:period:write` |
| Rencana kerja / Program & kegiatan / Tugas / Penugasan tim (per bidang) | `field:{bidang}:read` | `field:{bidang}:workplan:write` / `program:write` / `task:write` / `team:write` |
| Tambah kegiatan (per bidang) | `field:{bidang}:read` | `field:{bidang}:activity:write` |
| Nama & mandat bidang | — | Ketua/Admin Organisasi saja |
| Data pertanian (lahan, siklus, kunjungan, panen) | `field:pertanian:read` | `field:pertanian:manage`, `field:pertanian:data:write` |
| Pelatihan & peserta | `field:pelatihan:read` | `field:pelatihan:manage`, `field:pelatihan:data:write` |
| Mitra, produk, stok, pesanan | `field:usaha:read` | `field:usaha:manage`, `field:usaha:business:write` |
| POS | `pos:sell` | `pos:sell` |
| Berkas | `files:read` | `files:upload` |
| Profil, Tugas saya, Komunitas | `member:self` | `member:self` (komunitas dimoderasi Sekretariat) |
| Studio Website | platform_admin, organization_admin, secretary | (admin website) |
| Studio Tema | platform_admin, organization_admin | — |

## 2.5 Celah implementasi yang harus ditutup (sebelum pilot)

| ID | Celah | Pelanggaran | Tindakan yang diusulkan |
|---|---|---|---|
| **G1** | `platform_admin`, `organization_admin`, `chair` = izin `*` | P5, P6 | Pecah: `platform_admin` → administrasi sistem tanpa `finance:*`/`membership:*`/dokumen terbatas; `chair` → `approval:*` + baca lintas bidang, bukan tulis operasional harian; `organization_admin` tetap operasional tapi tanpa izin persetujuan Ketua |
| **G2** | Satu sesi kini memilih **satu peran** (LIMIT 1 precedence) | P1 | Terapkan model **context switcher** (Blueprint 13.2): satu akun memegang banyak role binding; pengguna **berpindah konteks** (mis. "Koordinator Pertanian" ↔ "Anggota Tim Pelatihan"), dan setiap konteks tetap dibatasi permission + periode penugasannya masing-masing. Bukan penggabungan izin sekaligus |
| **G3** | "Pengaju ≠ penyetuju" belum berlaku seragam | P3 | Tambahkan guard di alur kegiatan & keuangan: pelaku pembuat tidak dapat menyetujui tahap berikutnya (sudah berjalan untuk dokumen & jurnal) |
| **G4** | Dashboard masih berbasis menu/role | Rencana tahap 6 | Setelah pilot: dashboard menampilkan **tanggung jawab & pekerjaan berjalan** pengguna, bukan sekadar menu berbeda |
| **G5** | Penjabat & masa tugas belum terdata | P2 | Isi registry penugasan dari SK (Bagian 1.4, Lampiran C) |
| **G6** | Skala akses Mitra belum rinci | P6 | Ikuti Blueprint 13.5: akses eksternal = **explicit share grants** + scope + masa berlaku (expiry) + audit log; **default = tidak ada akses**. Definisikan dataset/dokumen yang dibagikan per mitra sebelum akun mitra dibuat |

---

# Bagian 3 — Rantai Kerja Setiap Aplikasi

**Konvensi rantai:** setiap langkah ditulis `[Pelaku] → aksi → artefak`. Aturan rantai:
1. **Output satu pelaku menjadi input pelaku berikutnya** — tidak ada lompatan tahap.
2. **Setiap transisi tercatat** (audit/perubahan status) dengan pelaku dan waktu (P7).
3. **Tahap persetujuan tidak boleh dilakukan oleh pelaku tahap sebelumnya** (P3).
4. Pekerjaan yang keluar dari mandat bidang **otomatis naik ke Ketua** (Bagian 4.3).

## 3.1 Rantai kerja Kegiatan Bidang — *alur pilot (rincian di Bagian 5)*

Siklus kerja **wajib** setiap aplikasi bidang (Blueprint 1.4): **rencana → penugasan → pelaksanaan → pencatatan bukti → pemeriksaan → pelaporan → evaluasi → tindak lanjut.** Alur persetujuan mengikuti Blueprint 7.2.

```mermaid
flowchart LR
  A[Koordinator Bidang<br/>Rencana kegiatan] --> B[Validasi otomatis<br/>kelengkapan]
  B --> C{Lengkap?}
  C -- tidak --> A
  C -- ya --> D[Ajukan ke<br/>Pengurus Harian]
  D --> E[Ketua / pejabat berwenang<br/>meninjau]
  E --> F{Keputusan}
  F -- revisi --> A
  F -- tolak --> G[Tolak + alasan + arsip]
  F -- setujui --> H[Jadwalkan &<br/>buat penugasan/tugas]
  H --> I[Anggota Tim:<br/>pelaksanaan + bukti]
  I --> J[Anggota Tim:<br/>laporan kegiatan]
  J --> K[Koordinator:<br/>pemeriksaan hasil tim]
  K --> L[Evaluasi & tindak lanjut]
  L --> M[Koordinator:<br/>tutup kegiatan]
  M --> N[Sekretariat: arsip<br/>Bendahara: pertanggungjawaban]
```

| Tahap (siklus 1.4) | Pelaku | Aksi (izin) | Artefak / bukti | Penerima kerja |
|---|---|---|---|---|
| Rencana | Koordinator Bidang | Rencana kerja & usulan kegiatan (`field:b:workplan/program:write`) | Rencana + indikator | Validasi otomatis |
| Pengajuan | Koordinator Bidang | Ajukan ke Pengurus Harian | Status "menunggu peninjauan" | Ketua / pejabat berwenang |
| Peninjauan | **Ketua / pejabat berwenang** (dapat didelegasikan — tercatat + berjangka) | Setujui / revisi / tolak **+ alasan & timestamp** | Keputusan tercatat | Koordinator |
| Penugasan | Koordinator Bidang | Tugas (`task:write`) & Penugasan tim (`team:write`) + jadwal | Daftar tugas + tim | Anggota Tim |
| Pelaksanaan | Anggota Tim | Kerjakan tugas (`field:b:activity:write`) | Status tugas | Anggota Tim (bukti) |
| Pencatatan bukti | Anggota Tim | Unggah bukti (`files:upload`), catat data teknis bidang | Berkas + data lapangan | Anggota Tim (laporan) |
| Pelaporan | Anggota Tim | Laporan pekerjaan/kegiatan | Laporan kegiatan | Koordinator Bidang |
| Pemeriksaan | Koordinator Bidang | Periksa hasil tim | Catatan pemeriksaan | Koordinator |
| Evaluasi & tindak lanjut | Koordinator / Ketua (lintas bidang) | Evaluasi capaian indikator, tindak lanjut | Catatan evaluasi | Koordinator |
| Penutupan | Koordinator Bidang | Tutup kegiatan | Status final + histori | Sekretariat + Bendahara |
| Dokumentasi | Sekretariat | Surat/dokumen resmi (TTD dua tahap + QR, Bagian 3.3) | Dokumen ber-QR | Arsip |
| Pertanggungjawaban | Bendahara | Catat biaya/penerimaan (`finance:journal:write`) | Jurnal terposting | Laporan keuangan |

## 3.2 Rantai kerja Keuangan

`[Pemohon] pengajuan + bukti` → `[Bendahara] verifikasi bukti` → `[Bendahara] jurnal draf (maker)` → `[Pemeriksa berbeda / Ketua sesuai kewenangan] persetujuan` → `[Bendahara] posting` → `[Petugas berbeda] tutup periode` → laporan.

Titik kendali: jurnal terposting **tidak dapat dihapus** — koreksi hanya melalui **jurnal pembalikan** (P7); pembukaan/tutup periode dilakukan petugas yang **berbeda** dari pembuat jurnal (P3); batas nominal persetujuan ditetapkan Pengurus pada `conditions` penugasan.

## 3.3 Rantai kerja Sekretariat & Dokumen

- **Surat masuk:** `[Sekretariat] terima & daftar` → `[Ketua] disposisi` → `[Pelaku terkait] tindak lanjut` → `[Sekretariat] jawaban & arsip`.
- **Surat/dokumen keluar:** `[Sekretariat] susun draf` → `[Sekretaris] TTD digital sebagai Penyusun` → `[Ketua] TTD digital sebagai Penanggung Jawab + terbitkan QR` → `[Sekretariat] distribusi & arsip`. *(Dua tahap ini sudah berjalan — migrasi 0050.)*
- **Rapat:** `[Sekretariat] agendakan` → `[Ketua/pimpinan] sidang` → `[Notulis] notulen & presensi` → keputusan menjadi penugasan (masuk rantai 3.1).

## 3.4 Rantai kerja Keanggotaan

`[Calon anggota] permohonan` → `[Sekretariat] verifikasi kelengkapan (membership:activate)` → `[Ketua/Sesuai kewenangan] persetujuan` → `[Sekretariat] aktivasi keanggotaan` → **akun dibuat terpisah, tidak otomatis** → `[Anggota] melengkapi profil`.

## 3.5 Rantai kerja Usaha, Katalog, Stok, Pesanan & POS

- **Kemitraan:** `[Koordinator Usaha] prospek & proposal` → `[Ketua] persetujuan kerja sama` → `[Koordinator Usaha] perjanjian & milestone` → pelaporan ke Ketua.
- **Produksi–Penjualan:** `[Koordinator Usaha] produk & HPP` → `[Koordinator] stok masuk (pergerakan stok tak-terhapuskan)` → `[Kasir/Usaha] pesanan/POS` → pembayaran atomik dengan stok + jurnal → `[Bendahara] rekonsiliasi`.

## 3.6 Rantai kerja Publikasi & Komunitas

- **Konten website:** `[Sekretariat/Bidang] draf` → `[Sekretariat] review konten` → `review dokumen/otoritas` → `approved` → `scheduled` → `published` → `archived` (alur persis Blueprint 7.3; moderasi `cms:publish`). Konten operasional tidak dianggap sah tanpa dokumen pendukung (mis. hasil kegiatan wajib punya laporan pada rantai 3.1).
- **Komunitas anggota:** `[Anggota] topik/balasan` → `[Sekretariat] moderasi (member:community:moderate)`.

---

# Bagian 4 — Matriks Persetujuan dan Eskalasi

## 4.1 Matriks persetujuan

| Jenis pekerjaan | Pengaju | Pemeriksa | Penyetuju | Pelaksana | Penutup | Bukti yang wajib ada |
|---|---|---|---|---|---|---|
| Rencana kerja bidang | Koordinator Bidang | — | Ketua (bila lintas/strategis) | Koordinator | Koordinator | Rencana kerja + histori |
| Program & kegiatan | Koordinator / usulan Anggota Tim | Koordinator | **Ketua / pejabat berwenang** (Blueprint 7.2) | Tim bidang | Koordinator | Program, indikator, tugas |
| Penugasan tim | Koordinator | — | Koordinator (dalam mandat) | Anggota Tim | — | Baris `team`/`task` tercatat |
| Laporan kegiatan | Anggota Tim | Koordinator | Koordinator (harian) / Ketua (periode & lintas bidang) | — | Koordinator | Laporan + bukti berkas |
| Surat/dokumen resmi | Sekretariat | — | **Sekretaris (Penyusun) + Ketua (Penanggung Jawab)** — dua TTD | Sekretariat | Sekretariat | 2 receipt TTD + QR |
| Jurnal / pengeluaran | Bendahara (maker) | Petugas berbeda | Ketua (sesuai batas mandat) | Bendahara | Bendahara | Bukti transaksi + jurnal |
| Tutup periode keuangan | Bendahara | — | Petugas **berbeda** dari pembuat jurnal | Bendahara | — | Histori penguncian |
| Aktivasi anggota | Sekretariat | — | Ketua / sesuai kewenangan | Sekretariat | — | Permohonan + persetujuan |
| Publikasi konten | Sekretariat/Bidang | Sekretariat | Sesuai kewenangan | Sekretariat | — | Draf + status moderasi |
| Kerja sama kemitraan | Koordinator Usaha | Bendahara (aspek finansial) | **Ketua** | Koordinator Usaha | Koordinator | Proposal + perjanjian + milestone |
| Penutupan kegiatan | Koordinator | — | Koordinator (dalam mandat) / Ketua (lintas) | — | Koordinator | Status final + ringkasan |

**Aturan mutlak:** pengaju **tidak pernah** menjadi penyetuju tahap berikutnya atas pekerjaannya sendiri (P3). Sistem harus menolak transisi tersebut (Gap G3).

**Separation of duties (Blueprint 20.1)** — setidaknya dipisahkan: **pengaju transaksi · pemeriksa dokumen · penyetuju · pencatat pembayaran · auditor/reviewer.** Kebutuhan pemisahan dapat dikonfigurasi berdasarkan kebijakan resmi dan **ambang nilai** (dicatat pada `conditions` penugasan).

**Aturan workflow (Blueprint 7.4) yang mengikat seluruh alur:**
1. Setiap persetujuan wajib memuat **alasan dan timestamp**.
2. Penggantian penyetuju/**delegasi tercatat** dan memiliki **rentang waktu** (mulai–berakhir).
3. **Status tidak boleh diubah bebas** melalui form biasa — hanya melalui aksi workflow berizin.
4. Perubahan alur (workflow) harus **berversi dan diuji simulasi** sebelum diterbitkan.
5. Keputusan organisasi yang memerlukan musyawarah/tanda tangan tetap mengikuti **tata aturan resmi**, tidak digantikan otomatisasi aplikasi.

## 4.2 Batas kewenangan

- **Dalam mandat bidang:** Koordinator menyetujui sendiri, dengan kewajiban pelaporan periodeik ke Ketua.
- **Lintas bidang / di luar mandat / strategis:** penyetuju = **Ketua**. Definisi "strategis" mengikuti klasifikasi dokumen yang berlaku (SK, mandat, perjanjian, anggaran di atas batas).
- **Batas nominal keuangan:** ditetapkan Pengurus dan dicatat pada `conditions` penugasan Bendahara/Ketua; sistem menolak persetujuan di luar batas.

## 4.3 Eskalasi

| Kondisi | Eskalasi ke | Tenggat dasar |
|---|---|---|
| Pemeriksaan/persetujuan macet | Pengingat otomatis → penyetuju berikutnya | 3 hari kerja |
| Sengketa kewenangan antar pelaku | **Ketua** (memutuskan sementara) | 3 hari kerja |
| Keputusan di luar kewenangan Ketua | **Rapat Pengurus** | Agenda terdekat |
| Pelanggaran akses / data | Admin Organisasi (isolasi akun) → Ketua | Segera |
| Kegiatan darurat (bencana, dsb.) | Ketua menetapkan penugasan darurat (tercatat sebagai `conditions`) | Segera, dengan rekaman histori |
| Penyetuju berhalangan | **Delegasi tercatat** dengan rentang waktu (Blueprint 7.4) | Sesuai masa delegasi |

## 4.4 Bukti dan histori (prinsip P7)

Setiap tindakan persetujuan wajib meninggalkan: **pelaku, waktu, tahap, dan artefak**. Mekanisme yang sudah ada: `audit_events`/`activity_events`, receipt TTD digital (immutable), jurnal double-entry tak-terhapuskan, perubahan status berversi. Tidak ada tindakan penting tanpa jejak.

---

# Bagian 5 — Pilot: Uji Satu Proses Lengkap (Kegiatan Bidang, Perencanaan → Laporan)

Sebelum pola ini diterapkan ke seluruh sistem, **satu alur diuji nyata** (keputusan pemilik proyek, urutan ke-5).

## 5.1 Skenario

> **Kegiatan uji:** *"Panen komoditas cabai & laporan produksi"* — Bidang **Pertanian & Produksi**, satu siklus tanam, melibatkan semua peran inti.
> Tujuan uji: membuktikan rantai kerja 3.1 berjalan tanpa tumpang tindih kewenangan, dari perencanaan sampai laporan terarsip.

## 5.2 Pelaku uji (akun yang harus dikonfigurasi via SK sementara)

| Pelaku | Peran | Penugasan |
|---|---|---|
| Koordinator Pertanian | `field_coordinator` | `scope_unit_id` = Bidang Pertanian |
| Anggota Tim A, B | `field_staff` | `scope_unit_id` = Bidang Pertanian |
| Sekretaris | `secretary` | organisasi |
| Bendahara | `treasurer` | organisasi |
| Ketua | `chair` | organisasi |
| Anggota KWT (penguji tampilan) | `member` | self |

## 5.3 Langkah uji

| # | Pelaku | Aksi di aplikasi | Diperiksa |
|---|---|---|---|
| 1 | Koordinator | Buat **Rencana kerja** Pertanian 2026 (`/app/bidang/pertanian/rencana`) | Hanya Koordinator Pertanian yang bisa; Koordinator bidang lain **ditolak** |
| 2 | Koordinator | Buat **Program & kegiatan** panen cabai (`/kegiatan`) | Program terlihat hanya di bidangnya |
| 3 | Koordinator | Ajukan ke **Pengurus Harian** → Ketua meninjau (setujui/revisi/tolak + alasan) | Pengaju tidak dapat menyetujui sendiri |
| 4 | Koordinator | **Tugas** & **Penugasan tim** → Anggota A & B (`/tugas`, `/tim`) | Anggota A menerima tampil di "Tugas saya" |
| 5 | Anggota A | Catat **kunjungan lapangan & panen** (`/data`) + unggah bukti | Anggota B dapat menambah, tidak dapat mengubah rencana/program |
| 6 | Anggota A | **Laporan pekerjaan/kegiatan** | Koordinator menerima sebagai bahan pemeriksaan |
| 7 | Koordinator | **Periksa** hasil tim, evaluasi & tindak lanjut, tutup kegiatan | Anggota **tidak** dapat menyetujui laporannya sendiri |
| 8 | Sekretaris | Terbitkan **surat laporan kegiatan** (generator TPL-LAP) → TTD Penyusun → Ketua TTD Penanggung Jawab + QR | Dua receipt tercatat; halaman verifikasi menampilkan "Dokumen terverifikasi" |
| 9 | Bendahara | Catat biaya sarana → jurnal draf → persetujuan → posting | Pembuat jurnal ≠ penyetuju; jurnal terkunci dari penghapusan |
| 10 | Ketua | Lihat **lintas bidang** (pengawasan) | Ketua melihat tanpa mengerjakan operasional |
| 11 | Anggota KWT | Buka "Tugas saya" & profil | Hanya data dirinya terlihat |

## 5.4 Kriteria keberhasilan

1. Tidak ada pelaku yang dapat melewati kewenangan tahap lain (uji negatif tiap langkah).
2. Rantai menghasilkan artefak lengkap: rencana → pengajuan/persetujuan → tugas → bukti → laporan → pemeriksaan → evaluasi → dokumen ber-QR → jurnal.
3. Semua transisi berhistori (pelaku + waktu + alasan pada keputusan).
4. Setiap peran melihat **hanya** lingkup datanya (uji dengan 6 akun berbeda).
5. Alur selesai **tanpa intervensi basis data manual**.

## 5.5 Kesiapan & syarat sebelum pilot

- [ ] G1 (pecahan izin Ketua/Admin) — minimal untuk akun uji
- [ ] G5 — SK sementara/penugasan uji untuk 6 akun di atas (dibuat via aplikasi, bukan SQL)
- [ ] Dokumen v1.0 ini ditetapkan Pengurus (Lampiran D)
- [ ] Data kegiatan bidang uji dibuat dengan **label `uji` yang jelas** — dilarang membuat data produksi fiktif (Blueprint 27.11); demo/seed hanya di environment terpisah yang berlabel
- [ ] Rencana uji mencakup **uji tiap role, scope, dan penolakan akses** (Blueprint 27.12) — bukan hanya jalur sukses
- [ ] Sediakan release notes, catatan perubahan, rencana pemulihan (rollback), dan dokumentasi pemakai (Blueprint 27.13)

Aturan pilot dari Blueprint 27: implementasikan **satu vertical slice sampai end-to-end selesai** sebelum memperbanyak halaman (27.8); setiap kontrol UI harus punya aksi nyata atau dinyatakan disabled dengan alasan (27.9); jangan menandai "production-ready" sebelum acceptance criteria terpenuhi (27.14).

---

# Bagian 6 — Peta Penerapan pada Aplikasi (setelah dokumen disahkan)

Aplikasi **tidak dibangun ulang** dan arsitektur **tidak diganti** — hanya aturan operasional yang diterapkan pada fondasi V9.1 yang ada.

| Urutan | Pekerjaan | Menyentuh | Keluaran |
|---|---|---|---|
| 1 | Struktur & registry jabatan dari SK | `role_assignments`, halaman Pengurus | Penjabat + masa tugas terisi (G5) |
| 2 | Terapkan matriks izin (G1, G2, G3) | `session.ts` (`permissionsFor`, context switcher), guard persetujuan per modul | Akses = matriks Bagian 2 |
| 3 | Terapkan rantai kerja & matriks persetujuan | Aksi server modul kegiatan, keuangan, dokumen | Tahap tidak dapat dilompati |
| 4 | Uji pilot Bagian 5 | — | Laporan uji + daftar temuan |
| 5 | Tutup temuan pilot | Modul terkait | Matriks v1.1 bila ada perubahan |
| 6 | **Dashboard berbasis tanggung jawab** | Halaman `/app` per peran | Dashboard = halaman awal sesuai konteks & tanggung jawab (Blueprint 9.12) |

Peta ke Blueprint Bab 25 (roadmap): pekerjaan dokumen & pilot ini berada pada **Phase 3 (Organization and operations)** dan menjadi prasyarat **Phase 5 (Bidang and domain operations)**; dashboard menyusul sesuai tahap 6 di atas — bukan sebaliknya.

**Aturan dashboard tahap 6 (Blueprint 9.12):** dashboard adalah halaman awal sesuai konteks dan tanggung jawab — **bukan kumpulan angka dekoratif**; setiap widget wajib mempunyai sumber data, definisi, permission, rentang waktu, dan tujuan tindak lanjut. Isi per audience mengikuti matriks 9.12 (Ketua: pengajuan menunggu keputusan & status bidang; Sekretariat: surat/rapat/notulen/dokumen tindak lanjut; Keuangan: transaksi draf & rekonsiliasi; Koordinator: target, tugas terlambat, laporan belum dikirim; Anggota Tim: tugas saya; Anggota KWT: keanggotaan & data sendiri; dst.).

---

# Lampiran

## Lampiran A — Glosarium kunci izin

`organization:read/tasks:write` · `secretariat:*` · `secretariat:letters/meetings/documents:write` · `documents:*` · `finance:*` / `finance:accounts/journal/budget/period:write` / `finance:read` / `finance:request` · `field:{organisasi|pertanian|pelatihan|usaha}:read/activity:write/workplan:write/program:write/task:write/team:write/manage/data:write/business:write` · `approval:read/submit` · `pos:sell` · `catalog:read` · `files:upload/read/share` · `member:self` · `member:community:moderate` · `membership:activate` · `cms:publish` · `portal:read`.

## Lampiran B — Mandat bidang (verbatim dari basis data)

Tercatat pada Bagian 1.1 — sumber: `v9.field_applications.mandate`, seed struktural yang disahkan.

## Lampiran C — Templat SK penempatan jabatan (isian minimum)

1. Nomor & tanggal SK · 2. Nama lengkap & akun · 3. Jabatan (`role_key`) · 4. Unit/bidang (`scope_unit_id`) · 5. Masa tugas (`valid_from` – `valid_until`) · 6. Batas kewenangan/mandat khusus (`conditions`) · 7. Tanda tangan Ketua & Sekretaris (dokumen TPL-SK dengan TTD digital dua tahap).

## Lampiran D — Formulir penetapan Matriks Role & Workflow Final v1.0

Dengan menandatangani, Pengurus menetapkan Bagian 1–6 di atas sebagai standar operasional tunggal dan menugaskan penerapan sesuai Bagian 6.

| Nama | Jabatan | Persetujuan | Tanggal |
|---|---|---|---|
| | Ketua | | |
| | Sekretaris | | |
| | Bendahara | | |

---

*Dokumen ini adalah rancangan kewenangan operasional aplikasi, bukan pengganti keputusan jabatan formal organisasi. Perubahan hanya sah melalui penetapan Pengurus dan dicatat dalam riwayat revisi dokumen ini.*
