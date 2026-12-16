import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isLetterDate } from "@/lib/secretariat-letter-input";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const DIRECTIONS = new Set(["semua", "masuk", "keluar"]);
const STATUSES = new Set(["semua", "baru", "diproses", "selesai"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type LetterRow = {
  id: string;
  reference_no: string;
  version: string;
  direction: "masuk" | "keluar";
  number: string | null;
  subject: string;
  counterpart: string;
  date: string;
  status: "baru" | "diproses" | "selesai";
  assignee: string;
  document_id: string | null;
};

function bearer(request: Request) {
  return /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}

function readIdentity(request: Request) {
  return bearer(request) ? getIdentity() : Promise.resolve(null);
}

function safeErrorName(error: unknown) {
  return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError";
}

/** Tenant-scoped mobile register for incoming and outgoing Secretariat letters. */
export async function GET(request: Request) {
  const token = bearer(request);
  if (!token) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await readIdentity(request);
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:read")) return fail(403, "Akses register surat tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const direction = params.get("direction") ?? "semua";
  const status = params.get("status") ?? "semua";
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const rawLimit = params.get("limit") ?? "50";
  const rawOffset = params.get("offset") ?? "0";
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  if (!DIRECTIONS.has(direction) || !STATUSES.has(status) ||
      !/^\d{1,3}$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !/^\d{1,6}$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) {
    return fail(400, "Filter register surat tidak valid.");
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<LetterRow & { total_count: number }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), visible_letters AS MATERIALIZED (
        SELECT letter.id::text AS id, letter.reference_no, letter.updated_at::text AS version,
          letter.direction, letter.number, letter.subject, letter.counterpart,
          letter.letter_date::text AS date, letter.status, letter.assignee_label AS assignee,
          generated_document.id::text AS document_id
        FROM v9.secretariat_letters AS letter
        CROSS JOIN request_context
        LEFT JOIN LATERAL (
          SELECT document.id
          FROM v9.secretariat_documents AS document
          WHERE document.organization_id = letter.organization_id
            AND document.source_letter_id = letter.id
            AND document.status <> 'arsip'
          ORDER BY document.created_at DESC
          LIMIT 1
        ) AS generated_document ON true
        WHERE letter.organization_id = ${identity.organizationId}
          AND (${direction} = 'semua' OR letter.direction = ${direction})
          AND (${status} = 'semua' OR letter.status = ${status})
          AND (${query} = '' OR letter.reference_no ILIKE ${`%${query}%`}
            OR COALESCE(letter.number, '') ILIKE ${`%${query}%`}
            OR letter.subject ILIKE ${`%${query}%`}
            OR letter.counterpart ILIKE ${`%${query}%`}
            OR letter.assignee_label ILIKE ${`%${query}%`})
      )
      SELECT visible_letters.*, count(*) OVER()::int AS total_count
      FROM visible_letters
      ORDER BY date DESC, version DESC, reference_no DESC
      LIMIT ${limit} OFFSET ${offset}
    `);
    const letters = rows.map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      version: row.version,
      direction: row.direction,
      number: row.number,
      subject: row.subject,
      counterpart: row.counterpart,
      date: row.date,
      status: row.status,
      assignee: row.assignee,
      documentId: row.document_id,
    }));
    const total = Number(rows[0]?.total_count) || 0;
    return NextResponse.json({
      ok: true,
      letters,
      total,
      page: { offset, limit, hasMore: offset + letters.length < total },
      filter: { direction, status, query, limit },
      capabilities: { read: true, write: can(identity, "secretariat:letters:write"), generate: can(identity, "secretariat:documents:write") },
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-secretariat-letters] Register unavailable", safeErrorName(error));
    return fail(503, "Register surat belum dapat dimuat. Coba lagi.");
  }
}

/** Register a letter and its audit event in one database statement. */
export async function POST(request: Request) {
  const token = bearer(request);
  if (!token) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await readIdentity(request);
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:letters:write")) return fail(403, "Akun ini tidak berwenang mendaftarkan surat.");

  let rawBody: string;
  try { rawBody = await request.text(); }
  catch { return fail(400, "Data surat tidak valid."); }
  if (new TextEncoder().encode(rawBody).byteLength > 12_000) return fail(413, "Data registrasi surat terlalu besar.");
  let body: unknown;
  try { body = JSON.parse(rawBody); }
  catch { return fail(400, "Data surat tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Data surat tidak valid.");

  const input = body as Record<string, unknown>;
  const direction = typeof input.direction === "string" ? input.direction.trim() : "";
  const subject = typeof input.subject === "string" ? input.subject.trim().replace(/\s+/g, " ") : "";
  const counterpart = typeof input.counterpart === "string" ? input.counterpart.trim().replace(/\s+/g, " ") : "";
  const number = typeof input.number === "string" ? input.number.trim() : "";
  const assignee = typeof input.assignee === "string" ? input.assignee.trim() : "";
  const letterDate = typeof input.letterDate === "string" ? input.letterDate.trim() : "";
  if (!(direction === "masuk" || direction === "keluar") || subject.length < 3 || subject.length > 300 ||
      counterpart.length < 2 || counterpart.length > 200 || number.length > 100 || /[\r\n]/.test(number) ||
      assignee.length < 2 || assignee.length > 120 || (letterDate && !isLetterDate(letterDate))) {
    return fail(400, "Periksa arah, perihal, pengirim/tujuan, penanggung jawab, nomor, dan tanggal surat.");
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), organization AS MATERIALIZED (
        SELECT id, timezone FROM v9.organizations
        WHERE id = ${identity.organizationId} AND status = 'active' LIMIT 1
      ), inserted AS (
        INSERT INTO v9.secretariat_letters (
          organization_id, direction, number, subject, counterpart, letter_date, status, assignee_label, created_by, updated_by
        )
        SELECT organization.id, ${direction}, NULLIF(${number}, ''), ${subject}, ${counterpart},
          COALESCE(NULLIF(${letterDate}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'baru', ${assignee}, ${identity.userId}, ${identity.userId}
        FROM organization CROSS JOIN request_context
        RETURNING id, reference_no, organization_id, direction, number, subject, counterpart, status, letter_date, assignee_label, updated_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId}, 'secretariat_letter.registered', 'secretariat_letter', inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no, 'direction', inserted.direction, 'number', inserted.number,
            'subject', inserted.subject, 'counterpart', inserted.counterpart, 'status', inserted.status, 'letter_date', inserted.letter_date)
        FROM inserted RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no, inserted.direction, inserted.number, inserted.subject,
        inserted.counterpart, inserted.status, inserted.letter_date::text AS date, inserted.assignee_label AS assignee,
        inserted.updated_at::text AS version
      FROM inserted INNER JOIN audit ON true
    `;
    const created = rowsFromResult<Record<string, unknown>>(result)[0];
    if (!created) return fail(503, "Organisasi belum dapat digunakan untuk menyimpan surat.");
    return NextResponse.json({ ok: true, letter: created, pesan: "Surat berhasil diregistrasi." }, { headers: NO_STORE });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "23505") return fail(409, "Nomor surat ini sudah tercatat untuk arah yang sama.");
    console.warn("[mobile-secretariat-letters] Registration failed", safeErrorName(error));
    return fail(503, "Registrasi surat belum dapat disimpan. Coba lagi.");
  }
}
