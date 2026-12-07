# Arsitektur Aplikasi Komunitas (Forum) — Aplikasi Tersendiri

Status: **RANCANGAN — menunggu pengesahan.** Dokumen ini memperinci keputusan pemilik
proyek (2026-12-06): Forum (Komunitas) adalah **aplikasi tersendiri** dengan landing page,
dashboard, pengelolaan, database, subdomain, serta fitur & layanan sendiri — dan
keputusan lanjutannya: **satu akun dengan portal organisasi (SSO)** serta
**pendaftaran Kontributor (KMT-) sebagai pintu masuk yang sama**.

---

## 1. Prinsip yang mengikat

1. **Aplikasi tersendiri.** Forum komunitas bukan menu di portal anggota. Ia punya
   enam keterpisahan: landing page, dashboard, pengelolaan, database, subdomain,
   fitur & layanan.
2. **Satu akun (SSO).** Identitas & autentikasi milik sistem pusat (portal
   organisasi). Login sekali berlaku untuk portal dan aplikasi komunitas.
3. **Satu pintu masuk.** Pendaftaran Kontributor (kode `KMT-`, alur yang sudah
   berjalan: formulir → verifikasi email 48 jam sekali pakai → tercatat sebagai
   Kontributor) adalah pintu masuk yang sama menuju portal **dan** komunitas.
4. **Data terpisah.** Data komunitas (diskusi, keanggotaan komunitas, moderasi)
   terpisah dari data keanggotaan organisasi dan mitra — melanjutkan prinsip
   "3 mekanisme terpisah jangan dipaksakan satu".
5. **Keterlacakan.** Kontributor tercatat apa adanya (bukan anggota organisasi
   resmi); status komunitas tidak menaikkan status keanggotaan.

## 2. Fakta sistem yang sudah berjalan (rujukan implementasi)

| Komponen | Keadaan sekarang |
|---|---|
| Akun & login | `v9.accounts` (sandi scrypt + pepper), sesi `v9.sessions` (token hash SHA-256), cookie `sb_v9_session` |
| Pintu masuk KMT- | `v9.community_interests` + formulir `/masuk?mode=daftar` → verifikasi → akun + "tercatat sebagai Kontributor" (LIVE) |
| Lanjutan opsional | `/app/profil` "Langkah lanjutan" → Keanggotaan Resmi / Mitra |
| Forum (warisan) | Skema `member_community_*` (topik, balasan, laporan moderasi) di `v9` — cikal bakal fitur forum |
| Hosting | Vercel (`srikandibuana.vercel.app`) + Supabase `oscfapuuaeddqslahfme` |

## 3. Rancangan arsitektur

### 3.1 Identitas (bersama — SSO)
- Satu baris akun (`v9.accounts`) untuk kedua aplikasi; identitas tidak diduplikasi.
- Aplikasi komunitas **mempercayai sesi portal** yang sama (token sesi yang sama).
  Pengguna login sekali → akses portal dan komunitas.
- Data pribadi hanya untuk keperluan sistem (prinsip yang sudah berlaku).

### 3.2 Basis data (tersendiri) — dua tingkat pemisahan, pilih salah satu
- **Tingkat 1 (rekomendasi awal):** schema/ruang-nama terpisah, mis. `komunitas`
  (tabel: anggota-komunitas, kategori, topik, balasan, laporan, notifikasi,
  pengaturan), dengan hak akses (grants) terpisah dari skema `v9`. Rujukan akun
  hanya lewat `user_id`. SSO native karena satu basis data autentikasi.
- **Tingkat 2 (pemisahan penuh):** proyek basis data terpisah untuk komunitas.
  Konsekuensi jujur: SSO harus dibangun lintas basis data (mis. pertukaran token),
  lebih rumit; direkomendasikan hanya bila skala komunitas menuntutnya.

### 3.3 Subdomain (tersendiri)
- ~~Pola: `komunitas.<domain-organisasi>` untuk landing + dashboard komunitas.~~ *(DIPUTUSKAN 2026-12-07: path `/komunitas` di domain utama; subdomain opsional di masa depan.)*
- Domain induk organisasi belum ditetapkan (masih `srikandibuana.vercel.app`);
  penamaan final menunggu domain induk.

### 3.4 Pintu masuk & peran otomatis
- `KMT-` terverifikasi → otomatis berhak masuk aplikasi komunitas sebagai
  **Anggota Komunitas** (sekaligus Kontributor di portal) — satu pintu, satu akun.

### 3.5 Peran di aplikasi komunitas *(rancangan — mohon koreksi)*
| Peran | Hak |
|---|---|
| Tamu | Membaca diskusi terbuka, melihat profil komunitas |
| Anggota Komunitas | + membuat/membalas topik, berkomentar, mengikuti kategori, profil & notifikasi pribadi, melaporkan konten |
| Moderator | + moderasi topik/komentar, menindak laporan |
| Pengelola Komunitas | + kelola anggota & undangan, pengaturan komunitas, statistik |

