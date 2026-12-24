# AUDIT_WEBSITE_PUBLIK_MANDAT.md — Audit Bukti Mandat "Public Website, Native Product Experience & Partner/NGO Ecosystem"

> V10 · 2026-12-24 · **Pass 1 (mandat baru)** · Status: **AUDIT BERBUKTI — bukan rancangan, bukan klaim**.
> Mandat menargetkan **arsitektur UI/UX siap-produksi** dan melarang coding sebelum
> readiness gate (§13). Dokumen ini = langkah 1–2 §14 (audit halaman publik + audit
> identitas visual/aset), seluruhnya dari bukti repo.
>
> **Bukti utama yang mengubah framing:** permukaan publik SUDAH jauh lebih kaya daripada
> asumsi "bangun dari nol" — domain **D10 "Situs Publik & CMS" berstatus ✅**
> (`V10_DOMAIN_SITUS_PUBLIK.md`), dengan CMS berversi, inquiry kemitraan bertoken, dan
> transparansi teruji. Karena itu mandat ini dipetakan sebagai **audit selisih + perluasan**,
> bukan pembangunan ulang.

## 0. Aturan tetap yang mengikat mandat ini

| Aturan | Sumber | Implikasi |
|---|---|---|
| Auth V9 TETAP; 4 lapisan akses tidak dicampur | Mandat §2 + aturan V10 | Pemetaan §1 di bawah |
| Halaman "belum ditetapkan" non-Bab-28 **TIDAK diubah** | Permanen (D10 §13) | 3 halaman kebijakan dilindungi |
| Navigasi V9.2; larangan tombol dekoratif/angka statis/notifikasi tanpa sumber | Permanen UX | Semua usulan wajib patuh |
| Jangan mengarang harga/stok/sertifikasi/klaim asal | Mandat §4 | Existing patuh (harga dari DB + fallback jujur) |
| Dokumentasi = implementasi nyata; jangan klaim mock operasional | Permanen | Status jujur per baris di bawah |
| Modular monolith 12 domain; ADR-008 MIGRATE; DB tunggal `oscfapuuaeddqslahfme` | Permanen | Sumber data resmi per informasi (doc IA §3) |
| Figma = inspirasi; >1 solusi → ≥2 alternatif; buntu → DECISION PENDING + bukti | Permanen | Bagian §5 doc IA |

## 1. Mandat §2 — Empat lapisan akses: **ADA, terpisah nyata**

| Lapisan | Implementasi (bukti) | Status |
|---|---|---|
| A. Public Website tanpa login | `src/app/(public)/*` (18 rute: beranda, profil, program, pelatihan, tutorial, kegiatan, kabar, galeri, kemitraan, produk+`/[slug]`+`/pemesanan`, lot, transparansi, dokumen, faq, bantuan, kontak, kebijakan, syarat, privasi, komunitas, pendaftaran, organisasi-baru, `[slug]` CMS) + root `/gabung`, `/masuk`, `/verifikasi-surat/[token]`, `/aktivasi-anggota`, `/verifikasi-email`, `/reset-sandi/[token]`; `sitemap.ts` hanya mencantumkan rute terverifikasi aktif | **ADA** |
| B. Member & Community (login) | `/masuk` (auth V9); `/app/*` (area kerja + launcher + agenda-saya + preferensi-email); `/forum` (butuh login — terbukti redirect `/masuk` pada fetch nyata 2026-12-24); `/portal` (requireRoles); `/keluar` | **ADA** |
| C. Partner & NGO Workspace | Publik: `/kemitraan` + `/kemitraan/verifikasi/[token]`. Kolaborasi privat berizin: `/portal` "Portal Eksternal" (`PortalGrantAdmin` + `PortalSharedData`, `robots noindex`). Organisasi multi-tenant: `/organisasi-baru` (onboarding → ruang kerja sendiri, keputusan pengelola platform). **Workspace kolaborasi per proyek mitra (mandat §7) = BELUM ADA** | **SEBAGIAN** |
| D. Administration/Backoffice | `/studio/*` (dashboard, aplikasi, modul, data/ekspor, email, langganan, **website**) + `requireIdentity("cms:publish")`/`requireRoles` + audit (`website.page.updated`, dst.) | **ADA** |

Pemisahan nyata — tidak digabung jadi satu dashboard/navigasi (sesuai larangan §2).

## 2. Mandat §3 — Landing Native: **ADA kuat (perlu pemetaan isi, bukan bangun baru)**

