#!/usr/bin/env node
/**
 * test-d1-peran.mjs — D1: matrix peran otomatis (Standards §4.2; acceptance D1 §17.2).
 *
 * (a) MATRIX EKSAK per peran: himpunan izin `permissionsFor()` dibandingkan
 *     SETARA dengan daftar kanonik di bawah (positif: setiap izin teruji;
 *     perubahan tak disengaja = merah).
 * (b) DITOLAK eksplisit per peran (prinsip P3 maker≠approver, P5 ketua-only,
 *     P6 platform admin tanpa data bisnis, isolasi scope bidang).
 * (c) Semantik wildcard `can()` (prefix `:*`, `field:read` generik, `*`).
 * (d) Kontrak `super_admin` tidak dapat diangkat lewat form penugasan.
 *
 * Modul ASLI session.ts + governance.ts ditranspile dan dijalankan apa adanya.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const read = (p) => readFileSync(resolve(p), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
  ).toString("base64");

/* Mock batas: session.ts hanya butuh permissionsFor + can (murni). */
const react = moduleUrl("export const cache=fn=>fn;");
const headers = moduleUrl(
  "export const headers=async()=>new Headers();export const cookies=async()=>({get:()=>undefined,set:()=>{},delete:()=>{}});"
);
const navigation = moduleUrl("export function redirect(url){throw new Error('redirect:'+url);}");
const db = moduleUrl(
  "export const rowsFromResult=x=>x;export const withConnectRetry=fn=>fn();export const getV9Sql=()=>{throw new Error('db tidak dipakai di uji matrix');};"
);
const identityUrl = moduleUrl(read("src/lib/identity.ts"));
const sessionSource = read("src/lib/session.ts")
  .replace('import "server-only";', "")
  .replaceAll('"react"', JSON.stringify(react))
  .replaceAll('"next/headers"', JSON.stringify(headers))
  .replaceAll('"next/navigation"', JSON.stringify(navigation))
  .replaceAll('"@/lib/db"', JSON.stringify(db))
  .replaceAll('"@/lib/identity"', JSON.stringify(identityUrl));
const session = await import(moduleUrl(sessionSource));
const governance = await import(moduleUrl(read("src/lib/governance.ts")));

const { permissionsFor, can } = session;

let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};
const key = (list) => [...list].sort().join("|");

/* ── (a) MATRIX EKSAK — himpunan izin kanonik per peran (sumber: implementasi) ── */
const MATRIX = {
  "super_admin|null": ["*"],
  "platform_admin|null": [
    "cms:publish", "files:manage", "files:upload", "files:read", "files:share",
    "portal:read", "catalog:read", "member:self",
  ],
  "organization_admin|null": [
    "organization:read", "organization:tasks:write", "secretariat:*", "documents:*",
    "files:*", "cms:publish", "document_center:review", "membership:activate", "member:self",
    "member:community:moderate", "approval:read", "field:read", "finance:read",
    "catalog:read", "portal:read",
  ],
  "chair|null": [
    "organization:read", "organization:tasks:write", "organization:team:approve",
    "secretariat:read", "documents:read", "documents:publish", "finance:read",
    "finance:journal:approve", "finance:accounts:approve", "finance:budget:approve",
    "finance:period:close", "approval:read", "field:read", "files:upload",
    "files:read", "files:share", "document_center:approve", "document_center:publish", "member:self", "catalog:read", "portal:read",
  ],
  "secretary|null": [
    "secretariat:*", "documents:*", "files:*", "cms:publish", "document_center:review",
    "approval:read",
    "field:read", "organization:read", "finance:read", "membership:activate",
    "member:community:moderate",
  ],
  "treasurer|null": [
    "finance:read", "finance:accounts:write", "finance:journal:write",
    "finance:journal:post", "finance:budget:write", "finance:period:write",
    "finance:period:close", "finance:request", "files:upload", "files:read",
    "files:share", "approval:read", "organization:read",
  ],
  "field_coordinator|usaha": [
    "field:usaha:*", "files:upload", "files:read", "files:share",
    "approval:submit", "finance:request",
  ],
  "field_coordinator|null": ["field:read", "approval:submit"],
  "field_staff|usaha": [
    "field:usaha:read", "field:usaha:activity:write", "files:upload", "files:read",
    "files:share",
  ],
  "field_staff|null": ["field:read"],
  "cashier|null": ["pos:sell", "catalog:read", "files:upload", "files:read"],
  "member|null": ["member:self", "files:upload", "files:read", "files:share"],
  "government_viewer|null": ["portal:read", "documents:read"],
  "ngo_viewer|null": ["portal:read", "documents:read"],
  "partner_viewer|null": ["portal:read", "documents:read"],
  "peran_tidak_dikenal|null": [],
};

for (const [slot, expected] of Object.entries(MATRIX)) {
  const [roleKey, field] = slot.split("|");
  const actual = permissionsFor(roleKey, field === "null" ? null : field);
  assert.equal(
    key(actual),
    key(expected),
    `matrix ${slot} tidak cocok.\n  harap: ${key(expected)}\n  nyata: ${key(actual)}`
  );
}
ok(`matrix eksak 15 slot peran (setara himpunan, positif mencakup semua izin)`);

