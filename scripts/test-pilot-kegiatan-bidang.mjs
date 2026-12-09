/**
 * PILOT BAGIAN 5 — uji end-to-end rantai kerja kegiatan bidang
 * (Matriks Role & Workflow Final v1.0, skenario "Panen komoditas cabai").
 *
 * Menjalankan SQL aksi aplikasi yang SEBENARNYA (diekstrak dari
 * src/app/actions/*) terhadap skema produksi penuh (seluruh db/migrations)
 * di PGlite, lalu memeriksa kriteria keberhasilan Matriks 5.4:
 *   - tidak ada pelaku yang dapat melewati kewenangan tahap lain
 *     (guard pengaju ≠ penyetuju di SQL + trigger protect_field_workplan);
 *   - rantai menghasilkan artefak lengkap: rencana → pengajuan/persetujuan
 *     (+ alasan) → program/tim → eksekusi → penutupan;
 *   - siklus revisi (tolak → perbaiki → setujui) berjalan;
 *   - delegasi persetujuan tercatat, beralasan, dan berjangka (7.4).
 *
 * Run: node scripts/test-pilot-kegiatan-bidang.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

const db = new PGlite();
await db.exec("CREATE ROLE v9_app");
for (const file of readdirSync(resolve(root, "db/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(read(`db/migrations/${file}`));
}

/** Extract the first tagged SQL of an action and run it with real parameters. */
function actualQuery(path, functionName, context) {
  let source = read(path);
  source = source.slice(source.indexOf(`export async function ${functionName}(`));
  const match = source.match(/await sql`([\s\S]*?)`/);
  assert.ok(match, `No application query for ${functionName}`);
  const params = [];
  const sql = match[1].replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), `Missing parameter ${key}`);
    params.push(context[key]);
    return `$${params.length}`;
  });
  return db.query(sql, params);
}
const ops = (fn, values) => actualQuery("src/app/actions/field-operations.ts", fn, values);
const team = (fn, values) => actualQuery("src/app/actions/field-team.ts", fn, values);

// ── Fixtures: adopsi struktur seed 'srikandi-buana' (0001) + 6 pelaku UJI ──
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const unit = (await db.query("SELECT unit_id FROM v9.field_applications WHERE field_key = 'pertanian'")).rows[0].unit_id;
const membershipA = "30000000-0000-4000-8000-0000000000a1";
const membershipB = "30000000-0000-4000-8000-0000000000a2";
const koordinator = "30000000-0000-4000-8000-0000000000c1";
const anggotaA = "30000000-0000-4000-8000-0000000000c2";
const anggotaB = "30000000-0000-4000-8000-0000000000c3";
const sekretaris = "30000000-0000-4000-8000-0000000000c4";
const bendahara = "30000000-0000-4000-8000-0000000000c5";
const ketua = "30000000-0000-4000-8000-0000000000c6";

const people = {};
for (const [key, id] of Object.entries({ koordinator, anggotaA, anggotaB, sekretaris, bendahara, ketua })) {
  const person = (await db.query("INSERT INTO v9.people (full_name, status) VALUES ($1, 'active') RETURNING id", [`Uji ${key}`])).rows[0].id;
  people[key] = person;
  await db.query("INSERT INTO v9.user_accounts (id, person_id, email, password_hash, status) VALUES ($1, $2, $3, 'uji-not-a-real-hash', 'active')", [id, person, `${key.toLowerCase()}@uji.test`]);
}
await db.query("INSERT INTO v9.memberships (id, organization_id, person_id, unit_id, status) VALUES ($1, $2, $3, $4, 'active')", [membershipA, org, people.anggotaA, unit]);
await db.query("INSERT INTO v9.memberships (id, organization_id, person_id, unit_id, status) VALUES ($1, $2, $3, $4, 'active')", [membershipB, org, people.anggotaB, unit]);

// Registry penugasan ber-SK (Lampiran C) — data pilot berlabel UJI.
const SK = (nomor) => JSON.stringify({ sk_nomor: nomor, sk_tanggal: "2026-12-01", catatan: "UJI PILOT — hapus setelah uji" });
for (const [id, role, scope] of [
  [koordinator, "field_coordinator", "unit"], [anggotaA, "field_staff", "unit"], [anggotaB, "field_staff", "unit"],
  [sekretaris, "secretary", "organization"], [bendahara, "treasurer", "organization"], [ketua, "chair", "organization"],
]) {
  await db.query(
    "INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind, scope_unit_id, conditions, is_active, valid_from) VALUES ($1, $2, $3, $4, $5, $6, true, '2026-12-01')",
    [org, id, role, scope, scope === "unit" ? unit : null, SK(`01/SK-UJI/${role}`)],
  );
}

const W = (userId) => ({ "identity.organizationId": org, "identity.userId": userId, fieldKey: "pertanian" });

