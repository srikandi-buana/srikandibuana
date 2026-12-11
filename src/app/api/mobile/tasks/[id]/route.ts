import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { kirimPushMobileKePengguna } from "@/lib/mobile-push";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function unauthorized() {
  return NextResponse.json(
    { ok: false, pesan: "Sesi perangkat tidak valid atau sudah kedaluwarsa." },
    { status: 401, headers: NO_STORE }
  );
}

function badRequest(pesan: string, status = 400) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

type RouteContext = { params: Promise<{ id: string }> };

/** Member updates only their own assigned task status (belum->proses, proses->selesai). */
export async function PATCH(request: Request, context: RouteContext) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(authorization)) {
    return unauthorized();
  }

  const identity = await getIdentity();
  if (!identity) return unauthorized();
  if (!can(identity, "member:self")) {
    return NextResponse.json(
      { ok: false, pesan: "Akses pembaruan tugas ini tidak tersedia untuk akun Anda." },
      { status: 403, headers: NO_STORE }
    );
  }

  const { id: rawId } = await context.params;
  const id = String(rawId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return badRequest("Identitas tugas tidak valid.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Format permintaan tidak valid.");
  }
  const nextStatus = (body as { status?: unknown })?.status;
  if (nextStatus !== "proses" && nextStatus !== "selesai") {
    return badRequest("Status tugas tidak dikenali.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; status: string; field_key: string; title: string; reference_no: string; created_by: string | null }>(await sql`
      WITH changed AS (
        UPDATE v9.field_tasks
        SET
          status = ${nextStatus},
          completed_at = CASE WHEN ${nextStatus} = 'selesai' THEN now() ELSE NULL END,
          updated_by = ${identity.userId},
          updated_at = now()
        WHERE id = ${id}
          AND organization_id = ${identity.organizationId}
          AND assigned_to_user_id = ${identity.userId}
          AND EXISTS (
            SELECT 1
            FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person
              ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership
              ON membership.person_id = person.id
            WHERE account.id = ${identity.userId}
              AND account.status = 'active'
              AND person.status = 'active'
              AND membership.organization_id = ${identity.organizationId}
              AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          )
          AND (
            (status = 'belum' AND ${nextStatus} = 'proses')
            OR (status = 'proses' AND ${nextStatus} = 'selesai')
          )
        RETURNING id, organization_id, field_key, reference_no, title, status, created_by
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          changed.organization_id,
          ${identity.userId},
          'member_task.status.' || changed.status,
          'field_task',
          changed.id::text,
          jsonb_build_object(
            'reference_no', changed.reference_no,
            'field_key', changed.field_key,
            'title', changed.title,
            'status', changed.status,
            'source', 'mobile'
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id, changed.status, changed.field_key, changed.title, changed.reference_no, changed.created_by::text AS created_by
      FROM changed
      INNER JOIN audit ON true
    `);

    if (!rows[0]) {
      return NextResponse.json({
        ok: false,
        pesan: "Status tidak berubah. Tugas mungkin sudah ditutup, belum bisa dipindahkan ke status ini, atau tidak ditugaskan kepada akun Anda."
      }, { status: 409, headers: NO_STORE });
    }

    revalidatePath("/app/anggota");
    revalidatePath("/app/anggota/tugas");
    revalidatePath("/app/pengurus/tugas");
    revalidatePath(`/app/bidang/${rows[0].field_key}/tugas`);

    const row = rows[0];
    if (row.created_by && row.created_by !== identity.userId) {
      void (async () => {
        try {
          const actor = identity.name || "Anggota";
          const statusText = row.status === "selesai" ? "menandai selesai" : "mulai mengerjakan";
          await kirimPushMobileKePengguna(row.created_by!, {
            title: "Pembaruan tugas · Srikandi Buana",
            body: `${actor} ${statusText}: ${(row.reference_no ? row.reference_no + " · " : "") + row.title}`.slice(0, 180),
            route: `/tasks?taskId=${row.id}`,
            channelId: "default"
          });
        } catch {
          /* push tidak pernah menggagalkan aksi */
        }
      })();
    }

    return NextResponse.json({
      ok: true,
      task: row,
      pesan: nextStatus === "proses" ? "Tugas ditandai sedang dikerjakan." : "Tugas berhasil ditandai selesai."
    }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-status] Update failed", safeErrorName(reason));
    return NextResponse.json({
      ok: false,
      pesan: "Status tugas belum dapat disimpan. Silakan coba kembali."
    }, { status: 500, headers: NO_STORE });
  }
}
