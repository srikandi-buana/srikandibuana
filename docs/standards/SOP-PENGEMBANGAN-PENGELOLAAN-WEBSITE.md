# SOP Pengembangan dan Pengelolaan Website Srikandi Buana

| Kendali dokumen | Nilai |
|---|---|
| ID | SB-TI-SOP-001 |
| Versi | 0.1 — rancangan untuk ditinjau |
| Tanggal penyusunan | 29 November 2026 |
| Pemilik proses | Pengurus Srikandi Buana |
| Pengelola teknis | Pengelola aplikasi yang ditunjuk |
| Status | **RANCANGAN — belum berlaku sebelum disahkan Pengurus** |
| Dokumen terkait | Matriks Keterterapan Standar; Register Audit dan Rehabilitasi; kebijakan keamanan, privasi, publikasi, dan retensi |

## 1. Tujuan

Menetapkan tata cara yang dapat diulang, dapat ditelusuri, aman, dan terukur untuk merencanakan, membangun, menguji, merilis, mengoperasikan, memelihara, dan memperbaiki website serta aplikasi Srikandi Buana. SOP ini mengarahkan sistem menuju praktik tata kelola SPBE, model mutu perangkat lunak SNI/ISO, sistem manajemen mutu ISO 9001, sistem manajemen keamanan informasi ISO/IEC 27001, dan manajemen privasi ISO/IEC 27701 sesuai ruang lingkup yang benar.

SOP ini bukan pernyataan bahwa organisasi atau aplikasinya telah memperoleh sertifikasi, audit independen, atau status patuh penuh.

## 2. Ruang lingkup

Berlaku untuk:
- website publik, halaman kebijakan, formulir publik, dan metadata mesin pencari;
- ruang kerja Pengurus, Sekretariat, Keuangan, Bidang, Anggota, POS, Studio, dan portal eksternal;
- API, autentikasi, sesi, RBAC, basis data, migrasi, integrasi email, penyimpanan berkas, analitik, ekspor, dan layanan pihak ketiga;
- seluruh lingkungan development, QA/Preview, staging bila digunakan, dan Production;
- pengembangan baru, perubahan, koreksi, pemeliharaan, insiden, dan penghentian fitur.

SOP ini mengikat secara internal setelah disahkan oleh Pengurus. Penerapan sebagai kewajiban SPBE instansi pemerintah memerlukan penetapan ruang lingkup dan kewenangan dari instansi pemerintah terkait.

## 3. Prinsip wajib

1. **Satu sumber kebenaran:** kebutuhan organisasi yang disahkan menjadi dasar; data operasional harus berasal dari penyimpanan bersama yang berwenang, bukan contoh UI, konstanta, atau localStorage sebagai sumber resmi.
2. **Secure by design:** otorisasi, pemisahan organisasi, privasi, validasi, pencatatan audit, dan pemulihan dirancang sejak awal.
3. **Server authoritative:** keputusan akses dan perubahan data ditentukan server dan basis data; menyembunyikan tombol di UI bukan kontrol keamanan.
4. **Dapat dibuktikan:** setiap rilis memiliki tiket, persetujuan, hasil CI, bukti QA/UAT, catatan migrasi, dan hasil pemeriksaan pascarilis.
5. **Tidak mengarang kebijakan:** bila kebijakan organisasi belum disahkan, fitur diberi status belum ditetapkan atau belum tersedia; sistem tidak membuat iuran, kuorum, hak, masa retensi, atau ambang persetujuan sendiri.
6. **Minim akses:** akun, proses, dan penyedia hanya memperoleh akses yang diperlukan.
7. **Tidak menguji pada data produksi:** pengujian menggunakan data sintetis/tersanitasi di database QA yang terisolasi.
8. **Pemulihan lebih penting daripada klaim:** backup harus diuji pulih; snapshot yang belum pernah diuji restore bukan bukti kesiapan pemulihan.

## 4. Peran dan tanggung jawab

