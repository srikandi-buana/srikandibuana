# Mobile Feature Parity Matrix

## Tujuan dan batas audit

Dokumen ini menetapkan baseline untuk melengkapi aplikasi Expo Android agar alur yang tersedia di web juga tersedia di mobile **sesuai identitas, penugasan, cakupan, dan permission akun**. Ini bukan klaim bahwa seluruh fitur mobile sudah selesai.

Audit statis ini membandingkan route mobile (`apps/mobile/app`), pemanggilan API mobile, route API khusus mobile (`src/app/api/mobile`), serta route/menu web (`src/app/app`). Audit belum mencakup uji perangkat nyata, verifikasi seluruh aksi web satu per satu, atau pembuktian bahwa migration/push produksi sudah aktif. Status sebaiknya diperbarui setelah tiap domain diuji.

### Arti status

- **Ada – dasar**: layar/alur mobile dan sumber data/API terlihat, tetapi bukan berarti semua aksi web setara.
- **Parsial**: sebagian alur berfungsi; ada batasan baca-saja, aksi, cakupan, atau integrasi.
- **Belum ada**: belum ditemukan route/alur operasional mobile yang setara pada pemeriksaan ini.
- **Perlu verifikasi**: ada route atau data yang dipakai ulang, tetapi kontrak dan cakupan tindakan belum cukup untuk menyatakan setara.

## Ringkasan

Mobile sudah memiliki fondasi autentikasi native, navigasi lima tab, beranda, beberapa alur komunikasi, tugas, katalog produk, profil/pengaturan, dan pemilih konteks. Kesenjangan terbesar bukan jumlah layar, melainkan cakupan tindakan dan API operasional. Menu Workspace yang terlihat saat ini adalah pintasan ke fitur yang tersedia; kartu modul berstatus **Fondasi** bukan implementasi workflow domain tersebut.

API khusus mobile yang saat ini terpetakan: session, register, home, community (termasuk follow), forum (detail, composer, balasan, like, laporan, CRUD penulis, moderasi, antrean laporan), products, tasks, approvals (baca dan keputusan inti), training enrollment, serta push-token. Chat memakai API pesan yang sudah ada. Approval mobile mencakup antrean (`GET /api/mobile/approvals`), layar `/approvals`, dan keputusan jurnal, pengajuan anggota, serta persetujuan rencana bidang melalui `POST /api/mobile/approvals/decision`. Delegasi kewenangan dan runtime QA belum tercakup. Banyak domain web (khususnya sekretariat, keuangan operasional, POS, dan administrasi pengurus) masih belum memiliki alur mobile setara.

## Matriks per pengguna/peran

| Peran/domain web | Cakupan web yang menjadi acuan | Kondisi mobile saat audit | Kesenjangan utama / kriteria setara |
|---|---|---|---|
| Anggota | Beranda anggota, profil, aktivitas, riwayat, agenda/kehadiran, tugas, kontribusi | **Parsial** — route umum Beranda, Profil, Aktivitas, Agenda, Tugas ada; data profil/agenda memakai `/api/mobile/home`; riwayat kontribusi kini tersedia melalui API dan layar mobile, sedangkan presensi mandiri/event RSVP belum tersedia | API/rute khusus per domain, detail agenda dan kehadiran, riwayat, kontribusi, pembaruan profil yang memang diizinkan, state serta permission yang konsisten |
| Pengurus | Dashboard, struktur, penugasan/SK, anggota/keanggotaan, bidang/tim, program, persetujuan, rapat, dokumen keputusan, tugas, laporan, indikator, pengaturan organisasi | **Sebagian besar belum ada** — Workspace menampilkan modul berdasarkan permission; `/approvals` kini menyediakan antrean baca-saja, sementara operasi organisasi lainnya belum setara | Dashboard per peran, CRUD/aksi sesuai kebijakan web, keputusan persetujuan mobile dengan alasan dan audit trail, pengelolaan anggota/struktur/program/rapat, dokumen dan laporan |
| Sekretariat | Dashboard, buku induk anggota, pendaftaran/verifikasi, struktur/SK, surat masuk-keluar, ekspedisi, rapat, presensi, notulen, agenda, arsip/impor/template, laporan | **Belum ada workflow setara** — kartu Sekretariat di Workspace hanya mengarahkan ke tugas berdasarkan bidang | Endpoint dan layar per alur; unggah/unduh berkas aman; validasi, status proses, pencarian, audit, dan kontrol akses |
| Keuangan/Bendahara | Ringkasan, kas-bank, penerimaan, pembayaran, buku besar, neraca saldo, anggaran, laporan, COA, iuran, piutang/utang | **Belum ada workflow setara** — kartu Keuangan mengarahkan ke tugas; tidak ditemukan route mobile keuangan khusus | Endpoint berizin per operasi; pencatatan dan persetujuan transaksi, rekonsiliasi, laporan, validasi angka, idempotensi, audit trail, dan pengujian akses |
| Kasir/POS | Penjualan, pembayaran, penerimaan transaksi; pintasan produk dan jurnal menurut akses | **Parsial sangat terbatas** — katalog produk mobile memakai `/api/mobile/products`; checkout/transaksi POS tidak ditemukan | Keranjang, harga/stok otoritatif server, pembayaran/penerimaan, bukti transaksi, penanganan retry/idempotensi, dan izin `pos:sell` |
| Bidang/koordinator | Workspace bidang, rencana kerja, kegiatan, tugas, indikator/laporan per bidang | **Parsial** — tugas mobile mendukung filter bidang dan perubahan status tertentu; direktori tugas bukan dashboard/workplan lengkap | Pemilih bidang yang server-authoritative, rencana kerja/program, progres/indikator, laporan, lampiran, aksi workflow dan audit |
| Komunikasi organisasi | Inbox, percakapan, pesan, notifikasi, komunitas, forum | **Parsial** — pesan menggunakan API `/api/pesan`; forum dan komunitas menggunakan endpoint mobile baca; notifikasi mobile saat ini merangkum pesan/tugas, bukan inbox notifikasi generik yang terbukti setara | Sinkronisasi/realtime dan retry yang kuat, semua aksi pesan yang disediakan web, composer/detail forum, aksi komunitas, pusat notifikasi terkontrak, deep link dan QA push end-to-end |
| Admin/sistem | Konfigurasi teknis, role, organisasi, dan administrasi sistem yang tersedia di web | **Belum ada** — Settings mobile berfokus pada akun/sesi/konteks | Tentukan operasi yang aman dan memang perlu di mobile; jangan mengekspos konsol sensitif hanya karena web memilikinya |

