# Matriks Keterterapan SPBE, SNI, dan ISO — Srikandi Buana

**Tanggal kajian:** 29 November 2026  
**Status:** matriks acuan internal; bukan sertifikat atau pernyataan kesesuaian resmi.

## 1. Aturan membaca matriks

Srikandi Buana adalah platform organisasi Kelompok Wanita Tani, bukan instansi pemerintah. Karena itu, SPBE digunakan sebagai tolok ukur tata kelola dan rekayasa layanan digital, bukan dasar untuk mengklaim aplikasi KWT sebagai Aplikasi SPBE resmi. Bila instansi pemerintah kelak mengadopsi, mengoperasikan, atau menempatkan aplikasi ini sebagai bagian layanan pemerintah, instansi tersebut harus menetapkan ruang lingkup kewajiban, arsitektur, tata kelola, keamanan, dan prosedur persetujuannya.

ISO 9001 adalah standar sistem manajemen mutu organisasi (QMS), bukan standar sertifikasi sebuah halaman web atau source code. Sertifikasi hanya dapat dinyatakan oleh lembaga sertifikasi yang berwenang setelah audit terhadap sistem manajemen dalam ruang lingkup yang disepakati.

## 2. Matriks standar dan keterterapan

| Acuan | Status/ruang lingkup yang diverifikasi | Keterterapan pada Srikandi Buana | Bukti/pekerjaan yang diperlukan |
|---|---|---|---|
| Perpres 95/2018 tentang SPBE | Berlaku; mengatur penyelenggaraan SPBE | Benchmark tata kelola, layanan, manajemen, dan akuntabilitas. Tidak otomatis menjadikan KWT sebagai instansi SPBE | Inventaris layanan, arsitektur, pemilik layanan/data, proses perubahan, risiko, operasi, keamanan, kontinuitas |
| Perpres 132/2022 tentang Arsitektur SPBE Nasional | Berlaku; mengatur arah, kerangka, referensi, domain, dan inisiatif arsitektur SPBE Nasional | Benchmark interoperabilitas dan arsitektur layanan; kewajiban formal ada pada instansi pemerintah sesuai konteksnya | Peta layanan, data, aplikasi, teknologi, integrasi, dan batas tanggung jawab |
| Permenkomdigi 6/2025 | Berlaku; standar teknis dan prosedur pembangunan/pengembangan aplikasi SPBE | Rujukan prosedur SDLC dan bukti teknis bila relevan; bukan klaim kepatuhan SPBE KWT | Dokumen kebutuhan, rancangan, keamanan, pengujian, implementasi, operasi, dan dokumen serah-terima |
| UU 27/2022 tentang Pelindungan Data Pribadi | Berlaku; berlaku pada pemrosesan data pribadi sesuai peran dan cakupan pengendali/prosesor | **Kewajiban yang relevan langsung** ketika aplikasi memproses data pribadi anggota, pengurus, pemohon, dan pengguna | Register pemrosesan, dasar pemrosesan, pemberitahuan privasi, hak subjek data, keamanan, retensi, vendor, insiden, transfer lintas negara |
| Pasal 56 UU 27/2022 | Mengatur transfer data pribadi ke luar wilayah hukum Indonesia | Relevan karena database produksi yang diperiksa berada di AWS us-east-2 (Amerika Serikat) | Penilaian tingkat perlindungan negara penerima; bila tidak terpenuhi, perlindungan memadai dan mengikat; bila dua jalur itu tidak terpenuhi, persetujuan subjek data sesuai urutan hukum |
| SNI ISO/IEC 25010:2011 | Katalog BSN yang diperiksa menampilkan status Berlaku; model mutu perangkat lunak/sistem | Acuan SNI nasional yang teridentifikasi pada katalog saat kajian | Kriteria mutu, pengukuran, dan hasil pengujian per modul; pantau pembaruan adopsi nasional |
| ISO/IEC 25010:2023 | Edisi internasional 2023; model mutu produk ICT/perangkat lunak dengan sembilan karakteristik | Benchmark internasional mutu produk terbaru yang ditemukan | Model mutu dan acceptance criteria yang dapat diukur. Jangan menyebutnya sebagai SNI 2023 tanpa bukti adopsi BSN |
| SNI ISO/IEC 27001:2022 | Katalog BSN yang diperiksa menampilkan status Berlaku | Acuan SNI untuk sistem manajemen keamanan informasi | Penilaian risiko, Statement of Applicability, kebijakan, pengelolaan aset/akses, operasi, supplier, insiden, kontinuitas, audit |
| ISO/IEC 27001:2022 | Standar internasional ISMS; edisi 2022 | Acuan sistem manajemen keamanan informasi organisasi | ISMS harus memiliki ruang lingkup, kepemimpinan, penilaian risiko, perlakuan risiko, pengukuran, audit internal, dan tinjauan manajemen |
| ISO/IEC 27002:2022 | Pedoman kontrol keamanan informasi | Rujukan pemilihan dan penerapan kontrol keamanan | Kontrol akses, kriptografi, keamanan SDLC, logging, backup, supplier, incident response |
| ISO/IEC 27701:2025 | Edisi internasional kedua, terbit Oktober 2025; sistem manajemen informasi privasi (PIMS) | Acuan pengelolaan privasi bagi pengendali/prosesor; keterterapan disesuaikan peran | Peta data pribadi, tujuan, dasar, pemroses, subpemroses, retensi, hak, transfer, dan bukti pengendalian |
| ISO 9001:2026 | Edisi keenam diterbitkan 16 September 2026 dan menggantikan edisi 2015 | Acuan QMS organisasi untuk layanan digital; tidak menyertifikasi situs atau kode secara terpisah | Konteks organisasi, kepemimpinan, sasaran mutu, risiko/peluang, kompetensi, operasi, evaluasi, audit internal, tinjauan manajemen, tindakan korektif |
| SNI ISO 9001:2015 | Katalog BSN yang diperiksa masih menampilkan status Berlaku untuk edisi nasional ini; edisi internasional ISO 9001:2015 telah digantikan oleh ISO 9001:2026 | Harus dikonfirmasi kembali kepada BSN/lembaga sertifikasi untuk penetapan jalur transisi nasional; jangan menyatakan SNI 9001:2026 sudah tersedia tanpa verifikasi | Catat keputusan resmi adopsi SNI, masa transisi, dan ruang lingkup sertifikasi organisasi |
| WCAG 2.2 AA | Rekomendasi W3C 2.2; Level AA memerlukan seluruh kriteria Level A dan AA pada halaman penuh dan variasi yang relevan | Target aksesibilitas internal yang direkomendasikan untuk seluruh website dan aplikasi | Uji otomatis dan manual, keyboard, fokus, screen reader, kontras, responsive, formulir, dan autentikasi |

