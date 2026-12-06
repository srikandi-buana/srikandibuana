# Audit global ketersediaan dan fungsi Srikandi Buana

## Kesimpulan

**Belum semua fitur tersedia, dan belum ada bukti bahwa seluruh sistem berfungsi end-to-end pada deployment.** Banyak fungsi bisnis sudah memiliki implementasi server, migrasi, audit, dan regresi lokal yang lulus. Namun, login Preview sebelumnya gagal; status READY/Vercel checks tidak membuktikan alur terautentikasi berjalan. Masih ada fitur yang secara eksplisit dikunci sebagai coming soon.

Ini audit implementasi dan pengujian lokal plus pemeriksaan metadata PR, bukan sertifikasi keamanan, audit kepatuhan standar, pentest, pemeriksaan seluruh data produksi, atau authenticated production UAT.

## Ruang lingkup dan revisi

- Branch: `arena/63969216-srikandi-buana`; PR #95 menuju `rehab/sop-spbe-sni-iso-2026-11-29`.
- Putaran awal pengujian: `8f63a6c1c19459204fb4930051d9b5985d8e57ba`.
- Ditemukan dua commit remote yang lebih baru pada branch yang sama: `e19c23a` (konteks RLS login) dan `155e8ca` (konteks RLS pembacaan/pencabutan sesi). Checkout bersih disinkronkan fast-forward ke `155e8ca80e13cc6d4aa1f00a98a30a32d6719ded`, tanpa mengganti branch.
- Pada head terbaru, typecheck, build, member onboarding dan member email dijalankan ulang dan lulus. Hasil suite lainnya di bawah berasal dari putaran awal; bukan klaim bahwa seluruh suite telah diulang pada head terbaru.
- Audit ini tidak menulis database, menjalankan migrasi remote, mengubah environment, mengirim email nyata, mempromosikan deployment atau mengubah Production.

## Matriks fungsi

