# Pendaftaran, Keanggotaan Otomatis & Jalur Terpisah (Anggota · Komunitas · Mitra)

Status: kebijakan final **keanggotaan otomatis dengan No ID** (keputusan pengguna
2026-11-30, migrasi `0071_member_profile_and_auto_membership`), memperbarui
alur `0063_registration_pathways` dan `0064_community_staged_verification`.

Prinsip inti: **satu pendaftaran → terverifikasi email → langsung menjadi
anggota** (individu, tanpa pengajuan/pengesahan) dengan **No ID otomatis
`KWT-YYYY-NNNN`**; **pengajuan hanya untuk institusi/mitra**; **peran pengurus
teknis ditetapkan Admin Organisasi** (Penugasan Peran), bukan lewat pengajuan.

Srikandi Buana bukan hanya sistem administrasi keanggotaan, tetapi juga ekosistem
operasional, wadah partisipasi masyarakat, dan pintu masuk kerja sama nasional
maupun internasional.

## Keputusan pengguna 2026-11-30 (mengikat)

1. **Keanggotaan otomatis (instant-member)** — pendaftar yang email-nya
   terverifikasi **langsung menjadi anggota aktif** dan memperoleh **No ID
   otomatis `KWT-YYYY-NNNN`** (bentuk tetap `KWT-`; nomor digenerate sistem
   per tahun). Individu **TIDAK** melalui pengajuan/pengesahan.
2. **Profil lengkap seperti profil Facebook** — bagian **"Tentang"**: ringkasan
   diri, pendidikan, pengalaman kerja/organisasi, keterampilan, ditambah **foto
   profil** dan **banner hero** (sampul). Istilah "CV" **tidak dipakai di UI** —
   presentasinya mengikuti pola profil lengkap (seperti Facebook).
3. **Pengurus teknis** — peran teknis (koordinator bidang, dll.) ditetapkan
   **Admin Organisasi** melalui **Penugasan Peran**; bukan pengajuan.
4. **Institusi/mitra** — NGO, pemerintah, yayasan, lembaga, atau mitra baru
   tetap melalui **pengajuan** (jalur Mitra & Pemangku Kepentingan).

## Alur pendaftaran (yang dialami pengguna)

1. **Daftar — satu formulir gabungan** (mode Daftar di split page `/masuk`;
   `/gabung` mengarah ke sana): data diri, **kata sandi akun** (langsung aktif),
   dan **persetujuan Syarat & Ketentuan wajib** (`setuju_syarat`, versi consent
   `v1-syarat-ketentuan-2026-12-06`; halaman `/syarat`). Satu pengiriman membuat
   akun (`v9.user_accounts`) **dan** pencatatan komunitas
   (`v9.community_interests`).
2. **Verifikasi email — otomatis** — tautan dikirim otomatis ke email pendaftar:
   **48 jam, sekali pakai**, hash SHA-256 disimpan (token mentah tidak dicatat).
3. **Menjadi anggota + No ID otomatis** — saat tautan dikonsumsi di
   `/verifikasi-email/[token]`, sistem **menerbitkan keanggotaan aktif**
   (`v9.memberships`, status `active`) beserta **No ID `KWT-YYYY-NNNN`**
   (dicatat pada `v9.audit_events` sebagai `membership.auto_activated`; nomor
   unik per tahun di bawah advisory lock). Pendaftar juga tercatat di komunitas
   (forum).
   Konsekuensi akses: dasbor anggota, komunitas, dan forum.
4. **Langkah lanjutan (opsional, tidak memaksa)** — profil & bagian "Tentang"
   dilengkapi di
   **Akun & profil** (`/app/profil`): ringkasan diri, pendidikan, pengalaman,
   keterampilan, **foto profil**, dan **banner hero**. Kartu **"Langkah
   lanjutan"** menawarkan pengajuan kelembagaan bila mewakili lembaga
   (`/pendaftaran?langkah=mitra`) dan mencatat bahwa peran pengurus teknis
   ditetapkan Admin Organisasi.

Gagal SMTP **tidak menghapus** pencatatan — pesan disesuaikan jujur, tombol
"kirim ulang email verifikasi" tersedia (`resendCommunityVerification`), dan
petugas dapat memverifikasi manual; papan sekretariat menampilkan status
verifikasi email peserta komunitas.

## Mekanisme data terpisah (informasi sistem)

### 1. Keanggotaan (KWT- — nomor anggota)

- **Untuk**: setiap pendaftar individu yang email-nya terverifikasi.
- **Proses**: **otomatis** — verifikasi email = menjadi anggota + No ID
  `KWT-YYYY-NNNN`. Tanpa pengajuan, tanpa pengesahan.
- **Mekanisme**: `issueAutoMembership[ByEmail]` (`src/lib/auto-membership.ts`)
  — idempoten (advisory lock per organisasi + `ON CONFLICT DO NOTHING`), status
  `active`, `valid_from` terisi; catatan audit `membership.auto_activated` di
  `v9.audit_events`.
  Migrasi 0071 juga melakukan **backfill**: pendaftar terverifikasi yang belum
  menjadi anggota diberi No ID.
