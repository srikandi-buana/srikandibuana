# DP Pass 1 — Audit Lingkungan (D12), Hak Default, Retensi Backup

> V10 · kerja dokumen/audit **read-only** (2026-12). Tanpa perubahan produksi.
> Aturan: nilai rahasia (password/token/connection string) TIDAK dicatat di dokumen ini —
> hanya nama, jenis, dan flag.

## 1. D12 — env Vercel: integrasi Neon vs DB produksi (Supabase)

### Fakta (bukti pengikat)

**Aplikasi membaca 24 nama env** (grep `process.env.*` di `src/`): `V9_DATABASE_URL`,
`V9_DATABASE_SSL`, `V9_HASH_PEPPER`, `APP_URL`, `MEMBER_ACTIVATION_ORIGIN` (via
`memberMailConfiguration`), `DOCUMENT_VERIFICATION_ORIGIN`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `SMTP_PORT`,
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `AI_MODEL`,
`AI_BASE_URL`, `AI_API_KEY`, `VERCEL_URL`, `VERCEL_REGION`, `VERCEL_ENV`, `NODE_ENV` + 5 nama
fallback mail (`SMTP_USER`, `EMAIL_USER`, `SMTP_PASSWORD`, `SMTP_PASS`, `EMAIL_PASS` — tidak
disetel di produksi).

**Kelompok DB aplikasi = `V9_DATABASE_URL` saja** (Supabase `oscfapuuaeddqslahfme`; jalur
`V9_DATABASE_SSL` = default kode). **NOL bacaan kode** ke 20 nama env integrasi Neon:
`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`,
`POSTGRES_URL_NO_SSL`, `POSTGRES_PRISMA_URL`, `POSTGRES_HOST`, `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_DATABASE`, `PGHOST`, `PGHOST_UNPOOLED`, `PGUSER`, `PGPASSWORD`,
`PGDATABASE`, `NEON_PROJECT_ID`, `NEON_AUTH_BASE_URL`, `NEON_REALTIME_URL`,
`NEON_REALTIME_SECRET`, `VITE_NEON_AUTH_URL`.

**Inventaris Vercel** (nama + jenis saja): var manual = `APP_URL`, `MEMBER_ACTIVATION_ORIGIN`,
`DOCUMENT_VERIFICATION_ORIGIN`, `CRON_SECRET`, `V9_HASH_PEPPER`, `V9_DATABASE_URL` (encrypted);
`VAPID_PRIVATE_KEY` (encrypted); `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `GMAIL_USER`, `SMTP_PORT`
(plain); `GMAIL_APP_PASSWORD` ×3 target (sensitive — nilai tidak terbaca via API, **tidak dapat
disimpulkan terisi/kosong**; keberhasilan kirim email = bukti terpisah). Var integrasi Neon
(≈20 nama di atas) = injeksi otomatis integrasi Vercel↔Neon (`contentHint
integration-store-secret`).

### Temuan

1. **20 var Neon = dead weight** untuk aplikasi ini (dibuktikan grep — nol referensi).
2. **Flag `readable-secret` Vercel** pada `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `V9_HASH_PEPPER`:
   tipe `encrypted` masih terbaca lewat API oleh yang berhak. Rekomendasi: ubah tipe ke
   `sensitive` (nilai tetap; butuh aksi konfigurasi = izin terpisah).
3. `VITE_NEON_AUTH_URL`/`NEON_AUTH_BASE_URL` mengisyaratkan rencana auth-Neon lama — keputusan
   mengikat **"auth V9 TETAP"** berarti keduanya tidak akan dipakai.

### Alternatif (DECISION PENDING — pilih salah satu)