| Area | Bukti implementasi / lokal | Yang belum dibuktikan atau belum lengkap |
|---|---|---|
| Website publik, profil dan formulir | Halaman, pengaturan publik, kontrak konten/SEO, profil dan formulir responsif tersedia | Persistensi pengajuan pada target Neon, publikasi data nyata dan alur lintas peran belum diuji penuh di deployment |
| Login, sesi dan akses | Autentikasi server, hash password, rate limit, pemeriksaan peran; commit terbaru menambah konteks RLS login/sesi | Login Preview dilaporkan gagal; diagnosis terakhir menemukan koneksi valid tetapi tabel autentikasi tidak ada di database tujuan. Keberhasilan login setelah perbaikan remote belum diverifikasi |
| Pendaftaran dan aktivasi anggota | Undangan hash-only 48 jam/sekali pakai, Gmail SMTP, kata sandi mandiri, manual fallback eksplisit; uji PGlite dan boundary lulus | Migrasi/grants target, akun UAT, Inbox Gmail nyata, aktivasi sampai login belum lulus UAT deployment |
| Portal/profil anggota | Dashboard, profil pribadi/publik, tugas, agenda dan tautan layanan; browser responsive lulus | Semua halaman memerlukan identitas/database yang benar; belum dibuktikan dengan sesi pengguna nyata di target |
| Sekretariat | Register, koreksi, status, rapat/notulen/presensi, generator/revisi/distribusi tersedia | Satu tes browser koreksi surat gagal; pengiriman surat ke penerima tidak otomatis dibuktikan oleh pencatatan distribusi |
| Cetak, kop dan QR | Logo/kop undangan, enam template, QR revision-bound, kebijakan Ketua/Sekretaris, PDF dan uji scan QR lulus | Bukan TTE tersertifikasi, bukan bukti PDF identik atau surat diterima; printer fisik belum diuji |
| Tugas/notifikasi | Inbox penugasan dengan scope penerima dan status baca, SQL/audit lulus | Bukan sistem notifikasi universal semua kegiatan; perubahan lintas modul tidak otomatis seluruhnya punya event email |
| Email aktivitas | Outbox tugas/status/agenda/pengingat, retry/lease, dedupe, preferensi dan template bermerek tersedia; SMTP dimock | Gmail/Outlook nyata belum diuji; cron tidak berjalan di Preview; konfigurasi server/origin/secret dan migrasi target harus valid |
| Email Studio | Policy organisasi, jam WIB, template, pratinjau, email uji ke admin sendiri, filter antrean/retry teraudit | Bukan editor bebas HTML; template aktivasi memakai branding default terpisah; interval cron dan kredensial dikelola deployment, bukan di form |
| Keuangan | COA/jurnal, kontrol periode, laporan/buku besar dan kontrol integritas tersedia; beberapa uji SQL lokal lulus | Rekonsiliasi bank, sub-ledger invoice/umur tagihan, penutupan tahunan formal, anggaran/program/sumber dana, refund dan otomatisasi POS belum lengkap; bukan audit saldo produksi |
| Bidang organisasi/pertanian/pelatihan/usaha | Server action/domain data dan sejumlah regresi tersedia; pengaturan nama/mandat bidang ada | Belum UAT CRUD lengkap setiap peran/modul di deployment; Form Builder, relasi dokumen bidang, anggaran/realisasi formal belum tersedia |
| Usaha/POS | Operasional katalog/pesanan/pembayaran/stok dan bukti pembayaran memiliki jalur implementasi | Posting POS otomatis ke buku besar belum tersedia; invoice/refund dan rekonsiliasi belum lengkap; belum uji pembayaran/stok nyata end-to-end |
| Cloudinary/arsip | Integrasi server dan kontrak layanan file tersedia | Upload/download/share dengan otorisasi, kegagalan provider dan metadata pada target belum diuji ulang dalam audit ini |
| Studio umum | Pengaturan website, tema, registry aplikasi dan kontrol tertentu tersimpan | CMS/revisi halaman, cloning/template aplikasi, Form Builder generik, layout widget, Workflow Builder, editor tata kelola, toggle submodul, approval/rollback rilis dan density belum lengkap |
| Portal eksternal | Navigasi/indikator pembatas tersedia | Registry grant dataset dan akses penerima eksternal belum diimplementasikan sebagai layanan lengkap |

## Temuan berprioritas

### P0 — akses target belum lolos acceptance

Login Preview perlu diverifikasi hingga sesi terbentuk, halaman terlindungi bisa dibuka dan logout mencabut sesi. Diagnosis terakhir melalui prebuild membuktikan format URL/pepper dan koneksi berhasil, tetapi metadata tabel `v9` yang dibutuhkan tidak ditemukan. Screenshot SQL pengguna juga memperlihatkan tabel akun/rate-limit/sesi tidak ditemukan pada `srikandi_v12_migration_qa`. Status database lain dan hasil setelah update konfigurasi/perbaikan autentikasi remote belum diverifikasi ulang dalam audit ini.

Jangan menyimpulkan data seluruh branch Neon kosong hanya dari satu database. Jangan mengganti ke Production sebagai jalan pintas. Commit RLS terbaru adalah perubahan kode, bukan bukti bahwa target database sudah benar atau login berhasil.

### P1 — hambatan kualitas sebelum rilis

