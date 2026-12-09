# Arsitektur Pengalaman Pengguna Srikandi Buana

Spesifikasi UI/UX dan struktur data ruang pribadi pengguna. Dokumen ini adalah
acuan tunggal untuk seluruh pengembangan halaman Profil, Pengaturan, Aktivitas,
dan Riwayat. Disusun dari audit struktur Akun & Preferensi (Desember 2026) dan
ditetapkan sebagai spesifikasi resmi.

## 1. Prinsip utama

**Satu pusat pengaturan untuk seluruh input, profil sebagai halaman publikasi
data, dan aktivitas sebagai pusat riwayat interaksi.**

- Satu akun, satu profil.
- Satu pusat pengaturan (`/app/pengaturan`) untuk SEMUA formulir dan preferensi.
- Satu sumber data — halaman tidak menyalin data, hanya berbeda cara tampil.
- Aktivitas sosial dan administrasi terpisah.
- Hak akses berdasarkan peran dan status yang sebenarnya.
- **Input tidak dicampur dengan output** — halaman profil tidak memuat formulir.

Arsitektur ini bukan sekadar perubahan tampilan: ini pemisahan tanggung jawab
antar halaman dan antar modul. Srikandi Buana bukan sekadar media sosial dan
bukan hanya aplikasi administrasi KWT — ia ekosistem organisasi dan komunitas
dengan lapisan sosial, operasional, serta kelembagaan yang saling terhubung
tetapi tidak tercampur.

## 2. Empat ruang pengguna

| Ruang | Tanggung jawab | Sifat |
| --- | --- | --- |
| **01. PROFIL** | Identitas dan informasi pengguna yang ditampilkan kepada orang lain | Output |
| **02. PENGATURAN** | Satu-satunya pusat untuk mengisi, mengubah, dan mengendalikan data serta preferensi | Input |
| **03. AKTIVITAS** | Pusat aktivitas sosial dan kontribusi pengguna | Interaksi |
| **04. RIWAYAT** | Catatan kronologis kegiatan dan perubahan yang dapat ditelusuri | Arsip |

Keempat ruang tidak boleh saling menggantikan. Contoh alur status: formulir
penulisan ada di Beranda/Aktivitas → status tampil di Profil → catatan
penerbitan masuk Aktivitas → perubahan/penghapusan tercatat di log audit.

## 3. Struktur halaman

### 3.1 PROFIL (`/app/profil`) — halaman hasil/output

Profil adalah identitas digital pengguna, bukan formulir administrasi.

| Urutan | Komponen | Fungsi |
| --- | --- | --- |
| 1 | Cover profil | Banner identitas |
| 2 | Foto dan nama | Identitas pengguna |
| 3 | Bio | Ringkasan diri |
| 4 | Status akun | Peserta Komunitas / Anggota Resmi / Mitra sesuai status nyata |
| 5 | Statistik sosial | Postingan, pengikut, mengikuti (bertumbuh bersama modul sosial) |
| 6 | Informasi diri | Pendidikan, pengalaman, keahlian (baca-saja) |
| 7 | Aktivitas publik | Status dan postingan |
| 8 | Komunitas | Komunitas yang diikuti |

Navigasi internal profil: **Postingan · Tentang · Komunitas · Media**.

Tombol utama: **Edit profil → menuju Pengaturan** (bukan membuka formulir di
tempat), Bagikan profil, Ikuti/Berhenti mengikuti (Tahap 4), Pesan sesuai izin
privasi (Tahap 5).

**Privasi:** email, nomor telepon, kata sandi, dan preferensi notifikasi TIDAK
ditampilkan pada profil. Data privat hanya tampil untuk pemilik akun pada
halaman Pengaturan.

### 3.2 PENGATURAN (`/app/pengaturan`) — satu halaman untuk semua formulir

Satu URL dengan navigasi bagian internal (kiri) dan formulir (kanan). Pada
layar ponsel navigasi menjadi deretan chip/daftar bagian.