### 3.6 Fitur & layanan (tersendiri)
Forum diskusi (kategori, topik, balasan), pencarian, profil anggota komunitas,
notifikasi, laporan konten & moderasi, statistik komunitas.

### 3.7 Pengelolaan (tersendiri)
Panel admin komunitas: moderasi (topik/komentar/laporan), kelola anggota
komunitas, pengaturan komunitas. Berdiri sendiri dari pengelolaan organisasi.

## 4. Peta implementasi bertahap *(usulan)*
1. **Fase 1 — Fondasi:** skema basis data komunitas (tingkat 1) + jembatan SSO
   (sesi portal dipercaya aplikasi komunitas) + pintu masuk KMT- memberi peran
   Anggota Komunitas.
2. **Fase 2 — Wajah publik:** landing + dashboard komunitas di subdomain sendiri +
   forum inti (kategori, topik, balasan).
3. **Fase 3 — Pengelolaan:** panel moderasi & admin komunitas + notifikasi + statistik.
4. **Fase 4 — Pematangan:** pemindahan/penggantian modul forum lama (`member_community_*`,
   menu `/app/anggota/komunitas`) ke aplikasi komunitas mandiri.

## 5. Belum diputuskan (menunggu keputusan pemilik proyek)
- Tingkat pemisahan basis data: Tingkat 1 (schema terpisah) atau Tingkat 2 (basis data terpisah penuh).
- Nama & tampilan aplikasi komunitas; domain induk final.
- Koreksi rincian peran & hak (Tabel 3.5).

---

## 6. Penyatuan Forum & Komunitas (2026-12-06 — DILAKSANAKAN)

**Prinsip:** Komunitas dan Forum bukan dua hal yang digabung paksa, melainkan
satu produk dengan pembagian peran yang jelas:

- **Komunitas = wadahnya** — *siapa*: orang, keanggotaan (Kontributor/KMT-),
  identitas (SSO), profil, rasa memiliki.
- **Forum = ruang percakapannya** — *apa yang mereka lakukan*: diskusi
  (kategori, topik, balasan, moderasi).