1. **Tes browser koreksi surat gagal pada putaran audit.** `scripts/test-secretariat-letters-responsive.mjs:55`: `form.checkValidity()` menghasilkan false; 320px lulus lalu iterasi berikutnya gagal. Belum diisolasi apakah regresi formulir, fixture atau sinkronisasi browser. Tidak disimpulkan otomatis sebagai bug responsif 360px, tetapi suite ini belum hijau dan perlu ditriase.
2. **Quality gate tidak mencakup PR ini.** `.github/workflows/v9-quality.yml` hanya memfilter beberapa nama branch lama, bukan source `arena/...` maupun base `rehab/sop-spbe-sni-iso-2026-11-29`. `gh pr checks 95` saat audit hanya menampilkan Vercel Preview Comments dan Vercel deployment sukses. Ini bukan bukti seluruh tes GitHub Actions dijalankan.
3. **Migrasi 0044–0049 belum dibuktikan terpasang pada target.** Onboarding/email/QR/notifikasi memerlukan tabel dan grants yang sesuai. Build tidak melakukan migrasi.
4. **Runtime role/RLS lintas modul belum UAT.** Login/sesi mendapatkan perbaikan konteks RLS pada dua commit terbaru. Konsistensi konteks dan kebijakan untuk seluruh mutasi/tenant perlu dibuktikan dengan role runtime asli; tes PGlite/mock tidak menggantikan pengujian tersebut. Ini risiko yang perlu diverifikasi, bukan klaim kebocoran yang sudah terbukti.

### P1 — kapasitas email dan integrasi

- Jadwal bawaan yang diterima Hobby: harian pukul 08.00 WIB (`0 1 * * *`), maksimal 5 pesan per invocation. Kapasitas cron bawaan hanya 5 pesan/hari, bukan notifikasi instan atau kapasitas produksi besar.
- Vercel cron tidak berjalan pada Preview. Pengingat/jam pilihan baru efektif jika worker dipanggil pada frekuensi yang sesuai. Pada jadwal harian, reminder jam setelah 08.00 dapat terlewat pada hari yang dimaksud; retry 15 menit tidak berarti scheduler harian akan memanggil worker dalam 15 menit.
- Penjadwalan lebih sering memerlukan scheduler eksternal yang disetujui atau paket yang mendukung. Worker dan quota Gmail perlu dituning berdasarkan volume.
- Acceptance SMTP tidak membuktikan Inbox. Retry setelah hasil ambigu dapat duplikat. Pengetesan Gmail nyata, Spam, kuota, pembatalan/opt-out dan kebijakan akun masih diperlukan.

### P2 — fitur eksplisit belum tersedia

Daftar coming-soon di atas harus menjadi backlog terukur. Menghapus badge atau membuat tombol bisa diklik tidak membuat layanan selesai. Tidak ada dasar memberikan persentase selesai global tanpa daftar acceptance criteria dan bobot tiap fitur.

## Hasil pengujian yang dijalankan

Putaran awal: **21 perintah pemeriksaan — 20 lulus, 1 gagal**.

| Pemeriksaan | Hasil |
|---|---|
| typecheck; build | PASS |
| organization-reporting; core-shell-contract | PASS |
| member-onboarding; member-email; activity-email | PASS |
| notifications; studio-controls; operational-controls; service-actions | PASS |
| secretariat-letters; document-endorsements; document-generator | PASS |
| member-experience-responsive; email-studio-responsive | PASS |
| document-endorsement-layout; document-layout | PASS |
| studio-responsive; workspace-responsive | PASS |
| secretariat-letters-responsive | FAIL — validitas form koreksi, baris 55 |

Pada `155e8ca`: typecheck, build, member-onboarding, member-email diulang: PASS. Belum ada tes end-to-end autentikasi RLS head terbaru ke database remote.

Log rinci sementara: `.cache/global-audit/` (cache lokal, bukan artefak rilis/persistensi). Contract checks membuktikan kontrak sumber tertentu, tidak setara menjalankan seluruh CRUD. Tes browser boundary mock tidak membuktikan server/provider nyata. PGlite SQL tidak otomatis membuktikan grants, RLS, transaksi jaringan dan konfigurasi Neon target.

## Urutan penyelesaian yang disarankan

