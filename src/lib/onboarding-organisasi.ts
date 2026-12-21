// Onboarding mandiri organisasi baru (langkah 53) — bagian MURNI (tanpa I/O).
// Dipakai aksi server, halaman publik, konsol Studio, dan uji otomatis.

export const CONSENT_VERSION_ONBOARDING = "onboarding-organisasi-2026-11";

export const REGEX_SLUG_ORGANISASI = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface IsiPengajuanOrganisasi {
  legalName: string;
  shortName: string;
  slug: string;
  address: string;
  adminNama: string;
  adminEmail: string;
  adminTelepon: string;
  kataSandi: string;
  kataSandiUlang: string;
  setuju: boolean;
}

/** Normalisasi nama menjadi slug: huruf kecil, alfanumerik dan tanda hubung. */
export function slugifyOrganisasi(nama: string): string {
  return nama
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

/** Validasi formulir pengajuan. Mengembalikan daftar pesan kesalahan (kosong = lolos). */
export function validasiPengajuanOrganisasi(isi: IsiPengajuanOrganisasi): string[] {
  const kesalahan: string[] = [];
  const legal = isi.legalName.trim();
  const singkat = isi.shortName.trim();
  const slug = isi.slug.trim();
  const alamat = isi.address.trim();
  const nama = isi.adminNama.trim().replace(/\s+/g, " ");
  const email = isi.adminEmail.trim().toLowerCase();
  const telepon = isi.adminTelepon.trim();

  if (legal.length < 3 || legal.length > 200) {
    kesalahan.push("Nama legal organisasi harus 3–200 karakter.");
  }
  if (singkat.length < 2 || singkat.length > 80) {
    kesalahan.push("Nama singkat organisasi harus 2–80 karakter.");
  }
  if (slug.length < 3 || slug.length > 60 || !REGEX_SLUG_ORGANISASI.test(slug)) {
    kesalahan.push("Tautan organisasi (slug) harus 3–60 karakter huruf kecil, angka, dan tanda hubung.");
  }
  if (alamat.length > 300) {
    kesalahan.push("Alamat maksimal 300 karakter.");
  }
  if (nama.length < 3 || nama.length > 160) {
    kesalahan.push("Nama administrator harus 3–160 karakter.");
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) {
    kesalahan.push("Alamat email administrator tidak valid.");
  }
  if (telepon.length > 0 && (telepon.length < 8 || telepon.length > 32)) {
    kesalahan.push("Nomor telepon harus 8–32 karakter bila diisi.");
  }
  if (isi.kataSandi.length < 12 || isi.kataSandi.length > 256) {
    kesalahan.push("Kata sandi minimal 12 karakter.");
  }
  if (isi.kataSandi !== isi.kataSandiUlang) {
    kesalahan.push("Ulangi kata sandi harus sama persis.");
  }
  if (!isi.setuju) {
    kesalahan.push("Persetujuan pemrosesan data wajib dicentang.");
  }
  return kesalahan;
}

export interface RencanaUnit {
  unitKey: string;
  nama: string;
  tipe: "executive" | "secretariat" | "finance" | "field";
  urut: number;
}

export interface RencanaBidang {
  fieldKey: string;
  nama: string;
  singkat: string;
  route: string;
  mandat: string;
  urut: number;
}

/**
 * Unit bawaan organisasi baru — SAMA dengan seed organisasi pendiri
 * (migrasi 0001): 3 unit inti + 4 bidang. Nama dapat disesuaikan pengurus
 * lewat Studio → Organization Studio.
 */
export const UNIT_DASAR_ORGANISASI: readonly RencanaUnit[] = [
  { unitKey: "pengurus-harian", nama: "Pengurus Harian", tipe: "executive", urut: 10 },
  { unitKey: "sekretariat", nama: "Sekretariat", tipe: "secretariat", urut: 20 },
  { unitKey: "keuangan", nama: "Keuangan & Akuntansi", tipe: "finance", urut: 30 },
  { unitKey: "organisasi", nama: "Bidang Organisasi & Keanggotaan", tipe: "field", urut: 40 },
  { unitKey: "pertanian", nama: "Bidang Pertanian & Produksi", tipe: "field", urut: 50 },
  { unitKey: "pelatihan", nama: "Bidang Pemberdayaan & Pelatihan", tipe: "field", urut: 60 },
  { unitKey: "usaha", nama: "Bidang Usaha & Kemitraan", tipe: "field", urut: 70 },
];

/** Registri aplikasi bidang bawaan — mandat standar, dapat disesuaikan di Pengaturan Bidang. */
export const BIDANG_DASAR_ORGANISASI: readonly RencanaBidang[] = [
  {
    fieldKey: "organisasi",
    nama: "Bidang Organisasi & Keanggotaan",
    singkat: "Organisasi & Keanggotaan",
    route: "/app/bidang/organisasi",
    mandat:
      "Mengelola partisipasi, komunikasi, penguatan organisasi, kaderisasi, kebutuhan anggota, dan koordinasi internal.",
    urut: 10,
  },
  {
    fieldKey: "pertanian",
    nama: "Bidang Pertanian & Produksi",
    singkat: "Pertanian & Produksi",
    route: "/app/bidang/pertanian",
    mandat:
      "Mengelola lahan/petak, komoditas, kalender tanam, budidaya, kunjungan lapangan, produksi, panen, pascapanen, kualitas, dan sarana pertanian.",
    urut: 20,
  },
  {
    fieldKey: "pelatihan",
    nama: "Bidang Pemberdayaan & Pelatihan",
    singkat: "Pemberdayaan & Pelatihan",
    route: "/app/bidang/pelatihan",
    mandat:
      "Merencanakan dan mengukur peningkatan pengetahuan, keterampilan, dan kapasitas anggota melalui pelatihan, asesmen, evaluasi, dan tindak lanjut.",
    urut: 30,
  },
  {
    fieldKey: "usaha",
    nama: "Bidang Usaha & Kemitraan",
    singkat: "Usaha & Kemitraan",
    route: "/app/bidang/usaha",
    mandat:
      "Mengembangkan usaha dan mengelola produk, produsen, HPP, katalog, stok, pesanan, pasar, mitra, proposal, perjanjian, dan milestone kerja sama.",
    urut: 40,
  },
];

export const LABEL_STATUS_PENGAJUAN: Record<string, string> = {
  menunggu: "Menunggu keputusan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
};
