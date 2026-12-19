/**
 * test-sensor-iot.mjs — Sensor IoT kolam & lahan (langkah 49).
 * 5 bagian: (1) skema 0117; (2) aksi perangkat (token sekali, hash, audit);
 * (3) ingest API (auth perangkat, validasi jujur, batch 1–20); (4) ambang &
 * peringatan (transisi aman→melanggar, notifikasi sekali); (5) kawat sumber.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");
const sha256 = (t) => createHash("sha256").update(t).digest("hex");

/* ── 1. Skema 0117 ── */
console.log("=== 1. Skema 0117 (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
globalThis.__tutNotif = [];
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const notifUrl = moduleUrl(`export async function kirimNotifikasi(x){globalThis.__tutNotif.push(x);return {push:0,inApp:1};}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const sensorUrl = moduleUrl(read("../src/lib/sensor.ts"));
const fieldsUrl = moduleUrl(read("../src/config/fields.ts"));

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0009_field_applications_operational_core.sql", "0117_sensor_readings.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}
const org = (await db.query("SELECT id::text AS id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const person = (await db.query("INSERT INTO v9.people(full_name) VALUES('Pengguna Uji') RETURNING id")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(person_id,email,password_hash) VALUES($1,'sensor@example.test','$2b$10$u000000000000000000000uBdV0pM3zQ8pB1cD2eF3gH4jK5lM6nO') RETURNING id", [person])).rows[0].id;

for (const tabel of ["sensor_devices", "sensor_readings", "sensor_alerts"]) {
  const n = (await db.query(`SELECT count(*) FROM v9.${tabel}`)).rows[0].count;
  assert.equal(Number(n), 0, `v9.${tabel} siap`);
}
{
  await assert.rejects(
    () => db.query("INSERT INTO v9.sensor_devices(organization_id,field_key,device_code,name,secret_hash,target_kind) VALUES ($1,'pertanian','X','Sensor',$2,'astronot')", [org, sha256("t")]),
    /sensor_devices_target_kind|check/i,
    "target_kind di luar daftar ditolak CHECK",
  );
  const dev = (await db.query("INSERT INTO v9.sensor_devices(organization_id,field_key,device_code,name,secret_hash,target_kind) VALUES ($1,'pertanian','DEV-0','Sensor kolam',$2,'kolam') RETURNING id", [org, sha256("dev0")])).rows[0].id;
  await assert.rejects(
    () => db.query("INSERT INTO v9.sensor_readings(organization_id,device_id,metric,value,recorded_at) VALUES ($1,$2,'ph',99999999,now())", [org, dev]),
    /sensor_readings_value|check/i,
    "nilai di luar rentang kolom ditolak CHECK",
  );
}
const ledger = (await db.query("SELECT checksum FROM v9.schema_migrations WHERE name = '0117_sensor_readings.sql'")).rows[0];
assert.equal(ledger?.checksum, "sha256:sensor-readings-20261230", "checksum ledger 0117");
console.log("PASS 1 — skema 0117 (tabel, CHECK, ledger)");

/* ── 2. Aksi perangkat (runtime) ── */
console.log("=== 2. Aksi perangkat (runtime) ===");
const aksi = await import(moduleUrl(read("../src/app/actions/sensor.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/sensor"), JSON.stringify(sensorUrl))
  .replace(quote("@/config/fields"), JSON.stringify(fieldsUrl))));

// Guard: tanpa izin manage → ditolak.
globalThis.__tutStub.identity = { userId: user, organizationId: org, permissions: ["field:pertanian:read"] };
await assert.rejects(() => aksi.createSensorDevice({ fieldKey: "pertanian", deviceCode: "KOLAM-01", name: "Sensor kolam timur", targetKind: "kolam" }), /Forbidden/, "guard field:manage");
globalThis.__tutStub.identity = { userId: user, organizationId: org, permissions: ["field:pertanian:manage", "field:pertanian:read"] };

const dibuat = await aksi.createSensorDevice({ fieldKey: "pertanian", deviceCode: "KOLAM-01", name: "Sensor kolam timur", targetKind: "kolam", targetLabel: "Kolam timur", locationNote: "Depan gudang pakan" });
assert.equal(dibuat.ok, true, dibuat.message);
assert.match(dibuat.token, /^sens_[A-Za-z0-9_-]{48}$/, "format token perangkat");
assert.match(dibuat.message, /sekali/, "peringatan token sekali di pesan");
{
  const row = (await db.query("SELECT secret_hash, status, target_kind FROM v9.sensor_devices WHERE device_code = 'KOLAM-01'")).rows[0];
  assert.equal(row.secret_hash, sha256(dibuat.token), "hash sha256(token) yang disimpan");
  assert.notEqual(row.secret_hash, dibuat.token, "token mentah tidak disimpan");
  assert.equal(row.status, "active");
  const audit = (await db.query("SELECT after_state::text AS isi FROM v9.audit_events WHERE action = 'sensor_device.created'")).rows[0];
  assert.ok(audit, "audit sensor_device.created");
  assert.ok(!audit.isi.includes(dibuat.token), "token tidak bocor ke audit");
}
assert.equal((await aksi.createSensorDevice({ fieldKey: "pertanian", deviceCode: "KOLAM-01", name: "Duplikat", targetKind: "kolam" })).ok, false, "kode perangkat unik per organisasi");
assert.equal((await aksi.createSensorDevice({ fieldKey: "pertanian", deviceCode: "!", name: "x", targetKind: "kolam" })).ok, false, "kode tidak sah ditolak");
assert.equal((await aksi.createSensorDevice({ fieldKey: "pertanian", deviceCode: "OK-2", name: "Sensor lahan", targetKind: "planet" })).ok, false, "jenis sasaran tidak sah ditolak");

const devId = (await db.query("SELECT id::text AS id FROM v9.sensor_devices WHERE device_code = 'KOLAM-01'")).rows[0].id;
assert.equal((await aksi.updateSensorDeviceStatus(devId, "paused", "a")).ok, false, "alasan 3–500 karakter wajib");
const dijeda = await aksi.updateSensorDeviceStatus(devId, "paused", "Kalibrasi sensor mingguan");
assert.equal(dijeda.ok, true, dijeda.message);
assert.equal((await db.query("SELECT status FROM v9.sensor_devices WHERE id = $1", [devId])).rows[0].status, "paused");
assert.equal((await aksi.updateSensorDeviceStatus(devId, "paused", "Ulang")).ok, false, "status sama ditolak");
{
  const audit = (await db.query("SELECT after_state::text AS isi FROM v9.audit_events WHERE action = 'sensor_device.status_changed'")).rows[0];
  assert.match(audit.isi, /Kalibrasi sensor mingguan/, "alasan tercatat di audit");
}

const tokenLama = dibuat.token;
const diputar = await aksi.rotateSensorSecret(devId);
assert.equal(diputar.ok, true, diputar.message);
assert.match(diputar.token, /^sens_[A-Za-z0-9_-]{48}$/);
assert.notEqual(diputar.token, tokenLama, "token baru berbeda");
assert.equal((await db.query("SELECT secret_hash FROM v9.sensor_devices WHERE id = $1", [devId])).rows[0].secret_hash, sha256(diputar.token), "hash token lama diganti");
console.log("PASS 2 — aksi perangkat (guard, token sekali, hash, audit, rotasi)");

/* ── 3. Ingest API (runtime) ── */
console.log("=== 3. Ingest API (runtime) ===");
const nextServerUrl = moduleUrl(`export const NextResponse={json:(body,init)=>({status:(init&&init.status)||200,headers:(init&&init.headers)||{},json:async()=>body})};`);
const route = await import(moduleUrl(read("../src/app/api/iot/readings/route.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/notifikasi"), JSON.stringify(notifUrl))
  .replace(quote("@/lib/sensor"), JSON.stringify(sensorUrl))
  .replace(quote("next/server"), JSON.stringify(nextServerUrl))));

const diaktifkan = await aksi.updateSensorDeviceStatus(devId, "active", "Selesai kalibrasi, siap menerima pembacaan");
assert.equal(diaktifkan.ok, true, diaktifkan.message);
const kirim = async (token, readings) => {
  const res = await route.POST(new Request("http://localhost/api/iot/readings", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ readings }),
  }));
  return { status: res.status, body: await res.json() };
};
const kini = () => new Date().toISOString();

assert.equal((await kirim("sens_" + "x".repeat(48), [{ metric: "ph", value: 7, recordedAt: kini() }])).status, 401, "token tak terdaftar 401");
assert.equal((await kirim(tokenLama, [{ metric: "ph", value: 7, recordedAt: kini() }])).status, 401, "token lama setelah rotasi 401");
{
  const res = await kirim(diputar.token, []);
  assert.equal(res.status, 400, "batch kosong 400");
}
{
  const batch = Array.from({ length: 21 }, () => ({ metric: "ph", value: 7, recordedAt: kini() }));
  const res = await kirim(diputar.token, batch);
  assert.equal(res.status, 400, "batch > 20 ditolak");
  assert.match(res.body.pesan, /1–20/);
}
{
  const res = await kirim(diputar.token, [
    { metric: "ph", value: 7.2, recordedAt: kini() },
    { metric: "metrik_ngawur", value: 1, recordedAt: kini() },
    { metric: "ph", value: 42, recordedAt: kini() },
    { metric: "ph", value: 7, recordedAt: new Date(Date.now() + 86_400_000).toISOString() },
    { metric: "ph", value: 7, recordedAt: new Date(Date.now() - 31 * 86_400_000).toISOString() },
  ]);
  assert.equal(res.status, 200);
  assert.equal(res.body.accepted, 1, "hanya 1 pembacaan sah");
  assert.equal(res.body.rejected.length, 4, "4 pembacaan ditolak dengan alasan");
  for (const tolak of res.body.rejected) assert.ok(tolak.reason.length > 3, "alasan penolakan terisi");
}
{
  const baris = (await db.query("SELECT metric, value, unit FROM v9.sensor_readings WHERE metric = 'ph' ORDER BY id")).rows;
  assert.equal(baris[0].value, 7.2, "pembacaan sah tersimpan apa adanya");
  const perangkat = (await db.query("SELECT last_seen_at FROM v9.sensor_devices WHERE id = $1", [devId])).rows[0];
  assert.ok(perangkat.last_seen_at, "last_seen_at diperbarui");
}
console.log("PASS 3 — ingest API (auth, batch, validasi jujur)");

/* ── 4. Ambang & peringatan (runtime) ── */
console.log("=== 4. Ambang & peringatan (runtime) ===");
const lib = await import(sensorUrl);
assert.equal(lib.evaluasiAmbang({}, "ph", 7), "tanpa_ambang", "tanpa ambang = tanpa klaim");
assert.equal(lib.evaluasiAmbang({ ph: { min: 6.5, max: 8.5 } }, "ph", 7), "aman");
assert.equal(lib.evaluasiAmbang({ ph: { min: 6.5, max: 8.5 } }, "ph", 9), "di_batas_atas");
assert.equal(lib.evaluasiAmbang({ ph: { min: 6.5, max: 8.5 } }, "ph", 6), "di_batas_bawah");
assert.equal(lib.validasiPembacaan({ metric: "ph", value: 7, recordedAt: new Date(Date.now() + 3_600_000).toISOString() }).valid, false, "waktu depan ditolak");
assert.equal((await aksi.updateSensorThresholds(devId, { ph: { min: 8.5, max: 6.5 } })).ok, false, "ambang terbalik ditolak");
assert.equal((await aksi.updateSensorThresholds(devId, { ph: { min: -3 } })).ok, false, "ambang di luar batas wajar metrik ditolak");
const simpan = await aksi.updateSensorThresholds(devId, { ph: { min: 6.5, max: 8.5 } });
assert.equal(simpan.ok, true, simpan.message);

globalThis.__tutNotif.length = 0;
{
  const res = await kirim(diputar.token, [{ metric: "ph", value: 9.2, recordedAt: kini() }]);
  assert.equal(res.body.alerts.length, 1, "pelanggaran pertama membuka peringatan");
  assert.equal(res.body.alerts[0].kind, "di_batas_atas");
  assert.equal(globalThis.__tutNotif.length, 1, "notifikasi terkirim sekali");
  assert.equal(globalThis.__tutNotif[0].kind, "sensor.peringatan");
  assert.match(globalThis.__tutNotif[0].judul, /Peringatan sensor/);
  assert.match(globalThis.__tutNotif[0].url, /\/app\/bidang\/pertanian\/sensor$/);
  const alertRow = (await db.query("SELECT min_value, max_value FROM v9.sensor_alerts WHERE closed_at IS NULL AND metric = 'ph'")).rows[0];
  assert.equal(Number(alertRow.min_value), 6.5);
  assert.equal(Number(alertRow.max_value), 8.5);
}
{
  const res = await kirim(diputar.token, [{ metric: "ph", value: 9.6, recordedAt: kini() }]);
  assert.equal(res.body.alerts.length, 0, "pelanggaran berulang tidak membuka peringatan ganda");
  assert.equal(globalThis.__tutNotif.length, 1, "notifikasi tidak digandakan");
}
{
  const res = await kirim(diputar.token, [{ metric: "ph", value: 7.0, recordedAt: kini() }]);
  assert.equal(res.body.alerts.length, 0);
  assert.equal(Number((await db.query("SELECT count(*) FROM v9.sensor_alerts WHERE closed_at IS NULL")).rows[0].count), 0, "kembali aman menutup peringatan");
}
{
  const res = await kirim(diputar.token, [{ metric: "ph", value: 9.9, recordedAt: kini() }]);
  assert.equal(res.body.alerts.length, 1, "melanggar lagi setelah pulih = peringatan baru");
  assert.equal(globalThis.__tutNotif.length, 2);
}
console.log("PASS 4 — ambang & peringatan (transisi, notifikasi sekali)");

/* ── 5. Kawat sumber ── */
console.log("=== 5. Kawat sumber ===");
const migrasi = read("../db/migrations/0117_sensor_readings.sql");
assert.match(migrasi, /GRANT SELECT, INSERT, UPDATE ON v9\.sensor_devices TO v9_app/);
assert.match(migrasi, /GRANT SELECT, INSERT ON v9\.sensor_readings TO v9_app/);
assert.match(migrasi, /'sha256:sensor-readings-20261230'/);

const aksiSrc = read("../src/app/actions/sensor.ts");
assert.equal(aksiSrc.split("\n")[0], '"use server";');
assert.match(aksiSrc, /requireIdentity\(`field:\$\{[A-Za-z]+\}:manage`\)/);
assert.match(aksiSrc, /createHash\("sha256"\)/);
assert.match(aksiSrc, /hanya ditampilkan sekali/);
assert.match(aksiSrc, /sensor_device\.created/);
assert.match(aksiSrc, /sensor_device\.secret_rotated/);

const routeSrc = read("../src/app/api/iot/readings/route.ts");
assert.match(routeSrc, /Authorization/);
assert.match(routeSrc, /1–20 pembacaan/);
assert.match(routeSrc, /kirimNotifikasi/);
assert.match(routeSrc, quote("@/lib/notifikasi"));

const consoleSrc = read("../src/components/sensor-console.tsx");
assert.match(consoleSrc, /Pembaruan otomatis tiap 30 detik/);
assert.match(consoleSrc, /hanya ditampilkan sekali/);
assert.match(consoleSrc, /updateSensorThresholds/);

const navSrc = read("../src/config/field-nav.ts");
assert.match(navSrc, /key: "sensor", label: "Sensor IoT"/);
const pageSrc = read("../src/app/app/(area)/bidang/[field]/[section]/page.tsx");
assert.match(pageSrc, /section === "sensor"/);
assert.match(pageSrc, /FieldSensorSection/);
const dataSrc = read("../src/lib/sensor-data.ts");
assert.match(dataSrc, /DISTINCT ON \(metric\)/);
const getSrc = read("../src/app/api/sensor/readings/route.ts");
assert.match(getSrc, /muatRingkasanSensor/);
assert.match(getSrc, /field:\$\{fieldKey\}:read/);
console.log("PASS 5 — kawat sumber (nav, dispatch, guard, label jujur)");

console.log("ALL 5 PARTS PASS");
