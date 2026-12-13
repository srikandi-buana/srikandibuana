/**
 * Uji aksi penugasan peran & penambahan pengurus ber-SK
 * (src/app/actions/management-assignments.ts) terhadap PostgreSQL nyata (PGlite).
 *
 * SQL aksi diekstrak dari sumber apa adanya lalu dijalankan seperti pada
 * produksi (pola sama dengan test-member-onboarding.mjs), sehingga galat
 * "Gagal: terjadi kesalahan saat menyimpan" dapat direproduksi di sini dan
 * tidak kembali lagi. Skenario mencakup: orang baru tanpa akun (jalur undangan
 * + SK), orang berakun (jalur penugasan langsung), pengulangan (duplikat
 * ditolak tanpa merusak), serta pencatatan SK untuk anggota berakun.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const digest = (token) => createHash("sha256").update(token).digest("hex");
const db = new PGlite();

/** Ekstrak blok `await sql\`…\`` ke-n dari sebuah fungsi aksi, jalankan dengan parameter. */
function query(path, fn, context, index = 0) {
  const source = read(path).split(`export async function ${fn}(`)[1];
  assert.ok(source, fn);
  const matches = [...source.matchAll(/await sql`([\s\S]*?)`/g)];
  assert.ok(matches[index], fn);
  const params = [];
  const text = matches[index][1].replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), key);
    params.push(context[key]);
    return `$${params.length}`;
  });
  return db.query(text, params);
}

const AKSI = "../src/app/actions/management-assignments.ts";
let org, user;

// Penjaga: setiap blok `await sql` pada berkas aksi harus seimbang tanda
// kurungnya — kurung ekstra pada jsonb_build_object pernah membuat seluruh
// aksi "Gagal: terjadi kesalahan saat menyimpan".
{
  const sumber = read(AKSI);
  for (const [i, m] of [...sumber.matchAll(/await sql`([\s\S]*?)`/g)].entries()) {
    const blok = m[1];
    let depth = 0;
    for (const ch of blok) {
      if (ch === "(") depth += 1;
      if (ch === ")") depth -= 1;
      assert.ok(depth >= 0, `blok sql ke-${i}: kurung tutup tanpa pasangan`);
    }
    assert.equal(depth, 0, `blok sql ke-${i}: tanda kurung tidak seimbang`);
  }
}

function konteks(isi) {
  return {
    "identity.organizationId": org,
    "identity.userId": user,
    telepon: "",
    catatan: "",
    note: "",
    scopeUnitId: "",
    validUntil: "",
    tokenHash: digest(randomBytes(32).toString("hex")),
    ...isi,
  };
}

function jumlahPenugasanAktif(userId, roleKey) {
  return db.query(
    "SELECT count(*)::int AS n FROM v9.role_assignments WHERE user_id=$1 AND role_key=$2 AND is_active=true",
    [userId, roleKey],
  ).then((r) => r.rows[0].n);
}

