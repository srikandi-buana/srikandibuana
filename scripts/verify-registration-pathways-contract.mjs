#!/usr/bin/env node
// Verifikasi kontrak jalur pendaftaran (MSG-67/69): mekanisme terpisah + formulir
// berjenjang (daftar + S&K → verifikasi email otomatis → masuk komunitas →
// Keanggotaan Resmi / Mitra). Informasi pemisahan jalur hanya untuk sistem.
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

// 2. Aksi komunitas: token sekali pakai 48 jam + S&K wajib + verifikasi otomatis.
const actions = read("src/app/actions/registration-pathways.ts");
assert.match(actions, /randomBytes/, "token verifikasi wajib acak");
assert.match(actions, /createHash\("sha256"\)/, "hash token wajib SHA-256");
assert.match(actions, /interval '48 hours'/, "token wajib 48 jam");
assert.match(actions, /sendCommunityRegistrationEmail/, "email verifikasi komunitas wajib dikirim otomatis");
assert.match(actions, /setuju_syarat/, "S&K wajib lewat field setuju_syarat");
assert.match(actions, /Syarat & Ketentuan wajib dicentang/, "tolak tanpa S&K");
assert.match(actions, /otomatis tercatat sebagai Kontributor/, "pesan wajib menjanjikan pencatatan Kontributor otomatis");
assert.match(actions, /Status Kontributor bukan keanggotaan resmi/, "kejujuran status wajib ada");
assert.match(actions, /HANYA untuk sistem/i, "informasi jalur hanya untuk sistem");
assert.match(actions, /submitStakeholderInterest/, "mekanisme mitra tetap terpisah");
assert.match(actions, /ALLOWED_INSTITUTION_TYPES/, "enum lembaga 7 nilai dijaga");
assert.match(actions, /ALLOWED_WORKING_AREAS/, "wilayah kerja dijaga");

