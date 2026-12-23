import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getIdentity, getIdentityFromBearer, can, SESSION_COOKIE } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";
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

async function canReadAsset(asset: StoredAssetRow, identity: Awaited<ReturnType<typeof getIdentity>>, tokenHash: string | null) {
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
        SELECT 1 FROM v9.messages_attachments AS l
        INNER JOIN v9.messages AS m ON m.id = l.message_id
        INNER JOIN v9.messages_participants AS p
          ON p.thread_id = m.thread_id AND p.user_id = ${identity.userId} AND p.left_at IS NULL
        WHERE l.asset_id = ${asset.id}
        UNION
        SELECT 1 FROM v9.messages_threads AS c
        INNER JOIN v9.messages_participants AS p2
          ON p2.thread_id = c.id AND p2.user_id = ${identity.userId} AND p2.left_at IS NULL
        WHERE c.photo_asset_id = ${asset.id}
      ) AS ada
    `);
    return Boolean(rows[0]?.ada);
  }
  // Citra lahan (langkah 50): kewenangan baca mengikuti bidang pada capture
  // yang menambatkan aset — sama dengan guard konsol citra (`field:<bidang>:read`).
  if (asset.category === "citra-lahan") {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ field_key: string }>(await sql`
      SELECT field_key FROM v9.field_imagery_captures WHERE asset_id = ${asset.id} LIMIT 1
    `);
    const fieldKey = rows[0]?.field_key ?? asset.scope_ref;
    return !!fieldKey && can(identity, `field:${fieldKey}:read`);
  }
  // Bukti bayar digital (langkah 51): pengunggah + penerima klaim yang berwenang.
  if (asset.category === "bukti-bayar") {
    return can(identity, "files:read") &&
      (can(identity, "field:usaha:business:write") || asset.uploaded_by === identity.userId);
  }
  // Gambar QRIS kanal: terlihat bagi pembaca bidang usaha.
  if (asset.category === "qris") {
    return can(identity, "field:usaha:read");
  }
  if (asset.category === "task_attachment") {
    if (!tokenHash || !can(identity, "files:read")) return false;
    const manageableFields = Object.keys(FIELDS_BY_SLUG).filter((fieldKey) => can(identity, `field:${fieldKey}:*`));
    const sql = getV9Sql();
    const rows = rowsFromResult<{ allowed: boolean }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT EXISTS (
        SELECT 1 FROM v9.field_task_attachments AS link
        INNER JOIN v9.field_tasks AS task ON task.id = link.task_id AND task.organization_id = link.organization_id
        CROSS JOIN request_context
        WHERE link.file_asset_id = ${asset.id} AND link.organization_id = ${identity.organizationId}
          AND task.organization_id = ${identity.organizationId}
          AND (
            (task.assigned_to_user_id = ${identity.userId} AND ${can(identity, "member:self")} AND EXISTS (
              SELECT 1 FROM v9.user_accounts AS account
              INNER JOIN v9.people AS person ON person.id = account.person_id
              INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
              WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
                AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
                AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            ))
            OR ${can(identity, "organization:tasks:write")}
            OR task.field_key = ANY(${manageableFields}::text[])
          )
      ) AS allowed
    `);
    return Boolean(rows[0]?.allowed);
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
  const authorization = request.headers.get("authorization");
  const bearer = authorization === null ? null : /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization)?.[1] ?? null;
  const token = authorization !== null ? bearer : (await cookies()).get(SESSION_COOKIE)?.value ?? null;
  const tokenHash = token ? createHash("sha256").update(token).digest("hex") : null;

  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT asset.*
      FROM v9.file_assets AS asset
      WHERE asset.id = ${id} AND asset.status = 'active'
      LIMIT 1
    `;
    const asset = rowsFromResult<StoredAssetRow>(result)[0];
    const identity = authorization !== null
      ? (bearer ? await getIdentityFromBearer(bearer, request.headers.get("x-sb-context") ?? undefined) : null)
      : await getIdentity();
    if (!asset || !(await canReadAsset(asset, identity, tokenHash))) return missing();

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
