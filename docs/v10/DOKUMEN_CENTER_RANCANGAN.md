# DOKUMEN_CENTER_RANCANGAN.md — Mandat "Document Center & Digital Archive Reconstruction" — Laporan 4–9 (Rancangan)

> V10 · 2026-12-24 · **Pass 1 — rancangan untuk DISETUJUI, belum diimplementasikan** (§M).
> Bukti & gap: [`DOKUMEN_CENTER_AUDIT.md`](./DOKUMEN_CENTER_AUDIT.md) · register:
> [`../publik/REGISTER_EKSEKUSI_DOKUMEN.md`](../publik/REGISTER_EKSEKUSI_DOKUMEN.md).
> Prinsip §M dipatuhi: **tidak ada tabel/bucket/sistem duplikat** — semua rancangan di atas
> `v9.file_assets` (+`file_blobs`/`file_share_links`) dan `v9.secretariat_documents` yang ADA.
> Aturan tetap: migrasi 0122+ idempoten/aditif/self-registration, GRANT → `v9_app`, auth V9
> tetap, modular monolith 12 domain (perubahan domain = ADR), setiap tahap = tes.

---

## 4. Data model & storage design (≥2 alternatif — aturan tetap)

**Dipertahankan (jangan diduplikasi):** `file_assets` (identitas berkas + storage ref +
sha256 + scope) · `file_blobs`/Cloudinary `authenticated` (storage privat) · `file_share_links`
(tautan berumur + max_downloads) · `secretariat_documents(+_files)` (register dokumen +
versioning + endorsement D6).

**Alternatif A (rekomendasi) — perluasan aditif `file_assets` + tabel klasifikasi tipis:**
- Migrasi baru (mis. `0133_document_center_classification.sql`): tambah kolom
  `file_assets.document_class text NULL CHECK (document_class IN ('publik','anggota','mitra','internal'))`,
  `review_status text NULL CHECK (review_status IN ('draft','review','approved','published','archived'))`,
  `title`, `description`, `publisher_label`, `document_date` — semuanya **NULLable**
  (baris lama tetap sah; backfill bertahap); + tabel kecil `file_asset_revisions`
  (asset_id, revision_no, file_name, size_bytes, sha256, note, uploaded_by, created_at —
  **meniru pola `secretariat_document_files.revision_no` yang sudah terbukti**) dan
  `file_asset_audit` bila audit terpusat belum mencakup (perlu audit §I dulu).
- Kelebihan: satu sumber berkas, nol duplikasi, layanan bersama lain (chat/profil/citra)
  TIDAK terusik (kolom NULL). Kekurangan: tabel bersama bertambah kolom.

**Alternatif B — tabel `center_documents` baru 1:1 menunjuk `file_assets`:**
- Kelebihan: batas domain bersih (Pusat Dokumen terpisah dari layanan berkas bersama).
- Kekurangan: dua sumber metadata untuk satu berkas; sinkronisasi; risiko duplikasi yang
  justru dilarang mandat §M.

**Rekomendasi: A.** Apa pun pilihannya, **media tidak dimigrasi paksa**: berkas lama
(chat/profil/citra/kabar/galeri) tetap di tempatnya; Pusat Berkas hanya MENAMPILKAN
berkas berklasifikasi dokumen (filter), Gallery menampilkan berkas berklasifikasi media.

**Kebijakan jenis berkas (§C — menjawab "berkas acak"):**
- Allowlist Pusat Dokumen: PDF, DOCX, DOC, XLSX, XLS, CSV, PPTX, PPT, ODT, ODS, ZIP.
- Media (JPG/PNG/WEBP/GIF/MP4/MOV) **ditolak sebagai jenis utama** di Pusat Dokumen —
  dialihkan ke Gallery/Media Center. Pengecualian mandat: **gambar sampul/thumbnail**
  diperbolehkan sebagai representasi (kolom `thumbnail_asset_id`).
