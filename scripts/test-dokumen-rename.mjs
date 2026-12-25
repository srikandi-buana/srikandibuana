// test-dokumen-rename — redesign Document Center: ubah JUDUL metadata saja.
// Menjalankan server action/route nyata terhadap PGlite + migrasi 0001/0008/0043/0133/0134.
// Membuktikan validasi, guard owner/files:manage, audit before/after, bahwa
// file_name/isi berkas tidak disentuh, dan sumber/penerima notifikasi review.
// Tidak menguji delivery push produksi.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64');
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\"");

const db = new PGlite();
const scope = { db, identity: null, columnsReady: true, notifications: [] };
globalThis.__documentRenameFixture = scope;

const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__documentRenameFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__documentRenameFixture.identity;} export async function getIdentity(){return globalThis.__documentRenameFixture.identity;} export { can } from ${JSON.stringify(identityUrl)};`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error('NEXT_REDIRECT');e.digest='NEXT_REDIRECT:'+path;throw e;}`);
const centerUrl = moduleUrl(`export async function fileAssetsHasDocumentCenterColumns(){return globalThis.__documentRenameFixture.columnsReady;} export async function fileAssetsHasReviewColumns(){return true;} export function reviewStatusLabel(value){return ({menunggu:'Menunggu review',disetujui:'Disetujui',ditolak:'Ditolak',terbit:'Terbit'})[value] ?? null;}`);
const metadataUrl = moduleUrl(read('../src/lib/dokumen-metadata.ts'));
const serverUrl = moduleUrl(`export const NextResponse={json:(body,init={})=>new Response(JSON.stringify(body),{status:init.status??200,headers:init.headers})};`);
const originUrl = moduleUrl('export function isSameOrigin(){return true;}');
const notificationUrl = moduleUrl(`export async function kirimNotifikasi(input){globalThis.__documentRenameFixture.notifications.push(input);return {web:'sent',mobile:'sent'};}`);
const actionsUrl = moduleUrl(read('../src/app/actions/document-metadata.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/dokumen-center'), JSON.stringify(centerUrl))
  .replace(quote('@/lib/dokumen-metadata'), JSON.stringify(metadataUrl)));
const { renameDocumentMetadata } = await import(actionsUrl);
const reviewUrl = moduleUrl(read('../src/app/api/files/[id]/review/route.ts')
  .replace(quote('next/server'), JSON.stringify(serverUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/dokumen-center'), JSON.stringify(centerUrl))
  .replace(quote('@/lib/request-origin'), JSON.stringify(originUrl))
  .replace(quote('@/lib/notifikasi'), JSON.stringify(notificationUrl)));
const { POST: reviewDocument } = await import(reviewUrl);
const { normalizeDocumentTitle } = await import(metadataUrl);

await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0008_secretariat_document_register_and_files.sql',
  '0043_shared_cloudinary_file_service.sql',
  '0133_document_center_classification.sql',
  '0134_document_review_workflow.sql',
]) {
  await db.exec(read('../db/migrations/' + name));
}

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const owner = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('owner-rename@example.test','x','active') RETURNING id")).rows[0].id;
const other = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('other-rename@example.test','x','active') RETURNING id")).rows[0].id;
const fileId = '11111111-1111-4111-8111-111111111111';
await db.query(`INSERT INTO v9.file_assets (
  id, organization_id, uploaded_by, category, scope_kind, scope_ref,
  file_name, mime_type, size_bytes, sha256, cloudinary_asset_id, cloudinary_public_id,
  cloudinary_resource_type, cloudinary_delivery_type, cloudinary_version, cloudinary_format,
  document_class, title, description
) VALUES ($1,$2,$3,'general','self',NULL,'laporan-asli.pdf','application/pdf',1024,$4,
  'cloud-rename-1','public-rename-1','raw','authenticated',1,'pdf','internal','Judul lama','Deskripsi tetap')`,
[fileId, org, owner, 'a'.repeat(64)]);

