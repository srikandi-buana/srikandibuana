# Instalasi bersih — akun GitHub, Neon, dan Vercel baru

Paket ini menyiapkan instalasi baru tanpa akun/data/database deployment lama. **Wajib memakai database Neon benar-benar kosong**. Tidak ada migrasi otomatis saat build/deploy. Semua credential dibuat milik Anda sendiri; jangan kirim ke chat.

## 1. Buat project Neon baru

1. Di akun Neon baru, buat project/database kosong. Pilih region dekat pengguna, misalnya Singapore bila tersedia.
2. Pada **Connect**, catat **hostname** (contoh `ep-nama-acak.ap-southeast-1.aws.neon.tech`) dan **nama database** (biasanya `neondb`). Host non-pooler dapat dipakai. Jangan salin connection string owner ke Vercel.
3. Jangan membuat tabel contoh, import data, role `v9_app`, atau menjalankan migrasi lain terlebih dahulu. Installer menolak schema `v9`, tabel/view pada `public`, atau role `v9_app` yang sudah ada. Ini sengaja bukan alat upgrade/reset.

## 2. Siapkan installer dan env di komputer

Install Node.js **22 atau 24 LTS**, ekstrak ZIP, buka folder `Srikandi-Buana` di VS Code:

```sh
npm ci
```

Salin `install.sample` menjadi **`.env.install.local`** menggunakan VS Code. Isi:

```dotenv
V9_INSTALL_HOST=ep-host-anda.ap-southeast-1.aws.neon.tech
V9_INSTALL_DATABASE=neondb
V9_INSTALL_ORIGIN=
```

Hostname di atas hanya contoh, ganti dengan host Neon milik Anda. Jangan isi protokol/password/path. Origin boleh kosong jika domain Vercel belum diketahui.

```sh
npm run install:prepare
```

Perintah ini **offline**. Menghasilkan:

- **`.install/neon-fresh.sql`**: SQL satu kali untuk database kosong, berisi password runtime acak.
- **`.env.local`**: URL database **role runtime `v9_app`** dengan password yang sama, pepper dan cron secret acak.

**Jangan jalankan `local:setup` terlebih dahulu untuk alur instalasi baru.** Installer tidak menimpa `.env.local`/SQL yang sudah ada. Tidak ada owner password yang diminta/disimpan. Kedua file hasil berisi secret; jangan unggah ke GitHub, Vercel source, atau chat.

## 3. Terapkan database sekali di Neon

1. Buka **Neon SQL Editor** pada project/branch/database BARU yang sesuai host langkah 2.
2. Gunakan role owner/admin Neon untuk menjalankan SQL; jangan memakai `v9_app`.
3. Buka `.install/neon-fresh.sql` di VS Code, salin **seluruh isinya**, tempel ke SQL Editor, lalu Run.
4. Tunggu sukses. Statement membangun seluruh **51 file migrasi**, termasuk nomor 0031 dan 0032 yang masing-masing memiliki dua file, serta seluruh fitur sampai 0049.

Installer satu statement transaksi: bila ada langkah gagal, role dan seluruh schema ikut dibatalkan. Tidak menjatuhkan tabel/schema atau mengimpor pengguna lama. Role runtime tidak boleh membuat schema/tabel, mengubah ledger migrasi, atau menghapus/mengubah audit; hak CRUD operasional tetap diperlukan aplikasi. Tidak memasang bypass login atau akun demo.

Jangan menjalankan installer ulang pada DB yang sudah sukses. Jika pesan `RUNTIME_ROLE_ALREADY_EXISTS`, gunakan database/project yang benar-benar bersih atau minta pengelola meninjau role tersebut; jangan menghapus role/data secara coba-coba. Jika konfigurasi host/database salah, jangan lanjut bootstrap sebelum diperbaiki.

## 4. Buat admin pertama

Di `.env.local`, isi variabel ini. Gunakan password unik minimal 12 karakter. Bungkus password dengan tanda kutip jika mengandung `#` atau spasi:

```dotenv
V9_BOOTSTRAP_NAME="Nama Administrator"
V9_BOOTSTRAP_EMAIL=alamat-email-anda@example.com
V9_BOOTSTRAP_PASSWORD="GANTI_PASSWORD_UNIK_ANDA"
V9_BOOTSTRAP_CONFIRM=CREATE_FIRST_ORGANIZATION_ADMIN
```

```sh
npm run install:admin
```

Perintah ini **menulis** satu akun `organization_admin`, role assignment dan audit ke database yang tercantum pada `.env.local`. Sukses ditandai pesan `First organization administrator created.` Bootstrap hanya sekali; tidak dapat dipakai untuk reset akun yang sudah ada. Tidak mengirim email; admin pertama ditandai terverifikasi lewat operasi bootstrap yang disengaja.

**Segera kosongkan/hapus keempat `V9_BOOTSTRAP_*`** dari `.env.local` setelah sukses. Jangan masukkan variabel bootstrap ke Vercel.

Uji lokal:

```sh
npm run local:check
npm run dev
```

Buka `http://localhost:3000/masuk`, login dengan akun yang baru Anda buat. Gunakan `npm run dev` untuk HTTP lokal, bukan `npm run start` yang memasang cookie Secure.

## 5. Upload ke GitHub baru

Buat repository **Private** kosong. GitHub Desktop adalah opsi mudah: add folder, review daftar file, publish ke akun baru. Atau inisialisasi Git dari folder ekstraksi dan push melalui VS Code/GitHub sesuai petunjuk repository baru.

