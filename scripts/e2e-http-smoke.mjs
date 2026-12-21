#!/usr/bin/env node
/**
 * e2e-http-smoke — asap E2E HTTP/UI nyata (V10 §6.4-1) terhadap stack lokal
 * (scripts/e2e-stack.mjs): halaman dirender → pendaftaran → masuk (token) →
 * navigasi beranda/materi → penolakan jujur tanpa token. Semua lewat HTTP
 * terhadap aplikasi Next + PostgreSQL asli — bukan mock, bukan produksi.
 */
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const failures = [];
const results = [];
let token = "";
const email = `e2e-${Date.now()}@uji.invalid`;
const password = "kata-sandi-e2e-yang-panjang-123";

function ok(nama, syarat, detail = "") {
  results.push({ nama, syarat, detail });
  if (!syarat) failures.push(nama);
}

async function api(pathname, options = {}) {
  const res = await fetch(`${BASE}${pathname}`, options);
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { res, body };
}

// 1. UI: halaman dirender (bukan 500/blank)
{
  const res = await fetch(`${BASE}/`, { redirect: "follow" });
  const html = await res.text();
  ok("halaman publik dirender", res.status === 200 && html.length > 500 && /<html/i.test(html), `status ${res.status}, ${html.length} b`);
}
{
  let tampil = false;
  let status = 0;
  for (const path of ["/masuk", "/login", "/masuk-akun"]) {
    const res = await fetch(`${BASE}${path}`, { redirect: "follow" });
    if (res.status === 200) {
      const html = await res.text();
      status = res.status;
      if (/<form/i.test(html)) { tampil = true; break; }
    }
  }
  ok("halaman masuk dirender (form UI)", tampil, `status ${status}`);
}

// 2. Pendaftaran nyata lewat API publik
{
  const { res, body } = await api("/api/mobile/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Pengguna Uji E2E",
      email,
      interest: "komunitas",
      password,
      passwordConfirmation: password,
      acceptTerms: true,
    }),
  });
  ok("pendaftaran akun publik", res.status === 200 || res.status === 201, `status ${res.status} ${body?.pesan ?? ""}`);
}

// 3. Masuk → token perangkat
{
  const { res, body } = await api("/api/mobile/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  token = body?.token ?? "";
  ok("masuk → token perangkat", res.status === 200 && token.length > 20, `status ${res.status}`);
}

// 4. Navigasi terotentikasi (klik → respons)
for (const [nama, path] of [
  ["identitas sesi", "/api/mobile/session"],
  ["beranda", "/api/mobile/home"],
  ["materi (published-only)", "/api/mobile/materials"],
]) {
  const { res } = await api(path, { headers: { authorization: `Bearer ${token}` } });
  ok(`navigasi: ${nama}`, res.status === 200, `status ${res.status}`);
}

// 5. Penolakan jujur tanpa token
{
  const { res } = await api("/api/mobile/session");
  ok("tanpa token → 401 jujur", res.status === 401, `status ${res.status}`);
}

// 6. Kata sandi salah → 401 (bukan bocor)
{
  const { res } = await api("/api/mobile/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "kata-sandi-salah-total-999" }),
  });
  ok("kata sandi salah → 401", res.status === 401, `status ${res.status}`);
}

for (const r of results) {
  console.log(`${r.syarat ? "ok " : "GAGAL"} · ${r.nama}${r.detail ? ` (${r.detail})` : ""}`);
}
if (failures.length > 0) {
  console.error(`\ne2e-http-smoke: ${failures.length} dari ${results.length} pemeriksaan gagal`);
  process.exit(1);
}
console.log(`e2e-http-smoke: PASS — ${results.length} pemeriksaan HTTP/UI nyata terhadap ${BASE}`);
