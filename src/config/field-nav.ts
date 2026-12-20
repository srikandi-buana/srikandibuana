import type { FieldDef } from "@/config/fields";

export interface FieldNavGroup {
  label: string;
  items: { label: string; href: string; comingSoon?: string }[];
}

const SECTIONS: { key: string; label: string; group: string; comingSoon?: string }[] = [
  { key: "", label: "Dashboard Bidang", group: "Ringkasan" },
  { key: "profil-mandat", label: "Profil & Mandat", group: "Ringkasan" },
  { key: "rencana", label: "Rencana Kerja", group: "Perencanaan" },
  { key: "kegiatan", label: "Program & Kegiatan", group: "Program & Kegiatan" },
  { key: "tugas", label: "Tugas & Kolaborasi", group: "Tugas & Tim" },
  { key: "tim", label: "Manajemen Tim", group: "Tugas & Tim" },
  { key: "data", label: "Data Operasional", group: "Data Operasional" },
  { key: "sensor", label: "Sensor IoT", group: "Data Operasional" },
  { key: "citra", label: "Citra Lahan", group: "Data Operasional" },
  { key: "katalog", label: "Produk", group: "Produk & Persediaan" },
  { key: "persediaan", label: "Gudang & Persediaan", group: "Produk & Persediaan" },
  { key: "pesanan", label: "Pelanggan & Pesanan", group: "Penjualan" },
  { key: "pembayaran", label: "Pembayaran Digital", group: "Penjualan" },
  { key: "ulasan", label: "Ulasan Produk", group: "Penjualan" },
  { key: "formulir", label: "Formulir & Pendataan", group: "Formulir" },
  { key: "pengajuan", label: "Pengajuan Keanggotaan", group: "Formulir" },
  { key: "dokumen", label: "Dokumen & Bukti", group: "Dokumen" },
  { key: "anggaran", label: "Anggaran & Realisasi", group: "Anggaran" },
  { key: "laporan", label: "Laporan & Evaluasi", group: "Laporan" },
  { key: "pengaturan", label: "Pengaturan Bidang", group: "Pengaturan" },
];

export const FIELD_SECTION_KEYS = SECTIONS.map((s) => s.key).filter(Boolean);

/** Daftar seksi navigasi bidang — sumber tunggal untuk navigasi dan toggle submodul. */
export const FIELD_NAV_SECTIONS = SECTIONS;

/** Seksi yang berlaku untuk satu bidang (seksi khusus hanya untuk bidang pemiliknya). */
export function fieldVisibleSections(field: FieldDef): { key: string; label: string; group: string; comingSoon?: string }[] {
  return SECTIONS.filter((section) => {
    if (section.key === "pengajuan") return field.slug === "organisasi";
    if (section.key === "katalog" || section.key === "persediaan" || section.key === "pesanan" || section.key === "ulasan" || section.key === "pembayaran") return field.slug === "usaha";
    return true;
  });
}

/**
 * Urutkan kunci seksi mengikuti susunan menu tersimpan (Template & Duplikasi).
 * Kunci yang tidak ada pada susunan tersimpan tetap tampil di belakang dengan
 * urutan kode; susunan asing diabaikan (fail-open ke urutan kode).
 */
export function orderSectionKeys(keys: string[], stored: readonly string[] | null | undefined): string[] {
  if (!stored || stored.length === 0) return [...keys];
  const rank = new Map<string, number>();
  stored.forEach((key, index) => {
    if (!rank.has(key)) rank.set(key, index);
  });
  const unknownBase = rank.size;
  return [...keys].sort((a, b) => (rank.get(a) ?? unknownBase + keys.indexOf(a)) - (rank.get(b) ?? unknownBase + keys.indexOf(b)));
}

/** Standard set of grouped sidebar items for one bidang app (Blueprint §8.4). */
export function fieldNav(field: FieldDef, menuOrder?: string[]): FieldNavGroup[] {
  const base = field.appHref;
  const groups = new Map<string, { label: string; href: string; comingSoon?: string }[]>();
  const visible = fieldVisibleSections(field);
  const byKey = new Map(visible.map((section) => [section.key, section]));

  for (const key of orderSectionKeys(visible.map((s) => s.key), menuOrder)) {
    const s = byKey.get(key);
    if (!s) continue;
    const arr = groups.get(s.group) ?? [];
    arr.push({ label: s.label, href: s.key ? `${base}/${s.key}` : base, ...(s.comingSoon ? { comingSoon: s.comingSoon } : {}) });
    groups.set(s.group, arr);
  }
  return [...groups.entries()].map(([label, items]) => ({ label, items }));
}