// 3. Email verifikasi komunitas: 48 jam, sekali pakai, jujur.
const communityEmail = read("src/lib/community-registration-email.ts");
assert.match(communityEmail, /48 jam/, "email wajib menyebut 48 jam");
assert.match(communityEmail, /sekali pakai/, "email wajib menyebut sekali pakai");
assert.match(communityEmail, /\/verifikasi-email\//, "tautan verifikasi konsisten");
assert.match(communityEmail, /BUKAN keanggotaan resmi/, "email wajib jujur soal status");
const memberEmail = read("src/lib/member-registration-email.ts");
assert.match(memberEmail, /48 jam/, "email keanggotaan wajib menyebut 48 jam");
assert.match(memberEmail, /sekali pakai/, "email keanggotaan wajib menyebut sekali pakai");

// 4. Halaman verifikasi: token dikonsumsi sekali pakai + panel jujur per tahap.
const verifyPage = read("src/app/verifikasi-email/[token]/page.tsx");
assert.match(verifyPage, /email_token_hash = NULL/, "token wajib dikonsumsi sekali pakai");
assert.match(verifyPage, /community_interests/, "verifikasi komunitas wajib ditangani");
assert.match(verifyPage, /otomatis tercatat sebagai Kontributor/, "panel Kontributor wajib menjelaskan hasil otomatis");
assert.match(verifyPage, /tidak menjadikan Anda anggota aktif/, "panel keanggotaan wajib jujur");
assert.match(verifyPage, /\/app\/profil/, "langkah lanjutan wajib diarahkan ke Akun & profil (tidak memaksa)");
assert.match(verifyPage, /Akun &amp; profil/, "penunjuk Akun & profil wajib ada");

// 4b. Upgrade langkah lanjutan di Akun & profil (tidak didorong saat daftar).
const profilClient = read("src/app/app/(area)/anggota/profil/profil-client.tsx");
assert.match(profilClient, /Langkah lanjutan/, "kartu langkah lanjutan wajib ada di profil");
assert.match(profilClient, /\/pendaftaran\?langkah=keanggotaan/, "opsi Keanggotaan Resmi wajib tersedia di profil");
assert.match(profilClient, /\/pendaftaran\?langkah=mitra/, "opsi Mitra wajib tersedia di profil");
assert.match(profilClient, /tidak wajib/, "penawaran wajib tidak memaksa");
assert.match(profilClient, /Status Kontributor bukan keanggotaan resmi/, "kejujuran status wajib ada di kartu upgrade");

// 5. Popup: SATU modal langkah lanjutan; pintu daftar gabungan di /gabung.
const popup = read("src/components/registration-popup.tsx");
assert.ok(existsSync(path.join(root, "src/components/registration-popup.tsx")));
assert.match(popup, /PendaftaranPanel/, "PendaftaranPanel wajib ada");
assert.match(popup, /href="\/gabung"/, "pintu daftar gabungan wajib diarahkan ke /gabung");
assert.match(popup, /JoinForm/, "langkah lanjutan Keanggotaan (JoinForm) wajib ada");
assert.match(popup, /StakeholderInterestForm/, "langkah lanjutan Mitra wajib ada");
assert.match(popup, /initialStep/, "pintu masuk per langkah wajib didukung");
assert.doesNotMatch(popup, /JALUR 1/, "label jalur tidak boleh dipajang ke publik");

// 6. Kartu split page /masuk: sakelar Masuk | Daftar; akun + komunitas + S&K
//    dalam SATU alur.
const card = read("src/components/daftar-masuk-card.tsx");
assert.match(card, /GabungForm/, "mode Daftar wajib memuat formulir gabungan");
assert.match(card, /LoginForm/, "mode Masuk wajib memuat login yang sama dengan /masuk");
assert.match(card, /role="tablist"/, "sakelar mode wajib berupa tablist");
// Footer kartu = "Lupa sandi?" (permintaan pengguna 2026-12-06 — frasa
// kejujuran lama diganti; frasa jujur tetap ada di hasil daftar & verifikasi).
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
assert.match(wrapper, /tercatat sebagai Kontributor/, "istilah resmi organisasi: Kontributor");
const component = read("src/components/registration-pathway-forms.tsx");
assert.match(component, /StakeholderInterestForm/, "komponen mitra wajib ada");
assert.match(component, /setuju_syarat/, "checkbox S&K wajib ada di form mitra");

// 7. Halaman hub: narasi berjenjang + info jalur untuk sistem + S&K.
const hub = read("src/app/(public)/pendaftaran/page.tsx");
assert.match(hub, /berjenjang/, "halaman wajib menjelaskan alur berjenjang");
assert.match(hub, /hanya untuk keperluan sistem/i, "informasi jalur hanya untuk sistem");
assert.match(hub, /\/syarat/, "tautan S&K wajib ada di halaman pendaftaran");
assert.match(hub, /PendaftaranPanel/, "hub wajib memuat PendaftaranPanel");

// 8. Halaman S&K + redirect lama + sub-halaman tetap dirampingkan.
assert.ok(existsSync(path.join(root, "src/app/(public)/syarat/page.tsx")), "halaman /syarat wajib ada");
const syarat = read("src/app/(public)/syarat/page.tsx");
assert.match(syarat, /Syarat &amp; Ketentuan/, "judul S&K wajib ada");
assert.match(syarat, /48 jam/, "ketentuan verifikasi wajib disebut");
const config = read("next.config.ts");
assert.match(config, /\/pendaftaran\/keanggotaan", destination: "\/pendaftaran\?langkah=keanggotaan", permanent: true/, "redirect permanen menuju langkah keanggotaan");
assert.match(config, /\/pendaftaran\/komunitas", destination: "\/pendaftaran\?langkah=daftar", permanent: true/, "redirect permanen menuju langkah daftar");
assert.match(config, /\/pendaftaran\/mitra", destination: "\/pendaftaran\?langkah=mitra", permanent: true/, "redirect permanen menuju langkah mitra");
assert.ok(!existsSync(path.join(root, "src/app/(public)/pendaftaran/keanggotaan")), "sub-halaman tetap dirampingkan");
assert.ok(!existsSync(path.join(root, "src/app/(public)/pendaftaran/komunitas")), "sub-halaman tetap dirampingkan");
assert.ok(!existsSync(path.join(root, "src/app/(public)/pendaftaran/mitra")), "sub-halaman tetap dirampingkan");

// 9. /gabung = pintu lama yang mengarahkan ke split page (bukan halaman
//    terpisah); sakelar hanya ada di kartu /masuk.
const gabung = read("src/app/gabung/page.tsx");
assert.ok(
  gabung.includes('redirect("/masuk?mode=daftar")'),
  "/gabung wajib mengarahkan ke split page /masuk mode daftar",
);
assert.match(gabung, /siteSettings\.features\.membershipInterest/, "fitur-toggle membershipInterest wajib dijaga");
assert.doesNotMatch(gabung, /tiga jalur/, "informasi jalur tidak boleh dipajang ke publik");
assert.ok(
  !existsSync(path.join(root, "src/components/daftar-masuk-popup.tsx")),
  "popup tambahan tidak boleh ada — sakelar hanya di split page",
);

// 10. Papan sekretariat: status verifikasi email peserta komunitas tampil.
const board = read("src/app/app/(area)/sekretariat/pendaftaran/page.tsx");
assert.match(board, /email_verified/, "papan wajib menampilkan status verifikasi email");
assert.match(board, /Menunggu verifikasi email/, "penanda belum verifikasi wajib ada");
assert.match(board, /Keanggotaan Resmi/, "papan wajib menampilkan kolom keanggotaan");
assert.match(board, /Mitra & Pemangku Kepentingan/, "papan wajib menampilkan kolom mitra");

// 11. Hak sekuens pendaftaran: nextval() butuh USAGE — 0065 mewajibkannya.
const mig65 = read("db/migrations/0065_grant_reference_sequence_usage.sql");
assert.match(mig65, /GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA v9 TO v9_app;/, "0065 wajib memberi USAGE sekuens ke v9_app");
assert.match(mig65, /ALTER DEFAULT PRIVILEGES IN SCHEMA v9 GRANT USAGE, SELECT ON SEQUENCES TO v9_app;/, "0065 wajib memasang default privileges sekuens");

// 12. Alur lupa sandi: aksi, halaman reset, dan migrasi token wajib ada.
const lupaAksi = read("src/app/actions/lupa-sandi.ts");
assert.match(lupaAksi, /submitLupaSandi/, "aksi permintaan reset wajib ada");
assert.match(lupaAksi, /submitResetSandi/, "aksi konsumsi reset wajib ada");
assert.match(lupaAksi, /password_reset_tokens/, "aksi reset wajib memakai tabel token");
assert.match(lupaAksi, /sha256/i, "token reset wajib disimpan sebagai hash");
const resetPage = read("src/app/reset-sandi/[token]/page.tsx");
assert.match(resetPage, /ResetSandiForm/, "halaman reset wajib memuat formulir sandi baru");
const mig66 = read("db/migrations/0066_password_reset_tokens.sql");
assert.match(mig66, /token_hash/, "0066 wajib menyimpan hash token");
assert.match(mig66, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9\.password_reset_tokens TO v9_app;/, "0066 wajib memberi hak v9_app");

// 13. Parameter jsonb WAJIB ber-cast tipe eksplisit — tanpa cast, PG menolak
//     "any" argumen (42P18) karena parameter tidak punya konteks inferensi.
assert.match(read("src/app/actions/registration-pathways.ts"), /\$\{minat\}::text/, "minat di jsonb wajib ::text");
assert.match(read("src/app/actions/registration-pathways.ts"), /\$\{jejak\}::text/, "jejak di jsonb wajib ::text");
assert.match(read("src/app/actions/registration-pathways.ts"), /\$\{jenis\}::text/, "jenis di jsonb wajib ::text");
assert.match(read("src/app/actions/registration-pathways.ts"), /\$\{wilayah\}::text/, "wilayah di jsonb wajib ::text");

console.log("verify-registration-pathways-contract: OK — mekanisme terpisah + formulir berjenjang terjaga.");
