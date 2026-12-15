/**
 * test-journey-member.mjs — uji end-to-end LINTAS perjalanan (gap G1)
 * + tinjauan sekretariat (gap G2), lihat docs/JOURNEY-MAP.md.
 *
 * G1 · Satu skrip merangkai A→B dari journey map:
 *   Benang 1 (pengunjung → Kontributor → anggota aktif):
 *     A3 submitGabungGabungan → A4 verifikasi email (SQL halaman nyata,
 *     sekali pakai) → A5 akun aktif → B2 submitJoinInterest (pengajuan
 *     keanggotaan) → verifikasi kontak → B3 decideMembershipInterest
 *     (approved) → B5 keanggotaan aktif + peran.
 *   Benang 2 (jalur B murni, tanpa akun lebih dulu):
 *     B2 pengajuan → B3 approved → B4 inviteMemberPortal +
 *     activateMemberPortal → B5 akun + peran member.
 *
 * G2 · Tinjauan sekretariat (B3) end-to-end: terima/tolak + audit +
 *     transisi under_review + guard (id/keputusan tidak valid, stale,
 *     antar-organisasi).
 *
 * Server actions ASLI dijalankan terhadap PostgreSQL (PGlite) dengan SMTP
 * mock — pola yang sama dengan test-member-email.mjs. Melengkapi, bukan
 * menggantikan, uji per-fragmen.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const digest = (token) => createHash('sha256').update(token).digest('hex');
const quote = (spec) => new RegExp("['\"]" + spec.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + "['\"]");
const relink = (src, spec, url) => src.replace(new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\""), JSON.stringify(url));

const db = new PGlite();
const scope = { db, sent: [], options: [], closed: 0, permissions: [], identity: null };
globalThis.__journeyFixture = scope;

/* ── mock chain untuk server actions nyata ───────────────────────────── */
const mailMock = moduleUrl(`export default {createTransport(options){const s=globalThis.__journeyFixture;s.options.push(options);return {async sendMail(message){s.sent.push(message);return {accepted:[message.to],rejected:[]};},close(){s.closed++;}};}};`);
const settingsUrl = moduleUrl(read('../src/lib/activity-email-settings.ts'));
const stripServerOnly = (src) => src.replace(/import ['"]server-only['"];/g, '');
const brandingUrl = moduleUrl(read('../src/lib/email-branding.ts').replace(quote('@/lib/activity-email-settings'), JSON.stringify(settingsUrl)));
const activationMailUrl = moduleUrl(stripServerOnly(read('../src/lib/member-activation-email.ts')).replace(quote('nodemailer'), JSON.stringify(mailMock)).replace(quote('@/lib/email-branding'), JSON.stringify(brandingUrl)));
const registrationMailUrl = moduleUrl(stripServerOnly(read('../src/lib/member-registration-email.ts')).replace(quote('nodemailer'), JSON.stringify(mailMock)).replace(quote('@/lib/email-branding'), JSON.stringify(brandingUrl)).replace(quote('@/lib/member-activation-email'), JSON.stringify(activationMailUrl)));
const communityMailUrl = moduleUrl(stripServerOnly(read('../src/lib/community-registration-email.ts')).replace(quote('nodemailer'), JSON.stringify(mailMock)).replace(quote('@/lib/email-branding'), JSON.stringify(brandingUrl)).replace(quote('@/lib/member-activation-email'), JSON.stringify(activationMailUrl)));
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__journeyFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(permission){const s=globalThis.__journeyFixture;s.permissions.push(permission);if(!['field:organisasi:review','membership:activate'].includes(permission))throw Error('Unexpected permission: '+permission);return s.identity;}`);
const passwordUrl = moduleUrl(read('../src/lib/password.ts').replace(/import ['"]server-only['"];/g, ''));
const authUrl = moduleUrl(`export async function login(){ return { error: "" }; }`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error("NEXT_REDIRECT");e.digest="NEXT_REDIRECT:"+path;throw e;}`);
const forumUrl = moduleUrl('export async function ensureAnggotaKomunitas(){}');

const pathwaysUrl = moduleUrl(read('../src/app/actions/registration-pathways.ts')
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/community-registration-email'), JSON.stringify(communityMailUrl)).replace(quote('@/lib/session'), JSON.stringify(sessionUrl)));
const publicRegistrationUrl = moduleUrl(stripServerOnly(read('../src/lib/public-registration.ts'))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/password'), JSON.stringify(passwordUrl)));
const registerUrl = moduleUrl(read('../src/app/actions/register-account.ts')
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/password'), JSON.stringify(passwordUrl)).replace(quote('@/app/actions/auth'), JSON.stringify(authUrl))
  .replace(quote('@/lib/public-registration'), JSON.stringify(publicRegistrationUrl)));
const formsUrl = moduleUrl(read('../src/app/actions/forms.ts')
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/member-registration-email'), JSON.stringify(registrationMailUrl)));
const membershipUrl = moduleUrl(read('../src/app/actions/membership.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl)).replace(quote('next/navigation'), JSON.stringify(navUrl)).replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/session'), JSON.stringify(sessionUrl)));
const onboardingUrl = moduleUrl(read('../src/app/actions/member-onboarding.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl)).replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/session'), JSON.stringify(sessionUrl)).replace(quote('@/lib/password'), JSON.stringify(passwordUrl)).replace(quote('@/lib/member-activation-email'), JSON.stringify(activationMailUrl)).replace(quote('@/lib/member-registration-email'), JSON.stringify(registrationMailUrl)));
const mgmtUrl = moduleUrl(read('../src/app/actions/membership-management.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl)).replace(quote('next/navigation'), JSON.stringify(navUrl)).replace(quote('@/lib/db'), JSON.stringify(dbUrl)).replace(quote('@/lib/session'), JSON.stringify(sessionUrl)));
const gabungUrl = moduleUrl(read('../src/app/actions/gabung-registration.ts')
  .replace(quote('@/app/actions/register-account'), JSON.stringify(registerUrl)).replace(quote('@/app/actions/registration-pathways'), JSON.stringify(pathwaysUrl)).replace(quote('@/lib/community-forum'), JSON.stringify(forumUrl)));

const [gabung, forms, membership, mgmt, onboarding, pathways] = await Promise.all([
  import(gabungUrl), import(formsUrl), import(membershipUrl), import(mgmtUrl), import(onboardingUrl), import(pathwaysUrl),
]);
const { hashPassword, verifyPassword } = await import(passwordUrl);

/* ── SQL blok nyata dari halaman /verifikasi-email/[token] ──────────── */
function sqlBlocks(path) {
  return [...read(path).matchAll(/await sql`([\s\S]*?)`/g)].map((m) => m[1]);
}
const verifyPage = '../src/app/verifikasi-email/[token]/page.tsx';
const blocks = sqlBlocks(verifyPage);
assert.equal(blocks.length, 3, 'halaman verifikasi memuat 3 blok sql');
async function runBlock(index, context) {
  const params = [];
  const text = blocks[index].replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), key);
    params.push(context[key]);
    return `$${params.length}`;
  });
  return (await db.query(text, params)).rows;
}