1. Identifikasi dan kunci branch + database UAT yang benar; periksa metadata, role runtime, skema dan grants secara baca-saja.
2. Setelah target dan izin disetujui, terapkan hanya migrasi yang belum ada melalui prosedur migrasi; jangan membuat schema pada database yang belum dikonfirmasi.
3. Buktikan login → akses sesuai role → refresh sesi → logout; uji peran/organisasi lain, sesi kedaluwarsa dan penolakan akses. Jangan meminta password pengguna di chat.
4. Perbaiki/isolasi kegagalan form koreksi; aktifkan quality gate pada PR/base branch ini dan jalankan suite exact-head.
5. UAT alur prioritas: pengajuan → persetujuan → undangan Gmail → aktivasi → login anggota; surat → revisi → pengesahan → scan QR → cetak; tugas → email → status; agenda → undangan → pembatalan.
6. Tentukan kapasitas/scheduler email dan lakukan email nyata ke akun uji yang disetujui; cek opt-out, failure/retry, quota dan duplikasi.
7. UAT keuangan/POS/stok/file dengan data uji, bukti audit, dua peran dan dua organisasi. Jangan mencoba transaksi fiktif pada Production.
8. Pisahkan rilis fitur yang sudah lolos acceptance dari backlog coming-soon; pertahankan pembatas untuk fitur belum selesai. Production hanya setelah gerbang release, rollback dan persetujuan terpenuhi.

## Keputusan audit

**Status: siap untuk remediasi dan UAT terarah; belum layak dinyatakan seluruhnya tersedia/berfungsi atau siap promosi produksi menyeluruh.** Keberhasilan rendering produksi sebelumnya hanya pemeriksaan halaman masuk, bukan bukti akun berhasil login atau seluruh modul bekerja.

## Pembaruan remediasi setelah audit

Bagian ini memperbarui temuan historis di atas; jangan membaca kesimpulan tabel hilang sebagai kondisi deployment terbaru.

- Deployment `dpl_6onFxKXwu6LVGut5YQpmnCQkbruG` (`155e8ca`, Preview, READY) diperiksa ulang melalui build diagnostic. **Semua enam tabel dan seluruh kolom autentikasi yang diperiksa ditemukan**, dengan RLS aktif. Ini menggantikan bukti lama missingTables, bukan bukti authenticated login. Siapa/apa yang mengubah skema atau target di antara deployment tidak ditentukan dalam audit ini.
- Hak UPDATE tingkat tabel pada `sessions` bernilai false. Ini tidak membuktikan logout rusak karena grant tingkat kolom dapat berlaku; diagnostik diperluas untuk memeriksa `revoked_at` secara khusus, tanpa menambahkan grant atau menjalankan mutasi.
- Diagnostik sekarang juga memeriksa keberadaan delapan tabel fitur 0044–0049 secara baca-saja. Keberadaan tabel bukan bukti seluruh kolom, trigger, checksum migrasi dan policy sudah sesuai.
- Penyebab tes formulir: shared Modal memakai timer fokus 30 ms. Timer dapat mengambil fokus ketika input lain sudah diisi, menyebabkan isi textarea kosong. Fokus awal kini sinkron sesudah commit, callback close disimpan stabil, fokus pemicu dipulihkan saat ditutup. Tidak ada validasi field yang dilemahkan. Tes regresi memeriksa isi dan fokus textarea setelah melewati jendela timer lama. Tes surat lulus berulang pada 320/360/390/640/768/1024/1440px.
- Workflow quality gate diperluas untuk push `arena/**`, `rehab/**` serta PR menuju `rehab/**` dan `main`. Ditambahkan tes boundary autentikasi/sesi, keamanan diagnostik dan tujuh suite browser/layout. Dependensi browser diisolasi di cache, versi dipatok dan tidak masuk runtime aplikasi.
- Ditambah tes fungsi autentikasi/sesi asli dengan boundary Next/SQL/password dimock: validasi input, lockout, akun tak dikenal/nonaktif, password salah, penugasan kosong, kegagalan sesi, cookie secure/HttpOnly, token SQL hash-only, konteks sesi, kedaluwarsa, logout dan kegagalan DB. Ini bukan pengujian policy RLS Neon nyata.
- Setelah perubahan modal, seluruh 19 suite `test:*` yang sudah ada, build dan typecheck dijalankan ulang: **PASS**. Kedua suite baru juga PASS. Tidak ada email nyata atau migrasi remote dijalankan dalam remediasi ini.