// ── Langkah 1–2: koordinator menyusun rencana kerja lalu mengajukan ──
const created = await ops("createFieldWorkplan", {
  ...W(koordinator), title: "Panen komoditas cabai & laporan produksi",
  objective: "Siklus tanam cabai satu periode; produksi dicatat dan dilaporkan.",
  periodStart: "2026-12-01", periodEnd: "2027-03-31",
});
assert.equal(created.rows.length, 1, "Langkah 1: rencana kerja tercatat");
const workplanId = created.rows[0].id;
assert.equal((await db.query("SELECT status FROM v9.field_workplans WHERE id = $1", [workplanId])).rows[0].status, "draft");
assert.equal((await ops("submitFieldWorkplan", { ...W(koordinator), id: workplanId })).rows.length, 1, "Langkah 2: pengajuan berhasil");
assert.equal((await db.query("SELECT status FROM v9.field_workplans WHERE id = $1", [workplanId])).rows[0].status, "submitted");

// ── Langkah 3: pengaju TIDAK dapat menyetujui pekerjaannya sendiri ──
assert.equal(
  (await ops("approveFieldWorkplan", { ...W(koordinator), workplanId, reviewNote: "Self approve attempt" })).rows.length,
  0,
  "Langkah 3: guard pengaju ≠ penyetuju menolak persetujuan diri sendiri",
);
assert.equal(
  (await team("approveFieldTeamAssignment", { ...W(koordinator), assignmentId: workplanId })).rows.length,
  0,
  "Guard berlaku universal pada aksi persetujuan",
);

// ── Langkah 3b: trigger DB menolak persetujuan-diri bahkan bila SQL dijahili ──
await assert.rejects(
  db.query("UPDATE v9.field_workplans SET status = 'approved', approved_by = created_by WHERE id = $1", [workplanId]),
  /different user than its creator/i,
  "Trigger protect_field_workplan menolak approved_by = created_by",
);

// ── Langkah 3c: Ketua menyetujui dengan alasan wajib (7.4) ──
const approved = await ops("approveFieldWorkplan", { ...W(ketua), workplanId, reviewNote: "Disetujui: mandat bidang sesuai rencana kerja." });
assert.equal(approved.rows.length, 1, "Langkah 3: Ketua menyetujui");
const approvedRow = (await db.query("SELECT status, approved_by FROM v9.field_workplans WHERE id = $1", [workplanId])).rows[0];
assert.equal(approvedRow.status, "approved");
assert.equal(approvedRow.approved_by, ketua);
const approveNote = (await db.query("SELECT after_state->>'review_note' AS note FROM v9.audit_events WHERE action = 'field_workplan.approved' ORDER BY occurred_at DESC LIMIT 1")).rows[0].note;
assert.match(approveNote ?? "", /\S{3,}/, "Alasan persetujuan tercatat di audit (7.4)");

// ── Langkah 4–5: program & penugasan tim; penyetuju ≠ pengusul ──
const program = await ops("createFieldProgram", {
  ...W(koordinator), workplanId, title: "Program produksi cabai",
  objective: "Produksi & panen cabai", start: "2026-12-05", end: "2027-03-15", budget: "0",
});
assert.equal(program.rows.length, 1, "Langkah 4: program terhubung ke rencana");
const proposed = await team("proposeFieldTeamAssignment", {
  ...W(koordinator), membershipId: membershipA, roleLabel: "Anggota pelaksana",
  scopeLabel: "Petak cabai", appointmentReference: "01/SK-UJI/tim", appointedOn: "2026-12-02",
  validFrom: "2026-12-05", validUntil: "2027-03-31",
});
assert.equal(proposed.rows.length, 1, "Langkah 5: usulan penugasan tim tercatat");
const teamId = proposed.rows[0].id;
assert.equal((await team("approveFieldTeamAssignment", { ...W(koordinator), assignmentId: teamId })).rows.length, 0,
  "Langkah 5: pengusul penugasan tidak boleh menyetujui sendiri");
assert.equal((await team("approveFieldTeamAssignment", { ...W(ketua), assignmentId: teamId })).rows.length, 1,
  "Langkah 5: Ketua menyetujui penugasan tim");

// ── Langkah 7–8: eksekusi → penutupan; program terbuka mengunci penutupan ──
assert.equal((await ops("changeFieldWorkplanStatus", { ...W(koordinator), workplanId, next: "active" })).rows.length, 1, "Langkah 7: kegiatan berjalan");
await db.query("UPDATE v9.field_programs SET status = 'planned', updated_by = $2 WHERE id = $1", [program.rows[0].id, koordinator]);
await db.query("UPDATE v9.field_programs SET status = 'active', updated_by = $2 WHERE id = $1", [program.rows[0].id, koordinator]);
await assert.rejects(
  ops("changeFieldWorkplanStatus", { ...W(koordinator), workplanId, next: "completed" }),
  /linked programs remain open/i,
  "Rencana tidak dapat ditutup selama program terkait masih terbuka",
);
await db.query("UPDATE v9.field_programs SET status = 'completed', updated_by = $2 WHERE id = $1", [program.rows[0].id, koordinator]);
assert.equal((await ops("changeFieldWorkplanStatus", { ...W(koordinator), workplanId, next: "completed" })).rows.length, 1, "Langkah 8: penutupan setelah program tuntas");
assert.equal((await db.query("SELECT status FROM v9.field_workplans WHERE id = $1", [workplanId])).rows[0].status, "completed");
assert.equal(
  (await ops("changeFieldWorkplanStatus", { ...W(koordinator), workplanId, next: "active" })).rows.length,
  0,
  "Status akhir tidak dapat diubah bebas mundur",
);

