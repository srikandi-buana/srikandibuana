# Srikandi Buana — instalasi baru & lokal VS Code

**Akun GitHub + Neon + Vercel baru/kosong? Mulai dari [INSTALL-BARU.md](INSTALL-BARU.md).** Installer baru menyiapkan seluruh 51 file migrasi dan role runtime secara atomik, tanpa database lama. Bagian di bawah adalah cara menjalankan lokal dengan database yang sudah siap.

Aplikasi Next.js 16 / React 19 / TypeScript. Paket ini menjalankan **server aplikasi di komputer Anda**. Database didukung lewat dua transport: **Neon SQL-over-HTTP** (`@neondatabase/serverless`) untuk host `*.neon.tech`, dan **postgres.js over TCP** untuk host PostgreSQL lain seperti Supabase. Ini **bukan paket offline beserta database/data/akun bawaan**. Lihat [docs/DEPLOY-SUPABASE-VERCEL.md](docs/DEPLOY-SUPABASE-VERCEL.md) untuk alur deploy Vercel + Supabase.

## 1. Persiapan

- Install **Node.js 22 atau 24 LTS**, npm, dan Visual Studio Code.
- Ekstrak ZIP (jika memakai paket unduhan), lalu **File → Open Folder** pada folder yang berisi `package.json`.
- Buka **Terminal → New Terminal**. Perintah berikut berlaku di PowerShell Windows, macOS, dan Linux:

```sh
npm ci
npm run local:setup
```

`local:setup` membuat `.env.local` dari `env.sample`, dengan pepper dan cron secret acak. File yang sudah ada **tidak ditimpa**. Tidak menghubungi Vercel/Neon, menjalankan migrasi, membuat akun, atau mengirim email.

## 2. Konfigurasi `.env.local`

Buka `.env.local` langsung di VS Code. Isi `V9_DATABASE_URL` dengan koneksi **database Neon development V9 terisolasi yang sudah siap**. Jangan gunakan Production, database legacy, atau role owner untuk runtime. Jangan kirim isinya lewat chat.

- `V9_DATABASE_URL`: diperlukan untuk data dan login; aplikasi tidak memakai `DATABASE_URL` legacy.
- `V9_HASH_PEPPER`: telah dibuat acak, minimal 32 karakter. Untuk DB development bersama dengan sesi/rate-limit yang sudah ada, gunakan konfigurasi yang konsisten dari pengelola DB; jangan rotasi sembarangan.
- `APP_URL`: default `http://localhost:3000`.
- Cloudinary, Gmail, origin HTTPS, dan cron: opsional sesuai penjelasan `env.sample`.

```sh
npm run local:check
npm run dev
```

Buka **http://localhost:3000**, halaman masuk **http://localhost:3000/masuk**. Next.js otomatis membaca `.env.local`; restart server sesudah mengubah env. Pemeriksaan konfigurasi bersifat **offline**: lolos bukan bukti koneksi/skema/akun sudah benar. URL database sengaja kosong dalam paket; tanpa DB siap, fungsi berbasis data/login belum dapat dipakai penuh.

## 3. Run dan Debug VS Code

Tekan **F5**, pilih **Srikandi Buana: Next.js lokal**. Debugger terminal Node menangani server Next.js; buka browser secara manual pada alamat di atas. Hentikan server sebelumnya agar port 3000 tidak bentrok. Task install/setup/check/typecheck/build tersedia melalui **Terminal → Run Task**.

Tanpa VS Code:

```sh
npm run typecheck
npm run build
npm run start
```

`npm run start` adalah mode production lokal. Untuk login HTTP localhost gunakan `npm run dev`: mode production memasang cookie `Secure` yang memerlukan HTTPS. Jangan set `VERCEL_ENV`/`VERCEL_GIT_COMMIT_REF` untuk menjalankan versi lokal. Build tidak menerapkan migrasi.

## 4. Database dan akun

- Paket ini tidak menyalin data pengguna, password, sesi, kredensial deployment, atau dump Production.
- SQL referensi ada di `db/migrations/`. **Tidak ada migrasi otomatis** saat setup/dev/build. Mempersiapkan DB kosong membutuhkan review urutan migrasi, dependencies, role/grants/RLS, dan verifikasi skema oleh pengelola database; bukan sekadar menempel URL.
- Migrasi remote 0044–0049 yang sebelumnya terblokir **tidak dianggap selesai** oleh paket ini. Fitur yang tabelnya belum ada tetap memerlukan penyelesaian skema pada DB development terkait.
- Gunakan akun development yang sah. Tidak ada akun demo/password universal atau bypass login.
- Untuk **DB development baru yang sudah disiapkan, belum memiliki akun**, tersedia bootstrap admin sekali pakai. Isi empat `V9_BOOTSTRAP_*` di `.env.local`, termasuk konfirmasi `CREATE_FIRST_ORGANIZATION_ADMIN`, lalu jalankan secara sengaja:

```sh
node --env-file=.env.local scripts/bootstrap-v9-admin.mjs
```

Ini **menulis akun dan audit ke DB yang ditunjuk URL**. Pastikan target benar sebelum menjalankan; tidak digunakan untuk reset akun existing. Hapus password dan confirmation dari env setelah selesai. Setup lokal tidak pernah menjalankannya.

## 5. Integrasi opsional dan batas lokal

- **File**: isi tiga variabel Cloudinary development untuk unggah. Kosong bukan penyimpanan file lokal otomatis.
- **Email**: Gmail App Password sungguhan mengirim email sungguhan; jangan isi jika tidak hendak menguji pengiriman. Tidak ada mail sandbox otomatis.
- **Aktivasi/QR**: `MEMBER_ACTIVATION_ORIGIN` dan `DOCUMENT_VERIFICATION_ORIGIN` memerlukan origin **HTTPS development tepercaya**, tanpa path. HTTP localhost ditolak validator saat fitur tersebut dipakai. Jangan membuat tautan uji yang mengarah Production. Jika origin QR tidak diisi, kode saat ini memakai default domain publik; hindari penerbitan QR lokal sampai origin HTTPS diatur.
- **Cron**: Vercel cron tidak berjalan otomatis di komputer. `CRON_SECRET` hanya memberi otorisasi endpoint, bukan scheduler. Jangan memanggil endpoint pengiriman sebelum siap mengirim email nyata.
- **Tes browser**: beberapa suite membutuhkan Chromium/harness lokal; lihat skrip tes terkait. `npm run test:design-theme-save` memakai PGlite lokal, tanpa DB remote.

## Keamanan

`.env.local` diabaikan Git. Jangan commit env rahasia, dump database, `node_modules`, `.next`, atau ZIP distribusi. ZIP lokal berisi secret acak khusus salinan tersebut: jangan jadikan konfigurasi Production. Jika mengunduh ZIP yang sudah menyertakan `.env.local`, setup akan mempertahankannya; untuk salinan development terisolasi lain, buat env baru sebelum digunakan.


## 6. Status rehabilitasi Preview V9.2 (30 November 2026)

Status operasional cabang `arena/63969216-srikandi-buana`: **BLOCKED — jangan dipromosikan ke Production** sampai perbedaan skema/migrasi dan UAT administrator diselesaikan.

- Preview memiliki konfigurasi Gmail untuk pengiriman dan origin HTTPS aktivasi yang dibatasi pada cabang ini. Konfigurasi ada bukan bukti SMTP berhasil menerima pesan atau pesan masuk Inbox.
- Database Preview masih memiliki akun QA `qa-admin@srikandibuana.test` dengan status aktif dan penugasan `organization_admin`. Jalur kompatibilitas legacy diaktifkan; kata sandi tidak diperiksa atau diubah dalam audit ini.
- `kwt.srikandibuana@gmail.com` belum terdaftar pada database Preview yang diperiksa. Jangan membuat akun admin melalui bootstrap pertama, karena database sudah berisi akun.
- **PENTING: migration ledger Neon Preview tidak cocok dengan nama berkas migration pada branch.** Ledger mencatat 0044 tenant RLS, 0045 tenant scope, 0046 finance reversal, 0047 business stock lifecycle, 0048 inventory idempotency, dan 0049 default privilege hardening. Berkas branch pada nomor yang sama berbeda. Jangan menjalankan batch 0044–0049 atau migration onboarding sampai pemetaan checksum, baseline, dan rencana rekonsiliasi disetujui.
- Runtime database role tidak memiliki hak DDL. Jangan menaikkan hak role runtime sebagai jalan pintas. Diperlukan operator database berwenang untuk menyelesaikan rekonsiliasi skema dengan credential migrasi terpisah dan terbatas pada Preview.
- Catatan rinci dan gerbang UAT: `docs/ADMIN-ONBOARDING-PREVIEW-UAT.md`.

**Definisi selesai:** migrasi cocok dan tervalidasi pada Neon Preview terisolasi; alur provisioning admin terotorisasi dan diaudit tersedia; email aktivasi teruji; akun Gmail target berhasil aktivasi dan login; QA lama tetap berfungsi; build/deployment Preview READY; seluruh bukti UAT tercatat. Sampai itu terjadi, status BLOCKED tetap berlaku.