## Matriks mobile saat ini: route, sumber data, batasan

| Area mobile | Route/sumber yang ditemukan | Status dan catatan audit |
|---|---|---|
| Auth/session | `/login`, `/register`, `/api/mobile/session`, `/api/mobile/register`; token disimpan di SecureStore | **Ada – dasar**. Perlu pengujian native dan pengecekan state jaringan/token di perangkat. SecureStore native tidak boleh diasumsikan bekerja di browser web. |
| Beranda/tab | `(tabs)/index`, `activity`, `community`, `explore`, `more`; `/api/mobile/home` | **Ada – dasar**. Perlu matriks konten dan quick-action per permission/role. |
| Tugas | `/tasks`; `GET /api/mobile/tasks`, `PATCH /api/mobile/tasks/[id]` | **Parsial**. Daftar tugas kini memakai paging server (25 per halaman, maksimum 50 per permintaan), filter bidang/status yang diterapkan server, total status yang dihitung menyeluruh, dan tautan notifikasi dapat membuka detail tugas lama di luar halaman pertama. Detail deskripsi/instruksi, riwayat perubahan status audit, dan transisi `belum → proses → selesai` tersedia; endpoint memastikan assignment akun sendiri dan keanggotaan aktif. Komentar tugas kini tersedia sebagai catatan append-only hingga 3.000 karakter; komentar diaudit, dibatasi ke penugas aktif serta pengelola dengan izin organisasi/bidang, dan ditampilkan melalui detail native. Lampiran memakai unggah privat file service (PDF, gambar, Office, MP4; batas 3 MiB), tautan tugas berizin yang idempoten saat dicoba ulang, audit, dan unduh terautentikasi; penghapusan/edit lampiran belum tersedia. Migration `0085_field_task_discussion.sql` sudah diterapkan dan tabel/index/grant diverifikasi di Supabase terhubung. Integrasi route end-to-end dengan PGlite menguji persistensi, izin tugas, audit atomik, retry idempoten, serta unduh privat bearer. Query baca/tautkan ber-ID fixture kosong juga lolos pada skema Supabase live; request API dengan akun nyata dan perangkat belum diuji. Approval terkait masih belum tersedia. |
| Antrean persetujuan | `/approvals`; `GET /api/mobile/approvals`, `POST /api/mobile/approvals/decision`; tampil di Workspace sesuai permission | **Parsial – keputusan inti tersedia**. Antrean dan keputusan jurnal, pengajuan anggota, serta persetujuan rencana bidang tersedia melalui endpoint mobile dengan pengecekan permission, aturan anti-pengaju-sendiri pada jurnal/rencana, batasan catatan sesuai workflow, pembaruan state atomik dan audit trail. Delegasi persetujuan belum tersedia; keputusan perlu diuji runtime terhadap database pada lingkungan yang berizin. Jangan gunakan jumlah kosong jika salah satu sumber gagal; error sumber dikirim terpisah. |
| Agenda & pelatihan | `/agenda`; memakai `/api/mobile/home`; pendaftaran melalui `POST /api/mobile/trainings/enroll`, pembatalan melalui `POST /api/mobile/trainings/cancel` | **Parsial – pendaftaran dan pembatalan tersedia**. Data agenda/pelatihan dan rekap dari loader anggota; pendaftaran diri memeriksa `member:self`, keanggotaan aktif, jadwal terbuka, kuota/daftar tunggu, duplikasi, dan audit trail. Riwayat kehadiran pelatihan kini dapat dibaca sendiri melalui endpoint yang dibatasi anggota terautentikasi; anggota juga dapat membatalkan pendaftaran sendiri sebelum kehadiran dicatat selama pendaftaran masih terbuka. Pembatalan mengaudit aksi, menjaga kuota, dan mempromosikan peserta daftar tunggu; pendaftaran ulang setelah pembatalan harus dibantu Bidang Pelatihan karena satu pendaftaran per anggota/sesi. Presensi mandiri dan event RSVP belum tersedia/terpetakan. |
| Direktori | `/directory`; memakai `/api/pesan/direktori`, dengan aksi memulai percakapan | **Parsial**. Ini direktori untuk komunikasi, bukan bukti bahwa administrasi buku induk anggota web tersedia. |
| Pesan | `/messages`, `/messages/[id]`; API `/api/pesan` dan `/api/pesan/unread` | **Parsial**. Daftar/detail/kirim pesan tersedia; layar native menjaga pesan terakhir di atas composer. Lampiran kini gagal secara eksplisit bila penyimpanan gagal, dan penerima Android dapat mengunduh lewat bearer API, melihat gambar dalam pratinjau, atau membuka/menyimpan dokumen lewat share sheet. E2E lokal PGlite menguji unggah PDF dan unduh penerima. Realtime/grup/receipt serta UI file tetap memerlukan QA perangkat. Push Android sengaja nonaktif pada build default. |
| Komunitas | `/(tabs)/community`; `GET /api/mobile/community`, `POST /api/mobile/community/follow` | **Parsial**. Ikuti/berhenti mengikuti kategori komunitas tersedia dan idempoten; pengumuman resmi serta agenda komunitas kini dapat dibaca. Keanggotaan grup, pembuatan/pengelolaan pengumuman atau agenda, dan pengelolaan anggota komunitas belum setara. |
| Forum | `/forum`, `/forum/new`, `/forum/[slug]`; `GET /api/mobile/forum`, `GET /api/mobile/forum/topics/[slug]`, `POST /api/mobile/forum/topics`, `/api/mobile/forum/reply`, `/api/mobile/forum/like`, `/api/mobile/forum/actions` | **Parsial – diskusi inti dan sebagian besar aksi tersedia**. Daftar/filter, pembuatan topik, detail, balasan, apresiasi topik/balasan, laporan konten, sunting/tarik/hapus milik penulis, keputusan moderasi, serta antrean/filter/tindak lanjut laporan tersedia. Perender native kini mempertahankan format umum (tebal, miring, judul, kutipan, daftar, tautan); tabel dan gambar tertanam belum dirender seperti web. Editor sunting native masih teks biasa dan memberi peringatan sebelum format kaya dihilangkan. Beberapa state/workflow masih berbeda. |
| Notifikasi | `/notifications`; gabungan `/api/pesan/unread` dan ringkasan `/api/mobile/home`; token push `/api/mobile/push-token` | **Parsial – kotak tugas dengan status baca tersedia**. `/api/mobile/notifications` menyajikan hingga 100 tugas aktif dengan lingkup penugasan yang sama seperti web; `POST` menyimpan receipt baca idempoten dan audit tanpa mengubah status tugas. Pesan belum dibaca dan permintaan menunggu kini ditautkan ke percakapan/layar permintaan pesan; status baca percakapan dikelola melalui alur pesan, sementara status baca tugas dicatat terpisah. Preferensi pesan/privasi web kini dapat diubah dari mobile lewat API yang sama. Ini belum menjadi feed notifikasi generik terpadu; Android push sengaja dinonaktifkan pada build default dan tidak meminta izin otomatis saat login. Aktivasi build memerlukan konfigurasi Firebase dan uji delivery end-to-end di perangkat. |
| Produk | `/products`; `GET /api/mobile/products` | **Parsial/baca-katalog**. Checkout/POS, keranjang, pembayaran, stok dan tracking tidak ditemukan. |
| Profil/pengaturan | `/profile`, `/profile/edit`, `/profile/cv`, `/contributions`, `/settings`, `/settings-security`; kontribusi memakai `GET /api/mobile/contributions`, rotasi kata sandi memakai `POST /api/mobile/account/password` | **Parsial – edit mandiri tersedia**. Profil dapat memperbarui nama panggilan, kontak, alamat/wilayah, kode pos, dan minat melalui endpoint yang hanya mengubah data akun sendiri dengan audit. Perubahan kata sandi mengharuskan verifikasi kata sandi saat ini dan mencabut sesi perangkat lain, sementara sesi perangkat ini tetap aktif. Nama legal dan preferensi rinci/perangkat belum seluruhnya setara; ringkasan diri, pendidikan, pengalaman, keterampilan, foto profil, dan banner kini dapat dibaca/diperbarui sendiri. Upload gambar mengikuti validasi MIME/signature, batas 3 MiB, dan penyimpanan file organisasi yang sudah digunakan web. |
| Workspace | `/workspace`; memakai identity, contexts, dan permission yang diberikan server | **Navigasi dasar**. Modul ditampilkan menurut permission. Antrean persetujuan inti kini berstatus tersedia di mobile dan mendukung keputusan jurnal, pengajuan anggota, serta rencana bidang; delegasi dan workflow domain sekretariat/keuangan/POS tetap fondasi/parsial. Otorisasi backend tetap wajib. |
| Pencarian/help/onboarding | `/search`; `/api/search` untuk hasil operasional berizin; directory/products untuk hasil yang punya layar native; `/help`, `/onboarding` | **Parsial**. Pencarian menu dan data organisasi kini terhubung ke layanan pencarian web yang memfilter hasil berdasarkan permission; hasil anggota/produk diarahkan ke layar native, sedangkan modul operasional lain membuka tujuan web. Cakupan bantuan belum dibandingkan penuh; onboarding bukan workflow organisasi. |

