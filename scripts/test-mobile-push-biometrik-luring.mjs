/**
 * test-mobile-push-biometrik-luring.mjs — langkah 48 (penutup Gelombang K):
 * push notifikasi server (kawat penugasan tugas), kunci biometrik, dan mode
 * luring baca-saja. Bagian runtime memakai PGlite + modul tiruan; bagian
 * layar diperiksa sebagai kontrak sumber.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"", "g");

/* ── 1. Skema nyata (0001–0009: identitas + field_tasks) ── */
const db = new PGlite();
globalThis.__mpDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__mpDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);

await db.exec("CREATE ROLE v9_app");
const migrasi = readdirSync(new URL("../db/migrations/", import.meta.url))
  .filter((nama) => /^000[1-9]_/.test(nama))
  .sort();
assert.ok(migrasi.includes("0009_field_applications_operational_core.sql"), "migrasi 0009 ditemukan");
for (const file of migrasi) await db.exec(read(`../db/migrations/${file}`));
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='field_tasks'")).rows[0].n, 1, "tabel field_tasks siap");
console.log("PASS 1/5 skema identitas + tugas siap (rantai 0001–0009)");

/* ── Fixture identitas ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const buatAnggota = async (nama, email) => {
  const orang = (await db.query("INSERT INTO v9.people (full_name) VALUES ($1) RETURNING id", [nama])).rows[0].id;
  const user = (await db.query("INSERT INTO v9.user_accounts (person_id, email, password_hash, status) VALUES ($1,$2,'x','active') RETURNING id", [orang, email])).rows[0].id;
  await db.query("INSERT INTO v9.memberships (organization_id, person_id, status) VALUES ($1,$2,'active')", [org, orang]);
  return user;
};
const actorId = await buatAnggota("Bu Pengurus", "pengurus@test.id");
const targetId = await buatAnggota("Pak Tani", "tani@test.id");
const target2Id = await buatAnggota("Bu Tani Dua", "tani2@test.id");
const orangAsing = (await db.query("INSERT INTO v9.people (full_name) VALUES ('Tanpa Anggota') RETURNING id")).rows[0].id;
const userAsing = (await db.query("INSERT INTO v9.user_accounts (person_id, email, password_hash, status) VALUES ($1,'telanjang@test.id','x','active') RETURNING id", [orangAsing])).rows[0].id;

/* ── 2. Push notifikasi server: kawat penugasan tugas (runtime) ── */
globalThis.__mpIdentity = { userId: actorId, organizationId: org, name: "Bu Pengurus", permissions: ["organization:tasks:write"] };
globalThis.__mpNotif = [];
const nextCache = moduleUrl(`export const revalidatePath = () => {};`);
const sessionMock = moduleUrl(`export const requireIdentity = async () => globalThis.__mpIdentity;`);
const fieldsMock = moduleUrl(`export const FIELDS_BY_SLUG = { pertanian: { label: "Pertanian" }, usaha: { label: "Usaha" } };`);
const notifMock = moduleUrl(`export const kirimNotifikasi = async (input) => { globalThis.__mpNotif.push(input); return { web: "sent", mobile: "sent" }; };`);
const replace = (s) => s
  .replace(quote("next/cache"), JSON.stringify(nextCache))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionMock))
  .replace(quote("@/config/fields"), JSON.stringify(fieldsMock))
  .replace(quote("@/lib/notifikasi"), JSON.stringify(notifMock));

const mt = await import(moduleUrl(replace(read("../src/app/actions/management-tasks.ts"))));

let hasil = await mt.createManagementTask({
  title: "Semai benih cabai", fieldKey: "pertanian", assigneeLabel: "Pak Tani",
  assigneeUserId: targetId, dueDate: "2026-12-31", priority: "sedang",
});
assert.equal(hasil.ok, true, "tugas berhasil dibuat");
assert.equal(globalThis.__mpNotif.length, 1, "penugasan memicu satu notifikasi");
const n1 = globalThis.__mpNotif[0];
assert.equal(n1.userId, targetId, "notifikasi ditujukan ke penanggung jawab");
assert.equal(n1.kind, "tugas.penugasan");
assert.match(n1.routeMobile, /^\/tasks\?taskId=[0-9a-f-]{36}$/, "route mobile membawa id tugas");
assert.match(n1.url, /^\/app\/bidang\/pertanian\/tugas$/);
assert.match(n1.isi, /Semai benih cabai/);

hasil = await mt.createManagementTask({
  title: "Tugas untuk diri sendiri", fieldKey: "pertanian", assigneeLabel: "Saya",
  assigneeUserId: actorId, dueDate: "2026-12-31", priority: "rendah",
});
assert.equal(hasil.ok, true);
assert.equal(globalThis.__mpNotif.length, 1, "penugasan ke diri sendiri TIDAK memicu notifikasi");

hasil = await mt.createManagementTask({
  title: "Tugas untuk akun asing", fieldKey: "pertanian", assigneeLabel: "X",
  assigneeUserId: userAsing, dueDate: "2026-12-31", priority: "rendah",
});
assert.equal(hasil.ok, false, "akun tanpa keanggotaan aktif ditolak");
assert.equal(globalThis.__mpNotif.length, 1, "penugasan gagal tidak memicu notifikasi");

