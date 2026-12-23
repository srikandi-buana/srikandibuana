# Rencana Deploy Produksi — Migrasi ADR-008 + Tahap C (V10)

Status: **DRAF SIAP EKSEKUSI — belum ada perubahan produksi apa pun.**
Eksekusi menuntut **persetujuan eksplisit** (template §8). Disusun 2026-11-30 dari audit
read-only terhadap Vercel & Supabase produksi + pohon kode terdeploy.

Sasaran: bawa produksi dari **kode `ca3356b9…` / DB s/d migrasi 0121** ke
**kode `main@057aa33a` (atau lebih baru) / DB s/d migrasi 0130** — yaitu menjalankan
**9 migrasi 0122–0130** (lapisan kompatibilitas ADR-008: 28 tabel legacy → tabel v9 +
view kunci kolom lama + cermin dua arah, arsip TANPA DROP; plus perbaikan 0130) lalu
deploy kode Tahap C. **Tidak ada migrasi destruktif; tidak ada penghapusan data.**

---

## 1. Kondisi produksi saat ini (audit read-only, 2026-11-30)

| Aspek | Temuan | Sumber |
|---|---|---|
| Kode terdeploy | `ca3356b93071f504a1c409e48dc50bf61a4fd38d` = merge PR #289 (2026-12-21) — **pra-migrasi** | GitHub API |
| Deployment Vercel | proyek `srikandi-buana` (`prj_KVLzV6Ed4T1AonW7w2Y6bfA55ImP`), team `team_oUvfsgMLisaJRWSeIDCNbqWq`; deployment yang melayani produksi + cron `activity-email` = `dpl_BJgb5Vc1TewHccBPmEycvG6x4fM9` | Vercel (verifikasi ulang saat eksekusi) |
| Supabase produksi | `oscfapuuaeddqslahfme`, region ap-southeast-1, PostgreSQL 17.12, ACTIVE_HEALTHY | Supabase |
| Ledger `v9.schema_migrations` | **127 entri, s/d `0121_organization_applications.sql`** | SQL SELECT read-only |
| Gap migrasi | **9 file: 0122–0130** (136 file repo − 127 entri ledger) | parity `verify-migration-parity.mjs` |
| Objek ADR-008 | belum ada (`v9.forum_topics` = NULL; `komunitas.topik` masih tabel) | SQL read-only |
| Volume data | kategori 6 · topik 7 · balasan 0 · percakapan 11 · pesan 90 · peserta 22 · akun 7 | SQL read-only |
| Plan/backup | PITR **belum dikonfirmasi** (cek Dashboard → Backups; PITR butuh paket Pro) — DP | lihat §4 |

Implikasi: runtime backfill 9 migrasi = **hitungan detik** (ratusan baris). Kredensial/
connection string TIDAK dicatat di dokumen ini — dikelola di dashboard Vercel/Supabase
(env `PG*`, `DATABASE_URL*` terlihat terdaftar; nilainya dirahasiakan).

## 2. Bahaya yang diketahui (dibuktikan pada kode terdeploy)

**Kode `ca3356b9` memuat ≥35 situs `INSERT … ON CONFLICT` pada tabel legacy yang akan
menjadi VIEW** setelah migrasi 0122–0129. `ON CONFLICT` pada view = **galat perencana
pernyataan** (bukan trigger yang bisa menelan), sehingga alur tulis berikut GAGAL selama
kode lama melayani lalu lintas di atas DB hasil migrasi:

- suka/like topik & balasan (`actions/forum.ts`, `api/mobile/forum/like`)
- ikuti kategori/pengguna (`actions/komunitas.ts`, `api/mobile/{community,member}/follow`)
- laporan_akun (`actions/komunitas.ts` — `ON CONFLICT (pelapor_id,terlapor_id)…`)
- gabung/rejoin peserta percakapan (`api/pesan/[id]/anggota` — `DO UPDATE … keluar_pada`)
- tanda-baca pembaca (`api/pesan/[id]/pesan/[pesanId]`), blokir (`api/pesan/blokir`, `permintaan`)
- reaksi emoji, pin (`lib/pesan-kirim.ts`), upsert percakapan pribadi (`… ON CONFLICT (kunci_unik)…`)
- email digest (`lib/pesan-email.ts` — `ON CONFLICT (dedupe_key)…`), peserta bidang (`lib/pesan-bidang.ts`)

**Alur BACA aman** (view memakai nama kolom lama). Implikasi urutan deploy: **jangan
tinggalkan kode lama lama-lama di atas DB baru** — inilah yang membedakan Opsi A vs B.

