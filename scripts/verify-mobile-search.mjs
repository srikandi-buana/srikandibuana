import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const screen = read("../apps/mobile/app/search.tsx");
const products = read("../apps/mobile/app/products.tsx");
const api = read("../src/app/api/search/route.ts");
const service = read("../src/lib/operational-search.ts");

assert.match(screen, /\/api\/search\?q=/);
assert.match(screen, /new AbortController\(\)/);
assert.match(screen, /setTimeout\(\(\) =>/);
assert.match(screen, /group === "Anggota"/);
assert.match(screen, /group === "Produk"/);
assert.match(screen, /hit\.href\.startsWith\("\/app\/"\)/);
assert.match(products, /useLocalSearchParams<\{ q\?: string \}>/);
assert.match(products, /useState\(initialQuery\)/);
assert.match(api, /searchOperationalRecords\(identity, term\)/);
assert.match(service, /can\(identity,/);
assert.match(service, /identity\.organizationId/);

console.log("Mobile search contract: OK");
