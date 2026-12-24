# RANCANGAN_JSONLD_PUBLIK.md — Rancangan Terstruktur Data (JSON-LD) Halaman Publik — SIAP KODING

> V10 · 2026-12-24 · Pass 2 mandat website publik · Gap **G6** · Status: **RANCANGAN
> (sesuai lingkup yang disetujui user) — belum dikoding.** Begitu user menyetujui PR ini
> + berkata "lanjut", modul kecil ini memenuhi seluruh readiness gate §13 (lihat §6)
> dan dapat dieksekusi pada pass berikutnya.

## 1. Prinsip (mengikat)

1. **Structured data = cermin isi halaman NYATA.** Tidak ada field yang tidak tampil/
   tidak ada di data. Larangan mandat: jangan mengarang harga, stok, sertifikasi, kapasitas
   produksi, standar kualitas, atau klaim asal.
2. **Halaman "belum ditetapkan" non-Bab-28 TIDAK disentuh** (aturan permanen) — ketiganya
   tidak akan menerima JSON-LD.
3. Harga = dari DB; **tanpa harga (null/0) → TANPA `offers`** (bukan harga 0/palsu).
4. `availability`, `aggregateRating` buatan, `review` buatan, sertifikasi = **DILARANG**.
5. Nol perubahan visual; nol perubahan kontrak API; murni `<script type="application/ld+json">`
   di server components.

## 2. Tipe per halaman + pemetaan field → sumber resmi

### 2.1 `/` (beranda) — `Organization` + `WebSite` (satu `@graph`)

| Field schema.org | Sumber nyata | Aturan jujur |
|---|---|---|
| `Organization.name` | `v9.organizations.legal_name` (slug `srikandi-buana`, active) | wajib ada |
| `alternateName` | `short_name` / `settings.identity.siteName` | bila ada |
| `logo` | `settings.identity.logoUrl` → URL absolut (origin `APP_URL`) | bila ada |
| `address` (`PostalAddress.addressCountry`="ID", `streetAddress`) | `organizations.address` + `settings.contact.address` | hanya bila terisi; **tanpa** koordinat karangan |
| `email`/`telephone` | `settings.contact.email/phone` | hanya bila terisi (praktik footer kini) |
| `sameAs` | tautan sosial yang **tampil di footer** (sudah difilter "yang terbit") | hanya yang tampil — bukan semua yang tersimpan |
| `WebSite.name`, `url`, `inLanguage` | `siteName`, origin, konstan `"id-ID"` | — |

### 2.2 `/produk` — `BreadcrumbList` (Beranda → Produk)

