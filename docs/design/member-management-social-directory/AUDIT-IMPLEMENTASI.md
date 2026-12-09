# Audit Implementasi Aktual — Member Management & Social Directory (V9.2)
Tanggal audit: 2026-12-30 · Sumber acuan: `docs/CHANGELOG.md` (9 Des 2026), `docs/REGISTRATION-PATHWAYS.md`, `docs/MATRIKS-ROLE-WORKFLOW-FINAL-V1.md`, migrasi `0001`/`0071`/`0077`/`0078`, kode produksi terkait.

Audit ini memisahkan **(1) fitur yang sudah tersedia**, **(2) fitur yang perlu diperbaiki**, dan **(3) fitur baru** — sebelum coding. Tidak ada fungsi V9.2 yang berjalan boleh dirusak.

---

## 1. Fitur yang SUDAH TERSEDIA (pertahankan, jangan dirusak)

| # | Fitur | Bukti implementasi |
|---|-------|--------------------|
| 1 | Halaman **Buku Induk Anggota** | `src/app/app/(area)/sekretariat/anggota/page.tsx` — judul metadata persis "Buku Induk Anggota"; statistik aktual `count(*) FILTER` dari `v9.memberships` per `organization_id`; tab status; gate `secretariat:read` + `membership:activate` |
| 1b | Pengelolaan status & nomor induk | `updateMembershipStatus` — guard **stale** (optimistic concurrency) + penolakan **nomor anggota ganda** ("Nomor anggota sudah digunakan oleh catatan lain") |
| 2 | **Aktivasi otomatis + No ID `KWT-YYYY-NNNN`** | Migrasi `0071_member_profile_and_auto_membership` (backfill **idempotent** — `NOT EXISTS` membership sebelum insert, nomor lanjut per tahun); jalur runtime `src/app/actions/member-onboarding.ts` |
| 3 | Kebijakan pendaftaran **3 jalur** | `/app/sekretariat/pendaftaran`: Keanggotaan Resmi · Kontributor & Partisipasi (auto-member setelah verifikasi email) · Mitra & Pemangku Kepentingan; `docs/REGISTRATION-PATHWAYS.md` (keputusan mengikat 2026-11-30) |
| 4 | **Verifikasi email otomatis** (48 jam, sekali pakai, SHA-256, ≠ keanggotaan aktif) | `src/app/actions/forms.ts`, `src/lib/member-registration-email.ts`, kontrak `scripts/verify-member-flow-contract.mjs` |
| 5 | **Profil read-only** + pusat input terpisah | `/app/anggota/profil/[personId]` (`member-profile-view.ts`: ringkasan, pendidikan, pengalaman, keterampilan, banner, avatar) + `/app/profil` ("tampil baca-saja", edit diarahkan ke Pengaturan) |
| 6 | **Pengaturan sebagai pusat input** | `/app/pengaturan` — bagian **01 Profil pribadi**, ringkasan/pendidikan/pengalaman-keterampilan ("tampil baca-saja di Profil"), **05/06 Akun & Keamanan**, **09 Notifikasi** |
| 7 | **Aktivitas** dan **Riwayat** terpisah | `/app/aktivitas` (topik forum, komentar, apresiasi) dan `/app/riwayat` (arsip, agenda, penugasan, kontribusi, akun) |
| 8 | Komponen UI terpadu | `Modal`/`ModalForm`/`ConfirmButton`/`sb-btn`/`sb-input`, `WorkspaceTabs`, `PageHeader`, `SummaryStrip`, `Badge`, `Notice` |
| 9 | Permission backend nyata | `session.ts`: `secretariat:read`, `membership:activate`, `field:organisasi:review`, `member:self`; role_key resmi `0001` (organization_admin, chair, secretary, treasurer, field_coordinator, field_staff, cashier, member, …) |
| 10 | Direktori dasar | `/app/anggota/direktori` (`loadMemberDirectory`) + direktori sosial `/app/daftar-anggota` (tahap sebelumnya) |
| 11 | Fitur sosial berjalan (tahap sebelumnya) | `komunitas.ikuti_pengguna` (0077), `favorit_profil` + `laporan_akun` (0078) — lihat **Butuh Keputusan #2** di bawah |

## 2. Fitur yang PERLU DIPERBAIKI (sesuaikan arsitektur V9.2)

