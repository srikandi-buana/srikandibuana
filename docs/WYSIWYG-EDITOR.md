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
