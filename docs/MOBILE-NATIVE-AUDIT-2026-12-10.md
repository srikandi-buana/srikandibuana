# Srikandi Buana Mobile — Audit Native & Fondasi Implementasi (2026-12-10)

Status: **audit fondasi + rencana implementasi bertahap** (bukan klaim produksi).
Branch kerja: `arena/d12112e1-srikandibuana` (bercabang dari `mobile/native-app-foundation-2026-12-10`).
Sumber acuan: master prompt "Srikandi Buana — Native Mobile Application (APK)" + dokumen arsitektur/role/workflow repo.

## 1. Ringkasan eksekutif

Repository **sudah memiliki fondasi aplikasi native** di `apps/mobile` (Expo SDK 58, React Native 0.88, Expo Router, TypeScript strict) yang terhubung ke backend Next.js/V9 yang sama. Ini adalah titik awal yang benar: aplikasi native terpisah dari web, bukan WebView, dan bukan salinan layout desktop.

Namun fondasi ini masih berada pada tahap **skeleton fungsional**. Sebagian besar permintaan master prompt (super app organisasi lengkap, workspace per role, realtime chat penuh, push native, POS, keuangan operasional, dokumen, onboarding, notification center, design system premium penuh, QA perangkat nyata) **belum terimplementasi**.

Keputusan paling penting: **jangan membangun ulang backend/domain V9**. Pekerjaan harus berfokus pada lapisan mobile (UX, navigasi, komponen, integrasi API native yang aman, dan workflow mobile-native) di atas kontrak V9 yang sudah ada.

## 2. Kondisi repository (hasil audit)

### 2.1 Web / backend (eksisting, aktif)
- Next.js 16 + React 19 + TypeScript (`package.json`: `next ^16.4.6`, `react 19.2.0`).
- Domain V9 + route API server-side (`src/app/api/*`, `src/lib/*`).
- Auth web berbasis cookie sesi V9 (`sb_v9_session`).
- Endpoint mobile khusus sudah ada: `POST/GET/DELETE /api/mobile/session`, `GET /api/mobile/home`, `GET /api/mobile/community`, `GET /api/mobile/forum`, `GET /api/mobile/products`, `POST /api/mobile/register`.
- Modul pesan web sudah kaya (REST, SSE, reaksi, pin, forward, arsip, voice note browser, Web Push) — tetapi native push Android **bukan** Web Push.

### 2.2 Mobile native (eksisting, fondasi)
- Lokasi: `apps/mobile`.
- Stack: Expo `~58.1.2`, React Native `0.88.2`, React `19.3.0`, Expo Router `~58.0.35`, SecureStore, Expo Audio.
- Identitas aplikasi: `Srikandi Buana`, slug `srikandi-buana-mobile`, package/bundle `id.srikandibuana.mobile`, scheme `srikandibuana`.
- Navigasi saat ini: root stack + 5 tab (`Beranda`, `Komunitas`, `Aktivitas`, `Jelajahi`, `Lainnya`) — **sudah sejalan** dengan rekomendasi master prompt.
- Auth native: token bearer disimpan di SecureStore, validasi identitas via `/api/mobile/session`, context switch berbasis `assignmentId` tervalidasi server.
- Layar yang ada: login, register, home, community, activity, explore, more, messages list/detail, forum, agenda, directory, products, profile, settings, workspace, help.
- Aset brand sudah ada: `assets/brand-mark.png`, `assets/wordmark-alpha.png`.

### 2.3 Dokumen acuan yang relevan
- `docs/MOBILE-APP-ARCHITECTURE.md` — arsitektur mobile, keputusan auth bearer, guard rails.
- `docs/ARSITEKTUR-KOMUNITAS.md` — Komunitas = wadah orang; Forum = ruang percakapan (jangan disatukan UI-nya secara membingungkan).
- `docs/MATRIKS-ROLE-WORKFLOW-FINAL-V1.md` — role/permission/scope sumber kebenaran operasional.
- `docs/JOURNEY-MAP.md`, `docs/USER-EXPERIENCE-ARCHITECTURE.md` — peta UX.

## 3. Pemetaan master prompt → kondisi saat ini

