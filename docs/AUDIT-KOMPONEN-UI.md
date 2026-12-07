# Audit & Seragam Komponen UI

Status: **pass seragam 1 selesai** (lihat bagian 4). Dokumen ini adalah inventaris
komponen UI terhadap model referensi (struktur dashboard + daftar komponen umum),
catatan keputusan kanonik — mana yang menjadi **satu-satunya sumber** untuk model
atau gaya yang sama — dan daftar sisa yang belum diseragamkan.

Prinsip yang diikuti:

1. **Satu sumber per model/gaya.** Bila dua komponen mewakili hal yang sama, satu
   menjadi kanonik; yang lain menjadi pembungkus tipis atau dihapus.
2. **Semua warna gaya berasal dari token tema** (`--sb-*`) atau turunan
   `color-mix`-nya, agar preset tema Studio selalu mengendalikan tampilan
   (keputusan yang disetujui pada audit tema). Hex mentah hanya diizinkan untuk
   warna **teknis** (putih/hitam titik grafik, mask) dan **karya grafis** (ilustrasi
   SVG, ornamen brand, konten editorial) — terdaftar di bagian 5.
3. **Setiap komponen wajib lolos checklist kondisi** (bagian 6); yang otomatis
   diuji ditandai skripnya.

---

## 1. Struktur dashboard → komponen nyata

| Bagian model referensi | Komponen di aplikasi ini |
|---|---|
| Topbar (identitas, pencarian, notifikasi, profil) | `core-shell.tsx` (topbar), `search-dialog.tsx` (⌘K), `notifikasi-client.tsx`, `identity-context-bar.tsx` |
| Sidebar / navigasi utama | `core-shell.tsx` (rail area), `app-frame.tsx`, `bottom-nav.tsx` (ponsel) |
| Header konten (judul + deskripsi + aksi) | `ui.tsx › PageHeader` |
| Filter & kontrol | `act.tsx › SearchBox/Segmented`, `data-table.tsx` (filter internal), `finance-period-controls.tsx` |
| Kartu KPI / ringkasan | `ui.tsx › StatCard` (kartu halaman), `dash-kit.tsx › KpiStrip` (strip dashboard), `ui.tsx › SummaryStrip` (angka kerja) |
| Grafik & visualisasi | `dash-kit.tsx › ActivityChart/DonutCard/GrowthCard`, `ui.tsx › Sparkline` |
| Tabel / daftar detail | `data-table.tsx` (pencarian, sort, paginasi, aksi baris) |
| Aktivitas / notifikasi | `dash-kit.tsx › AgendaCard/RecentCard/NewsCard`, `notifikasi-client.tsx` |
| Loading / kosong / error | `app-loading.tsx`, `ui.tsx › EmptyState` (**satu sumber**, varian `full`/`compact`), `error-state.tsx`, `ui.tsx › Notice` |

## 2. Inventaris komponen per kategori (10 kategori referensi)

