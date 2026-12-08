#!/usr/bin/env node
// Verifikasi kontrak jalur pendaftaran (MSG-67/69 + keputusan pengguna 2026-11-30):
// daftar + S&K → verifikasi email otomatis → MENJADI ANGGOTA dengan No ID (KWT-)
// otomatis → akses dasbor/komunitas/forum + profil lengkap (CV, foto, banner).
// Pengajuan hanya untuk institusi/mitra; peran pengurus teknis ditetapkan
// Admin Organisasi (Penugasan Peran). Informasi pemisahan jalur hanya untuk sistem.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

// 1. Migrasi: ledger + kolom token verifikasi komunitas (berjenjang).
const migration = read("db/migrations/0064_community_staged_verification.sql");
assert.ok(existsSync(path.join(root, "db/migrations/0064_community_staged_verification.sql")));
assert.match(migration, /0064_community_staged_verification\.sql/, "ledger wajib mencatat 0064");
assert.match(migration, /email_token_hash/, "kolom token verifikasi wajib ada");
assert.match(migration, /email_token_expires_at/, "kedaluwarsa token wajib ada");
assert.match(migration, /email_verified_at/, "penanda verifikasi wajib ada");

// 1b. Migrasi 0071: profil CV terstruktur + foto/banner + backfill keanggotaan otomatis.
const migration71 = read("db/migrations/0071_member_profile_and_auto_membership.sql");
assert.match(migration71, /0071_member_profile_and_auto_membership\.sql/, "ledger wajib mencatat 0071");
assert.match(migration71, /person_profiles/, "tabel ringkasan diri + foto/banner wajib ada");
assert.match(migration71, /person_educations/, "tabel pendidikan wajib ada");
assert.match(migration71, /person_experiences/, "tabel pengalaman wajib ada");
assert.match(migration71, /person_skills/, "tabel keterampilan wajib ada");
assert.match(migration71, /avatar_asset_id/, "referensi foto profil wajib ada");
assert.match(migration71, /banner_asset_id/, "referensi banner hero wajib ada");
assert.match(migration71, /backfill/i, "backfill keanggotaan pendaftar terverifikasi wajib ada");
assert.match(migration71, /KWT-/, "No ID otomatis memakai format KWT-");

// 2. Aksi komunitas: token sekali pakai 48 jam + S&K wajib + verifikasi otomatis
//    + keanggotaan otomatis (No ID) setelah verifikasi.
const actions = read("src/app/actions/registration-pathways.ts");
assert.match(actions, /randomBytes/, "token verifikasi wajib acak");
assert.match(actions, /createHash\("sha256"\)/, "hash token wajib SHA-256");
assert.match(actions, /interval '48 hours'/, "token wajib 48 jam");
assert.match(actions, /sendCommunityRegistrationEmail/, "email verifikasi komunitas wajib dikirim otomatis");
assert.match(actions, /setuju_syarat/, "S&K wajib lewat field setuju_syarat");
assert.match(actions, /Syarat & Ketentuan wajib dicentang/, "tolak tanpa S&K");
assert.match(actions, /menjadi anggota Srikandi Buana dengan No ID otomatis/, "pesan wajib menjanjikan keanggotaan + No ID otomatis");
assert.match(actions, /menjadi anggota dengan No ID otomatis/, "pesan fallback wajib jujur soal keanggotaan otomatis");
assert.match(actions, /resendCommunityVerification/, "kirim ulang email verifikasi wajib tersedia");
assert.match(actions, /HANYA untuk sistem/i, "informasi jalur hanya untuk sistem");
assert.match(actions, /submitStakeholderInterest/, "mekanisme mitra tetap terpisah");
assert.match(actions, /ALLOWED_INSTITUTION_TYPES/, "enum lembaga 7 nilai dijaga");
assert.match(actions, /ALLOWED_WORKING_AREAS/, "wilayah kerja dijaga");

