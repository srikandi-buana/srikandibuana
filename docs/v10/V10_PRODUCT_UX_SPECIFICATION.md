# V10_PRODUCT_UX_SPECIFICATION.md — Spesifikasi Produk & UX Srikandi Buana V10.0

**Fase:** 2 — Product & UX Specification (Master Execution Prompt V10.0)
**Tanggal:** 30 November 2026 · **Status:** AKTIF (spesifikasi target; implementasi diverifikasi di Fase 4–5)
**Basis bukti:** [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) (PR #275) · [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) (PR #276) · inventaris UI 30 Nov 2026.
**Prinsip sumber:** Google Design Sprint hanya sebagai **inspirasi** (menjelajah → memutuskan → memvalidasi), bukan metode pemaksa. Wireframe/dokumen desain (Figma, dsb.) = **inspirasi**, bukan keputusan implementasi.

**Aturan mutlak yang mengikat seluruh spesifikasi ini** (dari mandat V10 + V9.2):
1. **Tidak ada tombol dekoratif** — setiap kontrol punya perilaku nyata atau tidak ditampilkan.
2. **Tidak ada angka dashboard statis** — setiap angka berasal dari query/aksi yang dapat ditelusuri sumbernya (bukti: tabel + periode).
3. **Tidak ada notifikasi tanpa sumber kejadian** — setiap notifikasi dirujuk ke baris data/event pemicu.
4. **Pemisahan input/output V9.2**: `/app/profil` = tampilan hasil; `/app/pengaturan` = tempat mengubah; `/app/aktivitas` & `/app/riwayat` = read-only. Kecuali ada bukti kebutuhan nyata, pola ini dipertahankan.
5. **Validasi/pengesahan pemerintah bukan hambatan** untuk pendaftaran komunitas — hanya bagian jalur keanggotaan formal (lihat §2.2).
6. **Kompatibilitas mobile setara** — setiap fitur anggota dinilai juga untuk aplikasi Expo (aturan §18.13).
7. Semua status "siap/tidak" di dokumen ini wajib punya alasan — dan dokumen ≠ implementasi.

---

## 0. Cara membaca dokumen

- §2 = pengalaman per peran; §3 = role matrix; §4 = task matrix; §5 = navigasi; §6 = konten; §7 = state model; §8 = aksesibilitas; §9 = open product questions; §10 = daftar periksa "layar siap".
- **Kondisi aktual** = bukti audit 30 Nov 2026 (Fase 0 + inventaris UI). **Target** = perilaku yang wajib tercapai. Selisih = pekerjaan Fase 4–5.

---

## 1. Peta pengguna (siapa memakai apa)

Audit Fase 0 mengonfirmasi struktur peran di sistem (13 `roleKey`, ADR-002). Spesifikasi ini memetakannya ke **8 pengalaman** seperti diwajibkan mandat:

| Pengalaman | Peran terkait (roleKey) | Lapisan utama | Status aktual (ringkas) |
|---|---|---|---|
| 1. Publik | tanpa akun | web publik (`/`, `/forum` terbuka, `/dokumen`, `/transparansi`, …) | ada (33 halaman publik) |
| 2. Calon anggota | pendaftar komunitas / calon anggota formal | `/daftar`, `/gabung`, `/aktivasi-anggota/[token]`, `/verifikasi-email/[token]` | ada (onboarding mandiri langkah 53) |
| 3. Anggota | `member`, `cashier`, `field_staff` | `/app` (launcher + area) + mobile | ada (inti produk) |
| 4. Calon mitra | peminat kemitraan/lot | `/kemitraan`, `/kemitraan/verifikasi/[token]`, `/lot/[slug]`, pemesanan | ada (sebagian) |
| 5. Mitra | `partner_viewer` + pengguna eksternal terverifikasi | akses dokumen mitra + pesanan | ada (sebagian) |
| 6. Pengurus | `chair`, `secretary`, `treasurer`, `field_coordinator`, `organization_admin` | `/app` (keuangan, pengurus, sekretariat, bidang) | ada (inti produk) |
| 7. Admin platform | `super_admin`, `platform_admin` | `/studio` | ada (14 halaman) |
| 8. Pemerintah / NGO / Lembaga donor | `government_viewer`, `ngo_viewer` | tampilan read-only terbatas + transparansi | **minimal — pertanyaan terbuka §9.1** |

---

## 2. Pengalaman per peran

Format tiap bagian: **Tujuan → Pekerjaan (job) → Konten & data → Keputusan → Risiko → Aturan UX**.

### 2.1 Publik
- **Tujuan:** memahami organisasi, mempercayai transparansinya, menemukan jalur bergabung/bermitra/belia.
- **Pekerjaan:** membaca kabar/kebijakan/FAQ, melihat program & produk, memverifikasi keaslian surat/dokumen (`/verifikasi-surat/[token]`, `/dokumen`), menghubungi via `/kontak`.
- **Data:** konten CMS (`website_pages`), publikasi laporan, katalog lot publik.
- **Keputusan:** "apakah organisasi ini kredibel? maukah saya bergabung/bermitra?"
- **Risiko:** informasi usang/tidak konsisten → merusak kepercayaan; jargon internal membingungkan.
- **Aturan UX:** halaman publik wajib punya pemilik konten & tanggal "diperbarui"; tanpa CTA palsu (aturan #1); verifikasi surat = hasil jelas (valid/tidak valid + penjelasan), bukan halaman kosong.

### 2.2 Calon anggota
- **Tujuan:** terdaftar dengan jalur yang benar dan cepat memahami hak-kewajiban.
- **Dua jalur (wajib dipisah eksplisit di UI):**
  - **Jalur komunitas** (`/daftar`, `/gabung`): terbuka, **tanpa** syarat pengesahan pemerintah (aturan mutlak #5). Langkah: data diri → verifikasi email → langsung aktif sebagai anggota komunitas.
  - **Jalur keanggotaan formal** (`/gabung` → alur organisasi/`registration-pathways`): memuat dokumen persyaratan + proses verifikasi pengurus + (bila berlaku) validasi/pengesahan eksternal. Status transparan tiap langkah.
- **Pekerjaan:** membuat akun, memilih minat (`membership_interests`), mengunggah berkas, memantau status.
- **Risiko:** abandone saat form panjang; salah jalur (komunitas vs formal); token aktivasi kedaluwarsa.
- **Aturan UX:** progress indicator per jalur; setiap penolakan punya alasan + jalur perbaikan; token kedaluwarsa → alur terbit ulang (bukan jalan buntu). Pemisahan jalur = **keputusan produk final**, bukan opsi.

### 2.3 Anggota
- **Tujuan:** menjalankan kewajiban (iuran, tugas, check-in) dan mengambil manfaat (berkas, pelatihan, komunitas, Tanya Srikandi).
- **Pekerjaan inti:** melihat riwayat & status (`/app/riwayat`), kontribusi kas/iuran (Bab 28: Rp 25.000/anggota/bulan, tempo tgl 10), check-in kegiatan, unduh materi/surat, tanya Srikandi, profil & CV (`/app/profil` output, `/app/pengaturan` input), notifikasi.
- **Keputusan:** "sudahkah saya bayar? tugas apa yang jatuh tempo? dokumen mana yang sah?"
- **Risiko:** iuran tak terbayar → status keanggotaan; data profil bocor ke sesama anggota di luar izin; fitur mobile lebih buruk dari web.
- **Aturan UX:** setiap angka tagihan/status = query live; setiap notifikasi dapat diklik ke sumbernya (aturan #3); aksi finansial selalu konfirmasi eksplisit + kuitansi.

### 2.4 Calon mitra
- **Tujuan:** menilai peluang kemitraan/lot usaha dan memulai percakapan formal.
- **Pekerjaan:** membuka `/kemitraan` + `/kemitraan/verifikasi/[token]`, melihat lot (`/lot/[slug]` + `/lot/[slug]/qr`), memulai pemesanan/inquiry (`partnership_inquiries`).
- **Risiko:** informasi komersial tidak lengkap; janji tidak realistis; token verifikasi mitra tidak jelas maknanya.
- **Aturan UX:** setiap penawaran menampilkan status (terbuka/penuh/ditutup) dari data, bukan katalog mati.

### 2.5 Mitra
- **Tujuan:** mengelola hubungan komersial tanpa menjadi anggota penuh.
- **Pekerjaan:** memantau pesanan/komisi (jika afiliasi: `sales_partners`, `partner_commissions`), akses dokumen kemitraan, berkomunikasi dengan pengurus.
- **Aturan UX:** ruang mitra hanya menampilkan data miliknya (otorisasi scope `partner` — ADR-002); `permission denied` harus menjelaskan cara memperoleh akses (§7.9).

### 2.6 Pengurus
- **Tujuan:** menjalankan organisasi: menyetujui, memutuskan, melaporkan, mengawasi.
- **Pekerjaan:** persetujuan (`/app/pengurus/persetujuan` + `workplan-approvals`, delegasi), keputusan keuangan (tutup buku, LPJ, RAT — Bab 28), laporan AI & analitik, sekretariat (surat, notulen, arsip, ekspedisi), rekrutmen & keanggotaan, program lapangan (bidang).
- **Keputusan:** "setujui/tolak apa dan dengan dasar apa?" → wajib meninggalkan jejak (`audit_events`).
- **Risiko:** bottleneck persetujuan; angka analitik yang tidak dapat ditelusuri (melanggar aturan #2); kewenangan tumpang-tindih.
- **Aturan UX:** setiap kartu persetujuan memuat data dasar + dampak + aksi (setujui/tolak/delegasi) dengan alasan wajib untuk penolakan; dashboard analitik = setiap angka dapat diklik ke query rinciannya.

### 2.7 Admin platform
- **Tujuan:** mengoperasikan platform (tema, modul, workflow, template, rilis, langganan organisasi).
- **Pekerjaan:** `/studio` — konfigurasi, persetujuan organisasi baru (`/studio/pengajuan-organisasi`), pengelolaan langganan (`/studio/langganan`), rilis & ekspor data.
- **Risiko:** perubahan konfigurasi berdampak luas tanpa pratinjau; ekspor data tanpa jejak audit.
- **Aturan UX:** perubahan berdampak-luas butuh konfirmasi + pratinjau + tercatat di audit; ekspor selalu tercatat (siapa, apa, kapan).

### 2.8 Pemerintah / NGO / Lembaga donor
- **Tujuan:** memverifikasi program & dampak untuk keperluan pengawasan/pembiayaan (jalur formal, bukan operasional harian).
- **Pekerjaan:** membaca dashboard dampak read-only, mengunduh laporan terverifikasi, memverifikasi legalitas/dokumen.
- **Aturan UX:** akses **read-only tegas** (tanpa kontrol yang tidak berfungsi — aturan #1); setiap angka dampak = sumber data + periode. Cakupan dashboard = **open product question §9.1**.

---

## 3. Role matrix

Tingkat: **A** = admin/kelola · **W** = tulis/aksi · **P** = persetujuan · **V** = lihat (scope sendiri/unit/organisasi) · **—** = tidak ada akses. Scope detail mengikuti `role_assignments.scope` + `field_key` (ADR-002).

| Domain (ADR §1) | super_admin | platform_admin | org_admin | chair | secretary | treasurer | field_coord | field_staff | cashier | member | govt/ngo/partner_viewer |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 Identitas & Keanggotaan | A | A | A/W | W | W | V | V | V | V | W (profil sendiri) | — |
| D2 Organisasi & Struktur | A | A | A/W | V | V | V | V | V | V | V (unitnya) | — |
| D3 Keuangan | A | V | P | P | V | A/W | V (anggaran bidang) | V | W (kas) | V (miliknya) | V (laporan) |
| D4 Unit Usaha | A | V | A/W | P | V | V | W | W | V | V (katalog) | V (mitra) |
| D5 Bidang & Lapangan | A | V | P | P | V | V | A/W | W | V | W (tugas/check-in) | V (program) |
| D6 Sekretariat & Dokumen | A | V | W | P | A/W | V | V | V | V | V (dokumen terbit) | V (dokumen publik) |
| D7 Pengurus & Analitik | A | V | P | A/W | W | W | W | V | V | — | V (laporan dampak) |
| D8 Komunitas & Komunikasi | A | V | W (moderasi) | W | W | V | W | W | V | W | V (forum publik) |
| D9 Pelatihan | A | V | W | V | W | W | W | W | V | W (ikuti) | V (statistik) |
| D10 Situs Publik & CMS | A | A/W | W (konten) | V | W (konten) | V | — | — | — | — | — |
| D11 Tanya Srikandi | A | V | W | W | W | W | W | W | W | W (batas wajar) | — |
| D12 Platform & Studio | A | A/W | V | V | V | V | V | V | V | V (pengaturan sendiri) | — |

**Catatan implementasi:** matrix ini = **target** yang ditegakkan `requireIdentity` per aksi (Fase 3: permission matrix resmi + uji peran otomatis, ADR-002). Delegasi (`delegated_powers`) menambah hak sementara dan selalu tercatat.

---

## 4. Task matrix (pekerjaan inti)

Kolom: **Lapisan** · **Entry point** · **Peran** · **Status data kunci** · **Kriteria selesai**.

| # | Pekerjaan | Lapisan | Entry point | Peran | Status wajib (§7) | Kriteria selesai |
|---|---|---|---|---|---|---|
| T1 | Daftar komunitas | Publik→Calon | `/daftar` | siapa saja | loading, validation, error, empty (email), conflict (email terpakai) | akun aktif + email terverifikasi |
| T2 | Daftar keanggotaan formal | Calon | `/gabung` + alur pathway | calon | partial data (unggahan), validation, pending state | status pengajuan terlacak + alasan penolakan |
| T3 | Aktivasi akun (token) | Calon | `/aktivasi-anggota/[token]`, `/verifikasi-email/[token]` | calon | error (token salah/kedaluwarsa) | akun aktif / token diterbitkan ulang |
| T4 | Bayar iuran/kontribusi | Anggota | `/app/keuangan/*` | member, cashier | validation, optimistic TIDAK boleh, failed network + retry, kuitansi | status lunas + jejak `audit_events` |
| T5 | Ajukan & setujui persetujuan | Pengurus | `/app/pengurus/persetujuan` | pengurus | empty, partial, conflict (perubahan saat ditinjau) | keputusan + alasan tercatat |
| T6 | Tutup buku / LPJ / RAT | Pengurus | `/app/keuangan/*` | treasurer, chair | validation berat, conflict periode | dokumen terbit + angka dapat ditelusuri |
| T7 | Kelola surat/notulen/arsip | Pengurus | `/app/sekretariat/*` | secretary, org_admin | OCR partial, error | entri + verifikasi surat publik bekerja |
| T8 | Check-in & tugas lapangan | Anggota | mobile `checkin`, `tasks` | member, field_staff | **offline queue + sync**, conflict (check-in ganda) | tersimpan saat online + status sinkron jelas |
| T9 | Ikut komunitas/forum/chat | Anggota | `/forum`, `/app/pesan`, mobile `community/messages` | member | optimistic (suka/ikuti), partial, failed network | entri tampil + notifikasi bersumber |
| T10 | Tanya Srikandi | Anggota | `/app/tanya`, mobile `tanya` | member | loading panjang, error, **unavailable jujur** | jawaban + sumber; mode "tidak tersedia" bila tanpa kunci |
| T11 | Konfigurasi platform | Admin | `/studio/*` | super/platform_admin | preview, conflict, audit | perubahan aktif + tercatat |
| T12 | Tinjau pengajuan organisasi | Admin | `/studio/pengajuan-organisasi` | platform_admin | empty/partial | keputusan + notifikasi ke pelamar |
| T13 | Ekspor laporan (keuangan/lain) | Pengurus/Admin | `/api/ekspor/*`, studio data | sesuai peran | loading berat, error, permission denied | berkas valid + jejak ekspor |
| T14 | Verifikasi surat/dokumen publik | Publik | `/verifikasi-surat/[token]`, `/dokumen` | siapa saja | error, stale | hasil valid/tidak + makna yang jelas |
| T15 | Pantau dampak (read-only) | Pemerintah/NGO | dashboard donor | viewer | empty, stale, partial | angka = query + periode + ekspor |

---

## 5. Navigation model

### 5.1 Web publik
```
/ (landing) ├── Tentang → [slug] · /profil · /struktur (publik)
│            ├── Program → /program · /kegiatan · /pelatihan
│            ├── Unit Usaha → /produk · /lot/[slug] (+ /qr) · /pemesanan
│            ├── Transparansi → /transparansi · /laporan · /dokumen · /verifikasi-surat/[token]
│            ├── Komunitas → /komunitas · /forum · /forum/topik/[id] · /forum/laporan
│            ├── Kemitraan → /kemitraan · /kemitraan/verifikasi/[token] · /kontak
│            ├── Bantuan → /bantuan · /faq · /tutorial · /tutorial/[slug] · /kebijakan/[slug] · /privasi · /syarat
│            └── Akun → /masuk · /daftar · /gabung · /lupa-sandi · /reset-sandi/[token] · /aktivasi-anggota/[token]
```
Aturan: navigasi publik tidak pernah menampilkan tautan yang berakhir 404/permission-denied untuk tamu; setiap halaman punya "jalan pulang" yang jelas (breadcrumbs ≥2 level).

### 5.2 Web privat — `/app` (hub: halaman launcher)
```
/app (beranda per peran)
├── Aktivitas · Riwayat (READ-ONLY, aturan #4)
├── Profil (output) · Pengaturan (input) · Preferensi-email
├── Keuangan → kas/iuran · jurnal · buku-besar · neraca · LPJ · tutup-buku · anggaran · rekonsiliasi
├── Pengurus → persetujuan · tugas · rekrutmen · laporan-ai · analitik · rencana-kerja
├── Sekretariat → surat · disposisi · notulen · arsip · ocr · ekspedisi · dokumen · verifikasi · impor
├── Bidang/[field]/[section] → program · tugas · anggaran · hasil · citra · sensor · pertanian
├── Berkas · Pesan · Tanya · Cari · Cuaca · Notifikasi · Bantuan
└── (anggota) area anggota: kontribusi · check-in · materi · direktori · pelatihan
```

### 5.3 `/studio` (admin platform)
Beranda · Website · Aplikasi · Data(+ekspor) · Dashboard · Workflow · Organisasi · **Langganan** · **Pengajuan-organisasi** · Tema · Email · Modul · Rilis · Tutorial.

### 5.4 Mobile (Expo) — mirror anggota + admin terbatas
Tabs: **Beranda · Aktivitas · Komunitas · Jelajahi · Lainnya** → stack: login/register/onboarding · profil(+cv) · agenda · kontribusi · checkin · materi · direktori · forum(+topik/baru/laporan) · pesan(+detail) · notifikasi · produk · cari · pengaturan-notifikasi · secretariat (letters/meetings/documents/draft/finalization) · admin-users · admin-audit · approvals · bantuan.
**Aturan parity (aturan #6):** setiap fitur anggota baru dinilai untuk mobile; bila belum tersedia di mobile, tampilkan alasan + alternatif web, jangan diam.

### 5.5 Navigasi antar lapisan
- Publik → privat: CTA "Masuk/Gabung" konsisten (kanan atas + konteks).
- Selalu ada: **Bantuan** (publik & privat), **Notifikasi** (privat), **Pengaturan** (privat).
- Deep-link dari notifikasi/email = langsung ke objek sumber (aturan #3).

---

## 6. Content model

### 6.1 Anatomi halaman standar
1. **Header** (breadcrumb + judul + aksi utama maks. 1 primer) → 2. **Ringkasan/status** (angka = query) → 3. **Konten utama** (tabel/kartu/form) → 4. **Riwayat/aktivitas terkait** (opsional, read-only) → 5. **Footer** bantuan.

### 6.2 Pola komponen (mengikuti kit `sb-*` yang ada)
- **Kartu** (`sb-card`): judul + status (Tone `success|warning|danger|info|neutral|accent`) + data utama + aksi nyata.
- **Tabel** (`data-table`): sort + filter + pagination + empty state; ekspor = aksi tercatat.
- **Form**: label permanen (bukan placeholder-only), bantuan konteks, error inline (§7.7), tombol simpan tunggal; **input terkumpul di `/app/pengaturan`** (aturan #4).
- **Notifikasi**: judul = kejadian, tautan = sumber, waktu = `occurred_at`.
- **Dokumen/berkas**: pratinjau + metadata (penerbit, tanggal, status verifikasi) + unduh.

### 6.3 Terminologi konsisten (bahasa Indonesia)
| Istilah resmi | Jangan pakai | Makna |
|---|---|---|
| Anggota | user/pelanggan | keanggotaan organisasi |
| Pengurus | admin (kecuali admin platform) | pemegang peran organisasi |
| Kontribusi / Iuran | donasi | kewajiban kas anggota (Bab 28) |
| Pengajuan | request | permintaan keputusan/izin |
| Bukti / Kuitansi | receipt | bukti transaksi |
| Bidang | divisi | unit program (field) |
| Verifikasi surat | cek dokumen | pemeriksaan keaslian terbitan |

---

## 7. State model (wajib untuk semua layar/aksi)

**Kondisi aktual (bukti):** hanya **2 `loading.tsx` + 2 `error.tsx`** dari 152 halaman, 0 `not-found.tsx`/`global-error.tsx`; pola empty state sudah muncul parsial (`act.tsx`, `data-table`, `field-*`); skeleton belum sistematis. **Target:** setiap halaman data memenuhi checklist §10. Komponen standar baru yang disyaratkan: `sb-skeleton`, `sb-empty`, `sb-error-state`, `sb-offline-banner`, `sb-sync-status`.

| # | State | Perilaku target | Aturan |
|---|---|---|---|
| 7.1 | **Loading** | skeleton sesuai bentuk konten (bukan spinner global untuk konten berat); `aria-busy` + `aria-live` sopan | >5 dtk: tampilkan progres/alasan; jangan blokir seluruh halaman bila sebagian cukup |
| 7.2 | **Empty** | penjelasan apa yang kosong + **mengapa** + aksi lanjut bila relevan | tanpa layar kosong bisu; CTA harus berfungsi (aturan #1) |
| 7.3 | **Error** | bahasa manusia + tombol "Coba lagi" + id insiden opsional | jangan bocorkan stack/SQL; jangan salahkan pengguna |
| 7.4 | **Partial data** | render bagian yang berhasil + indikator bagian gagal per bagian | jangan sembunyikan kegagalan parsial (aturan #18.12) |
| 7.5 | **Stale data** | tanda "Diperbarui … lalu" + tombol segarkan | keputusan finansial tidak boleh dari data tanpa waktu |
| 7.6 | **Optimistic state** | hanya untuk aksi mudah-dibalik (suka, ikuti, preferensi) | aksi finansial/persetujuan/dokumen = **pessimistic** + konfirmasi |
| 7.7 | **Validation** | inline per field (bahasa manusia) + ringkasan error di atas form untuk screen reader; fokus ke field pertama bermasalah | server tetap otoritatif; pesan konsisten web↔mobile |
| 7.8 | **Conflict** | data berubah saat diedit → dialog "versi terbaru tersedia" (muat ulang / salin perubahan) | **jangan pernah menimpa diam-diam** |
| 7.9 | **Permission denied** | halaman/inline 403: apa yang dibutuhkan, siapa pemilik, cara meminta akses | jangan halaman putih/redirect diam; jangan bocorkan data tersembunyi |
| 7.10 | **Offline / online** (mobile utama) | banner status; aksi aman dapat diantre (check-in, kontribusi draft); aksi berisiko dinonaktifkan dengan alasan | deteksi kembali-online → tawarkan sinkron |
| 7.11 | **Sinkronisasi** (mobile) | status per entri: *Tertunda · Terkirim · Gagal (retry)* di Aktivitas | entri antrean tidak pernah hilang diam-diam; konflik → §7.8 |
| 7.12 | **Failed network** | timeout/gangguan → retry idempotent (token idempotency) + pesan | setelah 3 gagal → tawarkan bantuan/lapor; jangan loop diam |

---

## 8. Accessibility baseline

**Target: WCAG 2.2 tingkat AA.** Kondisi aktual: ~377 atribusi ARIA (label/hidden/expanded/live/dll.) — kesadaran ada, tetapi belum terstandar.

| Aspek | Baseline wajib |
|---|---|
| Keyboard | seluruh alur dapat diselesaikan tanpa mouse; urutan fokus logis; skip-link ke konten |
| Fokus | cincin fokus terlihat di semua `sb-*`; tidak ada `outline:none` tanpa pengganti |
| Kontras | teks ≥ 4.5:1; komponen/ikon ≥ 3:1; tema `design-theme` tidak boleh melanggar saat dikustomisasi |
| Semantik | hierarki heading benar (satu h1); landmark (header/nav/main/footer); `lang="id"` |
| Form | label terkait input; error via `aria-describedby`; ringkasan error `role="alert"` |
| Live region | notifikasi/toast: `aria-live="polite"`; error kritis: `assertive` |
| Target sentuh | ≥ 44×44 px (utamanya mobile) |
| Gambar/dokumen | alt text wajib; dokumen PDF punya teks judul & ukuran yang terbaca |
| Uji | checklist a11y masuk daftar periksa §10 + audit Fase 6 (keyboard-only + screen reader sampel) |

---

## 9. Open product questions (`DECISION PENDING` produk)

| # | Pertanyaan | Bukti/input yang diperlukan | Dampak bila tertunda |
|---|---|---|---|
| 9.1 | Cakupan dashboard Pemerintah/NGO/donor (data apa saja, siapa penerbit) | wawancara pemangku + daftar laporan yang dipakai donor | lapisan 8 tetap minimal |
| 9.2 | Kanal pembayaran online yang didukung setelah 0119 (QRIS/VA saja?) | keputusan ADR-009 + mitra payment gateway | T4 terbatas tunai/transfer manual |
| 9.3 | Kedalaman mode offline mobile (check-in saja? kontribusi? forum?) | riset kebiasaan lapangan (sinyal) | desain antrean sinkron bisa berubah |
| 9.4 | Multi-bahasa diperlukan? | kebutuhan mitra/donor asing | saat ini: Bahasa Indonesia saja |
| 9.5 | Paywall & paket langganan publik (`/harga`?) — tampil ke siapa | keputusan bisnis langganan | halaman harga tertunda (antrian 54) |
| 9.6 | Retensi data chat/forum & moderasi konten | kebijakan organisasi | migrasi D8 (ADR-008) menunggu |
| 9.7 | Nama & identitas visual final (eksplorasi Figma vs eksekusi GDS) | keputusan pemilik merek | tema tetap token-driven (fleksibel) |
| 9.8 | Kebijakan notifikasi per kanal (email/push/in-app) default | preferensi riset anggota | `preferensi-email` sudah ada sebagai fondasi |

---

## 10. Daftar periksa "layar siap" (kriteria penerimaan UX untuk Fase 4–5)

Setiap layar yang di-REBUILD/REFACTOR dinyatakan **siap** hanya bila:
1. Semua peran yang relevan dari §3 diuji (termasuk **permission denied** §7.9).
2. Seluruh state §7 yang berlaku terpenuhi (checklist per layar disimpan di `V10_QA_*`).
3. Tidak ada tombol dekoratif/angka statis/notifikasi tanpa sumber (aturan #1–3) — diverifikasi penelusuran sumber data.
4. Pemisahan input/output V9.2 terjaga (aturan #4) atau ada alasan tertulis.
5. Web + mobile dinilai (aturan #6); mobile minimal: alur utama + state offline/sync bila relevan.
6. Aksesibilitas §8 lolos sampel (keyboard + kontras + label).
7. Copy mengikuti §6.3; hasil uji tersimpan (aturan #12).

---

## 11. Dokumen terkait

- Dasar keputusan: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) (domain D1–D12, role matrix teknis) · [`V10_FORENSIC_BASELINE.md`](./V10_FORENSIC_BASELINE.md) (bukti kondisi).
- Menyusul: `V10_TECHNICAL_FOUNDATION.md` (Fase 3 — menerjemahkan §3/§7 ke permission matrix & komponen `sb-*`), `V10_DOMAIN_*` (Fase 4), `V10_MOBILE_*` (Fase 5), `V10_QA_*`/`V10_SECURITY_ASSESSMENT.md` (Fase 6).
- Riwayat UX V9.2 (jangan dirusak): `docs/PLANNING-V9.2-PRODUKSI-2026-12.md`.

*Spesifikasi = target perilaku, bukan klaim kondisi berjalan. Setiap baris "siap" di §10 akan dibuktikan dengan uji di Fase 4–6.*
