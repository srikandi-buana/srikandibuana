# Chat Pribadi & Pesan V9.2 — Dokumen Rancangan (sebelum coding)

Tanggal: 2026-12-10 · Modul: **PESAN / CHAT** (`/app/pesan`) · Bagian dari ekosistem V9.2 (bukan aplikasi terpisah).

---

## 1. Laporan audit fitur yang sudah tersedia

| Sub-sistem | Kondisi aktual di repo | Dampak ke Chat |
|---|---|---|
| Identitas | `v9.user_accounts` + `v9.people` + `v9.sessions` (cookie `sb_v9_session`), `AppIdentity` di `lib/identity.ts` / `lib/session.ts` (`requireIdentity`, `getIdentity`, `can`) | Dipakai langsung — **tidak ada sistem identitas kedua** |
| Permission | `can(identity, "…")` + `app-access.ts` (nav visibility). Izin efektif dari `role_assignments` | Chat = hak dasar sesi aktif; operasi spesifik ditegakkan per-endpoint (peserta, blokir, admin grup) |
| Foto profil | `v9.person_profiles.avatar_asset_id` → `lib/foto-orang.ts` (MSG-138) | Avatar percakapan & grup memakai sumber yang sama |
| Berkas | `v9.file_assets` (Cloudinary + fallback `v9.file_blobs`, maks 3 MB, sha256, scope self/field/organization) + `/api/files/[id]` (unduh ber-otorisasi) | Lampiran chat memakai layanan ini (category `chat`); **otorisasi unduh diperluas** untuk peserta percakapan |
| Ikuti / sosial | `komunitas.ikuti_pengguna` (0077), `komunitas.favorit_profil` + `komunitas.laporan_akun` (0078) | "Sudah diikuti" = sinyal kepercayaan permintaan pesan; "Laporkan" memakai `laporan_akun` |
| Notifikasi | Bell topbar (AppShell, `notices` saat ini `[]`) + halaman `/app/notifikasi` (pusat pintasan) | Notifikasi pesan ditambahkan ke bell + halaman (diderivasi langsung dari data — anti duplikat) |
| Email | Outbox `v9.activity_email_outbox` + cron `/api/cron/activity-email` (harian 01:00) | Ringkasan email pesan **batching harian** lewat antrean `pesan.email_ringkasan` (tanpa isi pesan sensitif) |
| Navigasi | `config/launcher-nav.ts` (grup **Sosial & Komunitas**) + `CoreShell`/`AppShell` | Item **Pesan** ditambahkan di grup Sosial & Komunitas + ikon topbar ber-badge |
| Pengaturan | `/app/pengaturan` bagian 07–10; bagian 08 & 09 saat ini *Notice* "menunggu backend preferensi" | Backend preferensi pesan dibuat; bagian 08/09/10 diisi kontrol **ber-efek nyata** |
| Aktivitas/Riwayat | `lib/member-aktivitas.ts`, `lib/member-riwayat.ts` | Hanya **metadata** peristiwa (ditambahkan/keluar grup) — isi percakapan tidak pernah masuk |
| Real-time | Hosting Vercel (serverless), DB **Neon Postgres** (`@neondatabase/serverless`), **tanpa** WebSocket server / Supabase Realtime terpasang (env `NEON_REALTIME_*` ada tetapi tidak dipakai aplikasi) | Strategi: **polling adaptif** (interval wajar, jeda saat tab tersembunyi, sinkronisasi kursor) + optimistik UI. **Tidak mengklaim WebSocket** |
| Tes | 29 `verify-*.mjs`, harness runtime PGlite (`scripts/lib/local-app-db.mjs`, cookie `sb_v9_session`), `test:direktori`, `test:form-interactions` | Kontrak baru `verify-pesan-contract.mjs` + runtime `test-pesan.mjs` (alur kirim/terima nyata) |

## 2. Daftar kebutuhan yang BELUM tersedia (jujur)

