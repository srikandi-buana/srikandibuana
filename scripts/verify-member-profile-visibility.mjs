// Verifies the two member-profile guarantees:
// 1. Photo/banner uploads work without Cloudinary — bytes fall back to v9.file_blobs
//    and /api/files/[id] serves them back.
// 2. Every member can view other members' profiles (Facebook-style read-only
//    pages + directory), without exposing contact data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const storage = read("../src/lib/cloudinary-files.ts");
const profileCv = read("../src/app/actions/profile-cv.ts");
const upload = read("../src/app/api/files/route.ts");
const download = read("../src/app/api/files/[id]/route.ts");
const migration = read("../db/migrations/0072_file_blob_storage.sql");
const viewLoader = read("../src/lib/member-profile-view.ts");
const viewPage = read("../src/app/app/(area)/anggota/profil/[personId]/page.tsx");
const directory = read("../src/app/app/(area)/anggota/direktori/page.tsx");
const canonicalDirectory = read("../src/app/app/(launcher)/daftar-anggota/page.tsx");
const direktoriCards = read("../src/components/direktori-anggota-cards.tsx");
const dashboard = read("../src/app/app/(area)/anggota/dashboard-client.tsx");

// --- 1. Fallback penyimpanan basis data (foto profil tetap berubah) ----------
assert.match(migration, /v9\.file_blobs/, "migrasi wajib membuat tabel v9.file_blobs");
assert.match(migration, /content bytea NOT NULL/, "isi berkas disimpan sebagai bytea");
assert.match(migration, /cloudinary_asset_id DROP NOT NULL/, "kolom Cloudinary dilonggarkan untuk fallback lokal");
assert.ok(
  migration.includes("ON CONFLICT (name) DO NOTHING"),
  "pencatatan ledger migrasi wajib idempoten.",
);
assert.match(storage, /isCloudinaryConfigured/, "deteksi ketersediaan Cloudinary wajib ada");
assert.match(storage, /storeFileBlob/, "penyimpanan blob basis data wajib ada");
assert.match(storage, /fetchStoredAsset/, "pengambilan berkas campuran (Cloudinary/blob) wajib ada");
assert.match(storage, /decode\(\$\{hex\}, 'hex'\)/, "penulisan bytea harus driver-agnostik lewat decode hex");
assert.match(storage, /encode\(content, 'hex'\)/, "pembacaan bytea harus driver-agnostik lewat encode hex");
assert.match(profileCv, /storeFileBlob/, "saveProfileMedia wajib menyimpan blob saat fallback");
assert.ok(
  profileCv.includes("cloudinary.asset_id === null"),
  "fallback blob dipakai tepat ketika unggahan Cloudinary tidak berlaku.",
);
assert.match(upload, /storeFileBlob/, "POST /api/files wajib menyimpan blob saat fallback");
assert.match(download, /fetchStoredAsset/, "GET /api/files/[id] wajib menyajikan dari Cloudinary/blob");

// --- 2. Foto profil & banner dapat dibaca sesama anggota --------------------
assert.ok(download.includes('asset.category === "profile_photo"'), "kategori profile_photo wajib dapat dibaca sesama anggota");
assert.ok(download.includes('asset.category === "profile_banner"'), "kategori profile_banner wajib dapat dibaca sesama anggota");
assert.ok(
  download.indexOf('asset.category === "profile_photo"') < download.indexOf('if (!can(identity, "files:read"))'),
  "aturan foto profil harus berlaku sebelum gerbang files:read.",
);

// --- 3. Profil antar-anggota (baca-saja) -----------------------------------
assert.match(viewLoader, /loadMemberProfileView/, "loader profil antar-anggota wajib ada");
assert.match(viewLoader, /loadMemberDirectory/, "loader direktori anggota wajib ada");
assert.match(viewLoader, /member_number/, "tampilan memuat nomor anggota");
assert.match(viewLoader, /person_profiles/, "tampilan memuat profil terstruktur");
assert.ok(viewLoader.includes("membership.status = 'active'"), "hanya keanggotaan aktif yang tampil");
assert.ok(
  !viewLoader.includes("person.phone") && !viewLoader.includes("account.email"),
  "loader tampilan tidak boleh mengambil kontak (telepon/email).",
);
assert.match(viewPage, /requireIdentity/, "halaman tampilan wajib membutuhkan sesi masuk");
assert.match(viewPage, /loadMemberProfileView/, "halaman tampilan memakai loader profil");
assert.match(viewPage, /Tentang/, "kartu Tentang tampil pada profil");
assert.match(viewPage, /Daftar Anggota/, "tautan kembali ke daftar anggota");
assert.ok(
  !/saveProfile|uploadMedia|saveProfileMedia/.test(viewPage),
  "halaman tampilan profil bersifat baca-saja (tanpa aksi simpan/unggah).",
);
assert.ok(
  !viewPage.includes("profile.phone") && !viewPage.includes("profile.email"),
  "halaman tampilan tidak boleh menampilkan kontak.",
);

