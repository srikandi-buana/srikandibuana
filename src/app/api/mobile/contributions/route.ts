import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { excerptFromRichHtml } from "@/lib/rich-text";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Read-only contribution history for the signed-in account's own memberships. */
export async function GET(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Riwayat kontribusi hanya tersedia untuk anggota.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; reference_no: string; journal_date: string; description: string;
      member_number: string | null; allocation_amount: string; note: string | null;
    }>(await sql`
      SELECT allocation.id::text AS id, journal.reference_no,
        journal.journal_date::text AS journal_date, journal.description,
        membership.member_number, allocation.allocation_amount::text AS allocation_amount,
        allocation.note
      FROM v9.user_accounts AS account
      INNER JOIN v9.memberships AS membership
        ON membership.person_id = account.person_id
        AND membership.organization_id = ${identity.organizationId}
      INNER JOIN v9.finance_contribution_allocations AS allocation
        ON allocation.membership_id = membership.id
        AND allocation.organization_id = membership.organization_id
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = allocation.journal_id
        AND journal.organization_id = allocation.organization_id
        AND journal.status = 'posted'
      WHERE account.id = ${identity.userId} AND account.status = 'active'
      ORDER BY journal.journal_date DESC, allocation.created_at DESC
      LIMIT 200
    `);
    const contributions = rows.map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      journalDate: row.journal_date,
      description: excerptFromRichHtml(row.description, 240),
      memberNumber: row.member_number,
      amount: row.allocation_amount,
      note: row.note ? excerptFromRichHtml(row.note, 240) : null,
    }));
    const totalCents = rows.reduce((sum, row) => {
      const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(row.allocation_amount);
      if (!match) throw new Error("InvalidContributionAmount");
      return sum + BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
    }, 0n);
    const total = `${totalCents / 100n}.${String(totalCents % 100n).padStart(2, "0")}`;
    return NextResponse.json({ ok: true, contributions, total, limit: 200 }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-contributions] Read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Riwayat kontribusi belum dapat dimuat.");
  }
}
