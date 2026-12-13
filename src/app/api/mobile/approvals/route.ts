import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity, can } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

type FinanceRow = {
  id: string;
  reference_no: string;
  journal_date: string;
  description: string;
  source_type: string;
  total_debit: string;
  total_credit: string;
  creator_name: string | null;
  created_by: string;
  submitted_at: string;
};

type MembershipRow = {
  id: string;
  reference_no: string;
  applicant_name: string;
  phone: string;
  address: string;
  interest_area: string | null;
  experience_level: string | null;
  message: string | null;
  status: "submitted" | "under_review";
  created_at: string;
  email: string | null;
  email_verified_at: string | null;
};

type WorkplanRow = {
  id: string;
  reference_no: string;
  field_key: string;
  title: string;
  objective: string | null;
  period_start: string;
  period_end: string;
  creator_name: string | null;
  created_at: string;
  created_by: string;
};

function jsonError(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function validBearer(request: Request): boolean {
  return /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

/** Read-only mobile approval inbox. Approval decisions remain server-authorized separately. */
export async function GET(request: Request) {
  if (!validBearer(request)) return jsonError(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return jsonError(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "organization:read")) {
    return jsonError(403, "Akses organisasi tidak tersedia untuk akun ini.");
  }

  const canReadFinance = can(identity, "approval:read") || can(identity, "finance:journal:approve");
  const canReviewMembership = can(identity, "field:organisasi:review");
  const canReadWorkplans = can(identity, "approval:read") || can(identity, "organization:team:approve");
  if (!canReadFinance && !canReviewMembership && !canReadWorkplans) {
    return jsonError(403, "Antrean persetujuan tidak tersedia untuk akun ini.");
  }

  let sql;
  try {
    sql = getV9Sql();
  } catch (reason) {
    console.warn("[mobile-approvals] Database unavailable", safeErrorName(reason));
    return jsonError(503, "Antrean persetujuan belum dapat dimuat. Coba lagi.");
  }

  const result = {
    ok: true as const,
    finance: [] as (FinanceRow & { creator_name: string })[],
    memberships: [] as MembershipRow[],
    workplans: [] as (WorkplanRow & { field_name: string; creator_name: string })[],
    permissions: {
      canReadFinance,
      canReadMembership: canReviewMembership,
      canReadWorkplans,
      canReviewFinance: can(identity, "finance:journal:approve"),
      canReviewMembership,
      canApproveWorkplans: can(identity, "organization:team:approve"),
    },
    errors: [] as ("finance" | "membership" | "workplan")[],
  };

  const jobs: Promise<void>[] = [];
  if (canReadFinance) {
    jobs.push((async () => {
      try {
        const rows = rowsFromResult<FinanceRow>(await sql!`
          SELECT
            journal.id::text AS id,
            journal.reference_no,
            to_char(journal.journal_date, 'YYYY-MM-DD') AS journal_date,
            journal.description,
            journal.source_type,
            journal.total_debit::text AS total_debit,
            journal.total_credit::text AS total_credit,
            COALESCE(person.preferred_name, person.full_name, account.email) AS creator_name,
            journal.created_by::text AS created_by,
            to_char(journal.submitted_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS submitted_at
          FROM v9.finance_journals AS journal
          LEFT JOIN v9.user_accounts AS account ON account.id = journal.created_by
          LEFT JOIN v9.people AS person ON person.id = account.person_id
          WHERE journal.organization_id = ${identity.organizationId}
            AND journal.status = 'submitted'
          ORDER BY journal.submitted_at ASC, journal.created_at ASC
        `);
        result.finance = rows.map((row) => ({ ...row, creator_name: row.creator_name ?? "Pengguna organisasi" }));
      } catch (reason) {
        console.warn("[mobile-approvals] Finance queue unavailable", safeErrorName(reason));
        result.errors.push("finance");
      }
    })());
  }

  if (canReviewMembership) {
    jobs.push((async () => {
      try {
        result.memberships = rowsFromResult<MembershipRow>(await sql!`
          SELECT
            interest.id::text AS id,
            interest.reference_no,
            interest.applicant_name,
            interest.phone,
            interest.address,
            interest.interest_area,
            interest.experience_level,
            interest.message,
            interest.status,
            to_char(interest.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at,
            interest.email,
            to_char(interest.email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at
          FROM v9.membership_interests AS interest
          WHERE interest.organization_id = ${identity.organizationId}
            AND interest.status IN ('submitted', 'under_review')
          ORDER BY interest.created_at ASC
        `);
      } catch (reason) {
        console.warn("[mobile-approvals] Membership queue unavailable", safeErrorName(reason));
        result.errors.push("membership");
      }
    })());
  }

  if (canReadWorkplans) {
    jobs.push((async () => {
      try {
        const rows = rowsFromResult<WorkplanRow>(await sql!`
          SELECT
            workplan.id::text AS id,
            workplan.reference_no,
            workplan.field_key,
            workplan.title,
            workplan.objective,
            to_char(workplan.period_start, 'YYYY-MM-DD') AS period_start,
            to_char(workplan.period_end, 'YYYY-MM-DD') AS period_end,
            COALESCE(person.preferred_name, person.full_name, account.email) AS creator_name,
            to_char(workplan.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at,
            workplan.created_by::text AS created_by
          FROM v9.field_workplans AS workplan
          LEFT JOIN v9.user_accounts AS account ON account.id = workplan.created_by
          LEFT JOIN v9.people AS person ON person.id = account.person_id
          WHERE workplan.organization_id = ${identity.organizationId}
            AND workplan.status = 'submitted'
          ORDER BY workplan.submitted_at ASC NULLS LAST, workplan.created_at ASC
        `);
        result.workplans = rows.map((row) => ({
          ...row,
          field_name: FIELDS_BY_SLUG[row.field_key]?.shortName ?? row.field_key,
          creator_name: row.creator_name ?? "Koordinator bidang",
        }));
      } catch (reason) {
        console.warn("[mobile-approvals] Workplan queue unavailable", safeErrorName(reason));
        result.errors.push("workplan");
      }
    })());
  }

  await Promise.all(jobs);
  return NextResponse.json(result, { headers: NO_STORE });
}