| # | Temuan | Tindakan yang diusulkan |
|---|--------|--------------------------|
| 1 | Route target `/app/sekretariat/keanggotaan` **belum ada**; Buku Induk hidup di `/app/sekretariat/anggota` | Rename + redirect 301 dari rute lama (atau alias) — **butuh keputusan** (#1) |
| 2 | Buku Induk **menampilkan telepon & alamat** di kolom "Kontak & alamat" tabel | Pindahkan ke detail berizin; tabel hanya identitas resmi (privacy & permission frontend+backend) |
| 3 | **Aktivasi otomatis belum tercatat audit**: backfill 0071 idempotent tetapi tanpa `v9.audit_events` | Tambahkan pencatatan audit pada jalur aktivasi (requirement: idempotent **dan** tercatat) |
| 4 | **Workflow approval individu** (`v9.membership_interests`: submitted→under_review→approved/rejected/withdrawn) masih aktif untuk jalur "Keanggotaan Resmi" | Kebijakan V9.2: individu = aktivasi otomatis. Jalur formal harus dikonfigurasi ulang cakupannya (institusi/mitra saja) — **jangan dihapus** tanpa keputusan (dipagari `verify-member-flow-contract.mjs`) |
| 5 | Detail record Buku Induk (tab Identitas resmi/Organisasi/Dokumen/Riwayat/Consent + **histori perubahan data**) belum ada | Halaman detail baru + alur perubahan data resmi berotorisasi (lihat #3 kategori "Baru") |
| 6 | Tab profil **Postingan/Tentang/Komunitas/Media** belum seragam di `/app/profil` dan `/app/anggota/profil/[personId]` | Seragamkan struktur tab; profil tetap output read-only |
| 7 | Tombol "Edit profil" pada profil sendiri | Pastikan seluruhnya mengarah ke `/app/pengaturan` (sebagian sudah; audit UI menyisakan pintasan yang perlu diseragamkan) |
| 8 | Direktori `/app/anggota/direktori` masih pola daftar nama+nomor | Redesain sosial: kartu profil, filter wilayah/kompetensi/minat, pengelompokan |
| 9 | Statistik Buku Induk belum memuat "pembaruan + cakupan" eksplisit dan status verifikasi email | Tambahkan definisi/sumber/cakupan pada widget + kolom status email |

## 3. Fitur BARU (belum ada)

| # | Fitur |
|---|-------|
| 1 | Halaman detail record **Buku Induk** ber-tab (Identitas resmi · Informasi organisasi · Dokumen pengesahan · Riwayat keanggotaan · Consent & perubahan data) |
| 2 | **Histori perubahan data** + alur **perubahan data resmi berotorisasi** (dialog terbatas + audit, bukan edit inline) |
| 3 | Pencarian nomor anggota + filter wilayah/kelompok/periode bergabung pada Buku Induk |
| 4 | **Ekspor** Buku Induk sesuai permission |
| 5 | Redesain **Direktori Anggota** sosial (filter kompetensi & minat, kartu, grouping kategori, pagination/infinite-scroll, empty/loading) |
| 6 | Tab **Postingan · Komunitas · Media** pada halaman profil |
| 7 | Penanda status verifikasi email pada tampilan Buku Induk |
| 8 | **Placeholder jujur** untuk personal status / follow / direct message ("belum aktif pada tahap arsitektur ini") — bukan fungsi palsu |

## 4. Butuh keputusan (jangan diasumsikan)

1. **Rute Buku Induk**: rename `/app/sekretariat/anggota` → `/app/sekretariat/keanggotaan` (+redirect) atau cukup alias?
2. **Fitur sosial tahap sebelumnya** (ikuti pengguna, favorit, laporkan akun — sudah live): arahan V9.2 menyebut follow "belum aktif", namun arahan lain melarang merusak fungsi yang berjalan. Usulan: **fungsionalitas dipertahankan**, disembunyikan dari arsitektur baru hingga ada keputusan resmi.
3. **Cakupan jalur "Keanggotaan Resmi"** (`membership_interests`) setelah kebijakan auto-activation: hanya institusi/mitra, atau dinonaktifkan?
4. **Klasifikasi data pribadi** yang boleh tampil di tiap level (Bab 28 "Belum ditetapkan" #4 & #9: akses mitra/pemerintah, retensi & publikasi foto) — foto avatar di direktori mengikuti keputusan ini.
5. **Guard "reviewer ≠ penyetuju final"** untuk tahap-tahap persetujuan yang tersisa (mitra) — saat ini sebagai Notice pemisahan tugas, belum guard tingkat baris.

---

*Prototipe interaktif pendamping: `index.html` di folder ini — seluruh navigasi8 halaman dapat dicoba, tanpa statistik karangan, dengan penanda "CONTOH STRUKTUR" pada baris contoh.*