| Kategori | Sumber kanonik | Catatan |
|---|---|---|
| 1. Fondasi desain | `globals.css` (token `--sb-*`, `@theme`), `src/lib/tone.ts` (nada), `src/lib/stat-tints.ts` (palet tint) | Tipografi/spacing/radius/bayangan lewat token |
| 2. Layout & wadah | `core-shell.tsx`, `app-frame.tsx`, `public-shell.tsx`, `ui.tsx › Card/CardHeader/SectionTitle` | `sb-card` = satu gaya kartu |
| 3. Navigasi | `core-shell.tsx`, `bottom-nav.tsx`, `ui.tsx › Tabs` (navigasi antar-halaman), `act.tsx › Segmented` (pilihan dalam halaman) | Dua kontrol ini **berbeda peran** — dipertahankan, gaya seragam |
| 4. Tombol & aksi | `act.tsx › Btn` (operasional), kelas `sb-btn sb-btn-*` (pola baku semua tombol termasuk `<a>`/`<Link>`) | 6 varian: primary/outline/ghost/danger/accent/soft |
| 5. Form & kontrol | `act.tsx › Field/TextInput/Select/TextArea`, kelas `sb-input`, `file-upload-field.tsx`, `modal-form.tsx` (pola form-dialog) | Validasi server action |
| 6. Tampilan data | `data-table.tsx` (primitif tabel), `crud-tables.tsx` (layar CRUD gabungan), `ui.tsx › StatCard/SummaryStrip/Badge/StatusBadge/Avatar/Progress/InfoTip`, `dash-kit.tsx › KpiStrip` | Lihat bagian 3 untuk kartu ringkasan |
| 7. Grafik | `dash-kit.tsx › ActivityChart/DonutCard`, `ui.tsx › Sparkline` | Warna seri = token data (`--sb-data-*`) |
| 8. Umpan balik & status | `ui.tsx › Notice/EmptyState/ComingSoonBadge`, `act.tsx › Toaster`, `app-loading.tsx` (skeleton), `error-state.tsx` | `TONE_STYLES` → kelas `sb-tone-*` |
| 9. Overlay | **`act.tsx › Modal` — satu sumber dialog** (focus trap, Escape, kunci scroll, pulih fokus); `modal-form.tsx` (pembungkus), `search-dialog.tsx`, `ui.tsx › InfoTip` (tooltip) | |
| 10. Media & lampiran | `file-preview-client.tsx`, `product-gallery.tsx`, `file-upload-field.tsx` | |

## 3. Keputusan kanonik — "sumber, model, atau gaya yang sama"

| Dulu (paralel) | Kini (satu sumber) | Tindakan |
|---|---|---|
| `TINT` (ui.tsx, hex) **dan** `KPI_TINT` (dash-kit.tsx, hex) — dua peta palet tint | `src/lib/stat-tints.ts` — `STAT_TINT`, `KPI_TINT`, `CATEGORY_INK`, semua `var(--sb-*)` + `color-mix` | Dua peta lama dihapus; StatCard & KpiStrip impor dari satu modul |
| `NoRows` (act.tsx) **dan** `EmptyState` (ui.tsx) — dua tampilan kosong | `ui.tsx › EmptyState` (varian `compact`) | `NoRows` = pembungkus `EmptyState compact` |
| `ModalForm` (dialog sendiri) **dan** `Modal` (act.tsx) — dua perilaku dialog | `act.tsx › Modal` | `ModalForm` dibangun di atas `Modal` (focus trap Tab ikut menyusul) |
| `TONE_STYLES` dengan 5 hex border inline | Kelas `.sb-tone-*` di `globals.css` (border `color-mix` token) | `tone.ts` tinggal memetakan nama kelas |
| Tombol hapus `hover:!bg-[#a03330]`, ikon `text-[#a33a36]` | `.sb-danger-solid-hover`, `.sb-icon-danger` | data-table.tsx |
| 8 warna kategori `search-dialog` (hex) | Keluarga token: `--sb-data-*`, `--sb-primary`, `--sb-danger`, `--sb-muted` | Pembeda kategori tetap, sumber warna tunggal |
| `TILE`/ikon `RecentCard`/label sumbu chart (hex) | `CATEGORY_INK`, `--sb-muted` | dash-kit.tsx |
| Sparkline tren turun `#b54708` | `var(--sb-danger)` (konvensi naik=positif, turun=negatif) | ui.tsx |

**Peran kartu ringkasan (dipertahankan, bukan duplikat):**
`StatCard` = kartu ringkasan per halaman (ikon + angka + catatan);
`KpiStrip` = strip KPI dashboard (padat, watermark, delta);
`SummaryStrip` = baris angka kerja bertautan. Ketiganya kini berbagi **palet
tint yang sama** (`stat-tints.ts`) sehingga tidak bisa lagi berbeda gaya.

## 4. Hasil pass seragam 1 (perubahan kode)

