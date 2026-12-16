import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const meetingsScreen = read("../apps/mobile/app/secretariat-meetings.tsx");
const detailScreen = read("../apps/mobile/app/secretariat-meeting-detail.tsx");
const workspaceScreen = read("../apps/mobile/app/workspace.tsx");
assert.match(meetingsScreen, /Undangan email otomatis tidak dikirim/);
assert.match(detailScreen, /tidak merekam tanda tangan peserta/);
assert.match(detailScreen, /finalisasi mengunci catatan internal, bukan tanda tangan pejabat/);
assert.match(workspaceScreen, /rapat, daftar hadir, notulen berversi/);
assert.doesNotMatch(meetingsScreen + detailScreen, /sendMail|sendEmail|whatsapp/i);
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { db: new PGlite(), identity: null };
globalThis.__mobileSecretariatMeetingsFixture = fixture;
const nextModule = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new NextResponse(JSON.stringify(body), init); } }`);
const sessionModule = moduleUrl(`
  export const getIdentityFromBearer = async (token) => token === globalThis.__mobileSecretariatMeetingsFixture.token ? globalThis.__mobileSecretariatMeetingsFixture.identity : null;
  export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission) || identity.permissions.includes(permission.split(":")[0] + ":*"));
`);
const dbModule = moduleUrl(`
  export const rowsFromResult = (result) => Array.isArray(result) ? result : result.rows;
  export const getV9Sql = () => async (strings, ...params) => {
    const text = strings.reduce((query, part, index) => query + (index ? "$" + index : "") + part, "");
    return await globalThis.__mobileSecretariatMeetingsFixture.db.query(text, params);
  };
`);
const inject = (source) => source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextModule)};`)
  .replace('import { can, getIdentityFromBearer } from "@/lib/session";', `import { can, getIdentityFromBearer } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`);
const register = await import(moduleUrl(inject(read("../src/app/api/mobile/secretariat/meetings/route.ts"))));
const detail = await import(moduleUrl(inject(read("../src/app/api/mobile/secretariat/meetings/[id]/route.ts"))));