- **Struktur profil (0071)**: `v9.person_profiles` (ringkasan + avatar/banner
  asset), `v9.person_educations`, `v9.person_experiences`, `v9.person_skills` —
  diisi lewat `saveProfileCv`/`saveProfileMedia` di Akun & profil.
- **Peran**: keanggotaan memberi akses anggota; **peran teknis tambahan**
  (pengurus/koordinator) hanya lewat **Penugasan Peran** oleh Admin Organisasi.

### 2. Komunitas & Partisipasi (KMT-)

- **Untuk**: masyarakat/individu yang ingin ikut kegiatan, belajar,
  berkontribusi, terlibat komunitas — **ikut tercatat pada setiap pendaftaran**.
- **Proses**: ringan, **tanpa proses pengesahan**; verifikasi email otomatis.
- **Mekanisme**: `CommunityInterestForm` → `submitCommunityInterest` →
  `v9.community_interests` (referensi `KMT-YYYY-######`), kolom verifikasi
  `email_token_hash` / `email_token_expires_at` / `email_verified_at` (0064).
  Area partisipasi: `kegiatan | belajar | kontribusi | relawan | komunitas |
  lainnya`. Anggota komunitas tercatat pula di `komunitas.anggota_komunitas`
  (forum) dengan nomor `KMT-`.

### 3. Mitra & Pemangku Kepentingan (MIT- — via pengajuan)

- **Untuk**: NGO, yayasan internasional, perusahaan, kementerian, pemerintah
  daerah, lembaga, maupun pihak pendukung — **satu-satunya jalur yang memakai
  pengajuan**.
- **Proses**: jalur kelembagaan — internasional & pemerintah masuk lewat kanal
  institusionalnya.
- **Mekanisme**: `StakeholderInterestForm` → `submitStakeholderInterest` →
  `v9.stakeholder_interests` (referensi `MIT-YYYY-######`). **Tercatat
  terpisah**: bentuk keterlibatan (`involvement_form`), wilayah kerja
  (`nasional | daerah | internasional`), kewenangan/mandat (`authority_notes`),
  dan komitmen (`commitment_notes`) menjadi kolom tersendiri.

### 4. Pengajuan keanggotaan formal (MGB- — jalur lama, institusi/keputusan)

- **Mekanisme tetap ada**: `JoinForm` → `submitJoinInterest` →
  `v9.membership_interests` (referensi `MGB-YYYY-######`) beserta tinjauan
  pengurus — **dipertahankan untuk data yang sudah tercatat dan kebutuhan
  institusi**; **tidak lagi menjadi pintu keanggotaan individu** (UI JoinForm
  ditutup dari alur pendaftaran umum sejak keputusan 2026-11-30).
- Verifikasi email jalur ini jujur: verifikasi **bukan** pengesahan keanggotaan
  (pesan lama dipertahankan untuk data historis).

## Halaman & pintu masuk

- **Split page `/masuk`** — satu-satunya antarmuka daftar/masuk: mode Masuk =
  `LoginForm`, mode Daftar = formulir gabungan (`GabungForm` →
  `submitGabungGabungan`: buat akun + pencatatan komunitas + S&K).
- `/gabung` — pintu lama, **mengarahkan** ke `/masuk?mode=daftar`.
- `/pendaftaran` — halaman **langkah lanjutan** (info + popup `PendaftaranPanel`:
  panel **Keanggotaan otomatis** + formulir Mitra; pintu
  `?langkah=daftar|keanggotaan|mitra`). Redirect lama
  `/pendaftaran/{keanggotaan,komunitas,mitra}` → langkah yang sesuai.
- `/syarat` — Syarat & Ketentuan (dirujuk checkbox S&K).
- `/verifikasi-email/[token]` — konsumsi token sekali pakai: **komunitas** →
  pendaftar **menjadi anggota dengan No ID otomatis**; **keanggotaan (jalur
  lama)** → verifikasi bukan pengesahan (jujur).
- **Akun & profil `/app/profil`** — identitas + bagian **"Tentang"** (profil
  lengkap: ringkasan, pendidikan, pengalaman, keterampilan) + **foto
  profil** + **banner hero** + kartu "Langkah lanjutan" + kirim ulang email
  verifikasi.
- **Papan admin**: `/app/sekretariat/pendaftaran` — tiga kolom terpisah +
  status verifikasi email peserta komunitas. Istilah "jalur" boleh muncul di
  sini (area sistem), bukan di UI publik.

## Kejujuran copy (konsisten di semua salinan)

- Pendaftaran individu: "menjadi anggota Srikandi Buana dengan No ID otomatis".
- Verifikasi email **menjadikan anggota** (individu) — TIDAK ada lagi klaim
  "verifikasi ≠ anggota" untuk jalur pendaftaran umum.
- "No ID anggota" = nomor `KWT-YYYY-NNNN` (istilah UI; mekanisme `member_number`).
- Peran pengurus teknis: "ditetapkan oleh Admin Organisasi melalui Penugasan
  Peran" — bukan pengajuan.
- Institusi/mitra: melalui pengajuan (tidak otomatis).

Pemegang pin: `scripts/verify-registration-pathways-contract.mjs`,
`scripts/test-auto-membership.mjs`.
