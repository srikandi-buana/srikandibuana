# Pendaftaran Berjenjang & Jalur Terpisah (Keanggotaan · Komunitas · Mitra)

Status: fitur aktif sejak migrasi `0063_registration_pathways` (jalur terpisah)
dan `0064_community_staged_verification` (formulir berjenjang — MSG-69).

Prinsip inti: **satu mekanisme pendaftaran tidak dipaksakan kepada semua pihak**,
dan **informasi pemisahan jalur hanya untuk sistem** (administrasi terpisah) —
bukan label yang dipajang di UI publik.

Srikandi Buana bukan hanya sistem administrasi keanggotaan, tetapi juga ekosistem
operasional, wadah partisipasi masyarakat, dan pintu masuk kerja sama nasional
maupun internasional. Karena itu pendaftaran dirancang **berjenjang**.

## Terminologi (permintaan pengguna)

Istilah resmi organisasi untuk pendaftar tingkat pertama adalah **Kontributor**
(bukan "komunitas") — copy UI, email, dan S&K memakai "Kontributor" secara
konsisten dan profesional. Nama mekanisme sistem (`v9.community_interests`,
nomor `KMT-`, enum `ALLOWED_PARTICIPATION`) tetap tidak berubah.

## Alur berjenjang (yang dialami pengguna)

1. **Daftar — satu formulir gabungan** (mode Daftar di split page `/masuk`;
   `/gabung` mengarah ke sana): data diri, **kata sandi akun** (langsung aktif
   + sesi masuk), dan
   **persetujuan Syarat & Ketentuan wajib** (`setuju_syarat`, versi consent
   `v1-syarat-ketentuan-2026-12-06`; halaman `/syarat`). Satu pengiriman membuat
   akun (`v9.user_accounts`) **dan** pencatatan komunitas
   (`v9.community_interests`) — data tetap terpisah di sistem.
2. **Verifikasi email — otomatis** — tautan dikirim otomatis ke email pendaftar:
   **48 jam, sekali pakai**, hash SHA-256 disimpan (token mentah tidak dicatat).
   Email & halaman verifikasi menyebut masa berlaku dengan jujur.
3. **Otomatis masuk komunitas** — setelah tautan dikonsumsi di
   `/verifikasi-email/[token]`, pendaftar **tercatat di komunitas**
   (`v9.community_interests`, `email_verified_at`). Penanda jujur: pencatatan
   komunitas **bukan keanggotaan resmi**.
4. **Langkah lanjutan (opsional, tidak memaksa)** — setelah masuk komunitas
   **tidak ada tombol yang didorong**; opsi **Ajukan Keanggotaan Resmi**
   (JoinForm, formal) dan **Daftar Mitra & Pemangku Kepentingan**
   (kelembagaan) tersedia kapan saja lewat kartu **"Langkah lanjutan"** di
   **Akun & profil** (`/app/profil`, tampil saat keanggotaan belum tercatat).
   Pintu per langkah tetap: `/pendaftaran?langkah=daftar|keanggotaan|mitra`.
   Redirect lama `/pendaftaran/{keanggotaan,komunitas,mitra}` → langkah yang sesuai.

Gagal SMTP **tidak menghapus** pencatatan — pesan disesuaikan jujur dan petugas
dapat memverifikasi manual; papan sekretariat menampilkan status verifikasi email
peserta komunitas ("Menunggu verifikasi email" / "Email terverifikasi").

## Mekanisme data terpisah (informasi sistem)

### 1. Keanggotaan Resmi (MGB-)

- **Untuk**: warga yang ingin menjadi anggota organisasi secara formal.
- **Proses**: jalur formal yang mengikuti persyaratan organisasi dan proses
  pengesahan sesuai kewenangan yang berlaku. Verifikasi identitas, persetujuan,
  dan status keanggotaan **hanya berlaku pada mekanisme ini**.
- **Mekanisme**: `JoinForm` → `submitJoinInterest` → `v9.membership_interests`
  (referensi `MGB-YYYY-######`): verifikasi email 48 jam sekali pakai,
  persetujuan pemrosesan data, peninjauan pengurus, lalu pengesahan.