| Peran | Tanggung jawab |
|---|---|
| Pemilik layanan / Pengurus | Menetapkan tujuan, prioritas, kebijakan, pemilik data, risiko yang diterima, dan persetujuan rilis |
| Pemilik proses/modul | Menetapkan aturan bisnis, data yang sah, alur kerja, dan kriteria penerimaan modul |
| Pengelola teknis | Arsitektur, source code, akses teknis, integrasi, migrasi, deployment, monitoring, dan rollback |
| QA/UAT | Menyusun skenario, menguji fungsi dan hak akses, mencatat bukti, serta menyatakan lulus/gagal |
| Penanggung jawab privasi/keamanan | Menilai pemrosesan data, insiden, kontrol akses, vendor, transfer lintas negara, dan risiko keamanan |
| Pengguna/pengurus | Menguji proses nyata, melaporkan kesalahan, menjaga akun, dan tidak membagikan kredensial |

Satu orang boleh merangkap peran pada organisasi kecil, tetapi persetujuan perubahan berisiko tinggi harus memiliki pemeriksaan kedua yang terdokumentasi. Nama pemegang peran dicatat pada register penugasan yang disahkan; dokumen ini tidak menetapkan nama seseorang.

## 5. Siklus pengembangan dan gerbang mutu

### Gate 0 — Permintaan dan kebutuhan

Setiap perubahan harus memiliki:
- nomor tiket, pemohon, pemilik proses, alasan, manfaat, ruang lingkup, dan tingkat urgensi;
- kebutuhan fungsional/nonfungsional dan skenario penerimaan;
- klasifikasi data dan pengguna/role yang terdampak;
- dampak pada API, skema, migrasi, integrasi, privasi, aksesibilitas, biaya, serta operasi;
- keputusan: diterima, ditunda, ditolak, atau memerlukan kajian.

### Gate 1 — Analisis dan rancangan

Sebelum coding, dokumentasikan alur proses, state/status, sumber data, pemilik data, matriks role × tindakan × scope, aturan validasi, jejak audit, error/empty/loading state, dan rancangan rollback. Perubahan arsitektur, skema, autentikasi, tenant isolation, keuangan, atau publikasi data wajib memiliki Architecture Decision Record atau catatan keputusan setara.

### Gate 2 — Implementasi

- Gunakan branch kerja; jangan mengedit langsung branch rilis atau Production.
- Semua perubahan melalui pull request dengan ringkasan, risiko, bukti pengujian, dan daftar file.
- Perubahan auth, RBAC, RLS, transaksi keuangan, file access, dan tenant scope memerlukan review kedua.
- Validasi dilakukan di server; query harus membawa batas organisasi/unit/self yang berasal dari identitas sesi.
- Operasi keuangan dan stok harus atomik, terlindungi dari retry ganda, dan memiliki aturan koreksi/pembalikan.
- Kredensial disimpan sebagai secret environment; tidak boleh masuk source, log, screenshot, atau dokumen QA.
- Migrasi bersifat append-only, bernomor unik, checksum, aman diulang atau memiliki preflight yang eksplisit, dan tidak melakukan penghapusan data tanpa persetujuan tertulis.

### Gate 3 — CI dan QA teknis

Minimal wajib:
- clean install dari lockfile;
- lint/static analysis bila tersedia, TypeScript/typecheck, build produksi;
- unit, contract, integration, dan regression tests untuk area yang berubah;
- pemindaian dependency dan secret;
- tes otorisasi positif serta negatif untuk setiap role/scope yang relevan;
- tes request bersamaan, retry/idempotency, validasi input, dan audit trail;
- pemeriksaan responsivitas, keyboard, screen reader label, kontras, fokus, dan formulir;
- uji error 4xx/5xx, timeout, layanan pihak ketiga gagal, serta data kosong;
- bukti hasil CI harus berasal dari exact commit yang akan dirilis.

