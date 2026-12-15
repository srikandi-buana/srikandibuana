/**
 * test-partnership-inquiries.mjs — Sinkronisasi database dengan kode & versi
 * Android: (a) tabel v9.partnership_inquiries kini nyata — alur pengajuan,
 * verifikasi sekali pakai, dan kirim ulang token berjalan penuh; (b) migrasi
 * 0085_field_task_discussion (milik versi Android) hadir pada rantai web:
 * komentar & lampiran tugas terpasang dengan kunci unik tugas.
 *
 * Menjalankan server action NYATA (submitPartnershipInquiry,
 * verifyPartnershipInquiryEmail, resendPartnershipInquiryVerificationByToken)
 * terhadap PostgreSQL (PGlite) dengan migrasi nyata 0001+0008+0009+0043+
 * 0085_field_task_discussion+0092.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\"");

const db = new PGlite();
globalThis.__piDb = db;
globalThis.__piStub = { sent: [], redirects: [] };

/* ── rantai pengganti modul untuk aksi nyata ────────────────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__piDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const navUrl = moduleUrl(`export function redirect(path){ globalThis.__piStub.redirects.push(path); }`);
const mailUrl = moduleUrl(`export async function sendPartnershipInquiryVerificationEmail(to, token, referenceNo){ globalThis.__piStub.sent.push({ to, token, referenceNo }); return true; }`);
const actionsUrl = moduleUrl(read('../src/app/actions/partnership-inquiries.ts')
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/partnership-inquiry-email'), JSON.stringify(mailUrl)));
const { submitPartnershipInquiry, verifyPartnershipInquiryEmail, resendPartnershipInquiryVerificationByToken } = await import(actionsUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));
await db.exec(read('../db/migrations/0008_secretariat_document_register_and_files.sql'));
await db.exec(read('../db/migrations/0009_field_applications_operational_core.sql'));
await db.exec(read('../db/migrations/0043_shared_cloudinary_file_service.sql'));
await db.exec(read('../db/migrations/0085_field_task_discussion.sql'));
await db.exec(read('../db/migrations/0092_partnership_inquiries.sql'));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;

const tautForm = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) { for (const item of v) f.append(k, item); } else f.set(k, v);
  }
  return f;
};
const kosong = { ok: false, message: '' };
const kirim = (data) => submitPartnershipInquiry(kosong, tautForm(data));
const verif = (data) => verifyPartnershipInquiryEmail(tautForm(data));
const kirimUlang = (data) => resendPartnershipInquiryVerificationByToken(tautForm(data));
const hitungPengajuan = async () => (await db.query('SELECT count(*)::int AS total FROM v9.partnership_inquiries')).rows[0].total;

/* ── 1. pengajuan tersimpan: referensi KMI-, token, audit, email ────── */
let hasil = await kirim({
  partner_name: 'Koperasi Mitra Sejahtera', contact_name: 'Budi Santoso',
  email: 'Budi@Contoh.test', phone: '081234567890',
  purpose: 'Kerja sama pemasaran hasil kebun anggota untuk pasar regional.',
  setuju_syarat: 'on',
});
assert.equal(hasil.ok, true, 'pengajuan tersimpan: ' + hasil.message);
assert.match(hasil.ref, /^KMI-\d{4}-\d{6}$/, 'nomor referensi KMI-');
const baris = (await db.query('SELECT * FROM v9.partnership_inquiries')).rows[0];
assert.equal(baris.email, 'budi@contoh.test', 'email dinormalkan huruf kecil');
assert.equal(baris.reference_no, hasil.ref);
assert.equal(baris.status, 'baru');
assert.equal(baris.email_verified_at, null, 'belum terverifikasi');
assert.equal(baris.consent_version, 'v1-syarat-ketentuan-2026-12-06', 'persetujuan tercatat');
const terkirim = globalThis.__piStub.sent[0];
assert.equal(terkirim.to, 'budi@contoh.test');
assert.equal(terkirim.referenceNo, hasil.ref);
assert.ok(/^[a-f0-9]{64}$/.test(terkirim.token), 'token 64 hex');
assert.equal(baris.email_token_hash, createHash('sha256').update(terkirim.token).digest('hex'), 'hash SHA-256 yang disimpan');
const audit = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='partnership_inquiry.submitted' AND organization_id=$1", [org])).rows[0];
assert.equal(audit.total, 1, 'audit partnership_inquiry.submitted tercatat');
console.log('ok · pengajuan tersimpan + referensi KMI- + token + audit + email');

