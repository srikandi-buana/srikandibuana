# ARSITEKTUR_INFORMASI_PUBLIK.md — Public Information Architecture Srikandi Buana

> V10 · 2026-12-24 · Pass 1 mandat "Public Website, Native Product Experience &
> Partner/NGO Ecosystem". Pasangan bukti: [`AUDIT_WEBSITE_PUBLIK_MANDAT.md`](./AUDIT_WEBSITE_PUBLIK_MANDAT.md).
> Prinsip mandat: *"Jangan memulai dari dekorasi. Mulai dari arsitektur informasi,
> bukti organisasi, kebutuhan pengguna, dan tujuan setiap halaman."* Seluruh sumber data
> di bawah = tabel/lib yang **ada di repo**; yang belum ada ditandai **BARU**.

## 1. Empat lapisan akses (mandat §2) — peta rute nyata

```
A. PUBLIK (tanpa login)                    B. MEMBER & COMMUNITY (login V9)
   /  /profil  /program  /pelatihan          /masuk  /app/*  /forum  /keluar
   /kegiatan  /galeri  /kabar(+slug)         /portal (eksternal berizin, requireRoles)
   /produk(+slug,+pemesanan) /lot(+qr)
   /transparansi /dokumen /faq /bantuan     C. PARTNER & NGO WORKSPACE
   /kontak /kemitraan(+verifikasi/[token])    publik: /kemitraan (+formulir+token)
   /gabung /organisasi-baru /pendaftaran      berizin: /portal (Portal Eksternal)
   /kebijakan/* /privasi /syarat /tutorial    per-proyek mitra: BELUM ADA (§5.6)
   /[slug] (CMS) /verifikasi-surat/[token]
                                            D. BACKOFFICE (RBAC + audit)
                                               /studio/* (website CMS, modul, data,
                                               email, langganan, aplikasi, dashboard)
```

Aturan pemisahan yang berlaku (mandat §2 + aturan tetap): keempatnya **tidak** digabung
jadi satu dashboard/navigasi; perlindungan = **server-side** (`requireIdentity`,
`requireRoles`) — robots.disallow hanya petunjuk (komentar `robots.ts` sendiri).

## 2. Sitemap publik tujuan (mandat §10) — usulan berbasis rute ADA

| Label mandat §10 | Rute nyata kini | Status | Tujuan halaman |
|---|---|---|---|
| Beranda | `/` | ADA | Identitas, nilai, bukti, pintu masuk CTA |
| Tentang | `/profil` | ADA | Identitas, visi/misi, pengurus (0058) |
| Program | `/program` · `/pelatihan` · `/kegiatan` | ADA | Program berjalan/selesai, dokumentasi |
| Produk | `/produk` (+`/[slug]`, `/pemesanan`, `/lot/[slug]`) | ADA | Etalase + RFQ/kontak pemesanan |
| Publikasi | `/kabar` · `/dokumen` · `/transparansi` · `/galeri` · `/tutorial` · `/faq` | SEBAGIAN (editorial belum ada) | Artikel/berita/dokumen/laporan |
| Mitra | `/kemitraan` (+`/verifikasi/[token]`) · `/portal` | SEBAGIAN | Info kolaborasi + pengajuan; workspace menyusul |
| Hubungi Kami | `/kontak` (form → `public_contact_email` 0057) | ADA | Kontak resmi tercatat |
| Bergabung | `/gabung` · `/organisasi-baru` · `/masuk?mode=daftar` · `/pendaftaran` · `/komunitas` | ADA | Jalur peserta komunitas / keanggotaan formal / organisasi |

**Label akhir = keputusan pengguna berdasar pengujian** (mandat §10) — nav tidak diubah
sepihak (aturan V9.2). Enam CTA utama mandat semuanya sudah punya tujuan nyata:
bergabung `/gabung` · keanggotaan formal `/pendaftaran` (+`/gabung`) · jelajahi produk
`/produk` · baca publikasi `/kabar` · ajukan kolaborasi `/kemitraan` · hubungi `/kontak`.

## 3. Sumber data resmi (mandat §12 — satu sumber per informasi; anti-duplikasi)

| Informasi | Sumber resmi (bukti) | Ditampilkan oleh |
|---|---|---|
| Identitas/nav/section beranda/flags | `system_settings.public_site` (`public-site-settings.ts`) | PublicHeader/Footer, beranda, sitemap flags |
| Halaman organisasi/CMS | `website_pages` + `website_page_revisions` (`website-pages.ts`) | `/[slug]`, `/profil` |
| Kebijakan | `public-policies.ts` (+ halaman "belum ditetapkan" DILINDUNGI) | `/kebijakan/*`, footer |
| Produk/etalase/lot | `business_catalog` (+`business_product_reviews`) — domain D4 | `/produk*`, `/lot*` |
| Transparansi/angka dampak | laporan keuangan `ratified` + angka beku — domain D3 (uji traceability) | `/transparansi`, section beranda |
| Dokumen publik | `secretariat_documents` publik — domain D6 | `/dokumen`, `/verifikasi-surat/[token]` |
| Kabu/artikel | **BELUM ADA** (kini empty-state; kandidat tulang punggung = `website_pages` + tabel editorial **BARU** §5.4) | `/kabar` |
| Kemitraan/inquiry | `partnership_inquiries` (0092) + token hash | `/kemitraan*` |
| Mitra & program (backoffice) | `business.ts` (partners, programs `reference_no`/`stage`) | Belum jadi bagian publik terstruktur (§5.5) |
| Kontak resmi | `public_contact_email` (0057) | `/kontak`, footer |

