/**
 * PUBLIC SITE NAVIGATION — model & copy carried over from the previous
 * production site (srikandibuana.vercel.app), Blueprint §10.1 mega menu.
 *
 * Shape of the old menu: every trigger opens one white panel that starts with
 * a 270px "feature" aside (brand, eyebrow, headline, link) followed by two to
 * three columns of icon + title + one-line description, and a bottom strip with
 * the tagline and a "Tutup" button. Kept as a registry so the Studio menu
 * builder and the public header read the same source — no hardcoded menus.
 *
 * Every href below resolves to a page that exists in this build; the old site's
 * policy/legal URLs live on as anchors inside the pages that own that topic.
 */

export type MenuItem = {
  label: string;
  href: string;
  desc?: string;
  /** Icon key understood by `AppIcon` in components/brand.tsx. */
  icon?: string;
  /** Small trailing arrow that signals "opens a form / another system". */
  external?: boolean;
};
export type MenuColumn = { heading: string; items: MenuItem[] };
export type MenuSection = {
  /** Trigger label and panel id suffix. */
  heading: string;
  /** Feature aside copy. */
  feature: { eyebrow: string; title: string; body: string; href: string; linkLabel: string };
  columns: MenuColumn[];
  /** Flat view used by the mobile drawer and by active-route detection. */
  items: MenuItem[];
};

const flat = (columns: MenuColumn[]) => columns.flatMap((c) => c.items);