/* ── bentuk formulir nyata ──────────────────────────────────────────── */
const gabungForm = (nama, email, pw, telepon = '0812' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')) => {
  const f = new FormData();
  f.set('nama', nama); f.set('email', email); f.set('telepon', telepon);
  f.set('password', pw); f.set('password_confirmation', pw); f.set('setuju_syarat', 'on');
  return f;
};
const joinForm = (nama, email, telepon) => {
  const f = new FormData();
  f.set('nama', nama); f.set('telepon', telepon); f.set('alamat', 'Jl. Mawar No. 7');
  f.set('kegiatan', 'pelatihan'); f.set('pengalaman', '1-3');
  f.set('catatan', ''); f.set('email', email); f.set('setuju', 'on'); f.set('website', '');
  return f;
};
const decisionForm = (id, decision, note = '') => {
  const f = new FormData();
  f.set('id', id); f.set('decision', decision); f.set('review_note', note); f.set('return_to', '');
  return f;
};
const statusForm = (id, decision, memberNumber = '', note = '') => {
  const f = new FormData();
  f.set('id', id); f.set('decision', decision); f.set('member_number', memberNumber); f.set('note', note);
  return f;
};
const inviteForm = (membershipId) => { const f = new FormData(); f.set('membership_id', membershipId); return f; };
const activationForm = (token, pw) => { const f = new FormData(); f.set('token', token); f.set('password', pw); f.set('confirmation', pw); return f; };
const tokenFrom = (message, path) => message.text.match(new RegExp(path + '([a-f0-9]{64})'))[1];
async function expectRedirect(fn, needle) {
  try { await fn(); } catch (e) {
    assert.ok(String(e?.digest).startsWith('NEXT_REDIRECT:'), 'harus redirect');
    assert.ok(e.digest.includes(needle), `redirect ${e.digest} mengandung ${needle}`);
    return e.digest;
  }
  assert.fail('seharusnya redirect');
}
const PW = 'KataSandi-Uji-2026!';
const passwordHash = await hashPassword(PW);
let n = 0;
const uniq = () => `uji${++n}.${Date.now()}`;

