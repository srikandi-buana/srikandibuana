# LANDING_AUDIT_G1.md — Audit Isi Beranda terhadap 13 Item Mandat §3 (Klaim = Bukti + Inventaris CTA)

> V10 · 2026-12-24 · Pass 2 mandat website publik · Gap **G1** · Status: **AUDIT BERBUKTI —
> tidak ada perubahan kode pada pass ini.** Sumber: pembacaan penuh `src/app/(public)/page.tsx`
> (463 baris), `src/components/public-home-hero.tsx`, `PublicFooter` (`public-shell.tsx`),
> `public-site-settings.ts`, dan `public/images/` — per commit main `442fffe`.

## 0. Koreksi terhadap audit Pass 1 (jujur, mengikat)

1. **Hero beranda SUDAH memakai foto nyata** — default `/images/hero-pemanen.jpg` (+ tersedia
   `hero-kebun.jpg`, `hero-dasbor.jpg`, `hero-pemanen.webp`) dan mendukung `imageAssetId`
   unggahan CMS + kredit visual (`profileContent.heroCredit`). Pass 1 menulis "belum ada audit
   hero image" → kini teraudit: **ADA, nyata, ber-alt-text, `fetchPriority="high"`**.
2. **Galeri foto produk SUDAH ADA** (`business_product_images` 0061 — `image_path`,
   `alt_text`, `caption` + `ProductGallery`) → koreksi untuk register G5 & IA §5.7.

## 1. Audit per 13 item mandat §3

| # Item | Isi nyata (bukti kode) | Klaim = bukti? | Catatan |
|---|---|---|---|
| 1 Header+nav | `PublicHeader` DB-driven + ⌘K | ✔ | Tombol kontak/masuk = flag |
| 2 Hero | `hero.eyebrow/title/subtitle/description` dari settings; 4 varian (default/split/editorial/minimal); CTA utama→`/gabung` (flag `membershipInterest`) atau `user.home` bila sudah masuk; CTA kedua→`/profil`; alt-text + kredit | **✔ foto nyata, bukan slogan kosong** — teks hero dari CMS (perlu review redaksi utk kualitas copy, bukan kode) | `min-h-11` target sentuh ✔ |
| 3 Pengenalan singkat | Section "Mengurus organisasi terasa lebih ringan." + 3 poin (tepat&terbaru / aman&teratur / tak terlewat) + `DashboardArt` + CTA `/profil` | ⚠ **klaim kualitas tanpa tautan bukti langsung** ("Selalu tepat dan terbaru", "Tidak ada yang terlewat") — klaim moderat tentang sistem; mandat meminta "jangan klaim besar tanpa bukti" → **rekomendasi R1** | — |
| 4 Fokus kerja/bidang | `field_applications` (DB, `is_enabled`, `mandate` rich-text, ikon per `field_key`; empty state jujur + `PublicDataUnavailable` saat DB gagal) | ✔ dari data | — |
| 5 Program unggulan | **Section `MODULES` statis** (Keanggotaan/Agenda/Keuangan/Pertanian/Pelatihan/Usaha — deskripsi kemampuan, bukan program organisasi) + section bidang | ⚠ Mandat minta **program unggulan**; kini = daftar kemampuan platform (`MODULES` hardcoded). Pemetaan "program unggulan organisasi" = **belum punya section sendiri** → rekomendasi R2 | Jangan diklaim sebagai program |
| 6 Produk & potensi ekonomi | `loadKatalogProduk({limit:4})` (DB): nama, produsen/kategori, **harga DB dgn fallback jujur "Hubungi kami"**, CTA `/produk`, empty state jujur | ✔ tidak ada harga karangan | — |
| 7 Dokumentasi kegiatan nyata | Section agenda: kegiatan DB `open_to_public`, status `scheduled/in_progress`, tanggal≥hari ini Asia/Jakarta, lokasi+jam; empty state jujur 2 kalimat | ✔ nyata; **dokumentasi foto** ada di `/galeri`, bukan di beranda → rekomendasi R3 (tautan galeri dari section) | CTA "Semua agenda" → `/kegiatan` |
| 8 Dampak terverifikasi | Section transparansi: copy "Setiap dokumen yang tampil sudah melalui proses resmi kami. Data pribadi … tetap terjaga" + CTA `/transparansi` & `/dokumen` (masing2 di balik feature flag) | ✔ **tanpa angka besar di beranda** (aman); angka traceable ada di `/transparansi` (`test:public-traceability`) | CTA "Minat bergabung" → `/gabung` |
| 9 Artikel pilihan | **TIDAK ADA** (tergantung modul editorial §5 yang belum ada) | — | R4 = bangun SETELAH DP #E1 |
| 10 Profil mitra berizin | **Section "Ruang Sosial"** = perkenalan forum/komunitas (copy + 2 kartu) + **statistik DB nyata** (`loadStatistikKomunitas`: totalKomunitas/totalTopik/totalAnggota — di-query, bukan statis; null → disembunyikan) | ✔ angka = query; ⚠ tetapi ini **bukan profil mitra** — mandat item 10 (mitra berizin publik) belum punya section → R5 | — |
| 11 Ajakan berpartisipasi | Kartu gelap "Mari bertumbuh dan berkarya bersama." — `/gabung` (disembunyikan bila sudah masuk; flag `membershipInterest`) + copy "langsung aktif dalam satu langkah" | ✔ | — |
| 12 Ajakan kerja sama | **TIDAK ADA section khusus di beranda** — jalur kerja sama ada di `/kemitraan` (nav + section transparansi tdk menautkannya) → rekomendasi R6 (CTA eksplisit "Ajukan kerja sama" → `/kemitraan`, mis. di section transparansi/join) | — | — |
| 13 Footer | `PublicFooter`: identitas + sosial (hanya yang terbit) + kontak bersyarat (email/jam/alamat/telepon tampil hanya bila diisi) + grup nav + kebijakan | ✔ identitas & kontak resmi; field kosong = tidak dikarang ✔ | — |

