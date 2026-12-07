"use client";

import { useStore } from "@/lib/store";
import { DataTable, rupiah, type Column, type FormField } from "@/components/data-table";
import { Badge, StatusBadge } from "@/components/ui";
import { formatDateID, formatIDR } from "@/lib/format";
import type { DocumentRow, InventoryItem, LandPlot, Partner } from "@/data/types";

/**
 * Layar CRUD data induk & persediaan — satu modul untuk semua tabel master
 * yang menulis lewat store, sehingga jejak audit dan aplikasi lain ikut
 * melihat perubahan yang sama.
 *
 * Hasil konsolidasi master-crud.tsx + inventory-crud.tsx (dua file paralel
 * dengan model yang sama: Column + FormField + DataTable). Setiap layar cukup
 * mendefinisikan kolom, isian, dan validasinya — perilaku CRUDnya tunggal.
 */

const visibilityLabel: Record<string, string> = { publik: "Publik", internal: "Internal", terbatas: "Terbatas" };

/* ── Sekretariat: arsip dokumen ───────────────────────────────────── */
export function DocumentCrud() {
  const { state, exec, actor } = useStore();

  const columns: Column<DocumentRow>[] = [
    { key: "number", label: "Nomor", render: (r) => <span className="font-mono text-[11.5px] text-muted">{r.number}</span> },
    { key: "title", label: "Judul", render: (r) => <span className="font-medium text-ink">{r.title}</span> },
    { key: "category", label: "Kategori" },
    { key: "date", label: "Tanggal", render: (r) => <span className="whitespace-nowrap text-muted">{formatDateID(r.date, "short")}</span> },
    { key: "owner", label: "Pemilik" },
    { key: "visibility", label: "Akses", render: (r) => (
      <Badge tone={r.visibility === "publik" ? "success" : r.visibility === "internal" ? "info" : "warning"}>
        {visibilityLabel[r.visibility]}
      </Badge>
    ) },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status === "final" ? "Final" : r.status === "draft" ? "Draf" : "Arsip"} /> },
  ];

  const fields: FormField<DocumentRow>[] = [
    { key: "number", label: "Nomor dokumen", type: "text", required: true, hint: "Mis. SK-07/2026 atau LAP-Q4-2026." },
    { key: "title", label: "Judul", type: "text", required: true },
    { key: "category", label: "Kategori", type: "select", required: true, options: [
      { value: "SK", label: "SK (Surat Keputusan)" },
      { value: "Laporan", label: "Laporan" },
      { value: "SOP", label: "SOP" },
      { value: "Surat", label: "Surat" },
      { value: "Notulen", label: "Notulen" },
      { value: "Publikasi", label: "Publikasi" },
    ] },
    { key: "date", label: "Tanggal", type: "date", required: true },
    { key: "owner", label: "Pemilik", type: "text", required: true, placeholder: "Sekretariat / Bidang Pertanian" },
    { key: "visibility", label: "Klasifikasi akses", type: "select", required: true, options: [
      { value: "publik", label: "Publik — boleh dibuka siapa pun" },
      { value: "internal", label: "Internal — anggota & pengurus" },
      { value: "terbatas", label: "Terbatas — pengurus berwenang" },
    ] },
    { key: "status", label: "Status", type: "select", required: true, options: [
      { value: "draft", label: "Draf" },
      { value: "final", label: "Final" },
      { value: "arsip", label: "Arsip" },
    ] },
  ];

  return (
    <DataTable<DocumentRow>
      rows={state.documents}
      columns={columns}
      fields={fields}
      getId={(r) => r.id}
      noun="dokumen"
      initialSort="date"
      makeEmpty={() => ({ id: "", number: "", title: "", category: "Surat", date: "2026-11-22", owner: "Sekretariat", visibility: "internal", status: "draft" })}
      validate={(d) => {
        if (!d.number?.trim()) return "Nomor dokumen wajib diisi.";
        if (!d.title?.trim()) return "Judul wajib diisi.";
        if (state.documents.some((x) => x.number.toLowerCase() === d.number.trim().toLowerCase() && x.id !== d.id))
          return `Nomor ${d.number} sudah dipakai dokumen lain.`;
        return null;
      }}
      onCreate={async (d) => exec({ type: "document.create", row: { ...d, number: d.number.trim(), title: d.title.trim() }, actor }).ok}
      onUpdate={async (row, d) => exec({ type: "document.update", id: row.id, patch: { ...d, id: row.id }, actor }).ok}
      onDelete={async (row) => exec({ type: "document.delete", id: row.id, actor }).ok}
    />
  );
}

