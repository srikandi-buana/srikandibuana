import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");

const secretariat = read("src/app/app/(area)/sekretariat/page.tsx");
const finance = read("src/components/finance-dashboard-section.tsx");
const financeCashBank = read("src/app/app/(area)/keuangan/kas-bank/page.tsx");
const financeBudgets = read("src/app/app/(area)/keuangan/anggaran/page.tsx");
const financeJournal = read("src/components/finance-journal-section.tsx");
const financeJournalPage = read("src/app/app/(area)/keuangan/jurnal/page.tsx");
const financeBudgetComposer = read("src/components/finance-budget-composer.tsx");
const financeActions = read("src/app/actions/finance.ts");

assert.ok(
  secretariat.includes('requireIdentity("secretariat:read")') &&
  secretariat.includes("v9.membership_interests") &&
  secretariat.includes("v9.partnership_inquiries"),
  "Sekretariat dashboard must query its own tenant-scoped membership and partnership queues.",
);
assert.ok(
  secretariat.includes("membership_pending_count") &&
  secretariat.includes("membership_unverified_email_count") &&
  secretariat.includes("partnership_open_count") &&
  secretariat.includes("partnership_unverified_email_count") &&
  secretariat.includes("partnership_due_diligence_pending_count"),
  "Sekretariat dashboard must distinguish pending membership, unverified email, open partnership, and missing due diligence.",
);
assert.ok(
  secretariat.includes('href="/app/sekretariat/verifikasi"') &&
  secretariat.includes('href="/app/kemitraan"') &&
  secretariat.includes("Tinjau keanggotaan") &&
  secretariat.includes("Tinjau penjajakan"),
  "Sekretariat queue metrics must have direct, actionable destinations.",
);

assert.ok(
  finance.includes('requireIdentity("finance:read")') &&
  finance.includes('can(identity, "finance:journal:write")') &&
  finance.includes("v9.finance_journals") &&
  finance.includes("v9.finance_budgets") &&
  finance.includes("v9.finance_cash_accounts") &&
  finance.includes("v9.finance_periods"),
  "Finance dashboard must use authenticated identity and operational finance sources.",
);
assert.ok(
  finance.includes("status = 'submitted'") &&
  finance.includes("status = 'approved'") &&
  finance.includes("status = 'rejected'") &&
  finance.includes("Jurnal menunggu pemeriksaan") &&
  finance.includes("Jurnal siap posting") &&
  finance.includes("Anggaran menunggu persetujuan"),
  "Finance dashboard must separate review, post-ready, correction and budget approval queues.",
);
assert.ok(
  finance.includes("journal.status = 'posted'") &&
  finance.includes("cash.currency_code = 'IDR'") &&
  finance.includes("active_idr_ledger_balance") &&
  finance.includes("not a bank statement reconciliation") === false &&
  finance.includes("bukan rekonsiliasi rekening koran"),
  "Cash/bank ledger balance must use posted journals, keep currency units separate, and disclose that it is not a bank reconciliation.",
);
assert.ok(
  finance.includes("approved_budget_planned_total") &&
  finance.includes("approved_budget_actual_total") &&
  finance.includes("budget.status = 'approved'") &&
  finance.includes("journal.status = 'posted'"),
  "Budget actuals must be compared to approved plans and derived from posted journals.",
);
assert.ok(
  finance.includes("period.status = 'open'") &&
  finance.includes("Asia/Jakarta") &&
  finance.includes("Kalender periode belum dibuat"),
  "Finance period status must be tenant-scoped, Jakarta-aware, and distinguish an unconfigured period calendar.",
);
assert.ok(
  finance.includes("Source unavailable") &&
  finance.includes("Data Keuangan belum dapat dimuat") &&
  finance.includes("overview ?") &&
  finance.includes("Data Sekretariat belum dapat dimuat") === false,
  "Finance dashboard must not replace source failures with fabricated zero balances.",
);
assert.ok(
  financeCashBank.includes("journal.status = 'posted'") &&
  financeCashBank.includes("account_number_last4") &&
  financeCashBank.includes("Rekonsiliasi bank belum tersedia"),
  "Cash/bank dashboard links must preserve the established posted-only balance and privacy semantics.",
);
assert.ok(
  financeBudgets.includes("journal.status = 'posted'") &&
  financeBudgets.includes("pending_journal_count"),
  "Budget summary remains linked to posted actuals and open linked journal counts.",
);