const taskId = (await db.query("SELECT id::text AS id FROM v9.field_tasks WHERE title='Semai benih cabai'")).rows[0].id;
hasil = await mt.reassignManagementTask(taskId, target2Id, "Bu Tani Dua", "2027-01-15");
assert.equal(hasil.ok, true, "delegasi ulang berhasil");
assert.equal(globalThis.__mpNotif.length, 2, "delegasi ulang memicu notifikasi kedua");
assert.equal(globalThis.__mpNotif[1].userId, target2Id, "notifikasi delegasi ke penerima baru");
assert.match(globalThis.__mpNotif[1].isi, /Semai benih cabai/);
const auditRow = (await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='field_task.reassigned' AND entity_id=$1", [taskId])).rows[0];
assert.equal(auditRow.n, 1, "delegasi tercatat di audit");
console.log("PASS 2/5 push server: penugasan & delegasi tugas berbunyi, self-assign & gagal bisu");

/* ── 3. Cache luring baca-saja (runtime) ── */
const fsMock = moduleUrl(`
  const berkas = new Map();
  export class File {
    constructor(dir, name) { this.key = String(name); }
    async write(text) { berkas.set(this.key, String(text)); }
    async text() { if (!berkas.has(this.key)) throw new Error("ENOENT"); return berkas.get(this.key); }
  }
  export const Paths = { cache: "cache" };
  globalThis.__mpBerkas = berkas;
`);
const offline = await import(moduleUrl(read("../apps/mobile/src/offline-cache.ts").replace(quote("expo-file-system"), JSON.stringify(fsMock))));

await offline.simpanCache("materi", { materials: [{ slug: "cabai" }] });
const cache = await offline.bacaCache("materi");
assert.ok(cache, "cache tersimpan dapat dibaca");
assert.deepEqual(cache.data, { materials: [{ slug: "cabai" }] });
assert.ok(!Number.isNaN(new Date(cache.disimpanPada).getTime()), "stempel waktu valid");
assert.equal(await offline.bacaCache("tidak-ada"), null, "cache kosong = null");
globalThis.__mpBerkas.set("sb-luring-rusak.json", "{oops");
assert.equal(await offline.bacaCache("rusak"), null, "cache rusak = null, bukan crash");
assert.match(offline.waktuSingkat(cache.disimpanPada), /^\d{2}\/\d{2} \d{2}:\d{2}$/, "format waktu singkat");
console.log("PASS 3/5 cache luring: simpan/baca, stempel waktu, gagal-aman");

/* ── 4. Kawat biometrik (sumber) ── */
const bio = read("../apps/mobile/src/biometrik.ts");
assert.match(bio, /expo-local-authentication/, "memakai sensor perangkat");
assert.match(bio, /disableDeviceFallback: false/, "kunci perangkat tetap cadangan jujur");
assert.match(bio, /hasHardwareAsync[\s\S]*isEnrolledAsync/, "memeriksa sensor & data terdaftar");
assert.match(bio, /tidak memiliki sensor biometrik/, "ketiadaan sensor dijelaskan apa adanya");
assert.match(bio, /SecureStore/, "preferensi disimpan aman di perangkat");
const security = read("../apps/mobile/app/settings-security.tsx");
assert.match(security, /KUNCI BIOMETRIK/, "pengaturan kunci biometrik tampil");
assert.match(security, /autentikasiBiometrik\(/, "verifikasi wajib sebelum mengubah kunci");
assert.match(security, /bio\.pesan/, "status tidak tersedia ditampilkan jujur");
const layout = read("../apps/mobile/app/_layout.tsx");
assert.match(layout, /BiometricGate/, "gate terpasang di akar aplikasi");
assert.match(layout, /AppState/, "kunci aktif saat kembali dari latar");
assert.match(layout, /Terkunci/, "layar kunci tampil menutupi konten");
assert.match(read("../apps/mobile/package.json"), /"expo-local-authentication": "~?58/, "dependensi terpasang");
console.log("PASS 4/5 biometrik: sensor jujur, verifikasi sebelum ubah, gate akar aplikasi");

/* ── 5. Kawat luring & push (sumber) ── */
const cacheModul = read("../apps/mobile/src/offline-cache.ts");
assert.match(cacheModul, /TIDAK ada antrean tulis luring/, "prinsip jujur tanpa tulis luring tertulis");
assert.match(cacheModul, /memalsukan waktu kejadian/, "alasan penolakan tulis luring dijelaskan");
for (const file of ["../apps/mobile/app/materials.tsx", "../apps/mobile/app/tasks.tsx"]) {
  const sumber = read(file);
  assert.match(sumber, /simpanCache[<(]/, `${file}: cache disimpan saat daring`);
  assert.match(sumber, /bacaCache[<(]/, `${file}: fallback cache saat luring`);
  assert.match(sumber, /status === 0/, `${file}: hanya kegagalan jaringan yang memicu mode luring`);
  assert.match(sumber, /Mode luring/, `${file}: mode luring diumumkan terbuka`);
}
const mtSumber = read("../src/app/actions/management-tasks.ts");
assert.match(mtSumber, /kirimNotifikasi/, "aksi tugas memanggil pengirim notifikasi");
assert.match(mtSumber, /tugas\.penugasan/, "jenis notifikasi penugasan");
assert.match(mtSumber, /push tidak pernah menggagalkan aksi/, "push fire-and-forget jujur");
console.log("PASS 5/5 kawat luring & push: tanpa tulis luring, fallback jaringan, kawat notifikasi");
