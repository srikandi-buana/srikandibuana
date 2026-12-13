import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type DecisionType = "finance" | "membership" | "workplan";
type Decision = "under_review" | "approved" | "rejected";

function fail(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function validBearer(request: Request) {
  return /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");
}

function safeErrorName(reason: unknown) {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function validChoice(type: unknown, decision: unknown): type is DecisionType {
  if (type === "finance") return decision === "approved" || decision === "rejected";
  if (type === "membership") return decision === "under_review" || decision === "approved" || decision === "rejected";
  if (type === "workplan") return decision === "approved";
  return false;
}

/** Mobile decisions mirror the web approval actions; each update and audit event share one SQL statement. */
export async function POST(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "organization:read")) return fail(403, "Akses organisasi tidak tersedia untuk akun ini.");

  let body: { type?: unknown; id?: unknown; decision?: unknown; reviewNote?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }

  const rawType = body.type;
  const rawDecision = body.decision;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim() : "";
  if (!validChoice(rawType, rawDecision) || !UUID_RE.test(id)) return fail(400, "Jenis keputusan atau identitas item tidak valid.");
  const type = rawType;
  const decision = rawDecision as Decision;

  if (type === "finance") {
    if (!can(identity, "finance:journal:approve")) return fail(403, "Anda tidak memiliki kewenangan meninjau jurnal keuangan.");
    if ((decision === "rejected" && reviewNote.length < 3) || reviewNote.length > 2000) {
      return fail(400, "Alasan penolakan jurnal wajib 3–2000 karakter.");
    }
  } else if (type === "membership") {
    if (!can(identity, "field:organisasi:review")) return fail(403, "Anda tidak memiliki kewenangan meninjau pengajuan anggota.");
    if (reviewNote.length > 1000) return fail(400, "Catatan peninjauan maksimal 1000 karakter.");
  } else {
    if (!can(identity, "organization:team:approve")) return fail(403, "Anda tidak memiliki kewenangan menyetujui rencana bidang.");
    if (reviewNote.length < 3 || reviewNote.length > 1000) return fail(400, "Alasan persetujuan wajib 3–1000 karakter.");
  }

  let sql;
  try {
    sql = getV9Sql();
  } catch (reason) {
    console.warn("[mobile-approval-decision] Database unavailable", safeErrorName(reason));
    return fail(503, "Keputusan belum dapat disimpan. Coba lagi.");
  }

  try {
    if (type === "finance") {
      const result = await sql`
        WITH updated AS (
          UPDATE v9.finance_journals AS journal
          SET
            status = ${decision},
            approved_by = CASE WHEN ${decision} = 'approved' THEN ${identity.userId}::uuid ELSE NULL END,
            approved_at = CASE WHEN ${decision} = 'approved' THEN now() ELSE NULL END,
            rejected_by = CASE WHEN ${decision} = 'rejected' THEN ${identity.userId}::uuid ELSE NULL END,
            rejected_at = CASE WHEN ${decision} = 'rejected' THEN now() ELSE NULL END,
            review_note = CASE WHEN ${decision} = 'rejected' THEN ${reviewNote} ELSE NULL END,
            updated_at = now()
          WHERE journal.id = ${id}
            AND journal.organization_id = ${identity.organizationId}
            AND journal.status = 'submitted'
            AND journal.created_by <> ${identity.userId}
            AND (
              ${decision} = 'rejected'
              OR journal.source_type = 'reversal'
              OR NOT EXISTS (
                SELECT 1
                FROM v9.finance_journal_lines AS line
                INNER JOIN v9.finance_cash_accounts AS cash_account
                  ON cash_account.organization_id = line.organization_id
                  AND cash_account.ledger_account_id = line.account_id
                WHERE line.organization_id = journal.organization_id
                  AND line.journal_id = journal.id
                  AND cash_account.status <> 'active'
              )
            )
          RETURNING journal.id, journal.organization_id, journal.reference_no, journal.status,
            journal.created_by, journal.approved_by, journal.rejected_by, journal.review_note,
            journal.total_debit, journal.total_credit
        ),
        audit AS (
          INSERT INTO v9.audit_events (
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT organization_id, ${identity.userId}, 'finance_journal.' || status,
            'finance_journal', id::text,
            jsonb_build_object('reference_no', reference_no, 'status', status,
              'created_by', created_by, 'approved_by', approved_by,
              'rejected_by', rejected_by, 'review_note', review_note,
              'total_debit', total_debit, 'total_credit', total_credit)
          FROM updated
          RETURNING id
        )
        SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
      `;
      if (rowsFromResult<{ id: string }>(result).length !== 1) {
        return fail(409, "Jurnal berubah, sudah diputuskan, dibuat oleh akun Anda, atau belum memenuhi aturan persetujuan.");
      }
      revalidatePath("/app/pengurus/persetujuan");
      revalidatePath("/app/keuangan");
      revalidatePath("/app/keuangan/jurnal");
      revalidatePath("/app/keuangan/bagan-akun");
      revalidatePath("/app/keuangan/kas-bank");
      revalidatePath("/app/keuangan/anggaran");
      revalidatePath("/app/keuangan/iuran");
      revalidatePath("/app/keuangan/penerimaan");
      revalidatePath("/app/keuangan/pembayaran");
      revalidatePath("/app/keuangan/buku-besar");
      revalidatePath("/app/keuangan/neraca-saldo");
      revalidatePath("/app/keuangan/laporan");
      revalidatePath("/app/keuangan/pengaturan");
    } else if (type === "membership") {
      const result = await sql`
        WITH target AS (
          SELECT *
          FROM v9.membership_interests
          WHERE id = ${id}
            AND organization_id = ${identity.organizationId}
            AND status IN ('submitted', 'under_review')
            AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = ${identity.organizationId} AND status = 'active')
          FOR UPDATE
        ),
        organization AS (
          SELECT id FROM v9.organizations
          WHERE id = ${identity.organizationId} AND status = 'active'
          LIMIT 1
        ),
        matched_person AS (
          SELECT target.id AS interest_id, target.applicant_name, target.phone, target.address,
            target.email, target.email_verified_at, matched.id AS person_id
          FROM target
          LEFT JOIN LATERAL (
            SELECT person.id
            FROM v9.people AS person
            WHERE lower(person.full_name) = lower(target.applicant_name)
              AND person.phone = target.phone
              AND EXISTS (
                SELECT 1 FROM v9.memberships
                WHERE person_id = person.id AND organization_id = ${identity.organizationId}
              )
            ORDER BY person.created_at DESC
            LIMIT 1
          ) AS matched ON true
        ),
        inserted_person AS (
          INSERT INTO v9.people (full_name, phone, address, email, email_verified_at, status)
          SELECT applicant_name, phone, address, email, email_verified_at, 'active'
          FROM matched_person
          WHERE person_id IS NULL AND ${decision} = 'approved'
          RETURNING id
        ),
        updated_person AS (
          UPDATE v9.people AS person
          SET
            email = CASE
              WHEN matched.email IS NOT NULL AND (matched.email_verified_at IS NOT NULL OR person.email IS NULL)
                THEN matched.email
              ELSE person.email
            END,
            email_verified_at = COALESCE(matched.email_verified_at, person.email_verified_at),
            updated_at = now()
          FROM matched_person AS matched
          WHERE person.id = matched.person_id
            AND matched.person_id IS NOT NULL
            AND ${decision} = 'approved'
            AND matched.email IS NOT NULL
          RETURNING person.id
        ),
        resolved_person AS (
          SELECT person_id AS id FROM matched_person WHERE person_id IS NOT NULL
          UNION ALL
          SELECT id FROM inserted_person
        ),
        existing_membership AS (
          SELECT membership.id
          FROM v9.memberships AS membership
          INNER JOIN resolved_person AS person ON person.id = membership.person_id
          CROSS JOIN organization
          WHERE membership.organization_id = organization.id
            AND membership.status IN ('pending', 'active')
          ORDER BY membership.created_at DESC
          LIMIT 1
        ),
        inserted_membership AS (
          INSERT INTO v9.memberships (organization_id, person_id, status, valid_from)
          SELECT organization.id, person.id, 'pending', NULL::date
          FROM resolved_person AS person
          CROSS JOIN organization
          WHERE ${decision} = 'approved'
            AND NOT EXISTS (SELECT 1 FROM existing_membership)
          RETURNING id, person_id, organization_id
        ),
        updated_interest AS (
          UPDATE v9.membership_interests AS interest
          SET status = ${decision}, reviewed_by = ${identity.userId}, reviewed_at = now(),
            review_note = NULLIF(${reviewNote}, ''), updated_at = now()
          FROM target
          WHERE interest.id = target.id
          RETURNING interest.id, interest.reference_no, interest.status
        ),
        audit AS (
          INSERT INTO v9.audit_events (
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT organization.id, ${identity.userId}, 'membership_interest.' || updated_interest.status,
            'membership_interest', updated_interest.id::text,
            jsonb_build_object('reference_no', updated_interest.reference_no,
              'status', updated_interest.status,
              'membership_id', COALESCE(
                (SELECT id FROM inserted_membership LIMIT 1),
                (SELECT id FROM existing_membership LIMIT 1)
              ))
          FROM updated_interest CROSS JOIN organization
          RETURNING id
        )
        SELECT updated_interest.id::text AS id FROM updated_interest INNER JOIN audit ON true
      `;
      if (rowsFromResult<{ id: string }>(result).length !== 1) {
        return fail(409, "Pengajuan berubah, sudah diproses, atau organisasi tidak aktif. Muat ulang antrean.");
      }
      revalidatePath("/app/bidang/organisasi/pengajuan");
      revalidatePath("/app/pengurus/anggota");
      revalidatePath("/app/pengurus/persetujuan");
    } else {
      const result = await sql`
        WITH updated AS (
          UPDATE v9.field_workplans
          SET status = 'approved', approved_by = ${identity.userId}, approved_at = now(),
            updated_by = ${identity.userId}, updated_at = now()
          WHERE id = ${id}
            AND organization_id = ${identity.organizationId}
            AND status = 'submitted'
            AND created_by IS DISTINCT FROM ${identity.userId}
          RETURNING id, organization_id, field_key, reference_no, title, status, approved_by, approved_at
        ),
        audit AS (
          INSERT INTO v9.audit_events (
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT updated.organization_id, ${identity.userId}, 'field_workplan.approved',
            'field_workplan', updated.id::text,
            jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
              'title', updated.title, 'status', updated.status, 'approved_by', updated.approved_by,
              'approved_at', updated.approved_at, 'review_note', NULLIF(${reviewNote}, ''))
          FROM updated
          RETURNING id
        )
        SELECT updated.id::text AS id, updated.field_key
        FROM updated INNER JOIN audit ON true
      `;
      const changed = rowsFromResult<{ id: string; field_key: string }>(result)[0];
      if (!changed) return fail(409, "Rencana berubah, sudah diputuskan, atau diajukan oleh akun Anda. Muat ulang antrean.");
      revalidatePath("/app/pengurus/persetujuan");
      revalidatePath(`/app/bidang/${changed.field_key}/rencana`);
      revalidatePath(`/app/bidang/${changed.field_key}`);
    }

    return NextResponse.json({ ok: true, pesan: "Keputusan berhasil disimpan dan dicatat." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-approval-decision] Update failed", safeErrorName(reason));
    return fail(500, "Keputusan belum dapat disimpan. Periksa data dan coba lagi.");
  }
}
