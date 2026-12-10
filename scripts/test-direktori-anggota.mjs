// Regresi runtime direktori (2026-12-31): /app/daftar-anggota harus benar-benar
// memuat data dari basis data (kartu anggota, opsi filter) dan tetap merender
// untuk seluruh kombinasi parameter saringan — bukan sekadar "tidak error".
// Konteks: bug ORDER BY memakai alias output di dalam ekspresi (dilarang
// PostgreSQL) membuat loader melempar dan direktori selalu kosong.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startLocalDatabase, SESSION_TOKENS } from "./lib/local-app-db.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const appEnv = (dbUrl) => ({
  ...process.env,
  V9_DATABASE_URL: dbUrl,
  V9_HASH_PEPPER: "pepper-uji",
  APP_URL: "http://127.0.0.1:3211",
  MEMBER_ACTIVATION_ORIGIN: "http://127.0.0.1:3211",
  DOCUMENT_VERIFICATION_ORIGIN: "http://127.0.0.1:3211",
  GMAIL_USER: "uji@example.test",
  GMAIL_APP_PASSWORD: "sandi-aplikasi-uji",
  SMTP_PORT: "587",
  CRON_SECRET: "rahasia-uji",
  NEXT_TELEMETRY_DISABLED: "1",
});

const db = await startLocalDatabase();
let next;
try {
  console.log("next build (produksi)…");
  execFileSync("node", ["node_modules/next/dist/bin/next", "build"], {
    env: appEnv(db.url),
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
  });
  next = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", "3211"], {
    env: appEnv(db.url),
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const res = await fetch("http://127.0.0.1:3211/masuk", { redirect: "manual", signal: AbortSignal.timeout(3000) });
      if (res.status < 500) break;
    } catch { /* belum siap */ }
    if (i === 59) throw new Error("next start tidak siap");
  }

  const ambil = async (path) => {
    const res = await fetch(`http://127.0.0.1:3211${path}`, {
      redirect: "manual",
      headers: { cookie: `sb_v9_session=${SESSION_TOKENS.anggota}` },
      signal: AbortSignal.timeout(20000),
    });
    return { status: res.status, body: await res.text() };
  };

  // 1. Halaman utama memuat kartu dari basis data (bukan daftar kosong).
  const utama = await ambil("/app/daftar-anggota");
  assert.equal(utama.status, 200, "daftar-anggota dapat diakses sesi anggota");
  assert.ok(utama.body.includes("Filter Anggota"), "panel Filter Anggota tampil");
  assert.ok(utama.body.includes("Data Minat"), "panel Data Minat & Keterampilan tampil");
  assert.ok(/anggota ditemukan/.test(utama.body), "bilah alat dengan jumlah hasil tampil");
  assert.ok(utama.body.includes("/app/anggota/profil/"), "kartu direktori termuat dari basis data (tautan profil ada)");
  assert.ok(utama.body.includes("Wilayah:"), "kartu menampilkan wilayah");
  assert.ok(utama.body.includes("Semua wilayah"), "opsi wilayah (provinsi) termuat");

  // 2. Seluruh kombinasi parameter saringan tetap merender penuh.
  for (const qs of [
    "?tab=resmi",
    "?tab=pengurus&urutan=nama",
    "?tab=komunitas&tab=peserta&urutan=terbaru",
    "?wilayah=Jawa+Tengah",
    "?minat=budidaya+tanaman&minat=pemasaran",
    "?keterampilan=pembibitan&tampilan=list",
    "?q=uji&urutan=aktivitas&tampilan=list",
    "?urutan=relevansi&minat=x&keterampilan=y&wilayah=Z",
  ]) {
    const hasil = await ambil(`/app/daftar-anggota${qs}`);
    assert.equal(hasil.status, 200, `render ${qs}`);
    assert.ok(hasil.body.includes("Filter Anggota"), `panel utuh ${qs}`);
    assert.ok(/anggota ditemukan/.test(hasil.body), `bilah alat utuh ${qs}`);
  }

  // 3. Detail anggota — data benar-benar termuat (bukan gagal-silent kosong).
  const tautanProfil = utama.body.match(/\/app\/anggota\/profil\/[0-9a-f-]{36}/g) ?? [];
  assert.ok(tautanProfil.length > 0, "ada tautan profil anggota lain di direktori");
  const detail = await ambil(tautanProfil[0]);
  assert.equal(detail.status, 200, "halaman detail anggota dapat diakses");
  assert.ok(detail.body.includes("Total Detail Anggota"), "judul detail anggota tampil");
  assert.ok(!detail.body.includes("Profil tidak ditemukan"), "loader detail anggota tidak gagal-silent");
  assert.ok(detail.body.includes("Informasi Utama"), "kartu Informasi Utama tampil");
  assert.ok(detail.body.includes("Statistik Anggota"), "kartu Statistik Anggota tampil");
  assert.ok(detail.body.includes("Aktivitas Terbaru"), "kartu Aktivitas Terbaru tampil");
  assert.ok(detail.body.includes("Organisasi"), "kartu Organisasi tampil");
  assert.ok(detail.body.includes("Alamat"), "kartu Alamat tampil");
  assert.ok(detail.body.includes("Tentang"), "bagian Tentang tampil");
  assert.ok(detail.body.includes("Riwayat Aktivitas"), "tab Riwayat Aktivitas tampil");
  assert.ok(/hanya tampil untuk pemilik profil/.test(detail.body), "kontak anggota lain tergerbang (pesan privasi tampil)");
  for (const qs of ["?tab=keanggotaan", "?tab=pendidikan", "?tab=riwayat", "?tab=keterampilan", "?tab=komunitas"]) {
    const hasil = await ambil(`/app/anggota/profil/${tautanProfil[0].split("/").pop()}${qs}`);
    assert.equal(hasil.status, 200, `tab detail ${qs}`);
    assert.ok(!hasil.body.includes("Profil tidak ditemukan"), `tab detail utuh ${qs}`);
  }

  console.log("PASS test-direktori-anggota: kartu direktori + 8 kombinasi filter + detail anggota (7 tab, gerbang kontak) termuat dari basis data.");
} finally {
  next?.kill("SIGKILL");
  await db.stop();
}