export const MEGA_MENU: MenuSection[] = [
  {
    heading: "Organisasi",
    feature: {
      eyebrow: "KWT SRIKANDI BUANA",
      title: "Kenali lebih dekat siapa kami.",
      body: "Profil, perjalanan, dan nilai-nilai yang kami pegang teguh.",
      href: "/profil",
      linkLabel: "Lebih dekat dengan kelompok",
    },
    columns: [
      {
        heading: "Profil & arah",
        items: [
          {
            label: "Tentang Srikandi Buana",
            href: "/profil",
            desc: "Kenali siapa kami dan apa yang kami perjuangkan",
            icon: "users",
          },
          {
            label: "Sejarah & perjalanan",
            href: "/profil#sejarah",
            desc: "Sepuluh tahun tumbuh bersama",
            icon: "compass",
          },
          {
            label: "Struktur & pengurus",
            href: "/profil#struktur",
            desc: "Kenali pengurus dan bidang kerja kami",
            icon: "structure",
          },
        ],
      },
      {
        heading: "Kelembagaan & kolaborasi",
        items: [
          {
            label: "Kemitraan",
            href: "/kemitraan",
            desc: "Mari tumbuh bersama dalam kemitraan yang sehat",
            icon: "handshake",
            external: true,
          },
          {
            label: "Dokumen kelembagaan",
            href: "/dokumen",
            desc: "Dokumen resmi yang bisa Anda baca kapan saja",
            icon: "file",
          },
          {
            label: "Keanggotaan",
            href: "/profil#keanggotaan",
            desc: "Semua yang perlu Anda tahu untuk bergabung",
            icon: "idcard",
          },
          {
            label: "Pendaftaran",
            href: "/pendaftaran",
            desc: "Jalur keanggotaan resmi, komunitas, dan mitra lembaga",
            icon: "idcard",
          },
          {
            label: "Komunitas",
            href: "/komunitas",
            desc: "Ikut berdiskusi dengan pengguna terdaftar se-Indonesia",
            icon: "chat",
          },
        ],
      },
    ],
    items: [],
  },
  {
    heading: "Program",
    feature: {
      eyebrow: "SEMBILAN PRIORITAS",
      title: "Sembilan program untuk kemajuan bersama.",
      body: "Satu tujuan: organisasi kuat, keterampilan tumbuh, usaha berdaya.",
      href: "/program",
      linkLabel: "Lihat seluruh program",
    },
    columns: [
      {
        heading: "Fondasi organisasi",
        items: [
          {
            label: "Penguatan Organisasi & Kaderisasi",
            href: "/program?bidang=organisasi",
            desc: "Organisasi yang kuat dan kader yang terus tumbuh",
            icon: "users",
          },
          {
            label: "Pendampingan Budidaya Kopi & Pangan",
            href: "/program?bidang=pertanian",
            desc: "Pendampingan agar hasil kebun semakin baik",
            icon: "sprout",
          },
          {
            label: "Dokumen & arsip kelembagaan",
            href: "/dokumen",
            desc: "Dokumen dan laporan yang tertata rapi",
            icon: "archive",
          },
        ],
      },
      {
        heading: "Keterampilan & peran",
        items: [
          {
            label: "Sekolah Tani Perempuan",
            href: "/program?bidang=pelatihan",
            desc: "Belajar bertani dan berusaha dari praktisi",
            icon: "graduation",
          },
          {
            label: "Jadwal pelatihan terbuka",
            href: "/pelatihan",
            desc: "Kelas terbuka untuk seluruh anggota",
            icon: "calendar",
          },
          {
            label: "Pemetaan minat & keterampilan",
            href: "/program?bidang=organisasi",
            desc: "Mengenali minat dan bakat setiap anggota",
            icon: "target",
          },
        ],
      },
      {
        heading: "Usaha & jejaring",
        items: [
          {
            label: "Penguatan Usaha Produk Anggota",
            href: "/program?bidang=usaha",
            desc: "Dari kemasan hingga pemasaran, kami tumbuh bersama",
            icon: "store",
          },
          {
            label: "Produk anggota",
            href: "/produk",
            desc: "Hasil kebun pilihan: kopi, madu, gula aren, dan olahannya",
            icon: "bag",
          },
          {
            label: "Kemitraan",
            href: "/kemitraan",
            desc: "Menghubungkan kita dengan mitra terpercaya",
            icon: "handshake",
            external: true,
          },
        ],
      },
    ],
    items: [],
  },
  {
    heading: "Informasi",
    feature: {
      eyebrow: "RUANG INFORMASI",
      title: "Kabar terbaru dari lapangan.",
      body: "Kabar, agenda, dan cerita dari kegiatan kami — dibagikan apa adanya.",
      href: "/kabar",
      linkLabel: "Baca kabar terbaru",
    },
    columns: [
      {
        heading: "Kabar & dokumentasi",
        items: [
          {
            label: "Kegiatan",
            href: "/kegiatan",
            desc: "Jadwal kegiatan yang terbuka untuk Anda",
            icon: "calendar",
          },
          {
            label: "Kabar kelompok",
            href: "/kabar",
            desc: "Cerita terbaru dari kegiatan kami",
            icon: "news",
          },
          {
            label: "Galeri dokumentasi",
            href: "/galeri",
            desc: "Potret dari kebun dan kelas",
            icon: "gallery",
          },
        ],
      },
      {
        heading: "Bantuan & komunikasi",
        items: [
          {
            label: "Pertanyaan umum",
            href: "/faq",
            desc: "Jawaban atas pertanyaan yang sering diajukan",
            icon: "help",
          },
          {
            label: "Pusat bantuan",
            href: "/bantuan",
            desc: "Panduan singkat untuk menggunakan situs ini",
            icon: "info",
          },
          {
            label: "Hubungi pengelola",
            href: "/kontak",
            desc: "Alamat, jam layanan, dan cara menghubungi kami",
            icon: "phone",
          },
        ],
      },
    ],
    items: [],
  },
  {
    heading: "Layanan",
    feature: {
      eyebrow: "SIAP MEMBANTU",
      title: "Kenyamanan Anda prioritas kami.",
      body: "Kami menjaga data Anda dengan hati-hati dan siap membantu kapan pun dibutuhkan.",
      href: "/bantuan",
      linkLabel: "Buka pusat bantuan",
    },
    columns: [
      {
        heading: "Kebijakan situs",
        items: [
          {
            label: "Syarat & ketentuan",
            href: "/bantuan#syarat",
            desc: "Aturan penggunaan situs",
            icon: "file",
          },
          {
            label: "Kebijakan privasi",
            href: "/bantuan#privasi",
            desc: "Bagaimana kami merawat data Anda",
            icon: "shield",
          },
          {
            label: "Cookie & data perangkat",
            href: "/bantuan#penyimpanan",
            desc: "Cara kami menyimpan preferensi kunjungan Anda",
            icon: "cookie",
          },
          {
            label: "Publikasi & hak cipta",
            href: "/bantuan#publikasi",
            desc: "Hak foto dan cara meminta koreksi",
            icon: "image",
          },
        ],
      },
      {
        heading: "Hak & partisipasi",
        items: [
          {
            label: "Hak data pribadi",
            href: "/bantuan#privasi",
            desc: "Hak Anda atas data pribadi",
            icon: "shield",
          },
          {
            label: "Pedoman komunitas",
            href: "/profil#keanggotaan",
            desc: "Partisipasi yang saling menghormati",
            icon: "users",
          },
          {
            label: "Aksesibilitas",
            href: "/bantuan#aksesibilitas",
            desc: "Kemudahan mengakses untuk semua pengunjung",
            icon: "accessibility",
          },
          {
            label: "Pengaduan & koreksi",
            href: "/kontak?tujuan=informasi",
            desc: "Laporkan kendala atau ajukan koreksi",
            icon: "alert",
          },
        ],
      },
      {
        heading: "Bantuan penggunaan",
        items: [
          {
            label: "Pusat bantuan",
            href: "/bantuan",
            desc: "Semua panduan akun dan penggunaan situs",
            icon: "help",
          },
          {
            label: "Informasi pengelola",
            href: "/profil#struktur",
            desc: "Kenali tim yang mengelola situs ini",
            icon: "idcard",
          },
          {
            label: "Pasang aplikasi",
            href: "/bantuan#pasang",
            desc: "Buka lebih cepat dari layar utama",
            icon: "scan",
          },
          {
            label: "Masuk ruang kerja",
            href: "/masuk",
            desc: "Untuk pengurus, sekretariat, dan bendahara",
            icon: "login",
            external: true,
          },
          {
            label: "Peta situs",
            href: "/bantuan#peta-situs",
            desc: "Temukan seluruh halaman publik",
            icon: "globe",
          },
        ],
      },
    ],
    items: [],
  },
].map((g) => ({ ...g, items: flat(g.columns) })) as MenuSection[];

