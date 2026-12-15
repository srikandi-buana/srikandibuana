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
const akses = read('src/app/app/(area)/sekretariat/keanggotaan/akses/page.tsx');
if (!akses.includes('Anggota beri SK jadi pengurus') || !akses.includes('/app/pengurus/penugasan?user=')) fail('pintasan SK dari akses anggota wajib ada');
else ok('pintasan "Anggota beri SK jadi pengurus" tersedia dari akses anggota');
const penugasan = read('src/app/app/(area)/pengurus/penugasan/page.tsx');
if (!penugasan.includes('preselectedUser')) fail('form penugasan wajib mendukung preselect ?user=');
else ok('form penugasan mendukung preselect ?user=');

// 8. Rantai aktivasi existing tetap utuh (verifikasi email undangan portal).
const onboarding = read('src/app/actions/member-onboarding.ts');
if (!onboarding.includes('email_verified_at') || !onboarding.includes('must_change_password')) fail('aktivasi portal wajib tetap memuat verifikasi email + wajib ganti sandi');
else ok('aktivasi portal tetap: email diverifikasi + wajib ganti sandi');

// 9. Alur tanpa input petugas: email digerakkan dari form pendaftaran (pesan "Pengurus tidak menginput").
const migration53 = read('db/migrations/0053_people_email_verification.sql');
if (!migration53.includes('email_verified_at')) fail('migrasi 0053 wajib memuat email_verified_at pada people');
else ok('migrasi 0053 memuat email_verified_at pada people');
if (!migration53.includes('GRANT') || !migration53.includes('TO v9_app') || !migration53.includes('schema_migrations')) fail('migrasi 0053 wajib GRANT v9_app + mencatat schema_migrations');
else ok('migrasi 0053: GRANT v9_app + schema_migrations');
const joinForm = read('src/components/join-form.tsx');
if (!joinForm.includes('name="email"')) fail('form pendaftaran publik (/gabung) wajib memuat kolom email');
else ok('form pendaftaran publik memuat kolom email');
const membership = read('src/app/actions/membership.ts');
if (!membership.includes('INSERT INTO v9.people (full_name, phone, address, email') || !membership.includes('email_verified_at = COALESCE')) fail('decideMembershipInterest wajib membawa email pendaftaran ke people');
else ok('keputusan pengajuan membawa email pendaftaran ke people');
if (onboarding.includes("form.get('email')") || onboarding.includes('manual_email_verified') || onboarding.includes("form.get('delivery')")) fail('inviteMemberPortal tidak boleh lagi membaca isian email/delivery petugas');
else ok('undangan portal tanpa isian email/delivery petugas');
if (!onboarding.includes('person.email_verified_at IS NOT NULL')) fail('undangan portal wajib memakai email terverifikasi dari people');
else ok('undangan portal memakai email terverifikasi pendaftaran');
if (!onboarding.includes('resendMemberEmailVerification')) fail('aksi kirim ulang tautan verifikasi wajib ada');
else ok('aksi kirim ulang tautan verifikasi tersedia (satu klik, tanpa input)');
const onboardingForms = read('src/components/member-onboarding-forms.tsx');
if (onboardingForms.includes('name="email"') || onboardingForms.includes('type="email"')) fail('panel undangan tidak boleh memuat kolom email input');
else ok('panel undangan portal tanpa kolom email input');
if (!onboardingForms.includes('Kirim email aktivasi') || !onboardingForms.includes('Kirim ulang tautan verifikasi')) fail('panel undangan wajib memuat tombol kirim undangan + kirim ulang verifikasi');
else ok('panel undangan: tombol kirim undangan + kirim ulang verifikasi');
const aksesPage = read('src/app/app/(area)/sekretariat/keanggotaan/akses/page.tsx');
if (!aksesPage.includes('Email belum tercatat') || !aksesPage.includes('/gabung')) fail('halaman akses wajib memuat status email tidak tercatat + arahan /gabung');
else ok('halaman akses: status email tidak tercatat + arahan /gabung');
if (!verifyPage.includes('UPDATE v9.people')) fail('halaman verifikasi wajib mempropagasi verifikasi ke people');
else ok('halaman verifikasi mempropagasi verifikasi ke people');
if (verifyPage.includes('/publik/pendaftaran')) fail('tautan lama /publik/pendaftaran wajib diganti /gabung');
else ok('tautan halaman verifikasi mengarah ke /gabung');

