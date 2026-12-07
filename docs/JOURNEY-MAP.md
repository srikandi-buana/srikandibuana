# Journey Map End-to-End — Srikandi Buana

> **Status**: dokumen resmi (P1-3 `AUDIT-UX-GLOBAL.md`). Disusun dari jalur nyata di kode
> (rute, server action, migrasi) dan diuji sebagai satu perjalanan oleh skrip uji yang
> dirujuk di setiap tahap. Perbarui dokumen ini setiap kali alur berubah.
>
> Legenda: ✅ hidup & teruji · ⚠ hidup, ada catatan · ❌ belum ada / menunggu keputusan.

---

## Peta besar

```text
Perjalanan A   Pengunjung ──► Kontributor (KMT-)                [akuisisi]
Perjalanan B   Kontributor ──► pengajuan Resmi/Mitra ──► anggota aktif
Perjalanan C   Anggota aktif (keseharian: portal, forum, email)
Perjalanan D   Pengurus (sekretariat & keuangan)
Perjalanan E   Pemulihan akses (lupa sandi, keamanan)
```

---

## Perjalanan A — Pengunjung → Kontributor

| # | Tahap | Touchpoint | Yang terjadi di sistem | Status · uji |
|---|---|---|---|---|
| A1 | Mendarat | `/` (beranda), `/profil`, `/kegiatan`, `/produk`, `/dokumen`, `/forum` | Konten dari `public_site` + `content.ts` | ✅ `verify-website-pages-contract` |
| A2 | Tertarik | CTA "Daftar" / "Minat bergabung" | `/gabung` me-redirect ke `/masuk?mode=daftar` (satu pintu, tanpa halaman baru — keputusan MSG-73) | ✅ `verify-core-shell-contract` |
| A3 | Mendaftar | `/masuk?mode=daftar` (formulir gabungan) | `submitGabungGabungan` (`gabung-registration.ts`): data diri + kata sandi + setuju S&K (`/syarat`) → akun + catatan **Kontributor (KMT-)** + `sendMemberRegistrationEmail` | ✅ `test-member-onboarding` (email pendaftaran terkirim tanpa campur tangan petugas) |
| A4 | Verifikasi email | `/verifikasi-email/[token]` (tautan 48 jam, sekali pakai, hash) | Halaman sukses: "Email terverifikasi — Anda tercatat sebagai Kontributor" + penegasan **bukan anggota resmi** + "Langkah berikutnya (opsional)" → `/app/profil` | ✅ `test-member-email` (email-link verification, one-use) |
| A5 | Masuk pertama | `/masuk` | Login → sesi → `/app` (launcher per-peran) | ✅ `verify-member-flow-contract` |

**Prinsip yang mengikat** (keputusan MSG-69/71/74/75): istilah pengguna = **Kontributor**;
label internal "JALUR" dilarang tampil; verifikasi email TIDAK menjadikan anggota aktif;
kelanjutan bersifat **opsional** di `/app/profil`, bukan dorongan di akhir alur; copy
profesional (bukan sistem "copy").

---

## Perjalanan B — Kontributor → anggota aktif (Resmi / Mitra)

| # | Tahap | Touchpoint | Yang terjadi di sistem | Status · uji |
|---|---|---|---|---|
| B1 | Memilih jalur | `/app/profil` (opsi "Keanggotaan Resmi" / "Mitra & Pemangku Kepentingan"), sumber publik `/pendaftaran` | `registration-pathways.ts` — jalur berbeda untuk sistem, tanpa label "JALUR" di UI | ✅ `verify-registration-pathways-contract` |
| B2 | Pengajuan | Formulir jalur | Data tersimpan; email verifikasi kontak untuk jalur kemitraan (`partnership-inquiry-email`, ref no) | ✅ `test-member-email` (sebagian) |
| B3 | Tinjau petugas | `/app/sekretariat/pendaftaran` | Sekretariat + Bidang Organisasi & Keanggotaan memverifikasi; status anggota diubah (`valid_from/valid_until`) | ⚠ teruji per-tindakan (`test-member-onboarding`), belum teruji sebagai satu lintasan B1→B3 |
| B4 | Aktivasi portal anggota | `/aktivasi-anggota/[token]` (undangan Sekretariat: `inviteMemberPortal`) | Email aktivasi ke **email pendaftaran yang terverifikasi**; penerima membuat kata sandi sendiri; akun aktif | ✅ `test-member-email` (TLS, trusted origin, one-use, pending-delivery denial, audit rollback) |
| B5 | Menjadi anggota aktif | `/app` (area `anggota`) | Peran `member` aktif; dashboard anggota | ✅ `verify-member-flow-contract` |

**Aturan yang mengikat**: undangan portal selalu ke email pendaftaran terverifikasi
(field `delivery` diabaikan — petugas cukup mengklik, tanpa kolom yang diketik);
token tidak pernah dikembalikan ke petugas atau diaudit dalam bentuk mentah.

---

## Perjalanan C — Anggota aktif (keseharian)

| # | Tahap | Touchpoint | Status · uji |
|---|---|---|---|
| C1 | Masuk & beranda peran | `/masuk` → `/app` (launcher: profil, notifikasi, cari, cepat) | ✅ `verify-core-shell-contract` (8 blok) |
| C2 | Forum komunitas | `/forum` (satu-satunya ruang percakapan), `/app/anggota/komunitas` → zona wadah | ✅ kontrak "Unified community forum" (migrasi 0069) |
| C3 | Preferensi email | `/app/preferensi-email` (keikutsertaan, kategori) | ✅ `test-activity-email` (preference guards) |
| C4 | Notifikasi & agenda | `/app/notifikasi`, `/app/agenda-saya` | ✅ `test-activity-email` (reminder/agenda/cancellation) |
| C5 | Keamanan akun | Ubah sandi di pengaturan akun | ✅ `verify-member-flow-contract` (scrypt, hash-only) |

