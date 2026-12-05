# Penyempurnaan register surat Sekretariat — 29 November 2026

## Masalah yang ditutup

1. Nomor resmi boleh kosong saat registrasi, tetapi sebelumnya tidak tersedia operasi melengkapinya. Kini surat baru/diproses dapat dikoreksi melalui modal Koreksi data.
2. Tanggal surat sebelumnya selalu tanggal hari pencatatan. Kini tanggal surat dapat dipilih; bila kosong tetap memakai hari lokal timezone organisasi. created_at tetap waktu pencatatan sistem, bukan tanggal yang disunting.
3. Register hanya berupa tabel minimum 930px. Kini layar <768px menggunakan kartu dengan aksi koreksi, mulai proses/selesai, dan naskah; desktop mempertahankan tabel.
4. Kegagalan query register/ekspedisi kini menampilkan kondisi gagal dan muat ulang, bukan crash atau daftar kosong palsu. Kegagalan perubahan status diarahkan ke pemberitahuan gagal.
5. Ditambahkan filter status dan penjelasan batas maksimum 500 data termuat. Statistik/pencarian adalah atas himpunan termuat tersebut, bukan klaim total database.

## Aturan koreksi

- Izin server: secretariat:letters:write, sama seperti registrasi dan status surat.
- Scoped identity.organizationId dari server, bukan input organisasi dari browser.
- Memvalidasi UUID, timestamp versi, tanggal kalender (termasuk tahun kabisat; minimum 1900), batas teks dan alasan 10–1000 karakter.
- Status selesai, versi lama, tenant lain dan no-op ditolak. UNIQUE organisasi/arah/nomor dari migrasi asli tetap berlaku.
- Perubahan dan audit before/after/reason dalam satu statement PostgreSQL. Audit gagal = perubahan dibatalkan.
- Referensi register, arah surat, status, waktu pencatatan dan histori naskah tidak diubah oleh koreksi.
- Naskah generator yang sudah dibuat adalah snapshot revisinya: koreksi register bukan edit otomatis naskah. Operator diminta memeriksa/merevisi naskah terpisah.
- Label PIC bukan pemberian hak akses maupun pengiriman notifikasi.
- Pending submit tersedia pada form registrasi, koreksi, dan aksi status kartu ponsel. Setelah redirect hasil tindakan, modal ditutup agar pemberitahuan hasil dapat dibaca.

## Pengujian

- `npm run test:secretariat-letters`: PASS. PGlite memakai migrasi 0005 asli dan SQL aplikasi aktual untuk registrasi tanggal pilihan/default timezone, duplicate number, transisi status, koreksi, penolakan tenant/versi/no-op/surat selesai, audit before/after dan rollback saat audit gagal. Validasi input diuji terpisah.
- `npm run test:secretariat-letters-responsive`: PASS pada 320/360/390/640/768/1024/1440 px: komponen SuratClient dan modal aktual, isi koreksi, validasi form, filter status, registrasi tanggal dan tidak ada overflow halaman; read-only tanpa tombol mutasi. Mock server action dan link, bukan E2E autentikasi/database. Memerlukan dependensi browser opsional .cache/responsive-test sesuai harness workspace.
- `npm run test:document-generator`: PASS.
- `npm run test:core-shell-contract`: PASS.
- `npm run build`: PASS, termasuk pemeriksaan TypeScript dan 134 halaman.
- Tes SQL surat ditambahkan ke quality workflow; browser harness tetap opsional lokal.

## Batas yang tetap eksplisit

Ini penyempurnaan register surat, bukan klaim seluruh area Sekretariat sempurna. Ekspedisi masih pemantauan register: status selesai bukan bukti surat dikirim/diterima. Belum ada pencatatan resi, bukti serah-terima, penerimaan elektronik, atau pengiriman email/WhatsApp otomatis pada perubahan ini. Tidak ada hard-delete histori surat atau pembukaan ulang surat selesai. Tidak ada migrasi baru maupun penulisan/deployment produksi. UAT dengan akun dan database nyata tetap diperlukan.
