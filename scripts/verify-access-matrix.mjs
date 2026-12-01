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
const treasurer = stripComments(block(permissionsFor, 'case "treasurer":', 'case "field_coordinator":'));

// ── G1: no wildcard superuser remains in the permission matrix ──
assert.doesNotMatch(
  stripComments(permissionsFor),
  /\[\s*"\*"\s*\]/,
  "G1: permissionsFor must not grant the \"*\" superuser wildcard to any role.",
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
assert.match(treasurer, /finance:journal:post/, "G1: treasurer keeps posting.");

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

// ── Structural registry edits stay with leadership (Matriks 2.4) ──
assert.doesNotMatch(
  fieldSettings,
  /"platform_admin"/,
  "G1: field registry settings must not include platform_admin.",
);

console.log("verify-access-matrix: OK");