// 10. Tambah pengurus via email + SK: undangan membawa payload penugasan, aktif otomatis.
const migration54 = read('db/migrations/0054_member_pending_assignment.sql');
if (!migration54.includes('pending_assignment')) fail('migrasi 0054 wajib memuat pending_assignment');
else ok('migrasi 0054 memuat payload penugasan pada undangan');
if (!migration54.includes('GRANT') || !migration54.includes('TO v9_app') || !migration54.includes('schema_migrations')) fail('migrasi 0054 wajib GRANT v9_app + mencatat schema_migrations');
else ok('migrasi 0054: GRANT v9_app + schema_migrations');
const mgmtAll = read('src/app/actions/management-assignments.ts');
if (!mgmtAll.includes('appointOfficer')) fail('aksi appointOfficer (tambah pengurus via email) wajib ada');
else ok('aksi appointOfficer tersedia (tambah pengurus via email)');
if (!mgmtAll.includes('pending_assignment') || !mgmtAll.includes('sendMemberActivationEmail')) fail('appointOfficer wajib membawa payload penugasan + mengirim email aktivasi');
else ok('appointOfficer membawa payload penugasan + email aktivasi');
if (!onboarding.includes('pending_assignment') || !onboarding.includes('officer_invitation')) fail('aktivasi akun wajib mematerialisasi penugasan dari payload undangan');
else ok('aktivasi akun mematerialisasi penugasan SK dari undangan');
const penugasanPage = read('src/app/app/(area)/pengurus/penugasan/page.tsx');
if (!penugasanPage.includes('Tambah pengurus') || !penugasanPage.includes('Menunggu aktivasi')) fail('halaman penugasan wajib memuat form tambah pengurus + status menunggu aktivasi');
else ok('halaman penugasan: form tambah pengurus + status menunggu aktivasi');

// 10. Rename /app/sekretariat/anggota -> /app/sekretariat/keanggotaan (putusan
// pengguna 2026-12-11): halaman kanonik pindah, URL lama tetap hidup via redirect.
const kanonik = read('src/app/app/(area)/sekretariat/keanggotaan/page.tsx');
if (!kanonik || !kanonik.includes('Buku Induk')) fail('halaman kanonik keanggotaan wajib ada');
else ok('halaman kanonik Buku Induk di /app/sekretariat/keanggotaan');
const legacy = read('src/app/app/(area)/sekretariat/anggota/page.tsx');
if (!legacy.includes('redirect("/app/sekretariat/keanggotaan")')) fail('URL lama /app/sekretariat/anggota wajib mengalihkan permanen');
else ok('URL lama /app/sekretariat/anggota mengalihkan ke /app/sekretariat/keanggotaan');
const legacyAkses = read('src/app/app/(area)/sekretariat/anggota/akses/page.tsx');
if (!legacyAkses.includes('redirect("/app/sekretariat/keanggotaan/akses")')) fail('URL lama akses wajib mengalihkan permanen');
else ok('URL lama /app/sekretariat/anggota/akses mengalihkan ke tujuan kanonik');
const appsMenu = read('src/config/apps.ts');
if (appsMenu.includes('href: "/app/sekretariat/anggota"')) fail('menu aplikasi wajib menunjuk tujuan kanonik');
else ok('menu aplikasi menunjuk /app/sekretariat/keanggotaan');

if (process.exitCode) {
  console.error('verify-member-flow-contract: FAIL');
} else {
  console.log('verify-member-flow-contract: PASS');
}
