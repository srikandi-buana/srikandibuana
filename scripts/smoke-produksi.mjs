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
 *
 * Exit 0 = semua lolos; exit 1 = ada gagal (daftar lengkap dicetak).
 */
const argIdx = (nama) => process.argv.indexOf(nama);
const argUrl = argIdx("--url") >= 0 ? process.argv[argIdx("--url") + 1] : null;
const BASE = (argUrl ?? process.env.PRODUKSI_URL ?? "").replace(/\/$/, "");
const MENYELURUH = argIdx("--menyeluruh") >= 0;

if (!BASE) {
  console.error("smoke-produksi: butuh target. Pakai --url https://<domain> atau env PRODUKSI_URL.");
  process.exit(2);
}

const hasil = [];
const gagal = [];
const catat = (nama, lolos, detail) => {
  hasil.push({ nama, lolos, detail });
  if (!lolos) gagal.push(nama);
  console.log(`${lolos ? "ok " : "GAGAL"} · ${nama}${detail ? ` — ${detail}` : ""}`);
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

console.log(`smoke-produksi (READ-ONLY) → ${BASE}${MENYELURUH ? " [menyeluruh]" : ""}\n`);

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

// 5+ (menyeluruh): cek GET publik lain — tetap read-only.
if (MENYELURUH) {
  for (const [nama, path, uji] of [
    ["GET /gabung", "/gabung", (r, t) => r?.status === 200 && /<html/i.test(t)],
    ["GET /komunitas", "/komunitas", (r, t) => (r?.status === 200 || r?.status === 307) && t.length > 0],
    ["GET /api/public-site/banner", "/api/public-site/banner", (r) => r?.status === 200 || r?.status === 404],
  ]) {
    const { res, ms, teks } = await ambil(path);
    catat(nama, uji(res, teks), `status ${res?.status ?? "-"} (${ms}ms)`);
  }
}

console.log(`\n${gagal.length === 0 ? "PASS" : "GAGAL"} · smoke-produksi (${hasil.length - gagal.length}/${hasil.length} lolos)`);
if (gagal.length > 0) {
  console.log("Gagal: " + gagal.join(", "));
  process.exit(1);
}
