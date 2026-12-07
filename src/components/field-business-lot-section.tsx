import { RichTextEditor } from "@/components/rich-text-editor";
import Link from "next/link";
import { Badge, Card, Notice } from "@/components/ui";
import { ModalForm } from "@/components/modal-form";
import { ConfirmButton } from "@/components/confirm-button";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  createBusinessProductLot,
  deleteBusinessProductLot,
  updateBusinessProductLot,
  updateBusinessProductLotPublication,
} from "@/app/actions/business-lots";

interface LotProductRow {
  id: string;
  product_name: string;
  sku: string;
}

interface LotRow {
  id: string;
  lot_code: string;
  slug: string;
  harvest_date: string | null;
  plot_label: string | null;
  geo_point: string | null;
  quantity_label: string | null;
  notes: string | null;
  status: "active" | "archived";
  publication_status: "private" | "published" | "hidden";
  product_id: string;
  product_name: string;
  product_slug: string;
}

function lotResultNotice(result?: string): { tone: "success" | "warning" | "danger" | "info"; text: string } | null {
  const messages: Record<string, { tone: "success" | "warning" | "danger" | "info"; text: string }> = {
    "lot-created": { tone: "success", text: "Lot panen berhasil ditambahkan sebagai catatan privat." },
    "lot-updated": { tone: "success", text: "Data lot panen berhasil diperbarui." },
    "lot-publication-updated": { tone: "success", text: "Status publikasi lot panen berhasil diperbarui." },
    "lot-deleted": { tone: "success", text: "Lot panen berhasil dihapus; salinan audit tetap tersimpan." },
    "lot-stale": { tone: "warning", text: "Lot sudah berubah atau tidak lagi tersedia." },
    "lot-product-stale": { tone: "warning", text: "Produk tujuan tidak ditemukan atau sudah diarsipkan." },
    "lot-invalid": { tone: "warning", text: "Isian lot tidak valid. Periksa kode lot, tanggal panen, dan tujuan produk." },
    "lot-duplicate-code": { tone: "warning", text: "Kode lot sudah dipakai lot lain." },
    "lot-duplicate-slug": { tone: "warning", text: "Alamat lot sudah dipakai lot lain." },
    "lot-error": { tone: "danger", text: "Terjadi kesalahan saat menyimpan lot panen. Coba lagi." },
  };
  return result ? messages[result] ?? null : null;
}

