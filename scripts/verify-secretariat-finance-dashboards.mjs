import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (path) => readFileSync(resolve(process.cwd(), path), "utf8");

const secretariat = read("src/app/app/(area)/sekretariat/page.tsx");
const finance = read("src/components/finance-dashboard-section.tsx");
const financeCashBank = read("src/app/app/(area)/keuangan/kas-bank/page.tsx");
const financeBudgets = read("src/app/app/(area)/keuangan/anggaran/page.tsx");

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

console.log("Secretariat and Finance dashboard contracts: PASS");