| Area master prompt | Status saat ini | Gap utama |
|---|---|---|
| Arsitektur mobile-native (bukan web diperkecil) | **Fondasi ada** | Masih skeleton; banyak layar masih sederhana |
| Bottom navigation 5 menu | **Ada** | Ikon/gaya perlu dipertegas; badge/perilaku konteks belum lengkap |
| Splash/onboarding | **Belum** | `index.tsx` hanya redirect + spinner |
| Login/register | **Ada dasar** | Perlu UX lebih matang, validasi/state/error yang lebih jelas, entry publik |
| Home/feed/quick actions | **Ada dasar** (terhubung API) | Belum ada personalisasi mendalam, search global, notification center nyata |
| Komunitas | **Ada dasar** (read-only) | Belum ada join/follow aksi nyata, detail komunitas, grup, moderasi, state lengkap |
| Forum | **Ada dasar** (read-only) | Belum ada composer native, detail topik, komentar, reaksi, pin/arsip, moderasi |
| Pesan/chat | **Parsial** (list, start direct, detail, kirim teks) | Belum realtime stabil native, voice note native end-to-end, media picker/kamera, reaksi UI lengkap, push native, typing/read receipt native matang |
| Aktivitas (tugas/pesan/notifikasi) | **Ada dasar** | Belum jadi "Pusat Pekerjaan Saya" penuh (approval/revisi/tenggat/riwayat) |
| Jelajahi | **Ada dasar** | Masih menu statis; perlu direktori/program/kegiatan/layanan sesuai data & permission |
| Profil (output-only) | **Ada dasar** | Perlu kartu anggota digital, status lebih kaya, pemisahan tegas dari edit |
| Pengaturan (pusat input) | **Ada dasar** | Belum ada form edit profil/kontak/preferensi/keamanan/perangkat yang fungsional |
| Workspace organisasi per role | **Parsial** (context switch) | Belum ada dashboard/modul operasional nyata per workspace (Sekretariat/Keuangan/Bidang/POS/dll.) |
| Notifikasi | **Belum** | Belum ada notification center/inbox; push native belum |
| Role-based navigation | **Parsial** | Context switch ada; menu/filter permission-aware belum menyeluruh |
| Design system premium | **Minimal** | Token warna ada; komponen/shared primitives/state system belum lengkap |
| Dark mode | **Belum** | `userInterfaceStyle` automatic tapi token/UI belum dual-theme |
| Deep link / share / file picker / camera / biometric | **Belum/parsial** | Scheme ada; handler & integrasi perangkat belum |
| Offline/empty/error/skeleton konsisten | **Parsial** | Ada beberapa state; belum sistem konsisten |
| QA perangkat nyata / APK release | **Belum** | Belum ada bukti build/QA perangkat |

## 4. Keputusan arsitektur (untuk fase berikutnya)

1. **Tetap Expo/React Native (Expo Router) untuk mobile** karena sudah menjadi fondasi repo dan sesuai constraint "jangan pilih framework baru sebelum audit". Evaluasi native murni hanya jika ada blocker SDK/perangkat yang terbukti.
2. **Backend tetap V9/Next.js**. Mobile hanya memakai API HTTP kontrak eksplisit; tidak ada akses DB langsung, tidak ada secret server di app.
3. **Auth tetap bearer token + SecureStore** (sudah ada). Jangan kembali ke cookie browser sebagai mekanisme utama native.
4. **Pisahkan navigasi mobile dari web**. Tab 5 menu tetap; modul operasional masuk ke "Lainnya/Workspace" secara kontekstual.
5. **Role/permission adalah fakta server**. UI hanya menyembunyikan/menampilkan; endpoint tetap memeriksa izin.
6. **Komunitas ≠ Forum** (sesuai arsitektur komunitas). Komunitas = wadah/keanggotaan/agenda/pengumuman; Forum = percakapan/topik/balasan.
7. **Profil = output-only; Pengaturan = pusat input** (sesuai aturan produk).
8. **Jangan klaim fitur aktif bila baru UI**. Setiap layar harus punya state jujur (memuat/kosong/error/offline/belum tersedia).

## 5. Prioritas implementasi (bertahap, aman)

### Fase A — Fondasi UX (pass ini)
- Design system token mobile yang lebih lengkap.
- Komponen UI bersama (screen/header/card/section/empty/error/skeleton/badge/row).
- Shell navigasi yang lebih native (tab bar rapi, icon konsisten, safe area/status bar).
- Splash/loading branded.
- Perapihan layar fondasi: Login, Register, Home, Komunitas, Aktivitas, Jelajahi, Lainnya, Profil, Pengaturan, Workspace, Help.
- Pusat notifikasi (struktur layar) + entry point.
- Role-aware menu "Lainnya/Workspace" berdasarkan identity/contexts/permissions.

