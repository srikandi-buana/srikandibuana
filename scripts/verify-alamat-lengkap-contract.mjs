// Verifies the complete-address form (postal/shipping style cascading
// dropdowns) shared by the member profile, join-interest and order-customer
// forms: wilayah data, API route, component behaviour, and persistence.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const component = read("../src/components/alamat-lengkap.tsx");
const route = read("../src/app/api/wilayah/route.ts");
const wilayah = read("../src/lib/wilayah.ts");
const profilEditor = read("../src/components/profil-editor.tsx");
const profilClient = read("../src/app/app/(area)/anggota/profil/profil-client.tsx");
const memberProfile = read("../src/app/actions/member-profile.ts");
const selfProfile = read("../src/lib/self-profile.ts");
const joinForm = read("../src/components/join-form.tsx");
const buatPanel = read("../src/app/app/(launcher)/cepat/buat-panel.tsx");
const orders = read("../src/components/field-business-orders-section.tsx");
const forms = read("../src/app/actions/forms.ts");
const migration = read("../db/migrations/0073_people_postal_code.sql");

// --- 1. Data wilayah + API --------------------------------------------------
for (const file of ["provinsi.json", "kabupaten.json", "kecamatan.json", "desa.json"]) {
  assert.ok(existsSync(new URL(`../src/data/wilayah/${file}`, import.meta.url)), `src/data/wilayah/${file} wajib ada`);
}
const provinsi = JSON.parse(read("../src/data/wilayah/provinsi.json"));
const desa = JSON.parse(read("../src/data/wilayah/desa.json"));
assert.equal(provinsi.length, 38, "38 provinsi");
assert.ok(desa.length > 80000, "data desa/kelurahan harus nasional (>80.000)");
assert.ok(desa.every((row) => row.length >= 4), "entri desa memuat kode, nama, kode pos, dan induk");
assert.match(wilayah, /listProvinces/);
assert.match(wilayah, /listRegencies/);
assert.match(wilayah, /listDistricts/);
assert.match(wilayah, /listVillages/);
assert.match(route, /level === "provinces"/);
assert.match(route, /max-age=604800/);

// --- 2. Komponen dropdown bertingkat + fallback -----------------------------
for (const label of ["Provinsi", "Kabupaten / Kota", "Kecamatan", "Desa / Kelurahan", "Kode pos"]) {
  assert.ok(component.includes(label), `label "${label}" wajib ada pada formulir alamat`);
}
assert.match(component, /composeAlamatText/, "perangkai alamat teks wajib ada");
assert.match(component, /type="hidden"/, "input tersembunyi berisi alamat rangkai");
assert.match(component, /setFallback\(true\)/, "fallback isian teks bila daftar wilayah gagal dimuat");
assert.match(component, /postalCode/, "kode pos diisi dari desa terpilih");

// --- 3. Tiga formulir memakai komponen yang sama ----------------------------
assert.match(profilEditor, /AlamatLengkapInput/, "form profil (di Pengaturan) memakai AlamatLengkapInput");
assert.ok(!/label="Desa"/.test(profilEditor), "field Desa teks bebas sudah diganti alamat lengkap");
assert.match(profilEditor, /updateMemberProfile\(\{/, "aksi simpan profil menerima data terstruktur");
assert.ok(!/AlamatLengkapInput/.test(profilClient), "halaman Profil bersifat baca-saja (tanpa input alamat)");
assert.match(memberProfile, /postal_code/, "aksi simpan menyimpan kode pos");
assert.match(memberProfile, /province = NULLIF/, "aksi simpan menyimpan provinsi");
assert.match(selfProfile, /postal_code/, "loader profil memuat kode pos");
assert.match(joinForm, /AlamatLengkapInput name="alamat"/, "form pengajuan memakai komponen (input alamat)");
assert.match(buatPanel, /AlamatLengkapInput name="alamat"/, "panel cepat memakai komponen (input alamat)");
assert.match(orders, /AlamatLengkapInput name="address"/, "form pelanggan pesanan memakai komponen (input address)");
assert.match(forms, /600/, "batas alamat rangkai mengikuti alamat lengkap");
assert.match(migration, /postal_code/, "migrasi 0073 menambahkan kolom postal_code");
assert.match(migration, /ON CONFLICT \(name\) DO NOTHING/, "ledger migrasi idempoten");

console.log("✓ kontrak formulir alamat lengkap (dropdown gaya pengiriman) terpenuhi");