/** The tagline strip that closes every panel on the old site. */
export const MEGA_TAGLINE = "SRIKANDI BUANA · RUANG TUMBUH BERSAMA";

/** Footer link groups */
export const FOOTER_MENU = [
  {
    heading: "Organisasi",
    items: [
      { label: "Profil", href: "/profil" },
      { label: "Struktur", href: "/profil#struktur" },
      { label: "Dokumen Publik", href: "/dokumen" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    heading: "Program",
    items: [
      { label: "Program Berjalan", href: "/program" },
      { label: "Pelatihan", href: "/pelatihan" },
      { label: "Kegiatan", href: "/kegiatan" },
      { label: "Kabar", href: "/kabar" },
    ],
  },
  {
    heading: "Produk",
    items: [
      { label: "Produk", href: "/produk" },
      { label: "Pemesanan", href: "/produk/pemesanan" },
      { label: "Kemitraan", href: "/kemitraan" },
      { label: "Kontak", href: "/kontak" },
    ],
  },
  {
    heading: "Untuk Pengurus",
    items: [
      { label: "Masuk aplikasi", href: "/masuk" },
      { label: "Studio Pengelola", href: "/studio" },
      { label: "Portal Eksternal", href: "/portal" },
      { label: "Pusat Bantuan", href: "/bantuan" },
    ],
  },
];
