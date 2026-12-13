// Verifies the community social layer (feed, directory, follow) built from the
// 2026-12-09 UI/UX reference mockups: status posting via the community
// primitives, category follows, real-statistic directory, and the forum
// redesign — all backed by real `komunitas` schema data (no decorative numbers).
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// --- 1. Migrasi 0074: jenis status + kategori kabar + ikuti_kategori ----------
assert.ok(existsSync(new URL("../db/migrations/0074_community_social_layer.sql", import.meta.url)), "migrasi 0074 wajib ada");
const migration = read("../db/migrations/0074_community_social_layer.sql");
assert.match(migration, /'diskusi', 'pengetahuan', 'kolaborasi', 'status'/, "jenis 'status' ditambahkan ke topik");
assert.match(migration, /kabar-anggota/, "kategori Kabar Anggota disediakan");
assert.match(migration, /komunitas\.ikuti_kategori/, "tabel ikuti kategori dibuat");
assert.match(migration, /ON CONFLICT \(name\) DO NOTHING/, "ledger migrasi idempoten");

// --- 2. Loader feed & direktori (data nyata) ---------------------------------
const feed = read("../src/lib/komunitas-feed.ts");
for (const name of ["loadFeedSaya", "loadKomunitasDirectory", "loadStatistikKomunitas", "loadTopikDiskusi", "loadTopikIkuti", "loadTopikPopuler"]) {
  assert.ok(feed.includes(`export async function ${name}`), `${name} wajib ada`);
}
assert.match(feed, /komunitas\.ikuti_kategori/, "loader membaca status ikuti");
assert.match(feed, /count\(\*\)/, "statistik berasal dari agregasi nyata");

// --- 3. Aksi: kabar (status) + ikuti -----------------------------------------
const actions = read("../src/app/actions/komunitas.ts");
assert.match(actions, /export async function buatKabar/, "aksi terbitkan kabar wajib ada");
assert.match(actions, /export async function toggleIkutiKategori/, "aksi ikuti kategori wajib ada");
assert.match(actions, /pg_advisory_xact_lock/, "kendali laju kabar memakai kunci penasihat seperti topik");
assert.match(actions, /'status'/, "kabar disimpan sebagai topik berjenis status");
assert.match(actions, /kabar-anggota/, "kabar berada pada kategori Kabar Anggota");

// --- 4. Halaman Beranda (feed) ------------------------------------------------
const beranda = read("../src/app/app/(launcher)/beranda/page.tsx");
assert.match(beranda, /KabarComposer/, "beranda memuat komposer kabar");
assert.match(beranda, /FeedCard/, "beranda memuat kartu feed");
assert.match(beranda, /Bersama Tumbuh, Bersama Berdaya/, "hero mengikuti rujukan mockup");

// --- 5. Halaman Komunitas (direktori) ----------------------------------------
const komunitasPage = read("../src/app/app/(launcher)/komunitas/page.tsx");
assert.match(komunitasPage, /KomunitasDirectory/, "halaman komunitas memuat direktori");
assert.match(komunitasPage, /HeroStat/, "halaman komunitas memuat statistik (chip hero, mengikuti tab Komunitas Android)");
assert.match(komunitasPage, /loadStatistikKomunitas/, "statistik halaman komunitas berasal dari agregasi nyata");
assert.match(komunitasPage, /Komunitas Srikandi Buana/, "hero direktori mengikuti rujukan mockup");

const cards = read("../src/components/komunitas-cards.tsx");
assert.match(cards, /IkutiButton/, "tombol Ikuti/Mengikuti tersedia");
assert.match(cards, /toggleIkutiKategori/, "tombol ikuti terhubung ke aksi");
assert.match(cards, /Saya Ikuti/, "tab Saya Ikuti tersedia");
assert.match(cards, /ForumSukaForm/, "kartu feed memakai suka komunitas yang ada");
assert.ok(!/48\.5|12\.5K|48K/.test(cards), "tanpa angka dekoratif gaya mockup");

