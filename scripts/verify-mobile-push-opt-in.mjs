import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const auth = read("../apps/mobile/src/auth-context.tsx");
const settings = read("../apps/mobile/app/settings.tsx");
const push = read("../apps/mobile/src/push.ts");
const route = read("../src/app/api/mobile/push-token/route.ts");

assert.ok(!auth.includes("import { registerPushToken") && !auth.includes("await registerPushToken("), "Push permission must not be requested automatically during login/session refresh.");
assert.match(auth, /unregisterPushToken\(\)/, "Sign-out should revoke this device token best-effort.");
assert.match(settings, /registerPushToken\(\)/);
assert.match(settings, /unregisterPushToken\(\)/);
assert.match(settings, /izin push opsional/i);
assert.match(settings, /Pengiriman push belum dikonfigurasi\/terverifikasi/i);
assert.match(push, /Promise<boolean>/);
assert.match(push, /return result\.revoked/);
assert.match(route, /RETURNING token/);
assert.match(route, /revoked: rows\.length > 0/);

console.log("Mobile push opt-in contract: OK");
