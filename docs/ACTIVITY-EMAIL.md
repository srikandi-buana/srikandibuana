# Email aktivitas — antrean Gmail SMTP

Implementasi lokal, 29 November 2026. Belum deploy/migrasi produksi dan belum mengirim email nyata.

## Cakupan dan penerima

- **Tugas baru / alih penugasan**: akun penerima tugas saat ini. Trigger di `field_tasks` meliputi jalur sekretariat/bidang, pengurus, anggota, dan perubahan SQL lainnya; event satu transaksi dengan sumber. Tugas tanpa akun penerima tidak mengirim email.
- **Perubahan status tugas**: penerima tugas saat ini; bukan broadcast ke pengurus atau seluruh organisasi. Tidak mengirim ulang untuk update tanpa perubahan status/penugasan. Saat reassignment sekaligus perubahan status, satu email penugasan yang diantrekan.
- **Agenda**: Sekretariat → Rapat & Undangan → Tambah penerima email agenda. Harus akun aktif, email terverifikasi, keanggotaan aktif dalam organisasi yang sama. Tidak mengambil daftar hadir sebagai daftar undangan dan tidak broadcast ke semua anggota. Form memberikan konfirmasi antrean atau tidak ada perubahan. Daftar penerima memperlihatkan status antrean terakhir. Hentikan undangan menghapus penerima; email yang sudah dikirim tidak dapat ditarik kembali.
- **Perubahan agenda**: status (termasuk pembatalan), tanggal, waktu, lokasi, judul. Hanya penerima eksplisit yang masih terdaftar. Portal `/app/agenda-saya` menampilkan undangan akun saat ini tanpa memberikan akses ke administrasi rapat.
- **Pengingat tugas dan agenda**: H-1 dan hari H kalender WIB, sekali per sumber/penerima/tanggal jatuh tempo/tanggal pengingat. Hanya tugas belum/proses dan rapat scheduled. Tidak mengirim spam harian untuk semua tugas lewat tenggat. Tidak ada reminder berbasis jam karena waktu agenda sumber berupa label bebas, bukan timestamp terstruktur.
- **Preferensi**: `/app/preferensi-email`, juga ditautkan dari notifikasi dan email. Menonaktifkan semua email aktivitas untuk organisasi saat ini. Email aktivasi/keamanan tidak terpengaruh. Tidak ada tautan unsubscribe tanpa login atau token publik.

## Template

`src/lib/activity-email-template.ts`: HTML berbasis tabel dengan inline styles agar kompatibel klien email umum, header hijau hutan dan aksen emas, kartu detail, tombol portal, footer preferensi, preheader, serta alternatif plain text. Memakai logo resmi dari `/brand/mark.png` pada origin HTTPS deployment sendiri; tanpa gambar pihak ketiga, tracking pixel, JavaScript atau font eksternal. Konten dinamis di-escape; link hanya dari origin HTTPS tepercaya. Klien email dapat merender rounded corner/warna sedikit berbeda. Belum diuji melalui Gmail/Outlook nyata.

Email memuat judul, referensi, status terbaru, tanggal serta lokasi/waktu agenda (tanpa deskripsi internal panjang). Tombol meminta login, menuju notifikasi tugas atau agenda pribadi. Antrean menyimpan ID, bukan alamat email atau isi pesan; penerima dan sumber dibaca ulang tepat sebelum pengiriman. Event email adalah pemberitahuan **kondisi terkini**, bukan salinan histori status pada waktu event; perubahan beruntun dapat menghasilkan beberapa email yang berisi kondisi terbaru.

## Instalasi yang harus disetujui sebelum produksi

