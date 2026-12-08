# Pendaftaran, akses portal, dan profil anggota

Penyempurnaan lokal — 29 November 2026. Belum deploy atau menulis database produksi.

> Pembaruan setelah klarifikasi pengguna: email otomatis Gmail SMTP/App Password kini menjadi metode default undangan. Bagian manual di bawah adalah catatan tahap 0046 dan tetap berlaku hanya sebagai cadangan eksplisit. Lihat [GMAIL-ACTIVATION.md](GMAIL-ACTIVATION.md) untuk migrasi 0047, konfigurasi server, verifikasi email melalui tautan, dan batas status SMTP.

## Alur yang tersedia

1. **Pemohon:** kirim minat melalui `/gabung`. Nomor pengajuan diberikan setelah penyimpanan berhasil. Formulir kini memiliki batas karakter/validasi browser dan petunjuk setelah pengajuan. Tidak otomatis menjadi anggota atau akun login.
2. **Bidang Organisasi:** verifikasi dan putuskan pengajuan. Persetujuan menghasilkan/mencocokkan keanggotaan berstatus pending, bukan langsung memberi akses login.
3. **Sekretariat:** aktifkan anggota melalui buku induk, tetapkan nomor sesuai prosedur. Buka **Kelola akses portal** pada baris/kartu anggota.
4. **Petugas berizin membership:activate:** cocokkan identitas dan verifikasi kepemilikan email melalui prosedur organisasi, lalu buat undangan pribadi. Wajib mengonfirmasi pemeriksaan tersebut. Tidak tersedia untuk anggota pending/nonaktif, orang/organisasi nonaktif, atau masa keanggotaan yang belum/sudah tidak berlaku.
5. **Pemilik undangan:** buka `/aktivasi-anggota/{token}`, buat kata sandi sendiri (12–256 karakter), lalu masuk menggunakan email undangan. Tidak otomatis login dan tidak memakai kata sandi bersama.
6. **Portal:** panduan menuju profil/keamanan, agenda/pelatihan, tugas, kontribusi, komunitas, dan notifikasi. Status dari data akun, bukan contoh. Kewenangan perubahan status/nomor resmi tetap di Sekretariat.

## Pengamanan undangan

- Migrasi baru `0046_member_portal_invitations.sql`. Receipt pengesahan dokumen 0045 adalah fitur terpisah dan tidak menjadi prasyarat logis undangan; jalankan migrasi sesuai urutan deployment repository.
- Token acak 256-bit, hanya SHA-256 disimpan di database. Link mentah hanya muncul pada respons pembuatan; petugas dapat menyalinnya. Jangan bagikan ke grup/screenshot publik.
- Berlaku 48 jam dan sekali pakai. Membuat undangan baru mencabut link terbuka lama secara atomik. Tidak ada auto-email atau auto-WhatsApp; petugas menyerahkan secara pribadi kepada pemilik kontak terverifikasi.
- Status anggota/orang/organisasi, periode berlaku, duplikasi email/orang dan token diperiksa lagi saat aktivasi. Link tidak dapat menimpa akun yang sudah ada atau menyetel ulang kata sandinya.
- Aktivasi membuat hanya role `member`, scope `self` pada organisasi undangan. Tidak mempercayai nama/role/person/organization ID dari browser pemegang link. Kata sandi memakai helper scrypt aplikasi yang sudah digunakan login.
- `email_verified_at` mencerminkan alur **email diverifikasi petugas + undangan pribadi diterima**, bukan OTP/email challenge otomatis. Audit mencatat `verification_method: staff_verified_contact_invitation`. Jangan membuat undangan sebelum kepemilikan email benar-benar diperiksa.
- Akun/role/konsumsi token/audit dibuat dalam satu statement; audit gagal membatalkan semuanya. Rotasi undangan dengan audit gagal tidak mencabut link lama.
- Rute aktivasi noindex/nofollow/noarchive, no-store dan no-referrer, tidak ditambahkan ke sitemap. Tidak memuat PII anggota atau alamat email dari token sebelum aktivasi.
- Tidak ada pemulihan kata sandi publik, OTP, atau pemberian akses ulang otomatis kepada akun lama. Akun lama/suspended/disabled harus diperiksa administrator melalui prosedur akses yang sudah berlaku; undangan menolak membuat duplikat.

## Pendaftaran dan privasi

- Action publik sekarang menegakkan sakelar `features.membershipInterest` bila disetel false secara publik di database, bukan hanya menyembunyikan halaman. Rate limit pengajuan nama/telepon 15 menit yang sudah ada dipertahankan.
- Pencocokan orang saat review sekarang dibatasi ke orang yang mempunyai catatan keanggotaan pada organisasi aktif tersebut. Kesamaan nama/telepon dengan organisasi lain tidak diam-diam menautkan identitas lintas organisasi.
- Nomor pengajuan bukan kredensial untuk membaca data orang lain. Belum ditambahkan pelacakan status pengajuan publik/inbox pemohon; tindak lanjut melalui petugas dan kontak organisasi. Jangan mengklaim ada email keputusan/aktivasi otomatis.

