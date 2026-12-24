# DOKUMEN_CENTER_AUDIT.md — Mandat "Document Center & Digital Archive Reconstruction" — Laporan 1–3 (Audit, Gap Analysis, Target IA)

> V10 · 2026-12-24 · **Pass 1 — laporan saja, BELUM ada implementasi** (sesuai §M:
> *"Setelah hasil audit dan rancangan disetujui, implementasikan secara bertahap"*).
> Semua pernyataan = bukti pembacaan kode per commit main `30b4ee8`. Pasangan:
> [`DOKUMEN_CENTER_RANCANGAN.md`](./DOKUMEN_CENTER_RANCANGAN.md) (laporan 4–9) ·
> [`../publik/REGISTER_EKSEKUSI_DOKUMEN.md`](../publik/REGISTER_EKSEKUSI_DOKUMEN.md).
>
> **Temuan framing (jujur, mengubah dasar mandat §A):** infrastruktur berkas SUDAH jauh
> lebih tertata daripada asumsi "penampungan file acak" — validasi magic bytes, penyimpanan
> privat, otorisasi sadar-kategori, tautan berbagi berumur+berbatas-unduh, versioning dokumen
> sekretariat, dan audit unggah SUDAH ADA. Yang benar-benar "acak" = **campuran media+dokumen
> dalam satu allowlist & satu daftar tanpa klasifikasi** — persis keluhan user. Rancangan
> karena itu = **PENATAAN di atas infrastruktur ada, bukan sistem baru** (sesuai §M:
> *"Jangan membuat tabel baru, bucket baru, atau sistem penyimpanan duplikat sebelum
> memeriksa infrastruktur yang sudah tersedia"*).

---

## 1. Current-state audit (bukti per komponen)

### 1.1 Rute & permukaan

| Permukaan | Bukti | Isi nyata |
|---|---|---|
| `/app/berkas` "Pusat Berkas" | `src/app/app/(area)/berkas/page.tsx` | Daftar datar `v9.file_assets` (maks 200), 3 kartu statistik **dari query nyata** (jumlah, total MiB, pribadi/bidang-organisasi), unggah (izin `files:upload`), aksi Unduh/Buka-cetak/Bagikan **sesuai hak** |
| `/app/berkas/[id]` | `berkas/[id]/page.tsx` | Detail + preview (`FilePreviewClient`) — hanya PDF/gambar; guard lingkup self/organization/field |
| `/app/(launcher)/dokumen` | `(launcher)/dokumen/page.tsx` | "Dokumen" — daftar dokumen publik via `loadDokumenPublik` (`final`+`publik`) |
| `/app/(area)/sekretariat/dokumen` + `pengurus/dokumen` | ada | Register dokumen sekretariat (domain D6) |
| `/dokumen` (publik) | `(public)/dokumen/page.tsx` | Halaman publik — **di-belakang redirect → `/app/dokumen`** (keputusan 2026-12-09; **#E8 menunggu user**) |
| `/galeri` (publik) | `(public)/galeri/page.tsx` | **Empty state jujur** ("Belum ada foto atau video yang tampil") + notice perlindungan privasi — belum ada modul pengelolaan media |

### 1.2 Database & storage (TIDAK perlu tabel/bucket baru — sudah ada)

| Objek | Bukti | Kemampuan |
|---|---|---|
| `v9.file_assets` (0043) | `db/migrations/0043_shared_cloudinary_file_service.sql` | id, organization_id, uploaded_by, **category** (teks bebas ≤60), **scope_kind** (self/field/organization) + scope_ref, file_name, **mime_type**, size_bytes, **sha256**, status, kolom Cloudinary (asset_id/public_id/resource_type/**delivery_type `authenticated`**/version) |
| `v9.file_share_links` (0043) | idem | **token hash SHA-256, `expires_at`, `max_downloads`** — tautan berbagi berumur + berbatas unduhan |
| `v9.file_blobs` (0072) | `0072_file_blob_storage.sql` | **Penyimpanan blob DB** (fallback ketika Cloudinary tak terkonfigurasi — register #12: `CLOUDINARY_*` belum terisi di Vercel → **jalur produksi kini = blob DB**; banner "Cloudinary privat" perlu diluruskan/diperiksa) |
| `v9.secretariat_documents` + `secretariat_document_files` (0008) | `0008_secretariat_document_register_and_files.sql` | **status `draft|final|arsip`**, **visibility `publik|internal|terbatas` (default `internal`)**, kategori terstruktur (laporan/SK/SOP/surat/notulen/publikasi), **`revision_no` = VERSIONING ADA**, document_date, owner_label |
| Keterhubungan | 0071/0075/0079/0085/0102/0118 | `file_assets` = layanan berkas BersAMA seluruh aplikasi (foto profil, lampiran kabar, chat, tugas, bukti bayar, citra lahan) |

### 1.3 Validasi unggahan (sudah kuat)

`src/lib/cloudinary-files.ts`: `MAX_FILE_BYTES` 3 MiB · `isAllowedFile` = **allowlist MIME**
(pdf, jpeg, png, webp, docx, xlsx, pptx, mp4) · **`verifyFileSignature` = VALIDASI MAGIC
BYTES** per tipe (%PDF-, JPEG ffd8ff, PNG signature, RIFF+WEBP, PK\x03\x04 utk OOXML,
`ftyp` utk mp4) — "jangan percayai ekstensi" **SUDAH DIPRAKTIKKAN** · `sanitizeStoredFileName`
· `sha256Hex`. **Kelemahan yang persis dikeluhkan user:** allowlist & `accept` unggah
(`.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx,.mp4`) **mencampur media dengan dokumen**;
ZIP/DOC/XLS/CSV/PPT/ODT/ODS belum didukung; **validasi ZIP & malware scan BELUM ADA**.

### 1.4 Otorisasi (server-side, sudah sadar-kategori)

- Unggah `/api/files` POST: `can("files:upload")`; `scope_kind` divalidasi — `organization`
  butuh `files:manage`, `field` butuh `identity.field`; sha256 disimpan; **audit CTE** unggah.
- Unduh `/api/files/[id]`: guard **per kategori** — foto profil/banner = sesama anggota;
  chat/foto grup = peserta thread; `citra-lahan` = `field:<bidang>:read`; `bukti-bayar` =
  pengunggah + `field:usaha:business:write`; `qris` = pembaca usaha; `task_attachment` =
  lingkup bidang; selain itu = aturan scope; **404 opaque + `no-store` + `nosniff`** —
  URL langsung tidak membocorkan keberadaan berkas.
- Bagikan `/api/files/[id]/share`: izin `files:share`; token 43-char base64url; **hash
  disimpan; `expires_at`; `max_downloads`**; pencabutan tautan ada.
- Dokumen publik `/api/secretariat/documents/[id]/file`: **tamu BOLEH unduh** untuk
  `final`+`publik` (tanpa login); `internal` = `secretariat:read` seorganisasi; `terbatas`
  = daftar role pengurus inti; `arsip` = 404; UUID divalidasi; opaque — **desain sudah benar**.

### 1.5 Uji yang sudah ada (warisan berharga)

`verify-file-center-contract.mjs` (21 asersi kontrak sumber Pusat Berkas) ·
`verify-cloudinary-file-service.mjs` · `test-document-archive.mjs` ·
`test-document-endorsements.mjs` (D6) · `test-field-documents.mjs` · `test-ocr-dokumen.mjs` ·
`verify-secretariat-document-generator.mjs` · `test:public-traceability` · `verify:legacy-free`.
**Belum ada:** uji ZIP berbahaya, uji kebocoran dokumen privat via pencarian, uji versioning
rollback, uji audit trail unduh/hapus, uji preview docx/xlsx.

---

## 2. Gap analysis terhadap mandat §A–§L

| § | Tuntutan mandat | Status (bukti §1) | Gap inti |
|---|---|---|---|
| B IA 4 kategori | Publik / Anggota / Mitra / Arsip Internal; **klasifikasi ≠ kebijakan akses** | SEBAGIAN — kini: `scope_kind` (akses) + `category` bebas (label) di Pusat Berkas; `visibility` (publik/internal/terbatas) **di modul terpisah** (sekretariat) | Klasifikasi 4 kategori belum ada; **Dokumen Mitra per organisasi/proyek BELUM ADA** (tak ada MoU/PKS/partner-scoped docs — grep kosong) |
| C File type policy | Dokumen saja (PDF/DOCX/DOC/XLSX/XLS/CSV/PPTX/PPT/ODT/ODS/ZIP); media → Gallery; allowlist MIME+ekstensi; batas ukuran konfigurabel; magic bytes; malware scan; file berbahaya; sanitasi nama; duplikat; validasi ZIP; retensi | SEBAGIAN Kuat — allowlist+magic bytes+sanitasi+batas ADA; **tapi campur media** (jpg/png/webp/mp4); | DOC/XLS/CSV/PPT/ODT/ODS/ZIP belum didukung; **validasi ZIP belum ada**; **malware scan belum ada**; **duplikat: sha256 disimpan, logika dedupe belum ada**; retensi/penghapusan = kebijakan belum ada (kait register retensi #2) |
| D UI | Header+search+filter kategori/format/tahun; nav 5 menu sesuai hak; listing 9 field + 5 aksi; detail lengkap; "jangan tampilkan aksi yang tak dapat digunakan" | SEBAGIAN — aksi sudah role-aware ✔; ikon/nama/kategori/ukuran/tanggal/lingkup tampil | **Tanpa search & filter** (daftar datar, cap 200); listing tanpa deskripsi/penerbit/versi/status publikasi; detail minim (hanya PDF/gambar; tanpa riwayat versi & info akses); nav 5 kategori belum ada |
| E Workflow | Upload → Validasi → Scan → Metadata → Klasifikasi → Review → Approval → Publish/Internal; **dokumen publik tak langsung terbit** | SEBAGIAN — sekretariat punya `draft→final→arsip` + **pengesahan/endorsement D6 (ttd berjenjang!)**; Pusat Berkas: unggah → langsung `active` | Belum ada review/approval **di Pusat Berkas**; metadata wajib mandat (deskripsi, penerbit, tahun, access policy eksplisit, versi) belum lengkap; scan belum ada |
| F Versioning | Versi, riwayat, pengunggah, catatan perubahan, versi aktif, **rollback**; jangan timpa tanpa histori | ADA di `secretariat_document_files.revision_no` (riwayat by revision) | **`file_assets` TANPA versioning** (unggah ulang = aset baru); rollback versi = belum ada UI; catatan perubahan ada di revisions CMS, belum di dokumen |
| G Search | Judul/deskripsi/kategori/tahun/format/penerbit/kata kunci; hasil publik hanya dokumen publik; **jangan bocorkan keberadaan dokumen privat** | BELUM ADA di Pusat Berkas; `/dokumen` publik = query final+publik ✔ (aman) | Pencarian belum dibangun; uji anti-kebocoran belum ada |
| H Gallery separation | Gallery modul khusus foto/video/album; terpisah logis; referensi via metadata tanpa duplikasi file | BELUM — `/galeri` publik empty-state jujur; media bercampur di Pusat Berkas (chat/profil/citra punya kategorinya sendiri di `file_assets` — itu SAH, layanan bersama) | Modul Gallery/Media Center perlu dibangun; pemisahan tampilan berkas dokumen vs media |
| I Security | Server-side authz, RBAC, scope mitra, private storage, signed URL pendek, **audit log upload/download/update/publish/delete**, permission check tiap operasi, proteksi URL langsung, retensi | SEBAGIAN Kuat — §1.4 (hampir semua ADA); private storage ✔ (bukan bucket publik); signed token berumur+`max_downloads` ✔ | Audit **unduh/bagikan/publish/hapus** perlu diverifikasi & dilengkapi (unggah sudah diaudit); retensi/penghapusan belum berkebijakan |
| J Public SEO dokumen | Halaman detail terindeks, judul/deskripsi, URL stabil, canonical, metadata sosial, tanggal+penerbit, unduh optimal; **jangan indeks arsip anggota/mitra/internal** | SEBAGIAN — `/dokumen` list ada (redirect #E8); `robots.ts` disallow area privat ✔ | Halaman **detail dokumen publik per-URL stabil** belum ada; metadata per dokumen belum; **filter jenis berkas `/dokumen` belum ada (kekhawatiran user — #E8)** |
| K Admin dashboard | Total/publik/internal/menunggu review/approval/ditolak/kedaluwarsa/kapasitas; tabel + filter + bulk aman + histori audit | BELUM — hanya 3 kartu statistik sederhana | Dashboard administrasi dokumen belum ada |
| L AC1–15 | Lihat `DOKUMEN_CENTER_RANCANGAN.md` §9 | ~5 dari 15 terpenuhi penuh kini | Rencana bertahap di dokumen rancangan |

---

## 3. Target information architecture (mandat §B) — dipetakan ke infrastruktur ADA

**Kunci:** klasifikasi = **label**, akses = **policy** — dipisah tegas (mandat §B).

| Klasifikasi mandat | Padanan nyata kini | Akses (policy backend, bukan sekadar menu) |
|---|---|---|
| 01 Dokumen Publik | `secretariat_documents` `final`+`publik` (+ kelak: `file_assets` berklasifikasi publik, lolos approval) | Tamu: baca+unduh (jalur `/api/secretariat/documents/[id]/file` sudah benar) |
| 02 Dokumen Anggota | `file_assets` `scope_kind='organization'` (kini) + klasifikasi `anggota` (usulan) | Anggota login seorganisasi (`files:read`) |
| 03 Dokumen Mitra | **BELUM ADA** — butuh konsep lingkup mitra/proyek (kait DP #E5 Partner Workspace & `business.ts` partners/programs) | Anggota organisasi mitra pada proyek terkait (server-side) |
| 04 Arsip Internal | `secretariat_documents` `internal`/`terbatas` + `file_assets` `scope_kind='self'/'field'` + klasifikasi `internal` | Pengurus/petugas berwenang (`secretariat:read` + role) |

**Taxonomy tambahan (menjawab "berkas acak"):** setiap berkas Pusat Dokumen WAJIB punya
`document_class` (4 nilai mandat) **dan** `category` terstruktur (laporan/SK/SOP/surat/
notulen/publikasi/panduan/materi/proposal/MoU/PKS/proyek/keuangan/legal/operasional) —
bukan teks bebas seperti kini. Media (foto/video) **tidak lagi berklasifikasi dokumen** —
pindah ke modul Gallery (rancangan §4–§8 di dokumen rancangan).