/* ── (b) DITOLAK eksplisit — prinsip P3/P5/P6 + isolasi scope ── */
const identity = (roleKey, permissions, field) => ({
  userId: "u", organizationId: "o", memberId: "m", name: "n",
  role: roleKey, roleKey, scope: field ?? "organization", home: "/app",
  field: field ?? undefined, permissions, note: "",
});
const grants = (roleKey, field = null) => permissionsFor(roleKey, field);

const ditolak = [
  // P3: pembuat (maker) tidak boleh menyetujui karyanya sendiri.
  ["treasurer", null, "finance:journal:approve"],
  ["treasurer", null, "finance:accounts:approve"],
  ["treasurer", null, "finance:budget:approve"],
  // P5: keputusan tim/penugasan = Ketua saja.
  ["organization_admin", null, "organization:team:approve"],
  ["secretary", null, "organization:team:approve"],
  ["treasurer", null, "organization:team:approve"],
  // P6: platform admin tanpa data bisnis.
  ["platform_admin", null, "finance:read"],
  ["platform_admin", null, "secretariat:read"],
  ["platform_admin", null, "membership:activate"],
  ["platform_admin", null, "organization:read"],
  ["platform_admin", null, "pos:sell"],
  ["platform_admin", null, "member:community:moderate"],
  // Anggota biasa & kasir di luar kewenangannya.
  ["member", null, "pos:sell"],
  ["member", null, "finance:read"],
  ["member", null, "secretariat:read"],
  ["member", null, "membership:activate"],
  ["member", null, "cms:publish"],
  ["cashier", null, "finance:journal:write"],
  ["cashier", null, "pos:sell:refund"],
  ["cashier", null, "member:community:moderate"],
  // Scope bidang: koordinator/staf hanya bidangnya sendiri.
  ["field_coordinator", "usaha", "field:pertanian:manage"],
  ["field_coordinator", "usaha", "field:pertanian:read"],
  ["field_staff", "usaha", "field:usaha:manage"],
  ["field_staff", "usaha", "field:pertanian:activity:write"],
  ["field_coordinator", "usaha", "finance:journal:approve"],
  // Penonton portal hanya baca portal/dokumen.
  ["government_viewer", null, "member:self"],
  ["government_viewer", null, "finance:read"],
  ["ngo_viewer", null, "organization:tasks:write"],
  ["partner_viewer", null, "secretariat:read"],
  // Peran tidak dikenal = nol izin.
  ["peran_tidak_dikenal", null, "member:self"],
  ["peran_tidak_dikenal", null, "portal:read"],
];
for (const [roleKey, field, permission] of ditolak) {
  assert.equal(
    can(identity(roleKey, grants(roleKey, field), field), permission),
    false,
    `${roleKey}${field ? "/" + field : ""} seharusnya DITOLAK untuk ${permission}`
  );
}
ok(`ditolak eksplisit ${ditolak.length} kasus (P3/P5/P6 + isolasi scope + peran tak dikenal)`);

/* ── (c) Semantik wildcard & scope positif ── */
assert.equal(can(identity("treasurer", grants("treasurer")), "finance:journal:write"), true, "bendahara menulis jurnal");
assert.equal(can(identity("chair", grants("chair")), "finance:journal:approve"), true, "ketua menyetujui jurnal");
assert.equal(can(identity("organization_admin", grants("organization_admin")), "field:pertanian:read"), true, "grant field:read generik membaca bidang");
assert.equal(can(identity("organization_admin", grants("organization_admin")), "field:pertanian:manage"), false, "field:read generik TIDAK memberi manage");
assert.equal(can(identity("secretary", grants("secretary")), "documents:publish"), true, "wildcard documents:* mencakup publish");
assert.equal(can(identity("field_coordinator", grants("field_coordinator", "usaha"), "usaha"), "field:usaha:manage"), true, "koordinator mengelola bidangnya");
assert.equal(can(identity("field_staff", grants("field_staff", "usaha"), "usaha"), "field:usaha:activity:write"), true, "staf menulis aktivitas bidangnya");
assert.equal(can(identity("super_admin", grants("super_admin")), "izin:apa:saja"), true, "super_admin wildcard penuh");
assert.equal(can(identity("member", grants("member")), "member:self"), true, "anggota mengelola diri sendiri");
ok("semantik wildcard (field:read generik, :*, field:<bidang>:*, *) + 9 kasus positif");

/* ── (d) Kontrak super_admin tidak dapat diangkat lewat form (Gap G1) ── */
assert.ok(!governance.ASSIGNMENT_ROLE_KEYS.includes("super_admin"), "super_admin TIDAK ada di ASSIGNMENT_ROLE_KEYS");
assert.equal(governance.ASSIGNMENT_ROLE_KEYS.length, 12, "12 peran resmi dapat diangkat");
for (const roleKey of governance.ASSIGNMENT_ROLE_KEYS) {
  assert.ok(permissionsFor(roleKey, null).length > 0, `peran ${roleKey} punya izin`);
  assert.ok(!permissionsFor(roleKey, null).includes("*"), `peran ${roleKey} TANPA wildcard penuh`);
}
assert.ok(
  governance.DELEGATABLE_POWERS.every((power) => can(identity("chair", grants("chair")), power)),
  "semua kekuasaan terdelegasi dimiliki Ketua (pemberi delegasi)"
);
ok("kontrak super_admin tidak dapat diangkat + 12 peran tanpa wildcard penuh + delegasi ⊆ Ketua");

console.log(`\ntest-d1-peran: PASS — ${passed} kelompok uji (matrix eksak + ${ditolak.length} ditolak + wildcard + kontrak)`);