// --- 3b. Kontak hanya untuk pemilik profil & Sekretariat (2026-12-31) --------
const kontakLoader = read("../src/lib/member-kontak.ts");
assert.match(viewPage, /loadKontakProfil/, "kontak dimuat lewat gerbang khusus (bukan loader tampilan)");
assert.ok(viewPage.includes("secretariat:read"), "kontak hanya untuk pemilik profil / Sekretariat");
assert.ok(!viewPage.includes("account.email"), "halaman tidak membaca kontak langsung");
assert.ok(/hanya tampil untuk pemilik profil/.test(viewPage), "ada pesan jujur saat kontak tidak boleh tampil");
assert.match(kontakLoader, /loadKontakProfil/, "loader kontak pemilik ada di modul terpisah");
assert.ok(!viewLoader.includes("loadKontakProfil"), "loader tampilan publik tidak menyentuh kontak");
assert.match(directory, /redirect\("\/app\/daftar-anggota"\)/, "alamat direktori lama mengalihkan ke direktori kanonik");
assert.match(canonicalDirectory, /loadDirektori/, "direktori kanonik memakai loader direktori");
assert.ok(direktoriCards.includes("/app/anggota/profil/"), "kartu direktori menautkan ke halaman profil anggota");
assert.ok(dashboard.includes("/app/daftar-anggota"), "portal anggota menautkan ke direktori kanonik");
assert.ok(!/account\.email|person\.phone/.test(canonicalDirectory), "direktori kanonik tidak menyentuh kontak pribadi");

// --- 3c. Status personal, privasi per bagian, & hubungan sosial (2026-12-11) -
const migrasiStatus = read("../db/migrations/0083_profil_status_dan_privasi.sql");
const migrasiRiwayatSosial = read("../db/migrations/0084_riwayat_sosial.sql");
const pengaturan = read("../src/app/app/(launcher)/pengaturan/page.tsx");
const riwayatPage = read("../src/app/app/(launcher)/riwayat/page.tsx");
const direktoriLib = read("../src/lib/direktori-anggota.ts");
const riwayatLib = read("../src/lib/member-riwayat.ts");
const komunitasAction = read("../src/app/actions/komunitas.ts");
const kelolaMassal = read("../src/components/kelola-sosial-massal.tsx");
const statusForm = read("../src/components/status-personal-form.tsx");
const privasiClient = read("../src/components/privasi-profil-client.tsx");
const selfProfile = read("../src/lib/self-profile.ts");

assert.match(migrasiStatus, /char_length\(status_personal\) <= 160/, "status personal dibatasi 160 karakter di basis data");
assert.match(migrasiStatus, /tampilkan_minat boolean NOT NULL DEFAULT true/, "saklar privasi bagian profil lahir dengan baku terbuka");
assert.match(migrasiRiwayatSosial, /riwayat_sosial/, "tabel riwayat sosial wajib ada");
assert.match(migrasiRiwayatSosial, /CHECK \(aksi IN \(\x27ikuti_pengguna\x27/, "aksi riwayat sosial terikat daftar resmi");
assert.match(profileCv, /simpanStatusPersonal/, "aksi simpan status personal wajib ada");
assert.match(profileCv, /simpanPrivasiProfil/, "aksi simpan privasi profil wajib ada");
assert.match(selfProfile, /muatPreferensiProfilSaya/, "pemuat preferensi profil (pengaturan) wajib ada");
assert.match(statusForm, /simpanStatusPersonal/, "form status memakai aksi simpan");
assert.match(privasiClient, /simpanPrivasiProfil/, "klien privasi memakai aksi simpan");
assert.ok(pengaturan.includes("StatusPersonalForm"), "Pengaturan 01 memuat form status personal");
assert.ok(pengaturan.includes("PrivasiProfilClient"), "Pengaturan 07 memuat kendali privasi nyata");
assert.ok(pengaturan.includes("KelolaSosialMassal"), "Pengaturan 08 memuat kelola hubungan sosial massal");
assert.ok(viewPage.includes("statusPersonal"), "status personal tampil pada profil");
assert.ok(viewPage.includes("Disembunyikan pemiliknya"), "bagian tersembunyi menjelaskan alasannya");
assert.ok(viewLoader.includes("viewerUserId"), "loader profil menerima pemirsa untuk menyaring privasi");
assert.ok(viewLoader.includes("tersembunyi"), "loader melaporkan bagian yang tersembunyi");
assert.ok(viewLoader.includes("statusPersonal"), "loader memuat status personal");
assert.ok(direktoriLib.includes("muatHubunganSosialSaya"), "pemuat hubungan sosial pribadi wajib ada");
assert.ok(direktoriLib.includes("tampilkan_minat"), "saringan direktori menghormati privasi minat");
assert.ok(direktoriLib.includes("tampilkan_aktivitas"), "penanda aktivitas direktori menghormati privasi");
assert.ok(riwayatPage.includes("Riwayat sosial"), "halaman riwayat punya seksi riwayat sosial");
assert.ok(!riwayatPage.includes("menyusul"), "klaim menyusul sudah dihapus dari riwayat");
assert.match(riwayatLib, /riwayat_sosial/, "arsip sosial membaca tabel riwayat sosial");
assert.match(komunitasAction, /hapusHubunganSosialMassal/, "aksi hapus hubungan sosial massal wajib ada");
assert.match(komunitasAction, /INSERT INTO komunitas\.riwayat_sosial/, "aksi sosial menulis riwayat");
assert.match(kelolaMassal, /Pilih semua/, "kelola massal punya tombol pilih semua");

console.log("✓ kontrak visibilitas profil anggota & fallback foto profil terpenuhi");