**Jangan unggah file hasil rahasia**: `.env.local`, `.env.install.local`, folder `.install/`, `node_modules/`, `.next/`. `.gitignore` sudah melindunginya saat memakai Git, tetapi upload manual lewat web tetap perlu pemeriksaan. Source yang aman mencakup `env.sample`, `install.sample`, `scripts/`, `src/`, `public/`, `db/`, `package.json`, `package-lock.json`, dan konfigurasi lain. ZIP tidak membawa `.git`, kredensial lama atau koneksi project lama.

## 6. Deploy di Vercel baru

1. Hubungkan akun GitHub baru ke Vercel, **Add New → Project → Import** repository baru.
2. Framework **Next.js**, root folder yang berisi `package.json`, Node **22.x atau 24.x**. Default install/build (`npm ci`/`npm run build`) dapat dipakai. Tidak perlu menjalankan installer lewat build command.
3. Tambahkan env minimal melalui **Settings → Environment Variables**:

| Variabel | Nilai |
|---|---|
| `V9_DATABASE_URL` | Salin nilai URL runtime `v9_app` dari `.env.local`, **bukan URL owner Neon** |
| `V9_HASH_PEPPER` | Salin nilai acak dari `.env.local` |
| `CRON_SECRET` | Salin nilai acak dari `.env.local` (otorisasi endpoint, bukan pengaktif email) |
| `APP_URL` | `https://domain-project-baru.vercel.app` |
| `MEMBER_ACTIVATION_ORIGIN` | Origin HTTPS domain baru yang sama |
| `DOCUMENT_VERIFICATION_ORIGIN` | Origin HTTPS domain baru yang sama |

Origin tanpa path/query. Jika domain belum diketahui, deploy dulu dengan DB/pepper/cron, lalu isi ketiga origin dari domain yang diberikan Vercel dan **Redeploy**. Jangan terbitkan undangan/QR sebelum origin benar. `APP_URL` juga mengatur metadata SEO, robots, dan sitemap agar tidak merujuk situs lama.

Pilih Production untuk instalasi utama. Jika memakai Preview, sebaiknya gunakan branch database Neon terisolasi dan konfigurasi env Preview sendiri; jangan membiarkan pengujian menulis ke data utama tanpa sengaja. **Tidak perlu menyalin `VERCEL_*`, `V9_INSTALL_*`, `V9_BOOTSTRAP_*`, atau kredensial owner.** Identitas Vercel/GitHub lama bukan prasyarat instalasi ini; diagnostik Preview lama hanya aktif di branch lama dan bukan installer.

## 7. Integrasi tambahan

- **Upload file** memerlukan `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` akun Anda. Tanpa ini upload belum berfungsi; Neon bukan penyimpanan binary.
- **Email Gmail** memerlukan `GMAIL_USER`, `GMAIL_APP_PASSWORD` (App Password, bukan password akun biasa), `SMTP_PORT=465`, dan origin HTTPS benar. Pengiriman adalah email sungguhan. Setelah mengisi env, redeploy dan uji secara sengaja melalui Studio Email.
- `vercel.json` menyertakan cron harian 01:00 UTC (08:00 WIB); ketersediaan jadwal tergantung paket Vercel. Secret saja tidak berarti email diaktifkan. Periksa pengaturan dan penerima sebelum mengaktifkan pengiriman.
- Tidak ada transaksi, anggota, atau isi dokumen operasional dummy yang dibuat; database baru bisa menampilkan angka nol. Pengaturan widget/tema memakai default sampai admin menyimpannya.

## 8. Checklist sebelum dipakai sungguhan

- [ ] Build Vercel sukses, domain dan HTTPS benar.
- [ ] Login admin pertama, logout, lalu login ulang berfungsi.
- [ ] Semua workspace yang diizinkan terbuka; tidak ada error tabel hilang.
- [ ] Simpan dan baca ulang pengaturan tema/density/layout; audit tercatat.
- [ ] Uji satu alur anggota, surat, tugas dan domain terkait dengan data uji yang Anda izinkan.
- [ ] Jika dipakai, unggah file Cloudinary dan uji email/tautan aktivasi/QR pada domain baru.
- [ ] Pastikan tidak ada secret dalam repository, log, screenshot, atau source ZIP yang dibagikan.

## Pemulihan konfigurasi

- **Sebelum SQL pernah dijalankan**: pindahkan `.env.local` dan `.install/` ke lokasi cadangan aman, perbaiki `.env.install.local`, lalu generate ulang. Jangan campur SQL hasil generasi A dengan env B karena password berbeda.
- **Setelah SQL sukses**: simpan env hasil yang cocok. Jangan generate ulang atau mengulang instalasi untuk memperbaiki env; perbaiki host/database/origin yang salah saja. Password runtime harus cocok dengan role hasil SQL.
- SQL gagal pada Neon: jangan anggap instalasi selesai. Catat pesan error yang sudah disensor (tanpa secret). Jangan drop schema/role/data lama secara otomatis.

**Bukti pengujian paket:** semua migrasi dari database kosong, rollback langkah terakhir termasuk pembuatan role, penolakan DB existing, hak runtime, SQL bootstrap admin pertama dan penolakan ulang diuji lokal dengan PGlite. Ini bukan klaim telah mengakses akun Neon/Vercel baru Anda atau lulus UAT remote. Konfigurasi akun baru, persetujuan Run SQL, domain, dan secret tetap perlu dilakukan Anda sendiri.