/* ── 2. validasi & honeypot menolak tanpa menyimpan ─────────────────── */
for (const [ket, data] of [
  ['honeypot', { partner_name: 'X Bot', contact_name: 'X Bot', email: 'bot@contoh.test', purpose: 'Tujuan bot yang tidak sah.', setuju_syarat: 'on', website: 'https://spam.test' }],
  ['email tidak sah', { partner_name: 'Yayasan Uji', contact_name: 'Uji Coba', email: 'bukan-email', purpose: 'Tujuan uji yang cukup panjang.', setuju_syarat: 'on' }],
  ['tujuan pendek', { partner_name: 'Yayasan Uji', contact_name: 'Uji Coba', email: 'uji@contoh.test', purpose: 'pendek', setuju_syarat: 'on' }],
  ['tanpa persetujuan', { partner_name: 'Yayasan Uji', contact_name: 'Uji Coba', email: 'uji@contoh.test', purpose: 'Tujuan uji yang cukup panjang.' }],
  ['nama lembaga terlalu panjang', { partner_name: 'L'.repeat(241), contact_name: 'Uji Coba', email: 'uji@contoh.test', purpose: 'Tujuan uji yang cukup panjang.', setuju_syarat: 'on' }],
]) {
  hasil = await kirim(data);
  assert.equal(hasil.ok, false, ket + ' ditolak');
}
assert.equal(await hitungPengajuan(), 1, 'tidak ada baris terselubung');
console.log('ok · validasi + honeypot menolak');

/* ── 3. batas laju pengajuan serupa ─────────────────────────────────── */
hasil = await kirim({
  partner_name: 'Koperasi Mitra Sejahtera', contact_name: 'Budi Santoso',
  email: 'budi@contoh.test', purpose: 'Kerja sama pemasaran hasil kebun anggota untuk pasar regional.',
  setuju_syarat: 'on',
});
assert.equal(hasil.ok, false, 'pengajuan serupa dalam 15 menit ditolak');
assert.ok(hasil.message.includes('15 menit'), 'pesan batas laju jelas');
assert.equal(await hitungPengajuan(), 1, 'tanpa baris ganda');
console.log('ok · batas laju pengajuan serupa');

/* ── 4. verifikasi email sekali pakai ───────────────────────────────── */
await verif({ token: terkirim.token });
assert.ok(globalThis.__piStub.redirects.includes('/kemitraan/verifikasi/berhasil'), 'verifikasi berhasil');
const setelahVerif = (await db.query("SELECT email_verified_at, email_token_hash, email_token_expires_at FROM v9.partnership_inquiries WHERE reference_no=$1", [hasil.ref || baris.reference_no])).rows[0];
assert.ok(setelahVerif.email_verified_at !== null, 'email terverifikasi');
assert.equal(setelahVerif.email_token_hash, null, 'token dikonsumsi');
assert.equal(setelahVerif.email_token_expires_at, null, 'masa berlaku dibersihkan');
globalThis.__piStub.redirects.length = 0;
await verif({ token: terkirim.token });
assert.ok(globalThis.__piStub.redirects.includes('/kemitraan/verifikasi/' + terkirim.token), 'token terpakai tidak dapat digunakan ulang');
globalThis.__piStub.redirects.length = 0;
await verif({ token: 'bukan-token-sah' });
assert.ok(globalThis.__piStub.redirects.includes('/kemitraan'), 'token tidak sah kembali ke /kemitraan');
console.log('ok · verifikasi email sekali pakai');

