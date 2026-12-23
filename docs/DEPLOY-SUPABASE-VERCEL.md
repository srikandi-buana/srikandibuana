# Deploy Vercel + Supabase

Catatan penerapan V9 pada Vercel dengan database Supabase (disusun 2026-11-30).
Skema dan role mengikuti alur `INSTALL-BARU.md` apa adanya; hanya transport
database dan host yang berbeda.

## Perbedaan dibanding alur Neon

- `src/lib/db.ts` memilih transport otomatis: host `*.neon.tech` memakai Neon
  SQL-over-HTTP; host lain (mis. `db.<ref>.supabase.co`) memakai postgres.js
  over TCP dengan `prepare: false` (aman untuk transaction pooler).
- `scripts/prepare-fresh-install.mjs` tetap menolak host non-Neon. Untuk
  Supabase, generator `freshInstallSql()` dari `scripts/fresh-install-schema.mjs`
  dipanggil langsung (lihat langkah 2) — output SQL-nya identik.
- `scripts/bootstrap-v9-admin.mjs` (`npm run install:admin`) mendukung kedua
  transport.

## Langkah

1. **Projek Supabase kosong** (region dekat pengguna, mis. `ap-southeast-1`).
   Pastikan schema `v9` belum ada, schema `public` belum berisi tabel/view,
   dan role `v9_app` belum ada — installer menolak kondisi selain kosong.
2. **Buat SQL instalasi sekali pakai** (di komputer yang punya repo):

   ```sh
   node -e "import('./scripts/fresh-install-schema.mjs').then(m => {
     const { randomBytes } = require('node:crypto');
     const password = randomBytes(32).toString('hex');
     require('node:fs').writeFileSync('.install/neon-fresh.sql', m.freshInstallSql(password), { mode: 0o600 });
     console.log('password runtime tertanam di .install/neon-fresh.sql');
   })"
   ```

   Simpan password tersebut untuk `V9_DATABASE_URL` (role `v9_app`). File SQL
   berisi secret — jangan di-commit/dikirim.
3. **Jalankan seluruh isi SQL** tersebut sekali sebagai `postgres` (SQL Editor
   Supabase atau API query). Satu transaksi; gagal = batal total.
4. **Vercel**: buat project Next.js dari repo ini, lalu set env untuk
   production/preview:

   | Variabel | Nilai |
   | --- | --- |
   | `V9_DATABASE_URL` | `postgresql://v9_app.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require` |
   | `V9_HASH_PEPPER` | acak minimal 32 karakter |
   | `CRON_SECRET` | acak (otorisasi `/api/cron/activity-email`) |
   | `APP_URL` | `https://<domain-produksi>` |
   | `MEMBER_ACTIVATION_ORIGIN` | origin HTTPS produksi |
   | `DOCUMENT_VERIFICATION_ORIGIN` | origin HTTPS produksi |

   Cloudinary dan Gmail opsional (kosong = fitur terkait nonaktif).
5. **Admin pertama** (hanya untuk database benar-benar baru):

   ```sh
   npm run install:admin
   ```

   dengan `V9_BOOTSTRAP_*` terisi di `.env.local` (lihat `INSTALL-BARU.md`).

## Catatan operasional

- **Gunakan connection pooler Supabase** (`aws-0-<region>.pooler.supabase.com`),
  bukan host direct `db.<ref>.supabase.co`. Pada project baru, endpoint direct
  hanya punya catatan DNS IPv6 dan tidak dapat dijangkau dari jaringan Vercel
  (`ENETUNREACH`). Host pooler ber-IPv4 dan mendukung keduanya.
- Format username pooler: `<role>.<project_ref>` (contoh `v9_app.oscfapuuaeddqslahfme`);
  tanpa suffix `.ref`, Supavisor menolak dengan `ENOIDENTIFIER`.
- **Gunakan port 5432 (session mode)**, bukan 6543 (transaction pooling).
  Transaction pooling menangani query tunggal dengan baik, tetapi koneksi yang
  mengirim beberapa query concurrently (pola render Next.js dengan postgres.js)
  dapat menggantung tanpa balasan. Session mode memberi semantik sesi penuh dan
  aman untuk pola query aplikasi ini.
- Supabase free plan menjeda project setelah tidak aktif; matikan "Pause
  on inactivity" atau jalankan query berkala bila site harus selalu hidup.
- `vercel.json` memasang cron harian `/api/cron/activity-email` (01:00 UTC)
  yang memakai `CRON_SECRET`.

## Aturan GRANT untuk peran `v9_app` (ditemukan saat deploy produksi 2026-12)

PostgreSQL **mencatat `GRANT ... TO v9_app` sebagai NO-OP ketika dieksekusi oleh `v9_app` sendiri** (owner objek sudah memegang hak implisit). Jika migrasi berisi GRANT yang menunjuk `v9_app` dan dijalankan lewat `V9_DATABASE_URL` (= `v9_app`), hak eksplisit tidak pernah tercatat — dan lenyap begitu kepemilikan objek berpindah. Akibat nyata: halaman yang membaca tabel v9 baru (mis. `/komunitas`) 500 karena `permission denied`.

**Aturan:** pernyataan `GRANT` yang menunjuk `v9_app` WAJIB dieksekusi oleh peran selain `v9_app` (mis. `postgres` via SQL editor/Supabase Dashboard, atau `supabase.create_migration`). Contoh koreksi historis: `db/migrations/0131_fix_v9_app_grants_compat.sql`.