function dateLabel(value: string | null): string {
  if (!value) return "Tanggal belum dicatat";
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function FieldBusinessLotSection({ result }: { result?: string }) {
  const identity = await requireIdentity("field:usaha:read");
  const canWrite = can(identity, "field:usaha:manage");
  const sql = getV9Sql();
  const [productResult, lotResult] = await Promise.all([
    sql`
      SELECT product.id::text AS id, product.product_name, product.sku
      FROM v9.business_products AS product
      WHERE product.organization_id = ${identity.organizationId}
        AND product.field_key = 'usaha'
        AND product.status <> 'archived'
      ORDER BY product.product_name
    `,
    sql`
      SELECT
        lot.id::text AS id, lot.lot_code, lot.slug, lot.harvest_date::text AS harvest_date,
        lot.plot_label, lot.geo_point, lot.quantity_label, lot.notes,
        lot.status, lot.publication_status,
        product.id::text AS product_id, product.product_name, product.slug AS product_slug
      FROM v9.business_product_lots AS lot
      INNER JOIN v9.business_products AS product
        ON product.id = lot.product_id
        AND product.organization_id = lot.organization_id
        AND product.field_key = lot.field_key
      WHERE lot.organization_id = ${identity.organizationId}
        AND lot.field_key = 'usaha'
      ORDER BY lot.harvest_date DESC NULLS LAST, lot.created_at DESC
      LIMIT 200
    `,
  ]);
  const products = rowsFromResult<LotProductRow>(productResult);
  const lots = rowsFromResult<LotRow>(lotResult);
  const notice = lotResultNotice(result);

  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-2 p-4 pb-0">
        <div>
          <h2 id="daftar-lot-panen" className="font-display text-[17px] font-semibold text-ink">Lot panen (ketertelusuran)</h2>
          <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted">
            Rantai <span className="font-semibold text-ink2">petak → lot → produk</span>. Setiap lot memiliki QR
            publik sendiri untuk label kemasan. Keterangan dicatat apa adanya oleh kelompok; bukan sertifikat
            ketertelusuran.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{lots.length} lot</Badge>
          {canWrite ? (
            <ModalForm
              title="Tambah lot panen"
              subtitle="Lot baru disimpan sebagai catatan privat sampai diterbitkan."
              triggerLabel="Tambah lot panen"
              triggerTone="primary"
            >
              <form action={createBusinessProductLot} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label htmlFor="lot-product" className="mb-1 block text-[11px] font-semibold text-ink2">Produk</label>
                  <select id="lot-product" name="product_id" required className="sb-input">
                    <option value="">Pilih produk…</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>{product.product_name} ({product.sku})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="lot-code" className="mb-1 block text-[11px] font-semibold text-ink2">Kode lot</label>
                  <input id="lot-code" name="lot_code" required maxLength={60} placeholder="LOT-2026-001" className="sb-input" />
                </div>
                <div>
                  <label htmlFor="lot-harvest" className="mb-1 block text-[11px] font-semibold text-ink2">Tanggal panen</label>
                  <input id="lot-harvest" name="harvest_date" type="date" className="sb-input" />
                </div>
                <div>
                  <label htmlFor="lot-plot" className="mb-1 block text-[11px] font-semibold text-ink2">Petak / lokasi</label>
                  <input id="lot-plot" name="plot_label" maxLength={160} placeholder="Kebun timur Dusun Gintung" className="sb-input" />
                </div>
                <div>
                  <label htmlFor="lot-geo" className="mb-1 block text-[11px] font-semibold text-ink2">Geolokasi (teks, mis. -6.9500, 110.1300)</label>
                  <input id="lot-geo" name="geo_point" maxLength={120} className="sb-input" />
                </div>
                <div>
                  <label htmlFor="lot-quantity" className="mb-1 block text-[11px] font-semibold text-ink2">Volume</label>
                  <input id="lot-quantity" name="quantity_label" maxLength={80} placeholder="12 kg" className="sb-input" />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label htmlFor="lot-notes" className="mb-1 block text-[11px] font-semibold text-ink2">Catatan lot (opsional)</label>
                  <RichTextEditor id="lot-notes" name="notes" rows={2} maxLength={2000} className="w-full"  />
                </div>
                <div><button type="submit" className="sb-btn sb-btn-primary">Tambah lot panen</button></div>
              </form>
            </ModalForm>
          ) : null}
        </div>
      </div>

      {notice ? <div className="px-4 pt-3"><Notice tone={notice.tone} title="Pembaruan lot panen">{notice.text}</Notice></div> : null}

      <div className="mt-3 border-t border-line">
        {lots.length ? (
          <div className="divide-y divide-line">
            {lots.map((lot) => (
              <article key={lot.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold text-ink2">{lot.lot_code}</span>
                    <Badge tone={lot.publication_status === "published" ? "success" : "neutral"}>
                      {lot.publication_status === "published" ? "Publik" : lot.publication_status === "hidden" ? "Disembunyikan" : "Privat"}
                    </Badge>
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2.5 text-[10px] text-muted">
                    <span className="font-semibold text-ink2">{lot.product_name}</span>
                    <span>Panen {dateLabel(lot.harvest_date)}</span>
                    {lot.plot_label ? <span>{lot.plot_label}</span> : null}
                    {lot.quantity_label ? <span>{lot.quantity_label}</span> : null}
                    {lot.geo_point ? <span>Geolokasi: {lot.geo_point}</span> : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {lot.publication_status === "published" ? (
                    <>
                      <Link href={`/lot/${lot.slug}`} className="text-[10.5px] font-semibold text-primary-700 underline">Lihat halaman lot</Link>
                      <Link href={`/app/bidang/usaha/label/lot/${lot.slug}`} className="text-[10.5px] font-semibold text-primary-700 underline">Cetak label lot</Link>
                      <Link href={`/produk/${lot.product_slug}`} className="text-[10.5px] font-semibold text-primary-700 underline">Halaman produk</Link>
                    </>
                  ) : null}
                  {canWrite ? (
                    <>
                      <ModalForm
                        title={`Sunting lot ${lot.lot_code}`}
                        subtitle="Perubahan disimpan pada catatan lot yang sama."
                        triggerLabel="Sunting"
                        triggerClassName="sb-btn sb-btn-outline !h-8 !px-3 text-[9.5px]"
                      >
                        <form action={updateBusinessProductLot} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                          <input type="hidden" name="lot_id" value={lot.id} />
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-product-${lot.id}`}>Produk</label>
                            <select id={`lot-product-${lot.id}`} name="product_id" required className="sb-input">
                              {products.map((product) => (
                                <option key={product.id} value={product.id} selected={product.id === lot.product_id}>{product.product_name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-code-${lot.id}`}>Kode lot</label>
                            <input id={`lot-code-${lot.id}`} name="lot_code" required defaultValue={lot.lot_code} maxLength={60} className="sb-input" />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-harvest-${lot.id}`}>Tanggal panen</label>
                            <input id={`lot-harvest-${lot.id}`} name="harvest_date" type="date" defaultValue={lot.harvest_date ?? ""} className="sb-input" />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-plot-${lot.id}`}>Petak</label>
                            <input id={`lot-plot-${lot.id}`} name="plot_label" defaultValue={lot.plot_label ?? ""} maxLength={160} className="sb-input" />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-geo-${lot.id}`}>Geolokasi</label>
                            <input id={`lot-geo-${lot.id}`} name="geo_point" defaultValue={lot.geo_point ?? ""} maxLength={120} className="sb-input" />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-quantity-${lot.id}`}>Volume</label>
                            <input id={`lot-quantity-${lot.id}`} name="quantity_label" defaultValue={lot.quantity_label ?? ""} maxLength={80} className="sb-input" />
                          </div>
                          <div className="sm:col-span-2 xl:col-span-3">
                            <label className="mb-1 block text-[10px] text-muted" htmlFor={`lot-notes-${lot.id}`}>Catatan</label>
                            <input id={`lot-notes-${lot.id}`} name="notes" defaultValue={lot.notes ?? ""} maxLength={2000} className="sb-input" />
                          </div>
                          <div><button type="submit" className="sb-btn sb-btn-primary">Simpan lot</button></div>
                        </form>
                      </ModalForm>
                      <form action={updateBusinessProductLotPublication}>
                        <input type="hidden" name="lot_id" value={lot.id} />
                        <input type="hidden" name="publication_status" value={lot.publication_status === "published" ? "hidden" : "published"} />
                        <button type="submit" className="sb-btn sb-btn-outline !h-8 !px-3 text-[9.5px]">
                          {lot.publication_status === "published" ? "Sembunyikan" : "Terbitkan"}
                        </button>
                      </form>
                      <form action={deleteBusinessProductLot}>
                        <input type="hidden" name="lot_id" value={lot.id} />
                        <ConfirmButton
                          title="Hapus lot?"
                          body={<>Lot <span className="font-semibold">{lot.lot_code}</span> ({lot.product_name}) akan dihapus permanen beserta datanya. Tindakan ini tidak dapat dibatalkan.</>}
                          confirmLabel="Hapus permanen"
                          className="sb-btn sb-btn-outline !h-8 !px-3 text-[9.5px] !text-red-700 hover:!border-red-700"
                        >Hapus</ConfirmButton>
                      </form>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="p-4 text-[11px] text-muted">Belum ada lot panen. Tambahkan lot untuk memulai ketertelusuran per panen.</div>
        )}
      </div>
    </Card>
  );
}