/* ── 5. kirim ulang token: jeda 2 menit + rotasi token ──────────────── */
hasil = await kirim({
  partner_name: 'Yayasan Tani Maju', contact_name: 'Siti Aminah', email: 'siti@contoh.test',
  purpose: 'Kerja sama pelatihan dan pendampingan teknis anggota.', setuju_syarat: 'on',
});
assert.equal(hasil.ok, true, 'pengajuan kedua tersimpan: ' + hasil.message);
const ref2 = hasil.ref;
const token2 = globalThis.__piStub.sent[1].token;
hasil = await kirimUlang({ token: token2 });
assert.equal(globalThis.__piStub.sent.length, 2, 'kirim ulang langsung ditolak jeda 2 menit');
await db.query("UPDATE v9.partnership_inquiries SET updated_at = now() - interval '3 minutes' WHERE reference_no=$1", [ref2]);
hasil = await kirimUlang({ token: token2 });
assert.equal(globalThis.__piStub.sent.length, 3, 'kirim ulang setelah jeda mengirim email baru');
const tokenBaru = globalThis.__piStub.sent[2].token;
assert.notEqual(tokenBaru, token2, 'token diganti');
assert.equal(globalThis.__piStub.sent[2].referenceNo, ref2, 'referensi tetap');
const baris2 = (await db.query("SELECT email_token_hash FROM v9.partnership_inquiries WHERE reference_no=$1", [ref2])).rows[0];
assert.equal(baris2.email_token_hash, createHash('sha256').update(tokenBaru).digest('hex'), 'hash baru tersimpan');
globalThis.__piStub.redirects.length = 0;
await verif({ token: token2 });
assert.ok(!globalThis.__piStub.redirects.includes('/kemitraan/verifikasi/berhasil'), 'token lama tidak lagi berlaku');
globalThis.__piStub.redirects.length = 0;
await verif({ token: tokenBaru });
assert.ok(globalThis.__piStub.redirects.includes('/kemitraan/verifikasi/berhasil'), 'token baru memverifikasi');
console.log('ok · kirim ulang token + rotasi + jeda 2 menit');

/* ── 6. sinkronisasi diskusi tugas versi Android (0085) ─────────────── */
const tugas = (await db.query("INSERT INTO v9.field_tasks(organization_id, field_key, title) VALUES($1,'usaha','Tinjau mitra distribusi hasil panen') RETURNING id", [org])).rows[0];
await db.query("INSERT INTO v9.field_task_comments(organization_id, task_id, body) VALUES($1,$2,'Dokumen perjanjian sudah diterima Sekretariat.')", [org, tugas.id]);
  const aset = (await db.query("INSERT INTO v9.file_assets(organization_id, file_name, mime_type, size_bytes, sha256, cloudinary_asset_id, cloudinary_public_id, cloudinary_resource_type, cloudinary_version) VALUES($1,'perjanjian-mitra.pdf','application/pdf',1024,repeat('a',64),'asset-uji-1','pub-uji-1','raw',1) RETURNING id", [org])).rows[0];
await db.query("INSERT INTO v9.field_task_attachments(organization_id, task_id, file_asset_id) VALUES($1,$2,$3)", [org, tugas.id, aset.id]);
assert.equal((await db.query('SELECT count(*)::int AS total FROM v9.field_task_comments')).rows[0].total, 1, 'komentar tugas tersimpan');
assert.equal((await db.query('SELECT count(*)::int AS total FROM v9.field_task_attachments')).rows[0].total, 1, 'lampiran tugas tersimpan');
assert.equal((await db.query("SELECT count(*)::int AS total FROM pg_indexes WHERE indexname='field_tasks_id_org_uq'")).rows[0].total, 1, 'kunci unik tugas dari 0085 terpasang');
let gandaDitolak = false;
try {
  await db.query("INSERT INTO v9.field_task_attachments(organization_id, task_id, file_asset_id) VALUES($1,$2,$3)", [org, tugas.id, aset.id]);
} catch {
  gandaDitolak = true;
}
assert.ok(gandaDitolak, 'lampiran ganda pada tugas yang sama ditolak');
console.log('ok · diskusi tugas Android (komentar + lampiran + kunci unik)');

console.log('PASS · test-partnership-inquiries — 6 blok');