## 2. Inventaris CTA beranda (semua punya tujuan nyata — mandat §3 "setiap CTA jelas")

| Teks CTA | Tujuan | Syarat tampil |
|---|---|---|
| (hero utama, `hero.primaryLabel`) | `/gabung` atau `user.home` | tamu + flag `membershipInterest` |
| (hero kedua, `hero.secondaryLabel`) | `/profil` | selalu |
| "Kenali organisasi kami" | `/profil` | flag `home.capabilities` |
| "Semua agenda" | `/kegiatan` | flag activities |
| "Lihat produk" | `/produk` | flag products+productCatalogue |
| "Laporan keuangan" | `/transparansi` | flag transparencyReport |
| "Dokumen publik" | `/dokumen` | flag documents |
| "Minat bergabung" | `/gabung` | flag membershipInterest |
| "Buka Forum"/"Lihat Komunitas" | `/forum`, `/app/komunitas` | sudah masuk |
| "Gabung Sekarang"/"Masuk" | `/gabung`, `/masuk` | tamu |
| "Daftar" | `/gabung` | tamu + flag join+membershipInterest |

**Tidak ada tombol dekoratif** (semua `Link` dengan tujuan; aturan UX #1 patuh).

## 3. Perilaku responsif & state (bukti kelas + kode)

- Responsif: grid bertahap `grid-cols-2 → sm:3 → md:6` (capability), `sm:2 → lg:4` (bidang/produk), `md:3` (agenda), `clamp()` spacing & tipografi hero sampai 3840px; target sentuh CTA `min-h-11` (≥44px, sejalan WCAG 2.2 AA).
- State per section: **loading** = dirender server (force-dynamic) · **error DB** = `PublicDataUnavailable` dgn `retryHref` (bidang/produk) atau kalimat jujur ("Agenda belum dapat dimuat…") · **empty** = `EmptyState` / kalimat jujur per section · **fitur mati** = section `hidden` via flag → **tidak ada section kosong**.
- Tanpa angka dashboard statis; satu-satunya angka beranda = `statistikSosial` dari query (aturan UX #2 patuh).

## 4. Rekomendasi bernomor (belum dikerjakan — butuh PR tersendiri; beberapa butuh keputusan)

| ID | Rekomendasi | Prasyarat |
|---|---|---|
| R1 | Tautkan 3 klaim section pengenalan ke bukti (mis. "riwayat perubahan" → halaman transparansi/dokumen) atau lembutkan kalimat | copy redaksi |
| R2 | Section "Program unggulan" dari data program (kandidat: `business.ts` programs) atau relabel jujur "Bidang & layanan" | keputusan user (data program publik?) |
| R3 | Tambah tautan "Dokumentasi kegiatan" → `/galeri` pada section agenda | **✅ DIKERJAKAN** 2026-12-24 (`test:beranda-cta`) |
| R4 | Section artikel pilihan di beranda | **DP #E1** (editorial) |
| R5 | Section mitra berizin publik (hanya yang memberi izin) | data izin mitra (user) |
| R6 | CTA eksplisit "Ajukan kerja sama" → `/kemitraan` di beranda | **✅ DIKERJAKAN** 2026-12-24 — dijaga flag `features.partnerships` yg sama dgn halaman `/kemitraan` (`test:beranda-cta`) |
| R7 | Section 3 `MODULES`: jadikan dari `settings`/data agar bisa dikelola pengurus (kini hardcoded) | keputusan kecil |
