# KEMITRAAN_FORM_AUDIT_G2.md — Audit Formulir Pengajuan Kolaborasi terhadap Mandat §6E

> V10 · 2026-12-24 · Pass 2 mandat website publik · Gap **G2** · Status: **AUDIT BERBUKTI —
> tidak ada perubahan kode/skema pada pass ini.** Sumber: pembacaan penuh
> `src/components/partnership-inquiry-form.tsx` + `src/app/actions/partnership-inquiries.ts`
> (main `442fffe`). Pembanding: daftar field mandat §6E persis.

## 1. Audit field per field (mandat §6E ↔ implementasi nyata)

| # Field mandat §6E | Implementasi (bukti) | Status |
|---|---|---|
| Nama lembaga | `partner_name` (required, 2–240, `autocomplete="organization"`) | **ADA** |
| Nama kontak | `contact_name` (required, 2–160) — label "Nama Anda" | **ADA** |
| Jabatan | **tidak ada** | **TIDAK ADA** |
| Email organisasi | `email` (required, validasi regex, ≤254, dinormalisasi lowercase) — label "Email kontak", menerima domain apa pun | **SEBAGIAN** (konsep sama; mandat meminta email organisasi — label/validasi domain belum ada) |
| Jenis kolaborasi | **tidak ada** (hanya teks bebas "Tujuan kerja sama yang diusulkan") | **TIDAK ADA** |
| Bidang minat | **tidak ada** sebagai pilihan (5 bidang diskusi hanya info di halaman `/kemitraan`, tidak terhubung ke form) | **TIDAK ADA** |
| Deskripsi kebutuhan | `purpose` (textarea, required, 10–2000, placeholder meminta profil singkat + bentuk kerja sama) | **ADA** (gabung "tujuan") |
| Lampiran opsional | **tidak ada** | **TIDAK ADA** |
| Persetujuan pemrosesan data | checkbox `setuju_syarat` required + tautan `/syarat` & `/privasi`; DB mencatat **`consent_version` + `consented_at`** (0092) | **ADA** (versi consent tercatat — melampaui mandat) |

## 2. Konfirmasi, nomor referensi, tindak lanjut (mandat §6E kalimat kedua)

| Kewajiban mandat | Implementasi (bukti) | Status |
|---|---|---|
| Konfirmasi penerimaan | State sukses: "Terima kasih, {nama}." + pesan | **ADA** |
| Nomor referensi | **"Nomor pencatatan: {ref}" (format `KMI-…`)** — ditampilkan, diminta disimpan untuk komunikasi | **ADA** |
| Mekanisme tindak lanjut | Email verifikasi otomatis (**tautan 48 jam, sekali pakai; hash SHA-256 disimpan, token mentah tak pernah dicatat**); "pengajuan ditinjau Sekretariat setelah terverifikasi"; halaman `/kemitraan/verifikasi/[token]` | **ADA (SEBAGIAN)** — tindak lanjut tampil ke pengaju (status lacak mandiri) **belum ada**; komunikasi lanjut via nomor pencatatan manual |

## 3. Keamanan & kejujuran (melampaui mandat — pertahankan)

- **Honeypot** anti-bot (field `website` tersembunyi) ✔
- **Rate limit per email** (`hashtextextended(org||':partnership-inquiry:'||rate||email)`) ✔
- **Copy jujur eksplisit:** *"Verifikasi email hanya membuktikan kendali atas alamat email — bukan bukti jabatan, mandat lembaga, atau persetujuan kerja sama."* → **mandat §6 "jangan otomatis menganggap pengajuan sebagai kerja sama yang disetujui" = TERPENUHI**。
- Copy "Pengajuan awal tidak memerlukan pembayaran" + `role="status"` untuk pesan state ✔ (a11y dasar).
- Audit: pencatatan diaudit; token teruji `test:public-traceability` (hash, sekali pakai, 48 jam) ✔

## 4. Gap + rekomendasi bernomor (belum dikerjakan)

| ID | Gap | Rekomendasi | Dampak teknis |
|---|---|---|---|
| K1 | Field **jabatan** | Tambah input `contact_position` (opsional→required?) | Kolom baru `partnership_inquiries` + form + aksi = **migrasi aditif** (idempoten/self-registration, GRANT → `v9_app`, pola 0122+) + uji |
| K2 | Field **jenis kolaborasi** + **bidang minat** | Select dari daftar tervalidasi — **daftar bidang = DECISION PENDING #E4** (validasi kegiatan aktual dari user; mandat melarang mengarang kategori) | Sama + kemungkinan tabel referensi |
| K3 | **Lampiran opsional** | Unggah via `file_assets` (sudah dipakai galeri/dokumen) + validasi tipe/ukuran + retensi | Sedang — perlu kebijakan retensi lampiran (kait register retensi) |
| K4 | Label/validasi **email organisasi** | Ubah label + (opsional) saran domain; **jangan blokir domain gratis tanpa keputusan user** (banyak NGO memakai domain umum) | Kecil |
| K5 | **Lacak status oleh pengaju** | Halaman cek status via nomor pencatatan + email verifikasi (tanpa membuka data) | Sedang — butuh desain anti-enumerasi |
| K6 | Field "tujuan" gabur mandat memisah jenis+deskripsi | Setelah K2 ada, `purpose` murni deskripsi kebutuhan | Ikut K2 |

**Catatan gate §13:** K1–K6 menyentuh skema + alur = **modul kecil baru** → butuh persetujuan
user atas daftar field final + (K2) daftar bidang tervalidasi sebelum coding. Rancangan
teknis bila disetujui: migrasi aditif `partnership_inquiries` (+`contact_position`,
`collaboration_type`, `interest_fields`, `attachment_asset_id`) — **TIDAK** dieksekusi
pada pass ini.