| Bagian | Input dan pengaturan | Status |
| --- | --- | --- |
| 01. Profil pribadi | Nama tampilan, foto, banner, bio, domisili (alamat lengkap), minat | ✅ rilis ini |
| 02. Pendidikan | Riwayat pendidikan | ✅ rilis ini (bagian "Tentang") |
| 03. Pengalaman | Pekerjaan, organisasi, relawan | ✅ rilis ini (bagian "Tentang") |
| 04. Keahlian | Keterampilan dan kompetensi | ✅ rilis ini (bagian "Tentang") |
| 05. Akun | Email, identitas akun, No ID (baca-saja) | ✅ rilis ini |
| 06. Keamanan | Kata sandi, sesi login, perangkat | ✅ rilis ini (kata sandi) |
| 07. Privasi | Visibilitas profil, siapa yang dapat melihat aktivitas | Tahap 2 |
| 08. Sosial | Siapa yang dapat mengikuti, mengirim pesan, berinteraksi | Tahap 4 |
| 09. Notifikasi | Notifikasi aplikasi, email, preferensi aktivitas | ✅ rilis ini (email) |
| 10. Komunikasi | Preferensi pesan dan pemberitahuan komunitas | Tahap 5 |

Mekanisme penyimpanan: setiap bagian punya tombol Simpan sendiri; perubahan
yang belum disimpan diberi indikator; konfirmasi setelah tersimpan; formulir
tidak mengubah tampilan profil sebelum penyimpanan berhasil; foto/banner
memiliki pratinjau; keamanan memerlukan validasi tersendiri.

### 3.3 AKTIVITAS (`/app/aktivitas`) — pusat interaksi

| Modul | Fungsi | Status |
| --- | --- | --- |
| Buat status | Menerbitkan status (teks, foto, video, lampiran, mention, hashtag, audiens) | Tahap 4 |
| Postingan saya | Daftar semua postingan | ✅ ringkas (forum) |
| Komentar | Komentar yang dibuat dan diterima | ✅ ringkas (forum) |
| Suka / apresiasi | Aktivitas apresiasi | ✅ ringkas (forum) |
| Pengikut / Mengikuti | Hubungan sosial follow-unfollow, blokir, laporkan | Tahap 4 |
| Pesan | Percakapan pribadi dan komunitas | Tahap 5 |
| Interaksi | Aktivitas sosial terbaru dengan kategori, filter, dan urutan waktu | ✅ bertumbuh |

Jangan menjadikan semua aktivitas sosial sebagai satu daftar tak terstruktur —
gunakan kategori, filter, dan pengurutan waktu.

### 3.4 RIWAYAT (`/app/riwayat`) — arsip dan rekam jejak

Aktivitas menjawab *“apa yang sedang dilakukan?”*; Riwayat menjawab *“apa saja
yang pernah dilakukan dan bagaimana rekam jejaknya?”*

| Kategori | Isi | Status |
| --- | --- | --- |
| Riwayat organisasi | Keikutsertaan dalam organisasi dan komunitas | ✅ rilis ini |
| Riwayat agenda | Agenda yang diikuti | ✅ rilis ini |
| Riwayat kehadiran | Catatan kehadiran | ✅ rilis ini |
| Riwayat penugasan | Tugas dan penyelesaiannya | ✅ rilis ini |
| Riwayat kontribusi | Kontribusi dan kegiatan sosial | ✅ rilis ini |
| Riwayat sosial | Postingan, interaksi, dan aktivitas terdahulu | Tahap 4 |
| Riwayat akun | Perubahan data dan keamanan akun | ✅ rilis ini |

Batasan penting: riwayat administratif TIDAK dapat dimanipulasi pengguna
(dihapus/diedit seperti postingan). Data kehadiran, persetujuan, penugasan, dan
pengesahan bersumber dari transaksi organisasi yang sah. Riwayat akun yang
sensitif hanya untuk pemilik akun dan pihak berwenang.

## 4. Navigasi global

Menu disusun untuk seluruh pengguna aplikasi, menyesuaikan peran dan izin —
bukan berdasarkan halaman yang sedang dibuka. Kerangka navigasi tunggal;
fitur organisasi (persetujuan, jurnal, dsb.) muncul berdasarkan kewenangan.