## 3. Hal yang tidak boleh diklaim

Jangan menampilkan atau menerbitkan klaim berikut tanpa bukti yang memadai:
- “Bersertifikat SPBE” atau “lulus evaluasi SPBE” tanpa evaluasi formal instansi pemerintah yang berwenang.
- “Tersertifikasi ISO 9001/27001/27701” hanya karena source code atau dokumentasi telah dibuat.
- “Sesuai SNI ISO/IEC 25010:2023” bila adopsi nasional edisi tersebut belum dibuktikan pada katalog BSN.
- “100% aman”, “mutlak patuh”, atau “bebas risiko”.
- “WCAG 2.2 AA compliant” hanya berdasarkan pemindaian otomatis; kesesuaian dinilai pada halaman penuh dan seluruh variasi yang relevan.

## 4. Pemetaan kontrol ke bukti aplikasi

| Domain kontrol | Implementasi minimum | Bukti wajib |
|---|---|---|
| Tata kelola layanan | Pemilik layanan, pemilik data, mandat, katalog fitur dan SLA | Keputusan pengurus, service catalogue, RACI, review berkala |
| Arsitektur | Peta komponen, data flow, API, vendor, lingkungan | Diagram dan ADR berversi |
| Mutu perangkat lunak | Requirement, acceptance test, automated test, defect management | PR, CI exact-head, UAT, defect register, metrik |
| Keamanan | Least privilege, auth/session, RBAC, RLS, secrets, dependency review | Threat model, test negatif, audit, vulnerability register |
| Privasi | Data minimization, purpose, retention, subject rights, vendor/transfer | ROPA/register data, privacy notice, consent record bila relevan, DPA, transfer assessment |
| Data dan transaksi | Validasi, integritas, idempotency, concurrency, audit | Constraint/trigger, integration tests, reconciliation report |
| Dokumen dan berkas | MIME/signature, tenant scope, delivery authorization, link expiry/revocation | Bukti upload/list/download/share dan akses negatif |
| Operasi | Health/readiness, log, monitoring, incident, rollback | Runbook, insiden, release ledger, post-release smoke test |
| Kontinuitas | Backup, restore, RTO/RPO, failover | Jadwal dan bukti restore berkala |
| Aksesibilitas | WCAG 2.2 AA target | Audit manual dan otomatis, daftar temuan dan remediasi |
| Peningkatan berkelanjutan | Internal audit, review, tindakan korektif | Audit plan, notulen tinjauan, corrective-action register |

## 5. Kewajiban hukum yang perlu ditangani lebih dulu

1. Tetapkan peran organisasi sebagai pengendali data pribadi dan peran vendor sebagai prosesor/subprosesor berdasarkan kontrak dan fakta pemrosesan.
2. Inventaris kategori data, tujuan, dasar pemrosesan, sistem, lokasi, akses, penerima, retensi, dan penghapusan.
3. Selesaikan penilaian transfer lintas negara untuk database produksi AS berdasarkan urutan Pasal 56 UU 27/2022.
4. Tetapkan kanal resmi permintaan subjek data, pengaduan, dan pelaporan insiden yang benar-benar aktif.
5. Tetapkan jadwal retensi per kategori data dan mekanisme legal hold/penghapusan.
6. Review kontrak pemrosesan data, lokasi data, subprosesor, notifikasi insiden, pengembalian/penghapusan data, dan dukungan audit dari penyedia.

## 6. Referensi resmi

- Perpres 95/2018: https://peraturan.bpk.go.id/Details/96913/perpres-no-95-tahun-2018
- Perpres 132/2022: https://peraturan.bpk.go.id/Details/233483/perpres-no-132-tahun-2022
- Permenkomdigi 6/2025: https://peraturan.bpk.go.id/Details/317343/permenkomdigi-no-6-tahun-2025
- UU 27/2022: https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf
- ISO 9001:2026: https://www.iso.org/standard/9001
- ISO/IEC 27001:2022: https://www.iso.org/standard/27001
- ISO/IEC 27701:2025: https://www.iso.org/standard/27701
- ISO/IEC 25010:2023: https://www.iso.org/standard/78176.html
- BSN SNI ISO/IEC 25010:2011: https://pesta.bsn.go.id/produk/detail/14116-sniisoiec250102011
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

**Catatan:** katalog dan status standar dapat berubah. Sebelum pengadaan sertifikasi atau penetapan kontrak, verifikasi ulang pada BSN, ISO, dan lembaga sertifikasi yang relevan.