- **Transport real-time persisten** (WebSocket/SSE terkelola) — tidak tersedia di infra ini → dipakai polling adaptif dengan interval wajar (lihat §4). Bukan klaim real-time penuh.
- **Push notification** (FCM/APNs) — infra tidak tersedia → tidak ditampilkan.
- **Voice message** — perekaman + penyimpanan audio tidak tersedia → **tidak dibuat** (sesuai arahan).
- **Konversi komunitas → ruang chat** — butuh kebijakan persetujuan; **tidak dibuat otomatis** (sesuai arahan).
- **End-to-end encryption** — tidak diimplementasikan & **tidak diklaim**. Keamanan = otorisasi akses + TLS + privasi aplikasi.
- **Status "diterima perangkat"** — tanpa infra push/ACK perangkat, status akurat hanya **Mengirim → Terkirim → Dibaca** (dan **Gagal**). "Diterima" disamakan dengan terkirim ke server secara eksplisit, bukan dibaca.

## 3. Diagram arsitektur Chat

```
┌────────────────────────────  Browser (desktop/tablet/mobile)  ───────────────────────────┐
│ /app/pesan (kotak masuk)         /app/pesan/[id] (ruang chat)        Topbar: ikon Pesan   │
│  ├─ daftar percakapan            ├─ header + status kehadiran        ├─ badge unread      │
│  ├─ tab Semua/Belum/Pribadi/Grup ├─ thread + bubble + lampiran       └─ percakapan terbaru│
│  ├─ kotak Permintaan Pesan       ├─ composer (kirim/emoji/lampiran)                       │
│  └─ pencarian percakapan         └─ indikator mengetik / status ✓✓                        │
└───────────────┬────────────────────────────────┬──────────────────────────────────────────┘
                │ fetch /api/pesan/* (sesi cookie sb_v9_session, CSRF same-origin)
                ▼                                ▼
┌───────────────────────────  Next.js Route Handlers (Vercel)  ────────────────────────────┐
│ /api/pesan            GET kotak masuk · POST buat percakapan (DM anti-duplikat / grup)     │
│ /api/pesan/unread     GET badge global (ringan)                                           │
│ /api/pesan/preferensi GET/PUT preferensi pesan                                            │
│ /api/pesan/permintaan GET daftar permintaan · POST terima/tolak/blokir                    │
│ /api/pesan/[id]       GET riwayat (kursor) · PATCH info grup · DELETE keluar grup          │
│ /api/pesan/[id]/kirim POST pesan (validasi peserta, blokir, rate-limit, lampiran)         │
│ /api/pesan/[id]/baca  POST tanda dibaca (mengikuti preferensi tanda_baca)                 │
│ /api/pesan/[id]/status GET polling: pesan baru sejak kursor + mengetik + hadir + dibaca    │
│ /api/files/[id]       unduh lampiran — pemeriksaan peserta percakapan ditambahkan          │
└───────────────┬────────────────────────────────────────────────────────────────────────────┘
                ▼ (getV9Sql — setiap akses divalidasi: peserta? blokir? izin?)
┌───────────────────────────────  Neon Postgres  ───────────────────────────────────────────┐
│ SCHEMA pesan (BARU, migrasi 0079)        │  skema lama (tidak diubah merusak)              │
│  percakapan · peserta · pesan            │  v9.user_accounts / people / sessions           │
│  pembaca (receipts) · lampiran           │  v9.file_assets / file_blobs (lampiran)         │
│  permintaan · preferensi · blokir        │  komunitas.ikuti_pengguna (sinyal diikuti)      │
│  email_ringkasan (batching harian)       │  komunitas.laporan_akun (laporan pesan)         │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

## 4. Diagram alur pengiriman pesan (Pesan Baru)

```
Pengirim menekan Kirim (Enter)                      Penerima
────────────────────────────────────────────────────────────────────────────
1. UI optimistik: bubble "Mengirim" (+ gagal → coba lagi, teks dipertahankan)
2. POST /api/pesan/[id]/kirim
   ├─ sesi valid? ─── tidak → 401
   ├─ pengirim peserta aktif percakapan? ─── tidak → 403 (anti-IDOR)
   ├─ penerima blokir pengirim / sebaliknya? ─── ya → 403 "tidak dapat mengirim"
   ├─ DM pertama?
   │   ├─ penerima izin_permintaan_pesan = 'tidak_ada' → 403
   │   ├─ = 'diikuti' dan penerima TIDAK mengikuti pengirim → 403
   │   ├─ penerima mengikuti pengirim → percakapan langsung AKTIF
   │   └─ selain itu → status PERMINTAAN (masuk kotak Permintaan Pesan)
   ├─ rate-limit: ≤20 pesan/menit + anti duplikat isi sama 30 dtk
   └─ INSERT pesan + pembaca + lampiran (v9.file_assets) — satu transaksi