**Status yang tetap terbuka:** authenticated UAT Preview, kelengkapan skema/grants/policy fitur pada target, pengujian Gmail nyata, kapasitas/scheduler email dan backlog coming-soon. Perbaikan ini tidak menyelesaikan semua fitur yang belum diimplementasikan dalam matriks di atas.

## Penyelesaian tambahan tanpa akses database remote

Density per aplikasi kini diimplementasikan untuk tabel/kontrol standar pada workspace autentikasi dan Studio. Pengaturan organization-scoped memakai system_settings yang sudah ada, tiga preset, admin-only, revision guard dan audit atomik. Pratinjau, reset eksplisit, fallback/error state, target sentuh mobile dan isolasi print diuji. Lihat `docs/WORKSPACE-DENSITY.md`. Dengan demikian density tidak lagi termasuk backlog implementasi dalam matriks historis di atas; persistensi pada target/akun nyata tetap belum UAT.

Regresi lokal setelah penambahan ini: seluruh 23 script `test:*` pada package.json, typecheck, build, tes keamanan/atomicity migrasi terpisah dan diff whitespace check lulus. Tidak ada remote SQL/migrasi/email/Production yang dijalankan untuk perubahan density. Keberhasilan lokal tidak menyelesaikan blocker migrasi fitur lain atau memastikan Neon RLS target menerima setting tersebut.

## Penyelesaian tambahan: metadata riwayat konfigurasi

Studio Rilis & Riwayat kini membaca metadata audit enam jenis konfigurasi dengan filter tanggal WIB/jenis dan keyset pagination 25 catatan. Loader admin-only, organization-scoped dan allowlist action/entity; tidak membaca snapshot/rahasia. Tautan proyek Vercel dikoreksi. Ini bukan release approval, live deployment status atau rollback; indikator pengunci fitur tersebut tetap ada. Lihat `docs/STUDIO-CONFIGURATION-HISTORY.md`.

Seluruh 25 script test package, typecheck, build dan tes migrasi terpisah lulus lokal setelah perubahan ini. Tidak ada remote SQL/migrasi/Production yang dijalankan. Persistensi density dan pembacaan audit dengan role runtime target tetap memerlukan UAT, bukan disimpulkan dari suite lokal.

## Penyelesaian tambahan: ekspor metadata konfigurasi

Riwayat konfigurasi kini menyediakan CSV read-only, admin-only, organization-scoped, maksimum 31 hari/500 catatan. Endpoint memeriksa role sendiri, memakai allowlist/query metadata yang sama, menolak hasil berlebih tanpa CSV parsial, serta mengirim attachment UTF-8 BOM/no-store/nosniff. Tidak membaca snapshot/rahasia dan menetralkan formula spreadsheet. Tidak mengklaim audit unduhan/pemulihan atau release approval.

Pengujian handler/query PGlite dan browser mencakup batas 500/501, validasi/range/cursor/duplikat parameter, header dan BOM, isolasi akses, empty/error/503, form required dan unduhan boundary mock pada 320/390/768/1200px. Semua 25 suite test package, typecheck/build dan tes migrasi terpisah lulus lokal. Tidak ada remote SQL, email, credential atau Production yang diubah. UAT sesi deployment dan spreadsheet desktop belum dilakukan.

## Penyempurnaan UX unduhan CSV