---

## Perjalanan D — Pengurus (sekretariat & keuangan)

| # | Tahap | Touchpoint | Status · uji |
|---|---|---|---|
| D1 | Bootstrap admin pertama | `db/migrations/0003_first_admin_bootstrap` (instalasi) | ✅ `test-fresh-install` (first-admin SQL + penolakan ulang) |
| D2 | Masuk & peran | `/masuk` → `/app` (area `pengurus`, `sekretariat`, `keuangan`, `bidang`, `pos`, `berkas`) | ✅ role guards di setiap action |
| D3 | Mengundang anggota | `/app/sekretariat` → undangan portal (Perjalanan B4) | ✅ `test-member-email` |
| D4 | Mengelola pendaftaran | `/app/sekretariat/pendaftaran` (verifikasi pengajuan) | ⚠ lihat B3 |
| D5 | Keuangan | `/app/keuangan` (kas, bank, pemasukan, jurnal, laporan) | ✅ kontrak finance (sub-ledger, kategori) |
| D6 | Pengaturan tampilan | `/studio/tema`, `/studio/email`, pengaturan situs | ✅ `verify-design-theme-contract`, `test-design-theme-save`, `test-studio-history` |
| D7 | Riwayat & audit | Setiap tindakan penting → `audit_events` + riwayat Studio | ✅ `test-studio-history` (56 rekaman, WIB, guards) |

---

## Perjalanan E — Pemulihan akses

| # | Tahap | Touchpoint | Status · uji |
|---|---|---|---|
| E1 | Lupa sandi | `/masuk` → "Lupa sandi?" → `lupa-sandi.ts` | ✅ `test-member-email` (tidak membocorkan keberadaan akun) |
| E2 | Atur ulang | `/reset-sandi/[token]` (2 jam, sekali pakai, hash) | ✅ `test-member-email` (one-use) |
| E3 | Kembali masuk | `/masuk` | ✅ |

---

## Register gap (lintas perjalanan)

| # | Gap | Dampak | Usulan |
|---|---|---|---|
| ~~G1~~ | ✅ **Tertangani** — `scripts/test-journey-member.mjs` merangkai A3→A5→B2→B5 dalam satu skrip (dua benang: Kontributor ber-akun & jalur B murni undangan-aktivasi), PGlite + SMTP mock | — | `scripts/test-journey-member.mjs` (melengkapi uji per-fragmen) |
| ~~G2~~ | ✅ **Tertangani** — seksi G2 `test-journey-member.mjs`: approve/reject/under_review + audit + guard (id/keputusan tidak valid, stale, antar-organisasi) + pengesahan status (`updateMembershipStatus`: pending→active, valid_from, nomor anggota) | — | `scripts/test-journey-member.mjs` |
| ~~G3~~ | ✅ **Tertangani** — dua test baseline responsif pulih (dependensi `.cache/responsive-test` terpasang ulang) + **`test-responsive-pages.mjs`**: 118 rute nyata (publik + /app) × 320/768/1200px terhadap aplikasi penuh lokal (PGlite-socket + TLS bridge), tanpa overflow horizontal, tabel terjaga, navigasi berlipat benar | — | `test-studio-history-responsive`, `test-email-studio-responsive`, **`test-responsive-pages`** |
| G4 | ~~Touchpoint komunitas masa depan belum tergambar~~ | — | DIPUTUSKAN 2026-12-08: alamat berbasis path (`/komunitas`, `/forum` di domain utama — sudah berjalan), DB Tingkat 1 (skema `komunitas`), nama produk **"Komunitas & Forum Srikandi Buana"**; subdomain = peningkatan opsional, tidak mengubah journey |
| G5 | ~~Statistik/angka hiasan pada mockup belum tentu data riil~~ | — | SELESAI (2026-12-08): audit menemukan 0 angka hiasan tersisa (semua statistik /app & halaman publik data riil); guard regresi ditambahkan ke `verify-ui-consistency` (literal angka berformat ribuan = pelanggaran) |

## Peta uji perjalanan (cepat)

| Fragmen | Skrip penguj |
|---|---|
| Pendaftaran & email | `test-member-onboarding.mjs`, `test-member-email.mjs` |
| **Lintas perjalanan A→B (G1) + tinjauan sekretariat (G2)** | **`test-journey-member.mjs`** |
| **Responsif seluruh halaman (G3)** | **`test-responsive-pages.mjs`** (118 rute × 3 lebar, aplikasi penuh lokal) |
| Aktivasi & undangan | `test-member-email.mjs` |
| Alur email aktivitas | `test-activity-email.mjs` |
| Jalur pendaftaran | `verify-registration-pathways-contract.mjs` |
| Forum & wadah | blok "Unified community forum" `verify-core-shell-contract.mjs` |
| Instalasi & migrasi | `test-fresh-install.mjs` (51 migrasi) |
| Tema & Studio | `verify-design-theme-contract.mjs`, `test-design-theme-save.mjs`, `test-studio-history.mjs` |
| Istilah & antarmuka | `verify-ui-consistency.mjs`, `verify-website-pages-contract.mjs` |

---

*Diperbarui: 2026-12-07 · sumber: jalur kode `src/app`, `src/app/actions`, `db/migrations`, `scripts/`.*
