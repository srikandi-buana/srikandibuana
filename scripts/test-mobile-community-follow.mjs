import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const routePath = new URL("../src/app/api/mobile/community/follow/route.ts", import.meta.url);
const source = readFileSync(routePath, "utf8");
const moduleUrl = (text) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(text, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = {
  db: new PGlite(),
  identity: { userId: "20000000-0000-4000-8000-000000000001", organizationId: "10000000-0000-4000-8000-000000000001" },
  revalidated: [],
  failDatabase: false,
};
globalThis.__mobileCommunityFollowTest = fixture;

const dbModule = moduleUrl(`
  export const rowsFromResult = (value) => value;
  export const getV9Sql = () => async (strings, ...values) => {
    if (globalThis.__mobileCommunityFollowTest.failDatabase) throw new Error("FixtureDatabaseOffline");
    const query = strings.reduce((sql, part, index) => sql + (index ? "$" + index : "") + part, "");
    return (await globalThis.__mobileCommunityFollowTest.db.query(query, values)).rows;
  };
`);
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mobileCommunityFollowTest.identity;`);
const nextServer = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new Response(JSON.stringify(body), init); } };`);
const nextCache = moduleUrl(`export const revalidatePath = (path) => globalThis.__mobileCommunityFollowTest.revalidated.push(path);`);
const routeModule = moduleUrl(source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { revalidatePath } from "next/cache";', `import { revalidatePath } from ${JSON.stringify(nextCache)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace('import { getIdentity } from "@/lib/session";', `import { getIdentity } from ${JSON.stringify(sessionModule)};`));
const { POST } = await import(routeModule);
const token = "x".repeat(48);
const request = (body, authorization = `Bearer ${token}`) => new Request("https://mobile.test/api/mobile/community/follow", {
  method: "POST",
  headers: { ...(authorization ? { authorization } : {}), "content-type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const followedCount = async () => Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.community_category_follows")).rows[0].n);

try {
  await fixture.db.exec(`
    CREATE SCHEMA komunitas;
    CREATE SCHEMA v9;
    CREATE TABLE v9.forum_categories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, name text NOT NULL);
    CREATE TABLE v9.community_category_follows (user_id uuid NOT NULL, category_id uuid NOT NULL REFERENCES v9.forum_categories(id), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, category_id));
    INSERT INTO v9.forum_categories (slug, name) VALUES ('pertanian', 'Pertanian');
  `);

  let response = await POST(request({ slug: "pertanian", follow: true }, null));
  assert.equal(response.status, 401, "requests without a bearer token are rejected");
  response = await POST(request({ slug: "pertanian", follow: true }, "Bearer short"));
  assert.equal(response.status, 401, "short bearer tokens are rejected");
  response = await POST(new Request("https://mobile.test/api/mobile/community/follow", {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: "{invalid",
  }));
  assert.equal(response.status, 400, "malformed JSON is rejected");
  response = await POST(request({ slug: "x", follow: true }));
  assert.equal(response.status, 400, "invalid slugs are rejected");
  response = await POST(request({ slug: "pertanian", follow: "true" }));
  assert.equal(response.status, 400, "follow must be a boolean");
  response = await POST(request({ slug: "komunitas-tidak-ada", follow: true }));
  assert.equal(response.status, 404, "unknown categories are reported as not found");
  assert.equal(await followedCount(), 0);

  response = await POST(request({ slug: "pertanian", follow: true }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true, slug: "pertanian", diikuti: true, pesan: "Anda mengikuti komunitas ini.",
  });
  assert.equal(await followedCount(), 1);
  assert.deepEqual(fixture.revalidated.slice(-3), ["/app/komunitas", "/app/beranda", "/forum"]);

  response = await POST(request({ slug: "pertanian", follow: true }));
  assert.equal(response.status, 200, "repeating follow is idempotent");
  assert.equal((await response.json()).diikuti, true);
  assert.equal(await followedCount(), 1, "repeated follow does not duplicate a relation");

  response = await POST(request({ slug: "pertanian", follow: false }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).diikuti, false);
  assert.equal(await followedCount(), 0);
  response = await POST(request({ slug: "pertanian", follow: false }));
  assert.equal(response.status, 200, "repeating unfollow is idempotent");
  assert.equal((await response.json()).diikuti, false);
  assert.equal(await followedCount(), 0);

  const revalidatedBeforeFailure = fixture.revalidated.length;
  fixture.failDatabase = true;
  response = await POST(request({ slug: "pertanian", follow: true }));
  assert.equal(response.status, 500, "database failures use a stable API error envelope");
  assert.equal((await response.json()).pesan, "Status ikuti belum dapat disimpan. Coba lagi.");
  assert.equal(fixture.revalidated.length, revalidatedBeforeFailure, "failed writes do not invalidate pages");
  console.log("Mobile community follow integration PASS: bearer validation, request validation, actual route SQL, idempotent follow/unfollow, not-found behavior, cache invalidation, and DB failure envelope. Local PGlite only; no live-account QA.");
} finally {
  delete globalThis.__mobileCommunityFollowTest;
  await fixture.db.close();
}
