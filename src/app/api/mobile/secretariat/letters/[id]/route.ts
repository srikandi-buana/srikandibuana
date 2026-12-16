import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isLetterDate } from "@/lib/secretariat-letter-input";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

type LetterResult = { id: string; reference_no: string; status: "baru" | "diproses" | "selesai" };

function bearer(request: Request) {
  return /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}

function safeErrorName(error: unknown) {
  return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError";
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Surat tidak ditemukan.");
  const token = bearer(request);
  if (!token) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:letters:write")) return fail(403, "Akun ini tidak berwenang mengubah surat.");

  let rawBody: string;
  try { rawBody = await request.text(); }
  catch { return fail(400, "Data perubahan surat tidak valid."); }
  if (new TextEncoder().encode(rawBody).byteLength > 12_000) return fail(413, "Data perubahan surat terlalu besar.");
  let body: unknown;
  try { body = JSON.parse(rawBody); }
  catch { return fail(400, "Data perubahan surat tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Data perubahan surat tidak valid.");
  const input = body as Record<string, unknown>;
  const action = typeof input.action === "string" ? input.action : "";
  if (action !== "advance" && action !== "correct") return fail(400, "Aksi surat tidak dikenali.");

  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const sql = getV9Sql();
    if (action === "advance") {
      const next = typeof input.next === "string" ? input.next : "";
      if (next !== "diproses" && next !== "selesai") return fail(400, "Status surat berikutnya tidak valid.");
      const result = await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        ), target AS MATERIALIZED (
          SELECT letter.id, letter.status FROM v9.secretariat_letters AS letter
          CROSS JOIN request_context
          WHERE letter.id = ${id}::uuid AND letter.organization_id = ${identity.organizationId}
          FOR UPDATE OF letter
        ), allowed_transition AS (
          SELECT id FROM target
          WHERE (status = 'baru' AND ${next} = 'diproses')
             OR (status = 'diproses' AND ${next} = 'selesai')
        ), updated AS (
          UPDATE v9.secretariat_letters AS letter
          SET status = ${next}, updated_by = ${identity.userId}, updated_at = now(),
            completed_at = CASE WHEN ${next} = 'selesai' THEN now() ELSE NULL END
          FROM allowed_transition
          WHERE letter.id = allowed_transition.id
          RETURNING letter.id::text AS id, letter.reference_no, letter.status, letter.organization_id
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT updated.organization_id, ${identity.userId}, 'secretariat_letter.status.' || updated.status,
            'secretariat_letter', updated.id, jsonb_build_object('reference_no', updated.reference_no, 'status', updated.status)
          FROM updated RETURNING id
        )
        SELECT updated.id, updated.reference_no, updated.status
        FROM updated INNER JOIN audit ON true
      `;
      const updated = rowsFromResult<LetterResult>(result)[0];
      if (!updated) return fail(409, "Transisi tidak diizinkan atau surat tidak ditemukan di organisasi aktif.");
      return NextResponse.json({ ok: true, letter: updated, pesan: "Status surat berhasil diperbarui." }, { headers: NO_STORE });
    }

    const version = typeof input.version === "string" ? input.version.trim() : "";
    const subject = typeof input.subject === "string" ? input.subject.trim().replace(/\s+/g, " ") : "";
    const counterpart = typeof input.counterpart === "string" ? input.counterpart.trim().replace(/\s+/g, " ") : "";
    const number = typeof input.number === "string" ? input.number.trim() : "";
    const assignee = typeof input.assignee === "string" ? input.assignee.trim() : "";
    const letterDate = typeof input.letterDate === "string" ? input.letterDate.trim() : "";
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (!version || version.length > 64 || !Number.isFinite(Date.parse(version)) ||
        subject.length < 3 || subject.length > 300 || counterpart.length < 2 || counterpart.length > 200 ||
        number.length > 100 || /[\r\n]/.test(number) || assignee.length < 2 || assignee.length > 120 ||
        !isLetterDate(letterDate) || reason.length < 10 || reason.length > 1000) {
      return fail(400, "Periksa data koreksi dan berikan alasan 10–1000 karakter.");
    }
    const result = await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), before_row AS MATERIALIZED (
        SELECT letter.* FROM v9.secretariat_letters AS letter
        CROSS JOIN request_context
        WHERE letter.organization_id = ${identity.organizationId} AND letter.id = ${id}::uuid
          AND letter.updated_at = ${version}::timestamptz AND letter.status IN ('baru', 'diproses')
        FOR UPDATE OF letter
      ), changed AS (
        UPDATE v9.secretariat_letters AS letter
        SET subject = ${subject}, counterpart = ${counterpart}, number = NULLIF(${number}, ''),
          assignee_label = ${assignee}, letter_date = ${letterDate}::date,
          updated_by = ${identity.userId}, updated_at = clock_timestamp()
        FROM before_row
        WHERE letter.id = before_row.id AND letter.organization_id = before_row.organization_id
          AND letter.updated_at = before_row.updated_at
          AND (letter.subject, letter.counterpart, letter.number, letter.assignee_label, letter.letter_date)
            IS DISTINCT FROM (${subject}, ${counterpart}, NULLIF(${number}, ''), ${assignee}, ${letterDate}::date)
        RETURNING letter.id::text AS id, letter.reference_no, letter.status, letter.organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'secretariat_letter.corrected', 'secretariat_letter', changed.id,
          jsonb_build_object('number', before_row.number, 'subject', before_row.subject, 'counterpart', before_row.counterpart,
            'assignee', before_row.assignee_label, 'letter_date', before_row.letter_date),
          jsonb_build_object('number', NULLIF(${number}::text, ''), 'subject', ${subject}::text, 'counterpart', ${counterpart}::text,
            'assignee', ${assignee}::text, 'letter_date', ${letterDate}::date, 'reason', ${reason}::text)
        FROM changed INNER JOIN before_row ON before_row.id::text = changed.id
        RETURNING id
      )
      SELECT changed.id, changed.reference_no, changed.status
      FROM changed INNER JOIN audit ON true
    `;
    const corrected = rowsFromResult<LetterResult>(result)[0];
    if (!corrected) return fail(409, "Koreksi tidak disimpan: versi berubah, surat selesai, atau data tidak berubah.");
    return NextResponse.json({ ok: true, letter: corrected, pesan: "Koreksi surat tercatat bersama audit." }, { headers: NO_STORE });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "23505") return fail(409, "Nomor surat ini sudah tercatat untuk arah yang sama.");
    console.warn("[mobile-secretariat-letters] Update failed", safeErrorName(error));
    return fail(503, "Perubahan surat belum dapat disimpan. Coba lagi.");
  }
}