| Opsi | Isi | Kelebihan | Risiko |
|---|---|---|---|
| **A (rekomendasi)** | Lepaskan **integrasi Neon dari project Vercel** (injeksi 20 var berhenti); **project Neon TETAP ADA** sampai dependensi terverifikasi penuh (aturan #6) | Warisan bersih; nol salah-konfigurasi | Kehilangan fitur Vercel↔Neon (preview branch dsb — tidak dipakai app); butuh verifikasi tak ada konsumen lain project Neon |
| B | Biarkan apa adanya | Nol aksi | Warisan membingungkan; salah konfigurasi masa depan |
| C | Dokumentasikan "jangan sentuh" s/d Fase 6 mobile | Menunda keputusan | Beban mental berlanjut |

Eksekusi opsi A = **perubahan konfigurasi produksi → butuh persetujuan eksplisit**.

### Rencana eksekusi Opsi A (disiapkan; menunggu izin)

**Bukti prasyarat (diperkuat DP Pass 1b):** grep seluruh repo (src, scripts, db, next.config,
vercel.json, package.json) — **nol rujukan** ke `POSTGRES_*`, `PGHOST/PGUSER/PGPASSWORD/PGDATABASE`,
`DATABASE_URL`, `NEON_*`, `VITE_*`/`import.meta.env`; semua jalur memakai `V9_*` saja
(`V9_DATABASE_URL`, `V9_MIGRATION_DATABASE_URL` untuk tooling preview). Konsumen var Neon =
nol, termasuk skrip lokal.

**Langkah (API Vercel, saat izin diberikan):**
1. `get_project` (id + team) → `list_env_vars` → identifikasi var milik integrasi
   (filter `contentHint == "integration-store-secret"` / `integrationId oac_3sK3gnG06emjIEVL09jjntDD`).
2. `delete_env_vars_batch` untuk var-var tersebut SAJA (≈20 nama: `DATABASE_URL*`,
   `POSTGRES_*`, `PG*`, `NEON_*`, `VITE_NEON_AUTH_URL`). **Jangan sentuh var manual**
   (APP_URL, *_ORIGIN, CRON_SECRET, V9_*, VAPID_*, GMAIL_*, SMTP_PORT, CLOUDINARY_*, AI_*).
3. Verifikasi pasca: `list_env_vars` (var integrasi hilang; var manual utuh) → smoke produksi
   (`/api/healthz` + `/komunitas` + halaman login) → deploy berikutnya build normal.
4. **Project Neon TIDAK disentuh** (aturan #6 — dependensi dev lokal `check-local.mjs` menyebut
   "Neon development V9"; biarkan sampai audit dependensi terpisah).
5. Catatan jujur: API connector tidak punya "disconnect integration" — **pelepasan link
   integrasi penuh** = dashboard Vercel → Settings → Integrations → Neon → Disconnect
   (aksi user; nilai disimpan di integration store Neon, jadi rollback = reconnect/sync).

**Rollback:** reconnect integrasi Neon di dashboard (re-inject otomatis), atau `create_env_var`
ulang bila perlu (nilai hanya ada di integration store — TIDAK dicatat di mana pun).
**Risiko:** rendah (var terbukti nol dipakai); residual = build berikutnya kehilangan 20 var
mati = nol dampak fungsional.

### Eksekusi Opsi A — DILAKUKAN 2026-12-23 (izin eksplisit via pilihan "Ya")

- **Izin:** user memilih "Ya — eksekusi Opsi A sekarang" (lingkup persis: hapus var Neon mati
  dari project Vercel; project Neon & var manual tak disentuh).
- **Aksi:** `delete_env_vars_batch` pada project `prj_KVLzV6Ed4T1AonW7w2Y6bfA55ImP`
  (team `team_oUvfsgMLisaJRWSeIDCNbqWq`) → **"Deleted 22 environment variables"** —
  22 entri milik integrasi `oac_3sK3gnG06emjIEVL09jjntDD` (kunci: `PGUSER`, `PGPASSWORD`,
  `PGHOST`, `PGHOST_UNPOOLED`, `PGDATABASE`, `POSTGRES_HOST/USER/PASSWORD/DATABASE/URL/
  URL_NON_POOLING/URL_NO_SSL/PRISMA_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`,
  `NEON_PROJECT_ID`, `NEON_AUTH_BASE_URL`, `NEON_REALTIME_URL` ×2 target,
  `NEON_REALTIME_SECRET` ×2 target, `VITE_NEON_AUTH_URL`). Setiap ID diverifikasi sebelum
  kirim: key cocok pola mati + `contentHint integration-store-secret`.
- **Verifikasi pasca:** `list_env_vars` lengkap (`has_next_page: false`) = **14 var manual
  utuh** (`VAPID_SUBJECT/PUBLIC_KEY/PRIVATE_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` ×3
  target, `SMTP_PORT`, `APP_URL`, `DOCUMENT_VERIFICATION_ORIGIN`, `MEMBER_ACTIVATION_ORIGIN`,
  `CRON_SECRET`, `V9_HASH_PEPPER`, `V9_DATABASE_URL`); nol var integrasi tersisa. Smoke
  produksi: `/api/healthz` `ok dbMs=22` · `/komunitas` 200 (Anggota 3). Nilai tidak dicatat.
- **Catatan jujur:** hapus env berlaku untuk **build berikutnya** (deploy berjalan tetap pada
  env lama) — bukti akhir = deploy berikutnya build+jalan normal (jendela alami: merge PR).
  Project Neon **tidak disentuh**. Pembersihan sisa (opsional): disconnect integrasi di
  dashboard Vercel → Settings → Integrations → Neon (aksi user; nilai tetap di integration
  store Neon).
- **Temuan tambahan saat verifikasi:** (a) flag `readable-secret` ada pada **4** var
  (`VAPID_PRIVATE_KEY`, `CRON_SECRET`, `V9_HASH_PEPPER`, **`V9_DATABASE_URL`**) — rekomendasi
  tipe `sensitive`; (b) `CLOUDINARY_*` dan `AI_*` **tidak ada** di daftar env Vercel sama
  sekali → fitur upload/AI bergantung pada fallback kode (register #12/#13 diperbarui).

### Verifikasi deploy pasca-pembersihan (2026-12-23, merge PR #316)

- Deploy `dpl_AzLFNtnDYqtpt5NpHnUa31bcppKN` (commit `4afbcad`) **READY + PROMOTED** (27,3 dtk),
  alias produksi aktif; smoke `ok dbMs=40` + `/komunitas` 200 — **build & jalan normal tanpa
  22 var di daftar env proyek** (klaim "bukti akhir" terpuasai untuk sisi aplikasi).
- **Temuan jujur (koreksi lingkup):** daftar `build.env`/`env` deploy tersebut MASIH memuat
  **nama** var Neon + hook `integrations` berjalan saat deploy, sementara `list_env_vars`
  proyek tetap 14 var manual (var TIDAK kembali ke daftar). Kesimpulan: **integrasi Neon yang
  masih tersambung menyuntik ulang store-nya ke tiap deploy** — penghapusan via API membersihkan
  daftar env proyek, tapi **detach penuh hanya terjadi saat integrasi diputus**.
- **Konsekuensi:** langkah dashboard (Settings → Integrations → Neon → Disconnect) naik dari
  "opsional" menjadi **WAJIB untuk Opsi A penuh** (aksi user — di luar alat API connector).
  Dampak aplikasi tetap nol (var tak dipakai kode — terbukti grep); risiko residual = warisan
  nama var di deploy, bukan fungsional.

## 2. Review hak default (default privileges) — read-only

### Fakta

- `v9` (tabel) → `v9_app = arwd`; `v9` (sekuens) → `v9_app = rU` ✔ (0131 konsisten).
- `arsip_v8_komunitas`/`arsip_v8_pesan` (tabel) → `v9_app = r` SAJA ✔ — hasil REVOKE 0132
  (freeze terbukti di level default ACL).
- Hak efektif: 163/163 tabel `v9` punya SELECT+INSERT `v9_app` ✔. Schema `public` = **0 objek**.
- Default ACL `public`/`storage`/`graphql*` ala bawaan Supabase memberi `anon`/`authenticated`/
  `service_role` hak penuh atas objek **masa depan** — saat ini tanpa objek = risiko teoritis.

### Temuan & rekomendasi

1. Kebijakan repo (sudah berjalan): **tabel aplikasi hanya di `v9`** — jangan pernah membuat tabel
   di `public` (default ACL anon tidak akan tersentuh).
2. Opsional (DECISION PENDING): `REVOKE` default privileges `public` untuk `anon`/`authenticated`
   — mencegah kejutan bila suatu saat ada objek di `public`; menyentuh konfigurasi bawaan
   Supabase, prioritas rendah.
3. EXECUTE fungsi `v9` mengikuti bawaan PostgreSQL (PUBLIC) — cukup untuk pemicu guard;
   tidak ada tindakan.

## 3. Retensi backup in-DB

### Fakta

- `backup_pra_0122` — 30 tabel (snapshot pra-migrasi 0122–0130, dibuat 2026-12 saat deploy).
- `backup_pra_0132` — 28 tabel + `objek` (katalog DDL 200) + `hitungan` — **juga jalur
  rollback migrasi 0132**.
- Backup Dashboard/PITR = butuh paket Pro (DP terpisah).

### Kebijakan usul (DECISION PENDING tanggal eksekusi)

- **`backup_pra_0122`**: retensi minimum **90 hari** sejak pembuatan (2026-12) → boleh ditinjau
  untuk dihapus **paling cepat 2026-03**, dengan syarat: (a) tidak ada permintaan restore,
  (b) ekspor dump dingin bila memungkinkan, (c) **persetujuan eksplisit**.
- **`backup_pra_0132`**: retensi **≥ 180 hari atau sampai PITR/backup Pro aktif** — lebih lama
  karena satu-satunya cadangan DDL pemicu kompat + jalur rollback arsip.
- Penghapusan = tindakan produksi terpisah (aturan #2 "jangan hapus data" → butuh izin yang
  menyebut lingkup).
