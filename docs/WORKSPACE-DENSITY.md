# Kepadatan tampilan per aplikasi

## Lingkup yang diimplementasikan

Studio → Design & Theme sekarang menyediakan pilihan **Standar**, **Ringkas**, dan **Lega** untuk Beranda/layanan bersama, Pengurus, Sekretariat, Keuangan, empat bidang, Anggota, POS, Berkas, dan Studio. Ini pengaturan organisasi untuk tabel `.sb-table` dan kontrol `.sb-input`/`.sb-btn`, bukan editor layout bebas atau pengaturan individual pengguna. Halaman dengan komponen khusus tidak dipaksakan berubah.

- Tidak memerlukan tabel atau migrasi baru: disimpan pada `v9.system_settings`, key `workspace_density`, visibility `internal`.
- Hanya `platform_admin`/`organization_admin` dapat menyimpan; organisasi/aktor berasal dari identitas server, bukan input klien.
- Update disertai audit `workspace_density.settings.updated` dalam satu SQL statement. Kegagalan audit membatalkan perubahan.
- Revision di JSON memakai optimistic compare-and-swap, termasuk perlombaan saat membuat konfigurasi pertama. Form usang tidak menimpa versi terbaru. Pesan meminta muat ulang; input tidak dihapus ketika penyimpanan gagal.
- Semua pilihan divalidasi server dengan allowlist; data bukan CSS/HTML bebas. Nilai lama/tidak dikenal memakai default aman.
- Pembacaan pengaturan dibatasi `organization_id` dan visibility internal; tidak ada cache global/shared lintas organisasi. Tidak diekspos ke halaman publik.
- Layout autentikasi `/app` dan `/studio` mengirim konfigurasi ke boundary rute klien. Navigasi di dalam boundary memilih konfigurasi aplikasi tujuan, bukan setting aplikasi sebelumnya.
- Ringkas mengurangi padding tabel/kontrol standar tanpa mengecilkan font. Pada layar kecil atau pointer coarse, target kontrol minimal 44px; Lega minimal 48px. Ini tidak menyertifikasi seluruh kontrol custom di seluruh aplikasi memenuhi WCAG.
- CSS hanya berlaku pada media screen. Metrik surat, PDF dan print tidak diubah. Pratinjau bersarang memiliki variabel sendiri sehingga tidak tercampur dengan konfigurasi Studio.
- Tombol Atur semua ke standar hanya mengubah formulir; harus disimpan secara eksplisit. Pratinjau lokal tidak melakukan mutasi.
- Jika pembacaan gagal: workspace memakai standar sementara, editor menampilkan gangguan dan menonaktifkan penyimpanan. Fallback bukan bukti pengaturan tersimpan.

## Batas akses dan verifikasi

Tidak ada kredensial, environment, data remote, akun atau Production yang diubah untuk pekerjaan ini. Implementasi memakai tabel/izin yang sudah ada, tetapi **persistensi pada deployment belum dibuktikan dengan akun nyata**. Jika role runtime/RLS target menolak akses system_settings/audit_events, editor melaporkan kegagalan; tidak ada eskalasi hak atau fallback ke database lain.

Fitur ini tidak memperbaiki migrasi tertunda 0044–0049, login deployment, Gmail nyata, scheduler email atau builder lain. Indikator coming-soon density dilepas hanya untuk lingkup ini; indikator fitur lain dipertahankan.

## Bukti pengujian

- `npm run test:workspace-density`: PGlite menjalankan SQL server action sebenarnya: create/update/reset, konflik versi/initial insert usang, validasi, pembatasan admin, identitas organisasi tidak dapat dipalsukan, audit rollback, dan gangguan DB. Routing/normalisasi diuji langsung. Boundary autentikasi/Next dimock; bukan pengujian Neon RLS nyata.
- `npm run test:workspace-density-responsive`: Chromium menjalankan komponen editor/boundary sebenarnya dengan action dan router dimock. Lebar 320/390/768/1200, preview berbeda padding, target sentuh mobile, tanpa overflow, save/reset eksplisit, revisi, rute aplikasi dan editor unavailable; padding tabel print sama untuk semua density.
- Kedua suite dimasukkan ke quality gate. Tes browser memerlukan dependency harness terisolasi dan build CSS sebagaimana suite responsive lain.

Untuk UAT ketika akses operasional tersedia: simpan oleh admin organisasi A, navigasi antar aplikasi, refresh/login ulang, pastikan organisasi B tidak terpengaruh, uji dua tab stale, dan cetak surat sebelum/sesudah. Jangan mengklaim hasil UAT ini sebelum dijalankan.
