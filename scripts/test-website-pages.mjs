import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const db = new PGlite();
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
let org, user;
try {
  await db.exec('CREATE ROLE v9_app');
  await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));
  await db.exec(read('../db/migrations/0056_website_page_cms.sql'));
  org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
  user = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('cms@example.test','x','active') RETURNING id")).rows[0].id;
  const base = {
    'identity.organizationId': org,
    'identity.userId': user,
    'fields.title': 'Sejarah Organisasi',
    'fields.slug': 'sejarah-organisasi',
    'fields.summary || null': 'Ringkasan sejarah.',
    'fields.content': 'Paragraf pertama.',
    'fields.status': 'published',
    'fields.note || null': 'revisi awal',
  };
  // Simpan (baru) -> halaman + revisi #1.
  const created = (await query('../src/app/actions/website-pages.ts', 'saveWebsitePage', base)).rows;
  assert.equal(created.length, 1, 'save creates the page');
  assert.equal(created[0].revision, 1, 'first revision is #1');
  const pageId = created[0].id;
  // Slug sama ditolak (ON CONFLICT DO NOTHING) -> tidak ada baris.
  assert.equal((await query('../src/app/actions/website-pages.ts', 'saveWebsitePage', base)).rows.length, 0, 'duplicate slug is refused');
  // Ubah -> revisi #2.
  const updated = (await query('../src/app/actions/website-pages.ts', 'saveWebsitePage', {
    ...base,
    'fields.pageId': pageId,
    'fields.content': 'Paragraf kedua.',
    'fields.note || null': 'perbarui isi',
  }, 1)).rows;
  assert.equal(updated[0].revision, 2, 'update appends revision #2');
  assert.equal((await db.query('SELECT content FROM v9.website_pages WHERE id=$1', [pageId])).rows[0].content, 'Paragraf kedua.', 'page content updated');
  // Penjaga tenant: organisasi lain tidak dapat mengubah halaman ini.
  const other = (await db.query("INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('other','Other','Other') RETURNING id")).rows[0].id;
  assert.equal((await query('../src/app/actions/website-pages.ts', 'saveWebsitePage', {
    ...base,
    'identity.organizationId': other,
    'fields.pageId': pageId,
    'fields.content': 'Diretas.',
  }, 1)).rows.length, 0, 'tenant guard');
  // Pulihkan revisi #1 -> isi kembali + revisi #3 dengan restored_from=1.
  const restored = (await query('../src/app/actions/website-pages.ts', 'restoreWebsitePageRevision', {
    'identity.organizationId': org,
    'identity.userId': user,
    pageId,
    revision: 1,
  })).rows;
  assert.equal(restored[0].revision, 3, 'restore appends revision #3');
  assert.equal((await db.query('SELECT content FROM v9.website_pages WHERE id=$1', [pageId])).rows[0].content, 'Paragraf pertama.', 'content restored');
  const marker = (await db.query('SELECT restored_from FROM v9.website_page_revisions WHERE page_id=$1 AND revision=3', [pageId])).rows[0];
  assert.equal(marker.restored_from, 1, 'restore records its source revision');
  // Riwayat lengkap 1..3, tidak pernah terhapus.
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.website_page_revisions WHERE page_id=$1', [pageId])).rows[0].n, 3, 'history is append-only');
  // Hapus -> halaman + seluruh revisi ikut terhapus.
  assert.equal((await query('../src/app/actions/website-pages.ts', 'deleteWebsitePage', {
    'identity.organizationId': org,
    'identity.userId': user,
    pageId,
    title: 'Sejarah Organisasi',
  })).rows.length, 1, 'delete removes the page');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.website_page_revisions WHERE page_id=$1', [pageId])).rows[0].n, 0, 'revisions cascade on delete');
  console.log('test-website-pages PASS: create/duplicate-slug/revision/tenant-guard/restore/append-only-history/delete-cascade');
} finally {
  await db.close();
}
