import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { BankReconciliationPanel, type KandidatOpsi, type MutasiTampil } from "@/components/keuangan/bank-reconciliation-panel";
import { cariKandidat, type KandidatJurnal, type MutasiUntukPasang } from "@/lib/bank-reconciliation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity, type AppIdentity } from "@/lib/session";

export const metadata: Metadata = { title: "Rekonsiliasi bank" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function RekonsiliasiBankPage({ params }: { params: Promise<{ cashAccountId: string }> }) {
  const identity: AppIdentity = await requireIdentity("finance:read");
  const canManage = can(identity, "finance:accounts:write");
  const { cashAccountId } = await params;
  if (!UUID.test(cashAccountId)) notFound();

  const sql = getV9Sql();
  const akunRows = rowsFromResult<{
    id: string; account_kind: string; display_name: string; ledger_account_id: string;
    ledger_name: string; ledger_balance: string | null;
  }>(await sql`
    SELECT cash.id::text, cash.account_kind, cash.display_name, cash.ledger_account_id::text,
      account.account_name AS ledger_name, account.current_balance::text AS ledger_balance
    FROM v9.finance_cash_accounts AS cash
    INNER JOIN v9.finance_accounts AS account ON account.id = cash.ledger_account_id
    WHERE cash.id = ${cashAccountId} AND cash.organization_id = ${identity.organizationId}
  `);
  const akun = akunRows[0];
  if (!akun) notFound();

  const mutasiRows = rowsFromResult<{
    id: string; tanggal: string; deskripsi: string; referensi: string | null;
    arah: "masuk" | "keluar"; nilai: string; status: MutasiTampil["status"];
    skip_reason: string | null; matched_label: string | null;
  }>(await sql`
    SELECT
      mutation.id::text,
      mutation.mutation_date::text AS tanggal,
      mutation.description AS deskripsi,
      mutation.referensi,
      mutation.direction AS arah,
      mutation.amount::text AS nilai,
      mutation.status,
      mutation.skip_reason,
      CASE WHEN journal.id IS NULL THEN NULL ELSE left(
        COALESCE(journal.reference_no, '') || ' · ' || COALESCE(NULLIF(journal.description, ''), '') ||
        CASE WHEN COALESCE(line.memo, '') <> '' THEN ' · ' || line.memo ELSE '' END, 180
      ) END AS matched_label
    FROM v9.bank_statement_mutations AS mutation
    LEFT JOIN v9.finance_journal_lines AS line ON line.id = mutation.matched_journal_line_id
    LEFT JOIN v9.finance_journals AS journal ON journal.id = line.journal_id
    WHERE mutation.organization_id = ${identity.organizationId} AND mutation.cash_account_id = ${cashAccountId}
    ORDER BY mutation.mutation_date DESC, mutation.created_at DESC, mutation.id DESC
  `);

  const lineRows = rowsFromResult<KandidatJurnal & { journal_date: string; nilai: number }>(await sql`
    SELECT
      line.id::text AS "lineId",
      journal.journal_date::text AS tanggal,
      CASE WHEN line.debit > 0 THEN 'masuk' ELSE 'keluar' END AS arah,
      COALESCE(NULLIF(line.debit, 0), line.credit)::float8 AS nilai,
      left(COALESCE(journal.reference_no, '') || ' · ' || COALESCE(NULLIF(journal.description, ''), line.memo, 'Jurnal terposting'), 140) AS label
    FROM v9.finance_journal_lines AS line
    INNER JOIN v9.finance_journals AS journal
      ON journal.id = line.journal_id AND journal.organization_id = line.organization_id
    WHERE line.organization_id = ${identity.organizationId}
      AND line.account_id = ${akun.ledger_account_id}
      AND journal.status = 'posted'
      AND NOT EXISTS (
        SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = line.id
      )
    ORDER BY journal.journal_date DESC
    LIMIT 400
  `);
  const lines: KandidatJurnal[] = lineRows.map((row) => ({ ...row, tanggal: row.tanggal.slice(0, 10), nilai: Number(row.nilai) }));

  const mutations: MutasiTampil[] = mutasiRows.map((row) => {
    const dasar: MutasiUntukPasang = {
      id: row.id,
      tanggal: row.tanggal.slice(0, 10),
      arah: row.arah,
      nilai: Number(row.nilai),
    };
    const kandidat: KandidatOpsi[] = row.status === "terbuka"
      ? cariKandidat(dasar, lines, 92).slice(0, 8).map((item) => ({ id: item.lineId, label: item.label }))
      : [];
    return {
      id: row.id,
      tanggal: row.tanggal.slice(0, 10),
      deskripsi: row.deskripsi,
      referensi: row.referensi ?? "",
      arah: row.arah,
      nilai: Number(row.nilai),
      status: row.status,
      skipReason: row.skip_reason,
      matchedLabel: row.matched_label,
      kandidat,
    };
  });

  const ringkasan = {
    terbuka: mutations.filter((item) => item.status === "terbuka").length,
    cocok: mutations.filter((item) => item.status === "cocok").length,
    dilewati: mutations.filter((item) => item.status === "dilewati").length,
    saldoMutasi: mutations.reduce((total, item) => total + (item.arah === "masuk" ? item.nilai : -item.nilai), 0),
  };

  return (
    <div>
      <PageHeader
        eyebrow="Keuangan"
        title="Rekonsiliasi bank"
        description="Impor mutasi rekening koran (CSV lokal) dan cocokkan dengan jurnal terposting — pencocokan tidak mengubah saldo buku besar."
      />
      <div className="mt-2">
        <Link href="/app/keuangan/kas-bank" className="sb-btn sb-btn-ghost min-h-11 text-[11px]">← Kembali ke kas & bank</Link>
      </div>
      <div className="mt-4">
        <BankReconciliationPanel
          account={{
            id: akun.id,
            displayName: akun.display_name,
            label: `${akun.account_kind === "cash" ? "Kas" : akun.account_kind === "bank" ? "Bank" : "Dompet digital"} · buku besar ${akun.ledger_name}`,
            saldoBuku: akun.ledger_balance === null ? null : new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 2 }).format(Number(akun.ledger_balance)),
          }}
          mutations={mutations}
          ringkasan={ringkasan}
          canManage={canManage}
        />
      </div>
    </div>
  );
}