- **Penting**: "pengajuan minat bergabung bukan membuat anggota aktif" — status
  keanggotaan hanya lahir setelah verifikasi + pengesahan.

### 2. Komunitas & Partisipasi (KMT-)

- **Untuk**: masyarakat/individu yang ingin ikut kegiatan, belajar,
  berkontribusi, terlibat komunitas — **titik masuk semua pendaftar**.
- **Proses**: ringan, **tanpa proses pengesahan**; verifikasi email otomatis.
- **Mekanisme**: `CommunityInterestForm` → `submitCommunityInterest` →
  `v9.community_interests` (referensi `KMT-YYYY-######`), kolom verifikasi
  `email_token_hash` / `email_token_expires_at` / `email_verified_at` (0064).
  Area partisipasi: `kegiatan | belajar | kontribusi | relawan | komunitas |
  lainnya`.
- **Batas tegas**: peserta komunitas **tidak otomatis menjadi anggota resmi**.
  Akun (`/gabung`) terpisah dan gratis; akun pun belum menjadikan pemiliknya
  anggota organisasi.

### 3. Mitra & Pemangku Kepentingan (MIT-)

- **Untuk**: NGO, yayasan internasional, perusahaan, kementerian, pemerintah
  daerah, lembaga, maupun pihak pendukung.
- **Proses**: jalur kelembagaan — internasional & pemerintah masuk lewat kanal
  institusionalnya.
- **Mekanisme**: `StakeholderInterestForm` → `submitStakeholderInterest` →
  `v9.stakeholder_interests` (referensi `MIT-YYYY-######`). **Tercatat
  terpisah**: bentuk keterlibatan (`involvement_form`), wilayah kerja
  (`nasional | daerah | internasional`), kewenangan/mandat (`authority_notes`),
  dan komitmen (`commitment_notes`) menjadi kolom tersendiri — tidak digabung ke
  rekam keanggotaan.

## Halaman & pintu masuk

- **Split page `/masuk`** — satu-satunya antarmuka daftar/masuk: kartu
  autentikasi yang sudah ada sejak lama kini memuat **sakelar Masuk | Daftar**.
  Mode Masuk = `LoginForm` (akun), mode Daftar = formulir gabungan
  (`GabungForm` → `submitGabungGabungan`: buat akun + pencatatan komunitas +
  S&K dalam satu alur). Mengikuti fitur-toggle `membershipInterest` (mode
  Daftar disembunyikan bila fitur mati).
- `/gabung` — pintu lama, **mengarahkan** ke `/masuk?mode=daftar` (bukan
  halaman/antarmuka terpisah).
- `/pendaftaran` — halaman **langkah lanjutan** (info + popup `PendaftaranPanel`
  berisi JoinForm Keanggotaan Resmi / StakeholderInterestForm Mitra; pintu
  `?langkah=daftar|keanggotaan|mitra`). Redirect lama
  `/pendaftaran/{keanggotaan,komunitas,mitra}` → langkah yang sesuai.
- `/syarat` — Syarat & Ketentuan (dirujuk checkbox S&K).
- `/verifikasi-email/[token]` — konsumsi token sekali pakai: komunitas
  (otomatis masuk + pilihan langkah lanjutan) atau keanggotaan (jujur: bukan
  anggota aktif).
- **Papan admin**: `/app/sekretariat/pendaftaran` — tiga kolom terpisah +
  status verifikasi email peserta komunitas. Istilah "jalur" boleh muncul di
  sini (area sistem), bukan di UI publik.

## Konsistensi pintu & data (wajib)

- `registration_*`, `appHref`, dan `FieldRegistryRow` tidak boleh diubah nama
  atau tipe bertahapnya.
- Sub-halaman `/pendaftaran/{keanggotaan,komunitas,mitra}` **tidak boleh
  dikembalikan sebagai halaman formulir** — cukup redirect permanen.
- Tautan verifikasi: sekali pakai, 48 jam, hash disimpan; konsumsi dalam satu
  pernyataan UPDATE.
- Pesan harus jujur soal status: komunitas ≠ anggota resmi; verifikasi email
  keanggotaan ≠ anggota aktif; verifikasi email mitra ≠ mandat/status mitra.