// --- 6. Forum diredesain (ruang percakapan tetap) -----------------------------
const forum = read("../src/app/forum/page.tsx");
assert.match(forum, /Forum Diskusi Srikandi Buana/, "hero forum mengikuti rujukan mockup");
assert.match(forum, /Semua Topik/, "tab Semua Topik ada");
assert.match(forum, /Saya Ikuti/, "tab Saya Ikuti ada");
assert.match(forum, /TopikPopulerRail/, "rail Topik Populer ada");
assert.match(cards, /Topik Populer/, "rail menampilkan judul Topik Populer");
assert.match(forum, /Ide Anda Berarti/, "panel promo forum ada");
assert.match(forum, /gambarKategori/, "kartu topik memakai media kategori");
const diskusiFilter = feed;
assert.match(diskusiFilter, /jenis <> 'status'/, "daftar forum menyaring kabar/status");

// --- 7. Media kategori nyata --------------------------------------------------
const media = read("../src/lib/komunitas-media.ts");
for (const slug of ["budidaya-tanaman", "pupuk-nutrisi", "hama-penyakit", "pascapanen-pemasaran", "pelatihan-kegiatan", "kabar-anggota"]) {
  assert.ok(media.includes(`"${slug}"`), `gambar kategori ${slug} dipetakan`);
}

// --- 8. Input forum = popup elemen CRUD global (2026-12-09) -------------------
const tulisForm = read("../src/components/forum-tulis-form.tsx");
assert.match(tulisForm, /export function ForumTulisPopup/, "popup tulis topik tersedia");
assert.match(tulisForm, /ModalForm/, "popup tulis memakai pola baku ModalForm");
assert.match(tulisForm, /buatTopik/, "popup tulis memakai API aksi yang sama");
const tulisPage = read("../src/app/forum/tulis/page.tsx");
assert.match(tulisPage, /redirect\("\/forum"\)/, "rute lama mengalihkan ke forum (input dipindah ke popup)");
assert.match(forum, /ForumTulisPopup/, "halaman forum memakai popup tulis topik");
assert.ok(!/href="\/forum\/tulis"/.test(forum), "tidak ada lagi tautan langsung ke halaman tulis");
const modalForm = read("../src/components/modal-form.tsx");
assert.match(modalForm, /renderTrigger/, "ModalForm mendukung pemicu kustom (bar komposer)");
assert.match(modalForm, /typeof children === "function"/, "ModalForm mendukung tutup-setelah-sukses");
const forumAksi = read("../src/components/forum-aksi.tsx");
assert.match(forumAksi, /ModalForm/, "sunting/lapor memakai pola baku ModalForm");
assert.match(forumAksi, /ConfirmButton/, "tarik/hapus memakai konfirmasi dialog global");

