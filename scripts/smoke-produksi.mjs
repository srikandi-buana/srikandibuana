#!/usr/bin/env node
/**
 * smoke-produksi — pemeriksaan asap READ-ONLY (GET saja) terhadap lingkungan
 * produksi/preview. TIDAK mengubah produksi: tanpa POST/PUT/PATCH/DELETE, tanpa
 * tulis data, tanpa kredensial. Dipakai runbook `docs/operasi/RENCANA-DEPLOY-PRODUKSI.md`
 * (T2 sebelum promosi, T7 sesudah promosi).
 *
 * Pakai:
 *   npm run smoke:produksi -- --url https://<domain>
 *   PRODUKSI_URL=https://<domain> npm run smoke:produksi
 *   npm run smoke:produksi -- --url <url> --menyeluruh   (tambah cek GET publik lain)
 *   npm run smoke:produksi -- --url <url> --menyeluruh --json   (keluaran JSON untuk pemantauan)
 *
 * Exit 0 = semua lolos; exit 1 = ada gagal (daftar lengkap dicetak); exit 2 = tanpa target.
 */
const argIdx = (nama) => process.argv.indexOf(nama);
const argUrl = argIdx("--url") >= 0 ? process.argv[argIdx("--url") + 1] : null;
const BASE = (argUrl ?? process.env.PRODUKSI_URL ?? "").replace(/\/$/, "");
const MENYELURUH = argIdx("--menyeluruh") >= 0;
const JSON_OUT = argIdx("--json") >= 0;

if (!BASE) {
  console.error("smoke-produksi: butuh target. Pakai --url https://<domain> atau env PRODUKSI_URL.");
  process.exit(2);
}

const hasil = [];
const gagal = [];
const catat = (nama, lolos, detail) => {
  hasil.push({ nama, lolos, detail });
  if (!lolos) gagal.push(nama);
  if (!JSON_OUT) console.log(`${lolos ? "ok " : "GAGAL"} · ${nama}${detail ? ` — ${detail}` : ""}`);
};