## Perubahan tampilan

- `/app/anggota`: panel mulai dari sini dan enam tujuan portal beserta fungsi nyata; ringkasan/error sumber yang sudah ada tetap dipertahankan.
- `/app/anggota/profil`: kartu identitas hijau/emas, nomor/status/tanggal keanggotaan, panduan kontak/minat/privasi, navigasi edit dan keamanan. Kontak, desa, minat, dan kata sandi tetap memakai action tersimpan yang sudah ada. Identitas legal, email, nomor, role dan status tetap baca-saja. Kartu ini bukan kartu anggota elektronik terverifikasi atau QR identitas.
- `/profil`: hero editorial beridentitas organisasi, CTA bergabung/kontak, navigasi identitas/visi-misi/bidang, kartu arah gerak dan mandat bidang. Tidak mengarang sejarah, pengurus, jumlah anggota, atau prestasi. Jumlah bidang menggunakan registry termuat, ditandai — jika pembacaan gagal; hero masih tampil dengan identitas konfigurasi dan peringatan kegagalan, bukan statistik palsu.
- Data profil pribadi tidak digunakan untuk mengisi halaman organisasi publik.

## Pengujian lokal

- `npm run test:member-onboarding`: PASS. PGlite menggunakan migrasi asli 0001,0002,0004,0046 dan SQL aplikasi. Tenant guard, pending denial, rotasi token, penyimpanan hash, expiry/replay, pemeriksaan ulang anggota nonaktif, helper scrypt asli, role member/self saja, pencegahan akun duplikat, rollback aktivasi/rotasi saat audit gagal, rate limit/sakelar publik, dan review tanpa tautan identitas lintas organisasi.
- `npm run test:member-experience-responsive`: PASS 320/390/768/1200px. Komponen profil pribadi/publik, portal, formulir pengajuan, undangan petugas dan aktivasi; perubahan profil/feedback, filter tampilan data tetap, tujuan tautan, form hingga respons fixture, tanpa overflow. Server action/navigation/database dimock: bukan UAT autentikasi atau pengiriman undangan nyata.
- `npm run test:core-shell-contract`, `npm run build`, `npm run typecheck`, `git diff --check`: PASS.
- Test SQL onboarding masuk quality workflow; browser opsional menggunakan dependensi harness `.cache/responsive-test`.

## Sebelum dipakai nyata

Jalankan 0046 di environment yang disetujui, periksa izin SELECT/INSERT/UPDATE tabel undangan dan izin akun/role/audit, konfigurasi database dan V9_HASH_PEPPER untuk login, lalu UAT dari pengajuan sampai login memakai akun petugas/anggota uji. Link harus memakai origin deployment yang sama dengan pembuat undangan (UI menggunakan origin browser saat menyalin), HTTPS, dan diserahkan lewat kanal pribadi yang benar. Tidak ada produksi diubah dalam pekerjaan ini.

## 2026-11-30 — Foto profil tampil setelah diunggah & profil dapat dilihat sesama anggota

### Perbaikan foto profil

- Sebelumnya unggahan foto profil/banner gagal bila env `CLOUDINARY_*` tidak dikonfigurasi (produksi), sehingga foto tidak pernah berubah. Kini `uploadCloudinaryAsset` mendeteksi ketiadaan kredensial (`isCloudinaryConfigured`) dan pemanggil menyimpan isi berkas ke `v9.file_blobs` (migrasi `0072_file_blob_storage.sql`); `/api/files/[id]` menyajikannya lewat `fetchStoredAsset` (Cloudinary bila tersedia, blob basis data selainnya). Tulis-baca bytea memakai `decode/encode(..., 'hex')` agar driver-agnostik (Neon HTTP, postgres.js, PGlite).
- Foto profil & banner kini dapat dibaca seluruh anggota organisasi (`canReadAsset` membuka kategori `profile_photo`/`profile_banner`), sesuai tampilannya pada profil publik antar-anggota.

### Profil antar-anggota (gaya Facebook)

- `/app/anggota/profil/[personId]` — halaman profil baca-saja milik sesama anggota: banner hero, foto bulat, No ID anggota, tanggal bergabung, domisili, dan kartu "Tentang" (ringkasan diri, pendidikan, pengalaman, keterampilan). Halaman ini sendiri tidak memuat aksi simpan/unggah.
- Kontak (email/telepon) TIDAK ditampilkan antar-anggota — hanya tersedia bagi pemilik profil dan Sekretariat. Catatan privasi tercetak di halaman.
- `/app/anggota/direktori` — direktori anggota aktif (nama, No ID, desa, foto) yang menautkan ke halaman profil; tercantum sebagai tujuan portal anggota.
- Kontrak: `scripts/verify-member-profile-visibility.mjs` (fallback penyimpanan, keterbacaan foto profil, tampilan baca-saja tanpa kontak).
