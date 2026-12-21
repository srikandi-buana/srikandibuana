# V10_DOMAIN_SITUS_PUBLIK.md — Domain D10: Situs Publik & CMS

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D10 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#10 dari 12 domain** — wajah publik organisasi (kredibilitas & transparansi), risiko konten-usang lebih dari risiko teknis. Antrian: D1 ✅ D3 ✅ D5 ✅ D4 ✅ D6 ✅ D8 ✅ D7 ✅ D2 ✅ D9 ✅ → **D10** → D11 → D12.
**Basis:** ADR-005 · UX §2.1/§2.4/§3/§4 (T14) · Foundations §1/§2 · bukti produksi (`website_pages` + revisi, `partnership_inquiries`).

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| CMS halaman (`website_pages` + `website_page_revisions` — 0056) | **RETAIN + REFACTOR** | Versi halaman ada; **setiap halaman publik wajib punya pemilik + tanggal "diperbarui"** (UX §2.1) |
| Halaman publik statis (landing, `/transparansi`, `/dokumen`, `/faq`, `/bantuan`, `/privasi`, `/syarat`, `/kebijakan/[slug]`, `/tutorial/[slug]`, `/galeri`, `/kabar`) | **RETAIN + REFACTOR** | Konten = CMS/arsip; kebijakan: 3 halaman "belum ditetapkan" **JANGAN diubah** (aturan permanen) |
| Publikasi pejabat (0058 officer_position_publication) | **RETAIN** | Struktur pengurus tampil publik dari data |
| Kontak publik (0057 public_contact_email) | **RETAIN** | Form kontak → email |
| Kemitraan (`partnership_inquiries` — 0092; `/kemitraan` + `/kemitraan/verifikasi/[token]`) | **RETAIN + REFACTOR** | Status inquiry terlacak; token verifikasi mitra = makna jelas |
| Ulasan produk publik (`business_product_reviews` — 0109; `/produk`, `/lot/[slug]`+qr, `/pemesanan`) | **RETAIN** | Milik data D4; etalase = tanggung jawab D10 (jembatan) |
| SEO & metadata (`verify-public-seo-metadata`) | **RETAIN + REFACTOR** | Metadata konsisten per halaman |
| Verifikasi surat publik (`/verifikasi-surat/[token]`) | lihat **D6** | Hasil tegas |
| Transparansi (`/transparansi` + laporan) | **RETAIN + REFACTOR** | Angka = query + periode (aturan #2 UX) |

---

## 1. Scope & goal
- **Scope:** seluruh lapisan publik: landing, CMS konten, kabar/kebijakan/FAQ/tutorial/galeri, transparansi & dokumen publik, kontak, kemitraan, etalase lot/produk, SEO.
- **Goal:** pengunjung menemukan informasi yang **benar, terkini, dan dapat diverifikasi**; calon mitra/pelanggan punya jalur jelas; konten punya pemilik.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Tamu | baca semua halaman publik, verifikasi surat/token, kirim kontak/inquiry | publik |
| Redaksi (secretary/org_admin) | kelola konten CMS | `organization` |
| Platform admin | kelola tema/template situs | `platform` |
**Aturan:** konten publik = tanggung jawab redaksi yang tercatat; tanpa tombol dekoratif (aturan #1); halaman "belum ditetapkan" (non-Bab-28) **tidak diubah**.

## 3. Data
`website_pages` (slug, judul, isi rich-text 0070, status, pemilik) + `website_page_revisions` (riwayat versi) · `partnership_inquiries` (nama, kontak, jenis, status, token verifikasi) · `business_product_reviews` (data D4, ditampilkan D10) · publikasi pejabat (kolom/konfigurasi 0058) · kontak (0057). Terhubung: `secretariat_documents` (dokumen publik D6), laporan keuangan (D3), `file_assets` (galeri/unduhan).
**Aturan:** setiap halaman publik = pemilik + `updated` terlihat; revisi CMS = arsip (tanpa DELETE).

## 4. Workflow
1. **Konten:** draf → tinjau → terbit (revisi tersimpan) → pembaruan (revisi baru) → arsip.
2. **Kontak:** tamu isi form → email ke redaksi (`public_contact_email`) + entri tercatat.
3. **Kemitraan:** `/kemitraan` → inquiry (`partnership_inquiries`) → tindak lanjut pengurus → token verifikasi mitra (`/kemitraan/verifikasi/[token]`) dengan makna jelas (apa yang diverifikasi).
4. **Etalase:** produk/lot (data D4) tampil publik + QR lot (`/lot/[slug]/qr`) + pemesanan.
5. **Transparansi:** terbitkan laporan/dokumen (sumber D3/D6) → angka = query + periode.

## 5. UI & navigasi
Sitemap publik = UX §5.1 (dilindungi). **REFACTOR:** (a) tanggal "diperbarui" + pemilik di setiap halaman; (b) hasil verifikasi token = bahasa tegas; (c) status inquiry kemitraan terlihat; (d) etalase menampilkan status live (aturan #2; bukan katalog mati).

## 6. API & kontrak
Halaman publik = server components + konten CMS. Rute terkait: `/verifikasi-surat/[token]`, `/kemitraan/verifikasi/[token]`, `/verifikasi-email/[token]` (D1), `/lot/[slug]/qr`. Aksi: `website-pages.ts`, `public-policies.ts`, `public-site-settings.ts`, `login-page-content.ts`, `partnership-inquiries.ts`, `public-product-reviews.ts`. Format PDF laporan publik = kontrak (Foundations §2).

## 7. Mobile
Tamu mobile memakai web publik (responsive). **Aturan parity:** tautan yang dibagikan ke aplikasi (deep link produk/kabar) harus berfungsi.

## 8. State model & validation
12 state wajib untuk bagian dinamis (etalase, inquiry, verifikasi); halaman konten statis = **stale** minimal ("diperbarui"). Kritis: **error** (token verifikasi salah → hasil tegas, bukan kosong), **validation** (form kontak/inquiry), **empty** (hasil pencarian/etalase kosong). 

## 9. Error handling
404 publik = halaman ramah + jalur bantuan; token tidak valid = penjelasan + kontak; form gagal kirim = pesan + data tidak hilang (retry).

## 10. Audit & analytics
Penerbitan/perubahan konten = `website_page_revisions` + audit; inquiry tercatat. Analytics publik: kunjungan/interaksi = query periode (aturan #2); **tanpa pelacakan berlebihan** (kebijakan privasi berlaku).

## 11. Notification
Inquiry baru (ke redaksi), balasan inquiry (ke mitra), kontak masuk. Bersumber + deep-link.

## 12. Integration
D6 (dokumen/verifikasi surat), D3 (laporan transparansi), D4 (etalase produk/lot), D8 (kabar/umpan publik), D12 (tema, file), email (kontak/inquiry).

## 13. Migration & data historis
Tidak ada migrasi baru; `website_page_revisions` = arsip. Migrasi bebas berikutnya = **0122**. **Pengecualian permanen:** halaman berstatus "belum ditetapkan" di luar Bab 28 tidak boleh diubah isinya (aturan proyek).

## 14. Testing (ada + wajib)
Ada: `test-website-pages`, `verify-website-pages-contract`, `verify-public-policy-contract`, `verify-public-profile-content`, `verify-public-seo-metadata`, `test-public-transparency`, `test-partnership-inquiries`, `test-public-product-reviews`. **Wajib tambah:** uji tanggal-pembaruan tampil, uji token kemitraan (valid/tidak), uji angka transparansi traceable. ✅ (batch 3) `verify-public-traceability` (`test:public-traceability`): tanggal-pembaruan tampil (dari `updated_at` sumber), token kemitraan (hash SHA-256, sekali pakai 48 jam, token mentah tak dicatat), angka transparansi traceable (hanya laporan `ratified` + angka beku).

## 15. Rollout & release
Perubahan konten = tanpa deploy (CMS); perubahan template/tema = rilis kecil + pratinjau publik. Parity tool hijau bila menyentuh migrasi.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Konten usang/tidak konsisten merusak kepercayaan | tinggi | pemilik + tanggal perbarui; review berkala (Fase 8 governance) |
| Angka transparansi tak terlacak | tinggi | aturan #2 + uji |
| Token verifikasi membingungkan (mitra/surat) | sedang | bahasa tegas (UX §2.1/§2.4) |
| Tombol/CTA mati di halaman publik | sedang | aturan #1 + daftar periksa §10 UX |

## 17. Acceptance criteria (D10 "selesai")
1. Setiap halaman publik menampilkan pemilik + tanggal "diperbarui".
2. Angka transparansi dapat ditelusuri ke sumber + periode (uji).
3. Rantai inquiry kemitraan (kirim → tindak lanjut → verifikasi token) teruji.
4. Verifikasi surat & lot QR berfungsi tegas (valid/tidak).
5. Regresi tes domain hijau; tidak ada CTA dekoratif (audit manual daftar periksa).

## 18. Rollback plan
Konten = revisi CMS (kembali ke versi sebelumnya); kode template = revert PR.

## 19. DECISION PENDING (domain)
1. Identitas visual final (Figma vs GDS — UX §9.7) — tema tetap token-driven.
2. Kebijakan cookie/analitik publik (privasi).
3. Multi-bahasa (UX §9.4) — saat ini Bahasa Indonesia.

## 20. Dokumen terkait
ADR-005 · UX §2.1/§2.4/§3/§4 (T14)/§5.1 · Foundations §1/§2 · Standards §4/§7 · domain: D6 (verifikasi/dokumen), D3 (transparansi), D4 (etalase), D8 (kabar), D12 (tema).