Untuk fitur yang menyimpan data, uji CRUD harus membuktikan data tetap ada setelah refresh, logout/login, dan diakses dari sesi yang berwenang lainnya. Demo lokal tidak dihitung sebagai persistensi produksi.

### Gate 4 — UAT dan persetujuan

UAT dilakukan pada Preview/QA yang terhubung ke database QA khusus. Pengujian harus memakai persona yang sah untuk Ketua/Admin, Sekretariat, Bendahara, Koordinator/Staf, Anggota, dan pihak eksternal bila sudah diaktifkan. Catat langkah, hasil yang diharapkan, hasil aktual, bukti, defect, penguji, tanggal, dan persetujuan pemilik proses.

UAT wajib mencakup alur ujung-ke-ujung, bukan hanya membuka halaman: buat → simpan → buka ulang → ubah → validasi → tinjau → setujui/tolak → ekspor/cetak/arsip sesuai kewenangan. Untuk surat, generator, berkas, keuangan, dan inventaris, verifikasi metadata, relasi, status, nomor, audit, dan konsistensi saldo/stok.

### Gate 5 — Rilis Production

Rilis hanya boleh dilakukan setelah:
- PR disetujui dan seluruh pemeriksaan wajib lulus pada exact commit;
- UAT dan persetujuan pemilik proses tercatat;
- backup/snapshot sebelum migrasi diverifikasi dan prosedur restore tersedia;
- migration plan, preflight, urutan deploy, durasi/lock risk, dan rollback/forward-fix disetujui;
- environment Production telah diperiksa tanpa menampilkan secret;
- tidak ada blocker keamanan P0/P1 atau defect data kritis yang belum diterima secara tertulis;
- pengelola teknis dan pemilik layanan menyetujui jendela rilis.

Preview tidak otomatis menjadi Production. Dilarang melakukan perubahan skema, role, RLS, secret, domain, atau deployment Production sebagai bagian dari QA tanpa persetujuan perubahan Production tersendiri.

### Gate 6 — Verifikasi pascarilis

Lakukan smoke test pada domain kanonis: halaman publik, login/logout, health/readiness, alur inti, penyimpanan, file upload/download, pencatatan audit, dan akses negatif. Pantau error, latensi, anomali data, dan kegagalan integrasi. Simpan versi rilis, commit, deployment ID, migrasi, penguji, dan hasil.

### Gate 7 — Pemeliharaan dan perbaikan

Semua defect dicatat, diprioritaskan, dianalisis akar masalahnya, diperbaiki, diuji regresi, dan ditutup dengan bukti. Perubahan rutin tetap mengikuti gerbang yang relevan. Audit internal berkala harus memeriksa efektivitas kontrol, bukan sekadar keberadaan dokumen.

## 6. Klasifikasi dan perlindungan data

Gunakan klasifikasi berikut sampai kebijakan resmi disahkan:
- **Publik:** informasi yang telah disetujui untuk dipublikasikan.
- **Internal:** administrasi dan operasi organisasi yang hanya boleh dilihat pengguna internal berwenang.
- **Rahasia:** data anggota, kontak, dokumen internal, data keuangan individual, dan data yang dapat menimbulkan kerugian bila dibuka.
- **Sangat terbatas:** kredensial, token, rahasia integrasi, data kasus sensitif, serta data khusus yang aksesnya perlu dibatasi lebih ketat.

Kumpulkan data secukupnya, tetapkan tujuan dan dasar pemrosesan, berikan informasi privasi, rekam persetujuan bila relevan, tetapkan masa retensi dan proses penghapusan, serta sediakan mekanisme permintaan subjek data. Transfer ke luar Indonesia memerlukan penilaian dan bukti pemenuhan Pasal 56 UU 27/2022. Perjanjian pemrosesan data, lokasi pemrosesan, subprosesor, dan prosedur insiden penyedia harus disimpan.

## 7. Keamanan, akses, dan audit trail

