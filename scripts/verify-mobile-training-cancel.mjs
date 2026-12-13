import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/mobile/trainings/cancel/route.ts");
const action = read("../src/app/actions/member-training.ts");
const nativeAgenda = read("../apps/mobile/app/agenda.tsx");
const webAction = read("../src/components/member-training-action.tsx");
const webAgenda = read("../src/app/app/(area)/anggota/agenda/page.tsx");

assert.ok(route.includes('request.headers.get("authorization")'));
assert.ok(route.includes("Bearer\\s+"));
assert.match(route, /can\(identity, "member:self"\)/);
assert.match(route, /cancelOwnTrainingSession\(sessionId\)/);

assert.match(action, /account\.id = \$\{identity\.userId\}/);
assert.match(action, /enrollment\.organization_id = \$\{identity\.organizationId\}/);
assert.match(action, /enrollment\.registration_status IN \('registered', 'confirmed', 'waitlisted'\)/);
assert.match(action, /enrollment\.attendance_status = 'not_marked'/);
assert.match(action, /session\.status = 'registration_open'/);
assert.match(action, /FOR UPDATE OF session, enrollment/);
assert.match(action, /next_waitlist/);
assert.match(action, /registered_count = GREATEST/);
assert.match(action, /training_enrollment\.cancelled_by_member/);
assert.match(action, /training_enrollment\.promoted_from_waitlist/);

assert.match(nativeAgenda, /"\/api\/mobile\/trainings\/cancel"/);
assert.match(nativeAgenda, /"Batalkan pendaftaran\?"/);
assert.match(nativeAgenda, /training\.attendanceStatus === "not_marked"/);
assert.match(nativeAgenda, /tidak bisa dipulihkan sendiri/);
assert.match(webAction, /cancelOwnTrainingSession/);
assert.match(webAction, /window\.confirm/);
assert.match(webAction, /attendanceStatus !== "not_marked"/);
assert.match(webAgenda, /attendanceStatus=\{training\.attendanceStatus\}/);

console.log("Member training cancellation contract: OK");
