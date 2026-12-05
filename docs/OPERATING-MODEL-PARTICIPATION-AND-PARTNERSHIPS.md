# Model Partisipasi, Keanggotaan, dan Kemitraan Srikandi Buana

Dokumen ini menetapkan batas proses agar pendaftaran komunitas, keanggotaan resmi, dan keterlibatan lembaga tidak tercampur dalam satu antrean.

## Prinsip utama

Satu orang atau lembaga boleh mulai berinteraksi dengan Srikandi Buana tanpa otomatis menjadi anggota resmi, memperoleh jabatan, mewakili organisasi, atau menerima akses ke data internal. Akun, partisipasi komunitas, keanggotaan organisasi, penugasan jabatan, dan hubungan kemitraan adalah status yang berbeda.

## Jalur 1 — Akun dan partisipasi komunitas

**Tujuan:** menurunkan hambatan bagi masyarakat yang ingin mengenal Srikandi Buana, membaca diskusi, berbagi pengetahuan, mengikuti kegiatan terbuka, atau menjajaki kontribusi.

- Pendaftaran sederhana melalui `/gabung`.
- Tidak membuat pengajuan pada `v9.membership_interests`.
- Tidak membuat baris pada `v9.memberships`, nomor anggota, jabatan, atau kewenangan organisasi.
- Peserta dapat membaca komunitas publik; akun terdaftar dapat berpartisipasi sesuai aturan, batas penggunaan, dan moderasi.
- Tidak perlu menunggu pengesahan keanggotaan pemerintah/organisasi untuk masuk ke ruang komunitas.
- Label antarmuka untuk akun tanpa keanggotaan aktif adalah **Peserta Komunitas**, bukan **Anggota**.

Verifikasi kepemilikan email, bila digunakan untuk keamanan akun, harus menjadi proses identitas akun tersendiri. Proses itu tidak boleh memakai status atau pesan yang menyiratkan pengesahan keanggotaan. Tidak boleh menandai email terverifikasi hanya karena pengguna mengetik alamat email pada formulir.

## Jalur 2 — Permohonan keanggotaan resmi

**Tujuan:** mengelola status keanggotaan organisasi berdasarkan persyaratan, struktur, dan kewenangan yang berlaku.

- Pengajuan disimpan sebagai minat/permohonan keanggotaan, bukan sebagai pendaftaran akun komunitas.
- Verifikasi alamat email pemohon adalah bukti kendali kontak, bukan bukti kelayakan, persetujuan pengurus, atau pengesahan pemerintah.
- Peninjauan organisasi, verifikasi identitas/dokumen, keputusan pengurus, pencatatan Sekretariat, dan pengesahan eksternal yang memang diwajibkan harus menjadi tahapan yang dapat dibedakan.
- Status keanggotaan resmi hanya berubah setelah seluruh prasyarat yang berlaku terpenuhi dan bukti keputusan tercatat.
- Pembuatan akun portal anggota merupakan langkah akses setelah status keanggotaan resmi memenuhi syarat; akun komunitas yang sudah ada tidak otomatis diubah menjadi anggota.
- Penolakan atau penghentian permohonan keanggotaan tidak menghapus hak akun komunitas yang sah, kecuali ada alasan keamanan atau moderasi tersendiri.

## Jalur 3 — Mitra, lembaga, pemerintah, dan akses pasar

**Tujuan:** menerima keterlibatan pihak eksternal berdasarkan mandat, wilayah kerja, kapasitas, dan bentuk kontribusi masing-masing.

Kelompok yang dapat mengajukan pembicaraan antara lain:
- NGO, yayasan, lembaga pembangunan, dan organisasi internasional;
- kementerian, dinas, pemerintah provinsi, kabupaten/kota, dan lembaga publik;
- perusahaan, pembeli, importir, distributor, dan calon offtaker;
- perguruan tinggi, lembaga riset, lembaga sertifikasi, dan penyedia pendampingan teknis;
- organisasi masyarakat atau jaringan komunitas yang memiliki wilayah dan mandat kerja.

Formulir kemitraan publik tersedia di `/kemitraan/ajukan` dan meminta data yang relevan, bukan sekadar nama dan pesan:
- nama resmi lembaga, jenis lembaga, negara, situs, dan profil singkat;
- nama serta jabatan kontak yang berwenang dan kanal komunikasi;
- wilayah kewenangan atau wilayah program (negara, provinsi, kabupaten/kota, kecamatan/desa bila relevan);
- bidang minat: program, pendanaan, pendampingan teknis, riset, pelatihan, akses pasar, pembelian produk, sertifikasi, kebijakan, atau lainnya;
- bentuk dukungan/kontribusi yang ditawarkan, kebutuhan yang diajukan, sasaran penerima manfaat, dan perkiraan tahapan;
- persetujuan pemrosesan data untuk tindak lanjut.

