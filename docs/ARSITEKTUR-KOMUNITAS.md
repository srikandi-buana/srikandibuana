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
- Pola: `komunitas.<domain-organisasi>` untuk landing + dashboard komunitas.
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

## 6. Penyatuan Forum & Komunitas (2026-12-06)

**Prinsip:** Komunitas dan Forum bukan dua hal yang digabung paksa, melainkan
satu produk dengan pembagian peran yang jelas:

- **Komunitas = wadahnya** — *siapa*: orang, keanggotaan (Kontributor/KMT-),
  identitas (SSO), profil, rasa memiliki.
- **Forum = ruang percakapannya** — *apa yang mereka lakukan*: diskusi
  (kategori, topik, balasan, moderasi).

Menyatukan keduanya = menjadikan **satu "Rumah Komunitas"**: aplikasi
Komunitas Srikandi Buana yang Forum-nya adalah ruang utama di dalamnya.

### 6.1 Lima lapis penyatuan
| Lapis | Isi penyatuan |
|---|---|
| Identitas | Satu akun (SSO) + satu pintu masuk (KMT-) → otomatis Anggota Komunitas |
| Alamat | Landing `/forum` + aplikasi komunitas + (nanti) subdomain `komunitas.<domain>` = satu rumah; `/forum` adalah pintu depannya |
| Data | Satu skema `komunitas`: anggota_komunitas (user_id), kategori, topik, balasan, laporan, notifikasi — tabel `member_community_*` (topik/balasan/laporan moderasi) menjadi sumber migrasi awal |
| Fitur | Forum diskusi = fitur inti; menyatu dengan profil komunitas, agenda, statistik |
| Pengelolaan | Satu panel admin komunitas (moderasi melanjutkan mekanisme laporan yang sudah ada) |

### 6.2 Langkah bertahap
1. **Fase 1 — Fondasi:** skema `komunitas` + jembatan SSO + KMT- memberi peran
   Anggota Komunitas.
2. **Fase 2 — Forum nyata:** CRUD kategori/topik/balasan; `/forum` terhubung
   data asli (menggantikan data contoh).
3. **Fase 3 — Penyatuan modul lama:** migrasi data `member_community_*` ke
   skema komunitas; menu `/app/anggota/komunitas` dialihkan ke aplikasi
   komunitas; panel moderasi.
4. **Fase 4 — Pematangan:** subdomain sendiri, notifikasi, statistik.

### 6.3 Keputusan yang menunggu pemilik proyek
1. Nama final produk gabungan: "Forum Srikandi Buana" / "Komunitas Srikandi
   Buana" / "Rumah Komunitas Srikandi Buana"?
2. Persetujuan migrasi modul lama (`member_community_*`) + pengalihan menu lama.
3. Tingkat pemisahan basis data (Tingkat 1 schema terpisah / Tingkat 2 DB
   terpisah penuh).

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

### 7.4 Peran & kewenangan (rencana pengelolaan)
| Peran | Cara memperoleh | Kewenangan |
|---|---|---|
| Anggota Komunitas | otomatis (Kontributor/KMT-) | membuat topik & balasan, melaporkan konten |
| Moderator | ditunjuk Pengelola | moderasi forum (pin, kunci, pindah, hapus), menangani laporan |
| Pengelola Komunitas | organisasi (sekretariat) | kelola anggota & peran, kategori, pengumuman, agenda, statistik, pengaturan |

Alur moderasi: laporan anggota → antrean (komunitas.laporan) → ditindak →
tercatat. Ritme komunitas: sapaan/pengumuman rutin, agenda bulanan, ringkasan
diskusi. Ukuran kesehatan: anggota aktif, topik per minggu, rasio terjawab,
laporan selesai.

### 7.5 Konsekuensi UI/UX
- **/komunitas (zona wadah)**: siapa kita, agenda kegiatan, pengumuman resmi,
  statistik anggota — visual "portal kegiatan" (kartu agenda, pengumuman).
- **/forum (zona percakapan)**: feed diskusi per kategori/thread — visual
  "percakapan" (sudah berjalan).
- Jangan ada dua menu berisi sama; setiap konten punya satu tempat wajar.
- Modul lama `/app/anggota/komunitas` (Fase 3) akan menyatu ke zona ini.
