/**
 * Static contract checks for governance workflows:
 *  A — role-assignment registry with SK gating (Matriks 1.3–1.4, Lampiran C);
 *  B — approval delegations, time-bounded and recorded (Blueprint 7.4).
 *
 * Run: node scripts/verify-governance-workflows.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

const assignments = read("src/app/actions/management-assignments.ts");
const delegations = read("src/app/actions/approval-delegations.ts");
const session = read("src/lib/session.ts");
const migration = read("db/migrations/0051_approval_delegations.sql");
const penugasanPage = read("src/app/app/(area)/pengurus/penugasan/page.tsx");

// ── A: role-assignment registry, SK-gated ──
assert.match(assignments, /organization:tasks:write/, "A: assignment writes require organization:tasks:write.");
assert.match(assignments, /sk-required/, "A: missing SK must be rejected with sk-required.");
assert.match(assignments, /sk_nomor/, "A: SK number is recorded as the decision basis.");
assert.match(assignments, /sk_tanggal/, "A: SK date is recorded as the decision basis.");
assert.match(assignments, /role_assignment\.created/, "A: creation is audited.");
assert.match(assignments, /role_assignment\.ended/, "A: ending an assignment is audited.");
assert.match(assignments, /valid_from/, "A: validity start is mandatory.");
assert.match(penugasanPage, /createRoleAssignment/, "A: the penugasan page wires the create action.");
assert.match(penugasanPage, /endRoleAssignment/, "A: the penugasan page wires the end action.");
assert.match(assignments, /role_assignment\.updated/, "A: changing an assignment role is audited.");
assert.match(assignments, /ubahPeranPenugasan/, "A: the quick role-change action exists.");
assert.match(penugasanPage, /ubahPeranPenugasan/, "A: the penugasan page wires the role-change action.");
assert.match(assignments, /export async function perbaruiIsianSK/, "A: the SK update action exists.");
assert.match(assignments, /role_assignment\.sk_updated/, "A: SK field updates are audited.");
assert.match(penugasanPage, /perbaruiIsianSK/, "A: the penugasan page wires the SK update action.");
assert.match(assignments, /export async function kirimUlangAktivasiPengurus/, "A: the activation resend action exists.");
assert.match(assignments, /officer\.activation_resent/, "A: activation resends are audited.");
assert.match(penugasanPage, /action=\{kirimUlangAktivasiPengurus\}/, "A: the penugasan page wires the activation resend action.");
assert.match(assignments, /export async function batalkanUndanganPengurus/, "A: the invitation revoke action exists.");
assert.match(assignments, /officer\.invitation_revoked/, "A: invitation revokes are audited.");
assert.match(penugasanPage, /action=\{batalkanUndanganPengurus\}/, "A: the penugasan page wires the invitation revoke action.");

// ── B: approval delegations — recorded, reasoned, time-bounded ──
assert.match(delegations, /reason-required/, "B: delegation requires a reason (Blueprint 7.4).");
assert.match(delegations, /valid_from/, "B: delegation records its start.");
assert.match(delegations, /valid_until/, "B: delegation records its end.");
assert.match(delegations, /approval_delegation\.created/, "B: delegation creation is audited.");
assert.match(delegations, /approval_delegation\.revoked/, "B: delegation revocation is audited.");
assert.match(migration, /CHECK \(valid_until > valid_from\)/, "B: the window must be positive.");
assert.match(migration, /delegate_user_id <> delegator_user_id/, "B: self-delegation is rejected.");
assert.match(migration, /organization:team:approve/, "B: powers are limited to the official approval list.");
assert.match(session, /approval_delegations/, "B: active delegations merge into the identity powers.");
assert.doesNotMatch(
  session,
  /delegated\.push\("?\*"?\)/,
  "B: delegation must never grant the superuser wildcard.",
);

console.log("verify-governance-workflows: OK");
