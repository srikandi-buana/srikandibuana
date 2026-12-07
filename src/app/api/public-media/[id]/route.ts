import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { fetchCloudinaryAsset, type StoredFileAsset } from "@/lib/cloudinary-files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Penyaji gambar konten WYSIWYG untuk halaman publik.
 *
 * Hanya melayani aset kategori `content-image` dengan mime gambar — itulah
 * gambar yang disisipkan lewat editor. Berkas lampiran TIDAK dilayani di sini
 * (tetap lewat /api/files/[id] yang berizin). Pengunjung tanpa sesi harus bisa
 * memuat gambar di halaman publik (forum, produk, komunitas), oleh karena itu
 * rute ini memang publik seperti banner situs.
 */
function missing() {
  return new NextResponse("Gambar tidak ditemukan.", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return missing();

  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT asset.*
      FROM v9.file_assets AS asset
      INNER JOIN v9.organizations AS organization ON organization.id = asset.organization_id
      WHERE asset.id = ${id}
        AND organization.status = 'active'
        AND asset.status = 'active'
        AND asset.category = 'content-image'
        AND asset.mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
      LIMIT 1
    `;
    const asset = rowsFromResult<StoredFileAsset>(result)[0];
    if (!asset) return missing();

    const upstream = await fetchCloudinaryAsset(asset);
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": asset.mime_type,
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${asset.file_name.replace(/["\\]/g, "")}"`,
      },
    });
  } catch {
    return missing();
  }
}
