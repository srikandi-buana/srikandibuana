import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const auth = read("../apps/mobile/src/auth-context.tsx");
const settings = read("../apps/mobile/app/settings.tsx");
const push = read("../apps/mobile/src/push.ts");
const route = read("../src/app/api/mobile/push-token/route.ts");
const sender = read("../src/lib/mobile-push.ts");
const messageSend = read("../src/lib/pesan-kirim.ts");
const taskSend = read("../src/app/api/mobile/tasks/[id]/route.ts");

assert.ok(!auth.includes("import { registerPushToken") && !auth.includes("await registerPushToken("), "Push permission must not be requested automatically during login/session refresh.");
assert.match(auth, /unregisterPushToken\(\)/, "Sign-out should revoke this device token best-effort.");
assert.match(settings, /registerPushToken\(\)/);
assert.match(settings, /unregisterPushToken\(\)/);
assert.match(settings, /izin push opsional/i);
assert.match(settings, /Pengiriman push belum terverifikasi pada perangkat ini/i);
assert.match(route, /delivery: "unverified"/);
assert.doesNotMatch(route, /delivery: "not_configured"/);
assert.match(push, /Promise<boolean>/);
assert.match(push, /return result\.revoked/);
assert.match(route, /RETURNING token/);
assert.match(route, /revoked: rows\.length > 0/);
assert.match(sender, /COALESCE\(\(SELECT notifikasi_push FROM pesan\.preferensi/);
assert.match(sender, /AbortSignal\.timeout\(8_000\)/);
assert.match(sender, /if \(!response\.ok\)/);
assert.match(messageSend, /after\(async \(\) =>/);
assert.match(taskSend, /after\(async \(\) =>/);

console.log("Mobile push opt-in and durable dispatch contract: OK");