## Backlog parity yang perlu ditutup

1. **Katalog kebutuhan dan permission**
   - Pecah setiap menu web ke aksi: baca, buat, ubah, hapus/arsip, submit, approve/reject, upload/download, dan ekspor.
   - Catat permission yang diwajibkan di sumber web dan verifikasi kembali pada setiap endpoint mobile; menyembunyikan tombol saja tidak cukup.
   - Petakan aktor, organisasi, assignment, scope, dan bidang untuk tiap API.

2. **Pusat pekerjaan anggota/pengurus**
   - Lengkapi tugas, persetujuan lanjutan (delegasi, antrean lain yang tidak tercakup), agenda/kehadiran, status, komentar/lampiran dan riwayat berdasarkan workflow web yang sah. Approval inti untuk tiga jenis item kini tersedia.
   - Definisikan notification inbox/read state dan deep link; push hanya menjadi transport, bukan satu-satunya sumber data.

3. **Domain operasional sekretariat dan pengurus**
   - Anggota/verifikasi, struktur/SK, surat/ekspedisi, rapat/presensi/notulen, agenda, arsip/template, program, indikator, dokumen dan laporan.
   - Dahulukan operasi baca dan alur lapangan yang relevan, kemudian operasi tulis dengan audit trail serta proteksi konflik.

