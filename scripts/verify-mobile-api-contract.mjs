import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sessionRoute = read("../src/app/api/mobile/session/route.ts");
const homeRoute = read("../src/app/api/mobile/home/route.ts");
const productsRoute = read("../src/app/api/mobile/products/route.ts");
const directoryRoute = read("../src/app/api/pesan/direktori/route.ts");
const sessionResolver = read("../src/lib/session.ts");
const messageGuard = read("../src/lib/pesan-api.ts");

assert.match(sessionRoute, /function bearerToken/);
assert.match(sessionRoute, /authenticateCredentials/);
assert.match(sessionRoute, /revokeSessionToken/);
assert.match(sessionRoute, /identity\.contexts/);
assert.match(sessionResolver, /authorization !== null/);
assert.match(sessionResolver, /requestHeaders\.get\("x-sb-context"\)/);

assert.match(homeRoute, /getIdentity\(\)/);
assert.match(homeRoute, /loadFeedSaya/);
assert.match(homeRoute, /loadKomunitasDirectory/);
assert.match(homeRoute, /loadMemberAreaData/);

assert.match(productsRoute, /getPublicSiteSettings/);
assert.match(productsRoute, /product\.status = 'active'/);
assert.match(productsRoute, /product\.publication_status = 'published'/);
assert.match(productsRoute, /product\.field_key = 'usaha'/);
assert.doesNotMatch(productsRoute, /stock_quantity|cost_price|inventory_value/i);

assert.match(directoryRoute, /identity\.organizationId/);
assert.match(directoryRoute, /m\.status = 'active'/);
assert.match(directoryRoute, /akun\.id <> \$\{identity\.userId\}/);
assert.match(directoryRoute, /return jsonSukses\(\{\s*anggota: rows\.map/);
assert.match(directoryRoute, /nama: row\.nama/);
assert.match(directoryRoute, /avatarUrl:/);
assert.doesNotMatch(directoryRoute, /email:\s*row\.email|phone:\s*row\.(phone|telepon)/i);

assert.match(messageGuard, /const identity = await getIdentity\(\)/);
assert.match(messageGuard, /nativeBearer/);
console.log("Mobile API contracts: OK");
