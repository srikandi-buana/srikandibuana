import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Kunci tindakan audit: huruf kecil berpoin, mis. `user.account.status.changed`. */
const AKSI = /^[a-z][a-z0-9_.-]{0,63}$/;

/**
 * Jejak audit organisasi untuk super admin mobile. Hanya peristiwa
 * organisasi ini; aktor ditampilkan sebagai nama (tanpa kredensial).
 * Guard: izin `membership:activate`.
 */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "membership:activate")) return fail(403, "Log audit tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const aksi = (params.get("action") ?? "").trim();
  const rawOffset = params.get("offset") ?? "0";
  const rawLimit = params.get("limit") ?? "30";
  const offset = Number(rawOffset), limit = Number(rawLimit);
  if ((aksi !== "" && !AKSI.test(aksi)) ||
      !/^\d{1,6}$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000 ||
      !/^\d{1,2}$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail(400, "Filter atau halaman log audit tidak valid.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; action: string; entity_type: string; entity_id: string;
      actor_name: string | null; occurred_at: string; after_state: unknown;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT event.id::text AS id, event.action, event.entity_type, event.entity_id,
        COALESCE(person.preferred_name, person.full_name, account.email, 'Sistem') AS actor_name,
        event.occurred_at::text AS occurred_at,
        event.after_state
      FROM v9.audit_events AS event
      LEFT JOIN v9.user_accounts AS account ON account.id = event.actor_user_id
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      CROSS JOIN request_context
      WHERE event.organization_id = ${identity.organizationId}
        AND (${aksi} = '' OR event.action = ${aksi})
      ORDER BY event.occurred_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);
    return NextResponse.json({
      ok: true,
      events: rows.map((row) => ({
        id: row.id,
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        actorName: row.actor_name,
        occurredAt: row.occurred_at,
        afterState: row.after_state,
      })),
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-admin-audit] Query failed", error instanceof Error ? error.name : "UnknownError");
    return fail(503, "Log audit belum dapat dimuat. Periksa koneksi lalu coba kembali.");
  }
}