### Fase B — Komunikasi & komunitas (berikutnya)
- Inbox/chat native lebih lengkap: attachment picker, voice note, read receipt/typing stabil, reaksi, arsip/pin, detail percakapan.
- Forum detail + composer + komentar + moderasi sesuai permission.
- Notification center terhubung data nyata.
- Deep link ke pesan/topik/agenda.

### Fase C — Workspace operasional (bertahap per domain)
- Dashboard ringkas per role (Ketua/Sekretariat/Bendahara/Koordinator/Kasir/Admin).
- Tugas/persetujuan/riwayat ("Pusat Pekerjaan Saya").
- Modul Sekretariat, Keuangan, Bidang, POS sesuai API contract dan permission.

### Fase D — Hardening & rilis
- Push native Android (FCM, token registry server-side, bukan Web Push).
- Offline strategy, upload/file/camera/mic/biometric/share.
- Dark mode matang.
- Test contract/auth/permission, QA perangkat Android nyata, EAS build APK/AAB.

## 6. Gap teknis yang harus diselesaikan sebelum produksi

- Tidak ada native push token registry/FCM.
- Belum ada notification center backend contract khusus mobile.
- Belum ada endpoint mobile untuk semua workflow workspace (approval, sekretariat, keuangan, bidang, POS).
- Banyak aksi UI masih read-only / placeholder.
- Belum ada test mobile (unit/integration/e2e) dan belum ada verifikasi typecheck/build di CI untuk `apps/mobile`.
- `userInterfaceStyle` sudah `automatic` tetapi tema belum diimplementasikan.
- Perlu audit permission per endpoint untuk semua modul yang akan dibuka ke mobile.
- Perlu keputusan rilis: EAS owner, signing, FCM project, privacy policy URL, package final.

## 7. Hasil pass ini

Pass ini difokuskan pada **Fondasi UX** (Fase A) agar aplikasi terasa native dan konsisten:
- audit & peta implementasi (dokumen ini);
- peningkatan design system dan komponen bersama;
- perapihan shell/tab dan layar fondasi;
- penambahan struktur layar notifikasi/pencarian;
- typecheck mobile.

Pass ini **tidak** mengklaim chat realtime penuh, push native, POS/keuangan/sekretariat operasional end-to-end, atau kesiapan rilis APK produksi.

## 8. Pass B (lanjutan) — Chat/Pesan native diperdalam

Ditambahkan pada chat detail (`apps/mobile/app/messages/[id].tsx`) dengan memanfaatkan API pesan existing:
- Balas pesan (`balasKe`) + kutipan balasan + bar composer.
- Kirim lampiran foto/galeri/kamera/dokumen (multipart ke endpoint kirim existing).
- Tarik pesan (unsend) dan hapus untuk saya (hide for self).
- Edit pesan teks (PATCH endpoint existing, batas server 15 menit).
- Salin pesan (clipboard).
- Cari pesan dalam percakapan (endpoint cari existing).
- Pemisah hari, indikator baca chat pribadi (✓/✓✓ berbasis `terakhirBacaPada`), label "diedit".
- Menu aksi pesan diperluas (Balas/Salin/Edit/Sematkan/Teruskan/Tarik/Hapus untuk saya).

Dependency/config:
- `expo-image-picker`, `expo-document-picker`, `expo-clipboard` ditambahkan.
- Plugin permission `expo-image-picker` ditambahkan di `app.json`.

Masih tertunda untuk chat produksi:
- Push native Android (FCM) + token registry server-side.
- Uji perangkat nyata untuk kamera/galeri/dokumen.
- Info grup/manajemen anggota grup di mobile.
- Status baca grup per-anggota (jika dibutuhkan).
- Deep link langsung ke percakapan dari notifikasi.

## 9. Pass C (lanjutan) — Manajemen grup & polesan chat

Ditambahkan:
- Modal **Info grup & anggota** (nama grup, daftar anggota, peran admin/anggota).
- Admin grup: **ubah nama grup**, **tambah anggota** (dari direktori aktif), **keluarkan anggota**.
- Anggota: **keluar dari grup**.
- Header chat diperjelas (avatar inisial + tap area untuk info grup).
- Menu percakapan grup menampilkan aksi Info grup/Keluar grup.

Masih tertunda:
- Ubah foto grup dari mobile (API PATCH multipart sudah ada; UI picker bisa ditambah).
- Promosi/demote admin (butuh endpoint/kontrak yang jelas).
- Pengaturan notifikasi push per-percakapan tingkat OS (butuh FCM).

## 10. Pass J (kontrak workflow mobile read-only)