3. Status bubble → "Terkirim" ✓✓ (server tersimpan permanen)
4. Penerima (polling adaptif /4 dtk saat tab aktif, jeda saat tersembunyi):
   ├─ GET /api/pesan/[id]/status?setelah=<kursor> → pesan baru (dedup by id)
   ├─ badge unread akurat (COUNT nyata) + suara notifikasi (bila preferensi)
   └─ membuka thread → POST /api/pesan/[id]/baca (bila tanda_baca aktif)
5. Pengirim melihat "Dibaca" ✓✓ (aksen) saat penerima sudah membaca
```

**Aturan polling (jujur, bukan "real-time" penuh)**: interval 4 dtk (ruang chat terbuka, tab terlihat) · 20 dtk (kotak masuk) · 45 dtk (badge topbar) · **berhenti saat `document.hidden`** · langsung sinkron saat `focus` · backoff ×2 saat error (maks 60 dtk) · dedup berdasarkan `id` pesan + kursor `dibuat_pada,id` server-ordered.

## 5. Rancangan database (migrasi `0079_pesan_chat_messaging.sql`)

Skema baru **`pesan`** (terpisah dari `komunitas` — chat tidak dicampur forum). Nama kolom Indonesia, tipe mengikuti standar V9.2 (`uuid`, `timestamptz DEFAULT now()`, CHECK, FK, index, `GRANT … TO v9_app`).

| Tabel | Kolom inti | Keterangan |
|---|---|---|
| `pesan.percakapan` | `id, jenis('pribadi','grup'), judul, foto_asset_id→v9.file_assets, kunci_unik, dibuat_oleh, dibuat_pada, diperbarui_pada, terakhir_pesan_pada` | `kunci_unik` = pasangan uuid terurut untuk DM → **UNIQUE** mencegah DM duplikat; foto grup memakai layanan berkas |
| `pesan.peserta` | `percakapan_id, user_id→v9.user_accounts, peran('anggota','admin'), bergabung_pada, keluar_pada, terakhir_baca_pada, arsip_pada, bisu_pada, aktif_pada, mengetik_pada` | UNIQUE(percakapan,user) · arsip/bisu per-orang ("hapus dari kotak masuk" ≠ hapus riwayat) · `aktif_pada` heartbeat = status hadir nyata · `mengetik_pada` indikator mengetik (±8 dtk) |
| `pesan.pesan` | `id, percakapan_id, pengirim_id, jenis('teks','gambar','dokumen','sistem'), isi(≤4000), balas_ke_id, dibuat_pada, diubah_pada, dihapus_pada, ditarik_pada` | urutan server = (`dibuat_pada`,`id`) · pesan sistem = perubahan anggota grup (riwayat) · edit ≤15 menit · tarik ≤24 jam (kebijakan) |
| `pesan.pembaca` | `pesan_id, user_id, terkirim_pada, dibaca_pada` (PK gabungan) | receipt per pesan; status grup "Dibaca oleh N" dihitung 1 agregat per halaman, bukan per pesan |
| `pesan.lampiran` | `pesan_id, asset_id→v9.file_assets, nama_berkas, mime_type, ukuran` | validasi jenis & ukuran (≤3 MB, gambar/pdf/dokumen umum) di sisi server |
| `pesan.permintaan` | `percakapan_id, pengirim_id, penerima_id, status('menunggu','diterima','ditolak','diblokir'), dibuat_pada, diselesaikan_pada` | 1 permintaan terbuka per percakapan (partial UNIQUE) |
| `pesan.preferensi` | `user_id (PK), izin_permintaan_pesan('semua','diikuti','tidak_ada'), izin_pengikut('semua','tidak_ada'), tampilkan_status_online, tampilkan_terakhir_dilihat, tanda_baca, indikator_mengetik, notifikasi_pesan, notifikasi_grup, notifikasi_permintaan, pratinjau_pesan, suara_notifikasi, email_ringkasan` | SATU sistem preferensi (bagian 08/09/10 Pengaturan) |
| `pesan.blokir` | `pemblokir_id, diblokir_id, dibuat_pada` (PK gabungan) | ditegakkan **server-side** di semua jalur kirim |
| `pesan.email_ringkasan` | `user_id, dedupe_key UNIQUE, state, attempts` | batching email harian (cron existing), tanpa isi pesan sensitif |

**Integritas**: FK + ON DELETE sesuai, CHECK constraint, index kursor (`percakapan_id, dibuat_pada DESC, id DESC`), transaksi per pengiriman, audit tindakan admin grup ke pesan `jenis='sistem'`. Tanpa operasi destruktif; migrasi murni aditif.

## 6. Rancangan permission

| Aksi | Syarat (server-side, setiap request) |
|---|---|
| Buka kotak masuk / ruang chat | Sesi aktif (`requireIdentity`) + **peserta aktif** percakapan tersebut (anti-IDOR: ganti `conversationId` tidak membocorkan data) |
| Kirim pesan | Peserta + tidak saling blokir + aturan permintaan pesan penerima + rate-limit (≤20/menit, anti-spam isi sama) + lampiran lolos validasi jenis/ukuran |
| Baca pesan | Peserta; isi tidak pernah tampil di Profil/Aktivitas/Riwayat/publik |
| Tanda dibaca | Hanya mengirim receipt **jika pemilik preferensi `tanda_baca` aktif** (privasi) |
| Terima/tolak/blokir permintaan | Hanya penerima |
| Ubah info grup / tambah / keluarkan anggota | `peran='admin'` grup (admin grup ≠ admin organisasi — kewenangan hanya di dalam chat) |
| Keluar grup | Peserta mana pun; admin terakhir wajib menyerahkan/menunjuk admin baru sebelum keluar (otomatis: admin tertua naik) |
| Unduh lampiran | Peserta percakapan (perpanjangan `canReadAsset` di `/api/files/[id]`) |
| Laporkan pesan/akun | Peserta → `komunitas.laporan_akun` (antrean moderasi existing) |
| Lihat status hadir / last seen | Tergantung preferensi pemilik (`tampilkan_status_online`, `tampilkan_terakhir_dilihat`) |

## 7. Desain UI (desktop & mobile) — mengikuti UI Global V9.2

Bahasa visual mengikuti mockup referensi (tema pesan modern, nuansa identik macOS Tahoe) **dengan identitas Srikandi Buana** (Deep Emerald, Emerald, aksen Gold, putih, abu lembut), memakai komponen global (WorkspaceHero/WorkspaceTabs bila relevan, `sb-btn`, kartu `rounded-2xl border-line`, `Avatar` `photoSrc` tunggal). Bukan skin aplikasi pihak ketiga.

**Desktop (≥1024px)** — tiga area: [CoreShell sidebar] · [daftar percakapan 320–360px: judul "Pesan", tombol "Pesan baru", pencarian, tab Semua/Belum dibaca/Pribadi/Grup, item = foto+nama+pratinjau+waktu+badge+indikator] · [panel chat: header identitas+hadir+tombol aksi, thread bubble (kiri lawan / kanan hijau milik sendiri), pemisah tanggal, indikator mengetik, kolom kirim: lampiran, emoji, input (Enter kirim, Shift+Enter baris), tombol kirim]. Belum ada pilihan → ilustrasi + sambutan (bukan panel kosong membingungkan).

**Mobile (360–768px)** — awal = kotak masuk layar penuh; pilih percakapan → ruang chat layar penuh dengan tombol **Kembali**; composer tetap di bawah (aman terhadap keyboard: `visualViewport` padding); tanpa overflow horizontal.

**Uji lebar**: 360 · 390 · 768 · 1024 · 1440 px.

**Audio notifikasi**: nada pendek disintesis Web Audio (tanpa aset biner) seperti nada pesan modern, **dengan sakelar** di Pengaturan (bunyi aktif secara default, dapat dimatikan).

## 8. Daftar file yang akan diubah / dibuat

**BARU**
- `db/migrations/0079_pesan_chat_messaging.sql`
- `src/lib/pesan.ts` (loader + aturan akses + util) · `src/lib/pesan-kirim.ts` (logika kirim terpusat) · `src/lib/pesan-email.ts` (digest harian)
- `src/app/api/pesan/route.ts` · `api/pesan/unread/route.ts` · `api/pesan/preferensi/route.ts` · `api/pesan/permintaan/route.ts` · `api/pesan/[id]/route.ts` · `api/pesan/[id]/kirim/route.ts` · `api/pesan/[id]/baca/route.ts` · `api/pesan/[id]/status/route.ts`
- `src/app/app/(launcher)/pesan/page.tsx` · `src/app/app/(launcher)/pesan/[id]/page.tsx`
- `src/components/pesan/*.tsx` (inbox, thread, bubble, composer, permintaan, indikator, dll.)
- `scripts/verify-pesan-contract.mjs` · `scripts/test-pesan.mjs`
- Dokumen ini + ringkasan di `docs/AUDIT-UX-GLOBAL.md`

**UBAH (di tempat, tanpa merusak yang berjalan)**
- `src/config/launcher-nav.ts` (item Pesan) · `src/components/app-shell.tsx` (ikon pesan topbar + badge nyata + akses cepat) · `src/components/ui.tsx` (opsional, bila perlu)
- `src/app/app/(launcher)/pengaturan/page.tsx` + `src/app/actions/account-settings.ts`/action baru (bagian 08/09/10 ber-efek nyata)
- `src/app/api/files/[id]/route.ts` (otorisasi lampiran chat)
- `src/app/app/(area)/anggota/profil/[personId]/page.tsx` + `src/components/direktori-anggota-cards.tsx` (tombol **Kirim Pesan**)
- `src/app/app/(launcher)/notifikasi/notifikasi-client.tsx` (bagian pesan)
- `src/app/api/cron/activity-email/route.ts` (proses `pesan.email_ringkasan` batching)

## 9. Tahapan implementasi & verifikasi

Fase 2 (fondasi: migrasi+lib+API) → Fase 3 (UI) → Fase 4 (lapisan sinkronisasi polling) → Fase 5 (grup, lampiran, permintaan, blokir, arsip/mute) → Fase 6 (integrasi profil/direktori/pengaturan/notifikasi) → Fase 7 (QA: verify kontrak, runtime test alur kirim/terima/otorisasi, responsif, regresi suite penuh) → PR + deploy.

*Status implementasi dicatat di bagian akhir dokumen setelah coding.*

---

## Status Implementasi (2026-12-10)

**FASE 1–7 selesai dan diverifikasi** (`npm run verify:pesan` + `npm run test:pesan` hijau,
tsc & next build hijau, regresi: verify-member-profile-visibility, verify-komunitas-feed-contract,
test-task-notifications, test:direktori, test:form-interactions lulus).

### Yang diimplementasikan (berfungsi penuh)
- **Data**: migrasi `0079_pesan_chat_messaging.sql` — 10 tabel skema `pesan` (percakapan,
  peserta, pesan, pembaca, lampiran, permintaan, preferensi, blokir, sembunyi, email_ringkasan),
  DM anti-duplikat (kunci_unik), audit ringan sistem grup.
- **API**: 12 route `/api/pesan/*` (kotak masuk, unread, preferensi, permintaan, blokir,
  detail, kirim, baca, status, anggota, edit/tarik/hapus-diri, direktori) — semua lewat
  `jagaApi` (sesi+organisasi), pemeriksaan peserta (anti-IDOR), blokir server-side,
  rate limit 20/menit + anti-spam 30 detik, sanitasi konten (`sanitizeKonten`), validasi
  lampiran (≤3 MB, MIME gambar/dokumen).
- **UI**: `/app/pesan` + `/app/pesan/[id]` (PesanWorkspace) — kotak masuk 3 area
  (tab Semua/Belum dibaca/Pribadi/Grup, permintaan pesan, cari), ruang chat (bubble,
  pemisah tanggal, balas, indikator mengetik, status kirim: Mengirim→Terkirim→Dibaca/Gagal
  dengan retry, edit ≤15 menit, tarik ≤24 jam, hapus-untuk-diri-sendiri), komposer
  (lampiran+emoji+Enter kirim/Shift+Enter baris baru), pembuatan grup (nama, foto, anggota),
  kelola anggota grup (admin grup ≠ admin organisasi), blokir, keluar grup.
- **Real-time (fallback polling adaptif)**: `/status` — 4 detik saat ruang chat aktif,
  20 detik di kotak masuk, jeda saat tab tersembunyi; badge topbar + nav dari data
  (`/api/pesan/unread`); sinkron pasca-putus dengan dedup id + urutan server. Bukan
  WebSocket — sesuai larangan infrastruktur Vercel saat ini.
- **Preferensi** (satu sistem, `/app/pengaturan` 08 Sosial / 09 Notifikasi / 10 Komunikasi):
  izin permintaan pesan, izin pengikut, tampil online & terakhir dilihat, notifikasi
  pesan/grup/permintaan, pratinjau, suara notif, tanda baca, indikator mengetik,
  email ringkasan — semuanya ber-efek nyata di API.
- **Integrasi**: tombol Kirim Pesan di profil anggota & menu direktori (`?kepada=` membuka
  percakapan lama tanpa duplikat), notifikasi pesan di `/app/notifikasi`, email digest
  harian (cron existing, dedupe per hari, tanpa isi sensitif default), otorisasi unduhan
  lampiran chat (peserta saja) di `/api/files/[id]`.
- **Suara & visual**: chime WebAudio 2 nada (sesuai preferensi, gagal=aman), tema
  Deep Emerald + Gold mengikuti UI global.

### Keterbatasan sadar (TIDAK diimplementasikan — bukan tempelan)
- Reaksi pesan, forward/penerusan, pin pesan, arsip, pesan suara (voice note) — antarmuka
  tidak menyediakan tombol untuk fitur ini (sesuai larangan menampilkan yang belum berfungsi).
- Komunitas percakapan: TIDAK ada grup komunitas otomatis (larangan desain) — grup dibuat manual.
- Email dikirim batching harian oleh cron, bukan per pesan (larangan spam email).
- Status kehadiran "online" adalah sinyal aktivitas API (polling), bukan koneksi persisten.

---

## Pembaruan End-to-End (2026-12-10, tahap 2)

**Pesan kini terhubung end-to-end dan diverifikasi otomatis penuh** — `npm run test:pesan-e2e`
menjalankan aplikasi Next.js nyata di atas harness PGlite dengan dua akun ber-sesi:
DM → kirim → terima, reaksi, sematan, penerusan, arsip, voice note, grup komunitas
(+ otorisasi nyata), langganan push, hingga peristiwa SSE diterima klien — semuanya lulus.

### Akar masalah "belum end-to-end" (ditemukan & diperbaiki)
Runner `src/lib/db.ts` TIDAK mendukung fragmen `sql` bersarang
(`${kursor ? sql\`...\` : sql\`\`}`) — seluruh kueri bersyarat tersebut gagal saat runtime
(direktori, kursor riwayat, kursor polling status). Diganti pola ekspresi inline
(batas kursor netral `9999-12-31` / `1970-01-01`, ILIKE fallback `%`, dua kueri utuh
untuk arsip). Dijaga oleh asersi kontrak (`verify:pesan` melarang pola tersebut).

### Fitur baru berfungsi penuh (dengan tombolnya)
- **Reaksi** — 6 emoji resmi, toggle per pengguna per pesan, baris chip di bawah bubble.
- **Teruskan** — dialog pilih tujuan; jejak "Diteruskan dari {pengirim asli}" tersimpan
  (`teruskan_dari_nama`); lampiran ikut dirujuk.
- **Sematkan (pin)** — satu sematan per percakapan; baris pin di puncak chat;
  lepas oleh pemasang atau admin.
- **Arsip** — tab "Arsip" di kotak masuk + aksi Arsipkan/Batalkan di menu header
  (per-pengguna, `peserta.arsip_pada`).
- **Voice note** — perekam MediaRecorder nyata (mic → rekam → pratinjau → kirim),
  bubble audio dengan pemutar (putar/jeda/durasi), MIME tervalidasi.
- **Grup komunitas** — jenis `komunitas` (hanya `komunitas.anggota_komunitas`);
  dibuat lazy saat pertama diminta (idempoten), keanggotaan disinkronkan dari
  komunitas; tombol "Komunitas" di sidebar pesan.

### Status online = koneksi persisten (SSE) + Web Push
- **SSE** `/api/pesan/stream` — koneksi HTTP persisten (bukan WebSocket server sendiri):
  peristiwa `pesan`, `hadir` (online/mengetik, jendela 45 dtk dari denyut `pesan.kehadiran`),
  `heartbeat`; fallback polling adaptif tetap berjalan bila SSE putus; dedup by id.
- **Web Push (VAPID)** — `public/sw.js`, langganan per perangkat (`pesan.langganan_push`),
  tombol aktif/nonaktif di Pengaturan → 09. Notifikasi; pengiriman otomatis saat pesan
  baru (mengikuti preferensi notifikasi + pratinjau); langganan mati dibersihkan (404/410).
  **Kanal resmi: Web Push — bukan Telegram Bot** (sesuai arahan).
- VAPID keys terpasang di env Vercel (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).

### Migrasi 0080 (`0080_pesan_interaksi_push.sql`) — sudah diterapkan di produksi
Tabel baru: `reaksi`, `pin`, `langganan_push`, `kehadiran`; kolom `teruskan_dari_id/nama`,
`preferensi.notifikasi_push`; CHECK jenis diperluas (`suara`, `komunitas`); indeks unik
grup komunitas. Semua aditif (tanpa destruksi).

---

## Asisten Srikandi Buana (2026-11-30, tahap 3)

**Sapaan otomatis pengguna baru + asisten bantu-fitur di dalam modul Pesan — mesin LOKAL,
tanpa API berbayar, tanpa panggilan jaringan apa pun.**

- **Sapaan otomatis**: saat pengguna baru pertama kali membuka Pesan, percakapan dengan
  "Asisten Srikandi Buana" dibuat otomatis (idempoten, `kunci_unik 'asisten:{userId}'`)
  beserta pesan perkenalan, lalu langsung dibuka. Sapaan hanya dikirim sekali.
- **Mesin jawab** (`src/lib/asisten-srikandi.ts`): pencocokan kata kunci berbobot di atas
  basis pengetahuan seluruh fitur website (profil & akun, direktori, komunitas & forum,
  agenda, tugas, dokumen & formulir, produk, modul pesan, notifikasi & Web Push, pengaturan,
  studio pengelola) — deterministik, dapat diuji, nol biaya langganan.
- **Balasan otomatis** terpasang di alur `kirimPesan`: pesan ke percakapan asisten langsung
  dibalas (dengan tautan balasan); tanpa alur permintaan pesan; tanpa notifikasi push.
- **Tombol saran pertanyaan** tampil di kolom pesan khusus percakapan asisten.
- **Akun sistem** (migrasi `0081`): `asisten@srikandibuana.internal` — kata sandi mustahil
  (tidak bisa masuk), tanpa keanggotaan (tidak muncul di direktori anggota).
- **Uji**: E2E memverifikasi sapaan tepat sekali, balasan sesuai topik, menu bantuan,
  dan idempoten; kontrak QA melarang panggilan jaringan di mesin asisten (anti API berbayar).

---

## Pengaturan, Sapu Bersih, dan Kenyamanan Mobile (2026-12-10, tahap 4)

**Pengaturan** (sudah lengkap + kini mudah ditemukan): Pengaturan Pesan di halaman Pengaturan
memuat izin pesan, privasi (status online/terakhir dilihat), notifikasi + Web Push, tanda baca,
indikator mengetik, dan ringkasan email. Menu ⋮ percakapan kini punya pintasan "Pengaturan pesan".

**Sapu bersih** (fitur baru, berfungsi penuh):
- Menu ⋮ → **"Kosongkan riwayat saya"** — mengosongkan seluruh riwayat satu percakapan dari
  tampilan pengguna (pesan.sembunyi); lawan bicara TIDAK terpengaruh; pesan baru tetap masuk.
- Pengaturan → **11. Sapu bersih** → "Sapu bersih sekarang" — membersihkan seluruh riwayat
  (semua percakapan), langganan Web Push yang gagal, dan jejak "mengetik". Idempoten & non-destruktif.
- Pratinjau kotak masuk, hitungan belum-baca, dan riwayat ikut menyaring pesan tersembunyi
  ("Riwayat dikosongkan").

**Kenyamanan mobile** (audit + perbaikan):
- Tombol aksi pesan kini terlihat di layar sentuh (sebelumnya hanya muncul saat hover).
- Dialog "Buat grup" & "Teruskan" aman di layar pendek (gulir internal, maks 85dvh).
- Sebelumnya sudah baik: daftar↔percakapan bertukar penuh dengan tombol Kembali, bubble
  melebar maks 78% dengan pemenggalan kata, tinggi layar dvh (bebas getar keyboard), tombol
  sentuh 36–42px, chip saran membungkus baris, pemutar suara ringkas.
- E2E memverifikasi sapu bersih: kosong per percakapan, non-destruktif bagi lawan, pratinjau
  bersih, pesan baru tetap masuk, sapu akun idempoten.

---

## Footer Nonaktif di Chat + Pop Up Tengah Layar (2026-12-10, tahap 5)

- **Footer workspace** kini **tidak pernah tampil di halaman Pesan/chat** dan **menyingkir
  otomatis saat pengguna mengetik** di halaman mana pun (kembali setelah kolom ditinggalkan)
  — ruang mengetik lebih leluasa.
- **Seluruh pop up / dialog** (modal generik lintas modul, pencarian aplikasi ⌘K, pencarian
  situs publik, dialog chat: Buat grup, Pilih anggota, Teruskan) kini **tampil di tengah
  layar** dan **memenuhi layar penuh di mobile** (tinggi dvh, tanpa sudut membulat, daftar
  bergulir internal) — di desktop tetap kartu terpusat (maks 85–88dvh).

## UI/UX Mengikuti Rancangan Referensi (2026-12-10, tahap 6)

- **Kotak masuk**: judul "Pesan" + tombol bulat (Pesan baru, Buat grup, Grup komunitas),
  kolom "Cari percakapan…" membulat, chip saring gaya referensi (Semua · Belum dibaca ·
  Pribadi · Grup · Arsip; aktif hijau), dan **bilah navigasi bawah** (Pesan · Komunitas ·
  Profil) di tampilan kotak masuk mobile.
- **Utas percakapan**: header (kembali, avatar, nama, "Terakhir dilihat pukul …" / "Sedang
  daring" / "Sedang mengetik…"), chip tanggal "Hari ini, …", gelembung **hijau muda milik
  sendiri** (centang terkirim/dibaca), gelembung putih lawan bicara, "Pesan telah ditarik"
  bergaya netral, dan **komposer pill**: perekam suara · "Tulis pesan…" + lampirkan berkas ·
  tombol kirim bulat.
- **Menu ⋮ = lembar bawah di HP** (dropdown di desktop) mengikuti referensi: Lihat profil ·
  Media, tautan, dan dokumen · Cari dalam percakapan · Bisukan notifikasi (sakelar) ·
  Wallpaper · **Hapus percakapan** (merah, konfirmasi). Aksi lama tetap ada di bawah
  (arsip, pengaturan pesan, ganti foto grup, keluar grup / blokir).
- **Media, tautan, dan dokumen**: dialog berisi gambar, dokumen, dan tautan dari percakapan.
- **Wallpaper**: 6 pilihan warna latar ruang percakapan, tersimpan di perangkat
  (`sb-dinding-chat`).
- Semua dialog baru memakai pola pop up tahap 5 (tengah layar, layar penuh di mobile).
- Ikon panggilan video/telepon pada referensi sengaja TIDAK dipasang (fitur belum ada —
  hanya tombol yang benar-benar berfungsi).

### Perbaikan menu titik tiga pesan (2026-12-10)

- Menu aksi pesan (Balas, Teruskan, Sematkan, Salin teks, Ubah, Tarik, Hapus untuk saya)
  kini tampil **DI ATAS isi pesan**, bukan di bawahnya.
- Menu **diam di tempatnya** (terkunci pada layar): selama menu terbuka, area pesan tidak
  dapat digulir (roda/sentuh/seret bilah gulir) dan auto-gulir pesan baru ditahan —
  menu tidak ikut tenggelam. Escape atau klik di luar menutup menu.
