# REGISTER_EKSEKUSI_PUBLIK.md — Register Mandat Website Publik, Produk & Ekosistem Mitra/NGO

> V10 · 2026-12-24 · Register hidup mandat "Public Website, Native Product Experience
> & Partner/NGO Ecosystem". Pasangan: `../v10/AUDIT_WEBSITE_PUBLIK_MANDAT.md` (bukti) ·
> `../v10/ARSITEKTUR_INFORMASI_PUBLIK.md` (arsitektur + keputusan). Aturan: **tidak ada
> coding modul sebelum readiness gate §13 terpenuhi & disetujui user.**

## A. Status per bagian mandat

| § Mandat | Modul | Status | Bukti/rujukan |
|---|---|---|---|
| 2 | 4 lapisan akses | **ADA** terpisah | audit §1 |
| 3 | Landing Native | **ADA kuat** — refactor/audit isi | audit §2 · IA §5.1 |
| 4 | Produk Native | **SEBAGIAN** — RFQ benar; gap tampilan | audit §3 · IA §5.7 |
| 5 | Editorial & Blog | **BELUM ADA** (kabar = empty-state jujur) | audit §4 · IA §5.2 |
| 6 | Portal Mitra/NGO publik | **SEBAGIAN** — inquiry+token ADA | audit §5 · IA §5.5 |
| 7 | Partner Workspace privat | **BELUM ADA** (pra-kondisi portal/onboarding ada) | audit §6 · IA §5.6 |
| 8 | CMS publik | **SEBAGIAN** — 2 tahap + revisi + audit | audit §7 · IA §5.3 |
| 9 | SEO & trust | **SEBAGIAN** — sitemap/robots/metadata ADA; JSON-LD 0; i18n belum | audit §8 · IA §5.4 |
| 10 | Navigasi | **ADA DB-driven** — label = uji pengguna | audit §9 · IA §2 |
| 11 | Deliverable 15-item/halaman | **BELUM** — template = pass 2 | audit §10 |
| 12 | Implementation rules | **SEJALAN** praktik existing | audit §10 |
| 13 | Readiness gate | **DITEGAKKAN** — 0 modul READY FOR CODING | IA §6 |
| 14 | Urutan eksekusi | 1–3 ✅ · 4 butuh user · 5 sebagian · 6–15 antre | audit §11 |

## B. Gap register (bernomor; dikerjakan hanya setelah gate)

