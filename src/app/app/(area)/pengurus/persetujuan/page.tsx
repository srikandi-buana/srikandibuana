import { excerptFromRichHtml } from "@/lib/rich-text";
import type { Metadata } from "next";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { Card, CardHeader, Notice,
  EmptyInline,
} from "@/components/ui";
import { type Tone } from "@/lib/tone";
import {
  createApprovalDelegation,
  revokeApprovalDelegation,
} from "@/app/actions/approval-delegations";
import { DELEGATABLE_POWERS } from "@/lib/governance";
import { PersetujuanClient, type ApprovalQueueData } from "./persetujuan-client";

export const metadata: Metadata = { title: "Persetujuan" };

interface FinanceApprovalRow {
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
}

interface MembershipApprovalRow {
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
}

interface WorkplanApprovalRow {
  id: string;
  reference_no: string;
  field_key: string;
  field_name: string;
  title: string;
  objective: string | null;
  period_start: string;
  period_end: string;
  creator_name: string | null;
  created_at: string;
}

interface DelegationRow {
  id: string;
  delegator_name: string;
  delegate_name: string;
  powers: string[];
  reason: string;
  valid_from: string;
  valid_until: string;
  revoked: boolean;
}

interface DelegationAccountRow {
  id: string;
  label: string;
}

function warnSource(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  console.warn(`[${area}] Source unavailable`, errorType);
}

