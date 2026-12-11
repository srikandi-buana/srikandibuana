/**
 * Uji status personal, kendali privasi profil, riwayat sosial, dan kelola
 * massal hubungan sosial (migrasi 0083/0084) terhadap PostgreSQL nyata (PGlite).
 * Modul aplikasi ASLI ditranspilkan dan dijalankan apa adanya (pola
 * test-member-email.mjs) — logika visibilitas tidak disalin ke dalam uji.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText,
  ).toString("base64");

const db = new PGlite();
const scope = { db, identity: null, forumUser: null };
globalThis.__sosialPrivasiFixture = scope;

const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__sosialPrivasiFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__sosialPrivasiFixture.identity;}
export async function getIdentity(){return globalThis.__sosialPrivasiFixture.identity;}
export function can(){return true;}`);
const cacheUrl = moduleUrl("export function revalidatePath(){}");
const navUrl = moduleUrl(`export function redirect(url){throw Object.assign(new Error('NEXT_REDIRECT'),{digest:'NEXT_REDIRECT;'+url});}`);
const serverOnlyUrl = moduleUrl("export {}");
const forumUrl = moduleUrl(`export async function getCurrentForumUser(){return globalThis.__sosialPrivasiFixture.forumUser;}
export function buatSlugTopik(judul){return String(judul??'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,80);}
export function peranBolehModerasi(){return false;}`);
const filesUrl = moduleUrl(`export const MAX_FILE_BYTES=1024;export function isAllowedFile(){return false;}export function sanitizeStoredFileName(s){return String(s);}export async function storeFileBlob(){return null;}export async function uploadCloudinaryAsset(){return null;}export function verifyFileSignature(){return false;}export function sha256Hex(){return '';}export function isCloudinaryConfigured(){return false;}export async function fetchStoredAsset(){return null;}`);
const pesanUrl = moduleUrl(`export async function muatPreferensi(){return {izinPengikut:'semua',izinPermintaanPesan:'semua'};}`);

const cvUrl = moduleUrl(read("../src/app/actions/profile-cv.ts")
  .replace('"@/lib/db"', JSON.stringify(dbUrl))
  .replace('"@/lib/session"', JSON.stringify(sessionUrl))
  .replace('"@/lib/cloudinary-files"', JSON.stringify(filesUrl)));
const profilUrl = moduleUrl(read("../src/lib/member-profile-view.ts")
  .replaceAll('"server-only"', JSON.stringify(serverOnlyUrl))
  .replaceAll('"@/lib/db"', JSON.stringify(dbUrl)));
const direktoriUrl = moduleUrl(read("../src/lib/direktori-anggota.ts")
  .replaceAll('"@/lib/db"', JSON.stringify(dbUrl)));
const riwayatUrl = moduleUrl(read("../src/lib/member-riwayat.ts")
  .replaceAll('"server-only"', JSON.stringify(serverOnlyUrl))
  .replaceAll('"@/lib/db"', JSON.stringify(dbUrl)));
const komunitasUrl = moduleUrl(read("../src/app/actions/komunitas.ts")
  .replace('"next/navigation"', JSON.stringify(navUrl))
  .replace('"next/cache"', JSON.stringify(cacheUrl))
  .replace('"@/lib/db"', JSON.stringify(dbUrl))
  .replace('"@/lib/session"', JSON.stringify(sessionUrl))
  .replace('"@/lib/community-forum"', JSON.stringify(forumUrl))
  .replace('"@/lib/cloudinary-files"', JSON.stringify(filesUrl))
  .replaceAll('"@/lib/pesan"', JSON.stringify(pesanUrl))
  .replaceAll("'@/lib/pesan'", JSON.stringify(pesanUrl)));

const cv = await import(cvUrl);
const profil = await import(profilUrl);
const direktori = await import(direktoriUrl);
const riwayat = await import(riwayatUrl);
const komunitas = await import(komunitasUrl);

let org;
async function buatAnggota(nomor) {
  const email = `orang-${nomor}@example.test`;
  const person = (await db.query("INSERT INTO v9.people(full_name, email) VALUES($1, $2) RETURNING id", [`Orang ${nomor}`, email])).rows[0].id;
  const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash, status) VALUES($1, $2, 'x', 'active') RETURNING id", [person, email])).rows[0].id;
  await db.query("INSERT INTO v9.memberships(organization_id, person_id, status) VALUES($1, $2, 'active')", [org, person]);
  return { person, akun };
}
const form = (isi) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(isi)) f.set(k, v);
  return f;
};

try {
  await db.exec("CREATE ROLE v9_app");
  for (const name of [
    "0001_v9_identity_and_membership.sql", "0002_membership_interest_context.sql", "0004_membership_interest_org_scope.sql",
    "0017_native_finance_journal_core.sql", "0022_person_interests.sql",
  ]) await db.exec(read("../db/migrations/" + name));
  // Stub dependensi minimum: 0043 mengubah v9.secretariat_document_files yang
  // lahir pada rantai migrasi dokumen sekretariat — uji ini tidak menyentuhnya.
  await db.exec("CREATE TABLE IF NOT EXISTS v9.secretariat_document_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), file_data bytea)");
  for (const name of [
    "0027_finance_member_contribution_allocations.sql",
    "0043_shared_cloudinary_file_service.sql",
    "0046_member_portal_invitations.sql", "0047_member_invitation_email_delivery.sql", "0052_membership_interest_email.sql",
    "0053_people_email_verification.sql", "0054_member_pending_assignment.sql",
    "0063_registration_pathways.sql", "0064_community_staged_verification.sql", "0065_grant_reference_sequence_usage.sql",
    "0067_community_forum.sql", "0068_community_announcements_agenda.sql", "0069_community_forum_unification.sql",
    "0071_member_profile_and_auto_membership.sql", "0073_people_postal_code.sql", "0074_community_social_layer.sql",
    "0077_user_follow.sql", "0078_user_profile_social.sql",
    "0083_profil_status_dan_privasi.sql", "0084_riwayat_sosial.sql",
  ]) await db.exec(read("../db/migrations/" + name));
  org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;

  const pemilik = await buatAnggota("satu");
  const tetangga = await buatAnggota("dua");
  const kawan = await buatAnggota("tiga");

  // —— 1. Migrasi 0083: status personal dibatasi 160 karakter ——
  await assert.rejects(
    db.query("INSERT INTO v9.person_profiles(person_id, organization_id, status_personal) VALUES($1, $2, $3)", [pemilik.person, org, "x".repeat(161)]),
    "status personal > 160 karakter wajib ditolak basis data",
  );

  // —— 2. simpanStatusPersonal (aksi asli): trim + potong 160 + upsert ——
  scope.identity = { organizationId: org, userId: pemilik.akun, roleKey: "member" };
  assert.equal((await cv.simpanStatusPersonal({ statusPersonal: "  Sedang fokus panen raya  " })).ok, true);
  let row = (await db.query("SELECT status_personal FROM v9.person_profiles WHERE person_id=$1", [pemilik.person])).rows[0];
  assert.equal(row.status_personal, "Sedang fokus panen raya", "spasi dirapikan");
  await cv.simpanStatusPersonal({ statusPersonal: "z".repeat(300) });
  row = (await db.query("SELECT char_length(status_personal) AS n FROM v9.person_profiles WHERE person_id=$1", [pemilik.person])).rows[0];
  assert.equal(row.n, 160, "panjang maksimum 160");

  // —— 3. simpanPrivasiProfil (aksi asli): ketat === true, tidak menimpa status ——
  assert.equal((await cv.simpanPrivasiProfil({
    tampilkanAktivitas: false,
    tampilkanRingkasan: true,
    tampilkanMinat: false,
    tampilkanPendidikan: true,
    tampilkanPengalaman: true,
    tampilkanKeterampilan: "true",
  })).ok, true);
  row = (await db.query("SELECT * FROM v9.person_profiles WHERE person_id=$1", [pemilik.person])).rows[0];
  assert.equal(row.tampilkan_aktivitas, false);
  assert.equal(row.tampilkan_minat, false);
  assert.equal(row.tampilkan_pendidikan, true);
  assert.equal(row.tampilkan_keterampilan, false, "nilai non-boolean dianggap nonaktif (ketat)");
  assert.equal(row.status_personal, "z".repeat(160), "simpan privasi tidak menimpa status personal");

  // —— 4. loadMemberProfileView: pemilik melihat semua; pemirsa lain tersaring ——
  await db.query(`INSERT INTO v9.person_educations(organization_id, person_id, institution, level, sort_order) VALUES($1, $2, 'SMK Tani', 'SMA/SMK', 0)`, [org, pemilik.person]);
  await db.query(`INSERT INTO v9.person_experiences(organization_id, person_id, organization_name, role_title, kind, sort_order) VALUES($1, $2, 'KWT', 'Anggota', 'organisasi', 0)`, [org, pemilik.person]);
  await db.query(`INSERT INTO v9.person_skills(organization_id, person_id, skill_label) VALUES($1, $2, 'Menjahit')`, [org, pemilik.person]);
  await db.query(`INSERT INTO v9.person_interests(organization_id, person_id, interest_key, interest_label) VALUES($1, $2, 'bercocok-tanam', 'Bercocok tanam')`, [org, pemilik.person]);
  await db.query(`INSERT INTO v9.person_profiles(person_id, organization_id, summary) VALUES($1, $2, 'Ringkasan uji') ON CONFLICT (person_id) DO UPDATE SET summary = EXCLUDED.summary`, [tetangga.person, org]);

  const milikSaya = await profil.loadMemberProfileView(org, pemilik.person, pemilik.akun);
  assert.equal(milikSaya.tersembunyi.length, 0, "pemilik tidak melihat bagian tersembunyi");
  assert.equal(milikSaya.educations.length, 1);
  assert.equal(milikSaya.interests.length, 1);
  assert.ok(milikSaya.statusPersonal.startsWith("z"), "status personal ikut termuat");

  const pandanganOrang = await profil.loadMemberProfileView(org, pemilik.person, tetangga.akun);
  assert.deepEqual(pandanganOrang.tersembunyi, ["aktivitas", "minat", "keterampilan"], "bagian yang dimatikan tercatat (ketat === true)");
  assert.equal(pandanganOrang.educations.length, 1, "pendidikan yang diizinkan tetap tampil");
  assert.equal(pandanganOrang.interests.length, 0, "minat tersembunyi dari pemirsa lain");
  assert.equal(pandanganOrang.aktivitasTerbaru.length, 0, "aktivitas tersembunyi dari pemirsa lain");
  assert.equal(pandanganOrang.jumlahPostingan, 0, "statistik aktivitas ikut disembunyikan");

  const tanpaPengaturan = await profil.loadMemberProfileView(org, tetangga.person, pemilik.akun);
  assert.equal(tanpaPengaturan.tersembunyi.length, 0, "tanpa pengaturan (baris lama) semua bagian tampil");
  assert.equal(tanpaPengaturan.summary, "Ringkasan uji");

  // —— 5. loadDirektoriAnggota: saringan & penanda mengikuti privasi ——
  await db.query("INSERT INTO komunitas.kategori(slug, nama) VALUES('umum', 'Umum') ON CONFLICT (slug) DO NOTHING");
  await db.query(`INSERT INTO komunitas.topik(kategori_id, penulis_id, slug, judul, isi, status)
    SELECT k.id, $1, 'topik-uji', 'Topik uji', 'isi', 'aktif' FROM komunitas.kategori k WHERE k.slug='umum'`, [tetangga.akun]);
  await db.query(`INSERT INTO v9.person_interests(organization_id, person_id, interest_key, interest_label) VALUES($1, $2, 'bercocok-tanam', 'Bercocok tanam')`, [org, tetangga.person]);
  await db.query(`INSERT INTO v9.person_interests(organization_id, person_id, interest_key, interest_label) VALUES($1, $2, 'bercocok-tanam', 'Bercocok tanam')`, [org, kawan.person]);
  await db.query(`INSERT INTO v9.person_interests(organization_id, person_id, interest_key, interest_label) VALUES($1, $2, 'memasak', 'Memasak')`, [org, pemilik.person]);
  await db.query(`INSERT INTO komunitas.balasan(topik_id, penulis_id, isi)
    SELECT t.id, $1, 'balasan uji' FROM komunitas.topik t WHERE t.slug='topik-uji'`, [pemilik.akun]);

  const saringMinat = await direktori.loadDirektoriAnggota(tetangga.akun, { minat: ["bercocok-tanam"] });
  assert.ok(saringMinat.some((i) => i.personId === kawan.person), "pemakai terlihat dengan minat terbuka; dapat=" + JSON.stringify(saringMinat.map((i) => ({ n: i.nama, minat: i.minat }))));
  assert.ok(!saringMinat.some((i) => i.personId === pemilik.person), "minat tersembunyi tidak cocok untuk saringan");
  const semua = await direktori.loadDirektoriAnggota(tetangga.akun, { tab: "semua" });
  const barisPemilik = semua.find((i) => i.personId === pemilik.person);
  assert.ok(barisPemilik, "pemilik tetap terdaftar di direktori");
  assert.equal(barisPemilik.aktivitasSosialPada, null, "status aktivitas ikut privasi");
  assert.equal(barisPemilik.minat.length, 0, "minat disembunyikan pada kartu");
  const semuaDariPemilik = await direktori.loadDirektoriAnggota(pemilik.akun, { tab: "semua" });
  const barisTetangga = semuaDariPemilik.find((i) => i.personId === tetangga.person);
  assert.ok(barisTetangga?.aktivitasSosialPada, "aktivitas terbuka tetap tampil");

  // —— 6. Kait riwayat pada aksi sosial nyata ——
  scope.forumUser = { userId: pemilik.akun };
  await komunitas.toggleIkutiPengguna(form({ diikuti_id: tetangga.akun }));
  let hubungan = (await db.query("SELECT aksi, target_label FROM komunitas.riwayat_sosial WHERE user_id=$1 ORDER BY dibuat_pada DESC LIMIT 1", [pemilik.akun])).rows[0];
  assert.equal(hubungan.aksi, "ikuti_pengguna");
  assert.equal(hubungan.target_label, "Orang dua", "label sasaran dibekukan pada peristiwa");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM komunitas.ikuti_pengguna WHERE pengikut_id=$1", [pemilik.akun])).rows[0].n, 1);

  await komunitas.toggleFavoritProfil(form({ target_id: tetangga.akun }));
  hubungan = (await db.query("SELECT aksi FROM komunitas.riwayat_sosial WHERE user_id=$1 ORDER BY dibuat_pada DESC LIMIT 1", [pemilik.akun])).rows[0];
  assert.equal(hubungan.aksi, "favorit_profil");

  await db.query("INSERT INTO komunitas.kategori(slug, nama) VALUES('kopi', 'Kopi')");
  await komunitas.toggleIkutiKategori(form({ kategori: "kopi" }));
  hubungan = (await db.query("SELECT aksi, target_label FROM komunitas.riwayat_sosial WHERE user_id=$1 ORDER BY dibuat_pada DESC LIMIT 1", [pemilik.akun])).rows[0];
  assert.equal(hubungan.aksi, "ikuti_kategori");
  assert.equal(hubungan.target_label, "Kopi");
  await komunitas.toggleIkutiKategori(form({ kategori: "kopi" }));
  hubungan = (await db.query("SELECT aksi FROM komunitas.riwayat_sosial WHERE user_id=$1 ORDER BY dibuat_pada DESC LIMIT 1", [pemilik.akun])).rows[0];
  assert.equal(hubungan.aksi, "berhenti_ikuti_kategori");

  const laporan = await komunitas.laporkanAkun({ ok: false, message: "" }, form({ terlapor_id: tetangga.akun, alasan: "spam_penipuan", detail: "uji" }));
  assert.equal(laporan.ok, true, "laporan terkirim");
  hubungan = (await db.query("SELECT aksi FROM komunitas.riwayat_sosial WHERE user_id=$1 ORDER BY dibuat_pada DESC LIMIT 1", [pemilik.akun])).rows[0];
  assert.equal(hubungan.aksi, "lapor_akun");

  // —— 7. Hapus massal: dua jenis sekaligus + riwayat tercatat ——
  const daftar = await direktori.muatHubunganSosialSaya(pemilik.akun);
  assert.equal(daftar.mengikuti.length, 1);
  assert.equal(daftar.favorit.length, 1);
  assert.equal(daftar.kategori.length, 0, "kategori sudah berhenti pada langkah sebelumnya");
  const hasil = await komunitas.hapusHubunganSosialMassal({
    target: [`ikuti:${tetangga.akun}`, `favorit:${tetangga.akun}`, "ikuti:99999999-9999-4999-8999-999999999999", "racun:apalah"],
  });
  assert.equal(hasil.ok, true);
  assert.equal(hasil.dihapus, 2, "hanya sasaran sah milik sendiri yang dihapus");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM komunitas.ikuti_pengguna WHERE pengikut_id=$1", [pemilik.akun])).rows[0].n, 0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM komunitas.favorit_profil WHERE pemilik_id=$1", [pemilik.akun])).rows[0].n, 0);
  const setelah = await direktori.muatHubunganSosialSaya(pemilik.akun);
  assert.equal(setelah.mengikuti.length + setelah.favorit.length + setelah.kategori.length, 0);
  const riwayatMassal = (await db.query("SELECT count(*)::int AS n FROM komunitas.riwayat_sosial WHERE user_id=$1 AND aksi IN ('berhenti_ikuti_pengguna','hapus_favorit_profil')", [pemilik.akun])).rows[0].n;
  assert.equal(riwayatMassal, 2, "tiap penghapusan massal tercatat (ikuti + favorit)");

  // —— 8. loadRiwayatSaya: arsip sosial gabungan nyata ——
  await komunitas.toggleIkutiPengguna(form({ diikuti_id: tetangga.akun }));
  const arsip = await riwayat.loadRiwayatSaya(pemilik.akun, org);
  assert.equal(arsip.unavailable, false);
  const jenis = new Set(arsip.sosial.map((item) => item.jenis));
  assert.ok(jenis.has("ikuti_pengguna"), "perubahan hubungan tercatat");
  assert.ok(jenis.has("lapor_akun"), "laporan tercatat");
  assert.ok(arsip.sosial.every((item) => item.waktu), "setiap baris berwaktu");
  const arsipTetangga = await riwayat.loadRiwayatSaya(tetangga.akun, org);
  assert.ok(arsipTetangga.sosial.some((item) => item.jenis === "postingan"), "postingan masuk arsip sosial");

  console.log("✓ test-sosial-privasi: SEMUA BERHASIL (status personal, privasi per bagian, direktori, riwayat sosial, hapus massal)");
} catch (error) {
  console.error("FAIL test-sosial-privasi:", error);
  process.exitCode = 1;
}