// 3. Email verifikasi: 48 jam, sekali pakai, jujur soal keanggotaan otomatis.
const communityEmail = read("src/lib/community-registration-email.ts");
assert.match(communityEmail, /48 jam/, "email wajib menyebut 48 jam");
assert.match(communityEmail, /sekali pakai/, "email wajib menyebut sekali pakai");
assert.match(communityEmail, /\/verifikasi-email\//, "tautan verifikasi konsisten");
assert.match(communityEmail, /menjadi anggota Srikandi Buana dan memperoleh No ID anggota otomatis/, "email wajib jujur: verifikasi = anggota + No ID");
const memberEmail = read("src/lib/member-registration-email.ts");
assert.match(memberEmail, /48 jam/, "email keanggotaan wajib menyebut 48 jam");
assert.match(memberEmail, /sekali pakai/, "email keanggotaan wajib menyebut sekali pakai");

// 3b. Helper keanggotaan otomatis: nomor KWT- di bawah advisory lock, idempoten.
const autoMembership = read("src/lib/auto-membership.ts");
assert.match(autoMembership, /KWT-/, "No ID otomatis memakai format KWT-YYYY-NNNN");
assert.match(autoMembership, /pg_advisory_xact_lock/, "penerbitan nomor wajib dikunci per organisasi");
assert.match(autoMembership, /ON CONFLICT DO NOTHING/, "pembuatan keanggotaan wajib idempoten");
assert.match(autoMembership, /'active'/, "keanggotaan otomatis berstatus aktif");
assert.match(autoMembership, /issueAutoMembershipByEmail/, "penerbitan berbasis email pendaftar wajib ada");

// 4. Halaman verifikasi: token dikonsumsi sekali pakai + keanggotaan otomatis
//    + panel jujur per tahap.
const verifyPage = read("src/app/verifikasi-email/[token]/page.tsx");
assert.match(verifyPage, /email_token_hash = NULL/, "token wajib dikonsumsi sekali pakai");
assert.match(verifyPage, /community_interests/, "verifikasi komunitas wajib ditangani");
assert.match(verifyPage, /issueAutoMembershipByEmail/, "verifikasi wajib menerbitkan keanggotaan otomatis");
assert.match(verifyPage, /Anda kini anggota Srikandi Buana/, "panel wajib menyatakan keanggotaan");
assert.match(verifyPage, /No ID anggota/, "panel wajib menampilkan No ID");
assert.match(verifyPage, /tidak menjadikan Anda anggota aktif/, "panel jalur lama tetap jujur (verifikasi ≠ pengesahan)");
assert.match(verifyPage, /\/app\/profil/, "langkah lanjutan wajib diarahkan ke Akun & profil (tidak memaksa)");
assert.match(verifyPage, /Akun &amp; profil/, "penunjuk Akun & profil wajib ada");

// 4b. Profil: verifikasi tertunda → pengingat + kirim ulang; mitra & penugasan peran.
const profilClient = read("src/app/app/(area)/anggota/profil/profil-client.tsx");
assert.match(profilClient, /Langkah lanjutan/, "kartu langkah lanjutan wajib ada di profil");
assert.match(profilClient, /\/pendaftaran\?langkah=mitra/, "opsi Mitra wajib tersedia di profil");
assert.match(profilClient, /tidak wajib/, "penawaran wajib tidak memaksa");
assert.match(profilClient, /Verifikasi email Anda untuk menjadi anggota/, "pengingat verifikasi = jadi anggota wajib ada");
assert.match(profilClient, /Kirim ulang email verifikasi/, "kirim ulang verifikasi wajib tersedia di profil");
assert.match(profilClient, /Peran pengurus teknis ditetapkan oleh Admin Organisasi/, "aturan penugasan peran wajib dikomunikasikan");
assert.match(profilClient, /No ID anggota/, "kartu identitas wajib menampilkan No ID anggota");
assert.match(profilClient, /banner/i, "banner hero wajib didukung");
assert.match(profilClient, /avatar/i, "foto profil wajib didukung");

// 4c. Data diri lengkap (CV): aksi simpan + unggah media + loader.
const profileCv = read("src/app/actions/profile-cv.ts");
assert.match(profileCv, /saveProfileCv/, "aksi simpan CV wajib ada");
assert.match(profileCv, /saveProfileMedia/, "aksi unggah foto/banner wajib ada");
assert.match(profileCv, /profile_photo/, "kategori foto profil wajib ada");
assert.match(profileCv, /profile_banner/, "kategori banner wajib ada");
const selfProfile = read("src/lib/self-profile.ts");
assert.match(selfProfile, /loadSelfProfileCv/, "loader CV mandiri wajib ada");

// 5. Popup: SATU modal langkah lanjutan; pintu daftar gabungan di /gabung.
const popup = read("src/components/registration-popup.tsx");
assert.ok(existsSync(path.join(root, "src/components/registration-popup.tsx")));
assert.match(popup, /PendaftaranPanel/, "PendaftaranPanel wajib ada");
assert.match(popup, /href="\/gabung"/, "pintu daftar gabungan wajib diarahkan ke /gabung");
assert.doesNotMatch(popup, /JoinForm/, "pengajuan keanggotaan perorangan tidak lagi ditawarkan");
assert.match(popup, /StakeholderInterestForm/, "langkah lanjutan Mitra wajib ada");
assert.match(popup, /Keanggotaan otomatis/, "informasi keanggotaan otomatis wajib ada");
assert.match(popup, /initialStep/, "pintu masuk per langkah wajib didukung");
assert.doesNotMatch(popup, /JALUR 1/, "label jalur tidak boleh dipajang ke publik");

// 6. Kartu split page /masuk: sakelar Masuk | Daftar; akun + komunitas + S&K
//    dalam SATU alur.
const card = read("src/components/daftar-masuk-card.tsx");
assert.match(card, /GabungForm/, "mode Daftar wajib memuat formulir gabungan");
assert.match(card, /LoginForm/, "mode Masuk wajib memuat login yang sama dengan /masuk");
assert.match(card, /role="tablist"/, "sakelar mode wajib berupa tablist");
assert.match(card, /Lupa sandi/, "footer kartu wajib memuat tautan Lupa sandi");
assert.match(card, /LupaSandiForm/, "kartu wajib memuat panel lupa sandi");
assert.match(card, /submitLupaSandi|lupa-sandi/, "panel lupa sandi terhubung ke aksinya");
const masukPage = read("src/app/masuk/page.tsx");
assert.match(masukPage, /DaftarMasukCard/, "split page /masuk wajib memuat kartu sakelar daftar/masuk");
assert.match(masukPage, /mode=daftar|"daftar"/, "split page wajib mendukung mode daftar via ?mode=");
assert.match(masukPage, /siteSettings\.features\.membershipInterest/, "mode daftar wajib mengikuti fitur-toggle membershipInterest");
const gabungForm = read("src/components/gabung-form.tsx");
assert.match(gabungForm, /submitGabungGabungan/, "formulir gabungan wajib memakai aksi gabungan");
assert.match(gabungForm, /setuju_syarat/, "checkbox S&K wajib ada");
assert.match(gabungForm, /name="password"/, "field kata sandi akun wajib ada");
assert.match(gabungForm, /name="email"/, "field email wajib ada");
assert.match(gabungForm, /Syarat &amp; Ketentuan/, "tautan S&K wajib ada di persetujuan");
assert.match(gabungForm, /\/app\/profil/, "setelah daftar wajib mengarahkan ke Akun & profil (tidak memaksa)");
assert.match(gabungForm, /Akun &amp; profil/, "penunjuk Akun & profil wajib ada di hasil daftar");
const wrapper = read("src/app/actions/gabung-registration.ts");
assert.match(wrapper, /submitCommunityInterest/, "aksi gabungan wajib memanggil pencatatan komunitas");
assert.match(wrapper, /submitRegistration/, "aksi gabungan wajib memanggil pembuatan akun");
assert.match(wrapper, /setuju_syarat/, "aksi gabungan wajib menuntut S&K");
assert.match(wrapper, /No ID/, "hasil daftar wajib menyebut No ID otomatis");
const component = read("src/components/registration-pathway-forms.tsx");
assert.match(component, /StakeholderInterestForm/, "komponen mitra wajib ada");
assert.match(component, /setuju_syarat/, "checkbox S&K wajib ada di form mitra");

// 7. Halaman hub: narasi keanggotaan otomatis + info jalur untuk sistem + S&K.
const hub = read("src/app/(public)/pendaftaran/page.tsx");
assert.match(hub, /No ID otomatis/, "halaman wajib menjelaskan keanggotaan + No ID otomatis");
assert.match(hub, /hanya untuk keperluan sistem/i, "informasi jalur hanya untuk sistem");
assert.match(hub, /\/syarat/, "tautan S&K wajib ada di halaman pendaftaran");
assert.match(hub, /PendaftaranPanel/, "hub wajib memuat PendaftaranPanel");

// 8. Halaman S&K + redirect lama + sub-halaman tetap dirampingkan.
assert.ok(existsSync(path.join(root, "src/app/(public)/syarat/page.tsx")), "halaman /syarat wajib ada");
const syarat = read("src/app/(public)/syarat/page.tsx");
assert.match(syarat, /Syarat &amp; Ketentuan/, "judul S&K wajib ada");
assert.match(syarat, /48 jam/, "ketentuan verifikasi wajib disebut");
assert.match(syarat, /No ID anggota/, "S&K wajib menjelaskan No ID otomatis");
const config = read("next.config.ts");
assert.match(config, /\/pendaftaran\/keanggotaan", destination: "\/pendaftaran\?langkah=keanggotaan", permanent: true/, "redirect permanen menuju langkah keanggotaan");
assert.match(config, /\/pendaftaran\/komunitas", destination: "\/pendaftaran\?langkah=daftar", permanent: true/, "redirect permanen menuju langkah daftar");
assert.match(config, /\/pendaftaran\/mitra", destination: "\/pendaftaran\?langkah=mitra", permanent: true/, "redirect permanen menuju langkah mitra");

console.log("✓ verify-registration-pathways-contract: keanggotaan otomatis + No ID, mitra via pengajuan, penugasan peran oleh admin.");
