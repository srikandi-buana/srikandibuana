/**
 * Static contract checks for the Matriks Role & Workflow Final v1.0 access
 * rules (G1 permission split, G2 context switcher, G3 requester≠approver).
 *
 * Run: node scripts/verify-access-matrix.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

const sessionSource = read("src/lib/session.ts");
const identitySource = read("src/lib/identity.ts");
const authSource = read("src/app/actions/auth.ts");
const workplanApprovals = read("src/app/actions/workplan-approvals.ts");
const fieldOperations = read("src/app/actions/field-operations.ts");
const fieldTeam = read("src/app/actions/field-team.ts");
const fieldSettings = read("src/app/actions/field-settings.ts");
const financeSource = read("src/app/actions/finance.ts");
const governanceSource = read("src/lib/governance.ts");
const appAccessSource = read("src/lib/app-access.ts");
const serviceActionsSource = read("src/lib/service-actions.ts");
const studioLayoutSource = read("src/app/studio/layout.tsx");
const partnershipActions = read("src/app/actions/partnership-inquiries.ts");
const partnershipWorkspace = read("src/app/app/(area)/kemitraan/page.tsx");
const financeJournalUi = read("src/components/finance-journal-section.tsx");
const financeBudgetUi = read("src/app/app/(area)/keuangan/anggaran/page.tsx");

const block = (source, from, to) => {
  const start = source.indexOf(from);
  assert.notEqual(start, -1, `expected marker ${from}`);
  const end = source.indexOf(to, start);
  assert.notEqual(end, -1, `expected marker ${to}`);
  return source.slice(start, end);
};

// Comments may legitimately mention the keys being banned; assert on code only.
const stripComments = (source) => source.replace(/\/\/[^\n]*/g, "");

const permissionsFor = block(sessionSource, "function permissionsFor", "function homeFor");
const platformAdmin = stripComments(block(permissionsFor, 'case "platform_admin":', 'case "organization_admin":'));
const organizationAdmin = stripComments(block(permissionsFor, 'case "organization_admin":', 'case "chair":'));
const chair = stripComments(block(permissionsFor, 'case "chair":', 'case "secretary":'));
const secretary = stripComments(block(permissionsFor, 'case "secretary":', 'case "treasurer":'));
const treasurer = stripComments(block(permissionsFor, 'case "treasurer":', 'case "field_coordinator":'));
const fieldCoordinator = stripComments(block(permissionsFor, 'case "field_coordinator":', 'case "field_staff":'));
const fieldStaff = stripComments(block(permissionsFor, 'case "field_staff":', 'case "cashier":'));

// ── G1: the "*" superuser wildcard belongs to super_admin alone ──
// Amandemen sadar (peran super user pendiri, Msg-25): wildcard "*" hanya
// boleh dipegang kunci super_admin — dan kunci itu tidak dapat diangkat
// lewat form penugasan (lihat asersi ASSIGNMENT_ROLE_KEYS di bawah). Semua
// peran lain tetap pada daftar izin berbatas.
const superAdmin = stripComments(block(permissionsFor, 'case "super_admin":', 'case "platform_admin":'));
assert.match(
  superAdmin,
  /\[\s*"\*"\s*\]/,
  "G1: super_admin (pendiri) is the wildcard holder — expected [\"*\"].",
);
assert.equal(
  (stripComments(permissionsFor).match(/\[\s*"\*"\s*\]/g) ?? []).length,
  1,
  "G1: the \"*\" wildcard may appear exactly once — only in the super_admin case.",
);

assert.doesNotMatch(
  platformAdmin,
  /finance:|membership:|secretariat:|organization:team:approve|documents:publish|pos:sell/,
  "G1: platform_admin must hold platform/website administration only — no business data.",
);
assert.match(platformAdmin, /cms:publish/, "G1: platform_admin keeps website studio control.");

