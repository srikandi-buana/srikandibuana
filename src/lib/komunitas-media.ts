/** Pemetaan gambar kategori komunitas ke aset publik yang tersedia. */
export const KATEGORI_IMAGES: Record<string, string> = {
  "budidaya-tanaman": "/forum/kategori-budidaya.jpg",
  "pupuk-nutrisi": "/forum/kategori-pupuk.jpg",
  "hama-penyakit": "/forum/kategori-hama.jpg",
  "pascapanen-pemasaran": "/forum/kategori-pascapanen.jpg",
  "pelatihan-kegiatan": "/forum/kategori-pelatihan.jpg",
  "kabar-anggota": "/images/komunitas.jpg",
};

export function gambarKategori(slug: string): string {
  return KATEGORI_IMAGES[slug] ?? "/images/hero-kebun.jpg";
}
