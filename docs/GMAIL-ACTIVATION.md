# Aktivasi anggota melalui Gmail SMTP / App Password

29 November 2026. Memperluas onboarding manual pada migrasi 0046; sesuai klarifikasi bahwa sistem sebelumnya memakai App Password untuk email, bukan Google OAuth.

## Perilaku

1. Verifikasi organisasi/persetujuan keanggotaan tetap dilakukan petugas. Pengajuan minat tidak otomatis menerima hak anggota.
2. Setelah keanggotaan aktif, petugas membuka Buku Induk → Kelola akses portal → mengisi email dan mencocokkan identitas.
3. Pilihan default **Email otomatis — Gmail SMTP / App Password**. Klik **Kirim email aktivasi 48 jam** membuat undangan baru, membatalkan undangan terbuka lama, lalu mengirim email langsung dari server.
4. Email berisi tautan HTTPS sekali pakai, berlaku 48 jam sejak dibuat. Pemilik email mengeklik tautan dan membuat kata sandi sendiri. GET/pemindai keamanan email tidak mengonsumsi token; aktivasi hanya melalui submit formulir kata sandi.
5. Aktivasi berhasil membuat akun/role member-self, menandai email terverifikasi dan mencatat metode `email_link`. Tidak mengirim kata sandi melalui email dan tidak otomatis login.
6. Cadangan manual masih tersedia **hanya jika dipilih eksplisit**, dengan konfirmasi tambahan bahwa petugas sudah memverifikasi kepemilikan email secara terpisah. Metodenya tetap `staff_verified_contact_invitation`; bukan email challenge otomatis. Tidak ada downgrade otomatis jika SMTP belum siap/gagal.

## Environment server

Konfigurasi utama (isi langsung di environment deployment, bukan di Git/chat):

- `GMAIL_USER`: alamat akun pengirim Gmail atau Google Workspace.
- `GMAIL_APP_PASSWORD`: App Password akun pengirim, bukan password login Google biasa. Google biasanya mensyaratkan verifikasi dua langkah; ketersediaan App Password juga bergantung kebijakan akun. Spasi pemformatan dihapus oleh aplikasi.
- `MEMBER_ACTIVATION_ORIGIN`: origin HTTPS deployment yang memakai database yang sama, misalnya `https://srikandibuana.vercel.app`. **Wajib eksplisit**, bukan diambil dari header Host. Tidak boleh berisi kredensial, path selain `/`, query, atau hash.
- `SMTP_PORT`: opsional `465` (default, TLS langsung) atau `587` (STARTTLS wajib). Host tetap `smtp.gmail.com`, TLS minimal 1.2, sertifikat wajib tervalidasi. Tidak ada opsi mematikan verifikasi sertifikat.

Alias kompatibilitas nama env jika konfigurasi lama menggunakannya: user `SMTP_USER` / `EMAIL_USER`; password `SMTP_PASSWORD` / `SMTP_PASS` / `EMAIL_PASS`. Prioritas variabel GMAIL lalu SMTP lalu EMAIL. Jangan menyisakan pasangan kredensial berbeda yang saling bertentangan; standardisasi ke pasangan GMAIL disarankan setelah pemeriksaan environment.

Kredensial lama pada deployment **belum diambil atau diverifikasi dalam pekerjaan ini**. Tidak ada App Password yang diminta, dibaca, ditulis ke repo, atau ditampilkan. Koneksi aplikasi Gmail di percakapan tidak diperlukan untuk SMTP: integrasi ini memakai rahasia server, bukan akses kotak masuk melalui connector.

## Database

Jalankan **0047_member_invitation_email_delivery.sql** sesudah 0046 pada environment yang disetujui. Migrasi menambah `delivery_method` dan `smtp_accepted_at`. Undangan 0046 yang sudah ada tetap ditandai manual; histori tidak diubah menjadi verifikasi email otomatis.

Aktivasi email diblokir sebelum `smtp_accepted_at` tercatat. Pencatatan acceptance dan audit satu statement, sehingga kegagalan audit membatalkan timestamp dan mencegah aktivasi email yang belum tuntas. Undangan/konsumsi/role dan audit akun tetap mengikuti transaksi onboarding yang sudah ada.

