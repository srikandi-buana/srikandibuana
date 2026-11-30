# Branding kop surat undangan

Template undangan `TPL-UND` sekarang memiliki kop berlogo resmi `/brand/mark.png`, judul Kelompok Wanita Tani / Srikandi Buana, tagline *Perempuan tani. Penggerak kemandirian.*, dan garis hijau–emas. Berlaku pada render dokumen yang memakai `SecretariatDocumentSheet`, termasuk cetak/PDF dan surat rutin. Kewenangan Ketua/Sekretaris, nomor surat, isi, penerima, dan QR pengesahan tidak berubah.

Alamat tetap berasal dari snapshot organisasi di revisi dokumen. Tidak menambah telepon, email contoh, legalitas atau alamat dari blueprint. Branding hanya dipasang jika nama pendek/legal snapshot cocok dengan Srikandi Buana, bukan dipaksakan pada tenant lain atau data tanpa identitas.

Perubahan ini adalah presentasi; tidak menulis ulang revisi, isi sumber atau audit dokumen. QR tetap terikat hash revisi sumber, bukan menjamin kesamaan piksel PDF yang dicetak ulang. Template lain mempertahankan kop yang ada. Tidak memerlukan migrasi atau penulisan produksi.

Verifikasi lokal: production build/typecheck; test generator; browser 320/768/1200 px, logo benar-benar dimuat, tagline, snapshot tenant lain tanpa branding, QR tetap terbaca, cetak undangan contoh satu halaman A4, dan laporan panjang tidak terpotong. Fixture cetak berlabel contoh/tidak berlaku, bukan surat organisasi yang disahkan. Belum deploy produksi atau UAT printer fisik.