const org = "10000000-0000-4000-8000-000000000001";
const otherOrg = "10000000-0000-4000-8000-000000000002";
const secretary = "20000000-0000-4000-8000-000000000001";
const memberId = "30000000-0000-4000-8000-000000000001";
const meetingId = "40000000-0000-4000-8000-000000000001";
const token = "mobile-secretariat-meetings-token-00000000000000000000000000000000";
fixture.token = token;
const request = (path, { method = "GET", body, bearer = token, context = "assignment-secretary" } = {}) => new Request(`https://mobile.test${path}`, {
  method,
  headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(context ? { "x-sb-context": context } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const call = (route, method, id, body, options = {}) => {
  const path = id ? `/api/mobile/secretariat/meetings/${id}` : "/api/mobile/secretariat/meetings";
  const req = request(path, { ...options, method, body });
  return route[method](req, ...(id ? [{ params: Promise.resolve({ id }) }] : []));
};
const identity = (permissions) => ({ userId: secretary, organizationId: org, name: "Sekretaris Rapat",
  roleKey: "secretary", permissions });
const json = async (response) => response.json();

try {
  await fixture.db.exec(`
    CREATE SCHEMA v9;
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY, status text NOT NULL);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.people(id uuid PRIMARY KEY, full_name text NOT NULL);
    CREATE TABLE v9.memberships(
      id uuid PRIMARY KEY, organization_id uuid NOT NULL, person_id uuid NOT NULL,
      member_number text, position_title text, status text NOT NULL
    );
    CREATE TABLE v9.organization_units(
      id uuid PRIMARY KEY, organization_id uuid NOT NULL, unit_key text NOT NULL, name text NOT NULL,
      UNIQUE(id, organization_id), UNIQUE(organization_id, unit_key)
    );
    CREATE TABLE v9.audit_events(
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid, actor_user_id uuid,
      action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb
    );
  `);
  await fixture.db.query("INSERT INTO v9.organizations VALUES ($1,'active'),($2,'active')", [org, otherOrg]);
  await fixture.db.query("INSERT INTO v9.user_accounts VALUES ($1)", [secretary]);
  await fixture.db.query("INSERT INTO v9.people VALUES ($1,'Anggota Uji')", [memberId]);
  await fixture.db.query("INSERT INTO v9.memberships VALUES ($1,$2,$3,'ANG-001','Koordinator','active')", [memberId, org, memberId]);
  const unit = "50000000-0000-4000-8000-000000000001";
  await fixture.db.query("INSERT INTO v9.organization_units VALUES ($1,$2,'sekretariat','Sekretariat')", [unit, org]);
  await fixture.db.exec(read("../db/migrations/0006_secretariat_meetings_minutes_attendance.sql"));
  await fixture.db.exec(read("../db/migrations/0007_secretariat_attendance_upsert_key.sql"));

  let response = await call(register, "GET", null, undefined, { bearer: null });
  assert.equal(response.status, 401, "missing session bearer rejected");
  fixture.identity = identity(["secretariat:read"]);
  response = await call(register, "POST", null, { title: "Rapat uji", type: "pengurus", date: "2026-12-10" });
  assert.equal(response.status, 403, "read-only role cannot create agenda");
  fixture.identity = identity(["secretariat:*"]);
  response = await call(register, "POST", null, { title: "Rapat koordinasi uji", type: "pengurus", date: "2026-12-10", unitKey: "sekretariat", timeLabel: "09.00 WIB", location: "Balai Uji", description: "Bahas rencana", openToPublic: false });
  assert.equal(response.status, 201, "meeting created with initial draft minutes");
  let result = await json(response);
  assert.match(result.meeting.referenceNo, /^RPT-/);
  const id = result.meeting.id;
  response = await call(register, "GET", null, undefined);
  result = await json(response);
  assert.equal(result.meetings.length, 1);
  assert.equal(result.meetings[0].minutes.status, "draft");
  assert.equal(result.meetings[0].unitName, "Sekretariat");
  response = await call(detail, "GET", id, undefined);
  result = await json(response);
  assert.equal(result.meeting.id, id);
  assert.equal(result.minutes.revisionNo, 1);
  assert.equal(result.members.length, 1);
  const initialVersion = result.minutes.updatedAt;

  response = await call(detail, "POST", id, { action: "save_minutes", version: initialVersion, opening: "Pembukaan", discussion: "Pembahasan inti", closing: "Penutup" });
  assert.equal(response.status, 200, "initial minutes draft saved");
  response = await call(detail, "POST", id, { action: "save_minutes", version: initialVersion, opening: "Stale", discussion: "Stale", closing: "Stale" });
  assert.equal(response.status, 409, "stale minutes write rejected");
  response = await call(detail, "POST", id, { action: "add_decision", text: "Bentuk tim koordinasi", responsible: "Sekretariat", dueDate: "2026-12-20" });
  assert.equal(response.status, 201, "decision attached to active draft");
  response = await call(detail, "POST", id, { action: "finalize_minutes" });
  assert.equal(response.status, 409, "minutes cannot be finalized before meeting is completed");
  response = await call(detail, "POST", id, { action: "record_attendance", membershipId: memberId, status: "hadir" });
  assert.equal(response.status, 201, "registered member attendance recorded");
  response = await call(detail, "POST", id, { action: "record_attendance", guestName: "Tamu Uji", role: "Narasumber", status: "izin" });
  assert.equal(response.status, 201, "guest attendance recorded separately");
  response = await fixture.db.query("SELECT bool_or(signature_recorded) AS any_signature FROM v9.secretariat_meeting_attendance WHERE meeting_id=$1", [id]);
  assert.equal(response.rows[0].any_signature, false, "mobile attendance must not claim or record participant signatures");
  await fixture.db.query("UPDATE v9.secretariat_meeting_attendance SET signature_recorded=true WHERE meeting_id=$1 AND membership_id=$2", [id, memberId]);
  response = await call(detail, "POST", id, { action: "record_attendance", membershipId: memberId, status: "izin" });
  assert.equal(response.status, 201, "attendance can be corrected by the authorized Secretariat role");
  response = await fixture.db.query("SELECT signature_recorded FROM v9.secretariat_meeting_attendance WHERE meeting_id=$1 AND membership_id=$2", [id, memberId]);
  assert.equal(response.rows[0].signature_recorded, true, "mobile correction preserves a signature recorded by another workflow");

  response = await call(detail, "POST", id, { action: "status", next: "completed" });
  assert.equal(response.status, 200, "scheduled meeting can be marked completed");
  response = await call(detail, "POST", id, { action: "finalize_minutes" });
  assert.equal(response.status, 200, "non-empty minutes finalized after meeting completion");
  response = await call(detail, "POST", id, { action: "save_minutes", version: "2026-12-10T00:00:00.000Z", opening: "overwrite", discussion: "overwrite", closing: "overwrite" });
  assert.equal(response.status, 409, "final minutes cannot be overwritten");
  response = await call(detail, "POST", id, { action: "create_minutes_revision" });
  assert.equal(response.status, 201, "revision copied from final minutes");
  response = await call(detail, "GET", id, undefined);
  result = await json(response);
  assert.equal(result.minutes.revisionNo, 2);
  assert.equal(result.minutes.status, "draft");
  assert.equal(result.minutes.discussion, "Pembahasan inti");
  assert.equal(result.decisions.length, 1, "decision copied into the new minutes revision");
  assert.equal(result.attendance.length, 2);
  assert.equal(result.attendance.find((item) => item.membershipId === memberId).signatureRecorded, true, "existing signature record survives the correction and revision workflow");

  fixture.identity = { ...identity(["secretariat:read"]), organizationId: otherOrg };
  response = await call(detail, "GET", id, undefined);
  assert.equal(response.status, 404, "other tenant cannot inspect meeting or attendance");

  fixture.identity = identity(["secretariat:*"]);
  response = await call(register, "POST", null, { title: "Rapat batal uji", type: "bidang", date: "2026-12-11" });
  assert.equal(response.status, 201);
  const cancelledId = (await json(response)).meeting.id;
  response = await call(detail, "POST", cancelledId, { action: "status", next: "cancelled" });
  assert.equal(response.status, 200);
  response = await call(detail, "POST", cancelledId, { action: "record_attendance", guestName: "Tamu", status: "hadir" });
  assert.equal(response.status, 409, "cancelled meeting cannot receive attendance entries");
  const audit = await fixture.db.query("SELECT count(*)::int AS count FROM v9.audit_events");
  assert.ok(audit.rows[0].count >= 9, "create, notes, decisions, attendance and lifecycle changes are audited");

  console.log("Mobile Secretariat meetings integration: permissions, tenant isolation, agenda lifecycle, versioned minutes, decisions, attendance and no-signature guard PASS");
} finally {
  await fixture.db.close();
}