Pengajuan lembaga masuk ke antrean penjajakan pada `/app/kemitraan`. Sekretariat melihat seluruh pengajuan lintas bidang; petugas bidang hanya melihat pengajuan yang ditugaskan ke unitnya. Pengajuan tidak otomatis menjadikan lembaga mitra aktif dan tidak otomatis membuat akun portal. Sekretariat memeriksa kewenangan kontak, kesesuaian mandat, wilayah, potensi konflik kepentingan, ruang lingkup data, serta kapasitas pelaksanaan sebelum menetapkan penanggung jawab.

### Siklus hubungan kelembagaan

`Diterima (submitted) → Ditinjau (under_review) → Memerlukan informasi (needs_information) → Due diligence dan layak (qualified) → Proposal → Negosiasi → Prospek CRM (converted) → Kesepakatan ditandatangani → Pelaksanaan → Evaluasi/penutupan. Status ditolak (declined) atau ditutup (closed) menjadi jalur akhir bila usulan tidak dilanjutkan.`

Hanya hubungan dengan dasar persetujuan dan dokumen yang sesuai yang boleh ditampilkan sebagai kemitraan resmi. Tahap penjajakan harus diberi label penjajakan, bukan kemitraan aktif.

## Penempatan sesuai wilayah dan kewenangan

- Pemerintah pusat/kementerian ditindaklanjuti oleh Pengurus Pusat atau penanggung jawab yang menerima mandat organisasi.
- Pemerintah provinsi diarahkan ke lingkup provinsi dan bidang program terkait.
- Pemerintah kabupaten/kota atau dinas diarahkan ke wilayah administrasi dan kewenangan kabupaten/kota.
- Pemerintah tingkat kecamatan/desa diarahkan ke unit/wilayah organisasi terdekat yang memiliki mandat dan tidak melampaui kewenangannya.
- NGO/yayasan internasional diarahkan menurut negara, cakupan program, lokasi penerima manfaat, dan bidang pendampingan.
- Pembeli/pasar diarahkan ke Bidang Usaha berdasarkan jenis produk, kapasitas pasokan, standar mutu, ketertelusuran, dan tujuan pasar.

Penentuan penanggung jawab adalah routing internal. Itu bukan pemberian hak akses. Hak akses eksternal harus diberikan terpisah, dibatasi pada dokumen/proyek/wilayah yang disetujui, memiliki masa berlaku, dan dapat dicabut.

## Model data dan kewenangan

| Entitas | Fungsi | Bukan untuk |
|---|---|---|
| `user_accounts` | Identitas akun dan autentikasi | Menetapkan status keanggotaan |
| Partisipasi komunitas | Topik, balasan, apresiasi, laporan dan moderasi | Mencatat anggota resmi |
| `membership_interests` | Permohonan keanggotaan resmi dan proses verifikasi | Pendaftaran komunitas sederhana |
| `memberships` | Keanggotaan yang telah memenuhi prasyarat pengesahan | Menyimpan calon mitra lembaga |
| `business_partners`, `business_opportunities`, `business_agreements` | CRM mitra, peluang, kesepakatan, dan tindak lanjut | Menganggap kontak awal sebagai mitra aktif |
| `partnership_inquiries` (migrasi 0063) | Menangkap pengajuan pemerintah/NGO/yayasan/pasar, wilayah, mandat, kontak, status triase, due diligence, dan unit penanggung jawab | Memberi role atau akses portal otomatis |

Role `government_viewer`, `ngo_viewer`, atau `partner_viewer` hanya diberikan setelah identitas lembaga, pejabat/kontak, tujuan, dokumen, ruang lingkup, dan masa akses disetujui. Jangan pernah memberi role tersebut hanya dari pilihan dropdown formulir publik.

## Website sebagai pintu pengenalan internasional

Situs publik perlu menjelaskan dengan bukti yang dapat diperiksa:
- identitas, legalitas, tata kelola, struktur, wilayah kegiatan, dan kontak organisasi;
- program, kemampuan produksi, kalender panen, produk, kapasitas pasokan, serta standar mutu;
- ketertelusuran produk/lot dan dokumen pendukung yang benar-benar tersedia;
- dampak program dengan indikator, periode, metode pengukuran, dan sumber data;
- bentuk kerja sama yang terbuka, proses due diligence, dan penanggung jawab tindak lanjut.