Ekspor riwayat kini memiliki proses unduhan di halaman, status pending, pembatalan di browser dan retry tanpa menghapus filter. Error server/network/session/non-CSV ditampilkan sebagai pesan lokal yang tidak memuat body error mentah; tidak berpindah ke JSON jika JS aktif. Hasil lama yang dibatalkan tidak menimpa retry; URL Blob dibersihkan. Native GET tetap menjadi fallback tanpa JS. Sukses bukan klaim file pasti tersimpan di disk.

Suite browser yang diperluas lulus untuk 422/503/403, jaringan/redirect/HTML/kosong/oversize, validasi tanggal lokal, cancel/retry, filename aman dan Object URL cleanup. Seluruh 25 suite package, typecheck, build, tes migrasi terpisah serta diff check lulus lokal setelah perubahan. Tidak mengubah endpoint/grants/RLS/Production dan bukan pengganti authenticated UAT.

## Penyelesaian tambahan: composer widget Beranda

Studio Dashboard kini menyimpan urutan enam widget Beranda terpasang dan satu/dua kolom desktop, dengan preview, reset eksplisit, admin-only, CAS revision dan audit atomik di system_settings. Beranda menyusun node server menurut urutan DOM dan tetap mempertahankan guard izin/domain yang lama; null widget tidak membuat slot kosong. Tidak ada widget bebas, layout per peran atau pengubahan dashboard domain lain. Metadata audit Layout Beranda juga masuk ke allowlist riwayat/CSV.

Seluruh 27 suite test package, typecheck/build, tes migrasi terpisah dan diff check lulus lokal. Browser 320/390/768/1200 memverifikasi urutan/kolom/null widgets, reset/save dan unavailable. Tidak ada remote SQL/migrasi/credential/Production yang diubah. Persistensi dan akses beberapa peran pada deployment tetap belum UAT. Lihat `docs/LAUNCHER-WIDGET-LAYOUT.md` untuk lingkup dan batas.

## Proteksi konflik penyimpanan Design Theme

Editor tema kini membawa versi `updated_at` UTC dengan presisi enam digit mikrodetik, dibaca bersama nilai tema dalam satu query. Save membandingkan versi di SQL `ON CONFLICT` untuk organisasi sesi: tab lama, dua penyimpanan awal dan versi dari baris terhapus ditolak tanpa overwrite/audit palsu. Versi baru meningkat setidaknya satu mikrodetik, tanpa migrasi. Kegagalan audit tetap membatalkan perubahan tema dalam satu statement atomik. Pesan konflik meminta muat ulang dan tidak menyatakan perubahan tersimpan; versi hasil sukses dipakai untuk save berikutnya.

Tes baru `npm run test:design-theme-save` menjalankan action dan loader asli dengan SQL PGlite: role/tenant, input versi, round-trip mikrodetik, stale create/update/deleted row, no cache invalidation saat konflik, serta rollback audit. Terintegrasi CI. Seluruh 28 suite package, typecheck, build dan tes keselamatan migrasi terpisah lulus lokal; setelah penguatan versi monoton, suite tema dan typecheck dijalankan ulang. Belum ada uji dua sesi terautentikasi pada deployment. Tidak meminta kredensial, tidak menjalankan migrasi remote, tidak mengubah Production.

## Pendaftaran tiga jalur terpisah (Keanggotaan · Komunitas · Mitra)

Satu mekanisme pendaftaran tidak dipaksakan kepada semua pihak. Jalur 1 Keanggotaan Resmi tetap memakai alur formal yang ada (verifikasi identitas, persetujuan, pengesahan sesuai kewenangan yang berlaku; `v9.membership_interests`). Jalur 2 Komunitas & Partisipasi dibuat sederhana tanpa pengesahan (`v9.community_interests`, `KMT-YYYY-######`) dan secara eksplisit tidak menjadikan peserta anggota resmi. Jalur 3 Mitra & Pemangku Kepentingan mencatat bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen pada kolom terpisah (`v9.stakeholder_interests`, `MIT-YYYY-######`) untuk NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga, dan pihak pendukung.