| ID | Gap | Prioritas | Prasyarat |
|---|---|---|---|
| G1 | Audit isi landing per 13-item (klaim=bukti, CTA per section, hero bukan slogan) | 1 | **✅ TUNTAS (audit)** 2026-12-24 — `LANDING_AUDIT_G1.md` (+koreksi: hero foto nyata ADA; 7 rekomendasi R1–R7 belum dikerjakan) |
| G2 | Audit field `PartnershipInquiryForm` ↔ daftar §6E + alur tindak lanjut terlihat pengaju | 1 | **✅ TUNTAS (audit)** 2026-12-24 — `KEMITRAAN_FORM_AUDIT_G2.md` (5 dari 9 field ADA; gap jabatan/jenis/bidang/lampiran/lacak-status = K1–K6, butuh persetujuan field+migrasi aditif) |
| G3 | Tampilkan program/mitra berizin + evidence & impact terstruktur di `/kemitraan` | 2 | data mitra berizin (user) |
| G4 | Kolaborasi opportunities 8 kategori | 2 | **DP #E4** (validasi user) |
| G5 | Product landing/hero + spesifikasi terstruktur + informasi produksi terverifikasi | 2 | **Dipersempit (koreksi 2026-12-24):** galeri (`business_product_images`+alt+caption), `origin_label`/`producer_label`/`farmer_story` tampil, ulasan+rating, QR **SUDAH ADA** — sisa gap mengecil (lihat `LANDING_AUDIT_G1.md` §0) |
| G6 | JSON-LD (Organization/Product/Article/BreadcrumbList) | 2 | **✅ TUNTAS (repo)** 2026-12-24 — `public-jsonld.ts` + `JsonLd` terpasang di `/` (Organization+WebSite), `/produk` (Breadcrumb), `/produk/[slug]` (Product+Breadcrumb); `test:public-jsonld` PASS 9 pemeriksaan; verify-public-seo-metadata + traceability tetap hijau; Article menyusul editorial (DP #E1) |
| G7 | Canonical + RSS + breadcrumb UI + halaman informasi editorial | 3 | — |
| G8 | Editorial platform (tabel + 6 tahap + field lengkap + pencarian/kategori/terkait) | 2 | **DP #E1** + gate MERAH→KUNING |
| G9 | Workflow CMS 6 tahap + peran editor/reviewer/approver | 2 | **DP #E2** |
| G10 | Partner Workspace per proyek | 3 | **DP #E5** + analisis dampak akses |
| G11 | Multilingual-ready (kamus copy + struktur locale/hreflang) | 3 | **DP #E3** |
| G12 | Audit a11y + responsive menyeluruh halaman publik (WCAG 2.2 AA) | 2 | — |
| G13 | Template deliverable 15-item + spesifikasi per halaman prioritas (handoff) | 2 | G1 |
| G14 | Audit aset visual final + hero image beranda (D10 §19 #1 Figma/GDS) | 3 | keputusan user |
| G15 | Multi-org: hardcode `slug='srikandi-buana'` pada halaman publik — evaluasi | 3 | keputusan user |
| G16 | Footer editing di CMS + audit kelengkapan footer | 2 | — |

## C. DECISION PENDING (butuh user — detail IA §7)

#E1 penyimpanan artikel (A/B) + peran redaksi · #E2 workflow CMS 6 tahap (A/B) ·
**#E7 ✅ DIPUTUSKAN = A (user, 2026-12-24) → DIKERJAKAN (repo):** redirect `/produk` &
`/produk/pemesanan` → `/app/produk` DICABUT di `next.config.ts` — etalase publik kembali
sesuai mandat §4. Audit paparan tamu TERBUKTI: query hanya `status='active' AND
publication_status='published'`, tanpa harga pokok/stok/catatan; pemesanan tetap alur
informasional RFQ + anti-penipuan. Bukti render lokal (build nyata): `/produk` tamu = 200
+ BreadcrumbList + 2 blok ld+json; flag `productCatalogue` mati = 404 jujur (bukan
redirect). Uji: `test:produk-publik` PASS 5 pemeriksaan. · **#E8 — MENUNGGU KEPUTUSAN USER (2026-12-24, eksplisit: "belum bisa memutuskan"):**
redirect 2026-12-09 mengenai `/dokumen` → `/app/dokumen`. **Kriteria konten dari user
(mengikat bila kelak A):** yang layak jadi dokumen publik = **berkas dokumen: PDF /
Word / Excel / ZIP atau sejenisnya**; **gambar & video = domain halaman galeri** —
bukan dokumen publik. **Audit kode 2026-12-24 (bukti utk keputusan nanti):**
(a) query `/dokumen` SUDAH ketat — hanya `secretariat_documents` `status='final' AND
visibility='publik'`; default skema = `internal` (CHECK: publik/internal/terbatas) →
dokumen internal/terbatas tidak akan bocor; kategori terstruktur (laporan/SK/SOP/surat/
notulen/publikasi). (b) **KEKHAWATIRAN USER TERVERIFIKASI:** query berkas
(`secretariat_document_files`: `file_name`, `size_bytes`) **TIDAK memfilter jenis berkas**
— gambar/video yang terlanjur diunggah sebagai berkas dokumen pada entri final+publik
AKAN tampil. **Bila kelak diputuskan A, prasyarat mengikat:** (1) tambah allowlist jenis
berkas dokumen (pdf/doc/docx/xls/xlsx/ppt/pptx/zip — tolak image/*, video/*, atau
sebaliknya sesuai kriteria user), (2) audit data produksi dahulu: daftar entri
final+public + jenis berkasnya, (3) baru cabut redirect + uji. Opsi tetap: A (cabut dgn
prasyarat) / B (pertahankan di lingkup pengurus). ·
#E3 multilingual-ready (A/B; rekomendasi A) · #E4 validasi 8 kategori kolaborasi ·
#E5 Partner Workspace (A/B) + lingkup MVP · #E6 checkout (rekomendasi: pertahankan
RFQ) · §14-4 riset target pengunjung/mitra · identitas visual final (D10 §19 #1).

## D. Aturan yang tidak boleh dilanggar saat mengeksekusi register ini

1. Tanpa persetujuan eksplisit: **jangan ubah produksi / merge / deploy**.
2. Halaman "belum ditetapkan" non-Bab-28 tidak diubah; nav V9.2; auth V9 tetap.
3. Jangan mengarang harga/stok/sertifikasi/klaim/mitra/testimoni/izin publikasi.
4. Angka dampak = query terlacak (pola `test:public-traceability`); bukan statis.
5. Setiap perubahan = PR kecil terlacak + tes `scripts/test-*.mjs` + parity tool hijau
   bila menyentuh migrasi (idempoten/aditif/self-registration, GRANT → `v9_app`).
6. Modular monolith 12 domain — perubahan domain baru butuh ADR.