- Validasi berlapis: allowlist MIME + ekstensi cocok + **magic bytes per tipe baru**
  (DOC/XLS = D0 CF 11 E0; ODF = PK\x03\x04 + mimetype entry; CSV = heuristik jujur) +
  batas ukuran konfigurabel (env/konfigurasi, bukan hardcode) + sanitasi nama (sudah ada).
- **ZIP:** divalidasi SEBELUM boleh diunduh/ekstrak — cek path traversal (`../`, path
  absolut, drive letter), **zip bomb** (rasio kompresi & jumlah entri & total ukuran
  ekstrak dibatasi), tolak executable (.exe/.bat/.cmd/.sh/.dll/.js ber-ext ganda), tolak
  arsip bersarang berlebihan. **Belum ada sama sekali kini → dikerjakan sebagai modul
  kecil teruji (fixture ZIP jahat di test).**
- **Malware scan — DECISION PENDING #D2** (lihat register): opsi (a) layanan eksternal
  berbayar/API (butuh kredensial & biaya), (b) ClamAV/self-host (butuh infrastruktur di
  luar Vercel — tak tersedia kini), (c) **jujur tanpa scanner otomatis + karantina
  manual + pembatasan tipe ketat + audit** (rekomendasi sementara; mandat sendiri mengizinkan
  "sesuai konfigurasi" — yang penting tidak mengklaim ada padahal tidak).