4. **Domain keuangan dan POS**
   - Spesifikasi API dan kontrol server terlebih dahulu. Operasi finansial perlu idempotensi, batas angka, status transaksi yang jelas, audit trail, dan uji permission sebelum UI transaksi dibuat.

5. **Sosial dan komunikasi**
   - Tutup kesenjangan composer/detail forum, aksi komunitas, kelengkapan pesan, lampiran/realtime, notifikasi dan retry; uji pada jaringan terputus/berubah.

6. **Kualitas lintas fitur**
   - State loading/empty/error/offline yang konsisten, aksesibilitas, deep links, upload/download, keamanan penyimpanan, test kontrak dan pengujian per role.
   - Setelah build Android tersedia, QA pada emulator lalu perangkat nyata. Ini terpisah dari audit fungsional statis.

## Kriteria fitur dinyatakan tersedia

Sebuah workflow baru boleh ditandai **Selesai** jika:

- menu tampil hanya untuk role/permission yang sesuai dan backend memverifikasi izin;
- semua langkah dan hasilnya sesuai perilaku web, bukan hanya layar pembuka;
- data nyata berasal dari API, tanpa mock/dummy;
- loading, kosong, validasi, konflik, error, offline dan retry ditangani;
- perubahan tercatat dengan audit trail saat domain mewajibkannya;
- test kontrak/integrasi untuk sukses, gagal, tanpa izin dan assignment/scope lain lulus;
- uji Android memastikan keyboard, back navigation, safe area, file/perangkat, dan jaringan bekerja.

## Langkah audit berikutnya

Validasi menu dan permission dari `src/config/apps.ts`, layout per domain web, route/API mobile, serta implementasi layar aktual. Setelah pemetaan ini, urutkan pekerjaan menurut dampak pengguna dan risiko, lalu pilih satu domain untuk implementasi end-to-end. Dokumen ini adalah baseline statis; status setiap item harus diperbarui saat endpoint dan layar benar-benar diuji.
