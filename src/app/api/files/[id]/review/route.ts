import { NextResponse } from "next/server";
import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  fileAssetsHasDocumentCenterColumns, fileAssetsHasReviewColumns, reviewStatusLabel,
} from "@/lib/dokumen-center";
import { isSameOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

/**
 * Alur review dokumen publik — mandat Document Center T3 (§E §I; rancangan §5).
 *
 * Transisi (HANYA untuk berkas document_class='publik' di organisasi sendiri):
 *   menunggu  --setujui(document_center:approve, pencipta≠pemverifikasi)--> disetujui
 *   menunggu/disetujui --tolak(document_center:review, catatan wajib)-----> ditolak
 *   disetujui --terbitkan(document_center:publish)------------------------> terbit
 *
 * JUJUR: status 'terbit' = SIAP untuk kanal publik. Render publik dari
 * v9.file_assets BELUM ADA sampai T8/#E8 — endpoint ini tidak membuka akses
 * publik apa pun, dan tidak ada jalur publik lain yang bertambah karenanya.
 */
function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

const ACTION_PERMISSION: Record<string, string> = {
  setujui: "document_center:approve",
  tolak: "document_center:review",
  terbitkan: "document_center:publish",
};

const ACTION_AUDIT: Record<string, string> = {
  setujui: "file.document_approved",
  tolak: "file.document_rejected",
  terbitkan: "file.document_published",
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await getIdentity();
  if (!identity) return fail("Akses review tidak diizinkan.", 403);
  const bearerAuthenticated = /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");
  if (!bearerAuthenticated && !isSameOrigin(request.headers.get("origin"), [request.headers.get("host"), request.headers.get("x-forwarded-host")])) {
    return fail("Permintaan lintas situs ditolak.", 403);
  }

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return fail("Berkas tidak ditemukan.", 404);
  }

  let body: { action?: string; note?: string };
  try {
    body = await request.json();
  } catch {
    return fail("Permintaan tidak valid.", 400);
  }
  const action = String(body.action ?? "");
  const requiredPermission = ACTION_PERMISSION[action];
  if (!requiredPermission) return fail("Aksi review tidak dikenal. Pilih setujui, tolak, atau terbitkan.", 400);
  if (!can(identity, requiredPermission)) {
    return fail("Anda tidak memegang kewenangan untuk aksi ini.", 403);
  }
  const note = String(body.note ?? "").trim().slice(0, 1000);
  if (action === "tolak" && note.length < 5) {
    return fail("Penolakan wajib disertai catatan alasan (minimal 5 karakter).", 400);
  }

  const sql = getV9Sql();
  const [reviewColumnsReady, documentColumnsReady] = await Promise.all([
    fileAssetsHasReviewColumns(sql), fileAssetsHasDocumentCenterColumns(sql),
  ]);
  if (!reviewColumnsReady || !documentColumnsReady) {
    return fail("Alur review aktif setelah migrasi 0133/0134 diterapkan dengan izin administrator.", 503);
  }

  const asset = rowsFromResult<{
    uploaded_by: string | null; document_class: string | null; review_status: string | null;
    title: string | null; file_name: string;
  }>(await sql`
    SELECT asset.uploaded_by::text AS uploaded_by, asset.document_class, asset.review_status,
      asset.title, asset.file_name
    FROM v9.file_assets AS asset
    WHERE asset.id = ${id} AND asset.organization_id = ${identity.organizationId}
      AND asset.status = 'active'
    LIMIT 1
  `)[0];
  if (!asset) return fail("Berkas tidak ditemukan.", 404);
  if (asset.document_class !== "publik") {
    return fail("Alur review hanya berlaku bagi berkas berklasifikasi Publik.", 400);
  }
  // Aturan mengikat: pencipta ≠ pemverifikasi — untuk SEMUA aksi keputusan.
  if (asset.uploaded_by && asset.uploaded_by === identity.userId) {
    return fail("Pengunggah tidak boleh memutuskan review dokumennya sendiri (aturan pencipta ≠ pemverifikasi).", 403);
  }

  const fromStatus = asset.review_status;
  let toStatus: string;
  if (action === "setujui") {
    if (fromStatus !== "menunggu") return fail("Hanya dokumen berstatus menunggu yang dapat disetujui.", 409);
    toStatus = "disetujui";
  } else if (action === "tolak") {
    if (fromStatus !== "menunggu" && fromStatus !== "disetujui") return fail("Hanya dokumen berstatus menunggu/disetujui yang dapat ditolak.", 409);
    toStatus = "ditolak";
  } else {
    if (fromStatus !== "disetujui") return fail("Hanya dokumen disetujui yang dapat diterbitkan.", 409);
    toStatus = "terbit";
  }

  const updated = rowsFromResult<{
    review_status: string; uploaded_by: string | null; title: string | null; file_name: string;
  }>(await sql`
    WITH before_update AS (
      SELECT asset.review_status
      FROM v9.file_assets AS asset
      WHERE asset.id = ${id} AND asset.organization_id = ${identity.organizationId}
    ),
    changed AS (
      UPDATE v9.file_assets AS asset
      SET review_status = ${toStatus},
          reviewed_by = ${identity.userId},
          reviewed_at = now(),
          review_note = ${note || null},
          published_at = CASE WHEN ${toStatus}::text = 'terbit' THEN now() ELSE asset.published_at END
      WHERE asset.id = ${id} AND asset.organization_id = ${identity.organizationId}
      RETURNING asset.id, asset.review_status, asset.uploaded_by::text AS uploaded_by,
        asset.title, asset.file_name
    ),
    audit AS (
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
      )
      SELECT ${identity.organizationId}, ${identity.userId}, ${ACTION_AUDIT[action]},
        'file_asset', changed.id::text,
        jsonb_build_object('review_status', (SELECT review_status FROM before_update)),
        jsonb_build_object('review_status', changed.review_status, 'note', ${note || null}::text,
          'document_class', 'publik')
      FROM changed
      RETURNING id
    )
    SELECT changed.review_status, changed.uploaded_by, changed.title, changed.file_name
    FROM changed INNER JOIN audit ON true
  `)[0];
  if (!updated) return fail("Transisi review gagal dicatat.", 502);

  // Notifikasi bersumber dari transisi yang baru saja diaudit. Pengunggah yang
  // bukan pelaku diberi tahu; push gagal tidak pernah menggagalkan review.
  const recipientId = updated.uploaded_by;
  if (recipientId && recipientId !== identity.userId) {
    void (async () => {
      try {
        const { kirimNotifikasi } = await import("@/lib/notifikasi");
        await kirimNotifikasi({
          userId: recipientId,
          organizationId: identity.organizationId,
          kind: "document_center.review_status",
          judul: "Status review dokumen · Srikandi Buana",
          isi: `Status "${updated.title || updated.file_name}" kini ${reviewStatusLabel(toStatus) ?? toStatus}.`,
          url: `/app/berkas/${id}`,
          routeMobile: "/notifications",
        });
      } catch { /* notifikasi tidak boleh menggagalkan transisi yang sudah tercatat */ }
    })();
  }

  return NextResponse.json({
    review_status: updated.review_status,
    message: updated.review_status === "terbit"
      ? "Dokumen berstatus terbit — SIAP untuk kanal publik. Kanal publiknya sendiri menyusul (T8/#E8); berkas TIDAK otomatis tampil ke publik."
      : `Status review kini: ${updated.review_status}.`,
  }, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
