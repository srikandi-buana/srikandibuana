#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => { console.error(`✗ ${message}`); process.exitCode = 1; };
const ok = (message) => console.log(`✓ ${message}`);
const read = (path) => readFileSync(join(root, path), 'utf8');

// 1. Migrasi 0052: kolom email + token verifikasi + GRANT wajib.
const migration = read('db/migrations/0052_membership_interest_email.sql');
if (!migration.includes('email_token_hash char(64)')) fail('migrasi 0052 wajib memuat email_token_hash');
else ok('migrasi 0052 memuat token verifikasi email');
if (!migration.includes('GRANT') || !migration.includes('TO v9_app')) fail('migrasi 0052 wajib GRANT ke v9_app');
else ok('migrasi 0052 memuat GRANT v9_app');
if (!migration.includes('schema_migrations')) fail('migrasi 0052 wajib mencatat schema_migrations');
else ok('migrasi 0052 mencatat schema_migrations');

// 2. Pendaftaran: email wajib + token 48 jam + hash (bukan token mentah).
const forms = read('src/app/actions/forms.ts');
if (!forms.includes('name="email"') && !forms.includes('formData.get("email")')) fail('submitJoinInterest wajib membaca kolom email');
else ok('submitJoinInterest membaca email pendaftar');
if (!forms.includes('verificationHash') || !forms.includes('email_token_hash')) fail('submitJoinInterest wajib menyimpan hash token verifikasi');
else ok('submitJoinInterest menyimpan hash token verifikasi');
if (!forms.includes("interval '48 hours'")) fail('token verifikasi wajib berlaku 48 jam');
else ok('token verifikasi berlaku 48 jam');
if (!forms.includes('sendMemberRegistrationEmail')) fail('submitJoinInterest wajib mengirim email verifikasi');
else ok('submitJoinInterest mengirim email verifikasi');
if (!forms.includes('pengajuan minat bergabung') && !forms.includes('Minat bergabung')) fail('pesan pendaftaran wajib jujur soal status pengajuan');
else ok('pesan pendaftaran jujur soal status pengajuan');

// 3. Email verifikasi: jujur — verifikasi email BUKAN keanggotaan aktif.
const regEmail = read('src/lib/member-registration-email.ts');
if (!regEmail.includes('TIDAK menjadikan Anda anggota aktif')) fail('email verifikasi wajib menyatakan verifikasi bukan keanggotaan aktif');
else ok('email verifikasi menyatakan bukan keanggotaan aktif');
if (!regEmail.includes('48 jam') || !regEmail.includes('sekali pakai')) fail('email verifikasi wajib menyebut 48 jam + sekali pakai');
else ok('email verifikasi: 48 jam, sekali pakai');

// 4. Halaman verifikasi: token dikonsumsi sekali pakai + pesan jujur.
const verifyPage = read('src/app/verifikasi-email/[token]/page.tsx');
if (!verifyPage.includes("createHash('sha256')") && !verifyPage.includes('createHash("sha256")')) fail('halaman verifikasi wajib mencocokkan token lewat SHA-256 (bukan perbandingan mentah)');
else ok('halaman verifikasi mencocokkan token lewat SHA-256');
if (!verifyPage.includes('email_token_hash = NULL')) fail('halaman verifikasi wajib mengonsumsi token (single-use)');
else ok('halaman verifikasi mengonsumsi token sekali pakai');
if (!verifyPage.includes('tidak menjadikan Anda anggota aktif') && !verifyPage.includes('tidak menjadikan Anda anggota aktif')) fail('halaman verifikasi wajib menyatakan verifikasi bukan keanggotaan aktif');
else ok('halaman verifikasi: verifikasi bukan keanggotaan aktif');

// 5. Formulir pendaftaran (panel popup) memuat kolom email; frasa kontrak dipertahankan.
const panel = read('src/app/app/(launcher)/cepat/buat-panel.tsx');
if (!panel.includes('name="email"')) fail('formulir pendaftaran wajib memuat kolom email');
else ok('formulir pendaftaran memuat kolom email');
if (!panel.includes('pengajuan minat bergabung')) fail('frasa kontrak "pengajuan minat bergabung" hilang');
else ok('frasa kontrak "pengajuan minat bergabung" dipertahankan');
if (!panel.includes('bukan membuat anggota aktif')) fail('frasa kontrak "bukan membuat anggota aktif" hilang');
else ok('frasa kontrak "bukan membuat anggota aktif" dipertahankan');

// 6. Layar tinjauan menampilkan status verifikasi email (3 permukaan).
for (const [label, path] of [
  ['persetujuan', 'src/app/app/(area)/pengurus/persetujuan/persetujuan-client.tsx'],
  ['sekretariat/verifikasi', 'src/app/app/(area)/sekretariat/verifikasi/page.tsx'],
  ['bidang/pengajuan', 'src/app/app/(area)/bidang/[field]/[section]/page.tsx'],
]) {
  const source = read(path);
  if (!source.includes('Email terverifikasi') || !source.includes('belum diverifikasi')) fail(`layar ${label} wajib menampilkan status verifikasi email`);
  else ok(`layar ${label} menampilkan status verifikasi email`);
}

// 7. SK → pengurus: SK-gating tetap + pintasan dari anggota + preselect.
const mgmt = read('src/app/actions/management-assignments.ts');
if (!mgmt.includes('skNomor') || !mgmt.includes('skTanggal') || !mgmt.includes('sk-required')) fail('SK-gating createRoleAssignment wajib dipertahankan');
else ok('SK-gating createRoleAssignment dipertahankan (nomor + tanggal SK wajib)');
const akses = read('src/app/app/(area)/sekretariat/anggota/akses/page.tsx');
if (!akses.includes('Anggota beri SK jadi pengurus') || !akses.includes('/app/pengurus/penugasan?user=')) fail('pintasan SK dari akses anggota wajib ada');
else ok('pintasan "Anggota beri SK jadi pengurus" tersedia dari akses anggota');
const penugasan = read('src/app/app/(area)/pengurus/penugasan/page.tsx');
if (!penugasan.includes('preselectedUser')) fail('form penugasan wajib mendukung preselect ?user=');
else ok('form penugasan mendukung preselect ?user=');

// 8. Rantai aktivasi existing tetap utuh (verifikasi email undangan portal).
const onboarding = read('src/app/actions/member-onboarding.ts');
if (!onboarding.includes('email_verified_at') || !onboarding.includes('must_change_password')) fail('aktivasi portal wajib tetap memuat verifikasi email + wajib ganti sandi');
else ok('aktivasi portal tetap: email diverifikasi + wajib ganti sandi');

if (process.exitCode) {
  console.error('verify-member-flow-contract: FAIL');
} else {
  console.log('verify-member-flow-contract: PASS');
}