## 4. Arsitektur navigasi (mandat §10) — tetap sederhana

Header = label primer + **panel grup DB-driven** (kapasitas kini); jangan memaksa semua
submenu ke header. Aturan: (a) setiap item nav = halaman bertujuan jelas, tanpa tombol
dekoratif; (b) fitur mati = `settings.features.*` → halaman `notFound()` (praktik kini —
pertahankan); (c) perubahan label/susupan = PR kecil + uji pengguna, bukan sekali besar.

## 5. Rancangan per modul — tujuan, alternatif, DECISION PENDING

### 5.1 Landing Native (§3) — REFACTOR, bukan bangun ulang
Struktur 13-item sudah punya rumah (audit §2). Pekerjaan: audit isi per section terhadap
"klaim = bukti", tambah **section artikel pilihan** SETELAH §5.2 ada, audit CTA per section,
optimasi desktop/tablet/mobile (clamp responsive sudah dipakai). **Tidak ada keputusan
baru** — ikuti aturan UX permanen (dilarang kartu dekoratif tanpa manfaat informasi).

### 5.2 Editorial & Blog (§5) — BARU, dua alternatif penyimpanan
- **Alternatif A (rekomendasi):** perluas `website_pages` + tabel `articles` baru
  (penulis, kategori, tag, gambar+alt, published_at, sumber/ref, seo_title,
  meta_description, canonical) + status editorial 6 tahap — satu permukaan redaksi di
  `/studio`, memakai pola revisi yang sudah teruji.
- **Alternatif B:** CMS artikel terpisah penuh (tabel + rute redaksi sendiri).
  Lebih bersih secara domain (D8) tetapi duplikasi permukaan redaksi.
- Keduanya: migrasi **aditif/idempoten/self-registration**, GRANT → `v9_app`, tanpa
  mengubah auth. **DECISION PENDING #E1:** pilih A/B + siapa peran
  editor/reviewer/approver (menyentuh matriks izin → perlu persetujuan).

### 5.3 CMS workflow (§8) — dua alternatif
- **A (rekomendasi):** tambah tahap `review`, `approved`, `archived` pada `website_pages`
  + izin baru granular `cms:edit`/`cms:review`/`cms:approve`/`cms:publish` (aditif;
  `cms:publish` lama tetap berlaku = kompatibel).
- **B:** tetap 2 tahap + review melalui `change_note` revisi (nol perubahan izin).
- **DECISION PENDING #E2** (menyentuh matriks peran → butuh persetujuan eksplisit).

### 5.4 SEO & multilingual (§9) — tiga paket kerja kecil
1. **JSON-LD** per jenis halaman (Organization, Product, Article, BreadcrumbList) — kini 0
   halaman (bukti audit §8); aditif.
2. Canonical + RSS + breadcrumb UI + halaman informasi editorial.
3. **Multilingual-ready — dua alternatif:** **A (rekomendasi):** sentralkan copy publik ke
   kamus + struktur URL/metadata siap `locale` + hreflang **tanpa** menerjemahkan sekarang
   (menjawab "multilingual-ready architecture" mandat; menutup D10 §19 DP#3 secara
   bertahap) / **B:** implementasi i18n penuh sekarang (biaya besar, konten belum siap).
   **DECISION PENDING #E3** (sudah tercatat D10 §19).

### 5.5 Portal Mitra/NGO (§6) — perluasan di atas yang ADA
Pertahankan rantai kini (inquiry → nomor pencatatan → tindak lanjut → token verifikasi
48 jam — **jangan diubah**; sudah teruji). Tambahan terstruktur: partner overview, programs
& initiatives (sumber: `business.ts` programs — sudah ada datanya!), evidence & impact
(tautan `/transparansi` + dokumen `/dokumen`), field form lengkap sesuai mandat (audit
dulu — bisa jadi sebagian sudah ada). **8 kategori collaboration opportunities = DECISION
PENDING #E4:** butuh **validasi kegiatan & kapasitas aktual organisasi dari user** —
mandat melarang mengarang.