- Sesi opaque dan cookie aman; kredensial disimpan dengan hash password yang kuat; login memiliki rate limit dan pesan gagal yang tidak membocorkan keberadaan akun.
- RBAC/ABAC ditegakkan pada setiap API, server action, query, file delivery, ekspor, laporan, dan operasi latar belakang.
- Tenant context harus berasal dari sesi server dan terikat pada satu transaksi; jangan memakai session-level SET yang dapat bocor antarpeminta.
- Runtime database role harus non-superuser, non-BYPASSRLS, bukan pemilik tabel tenant, dan tanpa privilege DDL/policy yang tidak diperlukan.
- RLS diuji dengan fixture minimal dua organisasi, termasuk SELECT/INSERT/UPDATE/DELETE, export, download, share, trigger, dan side effect.
- Audit trail mencatat aktor, waktu, tindakan, objek, hasil, dan korelasi; jangan merekam password, token, atau payload pribadi yang tidak diperlukan.
- Berkas harus divalidasi MIME/signature/ukuran, metadata disimpan pada database, akses melalui backend, dan tautan berbagi dapat kedaluwarsa serta dicabut.

## 8. Ketersediaan, backup, dan pemulihan

Tetapkan RTO dan RPO melalui analisis dampak bisnis dan persetujuan Pengurus. Jadwalkan backup sesuai tingkat kritikal, enkripsi, akses terbatas, retensi, dan pemisahan lingkungan. Uji restore ke branch/lingkungan terisolasi secara berkala; catat durasi, konsistensi, data yang hilang, dan tindakan koreksi. Simpan runbook kegagalan database, Vercel, email, dan penyimpanan file. Jangan menganggap snapshot sebagai cadangan yang berhasil sebelum uji restore.

## 9. Aksesibilitas dan mutu pengalaman

Target internal adalah WCAG 2.2 Level AA untuk seluruh halaman dan variasi responsive yang berada dalam kendali organisasi. Uji keyboard, fokus tidak tertutup, label dan pesan validasi, struktur heading, kontras, zoom, ukuran target, dan autentikasi yang tidak bergantung pada tes kognitif yang tidak perlu. Formulir harus menggunakan tinggi kontrol yang wajar, textarea tidak boleh berubah menjadi oval, label tidak boleh tertutup, dan pesan error harus menjelaskan cara memperbaiki data.

## 10. Insiden dan pelanggaran data

Setiap dugaan akses tidak sah, pengungkapan data, kehilangan data, atau perubahan tidak sah segera dicatat. Pengelola teknis melakukan containment dan preservasi bukti; penanggung jawab privasi/keamanan menilai dampak dan kewajiban notifikasi; Pengurus menentukan komunikasi kepada pihak terdampak dan pemangku kepentingan. Tenggat notifikasi mengikuti ketentuan hukum yang berlaku. Jangan menghapus log atau bukti untuk menutupi insiden.

## 11. Rekaman wajib

Simpan secara terkendali: kebutuhan/tiket, keputusan arsitektur, threat/privacy assessment, matriks akses, review PR, hasil CI, bukti UAT, persetujuan rilis, inventory aset dan vendor, register data dan retensi, migration ledger, backup/restore test, incident log, defect/corrective action, serta hasil audit internal.

## 12. Pengendalian versi dan pengesahan

SOP ini baru efektif setelah Pengurus menetapkan pemilik proses, penanggung jawab teknis, klasifikasi data, masa retensi, RTO/RPO, mekanisme pengaduan, dan pejabat pemberi persetujuan. Setiap perubahan versi wajib memiliki alasan, peninjau, tanggal berlaku, serta riwayat perubahan. Salinan lama ditandai tidak berlaku, tetapi tetap disimpan sebagai rekaman.

---
**Pernyataan status:** dokumen ini adalah rancangan operasional. Status “sesuai”, “lulus audit”, “tersertifikasi”, atau klaim kesesuaian penuh hanya boleh diberikan setelah bukti, penilaian independen yang diperlukan, dan persetujuan pihak berwenang tersedia.