export default async function PersetujuanPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  // Umpan balik aksi delegasi — sebelumnya redirect result= tidak terbaca
  // sehingga hasil simpan/cabut/cabut-delegasi tidak terlihat oleh pengguna.
  const notices: Record<string, { tone: Tone; title: string; text: string }> = {
    "delegation-created": {
      tone: "success",
      title: "Delegasi disimpan",
      text: "Delegasi persetujuan tercatat dan berlaku sesuai rentang waktu yang ditetapkan.",
    },
    "delegation-revoked": {
      tone: "neutral",
      title: "Delegasi dicabut",
      text: "Delegasi tidak lagi berlaku; persetujuan kembali ke penyetuju asal.",
    },
    "reason-required": {
      tone: "danger",
      title: "Alasan wajib diisi",
      text: "Sertakan alasan 3–500 karakter pada pembuatan atau pencabutan delegasi.",
    },
    invalid: {
      tone: "danger",
      title: "Data tidak valid",
      text: "Periksa kembali pilihan orang, kekuasaan, dan rentang waktu delegasi.",
    },
    stale: {
      tone: "warning",
      title: "Data sudah berubah",
      text: "Item yang Anda sentuh sudah diubah pengguna lain. Segarkan halaman lalu ulangi.",
    },
    error: {
      tone: "danger",
      title: "Gagal menyimpan",
      text: "Terjadi kesalahan saat menyimpan delegasi. Coba lagi.",
    },
  };
  const resultNotice =
    result && notices[result] ? (
      <Notice tone={notices[result].tone} title={notices[result].title}>
        {notices[result].text}
      </Notice>
    ) : null;

  const identity = await requireIdentity("organization:read");
  const canReadFinance = can(identity, "approval:read") || can(identity, "finance:journal:approve");
  const canReviewFinance = can(identity, "finance:journal:approve");
  const canReviewMembership = can(identity, "field:organisasi:review");
  const canReadMembership = canReviewMembership;
  const canApproveWorkplans = can(identity, "organization:team:approve");
  const canReadWorkplans = can(identity, "approval:read") || canApproveWorkplans;

  const empty: ApprovalQueueData = {
    currentUserId: identity.userId,
    finance: [],
    memberships: [],
    workplans: [],
    canReviewFinance,
    canReviewMembership,
    canApproveWorkplans,
    errors: [],
  };
  const data: ApprovalQueueData = { ...empty, errors: [] };

  let sql;
  try {
    sql = getV9Sql();
  } catch (reason) {
    warnSource("approval-inbox-connection", reason);
    return (<>{resultNotice}<PersetujuanClient data={{ ...data, errors: ["finance", "membership", "workplan"]}} /></>);
  }

  const jobs: Promise<void>[] = [];

  if (canReadFinance) {
    jobs.push((async () => {
      try {
        const rows = rowsFromResult<FinanceApprovalRow>(await sql`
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
          LEFT JOIN v9.user_accounts AS account
            ON account.id = journal.created_by
          LEFT JOIN v9.people AS person
            ON person.id = account.person_id
          WHERE journal.organization_id = ${identity.organizationId}
            AND journal.status = 'submitted'
          ORDER BY journal.submitted_at ASC, journal.created_at ASC
        `);
        data.finance = rows.map((row) => ({
          ...row,
          creator_name: row.creator_name ?? "Pengguna organisasi",
        }));
      } catch (reason) {
        warnSource("approval-inbox-finance", reason);
        data.errors.push("finance");
      }
    })());
  }

  if (canReadMembership) {
    jobs.push((async () => {
      try {
        const rows = rowsFromResult<MembershipApprovalRow>(await sql`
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
            interest.email,
            to_char(interest.email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at,
            to_char(interest.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at
          FROM v9.membership_interests AS interest
          WHERE interest.organization_id = ${identity.organizationId}
            AND interest.status IN ('submitted', 'under_review')
          ORDER BY interest.created_at ASC
        `);
        data.memberships = rows;
      } catch (reason) {
        warnSource("approval-inbox-membership", reason);
        data.errors.push("membership");
      }
    })());
  }

  if (canReadWorkplans) {
    jobs.push((async () => {
      try {
        const rows = rowsFromResult<WorkplanApprovalRow>(await sql`
          SELECT
            workplan.id::text AS id,
            workplan.reference_no,
            workplan.field_key,
            workplan.title,
            workplan.objective,
            to_char(workplan.period_start, 'YYYY-MM-DD') AS period_start,
            to_char(workplan.period_end, 'YYYY-MM-DD') AS period_end,
            COALESCE(person.preferred_name, person.full_name, account.email) AS creator_name,
            to_char(workplan.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at
          FROM v9.field_workplans AS workplan
          LEFT JOIN v9.user_accounts AS account
            ON account.id = workplan.created_by
          LEFT JOIN v9.people AS person
            ON person.id = account.person_id
          WHERE workplan.organization_id = ${identity.organizationId}
            AND workplan.status = 'submitted'
          ORDER BY workplan.submitted_at ASC NULLS LAST, workplan.created_at ASC
        `);
        data.workplans = rows.map((row) => ({
          ...row,
          field_name: FIELDS_BY_SLUG[row.field_key]?.shortName ?? row.field_key,
          creator_name: row.creator_name ?? "Koordinator bidang",
        }));
      } catch (reason) {
        warnSource("approval-inbox-workplan", reason);
        data.errors.push("workplan");
      }
    })());
  }

  await Promise.all(jobs);

  // Delegasi persetujuan (Blueprint 7.4) — dicatat oleh Admin/Ketua.
  const canManageDelegations = can(identity, "organization:tasks:write");
  let delegations: DelegationRow[] = [];
  let delegationAccounts: DelegationAccountRow[] = [];
  if (canManageDelegations) {
    try {
      const rows = rowsFromResult<DelegationRow>(await sql!`
        SELECT
          delegation.id::text AS id,
          COALESCE(p1.full_name, a1.email) AS delegator_name,
          COALESCE(p2.full_name, a2.email) AS delegate_name,
          delegation.powers,
          delegation.reason,
          to_char(delegation.valid_from, 'YYYY-MM-DD HH24:MI') AS valid_from,
          to_char(delegation.valid_until, 'YYYY-MM-DD HH24:MI') AS valid_until,
          delegation.revoked_at IS NOT NULL AS revoked
        FROM v9.approval_delegations AS delegation
        INNER JOIN v9.user_accounts AS a1 ON a1.id = delegation.delegator_user_id
        INNER JOIN v9.user_accounts AS a2 ON a2.id = delegation.delegate_user_id
        LEFT JOIN v9.people AS p1 ON p1.id = a1.person_id
        LEFT JOIN v9.people AS p2 ON p2.id = a2.person_id
        WHERE delegation.organization_id = ${identity.organizationId}
        ORDER BY delegation.revoked_at IS NOT NULL, delegation.valid_until DESC
        LIMIT 50
      `);
      delegations = rows;
      delegationAccounts = rowsFromResult<DelegationAccountRow>(await sql!`
        SELECT account.id::text AS id,
          CONCAT(COALESCE(person.full_name, account.email), ' — ', account.email) AS label
        FROM v9.user_accounts AS account
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE account.status = 'active'
        ORDER BY label
        LIMIT 200
      `);
    } catch (reason) {
      warnSource("approval-delegations", reason);
    }
  }

  return (
    <>
      {resultNotice}
      <PersetujuanClient data={data} />
      {canManageDelegations ? (
        <div className="mt-5 space-y-5">
          <Card>
            <CardHeader
              title="Delegasi persetujuan"
              subtitle="Tercatat, beralasan, dan dibatasi rentang waktu (Blueprint 7.4). Delegasi tidak menghapus aturan pengaju ≠ penyetuju."
            />
            {delegations.length ? (
              <div className="sb-scroll">
                <table className="sb-table min-w-[720px]">
                  <thead>
                    <tr><th>Dari</th><th>Kepada</th><th>Kekuasaan</th><th>Alasan</th><th>Berlaku</th><th>Status</th><th>Aksi</th></tr>
                  </thead>
                  <tbody>
                    {delegations.map((row) => (
                      <tr key={row.id}>
                        <td className="font-medium text-ink">{row.delegator_name}</td>
                        <td className="text-ink2">{row.delegate_name}</td>
                        <td className="text-[10.5px] text-muted">{row.powers.join(", ")}</td>
                        <td className="text-[10.5px] text-muted">{excerptFromRichHtml(row.reason)}</td>
                        <td className="whitespace-nowrap text-[10.5px] text-muted">{row.valid_from} – {row.valid_until}</td>
                        <td>
                          {row.revoked
                            ? <span className="rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold text-muted">Dicabut</span>
                            : <span className="rounded-full bg-[var(--sb-success-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--sb-success)]">Berlaku</span>}
                        </td>
                        <td>
                          {!row.revoked ? (
                            <form action={revokeApprovalDelegation} className="space-y-1">
                              <input type="hidden" name="delegation_id" value={row.id} />
                              <input name="reason" required minLength={3} maxLength={500} className="sb-input !h-7 w-[150px] text-[10px]" placeholder="Alasan pencabutan (wajib)" />
                              <button type="submit" className="sb-btn sb-btn-outline !h-7 !px-2 text-[10px]">Cabut</button>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyInline>
              Belum ada delegasi tercatat.
            </EmptyInline>
            )}
          </Card>

          <Card>
            <CardHeader title="Catat delegasi baru" subtitle="Semua isian wajib; kekuasaan dibatasi daftar persetujuan resmi" />
            <form action={createApprovalDelegation} className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
              <label className="block text-[11px] font-semibold text-ink2">
                Dari (pemegang kewenangan)
                <select name="delegator_user_id" required className="sb-input mt-1 !h-9 text-[11px]">
                  <option value="">— pilih —</option>
                  {delegationAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.label}</option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-ink2">
                Kepada (penerima delegasi)
                <select name="delegate_user_id" required className="sb-input mt-1 !h-9 text-[11px]">
                  <option value="">— pilih —</option>
                  {delegationAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.label}</option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-ink2">
                Mulai berlaku
                <input type="datetime-local" name="valid_from" required className="sb-input mt-1 !h-9 text-[11px]" />
              </label>
              <label className="block text-[11px] font-semibold text-ink2">
                Berakhir
                <input type="datetime-local" name="valid_until" required className="sb-input mt-1 !h-9 text-[11px]" />
              </label>
              <fieldset className="sm:col-span-2">
                <legend className="text-[11px] font-semibold text-ink2">Kekuasaan yang didelegasikan</legend>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
                  {DELEGATABLE_POWERS.map((power) => (
                    <label key={power} className="flex items-center gap-1.5 text-[10.5px] text-ink2">
                      <input type="checkbox" name="powers" value={power} />
                      {power}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block text-[11px] font-semibold text-ink2 sm:col-span-2">
                Alasan delegasi (wajib)
                <input name="reason" required minLength={3} maxLength={500} className="sb-input mt-1 !h-9 text-[11px]" placeholder="mis. Ketua dinas luar kota pada tanggal …" />
              </label>
              <div className="sm:col-span-2">
                <button type="submit" className="sb-btn sb-btn-primary !h-9 !px-4 text-[11px]">Catat delegasi</button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}
    </>
  );
}
