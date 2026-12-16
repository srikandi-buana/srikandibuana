import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const finalization = read("../src/app/api/mobile/secretariat/documents/[id]/finalization/route.ts");
const print = read("../src/app/api/mobile/secretariat/documents/[id]/print/route.ts");
const handover = read("../src/app/api/mobile/secretariat/documents/[id]/handover/route.ts");
const screen = read("../apps/mobile/app/secretariat-document-finalization.tsx");
const register = read("../apps/mobile/app/secretariat.tsx");
const endorsements = read("../src/lib/document-endorsements.ts");

assert.match(finalization, /getIdentityFromBearer\(token, request\.headers\.get\("x-sb-context"\)/);
assert.match(finalization, /canSignDocument\("penyusun", activeRoles\)/);
assert.match(finalization, /canSignDocument\("penanggung_jawab", activeRoles\)/);
assert.match(finalization, /role_key = 'secretary' AND is_active/);
assert.match(finalization, /role_key = 'chair' AND is_active/);
assert.match(finalization, /generation\.content_json->'source'->>'kind' = 'letter'/);
assert.match(finalization, /file\.mime_type = 'application\/pdf'/);
assert.match(finalization, /document_snapshot->>'file_sha256'/);
assert.match(print, /expires_at > now\(\)/);
assert.match(print, /consumed_at IS NULL AND expires_at > now\(\)/);
assert.match(print, /claimed\.file_sha256 IS NOT DISTINCT FROM current_file\.sha256/);
assert.match(print, /Referrer-Policy/);
assert.match(handover, /is_proof_of_delivery', false/);
assert.match(handover, /compiler\.signed_at/);
assert.match(handover, /document\.status = 'final'/);
assert.doesNotMatch(handover, /sendMail|sendEmail|whatsapp/i);
assert.match(screen, /bukan bukti pengiriman, penyerahan, penerimaan, atau tanda terima/i);
assert.match(screen, /Hanya pejabat aktif/);
assert.match(register, /secretariat-document-finalization\?id=/);
assert.match(endorsements, /endorsement\.document_snapshot->>'file_sha256'/);

const db = new PGlite();
try {
  await db.exec(`
    CREATE SCHEMA v9;
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.secretariat_documents(id uuid PRIMARY KEY);
    CREATE TABLE v9.secretariat_document_generations(id uuid PRIMARY KEY);
  `);
  await db.exec(read("../db/migrations/0093_secretariat_document_mobile_print_grants.sql"));
  await db.exec(read("../db/migrations/0094_secretariat_document_handover_logs.sql"));
  const org = "10000000-0000-4000-8000-000000000001";
  const actor = "20000000-0000-4000-8000-000000000001";
  const doc = "30000000-0000-4000-8000-000000000001";
  const generation = "40000000-0000-4000-8000-000000000001";
  await db.query("INSERT INTO v9.organizations VALUES ($1)", [org]);
  await db.query("INSERT INTO v9.user_accounts VALUES ($1)", [actor]);
  await db.query("INSERT INTO v9.secretariat_documents VALUES ($1)", [doc]);
  await db.query("INSERT INTO v9.secretariat_document_generations VALUES ($1)", [generation]);
  await db.query(`INSERT INTO v9.secretariat_document_print_grants
    (token_hash, organization_id, document_id, generation_id, file_revision, file_sha256, expires_at)
    VALUES ($1,$2,$3,$4,1,$5,now()+interval '5 minutes')`, ["a".repeat(64), org, doc, generation, "b".repeat(64)]);
  await assert.rejects(db.query(`INSERT INTO v9.secretariat_document_print_grants
    (token_hash, organization_id, document_id, generation_id, file_revision, expires_at)
    VALUES ($1,$2,$3,$4,1,now()+interval '5 minutes')`, ["c".repeat(64), org, doc, generation]), /check constraint/i);
  await db.query(`INSERT INTO v9.secretariat_document_handover_logs
    (organization_id, document_id, actor_user_id, action, status, recipient, method, planned_at)
    VALUES ($1,$2,$3,'planned','planned','Unit Tujuan','manual',now())`, [org, doc, actor]);
  await assert.rejects(db.query(`INSERT INTO v9.secretariat_document_handover_logs
    (organization_id, document_id, actor_user_id, action, status, recipient, method, completed_at)
    VALUES ($1,$2,$3,'delivered','delivered','Unit Tujuan','manual',now())`, [org, doc, actor]), /check constraint/i);
  const rows = await db.query("SELECT count(*)::int AS count FROM v9.secretariat_document_handover_logs");
  assert.equal(rows.rows[0].count, 1, "only allowed internal follow-up record is stored");
} finally {
  await db.close();
}

console.log("Mobile Secretariat two-stage finalization and internal handover contract passed.");
