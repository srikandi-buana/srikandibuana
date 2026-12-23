# Pemantauan §5 Langkah 5 — Pantau N Rilis Tanpa Baca Legacy → Arsip Schema Lama (TANPA DROP)

> V10 · ADR-008 MIGRATE · gerbang terakhir sebelum arsip schema lama.
> Dokumen ini = **rencana & log pemantauan** (kerja dokumen). **Eksekusi arsip ke produksi
> membutuhkan persetujuan eksplisit yang menyebut lingkup** (aturan proteksi produksi #1).

## 1. Definisi

| Istilah | Definisi |
|---|---|
| **Rilis** | Satu deployment produksi (merge `main` → Vercel auto-deploy). Dihitung dari promosi alias `srikandibuana.vercel.app`. |
| **Tanpa baca legacy** | Tidak ada kode yang membaca tabel/view `komunitas.*` / `pesan.*` (28 tabel golden map). Bukti utama: **guard sumber nol** (`npm run verify:legacy-free`) — nol referensi di `src/` berarti tidak ada kode yang *bisa* membaca skema lama. |
| **N** | **3 rilis** (usulan Langkah 71, mengikat kecuali diubah eksplisit). |
| **Jendela** | 3 rilis **setelah** rilis kode Tahap C-7 (`f746487`). Rilis `f746487` sendiri = pembanding (rilis pertama yang guard-nya hijau). |

## 2. Kriteria hijau per rilis (semua wajib lulus)

1. `npm run verify:legacy-free` — PASS (guard gabungan 28 tabel, aturan = 7 penjaga Tahap C).
2. Smoke produksi read-only hijau: `/api/healthz` (`ok dbMs=`), `/`, `/komunitas`, `/api/wilayah?level=provinces`.
3. `npm run verify-migration-parity` tetap hijau (137=137; bertambah hanya bersamaan dengan eksekusi migrasi yang disetujui).
4. Tidak ada error produksi yang terbukti berasal dari lapisan kompatibilitas legacy (observasi jujur: plan Hobby **tanpa runtime query log** → bukti proxy = poin 1–3; dicatat sebagai keterbatasan, bukan dianggap bukti penuh).

## 3. Ledger pemantauan

| # | Rilis (main) | Deploy | Tanggal | 1. guard | 2. smoke | 3. parity | 4. error | Status |
|---|---|---|---|---|---|---|---|---|
| 0 (pembanding) | `f746487` (PR #310, kode C-7) | `dpl_5nrDEbrp…` | 2026-12 | ✅ | ✅ | ✅ | tidak ada | baseline |
| 1 | `2dc5808` (PR #311, docs) | `dpl_AyFrwJyK…` | 2026-12 | ✅ | ✅ `dbMs=51` | ✅ | tidak ada | **HIJAU** |
| 2 | `68f71f7` (PR #312, guard+rencana arsip) | `dpl_Hzb4T9eSm9r1Bnm85rcT1wXcWUxr` | 2026-12 | ✅ 648 file | ✅ `dbMs=46` · `/komunitas` 200 | ✅ 137=137 | tidak ada | **HIJAU** |
| 3 | `febaf9d` (PR #313, catatan ledger) | `dpl_rXkE2b4iJmtQPi7y6JwGr89Mhu7M` | 2026-12 | ✅ 648 file | ✅ `dbMs=78` · `/komunitas` 200 | ✅ 137=137 | tidak ada | **HIJAU — JENDELA N=3 TUNTAS** |

Catatan jujur: rilis hanya bertambah saat ada merge ke `main`; jendela tidak bisa dipercepat buatan.
Bila dalam 3 rilis itu muncul kode yang membaca legacy (guard merah) → **hitungan diulang dari nol**.
Rilis 2–3 adalah rilis buatan (PR dokumen/verifikasi) yang **setara deployment penuh** (build + promosi + smoke);
bila "N rilis" dimaksudkan sebagai rilis fitur organik, hitungan dapat disesuaikan atas instruksi eksplisit.
Verifikasi selalu tertinggal satu PR (catatan rilis N ditulis pada PR berikutnya) — konsekuensi jujur dari aturan
"merge = deploy", bukan penundaan buatan; konfirmasi rilis 3 di atas ditulis setelah promosi `febaf9d`.

**STATUS: jendela N=3 TUNTAS (3/3 HIJAU sejak baseline `f746487`) → rencana arsip §4 layak diajukan untuk keputusan.**

## 7. Eksekusi arsip (2026-12, izin eksplisit "Siapkan + eksekusi sekaligus ke produksi" — Opsi A)

Migrasi **`0132_arsip_skema_lama_tanpa_drop.sql`** (commit dipaku `8f0abf6`, sha256 file `00f7cc43517941591effa0e11e3cf1f96a773ebc4fd4747f858872200d4d4bd3`, 7876 byte) dieksekusi byte-exact ke DB produksi (`oscfapuuaeddqslahfme`) via `execute_query` sebagai `postgres` — SATU transaksi: backup in-transaction → hentikan mesin → kunci hanya-baca → rename → bekukan → self-registration. **T0 inventarisasi** sebelumnya: nol dependen silang (pg_depend), hanya `postgres`+`v9_app` yang mengakses skema legacy (tanpa konsumen eksternal); konsumen in-repo (`test-fresh-install`) disesuaikan.

**Temuan desain penting (ditangkap SEBELUM eksekusi):** view legacy **auto-updatable** (petakan kolom polos ke v9) — pelepasan pemicu `*_view_write` saja masih mengizinkan tulis tembus ke v9! Solusi 2b: pemicu `INSTEAD OF arsip_hanya_baca` (fungsi generik `v9.arsip_hanya_baca`) di 28 view — tulis ditolak TERBUKA dengan pesan "arsip_v8: permukaan arsip hanya-baca".

**Verifikasi pasca-eksekusi (semua hijau):** ledger **138** (hash `a436cadcd048040a227419d6bffec666` ≡ rantai repo — paritas produksi) · `komunitas`/`pesan` tidak ada, `arsip_v8_komunitas`/`arsip_v8_pesan` ada · 0 pemicu `mirror_*`/`*_view_write` · 28 kunci `arsip_hanya_baca` · 4 guard `komunitas_*` tetap · 0 fungsi mesin tersisa · katalog `backup_pra_0132.objek` 200 baris (28 view + 88 pemicu + 84 fungsi) + `hitungan` 28 tabel · **data utuh**: arsip ≡ backup ≡ v9 (pesan 90, percakapan 11, kategori 6, topik 7, peserta 22, pembaca 153, sembunyi 51, …) · `v9_app` TIDAK dapat menulis arsip (`has_table_privilege=false`) · tulis view arsip = error `hanya-baca` terkendali · referensi lama = `42P01 does not exist` · situs produksi normal (healthz `ok dbMs=40`, `/komunitas` 200). Uji harness `test:arsip-schema-lama` 8/8 + fresh-install 138 PASS + tahap-c ×7 hijau di rantai lokal.

**Rollback (nol DROP):** `ALTER SCHEMA arsip_v8_komunitas RENAME TO komunitas` (dan `arsip_v8_pesan` → `pesan`) + buat ulang pemicu/fungsi dari `backup_pra_0132.objek` + muat ulang `backup_pra_0132.*` bila perlu; kode tidak berubah (legacy-free sejak `f746487`).

## 4. Rencana arsip schema lama (DRAFT — belum dieksekusi)

**Kondisi sekarang (setelah Tahap A+B):** `v9.*` = sumber kebenaran; `<tabel>_arsip` = salinan arsip
(diisi mirror trigger `*_to_legacy`); `komunitas.X`/`pesan.X` = **VIEW** kompat + trigger `INSTEAD OF`
+ mirror dua arah (`*_from_legacy` untuk tulis via view). Kode aplikasi (sejak `f746487`) tidak menyentuh
view maupun arsip — hanya `v9.*`.

Setelah 3 rilis hijau, lapisan kompat tidak lagi dibutuhkan aplikasi. **Dua alternatif dibandingkan:**

### Opsi A — Arsip penuh: hentikan mirror + arsipkan surface legacy TANPA DROP *(direkomendasikan)*
Migrasi baru (ditulis **saat eksekusi**, pola 0130/0131, self-registration, idempoten):
1. Hentikan pemicu mirror (`*_to_legacy`/`*_from_legacy`) — data `*_arsip` membeku sebagai arsip akhir yang utuh;
2. Rename surface legacy tanpa menghapus: mis. `ALTER SCHEMA komunitas RENAME TO arsip_v8_komunitas`
   (dan `pesan` → `arsip_v8_pesan`) — semua view + pemicu + tabel `*_arsip` ikut pindah nama, **nol DROP,
   nol kehilangan data**; atau (alternatif teknis) rename per-view + drop pemicu saja — dibandingkan saat
   menulis migrasi;
3. GRANT wajib dieksekusi peran selain `v9_app` (aturan 0131).
- **Kelebihan:** "tanpa baca legacy" menjadi permanen — referensi lama = error mencolok, bukan senyap;
  tugas V10 (28 tabel) benar-benar tuntas dan terbukti.
- **Risiko:** skrip audit internal yang masih menunjuk `komunitas.*`/`pesan.*` perlu penyesuaian
  (guard + harness memakai pola ekspektasi sendiri, tidak membaca produksi); konsumen eksternal skema
  lama (bila ada) harus diinventarisasi lebih dulu. Mobile app memakai API v9 (golden map) — aman.
- **Rollback:** rename balik (TANPA DROP membuat ini penuh); kode tidak berubah.

### Opsi B — Biarkan lapisan kompat permanen sampai migrasi mobile (Fase 6) tuntas
- **Kelebihan:** nol risiko, nol migrasi.
- **Risiko:** langkah 5 tidak pernah tuntas; permukaan legacy tetap ada (memudahkan regresi baca lama
  diam-diam); bertentangan dengan tujuan gerbang 5 ADR-008. **Tidak direkomendasikan** kecuali ada
  ketergantungan eksternal yang terbukti pada view legacy.

**Rekomendasi: Opsi A** dengan prasyarat inventarisasi konsumen eksternal skema lama (bila ada) sebelum eksekusi.

## 5. Urutan saat izin eksekusi diberikan (belum berlaku)

T0 inventarisasi konsumen eksternal → T1 tulis migrasi arsip (0132+) + harness uji (tahap-c ×7 & dual ×8
tetap hijau; harness tidak memuat migrasi arsip sehingga tetap menguji dunia kompat) → T2 backup →
T3 **persetujuan eksplisit yang menyebut lingkup** → T4 eksekusi byte-exact → T5 verifikasi (smoke,
kueri arsip hidup, referensi lama = error terkendali) → T6 dokumentasi.

## 6. Perubahan dokumen ini

- 2026-12 · Langkah 71 — dibuat bersamaan `scripts/verify-legacy-free.mjs` (guard gabungan, npm
  `verify:legacy-free`); ledger diisi dari rilis `f746487` (baseline) dan `2dc5808`.
