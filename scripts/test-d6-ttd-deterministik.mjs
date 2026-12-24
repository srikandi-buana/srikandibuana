#!/usr/bin/env node
/**
 * test-d6-ttd-deterministik.mjs — D6: tanda tangan digital deterministik
 * (acceptance §17.2 "hanya pemegang peran AKTIF secretary/chair yang dapat
 * menandatangani (uji otomatis)" + §14 "peran tanda tangan deterministik").
 *
 * (a) HASH KANONIK deterministik: konten logis identik (urutan kunci berbeda,
 *     termasuk setelah penyimpanan jsonb PostgreSQL yang mengurutkan ulang
 *     kunci) → SHA-256 identik; konten berbeda → hash berbeda.
 * (b) PERAN AKTIF penuh (SQL ASLI aksi tanda tangan dijalankan terhadap
 *     PGlite): penugasan kadaluwarsa (valid_until lewat), belum berlaku
 *     (valid_from masa depan), dan nonaktif DITOLAK; yang berlaku DITERIMA.
 * (c) KONTRAK sumber: semua guard peran penandatangan (web action ×2,
 *     lib ×2, rute mobile finalisasi) memuat jendela valid_from/valid_until.
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(resolve(p), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
  ).toString("base64");

let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};

/* ── (a) Hash kanonik deterministik ── */
const hashModule = await import(moduleUrl(read("src/lib/document-content-hash.ts")));
const { canonicalJson, contentSha256Hex } = hashModule;

const contentA = {
  templateCode: "TPL-UND",
  title: "Undangan",
  groups: [{ label: "Acara", items: [{ k: "tgl", v: "2026-12-31" }] }],
};
// Konten logis sama, urutan kunci berbeda (meniru hasil pengurutan ulang jsonb).
const contentB = {
  title: "Undangan",
  groups: [{ items: [{ v: "2026-12-31", k: "tgl" }], label: "Acara" }],
  templateCode: "TPL-UND",
};
assert.equal(canonicalJson(contentA), canonicalJson(contentB), "urutan kunci tidak mengubah serialisasi kanonik");
assert.equal(contentSha256Hex(contentA), contentSha256Hex(contentB), "konten logis sama = SHA-256 sama");
// Reproduksi dari baris tersimpan jsonb (kunci sudah diurutkan PG) tetap sama:
const stored = JSON.parse(
  '{"groups":[{"items":[{"k":"tgl","v":"2026-12-31"}],"label":"Acara"}],"templateCode":"TPL-UND","title":"Undangan"}'
);
assert.equal(contentSha256Hex(stored), contentSha256Hex(contentA), "komputasi ulang dari content_json tersimpan = hash identik");
// Konten berbeda → hash berbeda.
assert.notEqual(contentSha256Hex({ ...contentA, title: "Undangan B" }), contentSha256Hex(contentA));
// Urutan array bermakna (bukan set).
assert.notEqual(
  contentSha256Hex({ groups: [1, 2] }),
  contentSha256Hex({ groups: [2, 1] }),
  "urutan elemen array tetap bermakna"
);
// Idempoten + unicode + nilai primitif.
assert.equal(canonicalJson(JSON.parse(canonicalJson(contentA))), canonicalJson(contentA), "kanonik idempoten");
assert.equal(contentSha256Hex({ judul: "Surat — edisi ✓" }), contentSha256Hex({ judul: "Surat — edisi ✓" }));
assert.equal(canonicalJson({ a: 1, b: undefined, c: null }), '{"a":1,"c":null}', "undefined dibuang, null dipertahankan");
ok("hash kanonik deterministik (urutan kunci/jsonb/array/idempoten/unicode)");

/* ── (b) Peran aktif penuh — SQL asli aksi tanda tangan vs PGlite ── */
const db = new PGlite();
const org = "10000000-0000-4000-8000-000000000001";
const sekretaris = "20000000-0000-4000-8000-000000000001";
const ketua = "20000000-0000-4000-8000-000000000002";
const konten = JSON.stringify({ templateCode: "TPL-UND", groups: [], title: "Uji" });