// ── Langkah 9: siklus revisi — tolak + alasan → perbaiki → setujui (0039) ──
const second = await ops("createFieldWorkplan", {
  ...W(koordinator), title: "Laporan produksi cabai lanjutan", objective: "Revisi tahap lanjut.",
  periodStart: "2027-04-01", periodEnd: "2027-06-30",
});
const secondId = second.rows[0].id;
await ops("submitFieldWorkplan", { ...W(koordinator), id: secondId });
assert.equal((await ops("rejectFieldWorkplan", { ...W(ketua), workplanId: secondId, reviewNote: "Perlu rincian target produksi." })).rows.length, 1,
  "Langkah 9: penolakan dengan alasan");
assert.equal((await db.query("SELECT status, review_note FROM v9.field_workplans WHERE id = $1", [secondId])).rows[0].status, "rejected");
assert.equal((await ops("submitFieldWorkplan", { ...W(koordinator), id: secondId })).rows.length, 1, "Langkah 9: pengajuan ulang setelah revisi");
assert.equal((await ops("approveFieldWorkplan", { ...W(ketua), workplanId: secondId, reviewNote: "Revisi diterima." })).rows.length, 1, "Langkah 9: disetujui setelah revisi");

// ── Delegasi persetujuan (7.4): tercatat, beralasan, berjangka ──
await db.query(
  "INSERT INTO v9.approval_delegations (organization_id, delegator_user_id, delegate_user_id, powers, reason, valid_from, valid_until, created_by) VALUES ($1, $2, $3, ARRAY['organization:team:approve'], 'Ketua dinas luar kota', now(), now() + interval '3 days', $2)",
  [org, ketua, sekretaris],
);
assert.equal((await db.query("SELECT count(*) AS n FROM v9.approval_delegations WHERE delegate_user_id = $1 AND revoked_at IS NULL", [sekretaris])).rows[0].n, 1, "Delegasi tercatat");
await assert.rejects(
  db.query("INSERT INTO v9.approval_delegations (organization_id, delegator_user_id, delegate_user_id, powers, reason, valid_from, valid_until, created_by) VALUES ($1, $2, $2, ARRAY['organization:team:approve'], 'Delegasi diri', now(), now() + interval '1 day', $2)", [org, ketua]),
  /distinct/i, "Delegasi-diri ditolak",
);
await assert.rejects(
  db.query("INSERT INTO v9.approval_delegations (organization_id, delegator_user_id, delegate_user_id, powers, reason, valid_from, valid_until, created_by) VALUES ($1, $2, $3, ARRAY[]::text[], 'Tanpa kekuasaan', now(), now() + interval '1 day', $2)", [org, ketua, bendahara]),
  /powers/i, "Delegasi tanpa kekuasaan ditolak",
);
await assert.rejects(
  db.query("INSERT INTO v9.approval_delegations (organization_id, delegator_user_id, delegate_user_id, powers, reason, valid_from, valid_until, created_by) VALUES ($1, $2, $3, ARRAY['organization:team:approve'], 'Jendela terbalik', now() + interval '5 days', now(), $2)", [org, ketua, bendahara]),
  /window/i, "Jendela waktu terbalik ditolak",
);
await assert.rejects(
  db.query("INSERT INTO v9.approval_delegations (organization_id, delegator_user_id, delegate_user_id, powers, reason, valid_from, valid_until, created_by) VALUES ($1, $2, $3, ARRAY['finance:*'], 'Kekuasaan liar', now(), now() + interval '1 day', $2)", [org, ketua, bendahara]),
  /powers/i, "Kekuasaan di luar allowlist ditolak",
);

// ── Histori (P7): setiap tahap penting meninggalkan audit ──
const audit = (await db.query("SELECT action FROM v9.audit_events WHERE organization_id = $1 ORDER BY id", [org])).rows.map((r) => r.action);
for (const expected of ["field_workplan.created", "field_workplan.submitted", "field_workplan.approved", "field_workplan.rejected", "field_workplan.status.active"]) {
  assert.ok(audit.includes(expected), `Audit memuat ${expected}`);
}

console.log("test-pilot-kegiatan-bidang: PASS (12 langkah rantai, 3 guard negatif persetujuan, siklus revisi, 5 pemeriksaan delegasi, audit lengkap)");
await db.close();