Migrasi `0063_registration_pathways` menambah dua tabel + sequence + CHECK + grant `v9_app`. Server actions publik memakai honeypot, persetujuan wajib, batas ukuran, rate-limit advisory 15 menit, dan audit `community_interest.submitted`/`stakeholder_interest.submitted` tanpa aktor. Sisi publik dirapikan menjadi **satu Popup Pendaftaran** (pemilih jalur + ketiga formulir dalam satu dialog `Modal`; halaman `/pendaftaran` ramping tanpa form bertebaran; rute lama dialihkan permanen ke `/pendaftaran`), papan sekretariat `/app/sekretariat/pendaftaran`, menu publik "Pendaftaran", dan pintu `/gabung` mengarahkan calon ke jalur yang sesuai. Kontrak dijaga `scripts/verify-registration-pathways-contract.mjs`. Detail: `docs/REGISTRATION-PATHWAYS.md`.

**Formulir berjenjang (MSG-69)** — pendaftaran dirombak menjadi tahapan: (1) daftar + **persetujuan S&K wajib** (`setuju_syarat`, halaman `/syarat`), (2) **verifikasi email otomatis** (48 jam, sekali pakai, hash disimpan; migrasi `0064_community_staged_verification` menambah `email_token_hash`/`email_token_expires_at`/`email_verified_at` ke `v9.community_interests`), (3) **otomatis masuk komunitas** setelah verifikasi, (4) baru tersedia **pilihan lanjutan** Ajukan Keanggotaan Resmi atau Daftar Mitra & Pemangku Kepentingan (`/pendaftaran?langkah=…`). Istilah jalur hanya untuk sistem — tidak dipajang sebagai label di UI publik; papan sekretariat menampilkan status verifikasi email peserta komunitas. Gagal SMTP tidak menghapus pencatatan (verifikasi manual oleh petugas).

**Digabungkan di `/gabung` (permintaan lanjutan)** — "daftar" kini **satu formulir/Alur** di halaman `/gabung`: data + kata sandi + S&K → pencatatan komunitas + email verifikasi otomatis + pembuatan akun (langsung aktif, sesi masuk) dalam satu pengiriman (`GabungForm` → `submitGabungGabungan`, memanggil `submitCommunityInterest` + `submitRegistration`). Halaman `/pendaftaran` berubah peran menjadi pintu **langkah lanjutan** (Keanggotaan Resmi / Mitra). Data akun, komunitas, keanggotaan, dan mitra tetap terpisah di sistem.

**Sakelar di split page (koreksi permintaan lanjutan)** — switch Daftar | Masuk **hanya** ada di kartu split page `/masuk` (`DaftarMasukCard` memakai `LoginForm`/`GabungForm`), bukan popup atau halaman tambahan; `/gabung` cukup mengarahkan ke `/masuk?mode=daftar`. `register-form.tsx` (usang) dihapus.

**Upgrade tidak memaksa (permintaan lanjutan)** — setelah terverifikasi & masuk komunitas, tombol langkah lanjutan **tidak lagi didorong** di layar hasil daftar/verifikasi-email (cukup penunjuk halus ke Akun & profil). Opsi **Ajukan Keanggotaan Resmi / Daftar Mitra** kini berupa kartu **"Langkah lanjutan"** di **Akun & profil** (`/app/profil`) yang tampil kapan pun siap (saat keanggotaan belum tercatat), menggantikan Notice "Hubungi Sekretariat".

**Istilah resmi "Kontributor" (permintaan lanjutan)** — pendaftar tingkat pertama disebut **Kontributor** (bukan "komunitas") di seluruh copy UI, email verifikasi, S&K, papan sekretariat, dan kartu profil; nada copy dibuat profesional (tanpa bahasa promosi). Nama mekanisme sistem (`v9.community_interests`, `KMT-`, enum 6 minat partisipasi) tidak berubah.