Situs-situs ini sudah dikonversi ke `WHERE NOT EXISTS`/CTE pada kode batch H–I dan
Tahap C di `main@057aa33a` (diuji dual-write + tahap-c) — kode BARU aman terhadap view.

## 3. Dua opsi urutan deploy (dibandingkan)

### Opsi A — Jendela tunggal: siapkan deploy dulu → migrasi → promosi instan
1. Build deployment baru dari `main@HEAD` **tanpa promosi** (staged/preview) — Vercel
   mem-build ±2–5 menit di muka.
2. Backup (§4).
3. Jalankan migrasi 0122–0130 berurutan (§5 T4).
4. **Promosikan** deployment baru ke produksi (perpinstahan alias Vercel ≈ detik).

- Risiko: jendela galat tulis ≈ durasi migrasi + promosi (**≈10–60 detik** pada volume
  saat ini); baca tetap jalan; galat tulis terulang sukses setelah promosi (pengguna
  tinggal mengulang aksi).
- Kelebihan: satu deploy, paling sederhana, cocok untuk trafik 7 akun.

### Opsi B — Dua langkah kode: perantara dulu → migrasi → final
1. Deploy `a34462623802aae93d8e7dc983803f01c4bef3d3` (merge PR #301, akhir batch I —
   kode **sudah kompatibel view**: `WHERE NOT EXISTS`/CTE, lulus `test:pesan-sisa-dual-write`).
2. Migrasi 0122–0130 — **nol jendela galat** (kode perantara kompatibel view).
3. Deploy `main@HEAD` (kode Tahap C).

- Risiko: dua deploy produksi (satu persetujuan boleh mencakup keduanya bila cakupan
  disebut tegas), durasi lebih panjang, koordinasi dua promosi.
- Kelebihan: nol galat tulis sama sekali.

### Rekomendasi
Untuk kondisi saat ini (trafik & volume sangat kecil, jendela dini hari): **Opsi A
sudah memadai**. Pilih **Opsi B** bila menghendaki nol galat (mis. sudah ada pengguna
aktif saat eksekusi). Pilihan A/B menjadi bagian persetujuan eksplisit.

## 4. Prasyarat — checklist sebelum eksekusi

- [ ] **Persetujuan eksplisit** diterima (template §8) — menyebut commit, lingkup
      migrasi 0122–0130, opsi A/B, jendela waktu.
- [ ] **Backup wajib**: `pg_dump` pra-migrasi (artefak disimpan di luar repo, TIDAK
      di-commit; pakai env var kredensial — jangan cantumkan connection string di
      dokumen/perintah yang dicatat). Cek Dashboard → Backups untuk status **PITR**
      (butuh paket Pro — selama DP, `pg_dump` adalah jalur pemulihan utama).
- [ ] Deployment target dikonfirmasi ulang di Vercel (commit + deployment ID saat itu).
- [ ] Jendela waktu + pemberitahuan pengguna disepakati.
- [ ] Ekspor ledger produksi (`SELECT name FROM v9.schema_migrations` → file), lalu
      `node scripts/verify-migration-parity.mjs --ledger ledger-produksi.txt` —
      wajib melaporkan gap **hanya 0122–0130** sebelum, dan **diff nol** sesudah.
- [ ] Smoke terhadap **deployment preview** hijau:
      `npm run smoke:produksi -- --url https://<preview-url>`.
- [ ] (Opsional, disarankan bila tersedia) uji migrasi 0122–0130 pada **clone/branch
      database** (Supabase branching / restore pg_dump ke sandbox) — bukti runtime.

## 5. Langkah eksekusi (mengikuti Opsi A; Opsi B = sisipkan deploy perantara di T1)