**Status: SUDAH SATU FORUM.** Dua forum yang tumpang tindih (`/forum` +
`/app/anggota/komunitas`) menyatu ke `/forum` (migrasi 0069, PR #125):
tabel `v9.member_community_*` (kosong, 0 baris) dilepas, fiturnya pindah ke
skema `komunitas`. `/app/anggota/komunitas` kini redirect ke `/forum`.

### 6.1 Lima lapis penyatuan
| Lapis | Isi penyatuan | Status |
|---|---|---|
| Identitas | Satu akun (SSO) + satu pintu masuk (KMT-) → otomatis Anggota Komunitas | berjalan |
| Alamat | `/forum` = satu-satunya forum; `/komunitas` = papan pengumuman & agenda; `/app/anggota/komunitas` → redirect `/forum` | berjalan |
| Data | Satu skema `komunitas`: anggota_komunitas, kategori, topik, balasan, laporan, suka, pengumuman, agenda — `member_community_*` dilepas (0069) | berjalan |
| Fitur | Forum tunggal: kategori/topik/balasan + jenis topik (diskusi/pengetahuan/kolaborasi), sunting/tarik milik sendiri, lapor, moderasi pengurus, apresiasi | berjalan |
| Pengelolaan | Antrean moderasi `/forum/laporan` (laporan anggota → ditindak → tercatat di audit) | berjalan |

### 6.2 Langkah bertahap
1. **Fase 1 — Fondasi:** skema `komunitas` + jembatan SSO + KMT- memberi peran
   Anggota Komunitas. *(selesai)*
2. **Fase 2 — Forum nyata:** CRUD kategori/topik/balasan; `/forum` terhubung
   data asli. *(selesai)*
3. **Fase 3 — Penyatuan modul lama:** migrasi fitur `member_community_*` ke
   skema komunitas (0069); menu lama dialihkan ke `/forum`; panel moderasi
   `/forum/laporan`. *(selesai — data lama kosong sehingga cukup pelepasan tabel)*
4. **Fase 4 — Pematangan:** notifikasi, statistik; subdomain sendiri hanya
   sebagai peningkatan opsional *(keputusan 2026-12-07: path dahulu — Fase 4
   tidak lagi tergantung subdomain)*.

### 6.3 Keputusan pemilik proyek — SEMUA DIPUTUSKAN (2026-12-07)
1. ~~Nama final produk gabungan~~ — **DIPUTUSKAN 2026-12-07: "Komunitas &
   Forum Srikandi Buana"** (kedua zona disebut setara). Zona tetap bernama
   "Komunitas" dan "Forum"; nama gabungan dipakai pada rujukan produk
   (metadata, dokumentasi).
2. ~~Persetujuan migrasi modul lama (`member_community_*`) + pengalihan menu
   lama.~~ *(DIPUTUSKAN 2026-12-06: disetujui & dilaksanakan.)*
3. ~~Tingkat pemisahan basis data + rencana subdomain~~ — **DIPUTUSKAN
   2026-12-07: Tingkat 1** (skema `komunitas` terpisah dalam satu database —
   sudah diterapkan sejak 0067; Tingkat 2 DB terpisah penuh tidak diperlukan
   saat ini) dan **alamat publik berbasis path dahulu** (`/komunitas` &
   `/forum` di domain utama — sudah berjalan); subdomain per komunitas
   (Fase 4) menjadi peningkatan opsional di masa depan, bukan prasyarat.

---

## 7. Pembagian fungsi & rencana pengelolaan (2026-12-06)

### 7.1 Prinsip pembeda — jangan sampai UI/UX terasa sama
Keduanya satu rumah, tetapi dua zona yang berbeda PERTANYAAN KUNCINYA:

|  | KOMUNITAS (wadahnya orang) | FORUM (ruangnya percakapan) |
|---|---|---|
| Pertanyaan kunci | **Siapa** kita & apa yang kita kerjakan bersama | **Apa** yang sedang kita bicarakan |
| Isi | anggota, keanggotaan (KMT-), agenda kegiatan & pelatihan, pengumuman resmi, statistik keanggotaan | diskusi: topik, tanya-jawab, pengalaman, per kategori |
| Sifat konten | terstruktur, resmi, diurus pengelola | mengalir per percakapan, dihasilkan anggota, dapat dicari & diarsipkan |
| Waktu | agenda & keanggotaan (berjangka) | percakapan (permanen, kumulatif jadi basis pengetahuan) |
| Pengelola utama | Pengelola Komunitas (sekretariat) | Moderator (+ pengelola) |

### 7.2 FORUM — untuk apa, untuk siapa, bagaimana mengelola
- **Untuk apa:** tanya-jawab & berbagi pengalaman teknis pertanian (budidaya,
  pupuk, hama, pascapanen, pelatihan) yang menjadi basis pengetahuan yang bisa
  dicari ulang — bukan untuk pengumuman resmi.
- **Untuk siapa:** Anggota Komunitas (Kontributor) sebagai penulis; pengunjung
  umum sebagai pembaca (menumbuhkan minat bergabung).
- **Cara mengelola:** kategori dikelola Pengelola; aturan main ringkas (panduan
  komunitas); Moderator memimpin/mengunci/memindah topik & menangani laporan;
  alur laporan anggota → antrean moderasi → tindak (hapus/kunci/arsip).

### 7.3 KOMUNITAS — untuk apa, untuk siapa, bagaimana mengelola
- **Untuk apa:** wadah identitas & kebersamaan — keanggotaan (KMT-), agenda
  kegiatan/pelatihan, pengumuman resmi, statistik & kesehatan komunitas, jalur
  lanjutan (Keanggotaan Resmi / Mitra).
- **Untuk siapa:** Kontributor (anggota komunitas) + pengurus yang mengelola.
- **Cara mengelola:** peran bertingkat; alur bergabung KMT- (satu pintu masuk);
  pengumuman resmi hanya dari Pengelola (jelas berbeda dari diskusi forum);
  data anggota hanya untuk keperluan sistem.

### 7.4 Peran & kewenangan (implementasi 0069)
| Peran | Cara memperoleh | Kewenangan |
|---|---|---|
| Anggota Komunitas | otomatis (Kontributor/KMT-) | membuat topik & balasan, sunting/tarik konten sendiri, melaporkan konten penulis lain, apresiasi |
| Moderator komunitas | peran `moderator`/`pengelola` di `komunitas.anggota_komunitas` | moderasi forum (terbitkan/sembunyikan/tolak/hapus + catatan), menangani laporan |
| Pengurus (sekretaris/admin organisasi) | izin `member:community:moderate` (session) | kewenangan moderasi yang sama |

Kebijakan moderasi: **post-moderation** — konten langsung terbit; pengurus
dapat menolak/menyembunyikan dengan catatan; penulis dapat menarik dan
menerbitkan ulang kontennya. Penjagaan basis data (0069): moderator tidak
memoderasi konten sendiri, pelapor tidak melaporkan konten sendiri, pelapor
tidak meninjau laporannya sendiri.

Alur moderasi: laporan anggota → antrean `/forum/laporan`
(komunitas.laporan) → ditindak → tercatat di audit. Ritme komunitas:
sapaan/pengumuman rutin, agenda bulanan, ringkasan diskusi. Ukuran
kesehatan: anggota aktif, topik per minggu, rasio terjawab, laporan selesai.

### 7.5 Konsekuensi UI/UX
- **/komunitas (papan resmi)**: siapa kita, agenda kegiatan, pengumuman resmi,
  statistik anggota — visual "portal kegiatan" (kartu agenda, pengumuman).
- **/forum (ruang percakapan)**: feed diskusi per kategori — satu-satunya
  forum; termasuk panel moderasi pengurus (`/forum/laporan`).
- Jangan ada dua menu berisi sama; setiap konten punya satu tempat wajar.
- Modul lama `/app/anggota/komunitas` kini redirect ke `/forum` (0069).
