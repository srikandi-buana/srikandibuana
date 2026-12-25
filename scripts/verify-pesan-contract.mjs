/**
 * Verifikasi kontrak sistem Chat/Pesan V9.2 (runbook-coding/assert-based).
 * Fokus: kelengkapan API & komponen, keamanan wajib (peserta-saja, anti-IDOR,
 * blokir server, rate limit, edit/tarik berbatas), data tidak palsu
 * (badge dari data, tanpa status online palsu, tanpa polling agresif),
 * dan batasan sadar (tanpa WebSocket sendiri, tanpa fitur tempelan).
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = p => (p.startsWith('..') ? p : `../${p}`);
const read = path => readFileSync(new URL(root(path), import.meta.url), 'utf8');
const ada = path => existsSync(new URL(root(path), import.meta.url));

try {
  /* ===== Skema (migrasi 0079) ===== */
  const migrasi = read('../db/migrations/0079_pesan_chat_messaging.sql');
  for (const tabel of ['percakapan', 'peserta', 'pesan', 'pembaca', 'lampiran', 'permintaan', 'preferensi', 'blokir', 'sembunyi', 'email_ringkasan']) {
    assert.ok(new RegExp(`CREATE TABLE pesan\\.${tabel} \\(`, 'i').test(migrasi), `Tabel pesan.${tabel} wajib ada`);
  }
  assert.match(migrasi, /GRANT SELECT, INSERT, UPDATE, DELETE ON/, 'GRANT schema pesan wajib');
  assert.match(migrasi, /pesan\.sembunyi,\s*pesan\.email_ringkasan\s*TO v9_app/, 'GRANT wajib mencakup seluruh tabel pesan');
  assert.match(migrasi, /v9\.schema_migrations/, 'Catatan migrasi wajib');
  assert.match(migrasi, /kunci_unik/, 'Kunci anti-duplikat DM wajib');
  assert.match(migrasi, /jenis = 'pribadi'/, 'Indeks unik DM harus parsial (pribadi saja)');

  /* ===== Route API lengkap ===== */
  const route = {
    'src/app/api/pesan/route.ts': /export async function (GET|POST)/,
    'src/app/api/pesan/unread/route.ts': /export async function GET/,
    'src/app/api/pesan/preferensi/route.ts': /export async function (GET|PUT)/,
    'src/app/api/pesan/permintaan/route.ts': /export async function GET/,
    'src/app/api/pesan/blokir/route.ts': /export async function GET/,
    'src/app/api/pesan/[id]/route.ts': /export async function (GET|PATCH|DELETE)/,
    'src/app/api/pesan/[id]/kirim/route.ts': /export async function POST/,
    'src/app/api/pesan/[id]/baca/route.ts': /export async function POST/,
    'src/app/api/pesan/[id]/status/route.ts': /export async function GET/,
    'src/app/api/pesan/[id]/anggota/route.ts': /export async function (POST|DELETE)/,
    'src/app/api/pesan/[id]/pesan/[pesanId]/route.ts': /export async function (PATCH|DELETE)/,
    'src/app/api/pesan/direktori/route.ts': /export async function GET/,
    'src/app/api/pesan/komunitas/route.ts': /export async function POST/,
    'src/app/api/pesan/stream/route.ts': /text\/event-stream/,
    'src/app/api/pesan/push/subscribe/route.ts': /export async function (POST|DELETE)/,
    'src/app/api/pesan/push/vapid/route.ts': /export async function GET/,
    'src/app/api/pesan/[id]/pin/route.ts': /export async function (GET|POST|DELETE)/,
    'src/app/api/pesan/[id]/arsip/route.ts': /export async function (POST|DELETE)/,
    'src/app/api/pesan/[id]/pesan/[pesanId]/reaksi/route.ts': /export async function POST/,
    'src/app/api/pesan/[id]/pesan/[pesanId]/teruskan/route.ts': /export async function POST/,
  };
  for (const [path, pola] of Object.entries(route)) {
    assert.ok(ada(path), `Route ${path} wajib ada`);
    assert.match(read(path), pola, `Route ${path} wajib mengekspor handler yang benar`);
    assert.match(read(path), /jagaApi/, `Route ${path} wajib lewat jagaApi (sesi+organisasi)`);
  }

  /* ===== Sapu bersih (kebersihan data pengguna) ===== */
  assert.ok(ada('src/app/api/pesan/sapu/route.ts'), 'Rute sapu bersih akun wajib');
  assert.ok(ada('src/app/api/pesan/[id]/bersihkan/route.ts'), 'Rute kosongkan riwayat wajib');
  assert.match(read('src/lib/pesan.ts'), /v9\.messages_hidden/, 'Kotak masuk wajib menyaring pesan tersembunyi melalui skema v9 kanonik');
  assert.match(read('src/components/pesan/pesan-workspace.tsx'), /Hapus percakapan|Kosongkan riwayat saya/, 'Menu sapu bersih wajib tampil di chat');
  assert.match(read('src/components/pesan/pengaturan-pesan-client.tsx'), /Sapu bersih sekarang/, 'Tombol sapu bersih wajib di Pengaturan Pesan');

  /* ===== Asisten Srikandi Buana (lokal — tanpa API berbayar) ===== */
  assert.ok(ada('src/lib/asisten-srikandi.ts'), 'Mesin asisten wajib');
  const asisten = read('src/lib/asisten-srikandi.ts');
  assert.ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(asisten), 'Mesin asisten WAJIB lokal tanpa panggilan jaringan/API berbayar');
  assert.match(asisten, /sapaanPertama/, 'Sapaan otomatis pengguna baru wajib');
  assert.match(asisten, /jawabAsisten/, 'Fungsi jawab wajib');
  assert.match(read('src/lib/pesan-kirim.ts'), /jawabAsisten/, 'kirimPesan wajib memanggil mesin asisten');
  assert.match(read('src/lib/pesan.ts'), /pastikanPercakapanAsisten/, 'Provisi percakapan asisten wajib');
  assert.match(read('src/app/api/pesan/route.ts'), /pastikanPercakapanAsisten/, 'GET /api/pesan wajib memanggil provisi asisten');
  assert.ok(ada('db/migrations/0081_asisten_srikandi_buana.sql'), 'Migrasi akun asisten wajib');

  /* ===== Aturan runtime (akar bug end-to-end) ===== */
  const semuaSumberChat = [
    "src/lib/pesan.ts", "src/lib/pesan-kirim.ts", "src/lib/pesan-email.ts", "src/lib/pesan-push.ts",
    ...Object.keys(route).map((p) => p),
  ].map(read).join("\n");
  assert.ok(!/\$\{[^}]*\?\s*sql`/g.test(semuaSumberChat), "Fragmen sql bersarang DILARANG (tidak didukung runner db — pakai ekspresi inline)");
  assert.match(read('src/lib/pesan-kirim.ts'), /EMOJI_BOLEH/, 'Reaksi emoji wajib dibatasi daftar');
  assert.match(read('src/lib/pesan-kirim.ts'), /teruskan_dari_nama/, 'Penerusan wajib menyimpan jejak sumber');
  assert.match(read('src/lib/pesan-kirim.ts'), /v9\.community_members/, 'Grup komunitas wajib terikat keanggotaan komunitas melalui skema v9 kanonik');
  assert.match(read('src/lib/pesan-kirim.ts'), /if \(!anggota\[0\]\)/, 'Guard keanggotaan komunitas wajib tetap ditegakkan');
  assert.ok(ada('public/sw.js'), 'Service worker Web Push wajib');
  assert.match(read('src/lib/pesan-push.ts'), /setVapidDetails/, 'Push wajib memakai VAPID');

  /* ===== Keamanan wajib ===== */
  const kirim = read('src/lib/pesan-kirim.ts');
  assert.match(kirim, /adaBlokir/, 'Kirim pesan wajib memeriksa blokir di server');
  assert.match(kirim, /izinPermintaanPesan/, 'Kirim pesan wajib mengikuti preferensi izin permintaan');
  assert.match(kirim, /batasKirim|rate.?limit|19|rateLimit|Batas/i, 'Rate limit pengiriman wajib ada');
  assert.match(kirim, /sanitizeKonten/, 'Sanitasi konten wajib');
  assert.match(kirim, /u0000/, 'Sanitasi wajib menahan karakter kontrol');
  assert.match(kirim, /MAX_FILE_BYTES/, 'Batas ukuran lampiran wajib');
  assert.match(kirim, /status = 'revoked'/, 'Lampiran parsial wajib dicabut saat penyimpanan gagal');
  assert.match(kirim, /Lampiran gagal disimpan/, 'Kegagalan file wajib ditampilkan sebagai kegagalan kirim');
  assert.doesNotMatch(kirim, /lampiran gagal dilewati/, 'Unggahan gagal tidak boleh dilaporkan sukses sebagai pesan tanpa file');
  assert.match(read('src/lib/cloudinary-files.ts'), /MAX_FILE_BYTES = 3 \* 1024 \* 1024/, 'Batas lampiran 3 MB mengikuti standar');

  const routePesan = read('src/app/api/pesan/[id]/pesan/[pesanId]/route.ts');
  assert.match(routePesan, /BATAS_EDIT_MS/, 'Edit pesan wajib berbatas waktu');
  assert.match(routePesan, /BATAS_TARIK_MS/, 'Tarik pesan wajib berbatas waktu');
  const batasEdit = routePesan.match(/BATAS_EDIT_MS = (\d+)/);
  const batasTarik = routePesan.match(/BATAS_TARIK_MS = (\d+)/);
  assert.ok(batasEdit && Number(batasEdit[1]) <= 15 * 60_000, 'Batas edit maksimal 15 menit');
  assert.ok(batasTarik && Number(batasTarik[1]) <= 24 * 3_600_000, 'Batas tarik maksimal 24 jam');

  const libPesan = read('src/lib/pesan.ts');
  assert.match(libPesan, /apakahPeserta/, 'Pemeriksaan peserta wajib');
  assert.match(libPesan, /v9\.messages_hidden/, 'Hapus-untuk-diriku wajib difilter di pembacaan melalui skema v9 kanonik');
  const baca = read('src/app/api/pesan/[id]/baca/route.ts');
  assert.match(baca, /tandaBaca/, 'Read receipt wajib mengikuti preferensi tanda baca');
  const status = read('src/app/api/pesan/[id]/status/route.ts');
  assert.match(status, /tampilkanStatusOnline|tampilkanTerakhirDilihat|indikatorMengetik/, 'Status kehadiran wajib mengikuti preferensi privasi');

  /* ===== Data nyata, bukan tempelan ===== */
  const workspace = read('src/components/pesan/pesan-workspace.tsx');
  assert.match(workspace, /fetch\(`\/api\/pesan/, 'Percakapan wajib dimuat dari API (bukan statis)');
  assert.match(workspace, /Enter/, 'Komposer wajib Enter kirim');
  assert.match(workspace, /Shift/i, 'Komposer wajib Shift+Enter baris baru');
  assert.match(workspace, /Gagal|coba lagi|Coba lagi/i, 'Kegagalan kirim wajib punya jalur retry');
  assert.match(workspace, /notifikasi-suara|mainkanChime|suaraNotifikasi/, 'Suara notifikasi wajib terhubung preferensi');
  for (const dilarang of ['dummy', 'mockup', 'contoh chat', 'lorem ipsum', 'John Doe']) {
    assert.ok(!new RegExp(dilarang, 'i').test(workspace), `Data tempelan dilarang di workspace (${dilarang})`);
  }
  const appShell = read('src/components/app-shell.tsx');
  assert.match(appShell, /\/api\/pesan\/unread/, 'Badge pesan topbar wajib dari data aktual');
  assert.match(appShell, /MessageCircle/, 'Ikon pesan di topbar wajib');

  /* ===== Polling wajar (fallback, bukan real-time palsu) ===== */
  assert.match(workspace, /4000|20000/, 'Interval polling adaptif (4 dtk aktif / 20 dtk inbox)');
  assert.ok(!/setInterval\([^,]+,\s*[0-3]?\d{1,3}\s*\)/.test(workspace), 'Polling < 1 detik dilarang (agresif)');
  const semuaChat = [workspace, appShell, ...Object.keys(route).map(read)].join('\n');
  assert.ok(!/new WebSocket|socket\.io|pusher|ably|supabase\.channel/i.test(semuaChat), 'Jangan klaim/bangun WebSocket sendiri');
  assert.ok(!/dangerouslySetInnerHTML/i.test(semuaChat + kirim), 'HTML mentah dilarang (proteksi XSS)');
  assert.match(read('src/lib/pesan-email.ts'), /escapeEmailHtml/, 'Email wajib escape HTML');

  /* ===== Integrasi ===== */
  const nav = read('src/config/launcher-nav.ts');
  assert.match(nav, /label: "Pesan"/, 'Nav grup Sosial & Komunitas wajib memuat Pesan');
  assert.match(nav, /\/app\/pesan/, 'Tautan nav Pesan wajib');
  assert.ok(ada('src/app/app/(launcher)/pesan/page.tsx'), 'Halaman /app/pesan wajib');
  assert.ok(ada('src/app/app/(launcher)/pesan/[id]/page.tsx'), 'Halaman /app/pesan/[id] wajib');
  const profil = read('src/app/app/(area)/anggota/profil/[personId]/page.tsx');
  assert.match(profil, /\/app\/pesan\?kepada=/, 'Tombol Kirim Pesan di profil anggota wajib');
  const kartu = read('src/components/direktori-anggota-cards.tsx');
  assert.match(kartu, /\/app\/pesan\?kepada=/, 'Aksi Kirim Pesan di direktori wajib');
  const filesRoute = read('src/app/api/files/[id]/route.ts');
  assert.match(filesRoute, /chat_foto_grup/, 'Otorisasi lampiran chat wajib di unduhan');
  assert.match(filesRoute, /getIdentityFromBearer\(bearer/, 'Penerima mobile harus dapat mengunduh berkas dengan sesi bearer');
  const pengaturan = read('src/app/app/(launcher)/pengaturan/page.tsx');
  assert.match(pengaturan, /PengaturanPesan/, 'Pengaturan chat nyata wajib di /app/pengaturan');
  assert.ok(ada('src/components/pesan/pengaturan-pesan-client.tsx'), 'Komponen preferensi chat wajib');
  const notif = read('src/app/app/(launcher)/notifikasi/notifikasi-client.tsx');
  assert.match(notif, /pesanNotifikasi/, 'Notifikasi pesan wajib di /app/notifikasi');
  assert.ok(ada('src/lib/pesan-email.ts'), 'Email digest pesan wajib');
  assert.match(read('src/app/api/cron/activity-email/route.ts'), /prosesEmailRingkasan/, 'Cron wajib memproses ringkasan pesan (batching)');

  /* ===== Komponen UI wajib (semantik nyata di workspace) ===== */
  assert.match(workspace, /mengetik/i, 'Indikator mengetik wajib');
  assert.match(workspace, /lampiran/i, 'Komponen lampiran wajib');
  assert.match(workspace, /Permintaan pesan/i, 'Kartu permintaan pesan wajib');
  assert.match(workspace, /Belum ada percakapan/i, 'Empty state wajib');
  assert.match(workspace, /kirimGagal/, 'Status gagal kirim wajib');
  assert.match(workspace, /Dibaca|dibaca/i, 'Read receipt wajib');
  assert.match(workspace, /PercakapanRingkas/, 'Daftar percakapan wajib');
  assert.match(workspace, /EventSource/, 'Klien SSE (koneksi persisten) wajib');
  assert.match(workspace, /RekamSuara/, 'Perekam voice note wajib');
  assert.match(workspace, /PemainSuara/, 'Pemain voice note wajib');
  assert.match(workspace, /DialogTeruskan/, 'Dialog teruskan wajib');
  assert.match(workspace, /BarisReaksi/, 'Baris reaksi wajib');

  console.log('✓ verify-pesan-contract: SEMUA BERHASIL');
} catch (error) {
  console.error('✗ verify-pesan-contract:', error.message);
  process.exit(1);
}
