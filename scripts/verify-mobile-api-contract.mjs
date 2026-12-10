import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sessionRoute = read("../src/app/api/mobile/session/route.ts");
const homeRoute = read("../src/app/api/mobile/home/route.ts");
const productsRoute = read("../src/app/api/mobile/products/route.ts");
const directoryRoute = read("../src/app/api/pesan/direktori/route.ts");
const sessionResolver = read("../src/lib/session.ts");
const messageGuard = read("../src/lib/pesan-api.ts");
const mobileApi = read("../apps/mobile/src/api.ts");
const mobileChat = read("../apps/mobile/app/messages/[id].tsx");
const mobilePackage = read("../apps/mobile/package.json");
const mobileApp = read("../apps/mobile/app.json");
const messageStream = read("../src/app/api/pesan/stream/route.ts");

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
assert.match(mobileApi, /init\.body instanceof FormData/);
assert.match(mobileChat, /useAudioRecorder\(RecordingPresets\.HIGH_QUALITY\)/);
assert.match(mobileChat, /AudioModule\.requestRecordingPermissionsAsync/);
assert.match(mobileChat, /durationMillis >= 60_000/);
assert.match(mobileChat, /form\.append\("lampiran"/);
assert.match(mobileChat, /player\.replace\(/);
assert.match(mobileChat, /new EventSource/);
assert.match(mobileChat, /source\.addEventListener\("pesan"/);
assert.match(mobileChat, /source\.addEventListener\("hadir"/);
assert.match(mobileChat, /AppState\.addEventListener\("change"/);
assert.match(mobileChat, /if \(streamConnected\) return/);
assert.match(messageStream, /muatPreferensi/);
assert.match(messageStream, /preferensi\.tampilkanStatusOnline/);
assert.match(messageStream, /preferensi\.tampilkanTerakhirDilihat/);
assert.match(messageStream, /preferensi\.indikatorMengetik/);
assert.match(mobileChat, /Authorization: "Bearer " \+ token/);
assert.equal(JSON.parse(mobilePackage).dependencies["expo-audio"], "~58.0.12");
assert.equal(JSON.parse(mobilePackage).dependencies["expo-asset"], "~58.0.21");
assert.equal(JSON.parse(mobilePackage).dependencies["react-native-sse"], "1.2.1");
assert.ok(JSON.stringify(JSON.parse(mobileApp).expo.plugins).includes("expo-audio"));
console.log("Mobile API contracts: OK");