const actionSource = read("src/app/actions/document-endorsements.ts");
const actionBody = actionSource.slice(actionSource.indexOf("export async function endorseSecretariatDocument("));
const sqlStages = [...actionBody.matchAll(/await sql`([\s\S]*?)`/g)].map((match) => match[1]);
assert.equal(sqlStages.length, 2, "dua tahap tanda tangan punya SQL terjaga");

await db.exec(`CREATE SCHEMA v9;
  CREATE TABLE v9.organizations(id uuid PRIMARY KEY,status text,legal_name text,address text);
  CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
  CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
  CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);
`);
await db.query("INSERT INTO v9.organizations VALUES($1,'active','Organisasi Uji',NULL)", [org]);
await db.query("INSERT INTO v9.user_accounts VALUES($1),($2)", [sekretaris, ketua]);
for (const migration of [
  "0008_secretariat_document_register_and_files.sql",
  "0040_secretariat_document_generator.sql",
  "0045_secretariat_document_endorsements.sql",
]) {
  await db.exec(read("db/migrations/" + migration));
}
await db.exec(`CREATE TABLE v9.role_assignments (
  organization_id uuid NOT NULL, user_id uuid NOT NULL, role_key text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  valid_from timestamptz NOT NULL DEFAULT now(), valid_until timestamptz
);`);

function executeStage(stage, context) {
  const sqlText = sqlStages[stage === "penyusun" ? 0 : 1];
  const params = [];
  const queryText = sqlText.replace(/\$\{([^}]+)\}/g, (_, expression) => {
    assert.ok(Object.hasOwn(context, expression), `nilai fixture kurang: ${expression}`);
    params.push(context[expression]);
    return `$${params.length}`;
  });
  return db.query(queryText, params);
}
let docIndex = 0;
async function draft() {
  const document = (
    await db.query(
      "INSERT INTO v9.secretariat_documents(organization_id,number,title,category,document_date,owner_label,visibility) VALUES($1,$2,'Uji peran','Surat','2026-12-23','Sekretariat','internal') RETURNING id::text",
      [org, `UJI-D6-${++docIndex}`]
    )
  ).rows[0];
  const generation = (
    await db.query(
      "INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,1,'TPL-UND',$2,$3) RETURNING id::text",
      [document.id, konten, createHash("sha256").update(konten).digest("hex")]
    )
  ).rows[0];
  const version = (await db.query("SELECT updated_at::text AS version FROM v9.secretariat_documents WHERE id=$1", [document.id])).rows[0].version;
  return { id: document.id, generationId: generation.id, version };
}
function sign(doc, { stage = "penyusun", userId = sekretaris } = {}) {
  return executeStage(stage, {
    id: doc.id,
    generationId: doc.generationId,
    version: doc.version,
    "identity.organizationId": org,
    "identity.userId": userId,
    "identity.name": userId === ketua ? "Ketua Uji" : "Sekretaris Uji",
    kind: "routine",
    token: randomBytes(32).toString("hex"),
  });
}
async function setRole(userId, roleKey, { isActive = true, validFrom = "now()", validUntil = null } = {}) {
  await db.query("DELETE FROM v9.role_assignments WHERE user_id=$1 AND role_key=$2", [userId, roleKey]);
  await db.query(
    `INSERT INTO v9.role_assignments(organization_id,user_id,role_key,is_active,valid_from,valid_until) VALUES($1,$2,$3,$4,${validFrom},${validUntil ? `'${validUntil}'::timestamptz` : "NULL"})`,
    [org, userId, roleKey, isActive]
  );
}