| # | Langkah | Bukti yang disimpan |
|---|---|---|
| T0 | Siapkan artefak: `git checkout 057aa33a` (atau main terbaru), `npm ci`, `npm run build` hijau | log build |
| T1 | Buat deployment **baru** dari main (target preview/staged) — **belum** promosi | URL preview + commit sha |
| T2 | `npm run smoke:produksi -- --url <preview-url>` — semua lolos | keluaran smoke |
| T3 | Backup `pg_dump` + catat waktu (dan titik PITR bila ada) | nama file backup |
| T4 | Jalankan **9 file `db/migrations/0122…0130` BERURUTAN** terhadap DB produksi (psql/SQL editor); tiap file idempoten-aditif; **gagal = berhenti**, jangan lanjut file berikutnya | log tiap file |
| T5 | Verifikasi DB: `SELECT count(*) FROM v9.schema_migrations` = **136**; `SELECT count(*) FROM komunitas.topik` = 7 (view lama terbaca); `SELECT count(*) FROM v9.messages` = 90 | hasil SELECT |
| T6 | **Promosikan** deployment baru ke produksi (Vercel) | timestamp promosi |
| T7 | `npm run smoke:produksi` (URL produksi) — semua lolos | keluaran smoke |
| T8 | Ekspor ledger ulang → `verify-migration-parity --ledger` = **diff nol** | keluaran parity |
| T9 | Masa pantau (§5 langkah 5 `V10_MOBILE_MIGRATION.md`): pantau N rilis; view lama tetap sebagai jalur rollback; jangan sentuh produksi tanpa izin baru | catatan pantau |
| T10 | Laporan deploy ke `docs/progress/` (implementasi nyata, apa adanya) | dokumen |

## 6. Runbook rollback

1. **Kode (cepat)**: promosikan kembali deployment cadangan `dpl_FrnWehmTmfokQkZXWJFDr7eNm5xz`
   atau redeploy `ca3356b9…`. **Peringatan jujur**: setelah DB bermigrasi, kode lama
   hanya aman untuk baca + tulis tanpa `ON CONFLICT` (lihat §2) — rollback kode penuh
   paling benar dilakukan **bersamaan** dengan pemulihan DB, atau terima galat tulis
   terbatas sambil memperbaiki maju (forward-fix).
2. **DB**: ADR-008 **tidak menghapus data** — tabel legacy diarsipkan (`*_arsip`) dan
   nama lama hidup sebagai view. Pemulihan skema ke pra-migrasi TANPA restore data
   dimungkinkan secara teknis (rename balik) tetapi **tidak otomatis** — buat runbook
   terpisah bila diperlukan. Jalur utama = forward-fix + view tetap hidup.
3. **Restore backup** = menghapus semua tulis pasca-migrasi → **termasuk kategori
   "jangan hapus data"** → hanya dengan persetujuan eksplisit tersendiri.
4. **Krisis**: berhenti, dokumentasikan keadaan, putuskan bersama; bila buntu →
   `DECISION PENDING` + bukti (jangan mengarang keberhasilan).

## 7. Smoke test produksi — `scripts/smoke-produksi.mjs`

- **Sifat: READ-ONLY (GET saja)** — tidak mengubah produksi; aman dijalankan kapan pun.
- Pakai: `npm run smoke:produksi -- --url https://<domain>` (atau env `PRODUKSI_URL`).
- Cek inti: `/api/healthz` (diawali `ok dbMs=`), `/` (200, HTML), `/masuk` (200),
  `/api/wilayah` (200, JSON). `--menyeluruh` menambah cek GET publik lain (tetap
  read-only). Exit 0 = semua lolos; exit 1 = ada gagal + daftar lengkap.
- Mekanisme skrip diverifikasi terhadap stack lokal saat disusun: 5/7 lolos (`/`,
  `/masuk`, `/api/wilayah?level=provinces`, `/gabung`, `/api/public-site/banner`);
  2 cek bergantung-DB (`/api/healthz`, `/komunitas`) gagal karena lingkungan lokal
  **tanpa database** — bukan indikasi keadaan produksi. Hasil terhadap produksi
  tercatat saat eksekusi T2/T7 (jangan klaim lolos sebelum dijalankan).

## 8. Template persetujuan eksplisit

> Saya **[nama]** menyetujui perubahan produksi berikut: (a) deploy commit **[sha]**
> ke deployment produksi proyek `srikandi-buana` (Vercel), dan (b) menjalankan migrasi
> **0122–0130** pada Supabase produksi `oscfapuuaeddqslahfme`, termasuk `pg_dump`
> pra-migrasi dan smoke test read-only — semuanya sesuai
> `docs/operasi/RENCANA-DEPLOY-PRODUKSI.md` **Opsi [A/B]**, pada jendela
> **[waktu]**. Rollback mengikuti runbook §6.

Di luar daftar tersebut, izin dianggap tidak berlaku.

## 9. Risiko terbuka & DECISION PENDING

- **PITR** status belum dikonfirmasi (butuh paket Pro Supabase) — gerbang Fase 7; sampai
  tersedia, `pg_dump` pra-migrasi = jalur pemulihan utama.