> **KOREKSI (2026-12-24, pasca-merge #324/#325):** sejak **2026-12-09** `next.config.ts`
> mengalihkan `/produk` dan `/produk/pemesanan` → `/app/produk` (area anggota); tamu
> berakhir di `/masuk`. Jadi BreadcrumbList pada halaman listing **tidak pernah dirender
> untuk publik** (kode ada, tapi halaman di-belakang redirect). **Yang tetap publik =
> detail `/produk/[slug]` + QR** — di situlah JSON-LD Product benar-benar bekerja.
> Konflik dengan mandat §4 (produk = pengalaman publik) dicatat sebagai **DECISION
> PENDING #E7** di register — jangan diubah sepihak (keputusan produk 2026-12-09).

### 2.3 `/produk/[slug]` — `Product` + `BreadcrumbList` (Beranda → Produk → {nama})

| Field schema.org | Sumber nyata | Aturan jujur |
|---|---|---|
| `name` | `product_name` | wajib |
| `description` | `description` (rich-text → polos) | fallback: kalimat yang sudah dipakai metadata halaman kini |
| `image` | `business_product_images.image_path[]` (galeri nyata, absolut) | kosong → field dihilangkan |
| `sku` | `reference_no` | ada di data |
| `category` | `category_label` | bila ada |
| `brand.name` | `producer_label` | **bila ada** (bukan selalu "Srikandi Buana" — produk anggota!) |
| `offers` (`Offer`: `priceCurrency` "IDR", `price`) | `selling_price` **hanya bila > 0** | null/0 → **tanpa `offers`**; **tanpa `availability`/`inventoryLevel`** (stok tidak diklaim di halaman — konsisten copy "Sebelum pesanan disepakati…") |
| `aggregateRating` | query rating yang SUDAH tampil di halaman (`ratingResult`) | **hanya bila count > 0**; value dari query; tanpa ini → dihilangkan |
| `BreadcrumbList` | nama + slug | konsisten dgn navigasi nyata |

### 2.4 Tidak dipasang (sadar)

`/kabar` (belum ada artikel — jangan klaim `Article` kosong) · halaman noindex/privat ·
halaman kebijakan "belum ditetapkan" · `SearchAction`/sitelinks searchbox (belum ada
halaman hasil pencarian publik — ⌘K hanya palet navigasi) · `Event` agenda beranda (data
ada, tetapi daftar dinamis multi-item di beranda = lingkup pass tersendiri bila diminta).

## 3. Desain teknis

- `src/lib/public-jsonld.ts` — builder **murni** (tanpa DB): `buildOrganizationJsonLd(input)`,
  `buildWebsiteJsonLd(input)`, `buildProductJsonLd(input)`, `buildBreadcrumbJsonLd(items)`,
  `serializeJsonLd(value)`.
- **Keamanan serialisasi:** `JSON.stringify(...).replace(/</g, "\\u003c")` — mencegah
  breakout `</script>` dari konten CMS/DB (pola standar); tidak ada `dangerouslySetInnerHTML`
  tanpa escape ini; dirender sebagai
  `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(graph) }} />`.
- Origin absolut: `APP_URL` (pola `sitemap.ts`/`robots.ts` kini); slug di-encode.
- Pemasangan: beranda (`page.tsx`), `/produk` (`page.tsx`), `/produk/[slug]` — ketiganya
  sudah `force-dynamic` + sudah memuat datanya (nol query tambahan selain yang sudah ada;
  `legal_name` di beranda sudah di-query; kontak sudah dari settings).
- tanpa dependensi baru; tanpa migrasi; tanpa menyentuh 45 kontrak mobile.

## 4. Acceptance criteria

1. AC1 — Beranda memuat `@graph` `Organization`+`WebSite` dengan `name` = `legal_name` DB.
2. AC2 — Produk berharga > 0 memuat `offers` IDR dengan angka persis DB; produk tanpa harga
   **tidak** memuat `offers` sama sekali.
3. AC3 — Tidak pernah ada `availability`, `inventoryLevel`, `review` buatan, atau field
   sertifikasi pada keluaran builder (uji eksplisit: key tidak ada).
4. AC4 — `image` hanya dari `business_product_images` nyata; kosong → key tidak ada.
5. AC5 — Karakter `<` pada data (mis. nama produk) ter-escape `\u003c` (tidak bisa keluar script).
6. AC6 — Halaman kebijakan "belum ditetapkan" & rute noindex tidak menerima JSON-LD baru.
7. AC7 — `verify-public-seo-metadata` + seluruh tes domain D10 tetap hijau; validator
   schema.org (manual, pasca-merge) tanpa error untuk 3 halaman.

## 5. Rencana uji (`scripts/test-public-jsonld.mjs` + `test:public-jsonld`)

| ID | Skenario | Ekspektasi |
|---|---|---|
| T1 | builder Organization dgn input lengkap | `@type` benar, field = input |
| T2 | input kontak/alamat kosong | key tidak muncul (bukan string kosong) |
| T3 | produk harga `null`/`"0"` | `offers` ABSEN |
| T4 | produk harga `15000` | `offers.price="15000"`, `priceCurrency="IDR"` |
| T5 | input mengandung `</script><img src=x>` | keluaran memuat `\u003c`, tidak ada `<` mentah |
| T6 | breadcrumb 2–3 level | posisi 1..n, URL absolut benar |
| T7 | kontrak sumber-teks: `page.tsx` beranda & produk memanggil builder + `serializeJsonLd`; halaman `kebijakan` TIDAK diimpor/diubah | lulus |

## 6. Readiness gate §13 (mini-modul ini)

Struktur halaman disetujui (3 halaman sudah hidup & disetujui) ✔ · user flow tak berubah ✔ ·
data & sumber jelas (tabel §2) ✔ · hak akses: publik, tanpa perubahan ✔ · komponen
(builder murni, tanpa state interaksi) ✔ · error/empty = field dihilangkan jujur ✔ ·
SEO = inti modul; a11y tak terpengaruh (script tak terlihat) ✔ · kontrak backend tak
berubah ✔ · AC (§4) + test cases (§5) tersedia ✔ → **READY FOR CODING, menunggu
perintah "lanjut" pada pass berikutnya.**