Ditambahkan:
- Endpoint mobile baru: `GET /api/mobile/tasks` (bearer auth + server identity, reuse `loadMemberAreaData` V9) mengembalikan daftar tugas + ringkasan aktif/terlambat/selesai; tanpa data dummy.
- Layar mobile baru: `app/tasks.tsx` ("Pusat Pekerjaan / Tugas saya") — ringkasan, filter, daftar, detail sheet; read-only.
- Aktivitas (`(tabs)/activity.tsx`) diberi tautan ke `/tasks`; route didaftarkan di root layout.

Batasan:
- Belum ada endpoint aksi workflow (ubah status tugas, komentar, lampiran, persetujuan).
- Belum ada endpoint persetujuan/permintaan workflow mobile.

## 11. Pass K (penyempurnaan pusat tugas + UX navigasi)

Ditambahkan:
- `app/tasks.tsx` dipoles ke pola design system (komponen UI bersama), back button, filter dengan hitungan, summary card interaktif, badge status/prioritas, label bidang manusiawi, state "data tidak tersedia" yang jujur, serta seksi "Persetujuan & permintaan" (placeholder jujur, tanpa data palsu) untuk framing Pusat Pekerjaan.
- `src/ui.tsx` `PageHeader` mendukung `onBack` opsional (tombol kembali native) tanpa memengaruhi layar tab.
- Tombol kembali ditambahkan ke layar stack utama: profil, pengaturan, ruang kerja, notifikasi, pencarian, bantuan, tugas.
- Navigasi tugas dipertegas: banner tugas Beranda -> `/tasks`, Notifikasi -> `/tasks`, Lainnya menambah "Tugas saya" -> `/tasks`, Aktivitas punya "Lihat semua".

Batasan tetap:
- Tugas masih read-only; persetujuan/permintaan belum terhubung ke endpoint mobile.
- Belum ada QA perangkat nyata/EAS build.

## 12. Pass L (polesan layar stack lama ke pola native)

Ditambahkan:
- `app/messages.tsx` (inbox): header dipindah ke `PageHeader` dengan back button + aksi "Pesan baru", state loading/empty/error memakai komponen bersama, tipografi/touch target dinaikkan ke skala design system.
- `app/directory.tsx`: `PageHeader` + back, loading/empty/error bersama, tipografi diperbaiki.
- `app/forum.tsx`: `PageHeader` + back, loading/empty/error bersama, CTA pembuatan topik web dipertahankan (jujur).
- `app/agenda.tsx`: `PageHeader` + back, loading/empty/error bersama, tipografi diperbaiki.
- `app/products.tsx`: `PageHeader` + back (body katalog masih perlu migrasi penuh ke komponen bersama).

Batasan tetap:
- `register.tsx`, `community.tsx`, dan body `products.tsx` masih sebagian old-style.
- Tidak ada perubahan kontrak API/fitur bisnis baru; pass ini fokus konsistensi UX native.

## 13. Pass M (komunitas tab + register back nav)

Ditambahkan:
- `app/(tabs)/community.tsx`: dimigrasikan ke pola `PageHeader` + komponen state bersama + refresh control; tipografi/spacing diselaraskan.
- `app/register.tsx`: header form memakai `PageHeader` dengan tombol kembali.

Batasan tetap:
- Body `products.tsx` masih old-style (header sudah).
- Belum ada flow "ikuti komunitas" tulis (API/kontrak perlu audit).
- QA perangkat nyata/EAS build/push native belum dilakukan.

## 14. Pass N (marketplace produk gaya marketplace premium)

Ditambahkan (`app/products.tsx`):
- Header marketplace + pencarian dengan ikon/clear/reset, chip kategori, strip kepercayaan (dikurasi/publikasi resmi/harga transparan).
- Toolbar hasil + sort lokal berbasis data nyata (relevan/harga terendah/tertinggi/nama A-Z).
- Grid produk 2 kolom dengan hierarki visual marketplace (gambar, badge resmi, kategori, nama, produsen, harga, satuan).
- Detail produk bottom-sheet: gambar besar, badge, harga/satuan, deskripsi, info penjual, assurance, CTA ke halaman resmi/pemesanan web, aksi bagikan.
- State loading/empty/error/refresh memakai pola bersama; tanpa data dummy.

Batasan tetap:
- Checkout/pembayaran/pesan-in-app belum ada (CTA mengarah ke halaman resmi produk di web).
- Keranjang, wishlist, ulasan, rating, stok real-time, dan pelacakan pesanan belum ada kontrak/API mobile.
- Data katalog tetap mengikuti endpoint publikasi resmi (`/api/mobile/products`).
