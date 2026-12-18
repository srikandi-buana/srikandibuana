/**
 * test-public-product-reviews.mjs — Ulasan agribisnis publik dengan moderasi
 * (langkah 39). Menguji skema 0109 + aksi publik submitProductReview
 * (honeypot, validasi, rate-limit 15 menit, outbox, guard produk tayang) dan
 * aksi moderasi decideProductReview (gate field:usaha:review, transisi status
 * terbatas, penanda moderator) terhadap PGlite nyata.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata + modul ── */
const db = new PGlite();
globalThis.__revDb = db;
globalThis.__revStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__revDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const cacheUrl = moduleUrl(`export async function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission) || identity.permissions.some((grant) => grant.endsWith('*') && permission.startsWith(grant.slice(0,-1))));}\nexport async function requireIdentity(permission){const f=globalThis.__revStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0109_public_product_reviews.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const aksi = await import(moduleUrl(read("../src/app/actions/public-product-reviews.ts")
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));

assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0109%'")).rows.length, 1, "ledger 0109 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname='protect_product_review'")).rows[0].n, 1, "penjaga ulasan terpasang");
console.log("PASS 1/5 skema 0109 termuat (tabel + guard + penjaga + ledger)");

/* ── 2. Seed: organisasi + produk tayang ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const moderator = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('koordinator-usaha@example.test','x','active') RETURNING id")).rows[0].id;
const warga = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staf-usaha@example.test','x','active') RETURNING id")).rows[0].id;
const fieldApp = (await db.query("SELECT organization_id FROM v9.field_applications WHERE field_key='usaha'")).rows[0];
assert.ok(fieldApp, "field_applications 'usaha' tersedia dari migrasi awal");
assert.equal(String(fieldApp.organization_id), String(org), "field usaha terikat organisasi aktif");
const produk = (await db.query(
  "INSERT INTO v9.business_products(organization_id,sku,slug,product_name,unit_label,status,publication_status,published_by,published_at) VALUES($1,'SKU-001','pupuk-organik-abc','Pupuk Organik ABC','karung','active','published',$2,now()) RETURNING id",
  [org, moderator],
)).rows[0].id;
const produkRahasia = (await db.query(
  "INSERT INTO v9.business_products(organization_id,sku,slug,product_name,unit_label,status,publication_status) VALUES($1,'SKU-002','produk-draft','Produk Draft','pcs','draft','private') RETURNING id",
  [org],
)).rows[0].id;

/* ── 3. Penjaga isi (append-only) ── */
const contoh = (await db.query(
  "INSERT INTO v9.business_product_reviews(organization_id,product_id,reviewer_name,rating,body,status,moderated_by,moderated_at) VALUES($1,$2,'Contoh','4','Bagus','published',$3,now()) RETURNING id",
  [org, produk, moderator],
)).rows[0].id;
await assert.rejects(
  db.query("UPDATE v9.business_product_reviews SET body='Diubah' WHERE id=$1", [contoh]),
  /tidak dapat diubah/,
  "isi ulasan tidak dapat diubah",
);
await assert.rejects(
  db.query("DELETE FROM v9.business_product_reviews WHERE id=$1", [contoh]),
  /tidak dapat dihapus/,
  "ulasan tidak dapat dihapus",
);
await assert.rejects(
  db.query("UPDATE v9.business_product_reviews SET status='pending' WHERE id=$1", [contoh]),
  /constraint|CHECK/i,
  "status termoderasi wajib membawa penanda moderator",
);
await db.query("DELETE FROM v9.business_product_reviews WHERE id=$1", [contoh]).catch(() => {});
await db.query("UPDATE v9.business_product_reviews SET moderated_by=NULL, moderated_at=NULL WHERE id=$1", [contoh]).catch(() => {});
await db.exec("TRUNCATE v9.business_product_reviews");
console.log("PASS 2/5 penjaga isi: append-only + CHECK penanda moderator");

/* ── 4. Formulir publik ── */
const kirim = async (fields) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return aksi.submitProductReview({ ok: false, message: "" }, form);
};

assert.match((await kirim({ nama: "Budi", rating: "5", isi: "Mantap", slug: "pupuk-organik-abc", website: "spam.test" })).message, /Formulir tidak dapat diproses/, "honeypot menolak bot");
assert.match((await kirim({ nama: "B", rating: "5", isi: "Mantap", slug: "pupuk-organik-abc", website: "" })).message, /Nama harus/, "nama pendek ditolak");
assert.match((await kirim({ nama: "Budi", rating: "9", isi: "Mantap", slug: "pupuk-organik-abc", website: "" })).message, /bintang/, "rating di luar 1–5 ditolak");
assert.match((await kirim({ nama: "Budi", rating: "5", isi: "x", slug: "pupuk-organik-abc", website: "" })).message, /Ulasan harus/, "isi pendek ditolak");
assert.match((await kirim({ nama: "Budi", rating: "5", isi: "Mantap", slug: "produk-tidak-ada", website: "" })).message, /tidak ditemukan/, "slug tak dikenal ditolak");
assert.match((await kirim({ nama: "Budi", rating: "5", isi: "Mantap", slug: "produk-draft", website: "" })).message, /tidak ditemukan/, "produk belum tayang ditolak");

const kirim1 = await kirim({ nama: "Budi Santoso", rating: "5", isi: "Pupuknya bagus, panen naik.", slug: "pupuk-organik-abc", kontak: "budi@example.test", website: "" });
assert.equal(kirim1.ok, true, "ulasan sah diterima");
assert.equal(kirim1.nama, "Budi Santoso");
const barisUlasan = (await db.query("SELECT * FROM v9.business_product_reviews WHERE reviewer_name='Budi Santoso'")).rows;
assert.equal(barisUlasan.length, 1);
assert.equal(barisUlasan[0].status, "pending", "ulasan masuk sebagai pending");
assert.equal(barisUlasan[0].rating, 5);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.outbox_events WHERE event_type='product.review.submitted'")).rows[0].n, 1, "peristiwa outbox tercatat");

const kirim2 = await kirim({ nama: "budi santoso", rating: "4", isi: "Kirim ulang.", slug: "pupuk-organik-abc", website: "" });
assert.equal(kirim2.ok, false, "pengiriman berulang dibatasi");
assert.match(kirim2.message, /baru saja mengirim/, "pesan rate-limit");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.business_product_reviews")).rows[0].n, 1, "tidak ada baris ganda");

const kirim3 = await kirim({ nama: "Siti Aminah", rating: "4", isi: "Harga bersahabat.", slug: "pupuk-organik-abc", website: "" });
assert.equal(kirim3.ok, true, "pengirim berbeda tetap diterima");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.business_product_reviews")).rows[0].n, 2);
console.log("PASS 3/5 formulir publik: honeypot, validasi, guard tayang, rate-limit, outbox");

/* ── 5. Aksi moderasi ── */
const jalan = async (fields) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  try {
    await aksi.decideProductReview(form);
    return "tanpa-redirect";
  } catch (err) {
    return err.url ?? String(err.message);
  }
};
const idUlasan = barisUlasan[0].id;
const idSiti = (await db.query("SELECT id FROM v9.business_product_reviews WHERE reviewer_name='Siti Aminah'")).rows[0].id;

globalThis.__revStub.identity = { userId: warga, organizationId: org, permissions: ["member:self"], name: "Staf" };
await assert.rejects(aksi.decideProductReview(new FormData()), /Forbidden/, "tanpa izin field:usaha:review ditolak");

globalThis.__revStub.identity = { userId: moderator, organizationId: org, permissions: ["field:usaha:*"], name: "Koordinator" };
assert.equal(await jalan({ id: idUlasan, decision: "published", moderation_note: "Lolos moderasi" }), "/app/bidang/usaha/ulasan?result=ok-published");
let row = (await db.query("SELECT * FROM v9.business_product_reviews WHERE id=$1", [idUlasan])).rows[0];
assert.equal(row.status, "published");
assert.equal(row.moderated_by, moderator, "penanda moderator terisi");
assert.ok(row.moderated_at, "waktu moderasi terisi");
assert.equal(row.moderation_note, "Lolos moderasi");

assert.equal(await jalan({ id: idUlasan, decision: "published", moderation_note: "" }), "/app/bidang/usaha/ulasan?result=stale", "transisi ilegal ditolak");
assert.equal(await jalan({ id: idUlasan, decision: "dibuang", moderation_note: "" }), "/app/bidang/usaha/ulasan?result=invalid", "keputusan tak dikenal ditolak");

assert.equal(await jalan({ id: idUlasan, decision: "hidden", moderation_note: "Ditindaklanjuti" }), "/app/bidang/usaha/ulasan?result=ok-hidden");
row = (await db.query("SELECT status FROM v9.business_product_reviews WHERE id=$1", [idUlasan])).rows[0];
assert.equal(row.status, "hidden");
assert.equal(await jalan({ id: idSiti, decision: "rejected", moderation_note: "Tidak relevan" }), "/app/bidang/usaha/ulasan?result=ok-rejected");
assert.equal((await db.query("SELECT status FROM v9.business_product_reviews WHERE id=$1", [idSiti])).rows[0].status, "rejected");
assert.equal(await jalan({ id: idSiti, decision: "published", moderation_note: "" }), "/app/bidang/usaha/ulasan?result=ok-published", "penerbitan ulang dari rejected");
assert.equal((await db.query("SELECT status FROM v9.business_product_reviews WHERE id=$1", [idSiti])).rows[0].status, "published");
console.log("PASS 4/5 moderasi: gate, transisi terbatas, penanda moderator, stale/invalid");

/* ── 6. Kawat halaman ── */
const sumberAksi = read("../src/app/actions/public-product-reviews.ts");
assert.match(sumberAksi, /^"use server";/, "aksi server diawali use server");

const halamanProduk = read("../src/app/(public)/produk/[slug]/page.tsx");
assert.match(halamanProduk, /ProductReviewForm/, "halaman produk memuat formulir ulasan");
assert.match(halamanProduk, /Ulasan pembeli/, "seksi ulasan tampil di halaman produk");
assert.match(halamanProduk, /business_product_reviews/, "halaman produk membaca ulasan tayang");

const halamanSection = read("../src/app/app/(area)/bidang/[field]/[section]/page.tsx");
assert.match(halamanSection, /FieldBusinessReviewsSection/, "seksi moderasi terhubung");
const navBidang = read("../src/config/field-nav.ts");
assert.match(navBidang, /key: "ulasan"/, "nav bidang memuat seksi ulasan");
console.log("PASS 5/5 kawat: halaman produk, seksi moderasi, nav bidang terhubung");