async function ambil(pathname) {
  const mulai = Date.now();
  try {
    const res = await fetch(`${BASE}${pathname}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
      headers: { "user-agent": "smoke-produksi/1.0 (read-only)" },
    });
    return { res, ms: Date.now() - mulai, teks: await res.text().catch(() => "") };
  } catch (e) {
    return { res: null, ms: Date.now() - mulai, teks: String(e?.message ?? e) };
  }
}

if (!JSON_OUT) console.log(`smoke-produksi (READ-ONLY) → ${BASE}${MENYELURUH ? " [menyeluruh]" : ""}\n`);

// 1. Health probe DB (bentuk: "ok dbMs=… region=…")
{
  const { res, ms, teks } = await ambil("/api/healthz");
  catat("GET /api/healthz", res?.status === 200 && teks.startsWith("ok "), `status ${res?.status ?? "-"} ${teks.trim().slice(0, 60)} (${ms}ms)`);
}

// 2. Beranda dirender (bukan 500/blank)
{
  const { res, ms, teks } = await ambil("/");
  catat("GET /", res?.status === 200 && /<html/i.test(teks) && teks.length > 500, `status ${res?.status ?? "-"} html=${teks.length}b (${ms}ms)`);
}

// 3. Halaman masuk dirender
{
  const { res, ms, teks } = await ambil("/masuk");
  catat("GET /masuk", res?.status === 200 && /<html/i.test(teks), `status ${res?.status ?? "-"} html=${teks.length}b (${ms}ms)`);
}

// 4. API publik wilayah = JSON
{
  const { res, ms, teks } = await ambil("/api/wilayah?level=provinces");
  let jsonOk = false;
  try { const v = JSON.parse(teks); jsonOk = Array.isArray(v) || typeof v === "object"; } catch { /* gagal */ }
  catat("GET /api/wilayah?level=provinces", res?.status === 200 && jsonOk, `status ${res?.status ?? "-"} json=${jsonOk} (${ms}ms)`);
}

// 5+ (menyeluruh): cek GET publik lain — tetap read-only. Mencakup halaman yang
// harus tampil jujur walau input tak valid (bukan 500/blank).
if (MENYELURUH) {
  for (const [nama, path, uji] of [
    ["GET /gabung (atau pengalihan /masuk?mode=daftar)", "/gabung", (r, t) => r?.status === 200 && /<html/i.test(t)],
    ["GET /komunitas", "/komunitas", (r, t) => (r?.status === 200 || r?.status === 307) && t.length > 0],
    // /forum membutuhkan login → pengalihan ke /masuk adalah perilaku sah; yang
    // dicek: ada halaman HTML utuh, bukan 500/blank.
    ["GET /forum (atau pengalihan /masuk)", "/forum", (r, t) => r?.status === 200 && /<html/i.test(t)],
    // "Lupa sandi?" = sakelar klien pada /masuk (BUKAN rute /lupa-sandi — rute itu
    // tidak ada di implementasi; ditegaskan lewat bukti fetch nyata 2026-12-24).
    ["GET /masuk memuat affordance 'Lupa sandi?'", "/masuk", (r, t) => r?.status === 200 && /Lupa sandi/i.test(t)],
    // Token verifikasi surat tak valid (64 hex nol) = halaman jujur, BUKAN 500.
    ["GET /verifikasi-surat/<token-tak-valid>", "/verifikasi-surat/" + "0".repeat(64), (r, t) => (r?.status === 200 || r?.status === 404) && !/internal server error/i.test(t)],
    ["GET /api/public-site/banner", "/api/public-site/banner", (r) => r?.status === 200 || r?.status === 404],
    // Structured data (G6): beranda WAJIB memuat JSON-LD Organization.
    ["GET / memuat JSON-LD Organization", "/", (r, t) => r?.status === 200 && t.includes("application/ld+json") && t.includes('"Organization"')],
    // /produk: SEJAK 2026-12-09 (next.config.ts) listing dialihkan ke /app/produk
    // (area anggota) sehingga tamu berakhir di /masuk — perilaku SAH kini. Yang
    // tetap publik = detail /produk/[slug] + QR. Diterima jujur sebagai:
    // (a) 404 fitur mati, (b) 200 + BreadcrumbList (bila listing kembali publik),
    // (c) pengalihan ke /masuk (perilaku kini) — semuanya BUKAN 500.
    ["GET /produk (publik/detail-JSON-LD atau pengalihan /masuk)", "/produk", (r, t) =>
      r?.status === 404 ||
      (r?.status === 200 && t.includes("BreadcrumbList")) ||
      (r?.status === 200 && /Masuk ke akun|Selamat datang kembali/i.test(t) && !/internal server error/i.test(t))],
  ]) {
    const { res, ms, teks } = await ambil(path);
    catat(nama, uji(res, teks), `status ${res?.status ?? "-"} (${ms}ms)`);
  }
}

const ringkasan = {
  target: BASE,
  menyeluruh: MENYELURUH,
  waktu: new Date().toISOString(),
  lolos: hasil.length - gagal.length,
  total: hasil.length,
  gagal,
  hasil,
};
if (JSON_OUT) {
  console.log(JSON.stringify(ringkasan, null, 2));
} else {
  console.log(`\n${gagal.length === 0 ? "PASS" : "GAGAL"} · smoke-produksi (${hasil.length - gagal.length}/${hasil.length} lolos)`);
  if (gagal.length > 0) console.log("Gagal: " + gagal.join(", "));
}
if (gagal.length > 0) {
  if (process.env.GITHUB_ACTIONS === "true") {
    // Anotasi langkah — terbaca lewat api.github.com meski log tak terunduh.
    for (const nama of gagal) {
      const detail = hasil.find((h) => h.nama === nama)?.detail ?? "";
      console.log(`::error title=smoke-produksi::${nama}${detail ? ` — ${detail}` : ""}`);
    }
  }
  process.exit(1);
}