try {
  await db.exec("CREATE ROLE v9_app");
  for (const name of [
    "0001_v9_identity_and_membership.sql",
    "0002_membership_interest_context.sql",
    "0004_membership_interest_org_scope.sql",
    "0046_member_portal_invitations.sql",
    "0047_member_invitation_email_delivery.sql",
    "0052_membership_interest_email.sql",
    "0053_people_email_verification.sql",
    "0054_member_pending_assignment.sql",
  ]) {
    await db.exec(read("../db/migrations/" + name));
  }
  org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
  user = (await db.query(
    "INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('petugas@example.test',$1,'active') RETURNING id",
    [digest("x")],
  )).rows[0].id;

  console.log("• Skenario 1: orang BARU tanpa akun — penambahan pengurus + SK (jalur undangan)…");
  const s1 = konteks({
    nama: "Budi Santoso",
    email: "budi@example.test",
    telepon: "081234567890",
    roleKey: "chair",
    scopeKind: "organization",
    validFrom: "2026-12-01",
    validUntil: "2027-12-31",
    skNomor: "01/SK-KWT/XII/2026",
    skTanggal: "2026-12-01",
  });
  const hasil1 = await query(AKSI, "appointOfficer", s1, 0);
  assert.equal(hasil1.rows.length, 1, "orang baru: satu baris hasil");
  assert.equal(hasil1.rows[0].kind, "invited", "tanpa akun → jalur undangan");
  const undangan = (await db.query(
    "SELECT pending_assignment, token_hash FROM v9.member_portal_invitations WHERE email='budi@example.test' AND consumed_at IS NULL AND revoked_at IS NULL",
  )).rows;
  assert.equal(undangan.length, 1, "satu undangan terbuka");
  assert.equal(undangan[0].pending_assignment.sk_nomor, "01/SK-KWT/XII/2026", "isian SK ikut tersimpan");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.people WHERE lower(email)='budi@example.test'")).rows[0].n,
    1,
    "orang tidak terduplikasi",
  );

  console.log("• Skenario 2: ulangi untuk orang yang sama — tidak boleh terduplikasi/merusak…");
  const s2 = konteks({
    nama: "Budi Santoso",
    email: "budi@example.test",
    telepon: "081234567890",
    roleKey: "chair",
    scopeKind: "organization",
    validFrom: "2026-12-01",
    skNomor: "01/SK-KWT/XII/2026",
    skTanggal: "2026-12-01",
  });
  const hasil2 = await query(AKSI, "appointOfficer", s2, 0);
  assert.ok(hasil2.rows.length <= 1, "pengulangan: hasil tetap satu jalur");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.people WHERE lower(email)='budi@example.test'")).rows[0].n,
    1,
    "pengulangan tidak menggandakan orang",
  );

  console.log("• Skenario 3: orang SUDAH berakun — penugasan SK langsung aktif…");
  const email3 = "siti@example.test";
  const person3 = (await db.query(
    "INSERT INTO v9.people(full_name,email,email_verified_at) VALUES('Siti Rahayu',$1,now()) RETURNING id",
    [email3],
  )).rows[0].id;
  const akun3 = (await db.query(
    "INSERT INTO v9.user_accounts(person_id,email,password_hash,status) VALUES($1,$2,$3,'active') RETURNING id",
    [person3, email3, digest("y")],
  )).rows[0].id;
  const hasil3 = await query(
    AKSI,
    "appointOfficer",
    konteks({
      nama: "Siti Rahayu",
      email: email3,
      roleKey: "secretary",
      scopeKind: "organization",
      validFrom: "2026-12-01",
      skNomor: "02/SK-KWT/XII/2026",
      skTanggal: "2026-12-01",
    }),
    0,
  );
  assert.equal(hasil3.rows.length, 1, "berakun: satu baris hasil");
  assert.equal(hasil3.rows[0].kind, "assigned", "berakun → penugasan langsung");
  assert.equal(await jumlahPenugasanAktif(akun3, "secretary"), 1, "penugasan SK aktif tercatat");

  console.log("• Skenario 4: pencatatan SK untuk anggota berakun (createRoleAssignment)…");
  const hasil4 = await query(
    AKSI,
    "createRoleAssignment",
    konteks({
      userId: akun3,
      roleKey: "treasurer",
      scopeKind: "organization",
      validFrom: "2026-12-01",
      skNomor: "03/SK-KWT/XII/2026",
      skTanggal: "2026-12-01",
      note: "Uji catatan",
    }),
    0,
  );
  assert.equal(hasil4.rows.length, 1, "SK tercatat");
  assert.equal(await jumlahPenugasanAktif(akun3, "treasurer"), 1, "peran bendahara aktif");
  const hasil4b = await query(
    AKSI,
    "createRoleAssignment",
    konteks({
      userId: akun3,
      roleKey: "treasurer",
      scopeKind: "organization",
      validFrom: "2026-12-01",
      skNomor: "03/SK-KWT/XII/2026",
      skTanggal: "2026-12-01",
    }),
    0,
  );
  assert.equal(hasil4b.rows.length, 0, "duplikat peran aktif ditolak (stale) tanpa galat");
  assert.equal(await jumlahPenugasanAktif(akun3, "treasurer"), 1, "tetap satu");

  console.log("• Skenario 5: blok email gagal/delivered (pendamping undangan)…");
  const hasilGagal = await query(AKSI, "appointOfficer", s2, 1);
  assert.equal(hasilGagal.rows.length, 1, "undangan dicabut + tercatat saat email gagal");
  const hasilDelivered = await query(AKSI, "appointOfficer", s2, 2);
  assert.equal(hasilDelivered.rows.length, 0, "undangan tercabut tidak dikirim ulang");

  console.log("• Skenario 6: pengakhiran penugasan (endRoleAssignment)…");
  const idTugas = (await db.query(
    "SELECT id FROM v9.role_assignments WHERE user_id=$1 AND role_key='treasurer' AND is_active=true",
    [akun3],
  )).rows[0].id;
  const hasil6 = await query(
    AKSI,
    "endRoleAssignment",
    konteks({ assignmentId: idTugas, reason: "Masa tugas berakhir" }),
    0,
  );
  assert.equal(hasil6.rows.length, 1, "penugasan diakhiri");
  assert.equal(await jumlahPenugasanAktif(akun3, "treasurer"), 0, "tidak lagi aktif");

  console.log("• Skenario 7: ubah peran penugasan satu klik (isian SK tetap)…");
  const idSekretaris = (await db.query(
    "SELECT id FROM v9.role_assignments WHERE user_id=$1 AND role_key='secretary' AND is_active=true",
    [akun3],
  )).rows[0].id;
  const hasil7 = await query(
    AKSI,
    "ubahPeranPenugasan",
    konteks({ assignmentId: idSekretaris, roleKey: "treasurer" }),
    0,
  );
  assert.equal(hasil7.rows.length, 1, "peran berubah tepat satu baris");
  assert.equal(
    (await db.query("SELECT role_key FROM v9.role_assignments WHERE id=$1", [idSekretaris])).rows[0].role_key,
    "treasurer",
    "role_key kini bendahara (isian SK tidak tersentuh)",
  );
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='role_assignment.updated'")).rows[0].n,
    1,
    "audit role_assignment.updated tersimpan satu peristiwa",
  );
  const hasil7b = await query(
    AKSI,
    "ubahPeranPenugasan",
    konteks({ assignmentId: idSekretaris, roleKey: "treasurer" }),
    0,
  );
  assert.equal(hasil7b.rows.length, 0, "perubahan ke peran yang sama ditolak (stale)");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='role_assignment.updated'")).rows[0].n,
    1,
    "perubahan basi tidak meninggalkan jejak audit palsu",
  );

  console.log("• Skenario 8: perbarui isian SK (satu berkas, semua aktif + satu penugasan)…");
  const hasil8 = await query(
    AKSI,
    "perbaruiIsianSK",
    konteks({ sasaran: "all", semua: true, sasaranLabel: "semua_penugasan_aktif", skNomor: "04/SK-KWT/XII/2026", skTanggal: "2026-12-05" }),
    0,
  );
  assert.equal(hasil8.rows.length, 1, "perbaruan SK untuk semua penugasan aktif berjalan");
  const skSesudah8 = (await db.query("SELECT conditions->>'sk_nomor' AS sk FROM v9.role_assignments WHERE id=$1", [idSekretaris])).rows[0].sk;
  assert.equal(skSesudah8, "04/SK-KWT/XII/2026", "isian SK terbarui (penugasan tetap aktif)");
  const hasil8b = await query(
    AKSI,
    "perbaruiIsianSK",
    konteks({ sasaran: "all", semua: true, sasaranLabel: "semua_penugasan_aktif", skNomor: "04/SK-KWT/XII/2026", skTanggal: "2026-12-05" }),
    0,
  );
  assert.equal(hasil8b.rows.length, 0, "perbaruan identik ditolak (stale)");
  const hasil8c = await query(
    AKSI,
    "perbaruiIsianSK",
    konteks({ sasaran: idSekretaris, semua: false, sasaranLabel: "satu_penugasan", skNomor: "05/SK-KWT/XII/2026", skTanggal: "2026-12-06" }),
    0,
  );
  assert.equal(hasil8c.rows.length, 1, "perbaruan satu penugasan berjalan");
  const skSesudah8c = (await db.query("SELECT conditions->>'sk_nomor' AS sk FROM v9.role_assignments WHERE id=$1", [idSekretaris])).rows[0].sk;
  assert.equal(skSesudah8c, "05/SK-KWT/XII/2026", "isian SK satu penugasan terbarui");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='role_assignment.sk_updated'")).rows[0].n,
    2,
    "audit role_assignment.sk_updated tercatat dua peristiwa",
  );

  console.log("• Skenario 9: kirim ulang tautan aktivasi (rotasi token + audit + basi)…");
  const s9 = konteks({
    nama: "Anda Wijaya",
    email: "anda-wijaya@example.test",
    telepon: "081234567891",
    roleKey: "secretary",
    scopeKind: "organization",
    validFrom: "2026-12-01",
    skNomor: "06/SK-KWT/XII/2026",
    skTanggal: "2026-12-06",
  });
  await query(AKSI, "appointOfficer", s9, 0);
  const undangan9 = (await db.query(
    "SELECT id, token_hash FROM v9.member_portal_invitations WHERE email='anda-wijaya@example.test' AND consumed_at IS NULL AND revoked_at IS NULL",
  )).rows[0];
  assert.ok(undangan9, "undangan pengurus baru terbuka");
  const hasil9 = await query(
    AKSI,
    "kirimUlangAktivasiPengurus",
    konteks({ invitationId: undangan9.id, tokenHash: digest("rotasi-9a") }),
    0,
  );
  assert.equal(hasil9.rows.length, 1, "rotasi undangan berjalan satu baris");
  const sesudah9 = (await db.query(
    "SELECT token_hash, (expires_at > now()) AS hidup, smtp_accepted_at FROM v9.member_portal_invitations WHERE id=$1",
    [undangan9.id],
  )).rows[0];
  assert.equal(sesudah9.token_hash, digest("rotasi-9a"), "token dirotasi ke tautan baru");
  assert.equal(sesudah9.hidup, true, "masa berlaku 48 jam dihitung ulang");
  assert.equal(sesudah9.smtp_accepted_at, null, "penanda terkirim dikosongkan sampai SMTP mengonfirmasi");
  const hasil9tandai = await query(
    AKSI,
    "kirimUlangAktivasiPengurus",
    konteks({ invitationId: undangan9.id, tokenHash: digest("rotasi-9a") }),
    1,
  );
  assert.equal(hasil9tandai.rows.length, 1, "penanda diterima SMTP tercatat");
  const hasil9ulang = await query(
    AKSI,
    "kirimUlangAktivasiPengurus",
    konteks({ invitationId: undangan9.id, tokenHash: digest("rotasi-9a") }),
    1,
  );
  assert.equal(hasil9ulang.rows.length, 0, "penanda tidak digandakan");
  const undanganBasi = (await db.query(
    "SELECT id FROM v9.member_portal_invitations WHERE email='budi@example.test' AND revoked_at IS NOT NULL LIMIT 1",
  )).rows[0];
  assert.ok(undanganBasi, "undangan tercabut tersedia sebagai sasaran basi");
  const hasil9basi = await query(
    AKSI,
    "kirimUlangAktivasiPengurus",
    konteks({ invitationId: undanganBasi.id, tokenHash: digest("rotasi-9basi") }),
    0,
  );
  assert.equal(hasil9basi.rows.length, 0, "undangan tercabut ditolak (stale)");

  console.log("• Skenario 10: batalkan undangan aktivasi (revoked + audit + basi)…");
  const s10 = konteks({
    nama: "Citra Lestari",
    email: "citra-lestari@example.test",
    telepon: "081234567892",
    roleKey: "treasurer",
    scopeKind: "organization",
    validFrom: "2026-12-01",
    skNomor: "07/SK-KWT/XII/2026",
    skTanggal: "2026-12-07",
  });
  await query(AKSI, "appointOfficer", s10, 0);
  const undangan10 = (await db.query(
    "SELECT id FROM v9.member_portal_invitations WHERE email='citra-lestari@example.test' AND consumed_at IS NULL AND revoked_at IS NULL",
  )).rows[0];
  assert.ok(undangan10, "undangan pengurus baru terbuka");
  const hasil10 = await query(AKSI, "batalkanUndanganPengurus", konteks({ invitationId: undangan10.id }), 0);
  assert.equal(hasil10.rows.length, 1, "pembatalan undangan berjalan satu baris");
  const sesudah10 = (await db.query(
    "SELECT (revoked_at IS NOT NULL) AS batal FROM v9.member_portal_invitations WHERE id=$1",
    [undangan10.id],
  )).rows[0];
  assert.equal(sesudah10.batal, true, "undangan ditandai revoked");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='officer.invitation_revoked'")).rows[0].n,
    1,
    "audit officer.invitation_revoked tercatat",
  );
  const hasil10ulang = await query(AKSI, "batalkanUndanganPengurus", konteks({ invitationId: undangan10.id }), 0);
  assert.equal(hasil10ulang.rows.length, 0, "pembatalan ulang ditolak (stale)");
  const hasil10kirim = await query(
    AKSI,
    "kirimUlangAktivasiPengurus",
    konteks({ invitationId: undangan10.id, tokenHash: digest("rotasi-10") }),
    0,
  );
  assert.equal(hasil10kirim.rows.length, 0, "kirim ulang setelah dibatalkan ditolak (stale)");

  console.log("✓ test-management-assignments: SEMUA BERHASIL (undangan+SK, langsung, duplikat, SK peran, email gagal, akhiri, ubah peran, perbarui SK, kirim ulang, batalkan undangan)");
} catch (error) {
  console.error("✗ test-management-assignments:", error.message);
  process.exitCode = 1;
}