/* ── Pertanian: petak lahan ───────────────────────────────────────── */
export function LandCrud() {
  const { state, exec, actor } = useStore();

  const columns: Column<LandPlot>[] = [
    { key: "id", label: "Petak", width: "86px", render: (r) => <span className="font-mono text-[11.5px] text-muted">{r.id}</span> },
    { key: "owner", label: "Pemilik", render: (r) => <span className="font-medium text-ink">{r.owner}</span> },
    { key: "commodity", label: "Komoditas" },
    { key: "areaHa", label: "Luas (ha)", numeric: true, render: (r) => r.areaHa.toFixed(2) },
    { key: "village", label: "Desa" },
    { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status === "produktif" ? "Produktif" : r.status === "persiapan" ? "Persiapan" : "Istirahat"} /> },
    { key: "lastVisit", label: "Kunjungan", render: (r) => <span className="whitespace-nowrap text-muted">{r.lastVisit === "—" ? "—" : formatDateID(r.lastVisit, "short")}</span> },
  ];

  const fields: FormField<LandPlot>[] = [
    { key: "owner", label: "Pemilik / penggarap", type: "text", required: true },
    { key: "commodity", label: "Komoditas", type: "text", required: true, placeholder: "Kopi Arabika / Madu / Beras Merah" },
    { key: "areaHa", label: "Luas (hektar)", type: "number", required: true, min: 0, step: 0.01 },
    { key: "village", label: "Desa", type: "select", required: true, options: [
      { value: "Ngadimulyo", label: "Ngadimulyo" },
      { value: "Kedu", label: "Kedu" },
    ] },
    { key: "status", label: "Status petak", type: "select", required: true, options: [
      { value: "produktif", label: "Produktif" },
      { value: "persiapan", label: "Persiapan" },
      { value: "istirahat", label: "Istirahat / rehabilitasi" },
    ] },
    { key: "plantedAt", label: "Tanggal tanam", type: "date" },
    { key: "lastVisit", label: "Kunjungan terakhir", type: "date" },
    { key: "notes", label: "Catatan lapangan", type: "textarea" },
  ];

  return (
    <DataTable<LandPlot>
      rows={state.lands}
      columns={columns}
      fields={fields}
      getId={(r) => r.id}
      noun="petak"
      initialSort="id"
      makeEmpty={() => ({ id: "", owner: "", areaHa: 0, commodity: "", village: "Ngadimulyo", status: "persiapan", plantedAt: "", lastVisit: "", notes: "" })}
      validate={(d) => {
        if (!d.owner?.trim()) return "Pemilik wajib diisi.";
        if (!d.commodity?.trim()) return "Komoditas wajib diisi.";
        if (!Number.isFinite(d.areaHa) || d.areaHa <= 0) return "Luas harus lebih besar dari nol hektar.";
        if (d.areaHa > 5) return "Luas di atas 5 ha tidak lazim untuk petak anggota — periksa kembali satuannya (hektar).";
        return null;
      }}
      onCreate={async (d) => exec({ type: "land.create", row: { ...d, areaHa: Number(d.areaHa) }, actor }).ok}
      onUpdate={async (row, d) => exec({ type: "land.update", id: row.id, patch: { ...d, areaHa: Number(d.areaHa) }, actor }).ok}
      onDelete={async (row) => exec({ type: "land.delete", id: row.id, actor }).ok}
      detail={(r) => (
        <div className="rounded-sb-sm border border-line bg-paper px-3 py-2 text-[11.5px] text-muted">
          Catatan lapangan: <span className="text-ink">{r.notes || "—"}</span>
        </div>
      )}
    />
  );
}

/* ── Usaha: mitra & kemitraan ─────────────────────────────────────── */
const partnerTypeLabel: Record<string, string> = {
  pemerintah: "Pemerintah", ngo: "NGO / yayasan", usaha: "Usaha / UMKM", koperasi: "Koperasi", akademik: "Akademik",
};

