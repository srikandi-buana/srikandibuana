# REGISTER_EKSEKUSI_DOKUMEN.md — Register Mandat "Document Center & Digital Archive Reconstruction" (`/app/berkas`)

> V10 · 2026-12-24 · Register hidup. Bukti & gap:
> `../v10/DOKUMEN_CENTER_AUDIT.md` · rancangan 9 bagian:
> `../v10/DOKUMEN_CENTER_RANCANGAN.md`. Aturan §M: **implementasi hanya setelah audit +
> rancangan disetujui user**; tanpa tabel/bucket/sistem duplikat; migrasi aditif 0122+;
> setiap tahap = PR kecil + tes.

## A. Status per bagian mandat

| § | Bagian | Status |
|---|---|---|
| A | Audit dulu (jangan asumsi) | **✅ TUNTAS** — `DOKUMEN_CENTER_AUDIT.md` §1 (bukti per komponen) |
| B | IA 4 kategori | **T1 DIKERJAKAN di repo** (menunggu merge): kolom `document_class` (0133, NULLable, tanpa backfill) + pilih kelas Publik/Anggota/Arsip Internal + badge "Belum terklasifikasi" + filter nav; kelas Mitra BELUM dapat dipilih (#D3/#E5). Klasifikasi = label; akses tetap scope+guard server |
| C | File type policy | **T1+T2 DIKERJAKAN di repo**: dokumen-saja ditegakkan server (`context=dokumen`; media ditolak "gambar/video → Galeri"); sejak **T2** diterima DOC/XLS/PPT (OLE2), ODT/ODS/ODP, CSV (UTF-8 tanpa NUL) & ZIP — masing-masing dgn validator (magic bytes + **validasi struktur ZIP**: path traversal/absolut/NUL/executable/arsip bersarang/enkripsi/ZIP bomb/ZIP64, parser mandiri tanpa dependensi); allowlist GLOBAL tak diubah; **duplikat sha256** terdeteksi terbatas lingkup terlihat (anti bocor §G). Malware scan = **TIDAK ADA, tidak diklaim** (#D2=C — validasi struktur ≠ antivirus) |
| D | UI | **RANCANGAN** (§6 dokumen rancangan) — T4 |
| E | Upload & publication workflow | **RANCANGAN** (review/approval; publik tak langsung terbit) — T3 |
| F | Versioning | **SEBAGIAN ADA** (sekretariat `revision_no`) + rancangan perluasan — T5 |
| G | Search & discovery | **RANCANGAN** — T4; anti-kebocoran = AC wajib |
| H | Gallery separation | **RANCANGAN** — T7 (`/galeri` kini empty-state jujur) |
| I | Security & authorization | **SEBAGIAN Kuat ADA** (server-side, private storage, token berumur+max_downloads, opaque 404) + matrix usulan (§5) + audit log dilengkapi |
| J | Public document SEO | **RANCANGAN** — T8; terikat **#E8** (menunggu user) |
| K | Admin document management | **RANCANGAN** — T6 |
| L | AC 1–15 | **5/15 terpenuhi penuh kini** — test plan §9 |
| M | Laporan 9 bagian | **✅ TUNTAS (dokumen ini + 2 pasangannya)** |

## B. Gap register (bernomor; dikerjakan sesuai tahap §7 rancangan, hanya setelah T0)

| ID | Gap | Tahap | Prasyarat |
|---|---|---|---|
| DG1 | Klasifikasi 4 kategori + metadata wajib (judul/deskripsi/penerbit/tahun/access policy eksplisit) | T1 | #D1 — **SEBAGIAN T1**: kelas+judul+deskripsi masuk; penerbit/tahun/access-policy-eksplisit menyusul T3/T5 (kolom `publisher_label`/`document_date` SUDAH disiapkan 0133) |
| DG2 | Allowlist dokumen-saja; media ditolak dari Pusat Dokumen | T1 | #D8 — **T1 DIKERJAKAN** (server-side, + pesan jujur arah Galeri) |
| DG3 | Magic bytes tipe baru (DOC/XLS/CSV/PPT/ODF) + batas ukuran konfigurabel | T2 | **T2 DIKERJAKAN** (signature OLE2/ZIP/ODF/CSV; batas ukuran tetap 3 MiB — konfigurabel menyusul bila diperlukan) |
| DG4 | Validasi ZIP (path traversal, zip bomb, executable, arsip bersarang) | T2 | #D5 — **T2 DIKERJAKAN di repo** (`src/lib/zip-validation.ts` + `test:dokumen-t2`; ZIP64 ditolak jujur; arsip terenkripsi ditolak jujur) |
| DG5 | Malware scan / penanganan file berbahaya | T2 | **#D2=C DIPUTUSKAN**: TIDAK ADA scanner, TIDAK diklaim; penanganan = allowlist ketat + magic bytes + validasi struktur ZIP + audit (`zip_validated`, `sha256`) |
| DG6 | Deteksi duplikat (sha256 sudah ada) | T2 | — **T2 DIKERJAKAN**: 409 jujur + `allow_duplicate` sadar, HANYA lingkup terlihat pengunggah (anti bocor §G) |
| DG7 | Workflow review→approval→publish; publik tak langsung terbit | T3 | **T3 DIKERJAKAN di repo**: migrasi `0134` (menunggu/disetujui/ditolak/terbit + reviewed_by/at + review_note + published_at; NULLable tanpa backfill) · unggah publik → otomatis `menunggu` · `/api/files/[id]/review` (**pencipta≠pemverifikasi**, tolak wajib bercatatan, audit before/after) · badge/filter/panel aksi UI · **'terbit' = siap kanal publik, TIDAK membuka akses** (render publik = T8/#E8) |
| DG8 | Izin baru `documents:review/approve/publish/manage_internal` + audit lengkap semua operasi | T3 | — **T3 DIKERJAKAN dgn DEVIASI SENGAJA**: namespace **`document_center:review/approve/publish`** (aditif: organization_admin+secretary=review; chair=approve+publish; super_admin wildcard; peran lain ditolak) — BUKAN `documents:*` karena namespace `documents:` SUDAH dipakai register sekretariat (chair `documents:publish`, wildcard `documents:*`) → domain tidak dicampur; `manage_internal` & audit unduh/hapus menyusul; matrix D1 diperbarui sengaja + uji positif/ditolak |
| DG9 | UI search + filter (kategori/format/tahun) + nav 5 kategori + listing/detail lengkap | T4 | **T4 DIKERJAKAN di repo**: pencarian q (judul/nama/deskripsi/penerbit) + filter format & tahun (form GET, tanpa JS wajib) + nav kelas (T1/T3) dipertahankan antar-filter; listing kini menampilkan format+ukuran+tanggal+tahun+pemilik(nama)+penerbit+status akses; detail menampilkan info lengkap (format/ukuran/tanggal/pengunggah/penerbit/akses) + catatan jujur 'Riwayat versi menyusul (T5)'; modul MURNI `src/lib/dokumen-filter.ts` (filter SELALU setelah query berlingkup — anti bocor §G; validasi nilai URL → netral; nav TANPA Mitra #D3); **tanpa tabel/kolom baru** (§M) |
| DG10 | Versioning + rollback utk berkas pusat | T5 | DG1 |
| DG11 | Admin dashboard + bulk aman + histori audit | T6 | DG7–DG9 |
| DG12 | Gallery/Media Center terpisah | T7 | DG2, DG9 |
| DG13 | Halaman detail dokumen publik ber-URL stabil + SEO + filter jenis berkas `/dokumen` | T8 | **#E8** |
| DG14 | Dokumen Mitra (scope organisasi/proyek mitra) | menyusul | **#D3** + #E5 |
| DG15 | Kebijakan retensi & penghapusan (arsip tanpa DROP) | menyusul | register retensi #2 |

## C. KEPUTUSAN — #D1–#D8 **DIPUTUSKAN SEMUA = REKOMENDASI** (user membalas "lanjut", 2026-12-24, setelah tawaran "pakai rekomendasi")

> Gerbang §M DISETUJUI pada saat yang sama → eksekusi bertahap T1–T8 BOLEH berjalan di repo.
> Batas tegas: "lanjut" = izin kerja repo/dokumen — BUKAN izin merge (tetap perlu frasa "merge"
> eksplisit per PR) dan BUKAN izin ubah produksi (penerapan migrasi 0133 = prosedur byte-exact
> dengan izin eksplisit, pola 0132).

| ID | Keputusan | Opsi | Rekomendasi (= DIPUTUSKAN) |
|---|---|---|---|
| #D1 | Model klasifikasi | A kolom aditif di `file_assets` (NULLable, berkas lama "belum terklasifikasi") / B tabel `center_documents` baru | **A** (hindari duplikasi, sesuai §M) |
| #D2 | Malware scan | A layanan eksternal / B ClamAV self-host (infra di luar Vercel — tak tersedia) / C jujur tanpa scanner + allowlist ketat + audit | **C** sementara (mandat: "sesuai konfigurasi"; jangan klaim ada) |
| #D3 | Dokumen Mitra | bangun sekarang (butuh data mitra/proyek) / tunda setelah #E5 Partner Workspace jelas | **tunda** sampai #E5 |
| #D4 | Retensi & penghapusan | ikut register retensi dokumen #2 yang masih menunggu | gabung keputusan tsb |
| #D5 | Dukungan ZIP | A dukung dgn validasi ketat (DG4) / B tolak ZIP dgn pesan jujur (mandat mencantumkan ZIP — perluasan menyusul) | **A bertahap**: jika T2 siap, jika belum B jujur |
| #D6 | Penempatan domain | perluasan D6 (Sekretariat & Dokumen) / ADR domain baru Pusat Dokumen | **perluasan D6 + ADR catatan** (12 domain tetap) |
| #D7 | Kebijakan berbagi tautan | durasi & max_downloads kini (sudah ada) — tetapkan nilai resmi + siapa boleh `files:share` | pertahankan mekanisme, tetapkan angka via user |
| #D8 | Nasib berkas media lama di Pusat Berkas | A biarkan (layanan bersama; tak tampil sbg dokumen) / B migrasi kategori ke Gallery saat T7 | **A lalu B** (tanpa penghapusan) |

## D. Hubungan dengan keputusan lain

- **#E8 (menunggu user)** — kriteria konten dari user (PDF/Word/Excel/ZIP; gambar/video = galeri)
  **sudah diadopsi** ke §C rancangan ini; T8 = eksekusi #E8 bila diputuskan A.
- **#E5 Partner Workspace** — DG14/#D3 menunggu kejelasan ini.
- Register retensi (#2 prioritas) — #D4 bergabung ke sana.

## E. Aturan mengikat selama eksekusi nanti

1. Tanpa persetujuan eksplisit: jangan ubah produksi / merge / deploy.
2. Jangan hapus data; jangan migrasi destruktif (arsip, bukan DELETE); auth V9 tetap.
3. Jangan membuat tabel/bucket duplikat; pakai `file_assets`/`secretariat_documents` yang ada.
4. Klasifikasi ≠ akses — penegakan server-side; menu hanya cermin, bukan penjaga.
5. Jangan klaim pemindaian malware bila tidak berjalan (AC4 = jujur).
6. Setiap tahap: tes `scripts/test-*.mjs` + gate lengkap + verifikasi runtime pasca-merge.

## E. Status migrasi produksi 0133/0134 — DITUNDA ATAS PERMINTAAN USER (2026-12-24)

User: "saya cukup disini" (2026-12-24, setelah 4 run workflow migrasi gagal-aman). **Keputusan: eksekusi DIHENTIKAN; tidak ada tindak lanjut otomatis.**

Fakta yang tercatat (jujur):
- Kode T1+T2+T3 SUDAH merged & ter-deploy (PR #329 `b665b01`, #330 `259fde5`, #331 `c48318b`, #332 `3082d56`, #333 `2400308`) — aman dalam **mode kompatibilitas pra-migrasi** (probe `information_schema` + fallback jujur; terbukti auto-deploy aman).
- Fitur yang BELUM aktif di produksi sampai migrasi masuk: pemilih kelas, filter/nav klasifikasi, badge "Belum terklasifikasi", alur review (0133/0134 belum dieksekusi). Halaman menampilkan catatan jujur "menunggu migrasi" — bukan kerusakan.
- Riwayat 4 run `migrasi-produksi.yml` (semua GAGAL-AMAN sebelum menyentuh skema; `ON_ERROR_STOP`; idempoten; NOL perubahan data): `51620821326` (secret absen), `51621500633` (secret absen), `51622523708` (pra-cek OK via SUPABASE_DB_URL runtime → eksekusi SQL gagal — dugaan kuat: user runtime tak berhak DDL), `51623628872`+`51624588978` (setelah user memasang `MIGRASI_DB_URL` owner → tersambung ke DATABASE YANG SALAH: `relation "v9.schema_migrations" does not exist` — nama database di string owner ≠ milik `V9_DATABASE_URL`).
- Klarifikasi penting utk user (tercatat): env Vercel aplikasi TIDAK pernah diminta diubah dan TIDAK tersentuh; secret GitHub Actions bersifat terpisah dan tidak dapat memengaruhi data produksi; workflow hanya berjalan bila dipicu manual.
- Untuk melanjutkan kelak (pemicu: user berkata "lanjut migrasi"): betulkan segmen nama database pada secret `MIGRASI_DB_URL` agar sama dengan `V9_DATABASE_URL`, lalu dispatch `migrasi-produksi.yml` (0133 lalu 0134) — kit lengkap: `docs/operasi/KIT-MIGRASI-0133-0134.md`. Alternatif: tempel SQL kit di Neon SQL Editor.

## F. EKSEKUSI 0133 + 0134 BERHASIL DI PRODUKSI (2026-12-24, malam) — MENUTUP §E

Pemicu: user "lanjut migrasi". Jalur eksekusi FINAL (setelah 6 run CI gagal-aman yg semua tercatat di §E): **connector Supabase `execute_query`** (aktif di sesi; berjalan sebagai role `postgres` = PEMILIK). Izin user: delegasi eksplisit ("migrasi 0133 saya serahkan ke anda…", lalu "lanjut migrasi"). Eksekusi byte-exact dari berkas repo, ADITIF-idempoten, tanpa DROP/backfill.

**KOREKSI FAKTA PENTING (jujur, menggantikan asumsi lama):** database produksi aplikasi = **Supabase** (project `srikandi-buana`, ref `oscfapuuaeddqslahfme`, host `db.…supabase.co`, region ap-southeast-1; `V9_DATABASE_URL` menunjuk ke sana; `SUPABASE_DB_URL` = secret GitHub yg nilainya sama — terbukti pra-cek pernah sukses + komentar workflow keep-supabase-awake). **BUKAN Neon** — arahan saya sebelumnya kepada user utk mengambil string "owner" dari dashboard Neon KELIRU (ingat proyek Neon = koneksi lama, konsisten dgn item register #4 "Disconnect Neon"). User sempat menempel secret `MIGRASI_DB_URL` berisi string Neon (klaster berbeda) — TIDAK berbahaya (workflow manual-saja) dan kini tidak diperlukan; boleh dihapus user kapan saja.

**Bukti eksekusi (query verifikasi nyata, project oscfapuuaeddqslahfme, db `postgres`, user `postgres`):**
- Pra-cek: ledger 138 baris berakhir `0132_arsip_skema_lama_tanpa_drop.sql`; `file_assets`=7; audit terakhir 2026-12-23; 0133/0134 belum ada → identitas produksi TERKONFIRMASI.
- **0133**: dieksekusi sukses → 5 kolom (`description,document_class,document_date,publisher_label,title`) + 3 CHECK + index parsial + ledger `0133_document_center_classification.sql`=1; `terklasifikasi=0 / total=7` (tanpa backfill — sesuai #D1).
- **0134**: dieksekusi sukses → 5 kolom (`published_at,review_note,review_status,reviewed_at,reviewed_by`) + 2 CHECK + index antrean + ledger=1; `dalam_review=0 / total=7`.
- Aplikasi: `/api/healthz` = `ok dbMs=32 region=sin1`; `/app/berkas` tanpa login → redirect mulus ke `/masuk` (bukan 500). Kode T1–T3 (sudah ter-deploy) mem-probe kolom PER PERMINTAAN → **fitur klasifikasi (pilih kelas, filter nav, badge "Belum terklasifikasi") + alur review (publik → menunggu; setujui/tolak/terbitkan; pencipta≠pemverifikasi) AKTIF untuk akun berizin TANPA redeploy**.

Kini mandat Document Center: **T1+T2+T3 merged, ter-deploy, DAN aktif penuh di produksi.** Sisa: T4–T8 (rancangan §7) + #E8 + DP lain. Kit CI (`migrasi-produksi.yml`) tetap tersimpan sbg jalur cadangan (kini dgn koreksi-diri + anotasi); secret `MIGRASI_DB_URL` (string Neon) boleh dihapus.

## G. Redesign tahap 1 — status repo 2026-11-30 (BELUM merge/deploy)

Perintah user `lanjut redesign` ditindaklanjuti bertahap, tanpa mengubah produksi/DB/izin:
- **Pusat Berkas:** mode Daftar/Grid dikendalikan oleh URL (`normalizeDocumentView`, `?tampilan=grid`), filter/reset mempertahankan mode; detail semua format tetap melalui guard akses. PDF/gambar = pratinjau inline; format lain = metadata + unduhan dengan penjelasan jujur, bukan 404 atau pratinjau palsu. Dialog **Ubah judul** hanya mengubah metadata dengan guard owner/`files:manage` + audit; `file_name`/isi tidak disentuh.
- **Portal Eksternal:** penerima mendapat kartu `Aktivitas akses Anda` dari `audit_events` yang difilter organisasi, jenis grant, dan audiensnya; tidak membuka purpose, aktor, dataset lain, atau isi data. Review dokumen mengirim notifikasi ke pengunggah yang bukan pelaku melalui `kirimNotifikasi`; delivery push belum diverifikasi.
- **Bukti:** `test:dokumen-search`, `test:dokumen-rename`, `test:workspace-ui`, `test:portal-grants` (PGlite + isolasi audiens), seluruh gate mandat, parity 140=140, typecheck, dan `next build` lokal sukses. Render login-aware produksi dan QA perangkat belum diverifikasi.
- **Belum dikerjakan:** delete/versioning; tidak ada tombol palsu untuk fitur tersebut. Rename judul metadata dan sumber notifikasi review sudah di repo. Tidak ada DDL, hapus data, atau pelebaran permission.
