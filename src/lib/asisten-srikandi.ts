/**
 * Asisten Srikandi Buana — penjawab otomatis di dalam modul Pesan.
 *
 * Mesin pengetahuan LOKAL dan deterministik: pencocokan kata kunci berbobot
 * di atas basis pengetahuan fitur website. TANPA layanan pihak ketiga, TANPA
 * API berbayar, TANPA permintaan jaringan — sepenuhnya berjalan di server
 * aplikasi ini. Setiap jawaban hanya merujuk fitur yang benar-benar ada.
 */

export const NAMA_ASISTEN = "Asisten Srikandi Buana";
export const EMAIL_ASISTEN = "asisten@srikandibuana.internal";

type Entri = {
  /** Frasa kunci (sudah huruf kecil) + bobot kecocokan. */
  kata: [string, number][];
  jawab: string;
};

function norm(teks: string): string {
  return teks
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sapaan pembuka otomatis untuk pengguna baru (dikirim sekali di percakapan asisten). */
export function sapaanPertama(): string {
  return (
    "Halo! 👋 Perkenalkan, saya Asisten Srikandi Buana — teman bantu Anda memahami seluruh " +
    "fitur website ini, mulai dari profil, agenda kegiatan, dokumen, komunitas, hingga " +
    "pengaturan pesan.\n\nSilakan ajukan pertanyaan apa saja, misalnya \"cara mengubah profil\" " +
    "atau \"cara kirim catatan suara\". Ketik \"bantuan\" untuk melihat daftar topik yang saya kuasai."
  );
}

/** Deretan saran pertanyaan cepat (tombol di kolom pesan). */
export function saranPertanyaan(): string[] {
  return [
    "Apa saja fiturnya?",
    "Cara mengubah profil",
    "Cara ikut kegiatan",
    "Cara kirim catatan suara",
    "Notifikasi & Web Push",
    "Lupa kata sandi",
    "Hubungi sekretariat",
  ];
}

const MENU_BANTUAN =
  "Berikut topik yang bisa saya bantu:\n" +
  "• Profil & akun (ubah profil, masuk, lupa kata sandi)\n" +
  "• Direktori anggota & kontak\n" +
  "• Komunitas, kabar, dan forum\n" +
  "• Agenda kegiatan & tugas\n" +
  "• Dokumen, berkas, dan formulir\n" +
  "• Produk & pemesanan\n" +
  "• Modul Pesan (reaksi, sematan, teruskan, arsip, catatan suara)\n" +
  "• Notifikasi & Web Push\n" +
  "• Pengaturan & privasi\n\n" +
  "Tulis pertanyaan dengan kata kunci, misalnya \"cara mengubah profil\".";

const BASIS: Entri[] = [
  {
    kata: [["bantuan", 6], ["menu", 4], ["topik", 4], ["bisa apa", 5], ["fitur apa", 5], ["daftar fitur", 5]],
    jawab: MENU_BANTUAN,
  },
  {
    kata: [
      ["ubah profil", 8], ["ganti profil", 8], ["edit profil", 8], ["sunting profil", 8],
      ["profil", 4], ["foto profil", 6], ["ganti nama", 6], ["ganti foto", 6], ["data diri", 5],
    ],
    jawab:
      "Cara mengubah profil:\n" +
      "1. Buka menu Profil (ikon orang) → Profil Saya.\n" +
      "2. Perbarui nama, foto, atau kontak Anda.\n" +
      "3. Simpan — perubahan langsung dipakai di seluruh website.\n\n" +
      "Profil anggota lain dapat dilihat lewat menu Anggota → Direktori.",
  },
  {
    kata: [
      ["lupa kata sandi", 9], ["lupa sandi", 8], ["lupa password", 8], ["reset kata sandi", 8],
      ["ganti kata sandi", 7], ["kata sandi", 5], ["masuk akun", 5], ["tidak bisa masuk", 6],
    ],
    jawab:
      "Seputar akun & kata sandi:\n" +
      "• Masuk: halaman Masuk dengan email terdaftar.\n" +
      "• Lupa kata sandi: gunakan tautan \"Lupa kata sandi\" di halaman masuk — tautan pemulihan dikirim ke email Anda.\n" +
      "• Keluar dari akun: menu akun → Keluar.\n" +
      "• Kata sandi baru sebaiknya diganti berkala lewat Pengaturan.",
  },
  {
    kata: [
      ["daftar akun", 6], ["pengguna baru", 5], ["aktivasi", 6], ["gabung", 5], ["registrasi", 6],
      ["mendaftar", 6], ["pendaftaran anggota", 6],
    ],
    jawab:
      "Untuk pengguna baru:\n" +
      "1. Buka halaman Gabung dan isi formulir pendaftaran.\n" +
      "2. Periksa email untuk langkah aktivasi akun.\n" +
      "3. Setelah aktif, masuk dan lengkapi profil Anda.\n\n" +
      "Bila email aktivasi belum tiba, periksa folder sampah atau hubungi sekretariat.",
  },
  {
    kata: [
      ["direktori", 7], ["cari anggota", 7], ["daftar anggota", 6], ["kontak anggota", 6],
      ["nomor anggota", 5], ["anggota lain", 4],
    ],
    jawab:
      "Direktori Anggota berisi daftar anggota lengkap dengan pencarian dan filter.\n" +
      "Buka menu Anggota → Direktori, lalu ketik nama untuk mencari.\n\n" +
      "Catatan: kontak pribadi hanya ditampilkan kepada pemilik akun atau sekretariat sesuai kewenangan.",
  },
  {
    kata: [
      ["komunitas", 6], ["feed", 4], ["kabar teman", 5], ["ikuti", 4], ["forum", 6],
      ["diskusi", 5], ["topik", 3], ["tulis topik", 5],
    ],
    jawab:
      "Komunitas memuat kabar terbaru (feed), daftar anggota, dan forum diskusi.\n" +
      "• Ikuti anggota lain agar kabar mereka muncul di feed Anda.\n" +
      "• Buat diskusi lewat tombol Tulis di halaman Forum.\n" +
      "• Anggota komunitas otomatis mendapat grup percakapan di modul Pesan.",
  },
  {
    kata: [
      ["kegiatan", 7], ["agenda", 7], ["jadwal", 6], ["acara", 6], ["event", 4],
      ["agenda saya", 6], ["ikut kegiatan", 7], ["daftar kegiatan", 6],
    ],
    jawab:
      "Agenda kegiatan tersedia di menu Agenda; jadwal pribadi ada di Agenda Saya.\n" +
      "Buka detail kegiatan untuk melihat waktu, tempat, dan cara ikut serta.\n" +
      "Kegiatan terbuka untuk umum juga ditampilkan pada halaman kegiatan situs publik.",
  },
  {
    kata: [["tugas", 6], ["penugasan", 6], ["tenggat", 5], ["deadline", 4], ["pekerjaan", 4]],
    jawab:
      "Daftar tugas ada di menu Tugas — lengkap dengan status, penanggung jawab, dan tenggat waktu.\n" +
      "Gunakan filter status untuk memantau yang sedang berjalan atau sudah selesai.",
  },
  {
    kata: [["kontribusi", 6], ["partisipasi", 5], ["riwayat kegiatan", 5]],
    jawab:
      "Halaman Kontribusi merangkum partisipasi Anda pada program dan kegiatan organisasi " +
      "— berguna sebagai catatan riwayat dan bahan laporan.",
  },
  {
    kata: [
      ["dokumen", 7], ["berkas", 7], ["unggah", 6], ["upload", 4], ["bagikan berkas", 6],
      ["folder", 5], ["pratinjau", 5], ["unduh", 5], ["simpan berkas", 5],
    ],
    jawab:
      "Berkas & dokumen dikelola di menu Dokumen dan Berkas:\n" +
      "• Buat folder, unggah berkas, dan bagikan ke anggota lain.\n" +
      "• Pratinjau langsung di peramban; unduh bila diperlukan.\n" +
      "• Dokumen publik tersedia pula di halaman Dokumen situs.",
  },
  {
    kata: [
      ["formulir", 7], ["isian", 5], ["verifikasi", 5], ["tanda tangan", 6],
      ["lampiran formulir", 5], ["ekspor", 5], ["laporan", 5],
    ],
    jawab:
      "Formulir tersedia per bidang kerja (menu Bidang).\n" +
      "1. Buka bidang lalu bagian formulir yang dimaksud.\n" +
      "2. Isi data, unggah lampiran bila diminta, lalu bubuhkan tanda tangan.\n" +
      "3. Kirim untuk diverifikasi; statusnya dapat dipantau di halaman yang sama.\n\n" +
      "Data formulir dapat diekspor untuk keperluan laporan dan arsip.",
  },
  {
    kata: [["produk", 6], ["lot", 4], ["qr", 4], ["pesan produk", 5], ["pemesanan", 6], ["katalog", 5]],
    jawab:
      "Katalog produk tersedia di menu Produk (dan halaman publik).\n" +
      "Buka detail produk untuk keterangan lengkap; setiap produk memiliki kode QR " +
      "sebagai identitasnya. Pemesanan dilakukan lewat tombol Pemesanan pada halaman produk.",
  },
  {
    kata: [
      ["kirim pesan", 7], ["chat", 5], ["pesan pribadi", 6], ["grup", 4], ["dm", 4],
      ["modul pesan", 6], ["balas pesan", 5],
    ],
    jawab:
      "Modul Pesan mendukung percakapan pribadi dan grup:\n" +
      "• Kirim teks, gambar, dokumen, dan catatan suara.\n" +
      "• Balas kutipan, beri reaksi emoji, sematkan pesan penting, teruskan, dan arsipkan percakapan.\n" +
      "• Grup komunitas otomatis tersedia bagi anggota komunitas.\n" +
      "• Status online tampil nyata lewat koneksi langsung ke server.",
  },
  {
    kata: [
      ["catatan suara", 8], ["voice note", 6], ["pesan suara", 7], ["rekam suara", 7],
      ["rekam", 5], ["mikrofon", 6], ["audio", 4],
    ],
    jawab:
      "Cara mengirim catatan suara:\n" +
      "1. Buka percakapan lalu tekan tombol mikrofon di kolom tulis pesan.\n" +
      "2. Rekam suara Anda — tersedia pratinjau sebelum dikirim.\n" +
      "3. Kirim; pesan suara tampil dengan pemutar (putar/jeda) di percakapan.",
  },
  {
    kata: [
      ["reaksi", 7], ["emoji", 6], ["sematkan", 7], ["pin pesan", 7], ["sematan", 6],
      ["teruskan", 7], ["forward", 4], ["arsipkan", 7], ["arsip", 5],
    ],
    jawab:
      "Aksi pada pesan:\n" +
      "• Reaksi: arahkan kursor ke pesan lalu pilih emoji (👍 ❤️ 😂 😮 😢 🙏).\n" +
      "• Sematkan: pesan penting tampil di baris sematan pada puncak percakapan.\n" +
      "• Teruskan: pilih percakapan tujuan — jejak pengirim asli tetap tersimpan.\n" +
      "• Arsipkan: rapikan kotak masuk lewat tab Arsip; batalkan kapan saja.",
  },
  {
    kata: [
      ["web push", 8], ["notifikasi push", 8], ["push notification", 6], ["notifikasi", 6],
      ["pemberitahuan", 5], ["pemberitahuan pesan", 5], ["notifikasi pesan", 5],
    ],
    jawab:
      "Mengatur notifikasi:\n" +
      "1. Buka Pengaturan → Pengaturan Pesan → Notifikasi.\n" +
      "2. Aktifkan Web Push agar pesan baru tetap masuk walau tab tertutup " +
      "(peramban akan meminta izin notifikasi).\n" +
      "3. Atur jenis notifikasi (pesan pribadi/grup) dan pratinjau isi pesan.\n\n" +
      "Anda dapat menonaktifkannya kapan saja dari halaman yang sama.",
  },
  {
    kata: [["online", 5], ["status online", 6], ["terakhir dilihat", 6], ["mengetik", 5], ["sedang aktif", 4]],
    jawab:
      "Status online memakai koneksi langsung yang terus-menerus ke server (bukan pembaruan berkala), " +
      "sehingga tanda \"online\" dan \"sedang mengetik\" muncul nyata pada percakapan.",
  },
  {
    kata: [["privasi", 6], ["keamanan", 5], ["blokir", 5], ["siapa saja yang bisa", 4]],
    jawab:
      "Privasi & keamanan:\n" +
      "• Isi percakapan hanya dapat dibaca oleh pesertanya.\n" +
      "• Kontak pribadi hanya terlihat bagi pemilik akun atau sekretariat.\n" +
      "• Percakapan dapat diarsipkan; izin pesan baru diatur lewat Pengaturan Pesan.",
  },
  {
    kata: [["pengaturan", 6], ["preferensi", 5], ["setelan", 5], ["preferensi email", 5]],
    jawab:
      "Pengaturan pribadi ada di menu Pengaturan — termasuk Pengaturan Pesan (notifikasi, Web Push, " +
      "izin pesan baru) dan Preferensi Email untuk kabar langganan. Profil dapat disunting lewat menu Profil.",
  },
  {
    kata: [["sekretariat", 7], ["hubungi", 5], ["kontak", 5], ["bantuan manusia", 6], ["admin", 4], ["pengurus", 5]],
    jawab:
      "Untuk bantuan langsung, hubungi sekretariat organisasi lewat halaman Kontak pada situs, " +
      "atau sampaikan lewat forum komunitas. Saya siap membantu pertanyaan seputar fitur website kapan saja.",
  },
  {
    kata: [["studio", 5], ["kelola website", 6], ["kelola situs", 5], ["modul", 4], ["tema", 4]],
    jawab:
      "Pengelola organisasi memiliki Studio untuk mengelola website, modul, tema, data, dan surel — " +
      "sesuai kewenangan masing-masing. Anggota biasa tidak melihat menu ini.",
  },
  {
    kata: [["kabar", 5], ["berita", 5], ["galeri", 5], ["program", 4], ["pelatihan", 5], ["kemitraan", 4]],
    jawab:
      "Informasi publik:\n" +
      "• Kabar — berita terbaru organisasi.\n" +
      "• Galeri — dokumentasi kegiatan.\n" +
      "• Program — program kerja yang berjalan.\n" +
      "• Pelatihan & Kemitraan — jadwal pelatihan dan mitra.\n" +
      "Semua dapat diakses dari menu utama situs.",
  },
];

/** Tanggapan untuk pertanyaan bebas — deterministik, tanpa API berbayar. */
export function jawabAsisten(pertanyaan: string): string {
  const t = norm(pertanyaan);
  if (!t) return MENU_BANTUAN;

  // Sapaan.
  if (/^(halo|hai|hi|hello|pagi|siang|sore|malam|assalamualaikum|salam|permisi)\b/.test(t)) {
    return (
      "Halo! Senang menyapa Anda. 😊 Saya Asisten Srikandi Buana — tanyakan apa saja " +
      "seputar fitur website ini, atau ketik \"bantuan\" untuk melihat daftar topik."
    );
  }
  // Terima kasih.
  if (/\b(terima kasih|makasih|thanks|terimakasih)\b/.test(t)) {
    return "Dengan senang hati! Ada lagi yang bisa saya bantu seputar fitur website?";
  }
  // Salam penutup.
  if (/\b(dadah|sampai jumpa|selamat tinggal|bye)\b/.test(t)) {
    return "Sampai jumpa! Silakan kembali kapan saja bila butuh bantuan. 👋";
  }

  let terbaik: Entri | null = null;
  let skorTerbaik = 0;
  for (const entri of BASIS) {
    let skor = 0;
    for (const [frasa, bobot] of entri.kata) {
      if (t.includes(frasa)) skor += bobot;
    }
    if (skor > skorTerbaik) {
      skorTerbaik = skor;
      terbaik = entri;
    }
  }

  if (terbaik && skorTerbaik >= 4) return terbaik.jawab;

  return (
    "Maaf, saya belum mengenali pertanyaan itu. Saya bisa membantu seputar fitur website " +
    "Srikandi Buana — misalnya profil & akun, direktori anggota, komunitas & forum, agenda " +
    "kegiatan, tugas, dokumen & formulir, produk, notifikasi, dan modul pesan.\n\n" +
    "Coba tulis kata kunci seperti \"cara mengubah profil\" atau \"notifikasi push\", " +
    "atau ketik \"bantuan\" untuk daftar topik."
  );
}
