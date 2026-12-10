import { NextResponse } from "next/server";
import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  attachmentDisposition, fetchStoredAsset, type StoredAssetRow,
} from "@/lib/cloudinary-files";

function missing() {
  return new NextResponse("Berkas tidak ditemukan.", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

async function canReadAsset(asset: StoredAssetRow, identity: Awaited<ReturnType<typeof getIdentity>>) {
  if (!identity || identity.organizationId !== asset.organization_id) return false;
  // Foto profil & banner hero tampil pada halaman profil anggota yang dapat
  // dilihat seluruh anggota, sehingga asetnya ikut dapat dibaca sesama anggota.
  if (asset.category === "profile_photo" || asset.category === "profile_banner") return true;
  // Lampiran & foto grup chat: hanya peserta percakapan yang bersangkutan
  // (otorisasi partisipasi — bukan files:read umum).
  if (asset.category === "chat" || asset.category === "chat_foto_grup") {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ ada: boolean }>(await sql`
      SELECT EXISTS (
        SELECT 1 FROM pesan.lampiran AS l
        INNER JOIN pesan.pesan AS m ON m.id = l.pesan_id
        INNER JOIN pesan.peserta AS p
          ON p.percakapan_id = m.percakapan_id AND p.user_id = ${identity.userId} AND p.keluar_pada IS NULL
        WHERE l.asset_id = ${asset.id}
        UNION
        SELECT 1 FROM pesan.percakapan AS c
        INNER JOIN pesan.peserta AS p2
          ON p2.percakapan_id = c.id AND p2.user_id = ${identity.userId} AND p2.keluar_pada IS NULL
        WHERE c.foto_asset_id = ${asset.id}
      ) AS ada
    `);
    return Boolean(rows[0]?.ada);
  }
  if (!can(identity, "files:read")) return false;
  if (can(identity, "files:manage")) return true;
  if (asset.scope_kind === "self") return asset.uploaded_by === identity.userId;
  if (asset.scope_kind === "field") return !!identity.field && identity.field === asset.scope_ref;
  return asset.scope_kind === "organization";
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return missing();

  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT asset.*
      FROM v9.file_assets AS asset
      WHERE asset.id = ${id} AND asset.status = 'active'
      LIMIT 1
    `;
    const asset = rowsFromResult<StoredAssetRow>(result)[0];
    if (!asset || !(await canReadAsset(asset, await getIdentity()))) return missing();

    const linkedDocument = await sql`
      SELECT document.status, document.visibility, file.revision_no,
        (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest
          WHERE latest.document_id = file.document_id) AS latest_revision
      FROM v9.secretariat_document_files AS file
      INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
      WHERE file.asset_id = ${id}
      LIMIT 1
    `;
    const linked = rowsFromResult<{ status: string; visibility: string; revision_no: number; latest_revision: number }>(linkedDocument)[0];
    if (linked && (linked.status !== "final" || linked.visibility !== "publik" || linked.revision_no !== linked.latest_revision)) return missing();

    const inlineRequested = new URL(request.url).searchParams.get("disposition") === "inline";
    const inline = inlineRequested && (
      asset.mime_type === "application/pdf" || asset.mime_type.startsWith("image/")
    );
    const upstream = await fetchStoredAsset(asset);
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": asset.mime_type,
        "Content-Length": String(asset.size_bytes),
        "Content-Disposition": attachmentDisposition(asset.file_name, inline),
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.warn("[file-download] Delivery unavailable", error instanceof Error ? error.name : "UnknownError");
    return new NextResponse("Berkas sementara tidak dapat diakses.", {
      status: 503,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
}