export function PartnerCrud() {
  const { state, exec, actor } = useStore();

  const columns: Column<Partner>[] = [
    { key: "id", label: "Kode", width: "84px", render: (r) => <span className="font-mono text-[11.5px] text-muted">{r.id}</span> },
    { key: "name", label: "Mitra", render: (r) => <span className="font-medium text-ink">{r.name}</span> },
    { key: "type", label: "Jenis", render: (r) => partnerTypeLabel[r.type] ?? r.type },
    { key: "contact", label: "Kontak" },
    { key: "status", label: "Status", render: (r) => (
      <Badge tone={r.status === "aktif" ? "success" : r.status === "penjajakan" ? "warning" : "neutral"}>
        {r.status === "aktif" ? "Aktif" : r.status === "penjajakan" ? "Penjajakan" : "Selesai"}
      </Badge>
    ) },
    { key: "since", label: "Sejak", render: (r) => <span className="whitespace-nowrap text-muted">{formatDateID(r.since, "short")}</span> },
  ];

  const fields: FormField<Partner>[] = [
    { key: "name", label: "Nama mitra", type: "text", required: true },
    { key: "type", label: "Jenis", type: "select", required: true, options: [
      { value: "pemerintah", label: "Pemerintah" },
      { value: "ngo", label: "NGO / yayasan" },
      { value: "usaha", label: "Usaha / UMKM" },
      { value: "koperasi", label: "Koperasi" },
      { value: "akademik", label: "Akademik" },
    ] },
    { key: "contact", label: "Kontak", type: "text", required: true, placeholder: "Nama orang / posisi" },
    { key: "status", label: "Status kerja sama", type: "select", required: true, options: [
      { value: "aktif", label: "Aktif" },
      { value: "penjajakan", label: "Penjajakan" },
      { value: "selesai", label: "Selesai" },
    ] },
    { key: "since", label: "Mulai", type: "date", required: true },
    { key: "milestone", label: "Tonggak / bentuk kerja sama", type: "textarea" },
  ];

  return (
    <DataTable<Partner>
      rows={state.partners}
      columns={columns}
      fields={fields}
      getId={(r) => r.id}
      noun="mitra"
      makeEmpty={() => ({ id: "", name: "", type: "usaha", contact: "", status: "penjajakan", since: "2026-11-22", milestone: "" })}
      validate={(d) => {
        if (!d.name?.trim()) return "Nama mitra wajib diisi.";
        if (!d.contact?.trim()) return "Kontak wajib diisi — satu nama orang atau posisi.";
        if (state.partners.some((p) => p.name.trim().toLowerCase() === d.name.trim().toLowerCase() && p.id !== d.id))
          return "Mitra dengan nama ini sudah tercatat.";
        return null;
      }}
      onCreate={async (d) => exec({ type: "partner.create", row: { ...d, name: d.name.trim() }, actor }).ok}
      onUpdate={async (row, d) => exec({ type: "partner.update", id: row.id, patch: { ...d, id: row.id }, actor }).ok}
      onDelete={async (row) => exec({ type: "partner.delete", id: row.id, actor }).ok}
    />
  );
}

/* ── Usaha: barang & persediaan ─────────────────────────────────────── */

