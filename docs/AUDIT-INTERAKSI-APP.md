# Audit Interaksi 66 Halaman `/app` — Srikandi Buana

Tanggal: 2026-12-07 · Penerus butir 4 rencana lanjutan `docs/AUDIT-UX-GLOBAL.md` (P4).

Metode (tiga lapis):
1. **Pemindaian statis otomatis** — `scripts/audit-app-interactions.mjs` (dapat dijalankan ulang): 66 `page.tsx` di bawah `src/app/app` + penutupan komponen lokal yang dipakainya; menghitung judul, PageHeader, EmptyState, umpan balik `result=`, form, tabel, aksi destruktif + konfirmasi, filter/pagination, istilah terlarang, dan warna hex literal.
2. **Penelusuran DOM nyata** — seluruh 66 halaman dirender pada aplikasi penuh lokal (PGlite + pglite-socket + jembatan TLS, `scripts/lib/local-app-db.mjs`) dan diperiksa di Chromium: nama aksesibel kontrol form, tombol ikon, alt gambar, hierarki `h1`, header tabel, dan pesan keadaan kosong.
3. **Probe interaksi** — satu alur klik nyata pada aksi destruktif (batalkan rapat): buka dialog → pastikan aksi belum terjadi → batal → konfirmasi → pastikan hasil terlihat.

**Catatan metode:** heuristik statis cenderung *melebih-lebihkan* temuan label (kontrol yang terlabeli lewat `<label>` pembungkus tidak terlihat oleh regex) — seluruh temuan label dikonfirmasi ulang di DOM browser sebelum diperbaiki. Dua temuan statis lain yang terbukti keliru: `generateMetadata` (tidak terdeteksi regex `export const metadata`) dan pesan kosong yang berada di `Card` (bukan parent langsung tabel).

## Rekap matriks (setelah perbaikan putaran ini)

| Metrik | Sebelum | Sesudah |
|---|---|---|
| metadata.title | 61/66 | **64/66** (2 sisanya wajar: halaman redirect `/app/anggota/komunitas`, `generateMetadata` `/app/bidang/[field]`) |
| Umpan balik aksi (`result=` → Notice/pesan) | 26/66 | **27/66** + 2 halaman yang sebelumnya **mengabaikan** hasil aksi kini menampilkannya |
| Aksi signifikan tanpa konfirmasi | **4** | **0** |
| Kontrol form tanpa nama aksesibel (DOM nyata) | 8 | **0** |
| Halaman tanpa `h1` (DOM nyata) | 1 | **0** |
| Istilah terlarang di UI | 0 | 0 |
| Warna hex literal di halaman | 5 | 2 (keduanya wajar — lihat P2-3) |

## Temuan berprioritas

### P1 — Aksi signifikan tanpa konfirmasi (SELESAI)

Empat aksi mengubah/menghapus data secara permanen atau signifikan dan **langsung terkirim sekali klik**, tanpa dialog:

| Aksi | Lokasi | Sifat |
|---|---|---|
| Hapus produk usaha | `field-business-catalog-section` | permanen |
| Hapus lot panen | `field-business-lot-section` | permanen |
| Arsipkan akun bagan | `finance-account-section` | status (dapat dikembalikan) |
| Batalkan rapat | `sekretariat/rapat` | status (rapat terjadwal dibatalkan) |

*Perbaikan:* komponen baru `src/components/confirm-button.tsx` — tombol submit yang membuka dialog konfirmasi `Modal` (dari `@/components/act`, dengan focus-trap + Escape) sebelum melanjutkan submit ke form induk. Aman dipakai dari server component karena tombol tidak perlu tahu action form; setelah dikonfirmasi form induk di-submit apa adanya. Teks konfirmasi memuat identitas objek (nama produk, kode lot, kode akun, judul rapat) dan menegaskan sifat permanen untuk hapus. *Verifikasi:* probe interaksi nyata — dialog terbuka dengan rincian benar, aksi tidak terjadi sebelum dikonfirmasi, tombol Batal menutup tanpa efek, konfirmasi menghasilkan redirect `?result=updated` + notifikasi hasil.

### P1 — Hasil aksi tidak terlihat pengguna (SELESAI)

1. **`/app/pengurus/persetujuan`** — `createApprovalDelegation`/`revokeApprovalDelegation` meng-redirect `?result=delegation-created|delegation-revoked|reason-required|invalid|stale|error` tetapi halaman **tidak membaca `result` sama sekali** — setiap simpan/cabut delegasi selesai tanpa kabar. *Perbaikan:* halaman kini menerima `searchParams` dan menampilkan `Notice` (success/neutral/danger/warning) untuk keenam nilai hasil.
2. **`/app/preferensi-email`** — `saveActivityEmailPreference` hanya `revalidatePath` — menyimpan preferensi terasa seperti tidak terjadi apa-apa. *Perbaikan:* action meng-redirect `?result=saved`; halaman menampilkan pesan status "Preferensi email tersimpan…" (`role="status"`).

### P2 — Konsistensi pola (catatan + perbaikan terarah)