const identity = (userId, permissions) => ({
  organizationId: org, userId, name: userId === owner ? 'Pemilik' : 'Pengelola/lain', permissions,
});
const form = (title, id = fileId) => {
  const data = new FormData();
  data.set('fileId', id);
  data.set('title', title);
  return data;
};
async function redirectPath(fn) {
  try { await fn(); } catch (error) {
    assert.ok(String(error?.digest).startsWith('NEXT_REDIRECT:'), 'harus redirect: ' + String(error));
    return error.digest.slice('NEXT_REDIRECT:'.length);
  }
  assert.fail('harus redirect tetapi tidak');
}
const titleNow = async () => (await db.query('SELECT title,file_name,description FROM v9.file_assets WHERE id=$1', [fileId])).rows[0];
const auditCount = async () => (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='file.renamed' AND entity_id=$1", [fileId])).rows[0].total;

// Validasi murni: spasi/karakter kontrol dinormalisasi, batas dan tipe dijaga.
assert.equal(normalizeDocumentTitle('  Judul\n baru\t2026  '), 'Judul baru 2026');
assert.equal(normalizeDocumentTitle('x'.repeat(200)).length, 200);
assert.equal(normalizeDocumentTitle(''), null);
assert.equal(normalizeDocumentTitle('x'.repeat(201)), null);
assert.equal(normalizeDocumentTitle(new File(['x'], 'x.txt')), null);
console.log('ok · validasi judul metadata');

// Input tidak valid dan tanpa files:share ditolak sebelum SQL.
scope.identity = identity(owner, ['files:share']);
assert.equal(await redirectPath(() => renameDocumentMetadata(form(''))), '/app/berkas?result=invalid');
scope.identity = identity(owner, ['files:read']);
assert.equal(await redirectPath(() => renameDocumentMetadata(form('Judul baru'))), '/app/berkas?result=forbidden');
assert.equal((await titleNow()).title, 'Judul lama');
assert.equal(await auditCount(), 0);
console.log('ok · invalid + forbidden tanpa perubahan/audit');

// Pengguna lain dengan files:share tetapi bukan owner/pengelola tetap ditolak guard SQL.
scope.identity = identity(other, ['files:share', 'files:read']);
assert.equal(await redirectPath(() => renameDocumentMetadata(form('Judul lain'))), '/app/berkas?result=stale');
assert.equal((await titleNow()).title, 'Judul lama');
assert.equal(await auditCount(), 0);
console.log('ok · pengguna lain ditolak oleh guard owner/files:manage');

// Owner yang berwenang mengubah hanya title; audit menyimpan before/after.
scope.identity = identity(owner, ['files:share', 'files:read']);
assert.equal(await redirectPath(() => renameDocumentMetadata(form('  Judul\nbaru 2026  '))), '/app/berkas?result=renamed');
let row = await titleNow();
assert.equal(row.title, 'Judul baru 2026');
assert.equal(row.file_name, 'laporan-asli.pdf');
assert.equal(row.description, 'Deskripsi tetap');
assert.equal(await auditCount(), 1);
const audit = (await db.query("SELECT before_state,after_state,actor_user_id FROM v9.audit_events WHERE action='file.renamed' AND entity_id=$1", [fileId])).rows[0];
assert.equal(audit.before_state.title, 'Judul lama');
assert.equal(audit.after_state.title, 'Judul baru 2026');
assert.equal(audit.actor_user_id, owner);
console.log('ok · owner rename metadata + audit before/after + file_name utuh');

// Pengelola dengan files:manage dapat mengubah berkas orang lain, tetap diaudit.
scope.identity = identity(other, ['files:share', 'files:manage']);
assert.equal(await redirectPath(() => renameDocumentMetadata(form('Judul oleh pengelola'))), '/app/berkas?result=renamed');
assert.equal((await titleNow()).title, 'Judul oleh pengelola');
assert.equal(await auditCount(), 2);
console.log('ok · files:manage owner lain + audit');

// Mode kompatibilitas pra-0133 tidak diam-diam mengubah file_name.
scope.columnsReady = false;
assert.equal(await redirectPath(() => renameDocumentMetadata(form('Judul tanpa migrasi'))), '/app/berkas?result=migration');
assert.equal((await titleNow()).title, 'Judul oleh pengelola');
assert.equal((await titleNow()).file_name, 'laporan-asli.pdf');
console.log('ok · fallback pra-migrasi jujur');

// Route review nyata: transisi yang berhasil memicu notifikasi untuk pengunggah,
// bukan pelaku; pencipta yang mencoba memverifikasi sendiri tetap ditolak.
await db.query("UPDATE v9.file_assets SET document_class='publik', review_status='menunggu' WHERE id=$1", [fileId]);
scope.columnsReady = true;
scope.identity = identity(other, ['document_center:approve']);
const reviewRequest = () => new Request(`https://example.test/api/files/${fileId}/review`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://example.test' },
  body: JSON.stringify({ action: 'setujui', note: '' }),
});
const reviewResponse = await reviewDocument(reviewRequest(), { params: Promise.resolve({ id: fileId }) });
assert.equal(reviewResponse.status, 200);
assert.equal((await reviewResponse.json()).review_status, 'disetujui');
for (let attempt = 0; attempt < 20 && scope.notifications.length === 0; attempt += 1) {
  await new Promise((resolve) => setImmediate(resolve));
}
assert.equal(scope.notifications.length, 1, 'satu notifikasi untuk transisi review yang berhasil');
assert.equal(scope.notifications[0].userId, owner, 'penerima = pengunggah');
assert.equal(scope.notifications[0].organizationId, org);
assert.equal(scope.notifications[0].kind, 'document_center.review_status');
assert.equal(scope.notifications[0].url, `/app/berkas/${fileId}`);
assert.ok(scope.notifications[0].isi.includes('Disetujui'));
console.log('ok · notifikasi review berasal dari transisi + penerima pengunggah');