- Duplikat: `sha256` SUDAH disimpan → tambah **deteksi duplikat** (info "berkas identik
  sudah ada" + opsi tautkan, bukan penolakan diam-diam).
- Retensi/penghapusan: `status='archived'` (pola arsip tanpa DROP, ADR-008 MIGRATE) +
  kebijakan retensi = menunggu user (kait register retensi #2).

## 5. Authorization matrix (usulan — penegakan SERVER-SIDE, bukan sembunyi tombol)

Legenda: ✔ diizinkan · ✖ ditolak · (k) butuh klasifikasi/scope cocok · (r) sesuai role.

| Operasi | Tamu | Anggota | Pengurus/Sekretaris | Admin Org | Mitra (org/proyek) |
|---|---|---|---|---|---|
| Lihat daftar dokumen | hanya `publik` via `/dokumen` | `publik`+`anggota`(k) | +`internal` sesuai `secretariat:read`(r) | semua org-nya | hanya `mitra` pada proyek/org-nya (k) |
| Detail + preview | `publik` saja (format didukung) | ✔ sesuai akses | ✔ | ✔ | (k) |
| Unduh | `publik` (jalur `final`+`publik` — sudah benar) | ✔ sesuai akses | ✔ | ✔ | (k) |
| Unggah | ✖ | ✔ (kuota/tipe sesuai kelas `anggota`/`self`) | ✔ (semua kelas kecuali publik tanpa approval) | ✔ | ✔ terbatas kelas `mitra` proyeknya |
| Review/Approval/Publish | ✖ | ✖ | (r) `documents:review`/`documents:approve` (izin baru, aditif) | ✔ + `documents:publish` | ✖ |
| Hapus/arsipkan/cabut berbagi | ✖ | milik sendiri sesuai kebijakan | (r) | ✔ | ✖ |

Izin baru (usulan, aditif, tidak mengubah auth V9): `documents:review`, `documents:approve`,
`documents:publish`, `documents:manage_internal` — dipetakan ke role existing lewat
`permissionsFor` (pola D1) + audit setiap operasi. **Dokumen Mitra** = scope organisasi
mitra + proyek; prasyarat data mitra/proyek yang saat ini belum punya konsep dokumen
(kait #E5/DP #D3). Menu UI menyesuaikan hak, TETAPI guard server tetap otoritatif.

## 6. UI/UX specification (ringkas; detail per halaman saat siap-koding)

- **Header** `/app/berkas`: judul+deskripsi · **Search** (judul/deskripsi/kategori/penerbit/
  kata kunci) · **Filter** kategori, format, tahun · tombol Unggah **hanya role berwenang**.
- **Navigasi** 5 menu (Semua/Publik/Anggota/Mitra/Arsip Internal) — tampil sesuai hak;
  server tetap menyaring.
- **Listing** per item: ikon format · judul · deskripsi singkat · kategori · format · ukuran ·
  tanggal publikasi/pembaruan · pemilik/penerbit · nomor versi · status publikasi · status
  akses. Aksi: Detail · Preview (bila didukung) · Unduh (bila berhak) · Salin tautan (bila
  diizinkan) · Bagikan sesuai kebijakan. **Aksi yang tak dapat digunakan tidak dirender.**
- **Detail**: nama+deskripsi lengkap · penerbit · kategori · format · ukuran · tanggal · versi
  · riwayat revisi · preview aman (PDF/gambar; format lain = info berkas + unduh) · unduh ·
  **info hak akses** ("siapa yang dapat mengakses, dan mengapa Anda bisa").
- **Workflow unggah** (§E): Upload → Validasi → (Scan sesuai konfigurasi #D2) → Metadata →
  Klasifikasi → Review → Approval → Publish / Simpan Internal. **Dokumen publik TIDAK
  pernah langsung terbit hanya karena terunggah** — `review_status` + izin approval.
- **Mobile & desktop**: pola responsif `sb-shell` yang sudah ada + target sentuh ≥44px +
  empty/error state jujur (komponen `@/components/ui` — pakai ulang, jangan baru).
- Selaras aturan UX permanen: tanpa tombol dekoratif, angka = query nyata, tanpa notifikasi
  tanpa sumber kejadian, WCAG 2.2 AA.

## 7. Implementation plan (bertahap; tiap tahap = PR kecil + uji + gate; TANPA lompat tahap)

> **Status implementasi (2026-12-24, diverifikasi terhadap kode & gate):**
> **T1 DIKERJAKAN & merged** (#329 `b665b01`): migrasi `0133` (kolom klasifikasi NULLable, tanpa backfill), dokumen-saja server (`context=dokumen`, media→Galeri jujur), pilih kelas Publik/Anggota/Arsip Internal (Mitra tidak dirender, #D3), judul/deskripsi, badge "Belum terklasifikasi" + filter nav, kompatibilitas pra-migrasi (probe `information_schema` + fallback jujur — aman auto-deploy).
> **T2 DIKERJAKAN & merged** (#330 `259fde5`): `src/lib/zip-validation.ts` (parser struktur ZIP mandiri tanpa dependensi: traversal/absolut/NUL/executable/arsip bersarang/enkripsi/ZIP bomb/ZIP64 ditolak jujur), signature OLE2/ZIP/ODF/CSV, allowlist dokumen diperluas SEIRING validator hadir (#D5=A), OOXML ikut divalidasi strukturnya, duplikat sha256 terbatas lingkup terlihat (anti bocor §G) + `allow_duplicate` sadar — **tanpa migrasi baru** (§M). **Malware scan TIDAK ADA dan TIDAK diklaim** (#D2=C).
> **T3 DIKERJAKAN di repo (menunggu merge)**: migrasi `0134_document_review_workflow.sql` (aditif tanpa backfill; menunggu/disetujui/ditolak/terbit + reviewed_by/at + review_note wajib saat menolak + published_at); unggah kelas publik → otomatis `menunggu` (mandat §E: tidak langsung terbit); `/api/files/[id]/review` dgn **pencipta≠pemverifikasi** + audit before/after; UI badge/filter/panel aksi. **Deviasi sengaja dari §5**: izin baru = namespace **`document_center:review/approve/publish`** (organization_admin+secretary=review; chair=approve+publish; super_admin wildcard) — BUKAN `documents:*` krn namespace `documents:` SUDAH dipakai register sekretariat (temuan saat implementasi; domain tidak dicampur; matrix D1 diperbarui sengaja + uji positif/ditolak). **"terbit" = siap kanal publik, TIDAK membuka akses**; render publik dari `file_assets` tetap belum ada sampai T8/#E8 (asersi uji: `dokumen-data.ts` tak menyentuh `file_assets`).
> **0133+0134 TEREKSEKUSI DI PRODUKSI (2026-12-24 malam)** via connector Supabase `execute_query` (role `postgres`=owner) — bukti di register §F; koreksi fakta: DB produksi = **Supabase** `oscfapuuaeddqslahfme`, bukan Neon. **T4 DIKERJAKAN di repo (menunggu merge):** `src/lib/dokumen-filter.ts` (murni, teruji) — pencarian q + filter format/tahun + kelas digabung SETELAH query berlingkup (anti bocor §G); form GET tanpa JS wajib; listing/detail lengkap (format/ukuran/tanggal/tahun/pemilik/penerbit/akses); nav tetap tanpa Mitra (#D3); tanpa migrasi/tabel baru. Bukti: `test:dokumen-search` PASS + seluruh gate lama hijau.

| Tahap | Isi | Prasyarat | Uji wajib |
|---|---|---|---|
| T0 | **Persetujuan dokumen ini + DP #D1–#D8** | user | — |
| T1 | Klasifikasi 4 kategori + metadata inti + allowlist **dokumen-saja** di Pusat Berkas (kolom aditif 0133; media eksisting tak terusik) | T0 (#D1, #D8) | perluasan `verify-file-center-contract` + uji baru klasifikasi/allowlist |
| T2 | Keamanan unggahan: magic bytes tipe baru + **validasi ZIP** + deteksi duplikat + batas ukuran konfigurabel | T0 (#D5) | uji ZIP jahat (traversal/zip-bomb/exec), magic bytes per tipe |
| T3 | Workflow review/approval/publish + izin baru + audit lengkap (unggah/unduh/share/publish/arsip) | T0 | uji transisi status (tak bisa lompat ke published), uji izin, uji audit |
| T4 | UI: search + filter + nav 5 kategori + listing/detail sesuai §6 | T1–T3 | uji kontrak sumber + uji akses per peran |
| T5 | Versioning + rollback (pola `revision_no` sekretariat) | T1 | uji riwayat + rollback |
| T6 | Admin dashboard (§K) + bulk action aman + histori audit | T3–T4 | uji angka = query, uji bulk role-gated |
| T7 | **Gallery/Media Center terpisah** (`/app/galeri` + `/galeri` publik — kini empty state jujur) + pemindahan tampilan media dari Pusat Berkas | T1, T4 | uji pemisahan (§H) + uji privasi galeri (notice izin sudah ada) |
| T8 | Dokumen publik: halaman detail ber-URL stabil + SEO + **filter jenis berkas `/dokumen` + audit data produksi** | #E8 diputuskan user | uji anti-kebocoran + uji allowlist |

Setiap tahap: `typecheck` + `verify:legacy-free` + parity tool (bila migrasi) + tes terkait
+ smoke produksi pasca-merge. **Build success ≠ aplikasi sehat** — verifikasi runtime wajib.

## 8. Migration plan

- Migrasi baru bernomor **0123+ (bebas berikutnya saat eksekusi)**, idempoten (`IF NOT
  EXISTS`), aditif (kolom NULLable / tabel baru tanpa menyentuh yang lama), self-registration
  `v9.schema_migrations`, GRANT → `v9_app` seperlunya, **tanpa DROP/DELETE** (ADR-008 MIGRATE).
- **Backfill jujur:** berkas lama `file_assets` → `document_class='internal'` **atau**
  dibiarkan NULL = "belum terklasifikasi" dan **tidak tampil di mana pun selain pemiliknya**
  sampai diklasifikasikan (rekomendasi: NULL + antrean klasifikasi di admin — jangan menebak
  publik/anggota secara massal!).
- Dokumen sekretariat lama: **tidak dimigrasi** — Pusat Berkas MENAMPILKAN-nya via integrasi
  (pola coupling yang sudah ada di query `/app/berkas` kini: NOT EXISTS dokumen non-final/
  non-publik). Unifikasi penuh = keputusan ADR terpisah (#D6).
- Rollback: kolom NULLable tak mengubah perilaku lama; setiap tahap punya jalur revert PR;
  data tidak pernah dihapus (arsip, bukan DELETE).

## 9. Test plan (AC mandat §L 1–15 → uji nyata; setiap fitur = `scripts/test-*.mjs`)

| AC | Uji | Ada/baru |
|---|---|---|
| 1 Klasifikasi | `test-dokumen-klasifikasi.mjs` (transisi kelas, akses per kelas) | BARU |
| 2 Format divalidasi | perluasan `verify-file-center-contract` + magic bytes per tipe baru | SEBAGIAN ADA |
| 3 Upload berjalan | `verify-cloudinary-file-service` + uji jalur blob DB | ADA |
| 4 Security scan sesuai konfigurasi | uji eksplisit: **tanpa scanner = dikatakan apa adanya** (bukan lulus palsu); bila #D2 memilih scanner → uji integrasinya | BARU (jujur) |
| 5 Metadata tersimpan | uji round-trip metadata wajib | BARU |
| 6 Approval workflow | uji draft→review→approved→published + **lompat status DITOLAK** + publik tak langsung terbit | BARU |
| 7 Preview | uji PDF/gambar; format lain = info+unduh (bukan preview palsu) | SEBAGIAN ADA |
| 8 Unduh ikut hak | uji matriks unduh per peran/kelas (lanjutan guard kategori existing) | SEBAGIAN ADA |
| 9 Dokumen privat tak dapat diakses publik | uji unduh langsung tanpa sesi → 404 opaque; `robots` tak melindungi (memang bukan mekanisme) | SEBAGIAN ADA + perluasan |
| 10 Pencarian tak membocorkan privat | uji: kata kunci dokumen privat → hasil kosong, nama/URL/metadata tak muncul | BARU |
| 11 Versioning+histori | uji revisi baru, riwayat utuh, rollback versi | BARU |
| 12 Gallery tak tercampur | uji: unggahan media ditolak Pusat Dokumen; Gallery terpisah rute & daftar | BARU |
| 13 Audit log | uji setiap operasi tercatat (unggah/unduh/share/publish/arsip) | SEBAGIAN (unggah ADA) |
| 14 Mobile+desktop | QA checklist perangkat (kait `MOBILE_QA_CHECKLIST.md`) + kontrak kelas responsif | SEBAGIAN (catatan: keluarga `responsive-test` = base-fail sandbox; jalankan di CI-lokal/user) |
| 15 Skenario keamanan & fungsi | suite T1–T8 di atas + regresi D6 (`test-document-endorsements`) + `test:public-traceability` + legacy-free + parity | RANGKAIAN |

> **ARAH REDESIGN UX (2026-12-24, prompt user + 4 gambar):** Pusat Berkas = *Document Management Workspace*; Portal Eksternal = *Partner Collaboration Workspace* — **dua produk pengalaman berbeda dalam satu ekosistem** (keputusan user §5). Angka pada mockup = ILUSTRASI (aturan tetap: dilarang angka dashboard statis/data simulasi); kelas Mitra dokumen tetap ditunda (#D3/#E5); malware scan tidak diklaim (#D2=C); gambar/video = galeri (#E8). **Tahap 0 (pass konsistensi visual) SELESAI** — lihat RINGKASAN Langkah 95. **Redesign tahap 1 di repo (belum merge/deploy):** grid/list berbasis URL yang nyata, detail metadata untuk semua format dengan fallback jujur untuk format non-preview, dan aktivitas portal penerima yang diisolasi per audiens — lihat RINGKASAN Langkah 96. Rename judul metadata dan notifikasi review sudah diimplementasikan di repo (delivery push belum diverifikasi); delete/versioning belum diimplementasikan dan tidak dirender sebagai fitur aktif. Prinsip tetap tanpa tombol tanpa fungsi, tanpa data simulasi, tanpa pelebaran permission.