const envNames = ['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'SMTP_PORT', 'MEMBER_ACTIVATION_ORIGIN'];
const saved = Object.fromEntries(envNames.map((k) => [k, process.env[k]]));
let org, staff;
try {
  Object.assign(process.env, { GMAIL_USER: 'pengirim@example.test', GMAIL_APP_PASSWORD: 'sandi-aplikasi-uji', MEMBER_ACTIVATION_ORIGIN: 'https://portal.example.test' });
  await db.exec('CREATE ROLE v9_app');
  for (const name of [
    '0001_v9_identity_and_membership.sql', '0002_membership_interest_context.sql', '0004_membership_interest_org_scope.sql',
    '0046_member_portal_invitations.sql', '0047_member_invitation_email_delivery.sql', '0052_membership_interest_email.sql',
    '0053_people_email_verification.sql', '0054_member_pending_assignment.sql', '0063_registration_pathways.sql',
    '0064_community_staged_verification.sql', '0065_grant_reference_sequence_usage.sql', '0067_community_forum.sql',
  ]) await db.exec(read('../db/migrations/' + name));
  org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
  staff = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('sekretariat@example.test',$1,'active') RETURNING id", [passwordHash])).rows[0].id;
  scope.identity = { organizationId: org, userId: staff, roleKey: 'secretary' };

  /* ══ G1 · Benang 1: pengunjung → Kontributor → anggota aktif ═══════ */

  // A3 — mendaftar lewat formulir gabungan (satu pintu /gabung).
  const email1 = `${uniq()}@example.test`;
  const hasil = await gabung.submitGabungGabungan({}, gabungForm('Sari Wijayanti', email1, PW));
  assert.equal(hasil.ok, true, hasil.message);
  assert.match(hasil.ref, /^KMT-/, 'Kontributor tercatat dengan nomor KMT-');
  const interest1 = (await db.query('SELECT * FROM v9.community_interests WHERE reference_no=$1', [hasil.ref])).rows[0];
  assert.ok(interest1.email_token_hash, 'token verifikasi tersimpan sebagai hash');
  const verifMail1 = scope.sent.at(-1);
  assert.equal(verifMail1.to, email1);
  const token1 = tokenFrom(verifMail1, '/verifikasi-email/');
  assert.equal(digest(token1), interest1.email_token_hash, 'tautan email = hash di basis data');
  assert.ok(!JSON.stringify(interest1).includes(token1), 'token mentah tidak tersimpan');
  const akun1 = (await db.query('SELECT * FROM v9.user_accounts WHERE email=$1', [email1])).rows[0];
  assert.equal(akun1.status, 'active', 'A5 — akun langsung aktif setelah mendaftar');
  assert.ok(await verifyPassword(PW, akun1.password_hash), 'A5 — kata sandi pendaftar dapat dipakai masuk');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action LIKE 'community_interest.%'")).rows[0].n >= 1, true, 'jejak audit pencatatan');

  // A4 — verifikasi email lewat SQL halaman nyata; sekali pakai.
  assert.equal((await runBlock(0, { tokenHash: digest(token1) })).length, 1, 'verifikasi mengonsumsi token');
  assert.ok((await db.query('SELECT email_verified_at FROM v9.community_interests WHERE reference_no=$1', [hasil.ref])).rows[0].email_verified_at, 'email terverifikasi');
  assert.equal((await runBlock(0, { tokenHash: digest(token1) })).length, 0, 'token sekali pakai');

  // B2 — Kontributor mengajukan keanggotaan resmi (jalur berbeda).
  const email2 = `${uniq()}@example.test`;
  const telepon2 = '0813' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const pengajuan = await forms.submitJoinInterest({}, joinForm('Sari Wijayanti', email2, telepon2));
  assert.equal(pengajuan.ok, true, pengajuan.message);
  const minat2 = (await db.query('SELECT * FROM v9.membership_interests WHERE email=$1', [email2])).rows[0];
  assert.ok(minat2.email_token_hash && minat2.email_verified_at === null, 'pengajuan menunggu verifikasi kontak');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.outbox_events')).rows[0].n >= 1, true, 'peristiwa email tercatat di outbox');
  const token2 = tokenFrom(scope.sent.at(-1), '/verifikasi-email/');
  assert.equal((await runBlock(2, { tokenHash: digest(token2) })).length, 1, 'verifikasi kontak keanggotaan');

  // B3 — sekretariat menyetujui (inti G2; detail di seksi G2).
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat2.id, 'approved', 'Berkas lengkap')), 'approved');
  const anggota2 = (await db.query('SELECT * FROM v9.memberships WHERE organization_id=$1 AND person_id=(SELECT id FROM v9.people WHERE lower(email)=lower($2))', [org, email2])).rows[0];
  assert.equal(anggota2.status, 'pending', 'disetujui → keanggotaan menunggu pengesahan status');
  // B3 lanjut — sekretariat mengesahkan status anggota (valid_from/valid_until).
  await expectRedirect(() => mgmt.updateMembershipStatus(statusForm(anggota2.id, 'active', 'KWT-2026-0001', 'Ditetapkan dalam rapat pengurus')), 'active');
  const sah2 = (await db.query('SELECT * FROM v9.memberships WHERE id=$1', [anggota2.id])).rows[0];
  assert.equal(sah2.status, 'active', 'B5 — keanggotaan aktif setelah disahkan');
  assert.ok(sah2.valid_from, 'valid_from terisi saat pengesahan');
  assert.equal(sah2.member_number, 'KWT-2026-0001');
  assert.equal((await db.query('SELECT status FROM v9.membership_interests WHERE id=$1', [minat2.id])).rows[0].status, 'approved');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='membership_interest.approved'")).rows[0].n, 1, 'audit persetujuan');

  /* ══ G1 · Benang 2: jalur B murni — pengajuan → undangan → aktivasi ═ */

  const email3 = `${uniq()}@example.test`;
  const telepon3 = '0814' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
  const pengajuan3 = await forms.submitJoinInterest({}, joinForm('Budi Santoso', email3, telepon3));
  assert.equal(pengajuan3.ok, true, pengajuan3.message);
  const minat3 = (await db.query('SELECT * FROM v9.membership_interests WHERE email=$1', [email3])).rows[0];
  const token3 = tokenFrom(scope.sent.at(-1), '/verifikasi-email/');
  assert.equal((await runBlock(2, { tokenHash: digest(token3) })).length, 1);
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat3.id, 'approved')), 'approved');
  const membership3 = (await db.query('SELECT * FROM v9.memberships WHERE organization_id=$1 AND person_id=(SELECT id FROM v9.people WHERE lower(email)=lower($2))', [org, email3])).rows[0];
  await expectRedirect(() => mgmt.updateMembershipStatus(statusForm(membership3.id, 'active')), 'active');

  // B4 — undangan aktivasi portal ke email pendaftaran yang terverifikasi.
  const undangan = await onboarding.inviteMemberPortal({}, inviteForm(membership3.id));
  assert.equal(undangan.ok, true);
  const tokenAktivasi = tokenFrom(scope.sent.at(-1), '/aktivasi-anggota/');
  const PW2 = 'KataSandi-Aktivasi-2026!';
  const aktif = await onboarding.activateMemberPortal({}, activationForm(tokenAktivasi, PW2));
  assert.equal(aktif.ok, true, aktif.message ?? '');
  const akun3 = (await db.query('SELECT * FROM v9.user_accounts WHERE lower(email)=lower($1)', [email3])).rows[0];
  assert.equal(akun3.status, 'active', 'B5 — akun aktif setelah aktivasi');
  assert.ok(await verifyPassword(PW2, akun3.password_hash), 'kata sandi dibuat sendiri oleh penerima');
  assert.equal((await db.query('SELECT role_key FROM v9.role_assignments WHERE user_id=$1', [akun3.id])).rows[0].role_key, 'member');
  assert.ok((await db.query('SELECT consumed_at FROM v9.member_portal_invitations WHERE membership_id=$1', [membership3.id])).rows[0].consumed_at, 'undangan sekali pakai');

  /* ══ G2 · Tinjauan sekretariat: tolak, under_review, guard ═════════ */

  // Tolak: alasan tercatat, keanggotaan tidak dibuat.
  const email4 = `${uniq()}@example.test`;
  await forms.submitJoinInterest({}, joinForm('Rina Marlina', email4, '0815' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')));
  const minat4 = (await db.query('SELECT * FROM v9.membership_interests WHERE email=$1', [email4])).rows[0];
  assert.equal((await runBlock(2, { tokenHash: digest(tokenFrom(scope.sent.at(-1), '/verifikasi-email/')) })).length, 1);
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat4.id, 'rejected', 'Data pendukung belum lengkap')), 'rejected');
  const tolak4 = (await db.query('SELECT status, review_note FROM v9.membership_interests WHERE id=$1', [minat4.id])).rows[0];
  assert.equal(tolak4.status, 'rejected');
  assert.equal(tolak4.review_note, 'Data pendukung belum lengkap');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.memberships WHERE person_id=(SELECT id FROM v9.people WHERE lower(email)=lower($1))', [email4])).rows[0].n, 0, 'tidak ada keanggotaan untuk pengajuan yang ditolak');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='membership_interest.rejected'")).rows[0].n, 1, 'audit penolakan');

  // under_review → approved (transisi dua langkah diizinkan).
  const email5 = `${uniq()}@example.test`;
  await forms.submitJoinInterest({}, joinForm('Dewi Lestari', email5, '0816' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')));
  const minat5 = (await db.query('SELECT * FROM v9.membership_interests WHERE email=$1', [email5])).rows[0];
  assert.equal((await runBlock(2, { tokenHash: digest(tokenFrom(scope.sent.at(-1), '/verifikasi-email/')) })).length, 1);
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat5.id, 'under_review', 'Menunggu verifikasi lapangan')), 'under_review');
  assert.equal((await db.query('SELECT status FROM v9.membership_interests WHERE id=$1', [minat5.id])).rows[0].status, 'under_review');
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat5.id, 'approved')), 'approved');
  assert.equal((await db.query('SELECT status FROM v9.membership_interests WHERE id=$1', [minat5.id])).rows[0].status, 'approved');

  // Guard: id/keputusan tidak valid → redirect "invalid"; stale → "stale".
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm('bukan-uuid', 'approved')), 'invalid');
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat4.id, 'maybe')), 'invalid');
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat4.id, 'approved')), 'stale', 'keputusan kedua pada pengajuan yang sudah ditutup = stale');
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat2.id, 'rejected')), 'stale', 'pengajuan yang sudah approved tidak bisa dibuka lagi');

  // Guard antar-organisasi: identitas organisasi lain tidak menyentuh data kita.
  const other = (await db.query("INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('org-lain','Org Lain','Lain') RETURNING id")).rows[0].id;
  scope.identity = { organizationId: other, userId: staff, roleKey: 'secretary' };
  await expectRedirect(() => membership.decideMembershipInterest(decisionForm(minat5.id, 'rejected')), 'stale', 'tenant guard');
  scope.identity = { organizationId: org, userId: staff, roleKey: 'secretary' };

  // Permission yang dipakai sepanjang perjalanan.
  assert.deepEqual([...new Set(scope.permissions)].sort(), ['field:organisasi:review', 'membership:activate']);

  console.log('PASS test-journey-member: G1 rangkaian A→B (dua benang) + G2 tinjauan sekretariat (terima/tolak/under_review/guard/audit) — server actions nyata, PostgreSQL nyata, SMTP mock.');
} finally {
  for (const k of envNames) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
}