- `src/lib/stat-tints.ts` (baru) — satu sumber palet tint.
- `src/lib/tone.ts` — `TONE_STYLES` → kelas `sb-tone-*` (0 hex).
- `src/app/globals.css` — kelas `.sb-tone-*`, `.sb-danger-solid-hover`, `.sb-icon-danger`.
- `src/components/ui.tsx` — `STAT_TINT` impor; `EmptyState` varian `compact`; Sparkline token.
- `src/components/dash-kit.tsx` — `KPI_TINT` impor; `KpiTone` dari `stat-tints`; TILE/label sumbu token.
- `src/components/act.tsx` — `NoRows` membungkus `EmptyState`.
- `src/components/modal-form.tsx` — dialog di atas `Modal`.
- `src/components/data-table.tsx`, `src/components/search-dialog.tsx` — hex → token/kelas.

Uji yang menjaga: `verify-ui-consistency.mjs` (218 file), `tsc --noEmit`,
`verify-core-shell-contract.mjs`, `verify-design-theme-contract.mjs`, build produksi.

## 5. Allowlist sadar (bukan gaya UI — jangan diseragamkan)

| Kelompok | File | Alasan |
|---|---|---|
| Karya grafis | `dashboard-art.tsx`, `hero-ribbon.tsx` | Ilustrasi/ornamen SVG brand |
| Putih/hitam teknis | `dash-kit.tsx` (`#fff` titik chart, `#000` mask) | Operasi grafis, bukan warna tema |
| Data konten | `src/data/content.ts` | Konten editorial, bukan gaya |
| Turunan warna email | `email-branding.ts`, template email | Klien email tidak mendukung `var()`/`color-mix` — hex turunan dari `emailColorScheme` |
| Schema tema | `design-theme-schema.ts`, `seed` | Definisi warna preset (sumber token) |
| Ornamen shell | `app-shell.tsx`, `public-shell.tsx` (garis/bayangan dekoratif) | Pass seragam 2 — petakan ke token turunan |

## 6. Checklist kondisi per komponen (model referensi)

| Kondisi | Status | Penjaga |
|---|---|---|
| Normal, hover, aktif, fokus | ✓ | `verify-ui-consistency` (kelas `sb-btn`/`sb-input` baku) |
| Disabled | ✓ | `Btn` (`disabled \|\| loading`) |
| Loading | ✓ | `Btn loading` (spinner), `app-loading.tsx` (skeleton) |
| Error | ✓ | `Notice`, `error-state.tsx`, validasi server action |
| Responsif | ✅ | **G3** tertangani: `test-responsive-pages.mjs` (118 rute × 320/768/1200px) + dua test baseline responsif pulih |
| Keyboard | ✓ dialog | `Modal` focus-trap + Escape; `InfoTip` hover/focus |
| Ikon berlabel | ✓ | `aria-label`/`title` pada tombol ikon |
| Kontras | ✓ | token tema (pasangan fg/bg diuji manual per preset) |

## 7. Pass seragam 2 — SELESAI

1. ✅ Ornamen `app-shell.tsx`/`public-shell.tsx` → token: 12 hex →
   `--sb-on-accent` (4 nuansa coklat gelap disatukan), `--sb-footer-ink`
   (3 nuansa hijau footer disatukan), `--sb-primary-200/800`,
   `--sb-search-ink`, `--sb-accent-500`. Kedua file kini 0 hex.
2. ✅ Warna chart diperiksa: seluruh seri `ActivityChart`/donut sudah
   `var(--sb-data-*)`/`--sb-primary`; 2 hex legenda tersisa di
   `pengurus/page.tsx` → `var(--sb-muted)`/`var(--sb-danger)`.
3. ✅ Konsolidasi CRUD: `master-crud.tsx` + `inventory-crud.tsx`
   (dua file paralel, 4 layar, model Column+FormField+DataTable yang sama)
   → **`crud-tables.tsx`** — satu modul, 4 layar, satu sumber pola.

Sisa berikutnya: gap G4 (subdomain komunitas) dan G5 (angka hiasan), lihat `docs/JOURNEY-MAP.md`.
