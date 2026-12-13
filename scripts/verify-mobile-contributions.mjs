import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/mobile/contributions/route.ts");
const screen = read("../apps/mobile/app/contributions.tsx");
const profile = read("../apps/mobile/app/profile.tsx");
const webPage = read("../src/app/app/(area)/anggota/kontribusi/page.tsx");

assert.ok(route.includes('request.headers.get("authorization")'));
assert.ok(route.includes("Bearer\\s+"));
assert.match(route, /can\(identity, "member:self"\)/);
assert.match(route, /account\.id = \$\{identity\.userId\}/);
assert.match(route, /membership\.organization_id = \$\{identity\.organizationId\}/);
assert.match(route, /journal\.status = 'posted'/);
assert.match(route, /LIMIT 200/);
assert.match(route, /excerptFromRichHtml/);
assert.match(route, /BigInt/);
assert.doesNotMatch(route, /email|phone|account\.person_id\s+AS\s+personId/i);

assert.match(screen, /\/api\/mobile\/contributions/);
assert.match(screen, /kontribusi terposting/i);
assert.match(screen, /bukan tagihan, iuran wajib, atau daftar tunggakan/i);
assert.match(profile, /hasPermission\(identity, "member:self"\)/);
assert.match(profile, /\/contributions/);
assert.match(webPage, /Riwayat kontribusi/);

console.log("Mobile contributions contract: OK");