assert.doesNotMatch(
  organizationAdmin,
  /organization:team:approve|"organization:\*"/,
  "G1: organization_admin must not hold the Ketua's approval power (organization:team:approve).",
);
assert.match(organizationAdmin, /organization:tasks:write/, "G1: organization_admin keeps penugasan writes.");
assert.match(organizationAdmin, /membership:activate/, "G1: organization_admin keeps member activation.");

assert.match(chair, /organization:team:approve/, "G1: chair holds the cross-module decision power.");
assert.match(chair, /finance:journal:approve/, "G1: chair approves journals.");
assert.match(chair, /"field:read"/, "G1: chair keeps cross-field supervision read.");
assert.doesNotMatch(
  chair,
  /field:\$\{|\bfield:[a-z]+:\*|secretariat:\*|finance:\*|"documents:\*"/,
  "G1: chair must not hold operational write wildcards (P5).",
);

assert.doesNotMatch(
  treasurer,
  /:approve|"finance:\*"/,
  "G1: treasurer is the maker — approve keys belong to the chair (P3).",
);
assert.match(treasurer, /finance:journal:write/, "G1: treasurer keeps journal writes.");
assert.match(treasurer, /finance:journal:post/, "G1: treasurer is the authorized journal poster.");
assert.match(treasurer, /finance:budget:write/, "G1: treasurer prepares and submits budgets.");
assert.doesNotMatch(chair, /finance:journal:write|finance:journal:post|finance:budget:write/, "G1: chair reviews but does not create or post journals or write budgets.");
assert.match(chair, /finance:budget:approve/, "G1: chair approves budgets.");
assert.doesNotMatch(secretary, /finance:journal:write|finance:journal:post|finance:journal:approve|finance:budget:write|finance:budget:approve/, "G1: secretary may read finance status but cannot create, approve, or post accounting records.");
assert.match(secretary, /secretariat:\*/, "G1: secretary manages the Secretariat operational workspace.");
assert.match(fieldCoordinator, /field:\$\{fieldKey\}:\*/, "G1: a field coordinator receives write authority only for its bound field.");
assert.match(fieldCoordinator, /finance:request/, "G1: a field coordinator may request finance support but does not directly post.");
assert.doesNotMatch(fieldCoordinator, /finance:journal:write|finance:journal:post|finance:journal:approve|finance:budget:approve|organization:team:approve/, "G1: field coordinators cannot create, approve, or post organization-wide finance records or approve team appointments.");
assert.match(fieldStaff, /field:\$\{fieldKey\}:read/, "G1: field staff retain read access to their assigned field.");
assert.match(fieldStaff, /field:\$\{fieldKey\}:activity:write/, "G1: field staff may record assigned-field activity.");
assert.doesNotMatch(fieldStaff, /field:\$\{fieldKey\}:\*|team:write|business:write|finance:request|finance:journal:post/, "G1: field staff do not inherit coordinator, team-management, partnership-conversion, or journal-posting powers.");

// ── Super user (pendiri): membuka semua fitur tanpa menjadi jalur SK ──
const assignmentKeys = block(governanceSource, "ASSIGNMENT_ROLE_KEYS = [", "] as const");
assert.doesNotMatch(
  assignmentKeys,
  /"super_admin"/,
  "G1: super_admin must not be assignable through the role-assignment form (ASSIGNMENT_ROLE_KEYS).",
);
const requireRolesBlock = block(sessionSource, "export async function requireRoles", "export async function revokeCurrentSession");
assert.match(
  requireRolesBlock,
  /can\(identity, "\*"\)/,
  "G1: requireRoles must admit the super user (can(identity, \"*\") fallback).",
);
assert.match(appAccessSource, /can\(identity, "\*"\)/, "G1: studio app access must admit the super user.");
assert.match(studioLayoutSource, /"super_admin"/, "G1: studio layout must admit the super user.");
assert.match(serviceActionsSource, /["']super_admin["']/, "G1: service-action surfaces must admit the super user.");
assert.match(fieldSettings, /"super_admin"/, "G1: field registry settings stay with leadership incl. the founder.");

// ── G2: context switcher model (Blueprint 13.2) ──
assert.match(identitySource, /CONTEXT_COOKIE/, "G2: context selector cookie must exist.");
assert.match(identitySource, /interface IdentityContext/, "G2: IdentityContext must exist.");
assert.match(sessionSource, /identity\.contexts|contexts,/, "G2: resolveIdentity must expose every active binding.");
assert.doesNotMatch(
  sessionSource,
  /LIMIT 1\s*`\)/,
  "G2: identity resolution must not collapse to a single role binding (LIMIT 1).",
);
assert.match(authSource, /switchIdentityContext/, "G2: context switch server action must exist.");

// ── G3: requester never approves their own work (Matriks Bagian 4) ──
assert.match(
  workplanApprovals,
  /created_by IS DISTINCT FROM/,
  "G3: approveSubmittedWorkplan must refuse self-approval.",
);
assert.match(
  workplanApprovals,
  /note\.length < 3/,
  "G3: workplan approval must record a reason (Blueprint 7.4).",
);
assert.match(
  fieldOperations,
  /created_by IS DISTINCT FROM/,
  "G3: field-operations workplan approve/reject must refuse self-approval.",
);
assert.match(
  fieldOperations,
  /organization:team:approve/,
  "G3: workplan review authority is the unified decision power.",
);
assert.match(
  fieldTeam,
  /created_by IS DISTINCT FROM/,
  "G3: team assignment approval must refuse self-approval.",
);
assert.match(
  financeSource,
  /created_by <> \$\{identity\.userId\}/,
  "G3: journal review must keep its maker-checker guard.",
);

// ── Cross-role operational chain: finance, Secretariat and assigned fields ──
const submitJournalAction = block(financeSource, "export async function submitFinanceJournal", "export async function reviewFinanceJournal");
const reviewJournalAction = block(financeSource, "export async function reviewFinanceJournal", "export async function postFinanceJournal");
const postJournalAction = block(financeSource, "export async function postFinanceJournal", "export async function reopenRejectedFinanceJournal");
const reviewBudgetAction = block(financeSource, "export async function reviewFinanceBudget", "export async function reopenRejectedFinanceBudget");
assert.match(submitJournalAction, /journal\.created_by = \$\{identity\.userId\}/, "Only the journal creator may submit their draft.");
assert.ok(
  financeJournalUi.includes('journal.status === "draft" && canWrite && journal.created_by === identity.userId') &&
  financeJournalUi.includes("hanya pembuat yang dapat mengajukan atau mengubah"),
  "Journal submission UI must match the server-side draft ownership rule.",
);
assert.match(reviewJournalAction, /finance:journal:approve/, "Finance reviewer action requires journal approval permission.");
assert.match(reviewJournalAction, /journal\.created_by <> \$\{identity\.userId\}/, "Journal reviewer must not be its creator.");
assert.match(reviewJournalAction, /journal\.organization_id = \$\{identity\.organizationId\}/, "Journal review is organization-scoped.");
assert.match(postJournalAction, /finance:journal:post/, "Posting requires posting authority, not approval authority.");
assert.match(postJournalAction, /journal\.status = 'approved'/, "Only an approved journal can be posted.");
assert.match(postJournalAction, /journal\.organization_id = \$\{identity\.organizationId\}/, "Posting is organization-scoped.");
assert.match(reviewBudgetAction, /finance:budget:approve/, "Budget review requires budget approval permission.");
assert.match(reviewBudgetAction, /budget\.created_by <> \$\{identity\.userId\}/, "Budget reviewer must not be its creator.");
assert.match(reviewBudgetAction, /budget\.organization_id = \$\{identity\.organizationId\}/, "Budget review is organization-scoped.");
assert.match(financeJournalUi, /journal\.status === "submitted" && canReview && journal\.created_by !== identity\.userId/, "Journal approval controls are hidden from the creator.");
assert.match(financeJournalUi, /journal\.status === "approved" && canPost/, "Journal posting controls require posting permission.");
assert.match(financeBudgetUi, /budget\.status === "submitted" && canApprove && budget\.created_by !== identity\.userId/, "Budget approval controls are hidden from the creator.");

assert.ok(
  appAccessSource.includes('path === "/app/kemitraan"') &&
  appAccessSource.includes('"secretariat:read"') &&
  appAccessSource.includes("field:"),
  "The partnership workspace has an explicit entry rule for Secretariat and field readers.",
);
assert.match(partnershipWorkspace, /const visibleUnits = \["organisasi", "pertanian", "pelatihan", "usaha"\]\.filter/, "Field views are derived from active identity field permissions.");
assert.match(partnershipWorkspace, /assigned_unit = ANY\(\$\{allowedUnits\}::text\[\]\)/, "Partnership summary and records are restricted to assigned units for field roles.");
assert.ok(
  partnershipWorkspace.includes("canEditRow = canManageSecretariat || can(identity,") &&
  partnershipWorkspace.includes("canUpdateAssignedUnit ? ("),
  "Only Secretariat managers or the assigned field coordinator receive edit/routing controls.",
);
const updatePartnership = block(partnershipActions, "export async function updatePartnershipInquiry", "export async function convertPartnershipInquiryToProspect");
assert.match(updatePartnership, /secretariat:letters:write/, "Partnership routing requires Secretariat management authority.");
assert.match(updatePartnership, /editableUnits\.includes\(current\.assigned_unit\)/, "A field coordinator may only update an inquiry assigned to its field.");
assert.match(updatePartnership, /nextAssignedUnit !== current\.assigned_unit/, "A field coordinator cannot reroute an inquiry to another unit.");
assert.match(updatePartnership, /organization_id = \$\{identity\.organizationId\}/, "Partnership updates are organization-scoped.");
assert.match(updatePartnership, /nextStatus === "qualified" && !current\.email_verified_at/, "Qualification is blocked until email verification.");
assert.match(updatePartnership, /dueDiligenceBasis\.length < 12/, "Qualification requires a documented due-diligence basis.");
const convertPartnership = partnershipActions.slice(partnershipActions.indexOf("export async function convertPartnershipInquiryToProspect"));
assert.match(convertPartnership, /requireIdentity\("field:usaha:business:write"\)/, "Only the Usaha business permission converts inquiries to CRM prospects.");
assert.match(convertPartnership, /assigned_unit = 'usaha'/, "Only Usaha-assigned inquiries may be converted.");
assert.match(convertPartnership, /email_verified_at IS NOT NULL/, "Prospect conversion requires verified email.");
assert.match(convertPartnership, /due_diligence_verified_at IS NOT NULL/, "Prospect conversion requires due diligence.");
assert.match(convertPartnership, /field_app\.is_enabled = true/, "Prospect conversion requires the Usaha app to be enabled.");
assert.match(convertPartnership, /'prospect'/, "Conversion creates a prospect, never an active partner.");

const approveTeamAction = block(fieldTeam, "export async function approveFieldTeamAssignment", "export async function endFieldTeamAssignment");
assert.match(approveTeamAction, /organization:team:approve/, "Only organization decision authority approves field team appointments.");
assert.match(approveTeamAction, /assignment\.created_by IS DISTINCT FROM \$\{identity\.userId\}/, "Field team appointments cannot be approved by their proposer.");
assert.match(approveTeamAction, /assignment\.organization_id = \$\{identity\.organizationId\}/, "Field team approval is organization-scoped.");

// ── Structural registry edits stay with leadership (Matriks 2.4) ──
assert.doesNotMatch(
  fieldSettings,
  /"platform_admin"/,
  "G1: field registry settings must not include platform_admin.",
);

console.log("verify-access-matrix: OK");