scope.identity = identity(owner, ['document_center:approve']);
const selfReviewResponse = await reviewDocument(reviewRequest(), { params: Promise.resolve({ id: fileId }) });
assert.equal(selfReviewResponse.status, 403, 'pengunggah tidak boleh memverifikasi sendiri');
assert.equal(scope.notifications.length, 1, 'penolakan tidak memicu notifikasi baru');
console.log('ok · pencipta≠pemverifikasi + tanpa notifikasi palsu pada penolakan');

// Kontrak sumber UI + notifikasi review tetap eksplisit dan tidak klaim delivery.
const actionSource = read('../src/app/actions/document-metadata.ts');
assert.match(actionSource, /can\(identity, "files:share"\)/);
assert.match(actionSource, /can\(identity, "files:manage"\)/);
assert.match(actionSource, /SET title = \$\{title\}/);
assert.match(actionSource, /file\.renamed/);
assert.match(actionSource, /before_state, after_state/);
assert.match(actionSource, /asset\.title IS NOT DISTINCT FROM/, 'rename memiliki guard konkurensi sebelum audit');
assert.ok(!/SET\s+file_name|UPDATE\s+v9\.file_blobs|DELETE\s+FROM/i.test(actionSource), 'rename tidak menyentuh nama/isi/hapus');
const detail = read('../src/app/app/(area)/berkas/[id]/page.tsx');
assert.ok(detail.includes('<DocumentRenameDialog'), 'dialog hanya kawat di detail berwenang');
assert.ok(detail.includes('can(identity, "files:share")'), 'UI rename mengikuti guard yang sama');
const review = read('../src/app/api/files/[id]/review/route.ts');
assert.ok(review.includes('kirimNotifikasi'), 'notifikasi review memakai satu pintu existing');
assert.ok(review.includes('kind: "document_center.review_status"'), 'notifikasi punya sumber kejadian review');
assert.ok(review.includes('userId: recipientId'), 'penerima dibatasi pengunggah yang bukan pelaku');

console.log('test-dokumen-rename: PASS (validasi + DB + guard + audit + UI + runtime notifikasi review)');