Bukti: `src/app/(public)/page.tsx` **463 baris** — `PublicHomeHero` + 7 section
ber-flag `settings.home.*` (`capabilities`, `fields`, `activities`, `products`,
`transparency`, `social`, `join`) + `settings.features.*`; `PublicHeader`/`PublicFooter`
(`public-shell.tsx`) **DB-driven** (grup navigasi, showSearch ⌘K, showContact, showLogin).

| Item §3 mandat | Bukti/status |
|---|---|
| 1 Header+nav utama | ADA — `public-shell.tsx` (menu desktop+mobile, panel grup) |
| 2 Hero proposisi nilai | ADA — `public-home-hero.tsx`; evaluasi "bukan sekadar slogan" = audit konten (butuh user) |
| 3 Pengenalan singkat | ADA — section `capabilities` + `/profil` |
| 4 Fokus kerja/bidang | ADA — section `fields` |
| 5 Program unggulan | SEBAGIAN — perlu pemetaan isi section ↔ "program unggulan" pada pass spesifikasi (jangan klaim tanpa baca isi) |
| 6 Produk & potensi ekonomi | ADA — section `products` + `/produk` (feature flag `productCatalogue`) |
| 7 Dokumentasi kegiatan nyata | ADA — section `activities` + `/kegiatan` + `/galeri` (6 foto nyata di `public/images/galeri-*.jpg`) |
| 8 Dampak terverifikasi | ADA — section `transparency` + `/transparansi` (angka = query + periode; teruji `test:public-traceability`: hanya laporan `ratified` + angka beku) |
| 9 Artikel/publikasi pilihan | **TIDAK ADA** — `/kabar` = empty-state statis (lihat §4 bawah) |
| 10 Profil mitra berizin publik | SEBAGIAN — section `social` + `/kemitraan`; verifikasi isi & izin publikasi mitra = pass 2 |
| 11 Ajakan berpartisipasi | ADA — section `join` + `/gabung` + `/organisasi-baru` |
| 12 Ajakan kerja sama | ADA — `/kemitraan` + CTA |
| 13 Footer identitas+kontak resmi | ADA — `PublicFooter` + `public_contact_email` (0057) |

## 3. Mandat §4 — Produk Native: **SEBAGIAN Kuat; model transaksi = RFQ (sudah benar)**