1. Jalankan `0048_activity_email_outbox.sql` lalu `0049_activity_email_controls.sql` setelah migrasi sebelumnya. Tidak ada auto-migration saat build/deploy. Trigger baru mulai merekam perubahan setelah migrasi; tidak mengirim retroaktif seluruh tugas/agenda lama. Pengingat untuk sumber aktif yang memenuhi tanggal tetap dapat terbentuk saat worker pertama berjalan.
2. Konfigurasi Gmail SMTP seperti [GMAIL-ACTIVATION.md](GMAIL-ACTIVATION.md): `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `MEMBER_ACTIVATION_ORIGIN`, opsional port 465/587; alias env lama tetap didukung. Tidak perlu connector Gmail. Jangan masukkan rahasia ke Git/chat. Origin harus sesuai environment/database.
3. Tambahkan `CRON_SECRET` acak minimal 32 karakter pada environment server. Endpoint `GET /api/cron/activity-email` hanya menerima `Authorization: Bearer <CRON_SECRET>`; perbandingan constant-time, tidak menerima session user atau secret query string. Konfigurasi kosong/pendek menolak semua permintaan. Respons hanya aggregate, tanpa penerima, judul, token, atau error transport.
4. `vercel.json` mendaftarkan cron **sekali sehari pukul 08.00 WIB** (`0 1 * * *` UTC), sesuai batas paket Hobby yang dikonfirmasi saat permintaan deploy Preview. Cron Vercel hanya berjalan di produksi, bukan Preview. Frekuensi setiap 5 menit memerlukan scheduler eksternal atau paket yang mendukung. Pastikan paket yang sesuai atau gunakan scheduler eksternal tepercaya dengan header Authorization yang sama. Paket Hobby dikonfirmasi dari penolakan deployment dengan cron lima-menit. Tidak ada upgrade paket atau perubahan rahasia environment. Cron tidak berjalan pada local preview.
5. Worker memproses maksimal 5 pesan per panggilan, maks durasi route 300 detik; kapasitas cron bawaan hanya 5 pesan/hari sebelum retry; scheduler lima-menit memberi sekitar 60 pesan/jam. Ini bukan pengiriman instan. Untuk volume lebih besar diperlukan tuning kapasitas/provider dan kebijakan quota Gmail; jangan menambah concurrency tanpa memperhitungkan rate limit.

## Ketahanan dan keamanan

- Event masuk outbox secara transaksional: rollback perubahan tugas/agenda juga rollback event. Kegagalan SMTP tidak membatalkan transaksi bisnis. Kegagalan database/trigger tetap menggagalkan penyimpanan secara atomik; bukan silently kehilangan event.
- Worker claim dengan `FOR UPDATE SKIP LOCKED`, lease 10 menit, maksimal 5 percobaan. SMTP gagal/error: retry setelah `15 menit × jumlah percobaan`; setelah batas, status failed. Lease kedaluwarsa dapat direbut kembali. Tidak ada tombol resend massal/reset failed otomatis; operator harus menilai penyebab sebelum retry administratif.
- Konfigurasi SMTP tidak valid gagal sebelum claim. Jika kredensial ditolak saat koneksi, pesan masuk retry terbatas. No raw error/secret/address/body logging.
- Memeriksa ulang organisasi aktif, orang/akun aktif, email terverifikasi, keanggotaan aktif dan tanggal berlaku WIB, preferensi, tenant sumber, penerima tugas/agenda terbaru. Yang tidak memenuhi menjadi skipped. Notifikasi tidak mengirim ke penanggung jawab berlabel teks tanpa akun.
- `accepted` berarti Gmail SMTP menerima, **bukan bukti Inbox, dibaca atau bebas Spam**. SMTP + database tidak bisa atomic: kegagalan setelah Gmail menerima dapat menghasilkan duplikat pada retry. Message-ID stabil per job mengurangi variasi tetapi bukan jaminan deduplikasi Gmail.
- Perubahan/penghapusan penerima yang tepat bersamaan dengan pengiriman tetap memiliki race kecil setelah pemeriksaan terakhir; email yang sudah diterima SMTP tidak bisa ditarik. Agenda pembatalan tetap diberitahukan ke penerima, pengingat rapat batal dilewati.
- Mencabut penerima menghentikan email agenda berikutnya dan akses daftar agenda pribadinya. Opt-out menghentikan pengiriman, bukan menghapus undangan atau notifikasi aplikasi.

## Verifikasi

`npm run test:activity-email` menjalankan migrasi/trigger sebenarnya dan SQL worker pada PostgreSQL PGlite dengan SMTP dimock: event atomik/rollback, no-op, retry, recovery lease, dedupe reminder, filter tenant/email terverifikasi/preferensi, penerima agenda eksplisit dan pembatalan, escaping HTML. Tidak mengirim email sungguhan. `typecheck` dan production build juga dijalankan.

UAT produksi setelah persetujuan: akun uji aktif/terverifikasi → tugas baru → tunggu worker → periksa accepted, Inbox/Spam dan tautan login → ubah status → uji agenda/pembatalan → uji H-1/H → opt-out → cek email berikutnya skipped → coba akun organisasi lain → cek endpoint tanpa authorization 401. Uji visual Gmail desktop/mobile dan Outlook. Pantau jumlah pending/failed dan quota SMTP sebelum rollout luas.

## Pembaruan: pusat pengaturan Studio

`/studio/email` kini tersedia melalui navigasi dan beranda Studio, **khusus platform_admin / organization_admin**. Sekretaris tetap dapat mengelola undangan agenda tetapi tidak mendapat kontrol SMTP, kebijakan seluruh organisasi, test, atau retry admin. Semua server action memeriksa ulang role, tidak hanya menyembunyikan menu.

Terapkan **0049_activity_email_controls.sql setelah 0048** sebelum menggunakan halaman dan worker versi ini. Jika tabel belum tersedia, halaman menampilkan peringatan dan tidak menampilkan formulir aktif. Belum ada migrasi produksi otomatis.

Kontrol yang sudah tersimpan per organisasi:

- Sakelar utama pengiriman aktivitas: menjeda claim antrean dan pembuatan reminder. Event tugas/agenda tetap direkam; pending diproses setelah aktif kembali. Tidak mematikan email aktivasi akun.
- Sakelar tugas baru, perubahan status, undangan agenda, dan pengingat. Penerima juga punya pilihan tiap jenis pada Preferensi email. Jenis yang dilarang/preferensi off akan **skipped**, tidak dikirim retroaktif saat dinyalakan kembali.
- Pengingat H-1/hari H dan jam mulai WIB 0–23 (default 08.00). Worker mulai membuat reminder setelah jam tersebut; pengiriman mengikuti kesempatan worker/antrean, bukan janji menit presisi. Memindahkan jam ke lebih siang menahan claim reminder pending sampai jam baru. Tidak ada reminder per menit/jam karena sumber agenda memakai label waktu bebas.
- Nama pengirim tampilan (bukan alamat SMTP), tagline, label tombol, identitas footer, warna utama/aksen. Validasi panjang, karakter kontrol, warna HEX. Tanpa HTML bebas, URL CTA bebas atau perubahan rahasia. Template aktivasi akun masih terpisah dan tidak diubah editor ini.
- Pratinjau langsung empat jenis email di iframe sandbox tanpa script dan versi teks biasa. Pratinjau memakai draft, **email uji memakai konfigurasi tersimpan**. Nama pengirim juga dipakai sebagai display name SMTP aktivitas, bukan alamat From.
- Penyimpanan memakai revision check untuk mencegah overwrite tab lama dan audit atomik. DB tidak menyimpan password/cron secret dalam settings.

Kesiapan layanan hanya mengecek format konfigurasi SMTP/origin, keberadaan cron secret minimal 32 karakter, dan keterbacaan tabel. Tidak membaca nilai rahasia ke browser, tidak memeriksa Vercel API, tidak membuktikan worker aktif atau kredensial diterima Google. Jadwal interval cron tetap deployment-level (bawaan harian pukul 08.00 WIB) di `vercel.json` / scheduler eksternal; bukan form pengubahan infrastruktur.

**Email uji nyata** hanya ke akun admin sendiri yang aktif dengan email terverifikasi, tidak menerima alamat tujuan bebas. Atomic cooldown minimal 5 menit per admin/organisasi, request/status dicatat bersama audit. Sengaja tetap tersedia saat sakelar utama paused agar admin dapat menguji sebelum rollout. Gagal SMTP bukan sukses; acceptance bukan Inbox; kegagalan pencatatan setelah acceptance dapat membuat pesan tiba meski UI menyebut belum tuntas.

**Antrean & riwayat**: total per status, filter status, 30 kiriman terbaru organisasi saat ini, waktu WIB, penerima tersamarkan, percobaan, available_at dan acceptance timestamp. Riwayat ini bukan seluruh log Gmail ataupun log aktivasi akun. Tidak ada raw transport error/body/token/secret.

**Retry manual** hanya job state failed dan tenant yang sama. Memerlukan alasan 10–500 karakter dan konfirmasi risiko duplikat, mereset upaya ke 0 / pending lalu memasukkan audit dalam statement atomik. Tidak langsung mengirim atau melewati pemeriksaan penerima, preferensi, status sumber dan policy. accepted/skipped/sending tidak dapat dipaksa ulang melalui action. Retry dapat mengirim duplikat jika percobaan lama sebenarnya sudah diterima Gmail tetapi pencatatan gagal; periksa Inbox dan penyebab terlebih dahulu.

Validasi tambahan:
- `npm run test:activity-email`: server action asli, PGlite SQL/migrasi0048/0049 berulang, admin-only, tenant retry, stale revision, invalid input, audit rollback, own-email test dan cooldown, paused master dan jenis email. SMTP tetap mock.
- `npm run test:email-studio-responsive`: browser 320/390/768/1200, editor/pratinjau iframe, simpan, test/retry feedback, tanpa overflow. Server action dimock; bukan authenticated production E2E.
- Pratinjau HTML browser bukan bukti rendering Gmail/Outlook. UAT email sungguhan, migrasi, env, scheduler dan deployment tetap perlu dilakukan setelah persetujuan.


## Branding seragam seluruh email

`src/lib/email-branding.ts` menjadi satu kerangka identitas untuk aktivasi anggota, tugas, status, pengingat, agenda, dan email uji. Semua memuat logo resmi yang sudah ada di repo, wordmark **SRIKANDI BUANA**, nama **Kelompok Wanita Tani Srikandi Buana**, header hijau–emas, footer dan tautan website first-party. Versi teks biasa juga menyertakan nama, tagline, footer, dan website. Tidak menambahkan nomor telepon/alamat email contoh dari blueprint.

Default tagline kini sesuai identitas organisasi: *Perempuan tani. Penggerak kemandirian.* Konfigurasi tagline tersimpan sebelumnya tidak ditimpa. Pengaturan warna/identitas tambahan Studio tetap berlaku untuk aktivitas, sedangkan nama merek utama dan logo tetap konsisten. Subject aktivitas selalu menyertakan Srikandi Buana walaupun display name pengirim diganti. Aktivasi memakai branding default dan peringatan keamanan sendiri; tidak ditambahkan unsubscribe aktivitas pada pesan aktivasi.

Logo menggunakan URL HTTPS absolut dari origin server tepercaya, tanpa query/token atau pelacakan. Klien email yang memblokir gambar tetap menampilkan wordmark dan identitas teks. Header/footer/logo dirender dari komponen yang sama, bukan salinan per template. Pratinjau iframe Studio sengaja disandbox; klien email dapat memiliki kebijakan gambar yang berbeda.

Tidak memerlukan migrasi tambahan di luar 0049 untuk perubahan branding ini. Pengujian branding mencakup semua jenis aktivitas, aktivasi, identitas plain text, trusted origin dan escaping; belum rendering Gmail/Outlook nyata dan belum deploy produksi.


Catatan deploy Preview: jadwal lima-menit ditolak Vercel Hobby. Bawaan diubah menjadi harian, bukan upgrade berbayar. Untuk penggunaan notifikasi tepat waktu/volume di atas 5 pesan per hari, siapkan scheduler eksternal yang disetujui atau paket berfrekuensi lebih tinggi. Maks durasi worker tetap 300 detik; penjadwalan harian tidak menjamin semua antrean habis atau reminder tepat jam. Tidak menjalankan migrasi maupun mengirim email saat deployment.
