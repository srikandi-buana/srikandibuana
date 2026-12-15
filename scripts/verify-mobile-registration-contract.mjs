import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const accountService = read("../src/lib/public-registration.ts");
const browserAction = read("../src/app/actions/register-account.ts");
const nativeRoute = read("../src/app/api/mobile/register/route.ts");
const nativeScreen = read("../apps/mobile/app/register.tsx");
const communityForum = read("../src/lib/community-forum.ts");
const loginScreen = read("../apps/mobile/app/login.tsx");

assert.match(accountService, /export async function createPublicAccount/);
assert.match(accountService, /role_key, scope_kind/);
assert.match(accountService, /'member', 'self'/);
assert.match(accountService, /email_verified_at/);
assert.doesNotMatch(accountService, /INSERT INTO v9\.memberships/i);

assert.match(browserAction, /INSERT INTO v9\.role_assignments/);
assert.match(browserAction, /email_verified_at/);
assert.match(browserAction, /login\(/);
assert.doesNotMatch(browserAction, /INSERT INTO v9\.memberships/i);
assert.match(nativeRoute, /submitCommunityInterest\(/);
assert.match(nativeRoute, /createPublicAccount\(/);
assert.match(nativeRoute, /authenticateCredentials\(/);
assert.match(nativeRoute, /ensureAnggotaKomunitas\(/);
assert.match(nativeRoute, /participationRef/);
assert.doesNotMatch(nativeRoute, /INSERT INTO v9\.memberships/i);
assert.doesNotMatch(nativeRoute, /issueAutoMembership/i);
assert.match(communityForum, /export async function ensureAnggotaKomunitas/);
assert.doesNotMatch(communityForum, /cariAtauBuatKomunitas/, "forum membership must not create a private messaging conversation");
assert.ok(
  nativeRoute.indexOf("await submitCommunityInterest(") < nativeRoute.indexOf("await createPublicAccount("),
  "The participation interest and verification email must be recorded before account creation."
);

assert.match(nativeScreen, /passwordConfirmation/);
assert.match(nativeScreen, /acceptTerms: accepted/);
assert.match(nativeScreen, /No ID anggota diterbitkan otomatis setelah tautan verifikasi email/);
assert.match(nativeScreen, /48 jam dan sekali pakai/);
assert.match(loginScreen, /router\.push\("\/register"\)/);

console.log("Mobile registration contract: OK");