export function InventoryCrud() {
  const { state, exec, actor } = useStore();

  const columns: Column<InventoryItem>[] = [
    { key: "id", label: "Kode", width: "104px", render: (r) => <span className="font-mono text-[11.5px] text-muted">{r.id}</span> },
    { key: "name", label: "Barang", render: (r) => <span className="font-medium text-ink">{r.name}</span> },
    { key: "category", label: "Kategori" },
    { key: "stock", label: "Stok", numeric: true, render: (r) => (
      <span className={r.stock <= r.minStock ? "font-semibold text-[var(--sb-danger)]" : "font-semibold text-ink"}>
        {r.stock} <span className="font-normal text-muted2">{r.unit}</span>
      </span>
    ) },
    { key: "minStock", label: "Minimum", numeric: true },
    { key: "costPrice", label: "Harga pokok", numeric: true, render: (r) => formatIDR(r.costPrice) },
    { key: "sellPrice", label: "Harga jual", numeric: true, render: (r) => (r.sellPrice ? formatIDR(r.sellPrice) : <span className="text-muted2">—</span>) },
    { key: "location", label: "Lokasi" },
    { key: "updatedAt", label: "Diperbarui", render: (r) => <span className="text-muted">{r.updatedAt}</span> },
    { key: "status", label: "Status", render: (r) =>
      r.stock <= r.minStock
        ? <Badge tone="danger">Perlu restock</Badge>
        : r.stock <= r.minStock * 1.5
          ? <Badge tone="warning">Menipis</Badge>
          : <Badge tone="success">Aman</Badge> },
  ];

  const fields: FormField<InventoryItem>[] = [
    { key: "id", label: "Kode barang", type: "text", placeholder: "otomatis bila kosong", hint: "Kode dipakai lintas aplikasi; tidak dapat diubah setelah tersimpan." },
    { key: "name", label: "Nama barang", type: "text", required: true },
    { key: "category", label: "Kategori", type: "select", required: true, options: [
      { value: "Kopi", label: "Kopi" },
      { value: "Madu", label: "Madu" },
      { value: "Beras", label: "Beras" },
      { value: "Olahan Pangan", label: "Olahan Pangan" },
      { value: "Kemasan", label: "Kemasan" },
    ] },
    { key: "unit", label: "Satuan", type: "text", required: true, placeholder: "bungkus / botol / pak" },
    { key: "stock", label: "Stok gudang", type: "number", required: true, min: 0 },
    { key: "minStock", label: "Stok minimum", type: "number", required: true, min: 0, hint: "Ambang peringatan restock." },
    { key: "costPrice", label: "Harga pokok", type: "money", required: true, min: 0 },
    { key: "sellPrice", label: "Harga jual", type: "money", min: 0, hint: "0 untuk barang yang tidak dijual (kemasan)." },
    { key: "location", label: "Lokasi simpan", type: "text" },
    { key: "supplier", label: "Pemasok", type: "text" },
    { key: "updatedAt", label: "Diperbarui", hidden: true },
  ];

  const validate = (d: InventoryItem): string | null => {
    if (!d.name?.trim()) return "Nama barang wajib diisi.";
    if (!d.category) return "Pilih kategori barang.";
    if (!d.unit?.trim()) return "Satuan wajib diisi (mis. bungkus).";
    if (!Number.isFinite(d.stock) || d.stock < 0) return "Stok harus angka nol atau lebih.";
    if (!Number.isFinite(d.minStock) || d.minStock < 0) return "Stok minimum harus angka nol atau lebih.";
    if (!Number.isFinite(d.costPrice) || d.costPrice < 0) return "Harga pokok harus angka nol atau lebih.";
    if (Number.isFinite(d.sellPrice) && d.sellPrice > 0 && d.sellPrice < d.costPrice)
      return `Harga jual (${rupiah(d.sellPrice)}) lebih rendah dari harga pokok (${rupiah(d.costPrice)}) — perbaiki agar margin tidak negatif.`;
    const dup = state.inventories.some((i) => i.name.trim().toLowerCase() === d.name.trim().toLowerCase() && i.id !== d.id);
    if (dup) return "Barang dengan nama ini sudah ada. Ubah baris yang ada alih-alih menambah duplikat.";
    return null;
  };

  return (
    <DataTable<InventoryItem>
      rows={state.inventories}
      columns={columns}
      fields={fields}
      getId={(r) => r.id}
      noun="barang"
      makeEmpty={() => ({
        id: "", name: "", category: "", unit: "", stock: 0, minStock: 0,
        costPrice: 0, sellPrice: 0, location: "", supplier: "", updatedAt: "",
      })}
      validate={validate}
      initialSort="id"
      onCreate={async (draft) => {
        const r = exec({
          type: "inventory.create",
          item: {
            id: draft.id?.trim() || undefined,
            name: draft.name.trim(), category: draft.category, unit: draft.unit.trim(),
            stock: draft.stock, minStock: draft.minStock, costPrice: draft.costPrice,
            sellPrice: draft.sellPrice, location: draft.location, supplier: draft.supplier,
          },
          actor,
        });
        return r.ok;
      }}
      onUpdate={async (row, draft) => {
        const r = exec({
          type: "inventory.update",
          id: row.id,
          patch: {
            name: draft.name.trim(), category: draft.category, unit: draft.unit.trim(),
            stock: draft.stock, minStock: draft.minStock, costPrice: draft.costPrice,
            sellPrice: draft.sellPrice, location: draft.location, supplier: draft.supplier,
          },
          actor,
        });
        return r.ok;
      }}
      onDelete={async (row) => {
        const r = exec({ type: "inventory.delete", id: row.id, actor });
        return r.ok;
      }}
      detail={(r) => (
        <div className="rounded-sb-sm border border-line bg-paper px-3 py-2 text-[11.5px] leading-relaxed text-muted">
          Nilai persediaan baris ini: <strong className="text-ink">{rupiah(r.stock * r.costPrice)}</strong>.
          {" "}Margin kotor per unit:{" "}
          <strong className="text-ink">{r.sellPrice ? rupiah(r.sellPrice - r.costPrice) : "—"}</strong>.
          {" "}Barang di bawah stok minimum ditandai <em>Perlu restock</em>.
        </div>
      )}
    />
  );
}

export { formatIDR };
