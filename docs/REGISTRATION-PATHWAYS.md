# Jalur Pendaftaran Terpisah (Keanggotaan · Komunitas · Mitra)

Status: fitur aktif sejak migrasi `0063_registration_pathways`.
Prinsip inti: **satu mekanisme pendaftaran tidak dipaksakan kepada semua pihak.**

Srikandi Buana bukan hanya sistem administrasi keanggotaan, tetapi juga ekosistem operasional,
wadah partisipasi masyarakat, dan pintu masuk kerja sama nasional maupun internasional.
Karena itu tersedia tiga jalur keterlibatan yang dipisahkan secara tegas.

## Jalur 1 — Keanggotaan Resmi (`/pendaftaran/keanggotaan`)

- **Untuk**: warga yang ingin menjadi anggota organisasi secara formal.
- **Proses**: jalur formal yang mengikuti persyaratan organisasi dan proses pengesahan sesuai
  kewenangan yang berlaku. Verifikasi identitas, persetujuan, dan status keanggotaan **hanya
  berlaku pada jalur ini**.
- **Mekanisme**: memakai alur keanggotaan yang sudah ada (`JoinForm` → `submitJoinInterest` →
  tabel `v9.membership_interests`, referensi `MGB-YYYY-######`): verifikasi email 48 jam sekali
  pakai, persetujuan pemrosesan data, peninjauan pengurus, lalu pengesahan.
- **Penting**: "pengajuan minat bergabung bukan membuat anggota aktif" — status keanggotaan hanya
  lahir setelah verifikasi + pengesahan.

## Jalur 2 — Komunitas & Partisipasi (`/pendaftaran/komunitas`)

- **Untuk**: masyarakat/individu yang ingin ikut kegiatan, belajar, berkontribusi, terlibat
  komunitas.
- **Proses**: sederhana, **tanpa proses pengesahan** dan **tanpa pengesahan pemerintah**.
- **Mekanisme**: formulir minat (`CommunityInterestForm` → `submitCommunityInterest`) tersimpan di
  `v9.community_interests` dengan nomor pencatatan `KMT-YYYY-######`. Area partisipasi:
  `kegiatan | belajar | kontribusi | relawan | komunitas | lainnya`.
- **Batas tegas**: peserta komunitas **tidak otomatis menjadi anggota resmi**. Akun
  (`/gabung`) terpisah dan gratis; akun pun belum menjadikan pemiliknya anggota organisasi.

## Jalur 3 — Mitra & Pemangku Kepentingan (`/pendaftaran/mitra`)

- **Untuk**: NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga,
  maupun pihak pendukung.
- **Proses**: jalur kelembagaan — internasional & pemerintah masuk lewat kanal institusionalnya.
- **Mekanisme**: formulir lembaga (`StakeholderInterestForm` → `submitStakeholderInterest`)
  tersimpan di `v9.stakeholder_interests` dengan nomor pencatatan `MIT-YYYY-######`.
  **Tercatat terpisah**: bentuk keterlibatan (`involvement_form`), wilayah kerja
  (`nasional | daerah | internasional`), kewenangan/mandat (`authority_notes`), dan komitmen
  (`commitment_notes`) menjadi kolom tersendiri — tidak digabung ke rekam keanggotaan.

## Halaman & pintu masuk

Semua formulir hidup di **satu Popup Pendaftaran** — tidak ada formulir bertebaran di banyak
halaman. Halaman `/pendaftaran` cukup ramping: penjelasan singkat tiga jalur + tombol yang
membuka popup yang sama (jalur dapat dipilih langsung di dalam popup).

| Halaman | Isi |
| --- | --- |
| `/pendaftaran` | Halaman ramping + **satu Popup Pendaftaran** (pilih jalur → isi formulir di dalam popup) |
| `/app/sekretariat/pendaftaran` | Papan tinjau sekretariat: tiga daftar terpisah per jalur |
| `/gabung` | Daftar akun (bukan keanggotaan) — mengarahkan ke `/pendaftaran` |

Rute lama `/pendaftaran/keanggotaan`, `/pendaftaran/komunitas`, dan `/pendaftaran/mitra` dialihkan
permanen ke `/pendaftaran` (lihat `redirects()` di `next.config.ts`). Menu publik "Pendaftaran"
berada di grup **Kelembagaan & kolaborasi**.

## Teknis

- **Migrasi**: `db/migrations/0063_registration_pathways.sql` — dua tabel + dua sequence nomor +
  CHECK enum + `GRANT` ke `v9_app` + pendaftaran `v9.schema_migrations`.
- **Server actions**: `src/app/actions/registration-pathways.ts` — validasi enum, honeypot
  `website`, persetujuan wajib, batas ukuran catatan, rate-limit advisory 15 menit per-IP,
  audit `community_interest.submitted` / `stakeholder_interest.submitted`
  (`actor_user_id` NULL — aksi publik).
- **Formulir klien**: `src/components/registration-pathway-forms.tsx` (React 19
  `useActionState`) + `src/components/registration-popup.tsx` — **satu Popup Pendaftaran**
  (komponen `Modal` terkontrol dari `src/components/act.tsx`) berisi pemilih jalur + ketiga
  formulir; tombol per jalur membuka popup yang sama dengan jalur terpilih.
- **Kontrak**: `scripts/verify-registration-pathways-contract.mjs` (bagian baterai verifikasi).
- Kedua jalur non-keanggotaan tidak menyentuh `v9.membership_interests` — pemisahan status
  keanggotaan dijaga di tingkat skema maupun UI.