### 5.6 Partner Workspace (§7) — dua alternatif arsitektur
- **A (kandidat kuat):** perluas **Portal Eksternal `/portal`** — sudah punya grant berizin
  (`PortalGrantAdmin`), robots noindex, requireRoles; tambah entitas proyek/milestone/
  dokumen-bersama/task/meeting/deliverables/impact-report per grant. Kelebihan: model
  akses berizin SUDAH ada. Risiko: perlu audit baris-per-baris model grant thd aturan
  keamanan mandat §7 (pencabutan akses, persetujuan pra-publikasi).
- **B:** domain workspace mitra baru (tabel projects/milestones/shared_documents/…)
  terpisah dari portal. Kelebihan: batas domain bersih; kekurangan: menduplikasi mekanisme
  akses yang sudah ada.
- **DECISION PENDING #E5:** pilih A/B + lingkup MVP workspace + analisis dampak akses
  (wajib: jangan ubah auth V9; server-side authorization). Semua aturan keamanan mandat
  §7 = acceptance criteria modul ini.

### 5.7 Produk Native (§4) — perluasan tampilan, TANPA checkout
Pertahankan model **RFQ/kontak manual** (sudah berjalan; sesuai larangan mandat). **KOREKSI
(2026-12-24, G1/G5):** galeri foto produk SUDAH ADA (`business_product_images` 0061 +
`ProductGallery`, `alt_text`/`caption`), `origin_label`/`producer_label`/`farmer_story` sudah tampil,
ulasan+rating+QR sudah ada — tambahan bertahap menyempit ke: spesifikasi terstruktur
(kolom/atribut terkelola backoffice), tampil terverifikasi utk `origin_label`/`producer_label`
(yang ADA di data), produk terkait (SUDAH ada), schema markup Product. **Checkout = DECISION
PENDING #E6** — hanya setelah model bisnis, pembayaran, pengiriman, stok tervalidasi user.

## 6. Readiness gate (mandat §13) — ringkasan per modul

| Modul | Struktur | Flows | Data/sumber | Akses | Komponen | Error/empty | SEO/a11y | API/kontrak | AC+tests | STATUS |
|---|---|---|---|---|---|---|---|---|---|---|
| Landing (§3) | ✔ ada | ✔ ada | ✔ jelas | ✔ | ✔ ada | ✔ | audit pass 2 | ✔ server components | ✔ test domain D10 | **KUNING** — audit isi/CTA + section artikel menyusul §5.2 |
| Produk (§4) | ✔ ada | ✔ RFQ | ✔ D4 | ✔ | ✔ | ✔ | perlu JSON-LD Product | ✔ | ✔ test-public-product-reviews | **KUNING** — gap tampilan §5.7 |
| Editorial (§5) | ✖ | ✖ | ✖ (BARU) | perlu redaksi | sebagian (ui) | ✔ empty jujur kini | ✖ | ✖ BARU | ✖ | **MERAH** — jangan coding sebelum §5.2 DP + persetujuan |
| Portal Mitra publik (§6) | ✔ sebagian | ✔ inquiry | ✔ | ✔ | ✔ | ✔ | audit pass 2 | ✔ | ✔ test-partnership-inquiries + traceability | **KUNING** |
| Partner Workspace (§7) | ✖ | ✖ | pra-kondisi | perlu desain keamanan | sebagian | ✖ | noindex ✔ | ✖ BARU | ✖ | **MERAH** |
| CMS workflow (§8) | ✔ 2 tahap | ✔ | ✔ | perlu matriks | ✔ | ✔ | — | ✔ actions | ✔ test-website-pages | **KUNING** — DP #E2 |
| SEO/trust (§9) | ✔ | ✔ | ✔ | ✔ | — | — | JSON-LD/i18n ✖ | ✔ sitemap/robots | ✔ verify-public-seo-metadata | **KUNING** |

**Tidak ada modul berstatus READY FOR CODING** (mandat §14 langkah 15) — gerbang §13
ditegakkan; MERAH = dilarang coding sampai DP terkait diputuskan + struktur halaman
disetujui user.

## 7. Keputusan yang diminta ke user (ringkas; detail di register)

1. **#E1** Penyimpanan artikel: A (perluas CMS) / B (terpisah) — + peran redaksi.
2. **#E2** Workflow CMS 6 tahap + izin granular (A) / tetap 2 tahap (B).
3. **#E3** Multilingual-ready: A (struktur siap, tanpa terjemahan) / B (penuh) — rekomendasi A.
4. **#E4** Validasi 8 kategori collaboration opportunities berdasar kegiatan aktual.
5. **#E5** Partner Workspace: A (perluas `/portal`) / B (domain baru) — + lingkup MVP.
6. **#E6** Checkout produk: dipertahankan RFQ (rekomendasi) / kapan dievaluasi ulang.
7. **Langkah §14-4** Validasi target pengunjung & kebutuhan mitra (riset nyata — user).
8. **D10 §19 #1** Identitas visual final (Figma = inspirasi).