| Grup | Menu | Tujuan |
| --- | --- | --- |
| **Jelajahi** | Beranda | `/app` |
| | Peta bidang | `/app/bidang` |
| | Pencarian | `/app/cari` |
| **Sosial & Komunitas** | Komunitas | `/app/anggota/komunitas` |
| | Forum | `/forum` |
| | Pengikut & Mengikuti | Tahap 4 |
| | Pesan | Tahap 5 |
| **Ruang Pribadi** | Profil Saya *(output)* | `/app/profil` |
| | Aktivitas | `/app/aktivitas` |
| | Riwayat | `/app/riwayat` |
| | Agenda & Kehadiran | `/app/anggota/agenda` |
| | Penugasan | `/app/anggota/tugas` |
| | Kontribusi | `/app/anggota/kontribusi` |
| **Preferensi** | Pengaturan *(input)* | `/app/pengaturan` |
| | Notifikasi | `/app/notifikasi` |

Profil, Aktivitas, Riwayat, dan Pengaturan adalah ruang dasar setiap pengguna.
**Portal Anggota bukan syarat untuk menggunakan fitur komunitas** (Tahap 5
memindahkan forum/komunitas keluar dari ketergantungan portal anggota).

## 5. Struktur URL

| URL | Tanggung jawab |
| --- | --- |
| `/app/beranda` (=`/app`) | Beranda aplikasi |
| `/app/profil` | Profil pengguna (kanonik, output) |
| `/app/pengaturan` | Seluruh formulir dan preferensi (kanonik, input) |
| `/app/aktivitas` | Aktivitas dan interaksi |
| `/app/riwayat` | Rekam jejak dan arsip |
| `/app/notifikasi` | Pemberitahuan |
| `/app/anggota/*` | Modul operasional Portal Anggota (agenda, tugas, kontribusi, direktori) |

Kebijakan kompatibilitas: `/app/anggota/profil` diarahkan (redirect) ke
`/app/profil` — TIDAK membangun halaman profil kedua. Profil antar-anggota
tetap di `/app/anggota/profil/[personId]` (baca-saja, dari Direktori).

## 6. Alur data

```
PENGATURAN (input) → validasi & penyimpanan server → DATABASE
DATABASE → pengambilan sesuai hak akses → PROFIL / PREFERENSI (output)
```

Untuk aktivitas sosial (Tahap 4):

```
BERANDA / FORM STATUS → penerbitan (validasi, audiens, penyimpanan)
  → Beranda (feed) · Profil (postingan) · Aktivitas (interaksi) · Riwayat (rekam jejak)
```

Jangan membuat empat salinan data untuk empat halaman — satu sumber data
dengan aturan tampilan yang berbeda.

## 7. Identitas dan privasi

- **Identitas resmi KWT (kartu + nomor anggota) hanya untuk pengguna dengan
  status keanggotaan resmi.** Peserta Komunitas dan calon anggota tidak
  diberi identitas KWT.
- Perbedaan status harus nyata: **Peserta Komunitas · Anggota Resmi (KWT-YYYY-NNNN)
  · Mitra/Institusi (MIT-YYYY-NNNN)**.
- Pengaturan visibilitas per kategori informasi (Tahap 2): mis. pendidikan
  terlihat oleh komunitas, email hanya untuk pemilik akun.
- Kontak (email/telepon) tidak pernah ditampilkan antar-anggota.
- Jangan membangun fitur sosial hanya dari sisi tampilan: follow, komentar,
  pesan, dan notifikasi memerlukan relasi data, kontrol akses, serta mekanisme
  penyimpanan yang benar.

## 8. Tahapan pengerjaan

| Tahap | Isi | Status |
| --- | --- | --- |
| 1. Konsolidasi struktur | Satu halaman profil, satu pusat pengaturan, navigasi konsisten, redirect alamat lama | ✅ rilis ini |
| 2. Fondasi data pengguna | Pemisahan Account, Profile, Membership, Community Participation, Preferences, Privacy, Activity Log | △ sebagian (privasi menyusul) |
| 3. Profil dan pengaturan | Seluruh formulir, validasi, penyimpanan, hak akses, tampilan hasil | ✅ rilis ini |
| 4. Aktivitas sosial | Postingan, komentar, suka, follow, feed, notifikasi interaksi | ⬜ |
| 5. Pesan dan komunitas | Percakapan pribadi, hubungan sosial, komunitas terbuka | ⬜ |
| 6. Riwayat dan audit | Perluasan arsip sosial + audit | △ sebagian |
| 7. Pengujian menyeluruh | Alur input-output, hak akses, privasi, konsistensi data, responsif | berkelanjutan |

Jangan membangun seluruh fitur sosial sekaligus — fondasi yang tidak
konsisten lebih berbahaya daripada fitur yang tertunda.