1. **Keadaan kosong tidak seragam.** 36/66 halaman memakai komponen `EmptyState`; sisanya memakai teks inline "Belum ada…". Semua halaman berdaftar **sudah** memberi pesan saat data kosong (tidak ada daftar telanjang), tetapi bentuknya berbeda-beda. *Rekomendasi:* standarisasi bertahap ke `EmptyState` (atau varian ringan `EmptyInline`) lewat pass khusus — bukan perubahan mendadak di audit ini.
2. **Hierarki judul.** `/app/pengurus/penugasan` tidak memiliki `h1` (judul berada di `CardHeader` yang dirender sebagai `div`). *Perbaikan:* `h1` sembunyi (`sr-only`) "Penugasan Peran" — tampilan tidak berubah, outline halaman benar.
3. **Warna hex literal.** 5 halaman terdeteksi; setelah ditelusuri: 3 murni sisa styling (`/app/berkas`, `/app/pengurus`, `/app/sekretariat/presensi`) → **ditokenisasi** ke `var(--sb-primary-200|700|800)`, `var(--sb-data-blue)`, `var(--sb-warning)` (elemen kini mengikuti tema aktif); 2 sisanya wajar — `#5d8432` di launcher adalah *default konfigurasi warna bidang* (data-driven, memang boleh berbeda per bidang), dan `rgba(...)` pada `box-shadow` (bukan warna solid).
4. **Label form.** Heuristik statis melaporkan ~110 "kontrol tanpa label" — hampir semuanya keliru (label pembungkus). Konfirmasi DOM menemukan **8 kontrol benar-benar tanpa nama aksesibel**: input file `file-upload-field` (label visual tidak ter-associate), `catatan` di penugasan (×2 bentuk), `member_number`/`note` di `/app/sekretariat/anggota` (×2 bentuk). *Perbaikan:* `htmlFor`+`useId` pada input file; `aria-label` pada kontrol sisanya. Setelah diperbaiki: **0**.

### P3 — Terminologi
Tidak ada istilah terlarang ("JALUR", "zona wadah", "Rumah Komunitas", dll.) di 66 halaman + komponen terkait. Kontrak `verify-ui-consistency` (kini 218 file) tetap menjadi penjaga otomatis.

### P4 — Cakupan
- Metadata ditambahkan: `/app/sekretariat/pendaftaran`, `/app/agenda-saya`, `/app/preferensi-email`. Dua halaman sisanya wajar tanpa metadata (halaman redirect; halaman dengan `generateMetadata` dinamis).
- Saran minor tercatat tanpa perubahan: tombol "Hentikan undangan" pada `/app/sekretariat/rapat` (aksi minor, dapat dibatalkan dengan menambahkan ulang) belum punya konfirmasi; `/app/sekretariat/rapat` juga belum menampilkan `Notice` hasil `email_queued|email_unchanged` yang dikirim action penerima email (redirect `result=` ada, pemetaan Notice belum).

## Regresi setelah perbaikan
- `tsc --noEmit` 0 galat · `verify-ui-consistency` 218 file bersih · `test-responsive-pages` **PASS** (118 rute × 320/768/1200px) · probe interaksi konfirmasi **PASS**.

## Rencana lanjutan
1. ~~Standarisasi keadaan kosong~~ — SELESAI (2026-12-07, pass interaksi 2): komponen `EmptyInline` (`@/components/ui`) menggantikan 20 pesan inline beragam di 10 file (padding/ukuran teks disatukan `px-4 py-8 text-[12px]`); halaman dengan empty state berdesain khusus (berkas, pengurus/anggota, dll.) tetap apa adanya.
2. ~~Notice hasil undangan + konfirmasi "Hentikan undangan"~~ — SELESAI (2026-12-07): koreksi temuan — `email_queued|email_unchanged` ternyata **sudah** punya Notice sejak awal; yang belum adalah `removeMeetingEmailRecipient` (tanpa redirect/umpan balik) → kini `?result=email_removed` + Notice, dan tombol "Hentikan undangan" kini berkonfirmasi (`ConfirmButton`).
3. ~~Audit perilaku klik yang lebih luas~~ — SELESAI (2026-12-07): `scripts/test-form-interactions.mjs` (`npm run test:form-interactions`) — uji klik form end-to-end 6 kasus × 6 modul di atas harness lokal: rapat baru (sekretariat, + umpan balik `?result=created`), submit kosong terblokir (validasi), akun bagan (keuangan, `account-created`), tambah produk (bidang usaha, modal), tugas baru (pengurus, modal client), tulis topik (forum). **PASS 6/6**. Temuan metode (dokumentasi): (a) browser konteks berbagi cukup state untuk mengganggu identitas sesi antar kasus — isolasi browser per kasus wajib; (b) akun uji tanpa `email_verified_at` tidak lolos filter `resolveIdentity` (redirect /masuk); (c) `organization_admin` tidak punya izin tulis bidang/finance-accounts (by design) — uji peran bidang memerlukan `field_coordinator` + unit + `field_applications` + `memberships` aktif.