assert.ok(
  finance.includes('/app/keuangan/jurnal?status=submitted#daftar-jurnal') &&
  finance.includes('/app/keuangan/jurnal?status=approved#daftar-jurnal') &&
  finance.includes('/app/keuangan/jurnal?status=rejected#daftar-jurnal') &&
  finance.includes('/app/keuangan/anggaran?status=submitted'),
  "Finance dashboard queue cards must navigate directly to their matching operational status.",
);
assert.ok(
  financeJournalPage.includes("status?: string") &&
  financeJournal.includes("statusFilter") &&
  financeJournal.includes("journal.status = ${statusFilter}::text") &&
  financeJournal.includes('aria-label="Filter status jurnal"'),
  "Journal register must accept a validated status filter without changing the organization-wide summary query.",
);
assert.ok(
  financeBudgets.includes("status?: string") &&
  financeBudgets.includes("visibleBudgets") &&
  financeBudgets.includes('aria-label="Filter status anggaran"') &&
  financeBudgets.includes("const approvedBudgets = budgets.filter"),
  "Budget register filtering must leave approved-budget totals based on the unfiltered organization dataset.",
);
assert.ok(
  financeBudgetComposer.includes("new Set(lines.map((line) => line.account_id)).size === lines.length") &&
  financeActions.includes("const seenAccounts = new Set<string>()") &&
  financeActions.includes("seenAccounts.has(accountId)"),
  "Budget account uniqueness must remain enforced in both the UI and server action.",
);

const journalReviewAction = financeActions.slice(
  financeActions.indexOf("export async function reviewFinanceJournal"),
  financeActions.indexOf("export async function postFinanceJournal"),
);
const budgetReviewAction = financeActions.slice(
  financeActions.indexOf("export async function reviewFinanceBudget"),
  financeActions.indexOf("export async function reopenRejectedFinanceBudget"),
);
assert.ok(
  financeJournal.includes('journal.status === "submitted" && canReview && journal.created_by !== identity.userId') &&
  journalReviewAction.includes('can(identity, "finance:journal:approve")') &&
  journalReviewAction.includes("journal.created_by <> ${identity.userId}") &&
  journalReviewAction.includes("journal.organization_id = ${identity.organizationId}"),
  "Journal approval controls must be hidden from the creator and enforced by a separate reviewer in the tenant-scoped server action.",
);
assert.ok(
  financeBudgets.includes('budget.status === "submitted" && canApprove && budget.created_by !== identity.userId') &&
  budgetReviewAction.includes('can(identity, "finance:budget:approve")') &&
  budgetReviewAction.includes("budget.created_by <> ${identity.userId}") &&
  budgetReviewAction.includes("budget.organization_id = ${identity.organizationId}"),
  "Budget approval controls must be hidden from the creator and enforced by a separate reviewer in the tenant-scoped server action.",
);
assert.ok(
  financeJournal.includes('journal.status === "approved" && canPost') &&
  financeActions.includes('can(identity, "finance:journal:post")') &&
  financeActions.includes("journal.status = 'approved'"),
  "Only users with posting authority may post approved journals.",
);

assert.ok(
  finance.includes('const canReviewJournal = can(identity, "finance:journal:approve")') &&
  finance.includes('const canPostJournal = can(identity, "finance:journal:post")') &&
  finance.includes('const canApproveBudget = can(identity, "finance:budget:approve")') &&
  finance.includes('action={canReviewJournal ? "Periksa jurnal" : "Lihat antrean"}') &&
  finance.includes('action={canPostJournal ? "Posting jurnal" : "Lihat antrean"}') &&
  finance.includes('action={canApproveBudget ? "Periksa anggaran" : "Lihat antrean"}'),
  "Finance dashboard queue actions must reflect the current role's review, posting, and budget approval permissions.",
);
assert.ok(
  financeJournal.includes('action: canReview ? "Tinjau jurnal" : "Lihat antrean"') &&
  financeJournal.includes('action: canPost ? "Posting jurnal" : "Lihat antrean"'),
  "Journal summary actions must not imply approval or posting authority to read-only roles.",
);

console.log("Secretariat and Finance dashboard contracts: PASS");