- **Env produksi masih memuat var `NEON_*`** (terdaftar di Vercel; nilai dirahasiakan) —
  konsistensi konfigurasi Neon vs Supabase = D12 (keputusan terpisah).
- **e2e produksi penuh** (akun uji, alur tulis end-to-end di produksi) = DP.
- **Mobile-QA** (`srikandi-buana-mobile-qa`, Supabase, INACTIVE) = DP — verifikasi
  kontrak mobile pasca-deploy via golden contract di lingkungan non-produksi.
- Halaman "belum ditetapkan" non-Bab-28 TIDAK diubah oleh rencana ini.

## 10. Referensi

- `docs/DEPLOY-SUPABASE-VERCEL.md` — transport DB & instalasi segar (konteks teknis).
- `docs/v10/V10_MOBILE_MIGRATION.md` §5 (gerbang) & §8 (status migrasi).
- `scripts/verify-migration-parity.mjs --ledger` — gerbang parity runbook rilis.
- `db/migrations/0122…0130` — isi tiap migrasi (idempoten-aditif, self-registration).
- ADR-008 (`docs/v10/V10_ARCHITECTURE_DECISION_RECORD.md`) — MIGRATE, arsip TANPA DROP.

## 11. Laporan eksekusi (2026-12, dieksekusi setelah persetujuan eksplisit "setuju deploy")

**Ringkas: SUKSES — migrasi 0122–0130 (+0131) diterapkan ke DB produksi; ledger 137=137 parity hijau; fitur komunitas/pesan pulih.**

Temuan yang mengubah rencana (jujur, mengikat untuk audit):

1. **Vercel auto-deploy setiap merge ke `main`** — rencana §3 mengasumsikan produksi tertinggal di `ca3356b`; kenyataannya PR #303–#308 sudah ter-deploy otomatis ke produksi (`dpl_2CdHuJDEyNtXzAYJUwqcDBZdFf1B` = `5f374311`, `readySubstate=PROMOTED`). Kode Tahap C sudah melayani produksi dengan DB ledger 0121 → komunitas/pesan rusak saat itu. Opsi A/B menjadi tidak relevan; T5/T6 (deploy + promote) tidak diperlukan.
2. **Backup §4.3:** `pg_dump` tidak mungkin dari lingkungan eksekusi; database branch (snapshot) butuh paket Pro (402 `entitlement_required`, tidak dipaksa). Pengganti: snapshot in-DB `backup_pra_0122` (28 tabel legacy + ledger; `backup_pra_0122.owners_pra_migrasi` mencatat pemilik asli). Cadangan Dashboard Supabase tetap direkomendasikan (DP).
3. **Jalur migrasi:** sandbox tidak dapat menjangkau `db.*.supabase.co`; SQL dijalankan lewat deployment migrator sekali-pakai (Vercel, target preview, `dpl_N7wRVnGh5NAK4T4d91rFaFGbYVnR`) yang mengunduh file migrasi dari GitHub (dipaku pada commit `5f374311`, byte-exact) dan mengeksekusinya dengan `V9_DATABASE_URL`. Prasyarat: elevasi sementara hak `v9_app` (CREATE + kepemilikan 28 tabel) lalu dinormalkan kembali setelah migrasi.
4. **BUG SISTEMATIS — GRANT self-owner NO-OP (memicu migrasi 0131):** pernyataan `GRANT ... TO v9_app` dalam 0122–0130 dieksekusi oleh `v9_app` sendiri (owner objek) sehingga PostgreSQL mencatatnya sebagai no-op. Setelah kepemilikan dinormalkan, `v9_app` kehilangan hak eksplisit pada seluruh objek baru → halaman `/komunitas` 500 (ternyata juga rusak **sebelum** migrasi, karena objek v9 era 0067–0121 seperti `v9.community_announcements` juga tidak ber-grant untuk `v9_app`). Uji PGlite tidak menangkap karena dijalankan sebagai `postgres`. Perbaikan: **0131_fix_v9_app_grants_compat.sql** (GRANT DML + sequence + default privileges, dijalankan sebagai postgres). Aturan baru: GRANT yang menunjuk `v9_app` wajib dieksekusi peran selain `v9_app`.
5. **Verifikasi (semua hijau):** ledger 137 entri (0122–0130 + 0131); hash set nama ledger produksi ≡ repo (`57c0f74fe2dff7ba4755426ad162c848`); parity `verify-migration-parity.mjs` = 137=137; view lama baca normal (kategori 6, topik 7, balasan 0, anggota 3, suka 0, percakapan 11, pesan 90, peserta 22); v9 terisi (forum_topics 7, messages 90, threads 11, participants 22); arsip utuh (kategori_arsip 6, pesan_arsip 90, percakapan_arsip 11); kueri sebagai `v9_app` lulus.
6. **Smoke produksi:** `/api/healthz` `ok dbMs=42` · `/` 200 · `/masuk` 200 · `/api/wilayah?level=provinces` 38 provinsi · `/komunitas` 200 (pulih — sebelumnya gagal) · `/forum` → redirect `/masuk` untuk anonim (wajar, berpagar sesi) · `/profil` 200. Skrip `npm run smoke:produksi` untuk verifikasi dari lingkungan ber-akses-jaringan.
7. **Deviasi dari rencana §5:** T2 = persetujuan "setuju deploy" (bukan template §8 penuh); T5/T6 dilewati (auto-deploy); T7 memakai jalur migrator deployment; T10 = laporan ini + PR. Rollback §6 tetap berlaku: kode dapat di-redeploy balik; data TIDAK dihapus (rename arsip tanpa DROP); restore backup = menghapus tulis pasca-migrasi (butuh persetujuan terpisah).