// --- 9. Lampiran kabar: tautan, foto, dokumen (2026-12-09) --------------------
const migrasiLampiran = read("../db/migrations/0075_community_kabar_attachments.sql");
assert.match(migrasiLampiran, /CREATE TABLE IF NOT EXISTS komunitas\.lampiran/, "tabel lampiran kabar ada");
const aksiKomunitas = read("../src/app/actions/komunitas.ts");
assert.match(aksiKomunitas, /INSERT INTO komunitas\.lampiran/, "buatKabar menyimpan lampiran");
assert.match(aksiKomunitas, /kabar_foto/);
assert.match(aksiKomunitas, /kabar_dokumen/);
assert.match(cards, /LampiranKabar/, "kartu feed menampilkan lampiran kabar");
assert.match(cards, /\/api\/files\//, "foto/dokumen dilayani layanan berkas organisasi");
assert.match(cards, /\/> Foto/, "komposer menyediakan lampiran foto");
assert.match(cards, /\/> Dokumen/, "komposer menyediakan lampiran dokumen");
assert.match(cards, /\/> Tautan/, "komposer menyediakan lampiran tautan");
assert.ok(!/menyusul pada tahap berikutnya/.test(cards), "catatan penundaan lampiran sudah dihapus");
const profilClient = read("../src/app/app/(area)/anggota/profil/profil-client.tsx");
assert.match(profilClient, /FeedCard/, "tab Postingan profil memakai kartu feed yang sama");
const appShell = read("../src/components/app-shell.tsx");
assert.match(appShell, /sm:pb-6 sm:pt-2\.5/, "konten desktop sejajar kartu anggota sidebar");

// --- 10. Swa-moderasi Pendiri + info pendaftaran modal (2026-12-09) ----------
const migrasiModerasi = read("../db/migrations/0076_moderator_self_override.sql");
assert.match(migrasiModerasi, /komunitas_topik_guard/, "guard topik memuat pengecualian pendiri");
assert.match(migrasiModerasi, /super_admin/, "pengecualian hanya untuk peran super_admin");
const aksiForum = read("../src/app/actions/forum.ts");
assert.match(aksiForum, /pendiri: identity\?\.roleKey === "super_admin"/, "aksi moderasi menandai Pendiri");
assert.match(aksiForum, /\$\{moderator\.pendiri \? "true" : "false"\}::boolean/, "swa-moderasi hanya untuk Pendiri");
const gabungForm = read("../src/components/gabung-form.tsx");
assert.match(gabungForm, /<Modal/, "info hasil pendaftaran tampil lewat modal");
assert.match(gabungForm, /Pendaftaran berhasil/, "judul info pendaftaran ada");

// --- 11. Konten milik sendiri + Daftar Anggota (2026-12-09) ------------------
assert.match(aksiForum, /export async function hapusTopik/, "penulis dapat menghapus topiknya sendiri");
assert.match(aksiForum, /export async function hapusBalasan/, "penulis dapat menghapus balasannya sendiri");
assert.match(aksiKomunitas, /export async function ubahKabar/, "penulis dapat menyunting kabarnya");
assert.match(aksiKomunitas, /export async function hapusKabar/, "penulis dapat menghapus kabarnya");
assert.match(aksiKomunitas, /export async function toggleIkutiPengguna/, "follow pengguna terpisah dari keanggotaan");
assert.match(cards, /KabarAksiPenulis/, "kartu feed memuat aksi sunting/hapus penulis");
const migrasiIkuti = read("../db/migrations/0077_user_follow.sql");
assert.match(migrasiIkuti, /komunitas\.ikuti_pengguna/, "tabel ikuti pengguna ada");
assert.match(migrasiIkuti, /pengikut_id <> diikuti_id/, "tidak dapat mengikuti diri sendiri");
const direktoriPage = read("../src/app/app/(launcher)/daftar-anggota/page.tsx");
assert.match(direktoriPage, /Anggota resmi/, "direktori memuat status anggota resmi");
assert.match(direktoriPage, /Peserta komunitas/, "direktori memuat status peserta komunitas");
assert.match(direktoriPage, /status keanggotaan/i, "alur status keanggotaan (aktivasi otomatis) terhubung");
const direktoriCards = read("../src/components/direktori-anggota-cards.tsx");
assert.ok(!/\.email\b|\.phone\b|item\s*\.\s*(email|phone|telepon)/i.test(direktoriCards), "direktori tidak menampilkan data pribadi");
const navConfig = read("../src/config/launcher-nav.ts");
assert.match(navConfig, /Daftar Anggota/, "Daftar Anggota ada di navigasi");

// --- 12. Susulan: favorit profil & laporan akun (2026-12-09) -----------------
assert.match(aksiKomunitas, /export async function toggleFavoritProfil/, "favorit profil tersedia");
assert.match(aksiKomunitas, /export async function laporkanAkun/, "laporkan akun tersedia");
assert.match(aksiKomunitas, /export async function tindakLaporanAkun/, "pengurus dapat menindak laporan akun");
const migrasiSosial = read("../db/migrations/0078_user_profile_social.sql");
assert.match(migrasiSosial, /komunitas\.favorit_profil/, "tabel favorit profil ada");
assert.match(migrasiSosial, /komunitas\.laporan_akun/, "tabel laporan akun ada");
assert.match(migrasiSosial, /CHECK \(pemilik_id <> target_id\)/, "favorit tidak untuk diri sendiri");
assert.match(migrasiSosial, /CHECK \(pelapor_id <> terlapor_id\)/, "laporan tidak untuk diri sendiri");
const laporanPage = read("../src/app/app/(area)/pengurus/laporan-akun/page.tsx");
assert.match(laporanPage, /Hanya pengurus/, "laporan akun = menu administratif berwenang");
const profilAksi = read("../src/components/profil-aksi-sosial.tsx");
assert.match(profilAksi, /Laporkan akun/, "tombol laporkan akun ada di profil publik");
assert.ok(!/\.email\b|\.phone\b/i.test(profilAksi), "profil aksi tidak menampilkan data pribadi");

console.log("✓ kontrak lapisan sosial komunitas (feed, direktori, ikuti, forum) terpenuhi");