try {
  /* Aktif & berlaku → penyusun menandatangani. */
  await setRole(sekretaris, "secretary");
  await setRole(ketua, "chair");
  const doc1 = await draft();
  assert.equal((await sign(doc1)).rows.length, 1, "sekretaris aktif & berlaku dapat menandatangani");
  ok("penugasan aktif & berlaku → tanda tangan diterima (positif)");

  /* Nonaktif → ditolak. */
  await setRole(sekretaris, "secretary", { isActive: false });
  const doc2 = await draft();
  assert.equal((await sign(doc2)).rows.length, 0, "penugasan nonaktif ditolak");
  ok("is_active=false → ditolak");

  /* Kadaluwarsa (valid_until lewat) → ditolak — inti perbaikan. */
  await setRole(sekretaris, "secretary", { validUntil: "2020-01-01T00:00:00Z" });
  const doc3 = await draft();
  assert.equal((await sign(doc3)).rows.length, 0, "penugasan kadaluwarsa ditolak (valid_until lewat)");
  ok("valid_until lewat → ditolak (kadaluwarsa = bukan peran aktif)");

  /* Belum berlaku (valid_from masa depan) → ditolak. */
  await setRole(sekretaris, "secretary", { validFrom: "now() + interval '1 day'" });
  const doc4 = await draft();
  assert.equal((await sign(doc4)).rows.length, 0, "penugasan belum berlaku ditolak (valid_from masa depan)");
  ok("valid_from masa depan → ditolak (belum berlaku)");

  /* Ketua kadaluwarsa tidak dapat mengesahkan; yang berlaku bisa. */
  await setRole(sekretaris, "secretary");
  await setRole(ketua, "chair", { validUntil: "2020-01-01T00:00:00Z" });
  const doc5 = await draft();
  assert.equal((await sign(doc5)).rows.length, 1, "penyusun berlaku menandatangani");
  assert.equal((await sign(doc5, { stage: "penanggung_jawab", userId: ketua })).rows.length, 0, "ketua kadaluwarsa ditolak mengesahkan");
  await setRole(ketua, "chair", { validUntil: "2030-01-01T00:00:00Z" });
  assert.equal((await sign(doc5, { stage: "penanggung_jawab", userId: ketua })).rows.length, 1, "ketua berlaku (valid_until nanti) mengesahkan");
  ok("ketua kadaluwarsa ditolak; penugasan berlaku (valid_until masa depan) diterima");

  /* ── (c) Kontrak sumber: jendela waktu di SEMUA guard peran penandatangan ── */
  const guardSites = [
    ["src/app/actions/document-endorsements.ts", 2],
    ["src/lib/document-endorsements.ts", 2],
    ["src/app/api/mobile/secretariat/documents/[id]/finalization/route.ts", 1],
  ];
  const windowPattern = /valid_from <= now\(\)[\s\S]{0,140}?(?:\w+\.)?valid_until IS NULL OR (?:\w+\.)?valid_until > now\(\)/g;
  for (const [file, expected] of guardSites) {
    const matches = read(file).match(windowPattern) ?? [];
    assert.ok(
      matches.length >= expected,
      `${file}: jendela valid_from/valid_until pada guard peran (nyata ${matches.length}, harap ≥${expected})`
    );
  }
  // Kedua situs hash memakai serialisasi kanonik, bukan JSON.stringify biasa.
  for (const file of [
    "src/app/actions/secretariat-documents.ts",
    "src/app/api/mobile/secretariat/letters/[id]/draft/route.ts",
  ]) {
    const source = read(file);
    assert.match(source, /canonicalJson\(content\)/, `${file}: contentJson dari canonicalJson`);
    assert.match(source, /contentSha256Hex\(content\)/, `${file}: hash dari contentSha256Hex`);
    assert.doesNotMatch(source, /JSON\.stringify\(content\)/, `${file}: tidak ada JSON.stringify(content) biasa`);
  }
  ok("kontrak: jendela waktu di 5 guard peran + serialisasi kanonik di 2 situs hash");

  console.log(`\ntest-d6-ttd-deterministik: PASS — ${passed} kelompok uji (hash kanonik deterministik + peran aktif penuh + kontrak sumber)`);
} finally {
  await db.close();
}
