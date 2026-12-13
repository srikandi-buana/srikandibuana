import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/mobile/account/password/route.ts");
const helper = read("../src/lib/account-settings.ts");
const webAction = read("../src/app/actions/account-settings.ts");
const screen = read("../apps/mobile/app/settings-security.tsx");
const settings = read("../apps/mobile/app/settings.tsx");

assert.ok(route.includes('request.headers.get("authorization")'));
assert.ok(route.includes("Bearer\\s+"));
assert.match(route, /getIdentity\(\)/);
assert.match(route, /changePasswordForSession\(identity, match\[1\]/);
assert.match(route, /typeof value !== "string"/);
assert.ok(route.includes('"Cache-Control": "no-store"'));
assert.match(helper, /verifyPasswordOrDummy\(currentPassword/);
assert.match(helper, /newPassword\.length < 12/);
assert.match(helper, /newPassword\.length > 256/);
assert.match(helper, /token_hash <> \$\{tokenHash\}/);
assert.match(helper, /user\.password\.changed/);
assert.match(webAction, /changePasswordForSession\(identity, token, input\)/);
assert.match(screen, /\/api\/mobile\/account\/password/);
assert.match(screen, /currentPassword/);
assert.match(screen, /newPassword/);
assert.match(screen, /confirmPassword/);
assert.match(screen, /textContentType=\{field === "currentPassword" \? "password" : "newPassword"\}/);
assert.match(settings, /router\.push\("\/settings-security"/);

console.log("Mobile account security contract: OK");
