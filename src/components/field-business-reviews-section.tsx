import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { decideProductReview } from "@/app/actions/public-product-reviews";

interface ReviewRow {
  id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  reviewer_name: string;
  reviewer_contact: string | null;
  rating: number;
  body: string;
  status: string;
  moderation_note: string | null;
  created_at: string;
  moderated_at: string | null;
}

const statusLabel: Record<string, string> = {
  pending: "Menunggu moderasi",
  published: "Tayang",
  rejected: "Ditolak",
  hidden: "Disembunyikan",
};

const pilihan: Record<string, { value: string; label: string }[]> = {
  pending: [
    { value: "published", label: "Terbitkan ulasan" },
    { value: "rejected", label: "Tolak ulasan" },
  ],
  published: [{ value: "hidden", label: "Sembunyikan" }],
  rejected: [{ value: "published", label: "Terbitkan ulang" }],
  hidden: [{ value: "published", label: "Terbitkan ulang" }],
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

/**
 * Antrian moderasi ulasan agribisnis publik (bidang usaha). Ulasan pengunjung
 * produk tampil sebagai "menunggu" sampai petugas menerbitkan, menolak, atau
 * menyembunyikannya; isi ulasan tidak pernah diubah petugas.
 */
export async function FieldBusinessReviewsSection({
  result,
}: {
  result?: string;
}) {
  const identity = await requireIdentity("field:usaha:review");
  const sql = getV9Sql();
  const query = await sql`
    SELECT
      review.id::text AS id,
      review.product_id::text AS product_id,
      product.product_name,
      product.slug AS product_slug,
      review.reviewer_name,
      review.reviewer_contact,
      review.rating,
      review.body,
      review.status,
      review.moderation_note,
      to_char(review.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at,
      to_char(review.moderated_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS moderated_at
    FROM v9.business_product_reviews AS review
    INNER JOIN v9.business_products AS product ON product.id = review.product_id
    WHERE review.organization_id = ${identity.organizationId}
    ORDER BY
      CASE review.status
        WHEN 'pending' THEN 1
        WHEN 'published' THEN 2
        WHEN 'hidden' THEN 3
        ELSE 4
      END,
      review.created_at DESC
    LIMIT 100
  `;
  const rows = rowsFromResult<ReviewRow>(query);
  const openCount = rows.filter((row) => row.status === "pending").length;

  const notices: Record<string, string> = {
    "ok-published": "Ulasan diterbitkan dan kini tayang di halaman produk.",
    "ok-rejected": "Ulasan ditolak dan keputusan tercatat pada baris ulasan.",
    "ok-hidden": "Ulasan disembunyikan dari halaman produk.",
    stale: "Status ulasan sudah berubah atau ulasan tidak ditemukan. Muat ulang daftar.",
    invalid: "Keputusan tidak valid. Periksa kembali formulir.",
  };

  return (
    <main className="sb-shell py-7 sm:py-9">
      <div className="mb-5">
        <Link
          href="/app/bidang/usaha"
          className="text-[12px] font-semibold text-primary-700 hover:underline"
        >
          ← Dashboard Bidang Usaha &amp; Kemitraan
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="sb-label mb-1">Bidang Usaha &amp; Kemitraan</div>
            <h1 className="font-display text-[27px] font-bold tracking-tight text-ink sm:text-[32px]">
              Ulasan Produk Publik
            </h1>
            <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
              Tinjau ulasan pengunjung website untuk produk katalog. Ulasan hanya tayang setelah
              Anda menerbitkannya; isi ulasan tidak dapat diubah — keputusan tercatat sebagai
              terbit/tolak/sembunyikan beserta catatan moderator.
            </p>
          </div>
          <div className="rounded-[12px] border border-line bg-white px-4 py-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
              Menunggu moderasi
            </div>
            <div className="mt-0.5 font-display text-[22px] font-bold text-ink">{openCount}</div>
          </div>
        </div>
      </div>

      {result && notices[result] ? (
        <p
          role="status"
          className="mb-4 rounded-sb-sm border border-line bg-paper px-3 py-2 text-[12px] text-ink2"
        >
          {notices[result]}
        </p>
      ) : null}

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-[13px] text-muted">Belum ada ulasan yang masuk untuk produk katalog.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-line bg-paper text-[10px] font-bold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Ulasan</th>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Keputusan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line align-top last:border-b-0">
                    <td className="max-w-[320px] px-4 py-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">{row.reviewer_name}</span>
                        <span className="text-[10.5px] text-[var(--sb-warning)]" aria-label={`Penilaian ${row.rating} dari 5`}>
                          {"★".repeat(row.rating)}
                          <span className="text-line">{"★".repeat(5 - row.rating)}</span>
                        </span>
                      </div>
                      {row.reviewer_contact ? (
                        <div className="mt-0.5 text-[10.5px] text-muted2">{row.reviewer_contact}</div>
                      ) : null}
                      <p className="mt-1.5 leading-relaxed text-ink2">{row.body}</p>
                      <div className="mt-1 text-[10.5px] text-muted">
                        Dikirim {formatDate(row.created_at)}
                        {row.moderated_at ? ` · diputuskan ${formatDate(row.moderated_at)}` : ""}
                      </div>
                      {row.moderation_note ? (
                        <p className="mt-1.5 border-l-2 border-line pl-2 text-[10.5px] text-muted">
                          Catatan moderator: {row.moderation_note}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        href={`/produk/${row.product_slug}`}
                        className="font-semibold text-primary-700 hover:underline"
                        target="_blank"
                      >
                        {row.product_name}
                      </Link>
                    </td>
                    <td className="px-4 py-4">
                      <Badge tone={row.status === "published" ? "success" : row.status === "pending" ? "warning" : row.status === "rejected" ? "danger" : "neutral"}>
                        {statusLabel[row.status] ?? row.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-4">
                      <form action={decideProductReview} className="min-w-[170px] space-y-2">
                        <input type="hidden" name="id" value={row.id} />
                        <select
                          name="decision"
                          defaultValue={pilihan[row.status]?.[0]?.value ?? "published"}
                          className="sb-input !h-9 text-[11.5px]"
                          aria-label={`Keputusan untuk ulasan ${row.reviewer_name}`}
                        >
                          {(pilihan[row.status] ?? []).map((opsi) => (
                            <option key={opsi.value} value={opsi.value}>
                              {opsi.label}
                            </option>
                          ))}
                        </select>
                        <input
                          name="moderation_note"
                          maxLength={500}
                          className="sb-input !h-9 text-[11px]"
                          placeholder="Catatan moderator (opsional)"
                        />
                        <button
                          type="submit"
                          className="sb-btn sb-btn-primary !h-9 !w-full !px-3 text-[11.5px]"
                        >
                          Simpan keputusan
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
