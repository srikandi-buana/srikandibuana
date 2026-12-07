# Editor WYSIWYG (Tiptap) — Catatan Keputusan

Tanggal: 2026-11-30 · Keputusan user: **WYSIWYG penuh (Tiptap) untuk semua kolom
teks panjang + migrasi konten lama otomatis**.

## Arsitektur

| Peran | Berkas |
| --- | --- |
| Editor (client) | `src/components/rich-text-editor.tsx` |
| Perender tersanitasi | `src/components/rich-text-content.tsx` (`RichTextContent`, `RICH_TEXT_PROSE_CLASS`) |
| Sanitasi & konversi | `src/lib/rich-text.ts` (`sanitizeRichHtml`, `plainTextToRichHtml`, `toRichHtml`, `excerptFromRichHtml`) |
| Migrasi data | `db/migrations/0070_wysiwyg_richtext.sql` (`v9.richtext_from_plain`, idempoten) |

- **Format penyimpanan**: HTML ringan (Tiptap). Konten lama berupa teks biasa
  dikonversi otomatis (migrasi SQL + `toRichHtml` saat form dimuat) —
  **kompatibel dua arah**: perender mengenali teks biasa dan menampilkannya
  seperti sebelumnya (paragraf pre-wrap).
- **Dua mode editor**: (1) form — `name` + `defaultValue`, nilai HTML dikirim
  lewat input tersembunyi sehingga **semua aksi server tetap menerima FormData
  dengan nama field yang sama**; (2) terkontrol — `value` + `onChange` untuk
  editor Studio yang memakai state React.
- **Prinsip keamanan lama tetap berlaku**: tidak ada HTML mentah yang dirender.
  Satu-satunya lintasan render memakai `sanitize-html` dengan daftar izin ketat
  (`p, br, strong, em, u, s, h2–h4, ul, ol, li, blockquote, code, pre, hr, a`)
  — tanpa atribut gaya/kelas, tanpa gambar, tanpa skrip; tautan hanya
  http/https/mailto dan selalu `rel="noopener noreferrer"`.
- **Tombol toolbar selalu `type="button"`** — tidak pernah men-submit form.
  Validasi `required`/`minLength`/`maxLength` dilakukan sendiri oleh komponen
  (input tersembunyi tidak memicu validasi bawaan browser).
- **Tampilan tulis = tampilan baca**: area ketik dan perender memakai kelas
  tipografi bersama `RICH_TEXT_PROSE_CLASS`. Lembar cetak dokumen dinas memakai
  mode `flat` + CSS cetak `.doc-body .sb-rich-text` (pt/mm).

## Cakupan konversi (49 textarea → editor)

Forum (topik, balasan, edit/moderasi) · pengumuman & agenda komunitas ·
notulen (pembahasan/diskusi/penutup) & keputusan rapat · dokumen dinas ·
program, rencana kerja, tugas, kegiatan · mandat bidang · produk (deskripsi,
cerita petani, catatan pergerakan) · lot, pesanan (catatan pelanggan/internal),
mitra · pertanian (temuan, tindak lanjut, catatan panen) · keuangan (catatan
akun, catatan anggaran) · pelatihan · halaman website + revisi · Studio
(kebijakan publik: ringkasan & isi bagian; pengaturan situs: deskripsi hero,
pengantar/visi/pengantar galeri) · formulir gabung/registrasi · koreksi surat ·
status aplikasi · distribusi dokumen & field template surat.

## Pengecualian (sengaja tetap teks biasa)

- Impor massal (deskripsi rapat/dokumen dalam alur CSV) — alur teknis.
- `image_paths` (daftar path gambar), `address` (alamat pos), daftar penerima
  distribusi — data terstruktur, bukan prosa.
- Salinan pendek ≤300 karakter: bar pemberitahuan, misi (butir daftar), teks
  panel fitur, judul login (butuh baris baru manual, bukan paragraf).
- Editor sel generik `data-table.tsx` — campuran kode/teks pendek.
- `meeting.description` & kolom catatan yang ditulis lewat input teks biasa —
  perender sudah aman untuk kedua format.

## Render

- Halaman baca/detail → `RichTextContent` (aman untuk HTML maupun teks lama).
- Kartu/tabel/pencarian/email → `excerptFromRichHtml` (potongan teks polos).
- Lembar cetak surat → `SecretariatDocumentSheet` memakai `prose()`/`lines()`
  sadar-HTML.

## Verifikasi (2026-11-30)

`tsc --noEmit` ✓ · `verify-ui-consistency` 220 file ✓ ·
`test-form-interactions` 7/10 baseline (F forum kini mengetik lewat editor) ✓ ·
`test-responsive-pages` 118 rute × 3 lebar PASS ✓.

## Fitur CMS (gambar, tabel, lampiran, sumber HTML)

Toolbar editor kini setara CMS ringan (WordPress/Joomla) pada **semua** kolom RichTextEditor:

| Tombol | Fungsi |
| --- | --- |
| 🖼 **Gambar** | Sisip/atur gambar: **unggah baru** (maks 3 MB, jpg/png/webp/gif, ke `file_assets` kategori `content-image`) atau **pilih dari pustaka Berkas**; alt teks, keterangan, ukuran (kecil 33% / sedang 60% / besar 100%), posisi (kiri/tengah/kanan). Pada gambar terpilih tombol yang sama membuka **Atur gambar** (edit atribut + ganti berkas). |
| Pemotong | Sebelum unggah: bingkai tetap dengan pan + zoom — hasilnya PNG baru. |
| 📎 **Lampiran** | Sisip tautan berkas ke konten (`/api/files/{id}`); unggah baru berkas (PDF/dokumen, kategori `content-attachment`) atau pilih dari pustaka. |
| ⊞ **Tabel** | Sisip tabel 3×3 berkepala; saat kursor di dalam tabel muncul tombol tambah/hapus baris & kolom serta hapus tabel. |
| </> **Sumber HTML** | Lihat/sunting HTML mentah editor, disegarkan lewat sanitasi — untuk keperluan CMS tingkat lanjut. |

### Aturan penyimpanan & render

- `src` gambar **wajib** pola `/api/public-media/{uuid}` — rujukan lain dibuang sanitasi (mencegah hotlink/XSS). Gambar disaji
  publik lewat `src/app/api/public-media/[id]/route.ts` (khusus kategori `content-image`, cache 1 hari).
- Keterangan gambar disimpan sebagai atribut `data-caption`; saat render `sanitizeRichHtml` membungkusnya menjadi
  `<figure class="sb-fig …"><img><figcaption>…</figcaption></figure>` dengan kelas tata letak (`sb-img-*`) di figure.
- Tabel disimpan sebagai markup tabel standar (thead/tbody/tr/th/td) — aman untuk ekspor DOCX/PDF cetak.
- Lampiran = `<a href="/api/files/{id}">` — tautan relatif aman (dibuka dengan otorisasi Berkas).
- Kelas gambar diizinkan: `sb-img-left/center/right`, `sb-img-sm/md/lg`, `sb-fig` (lihat `KELAS_GAMBAR` di `src/lib/rich-text.ts`).

### Pustaka media

`listEditorMedia(kind)` (`src/app/actions/editor-media.ts`) mengembalikan 60 berkas terbaru milik pengguna
(`category='content-image'|'content-attachment'`, `scope_kind='self'`); sesuai keputusan tugas, penataan khusus
pustaka mengikuti kerja Berkas — tanpa album terpisah.