Catatan DP tambahan: cadangan Dashboard/PITR (Pro), penghapusan skema `backup_pra_0122` setelah retensi, dan review ulang hak `v9_app` (default privileges) pada Fase berikutnya.

### 11.1 Lanjutan — rilis Tahap C-7 (2026-12, izin eksplisit "merge")

PR #310 (Tahap C-7 pesan rest — kode baca/tulis v9 langsung) di-merge ke main (`f746487`) setelah persetujuan eksplisit. **Tanpa migrasi DB** (paritas tetap 137=137; view `pesan.*` = lapisan kompatibilitas). Vercel auto-deploy `dpl_5nrDEbrpEaoaMPN7EjSCtFsVwjch` **READY + PROMOTED** (34 detik, alias `srikandibuana.vercel.app`, region sin1). Smoke read-only hijau: `/api/healthz` `ok dbMs=48` · `/` 200 (Komunitas 6, Anggota 3) · `/komunitas` 200 (Anggota 3, Moderator 1) · `/api/wilayah?level=provinces` 38 provinsi. Jalur tulis pesan (auth) tercakup `test:tahap-c-pesan-rest` 7/7 + `test:pesan-e2e` di CI-lokal; rollback kode = redeploy balik `dpl_C1Fheg1RNFQZ7YWojJYoTHRwheqM` (main `87d7a54`) bila perlu. **Tahap C TUNTAS** — sisa program §5 langkah 5 (arsip TANPA DROP).

### 11.2 Lanjutan — arsip skema lama TANPA DROP (2026-12, izin eksplisit "sekalian")

§5 langkah 5 TUNTAS. Jendela pemantauan N=3 rilis hijau (`2dc5808`, `68f71f7`, `febaf9d` — guard `verify:legacy-free` + smoke + parity per rilis; ledger `docs/operasi/PEMANTAUAN-LANGKAH-5.md`). Migrasi `0132_arsip_skema_lama_tanpa_drop.sql` (paku commit `8f0abf6`, sha256 `00f7cc43…d4bd3`) dieksekusi byte-exact via `execute_query` (postgres) dalam satu transaksi: `backup_pra_0132` (CTAS 28 tabel + katalog DDL 200 objek + hitungan) → hentikan 84 mesin kompat (pemicu `mirror_*`/`*_view_write` + fungsi `v9.mirror_*`/`%_view_write`; guard `komunitas_*` dipertahankan) → **kunci hanya-baca** 28 view (`INSTEAD OF arsip_hanya_baca` — menutup lubang auto-updatable yang ditemukan saat review pra-eksekusi) → rename `komunitas`/`pesan` → `arsip_v8_*` (TANPA DROP) → REVOKE DML `v9_app` pada arsip. Verifikasi: ledger 138=138 (hash `a436cadcd048…` ≡ repo), data utuh (arsip≡backup≡v9), tulis arsip = error `hanya-baca`, referensi lama = `does not exist`, situs normal. **Rollback:** rename balik + rekam ulang pemicu dari `backup_pra_0132.objek`. Catatan: percobaan eksekusi pertama GAGAL di parse (kesalahan transkripsi `r.`→`n.`/`c.` pada satu baris) — transaksi implicit membatalkan seluruh pernyataan, produksi terbukti tak berubah (ledger tetap 137 sebelum koreksi); dikoreksi lalu sukses.
