// Kontrak jalur pendaftaran terpisah: satu mekanisme tidak dipaksakan untuk semua pihak.
// Jalur 1 Keanggotaan Resmi (formal), Jalur 2 Komunitas & Partisipasi (ringan),
// Jalur 3 Mitra & Pemangku Kepentingan (kelembagaan, dicatat terpisah).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(`${root}${p}`, "utf8");

const migration = read("db/migrations/0063_registration_pathways.sql");
const actions = read("src/app/actions/registration-pathways.ts");
const forms = read("src/components/registration-pathway-forms.tsx");
const hub = read("src/app/(public)/pendaftaran/page.tsx");
const lane1 = read("src/app/(public)/pendaftaran/keanggotaan/page.tsx");
const lane2 = read("src/app/(public)/pendaftaran/komunitas/page.tsx");
const lane3 = read("src/app/(public)/pendaftaran/mitra/page.tsx");
const joinForm = read("src/components/join-form.tsx");
const admin = read("src/app/app/(area)/sekretariat/pendaftaran/page.tsx");
const gabung = read("src/app/gabung/page.tsx");
const navigation = read("src/config/navigation.ts");

// Migrasi: dua tabel terpisah + sequence nomor + GRANT + ledger migrasi.
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.community_interests/);
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.stakeholder_interests/);
assert.match(migration, /community_interest_reference_seq/);
assert.match(migration, /stakeholder_interest_reference_seq/);
assert.match(migration, /GRANT SELECT, INSERT, UPDATE ON v9\.community_interests TO v9_app/);
assert.match(migration, /GRANT SELECT, INSERT, UPDATE ON v9\.stakeholder_interests TO v9_app/);
assert.match(migration, /INSERT INTO v9\.schema_migrations/);
assert.match(migration, /0063_registration_pathways\.sql/);
// Pemisahan bentuk keterlibatan kelembagaan dijaga CHECK.
assert.match(migration, /institution_type IN \('ngo', 'yayasan-internasional', 'perusahaan', 'kementerian', 'pemerintah-daerah', 'lembaga', 'pendukung'\)/);
assert.match(migration, /working_area IN \('nasional', 'daerah', 'internasional'\)/);

// Prinsip: satu mekanisme tidak dipaksakan; konteks ekosistem dipublikasikan.
assert.match(hub, /ekosistem\s+operasional/);
assert.match(hub, /wadah\s+partisipasi masyarakat/);
assert.match(hub, /nasional maupun\s+internasional/);
assert.match(hub, /tidak dipaksakan/);
assert.match(hub, /Keanggotaan Resmi/);
assert.match(hub, /Komunitas & Partisipasi/);
assert.match(hub, /Mitra & Pemangku Kepentingan/);

// Jalur 1: tetap memakai alur keanggotaan formal (JoinForm + verifikasi + persetujuan).
assert.match(lane1, /JoinForm/);
assert.match(lane1, /verifikasi identitas/i);
assert.match(lane1, /pengesahan/);
assert.match(lane1, /belum menjadikan Anda anggota aktif/);
assert.match(joinForm, /name="email"/);

// Jalur 2: sederhana, tanpa pengesahan, tidak otomatis anggota; akun terpisah (/gabung).
assert.match(lane2, /tidak otomatis menjadi anggota resmi/i);
assert.match(lane2, /\/gabung/);
assert.match(lane2, /CommunityInterestForm/);
assert.match(lane2, /Tidak ada proses pengesahan/i);

// Jalur 3: kelembagaan; kewenangan/komitmen/wilayah kerja dicatat terpisah.
assert.match(lane3, /StakeholderInterestForm/);
assert.match(lane3, /yayasan internasional/i);
assert.match(lane3, /kementerian/i);
assert.match(lane3, /pemerintah daerah/i);
assert.match(lane3, /kewenangan/i);
assert.match(lane3, /komitmen/i);
assert.match(lane3, /Wilayah kerja/);
assert.match(lane3, /terpisah/);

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

// Navigasi & pintu masuk: jalur ditemukan publik, /gabung mengarahkan jalur lain.
assert.match(navigation, /"\/pendaftaran"/);
assert.match(gabung, /\/pendaftaran/);
assert.match(gabung, /Membuat akun belum menjadikan Anda anggota organisasi/);

console.log("Verifikasi kontrak jalur pendaftaran: lulus");