- **ADA:** `/produk` (listing DB `business_catalog`: `publication_status`, kategori, satuan, harga DB dengan fallback jujur *"Hubungi Sekretariat untuk informasi harga"`, produsen, `image_path`) · `/produk/[slug]` (harga + kalimat jujur *"Sebelum pesanan disepakati, ketersediaan, harga akhir, dan jadwal pengiriman akan …"*, CTA `/kontak?tujuan=produk`, **produk terkait** dari query, ulasan `business_product_reviews` 0109) · `/produk/pemesanan` · `/lot/[slug]` + `/lot/[slug]/qr` (D4). Data dikelola backoffice (`actions/business-catalog.ts`: `reference_no`, `sku`, `publication_status`, `origin_label`, `partner_labels`).
- **Model transaksi nyata = permintaan penawaran/kontak manual** — persis opsi yang mandat wajibkan selama model bisnis belum tervalidasi. **Tidak ada checkout → PERTAHANKAN; checkout = DECISION PENDING** (doc IA §5).
- **GAP:** product landing/hero tersendiri · galeri foto per produk · spesifikasi terstruktur · asal/produsen **terverifikasi tampil** (`origin_label`/`producer_label` ada di model data — audit tampilan pass 2) · manfaat/penggunaan · informasi produksi terverifikasi · schema markup produk.

## 4. Mandat §5 — Editorial & Blog: **BELUM ADA implementasi (temuan kunci)**

Bukti: `src/app/(public)/kabar/page.tsx` = **EmptyState statis jujur** *"Belum ada kabar
terbaru"* — tanpa sumber data. `/kabar/[slug]` ada tetapi metadata statis, tanpa field
editorial. **Yang bisa jadi tulang punggung:** CMS `website_pages` (`/studio/website` +
`website-pages-manager.tsx` + `actions/website-pages.ts`: judul, slug, ringkasan, isi
rich-text, status `draft|published`, `updated_at`, **revisions** + `change_note` + audit,
guard `requireIdentity("cms:publish")`; halaman publik dirender `(public)/[slug]` hanya
yang `published`).
**GAP total terhadap mandat:** penulis/editor · kategori · tag · gambar utama + teks
alternatif · tanggal publikasi terpisah · sumber/referensi · alur editorial **Draft → Review
→ Approved → Published → Updated/Archived** (kini 2 tahap) · SEO title/meta
description/canonical per artikel · schema markup · pencarian · halaman kategori · artikel
terkait · breadcrumb · halaman penulis. Larangan mandat "jangan artikel massal demi SEO"
= sejalan aturan existing (konten tak boleh dikarang).

## 5. Mandat §6 — Portal Mitra/NGO Publik: **SEBAGIAN (jalur pengajuan sudah ada!)**

- **ADA:** `/kemitraan` (feature flag `features.partnerships`; 5 bidang diskusi nyata: pendampingan teknis, pelatihan/pemberdayaan, pemasaran hasil, program & hibah, riset/pembelajaran) + **`PartnershipInquiryForm`** dengan **nomor pencatatan** + verifikasi email (*"Simpan nomor pencatatan untuk komunikasi dengan tim kemitraan. Verifikasi email hanya membuktikan kendali atas …"*) → tabel `partnership_inquiries` (0092) · **`/kemitraan/verifikasi/[token]`** (token = hash SHA-256, sekali pakai 48 jam, token mentah tak dicatat — teruji `test:public-traceability` ✅) · status inquiry terlacak (D10 §5 butir REFACTOR c).
- **GAP:** A partner overview terstruktur (wilayah kegiatan terbukti, kapasitas terverifikasi) · B programs & initiatives publik terstruktur (backoffice `actions/business.ts` sudah punya program `reference_no`/`stage`/`partner_id` — belum tampil sbg bagian publik) · C 8 kategori collaboration opportunities **butuh validasi kegiatan aktual** (mandat sendiri mewajibkan; jangan dikarang) · D evidence & impact publik (testimoni berizin, daftar mitra berizin publik) · E audit field form persis thd daftar mandat (jabatan, email organisasi, jenis kolaborasi, bidang minat, deskripsi, lampiran opsional, persetujuan pemrosesan data) = pass 2 · mekanisme tindak lanjut terlihat oleh pengaju.

## 6. Mandat §7 — Partner Workspace Privat: **BELUM ADA (pra-kondisi ada)**

Pra-kondisi nyata: `/portal` "Portal Eksternal" (`requireRoles`, robots noindex,
`PortalGrantAdmin`/`PortalSharedData` — berbagi data **berizin**) · `/organisasi-baru`
(onboarding organisasi → ruang kerja sendiri; keputusan pengelola platform) · backoffice
mitra+program (`business.ts`).
**GAP:** workspace per organisasi/proyek mitra: dashboard proyek, milestone/progress,
shared documents, task/responsibility, meeting notes, communication, deliverables, impact
reporting, approval workflow mitra, activity history. Aturan keamanan mandat (akses per
organisasi/proyek/peran; dokumen internal tak otomatis publik; pencabutan akses;
persetujuan sebelum publikasi) — sebagian sejalan mekanisme grant portal yang ada, tetapi
**belum diaudit baris-per-baris** → alternatif rancangan di doc IA §5.

## 7. Mandat §8 — CMS Publik: **SEBAGIAN (intinya ada di `/studio`)**

- **ADA:** `/studio/website` + `website-pages-manager.tsx` + `actions/website-pages.ts` (validasi field, `requireIdentity("cms:publish")`, INSERT/UPDATE `website_pages` + `website_page_revisions` + audit) · `public-site-settings.ts` (system_settings `public_site`/`public_profile_content` → identity, navigation groups, home sections, features — **nav & beranda & feature flags DB-driven, diubah pengurus tanpa deploy**) · `public-policies.ts` · `login-page-content.ts` · `/studio` (dashboard, aplikasi, modul, data/ekspor, email, langganan, website).
- **GAP:** alur 6 tahap mandat (kini `draft|published` + revisi; **tanpa review/approval/archived**) · pemisahan peran editor/reviewer/approver/admin (kini satu izin `cms:publish` — matriks peran perlu dipetakan) · cakupan "satu CMS" utk produk/artikel/kegiatan/program/dampak/mitra/dokumen publik/SEO metadata (kini tersebar di domain D4/D8/D6 — sah secara 12-domain, tapi permukaan kelola perlu dipetakan) · footer & navigasi editing (nav DB-driven ✔; footer perlu audit) · catatan multi-org: query halaman publik memakai `slug = 'srikandi-buana'` tetap (`public-website-pages.ts`) — relevan bila platform multi-organisasi dipakai publik.

## 8. Mandat §9 — SEO & Trust: **SEBAGIAN (fondasi ada, schema markup kosong)**

- **ADA:** `sitemap.ts` (15 rute terverifikasi + komentar jujur *"do not advertise them until their publication route is fixed"*) · `robots.ts` (komentar jujur *"indexing hints, never an access-control mechanism"*) · metadata per halaman + template judul/deskripsi · OG image `social/srikandi-buana-1200x630.png` · manifest.webmanifest + set ikon PWA lengkap · uji `verify-public-seo-metadata` ADA · halaman kebijakan privasi/hak data/kontak ADA (TANPA mengubah yg "belum ditetapkan").
- **GAP:** **`application/ld+json` = 0 halaman** (grep seluruh `src/app`, 2026-12-24) · canonical per halaman belum diverifikasi · RSS/feed belum ada · breadcrumb UI publik belum ada · optimasi gambar (`next/image`) perlu audit · halaman "informasi editorial" transparan belum ada · arsitektur **multilingual-ready** belum ada (tidak ada next-intl/kamus locale — grep) — **default Bahasa Indonesia sudah**; D10 §19 sudah mencatat multi-bahasa sebagai DECISION PENDING.

## 9. Mandat §10 — Navigasi: **ADA (DB-driven) — label mandat = bahan uji pengguna**

Nav sekarang: "Beranda · Produk · empat panel grup" (`public-shell.tsx`), isi grup dari
`settings.navigation.groups` (DB). Mapping usulan 8 label mandat → rute nyata:
Beranda `/` · Tentang `/profil` · Program `/program` (+`/pelatihan`, `/kegiatan`) · Produk
`/produk` · Publikasi `/kabar` (+`/dokumen`, `/transparansi`, `/galeri`, `/tutorial`,
`/faq`, `/bantuan`) · Mitra `/kemitraan` (+`/portal`) · Hubungi Kami `/kontak` · Bergabung
`/gabung` (+`/organisasi-baru`, `/masuk?mode=daftar`, `/pendaftaran`). **Label akhir =
keputusan pengguna berdasar pengujian (mandat §10 sendiri) — TIDAK diubah sepihak
(aturan navigasi V9.2).**

## 10. Mandat §11–§13 — Deliverables, aturan implementasi, readiness gate

- **§11 (15 deliverable/halaman):** BELUM ada sbg dokumen per halaman. Komponen siap-pakai
  untuk dipetakan: `@/components/ui` (Card/Badge/Notice/EmptyState/PageHeader/SummaryStrip),
  `public-shell`, `public-home-hero`, token `sb-*`/`sb-shell`, pola empty/error jujur
  (`PublicDataUnavailable`). Inventaris formal + template 15-item = pass 2.
- **§12 (implementation rules):** praktik existing SUDAH sejalan — audit-dulu ✔, reuse
  komponen ✔, auth tak diubah ✔, public/private dipisah ✔ (server-side authorization
  `requireIdentity`/`requireRoles`, bukan sembunyi tombol), feature flags ✔
  (`settings.features.*` praktik nyata), ADR ✔. Sumber data resmi = doc IA §3.
- **§13 (readiness gate):** **belum satu pun modul dinyatakan READY FOR CODING** — status
  per modul di `REGISTER_EKSEKUSI_PUBLIK.md`.

## 11. Mandat §14 — Status urutan eksekusi

| # Langkah §14 | Status |
|---|---|
| 1 Audit halaman publik | **✅ dokumen ini** |
| 2 Audit identitas visual & aset | **✅ ringkas:** `public/brand/` (wordmark×2, emblem×2, logo, mark, vertical), `public/icons/` (set PWA lengkap), `public/images/` (**6 foto dokumentasi nyata** galeri-bazar/fermentasi/pelatihan/pendampingan/petik/rapat), favicon.svg/ico, manifest. **Identitas visual final = D10 §19 DECISION PENDING #1 (Figma vs GDS)** — Figma = inspirasi (aturan permanen). Belum ada audit hero image beranda |
| 3 Susun public information architecture | **✅ `ARSITEKTUR_INFORMASI_PUBLIK.md`** |
| 4 Validasi target pengunjung & kebutuhan mitra | **BUTUH USER** (riset nyata; tak bisa dikarang) |
| 5 Bangun design system | SEBAGIAN — token-driven ada (`sb-*`, WCAG 2.2 AA); inventaris formal = pass 2 |
| 6–12 Rancang per modul (landing, organisasi/program, produk, blog+CMS, portal mitra, workspace, integrasi nav) | ANTRE — lihat register; **tidak ada coding sebelum readiness gate** |
| 13 Validasi prototype | BUTUH USER |
| 14 Developer handoff | Menyusul per modul |
| 15 READY FOR CODING | **BELUM ADA modul** yang dinyatakan |