Nama pihak yang sedang dijajaki—termasuk Care Indonesia, Rainforest Alliance, dan Cukafina yang disebut dalam arahan pemilik proyek—tidak boleh ditampilkan sebagai mitra resmi, logo mitra, atau bukti kerja sama sebelum status, izin publikasi, dan dasar tertulisnya dikonfirmasi. Catat sebagai peluang/relasi penjajakan bila memang ada bukti komunikasi yang dapat diarsipkan.

## Status implementasi pada PR ini

- Halaman `/gabung` dipisahkan dari sakelar `membershipInterest`; sakelar permohonan keanggotaan tidak boleh mematikan pendaftaran akun komunitas.
- Skema komunitas 0056 sudah mengizinkan peserta tanpa `membership_id`; aksi apresiasi dan pesan UI kini diselaraskan agar interaksi komunitas tidak memerlukan keanggotaan resmi. Identitas dan akses menu peserta juga dibatasi ke ruang komunitas.
- Halaman `/kemitraan` menjelaskan ruang kerja sama dan menuju formulir publik `/kemitraan/ajukan`. Formulir mencatat institusi, tingkat kewenangan, negara/wilayah, kontak, jenis usulan, kontribusi, dukungan yang dibutuhkan, penerima manfaat, serta persetujuan pemrosesan data. Sistem mengusulkan unit awal (Sekretariat/Organisasi/Pertanian/Pelatihan/Usaha); Sekretariat dapat memperbaiki routing.
- Migrasi `0063_institutional_partnership_intake.sql` membuat `v9.partnership_inquiries` dengan referensi `KMI-YYYY-######`, rate limit 15 menit per kombinasi lembaga/email, status triase, catatan tindak lanjut, dan audit.
- Antrean internal tersedia di `/app/kemitraan`. Sekretariat dapat melihat lintas bidang dan mengarahkan pengajuan; petugas bidang hanya melihat pengajuan pada unit kewenangannya. Status **Layak ditindaklanjuti** mewajibkan pernyataan petugas serta dasar pemeriksaan due diligence (minimal 12 karakter) yang disimpan dengan identitas dan waktu pemeriksa.
- Pengajuan yang sudah layak, memiliki dasar due diligence, dan ditugaskan ke Bidang Usaha dapat dikonversi secara atomik menjadi **prospek CRM** `v9.business_partners` berstatus `prospect`. Kegagalan audit membatalkan konversi; ini tidak mengaktifkan mitra, membuat akun, memberi role, atau membuka portal.
- Pengajuan kemitraan kini mengirim tautan verifikasi email otomatis sekali pakai selama 48 jam; sistem menyimpan hash token dan menghapusnya setelah dikonsumsi. Tautan yang dibuka tidak langsung menghabiskan token; penerima menekan tombol konfirmasi. Pengiriman ulang dibatasi dua menit dan menggantikan token sebelumnya. Verifikasi email hanya membuktikan akses ke inbox, bukan jabatan atau mandat lembaga.
- Unggah dokumen mandat belum tersedia pada formulir publik. Karena itu status Layak tetap memerlukan petugas mencatat dasar pemeriksaan mandat/identitas (misalnya surat tugas, direktori resmi, situs lembaga, atau konfirmasi melalui kanal institusi) sebelum due diligence dinyatakan lengkap.
- Pendaftaran `/gabung` membuat akun komunitas tanpa mengisi `email_verified_at` hanya berdasarkan input formulir. Akun dengan role assignment komunitas tanpa keanggotaan aktif dapat masuk menggunakan kata sandi dan hanya menerima izin `member:community`; tidak mendapat `member:self`, menu anggota resmi, atau kewenangan organisasi. Tampilan identitasnya adalah **Peserta Komunitas**.
- Bila orang yang sama kemudian mengajukan keanggotaan resmi, pengajuan yang emailnya sudah diverifikasi dapat dicocokkan ke profil orang/akun komunitas melalui email yang diverifikasi. Timestamp verifikasi diteruskan ke akun yang sama; status keanggotaan tetap mengikuti proses keputusan dan aktivasi tersendiri.
- Halaman `/keanggotaan/daftar` menggunakan formulir `JoinForm` untuk permohonan resmi dan dikendalikan oleh fitur `membershipInterest`. Halaman `/gabung` serta ajakan komunitas pada beranda tidak bergantung pada sakelar tersebut.
- Halaman privasi menjelaskan pemrosesan data pada pendaftaran komunitas, keanggotaan resmi, dan pengajuan kemitraan; kebijakan retensi data organisasi masih harus ditetapkan secara formal.
- Perubahan halaman publik atau formulir tidak boleh membuat akun pemerintah/NGO atau memberikan role eksternal secara otomatis.

PR tetap Draft sampai jalur, data, akses, pengujian, dan UAT sesuai peran diselesaikan. Tidak ada status yang boleh disebut telah aktif di produksi hanya berdasarkan Preview.
