// Kontrak jalur pendaftaran terpisah: satu mekanisme tidak dipaksakan untuk semua pihak.
// Jalur 1 Keanggotaan Resmi (formal), Jalur 2 Komunitas & Partisipasi (ringan),
// Jalur 3 Mitra & Pemangku Kepentingan (kelembagaan, dicatat terpisah).
// UI: SATU Popup Pendaftaran — formulir tidak bertebaran di halaman terpisah.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(`${root}${p}`, "utf8");

const migration = read("db/migrations/0063_registration_pathways.sql");
const actions = read("src/app/actions/registration-pathways.ts");
const forms = read("src/components/registration-pathway-forms.tsx");
const hub = read("src/app/(public)/pendaftaran/page.tsx");
const popup = read("src/components/registration-popup.tsx");
const joinForm = read("src/components/join-form.tsx");
const admin = read("src/app/app/(area)/sekretariat/pendaftaran/page.tsx");
const gabung = read("src/app/gabung/page.tsx");
const navigation = read("src/config/navigation.ts");
const nextConfig = read("next.config.ts");

// Migrasi: dua tabel terpisah + sequence nomor + GRANT + ledger migrasi.
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.community_interests/);
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.stakeholder_interests/);
assert.match(migration, /community_interest_reference_seq/);
assert.match(migration, /stakeholder_interest_reference_seq/);
assert.match(migration, /GRANT SELECT, INSERT, UPDATE ON v9\.community_interests TO v9_app/);
assert.match(migration, /GRANT SELECT, INSERT, UPDATE ON v9\.stakeholder_interests TO v9_app/);
assert.match(migration, /INSERT INTO v9\.schema_migrations/);
assert.match(migration, /0063_registration_pathways\.sql/);
assert.match(migration, /institution_type IN \('ngo', 'yayasan-internasional', 'perusahaan', 'kementerian', 'pemerintah-daerah', 'lembaga', 'pendukung'\)/);
assert.match(migration, /working_area IN \('nasional', 'daerah', 'internasional'\)/);

// Prinsip: satu mekanisme tidak dipaksakan; konteks ekosistem dipublikasikan.
assert.match(hub, /ekosistem\s+operasional/);
assert.match(hub, /wadah\s+partisipasi masyarakat/);
assert.match(hub, /nasional maupun\s+internasional/);
assert.match(hub, /tidak dipaksakan/);
assert.match(hub, /satu popup pendaftaran/i);

// UI wajib: SATU Popup Pendaftaran (Modal terkontrol), bukan formulir bertebaran.
assert.match(popup, /import \{ Modal \} from "@\/components\/act"/);
assert.match(popup, /title="Pendaftaran"/);
assert.match(popup, /JoinForm/);
assert.match(popup, /CommunityInterestForm/);
assert.match(popup, /StakeholderInterestForm/);
assert.match(popup, /"keanggotaan"/);
assert.match(popup, /"komunitas"/);
assert.match(popup, /"mitra"/);
assert.match(hub, /PendaftaranPanel/);
// Tepat satu dialog Modal di popup; form hanya dirender di dalamnya.
assert.equal((popup.match(/<Modal/g) ?? []).length, 1);

// Halaman form terpisah harus SUDAH TIDAK ADA; rute lama dialihkan ke /pendaftaran.
assert.equal(existsSync(`${root}src/app/(public)/pendaftaran/keanggotaan`), false);
assert.equal(existsSync(`${root}src/app/(public)/pendaftaran/komunitas`), false);
assert.equal(existsSync(`${root}src/app/(public)/pendaftaran/mitra`), false);
assert.match(nextConfig, /source: "\/pendaftaran\/keanggotaan", destination: "\/pendaftaran"/);
assert.match(nextConfig, /source: "\/pendaftaran\/komunitas", destination: "\/pendaftaran"/);
assert.match(nextConfig, /source: "\/pendaftaran\/mitra", destination: "\/pendaftaran"/);

// Isi per jalur tetap (dipilih di dalam popup).
assert.match(popup, /verifikasi identitas/i);
assert.match(popup, /pengesahan/);
assert.match(popup, /tidak otomatis menjadi anggota resmi/i);
assert.match(popup, /yayasan internasional/i);
assert.match(popup, /kementerian/i);
assert.match(popup, /pemerintah daerah/i);
assert.match(popup, /kewenangan/i);
assert.match(popup, /komitmen/i);
assert.match(popup, /terpisah/i);

// Jalur 1 tetap memakai alur keanggotaan formal (JoinForm + verifikasi + persetujuan).
// (Frasa "pengajuan minat bergabung"/"bukan membuat anggota aktif" dijaga di
// src/app/app/(launcher)/cepat/buat-panel.tsx oleh verify-member-flow-contract.)
assert.match(joinForm, /name="email"/);
assert.match(joinForm, /minat bergabung/i);
assert.match(joinForm, /verifikasi email/i);

// Formulir + aksi: honeypot, persetujuan, validasi enum, audit terpisah.
assert.match(forms, /name="website"/);
assert.match(forms, /name="setuju"/);
assert.match(forms, /participation_area|name="minat"/);
assert.match(forms, /institution_type|name="jenis"/);
assert.match(actions, /submitCommunityInterest/);
assert.match(actions, /submitStakeholderInterest/);
assert.match(actions, /ALLOWED_PARTICIPATION/);
assert.match(actions, /ALLOWED_INSTITUTION_TYPES/);
assert.match(actions, /community_interest\.submitted/);
assert.match(actions, /stakeholder_interest\.submitted/);
assert.match(actions, /bukan keanggotaan resmi|bukan keanggotaan organisasi/);

// Pencatatan admin terpisah per jalur.
assert.match(admin, /requireIdentity\("secretariat:read"\)/);
assert.match(admin, /v9\.community_interests/);
assert.match(admin, /v9\.stakeholder_interests/);
assert.match(admin, /v9\.membership_interests/);
assert.match(admin, /Keanggotaan Resmi/);
assert.match(admin, /Komunitas & Partisipasi/);
assert.match(admin, /Mitra & Pemangku Kepentingan/);

// Navigasi & pintu masuk: jalur ditemukan publik, /gabung mengarahkan ke satu popup.
assert.match(navigation, /"\/pendaftaran"/);
assert.match(gabung, /\/pendaftaran/);
assert.match(gabung, /Membuat akun belum menjadikan Anda anggota organisasi/);
assert.doesNotMatch(gabung, /\/pendaftaran\/(keanggotaan|komunitas|mitra)/);

console.log("Verifikasi kontrak jalur pendaftaran (satu popup): lulus");