## Batas keberhasilan dan kegagalan

- Diterima SMTP Gmail berarti SMTP menerima penerima/pesan, **bukan bukti pesan sampai Inbox**, dibaca, atau tidak masuk Spam. UI meminta anggota memeriksa Inbox/Spam; quota, kebijakan akun, dan filtering Gmail tetap dapat memengaruhi pengiriman.
- Konfigurasi belum lengkap: action gagal sebelum menulis/mencabut undangan lama. Tidak mengeluarkan link manual tanpa pilihan eksplisit.
- SMTP menolak/error/timeout: undangan baru dicabut bila database tersedia; tidak ada status sukses atau link yang dikembalikan. Bila pencabutan ikut gagal, timestamp acceptance tetap kosong sehingga link email tetap tidak dapat dipakai.
- SMTP sudah menerima pesan tetapi pencatatan acceptance/audit gagal: UI menyatakan proses belum tuntas. Email mungkin tiba, tetapi link tidak dapat diaktifkan hingga proses lengkap; petugas perlu membuat/kirim undangan baru. Tidak ada cara mentransaksikan SMTP dan database secara atomik.
- Setelah undangan baru dibuat, link lama dibatalkan meskipun pengiriman baru kemudian gagal. Petugas perlu mengirim ulang; tidak ada pemulihan otomatis ke token lama.
- Ini pengiriman sinkron dengan timeout terbatas, **belum worker/outbox email dengan retry otomatis**. Token mentah tidak disimpan di database atau log; akibatnya retry yang aman saat ini adalah mengeluarkan token baru melalui tombol kirim ulang yang sama.
- Tidak menambahkan Google login, OTP, reset password, email keputusan untuk pengajuan yang ditolak, maupun email verifikasi publik langsung saat formulir minat dikirim. Pengiriman otomatis terjadi saat petugas menerbitkan undangan bagi anggota aktif.
- Pesan memakai teks dan HTML, tidak mengandung kata sandi. SMTP debug/logger dimatikan; error transport mentah, token, App Password, dan isi email tidak dicetak ke log/audit.
- Origin staging harus berbeda sesuai database staging. Jangan mengirim link domain production dari deployment yang menggunakan database uji.

## Pengujian

- `npm run test:member-email`: PASS. Server action asli dieksekusi dengan PGlite dan boundary SMTP dimock. Menguji konfigurasi/TLS/origin terpercaya, normalisasi App Password, default email tanpa membuka token pada hasil action, acceptance/rejection/error, token sekali pakai, verifikasi metode email_link, kegagalan audit setelah SMTP, dan cadangan manual eksplisit. Tidak ada email sungguhan dikirim.
- `npm run test:member-onboarding`: PASS, memakai tambahan migrasi 0047 dengan regresi undangan manual lama.
- `npm run test:member-experience-responsive`: PASS 320/390/768/1200 px, termasuk UI email-default tanpa link rahasia dan pilihan manual dengan konfirmasi tambahan. Boundary action/browser dimock; bukan pengujian inbox Gmail.
- `npm run test:core-shell-contract`, `npm run typecheck`, `npm run build`, `git diff --check`: PASS.

Belum ada deployment, konfigurasi env Vercel, pengiriman Gmail nyata, atau migrasi/penulisan produksi. Sebelum dipakai: pastikan env dan izin database, migrasikan, deploy, lalu lakukan satu UAT dengan email anggota uji yang disetujui, periksa Inbox/Spam, buka tautan, buat password, login, dan uji penolakan pemakaian kedua.


## Pembaruan branding

Template aktivasi sekarang memakai kerangka bersama `email-branding.ts`, sama dengan email tugas/status/pengingat/agenda/uji. Logo resmi, nama organisasi, tagline, warna hijau–emas, dan footer website tersedia pada HTML; identitas juga ada pada plain text. Logo first-party dapat diblokir oleh klien email sehingga wordmark tetap disediakan sebagai teks. Peringatan keamanan, batas 48 jam dan tautan sekali pakai tidak berubah. Pesan keamanan tidak diberi tautan berhenti berlangganan aktivitas. Tidak ada telepon/email contoh yang ditambahkan.
