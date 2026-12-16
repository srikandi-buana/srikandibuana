/**
 * E2E nyata sistem Chat/Pesan — aplikasi Next.js berjalan penuh melalui
 * harness PGlite (scripts/lib/local-app-db.mjs) dengan sesi cookie asli
 * (`sb_v9_session`), dua akun berbeda, dan seluruh rantai: API → basis data
 * → API → UI data. Tidak ada bagian yang disimulasikan kecuali push eksternal.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startLocalDatabase } from "./lib/local-app-db.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3222;
const BASE = `http://127.0.0.1:${PORT}`;

const appEnv = (dbUrl) => ({
  ...process.env,
  NODE_ENV: "production",
  V9_DATABASE_URL: dbUrl,
  APP_URL: BASE,
  CRON_SECRET: "rahasia-uji-cron-secret-000000000000000",
});

function cookie(token) {
  return { cookie: `sb_v9_session=${token}` };
}

async function api(token, path, opsi = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opsi,
    headers: { origin: BASE, ...cookie(token), ...(opsi.headers ?? {}) },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, data };
}

let rig;
let next;
let gagal = (pesan) => {
  throw new Error(pesan);
};

try {
  console.log("• menyiapkan basis data harness (semua migrasi + seed)…");
  rig = await startLocalDatabase();

  const akun = {};
  for (const row of (await rig.db.query("SELECT id::text AS id, email FROM v9.user_accounts")).rows) {
    akun[row.email] = row.id;
  }
  const emails = Object.keys(akun).sort();
  assert.ok(emails.length >= 2, "Harness minimal dua akun");
  const adminId = akun[emails.find((e) => e.includes("admin")) ?? emails[0]];
  const anggotaId = akun[emails.find((e) => !e.includes("admin")) ?? emails[1]];
  assert.ok(adminId && anggotaId && adminId !== anggotaId, "Dua akun berbeda tersedia");

  const { cookies } = rig;
  const tokAdmin = cookies.admin;
  const tokAnggota = cookies.anggota;

  if (!existsSync(join(root, ".next")) || !process.env.E2E_SKIP_BUILD) {
    console.log("• membangun aplikasi…");
    execFileSync("node", ["node_modules/next/dist/bin/next", "build"], {
      env: appEnv(rig.url),
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
    });
  }
  console.log("• menjalankan server aplikasi…");
  next = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: appEnv(rig.url),
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 60; i++) {
    try {
      const cek = await fetch(`${BASE}/masuk`, { redirect: "manual", signal: AbortSignal.timeout(1500) });
      if (cek.status < 500) break;
    } catch {
      /* belum siap */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  console.log("• alur DM end-to-end…");
  const kotakAwal = await api(tokAdmin, "/api/pesan");
  assert.equal(kotakAwal.status, 200, "GET /api/pesan 200");
  assert.equal(kotakAwal.data.ok, true, "API merespons ok");

  const direktori = await api(tokAdmin, "/api/pesan/direktori?q=");
  assert.equal(direktori.status, 200, "Direktori 200");
  assert.ok(direktori.data.anggota.some((a) => a.userId === anggotaId), "Anggota muncul di direktori");

  const buat = await api(tokAdmin, "/api/pesan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kepada: anggotaId }),
  });
  assert.equal(buat.status, 200, "Buat DM 200");
  const dmId = buat.data.percakapanId;
  assert.ok(dmId, "DM punya id");
  const buatLagi = await api(tokAdmin, "/api/pesan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kepada: anggotaId }),
  });
  assert.equal(buatLagi.data.percakapanId, dmId, "DM anti-duplikat (id sama)");

  const form = new FormData();
  form.append("isi", "Halo dari uji end-to-end");
  const kirim = await api(tokAdmin, `/api/pesan/${dmId}/kirim`, { method: "POST", body: form });
  assert.equal(kirim.status, 200, "Kirim pesan 200");
  const pesanId = kirim.data.pesanId;
  assert.ok(pesanId, "Pesan tersimpan");

  const riwayatPenerima = await api(tokAnggota, `/api/pesan/${dmId}`);
  assert.equal(riwayatPenerima.status, 200, "Penerima membuka riwayat 200");
  assert.ok(
    riwayatPenerima.data.pesan.some((p) => p.isi === "Halo dari uji end-to-end"),
    "Pesan DITERIMA end-to-end oleh lawan",
  );
  const itemPesan = riwayatPenerima.data.pesan.find((p) => p.id === pesanId);
  assert.equal(itemPesan.reaksi.length, 0, "Reaksi kosong di awal");

  console.log("• lampiran PDF dari unggah sampai unduh bearer penerima…");
  const lampiranForm = new FormData();
  lampiranForm.append("isi", "Dokumen uji untuk penerima");
  lampiranForm.append("lampiran", new File([Buffer.from("%PDF-1.4\nfixture\n%%EOF")], "dokumen-uji.pdf", { type: "application/pdf" }));
  const kirimLampiran = await api(tokAdmin, `/api/pesan/${dmId}/kirim`, { method: "POST", body: lampiranForm });
  assert.equal(kirimLampiran.status, 200, "Pesan dengan lampiran tersimpan 200");
  const riwayatLampiran = await api(tokAnggota, `/api/pesan/${dmId}`);
  const pesanLampiran = riwayatLampiran.data.pesan.find((item) => item.id === kirimLampiran.data.pesanId);
  assert.equal(pesanLampiran.lampiran.length, 1, "Lampiran tampil untuk penerima");
  const assetState = await rig.db.query("SELECT status, category, organization_id FROM v9.file_assets WHERE id = $1", [pesanLampiran.lampiran[0].id]);
  assert.equal(assetState.rows[0]?.status, "active", "File asset tersimpan aktif di layanan berkas");
  assert.equal(assetState.rows[0]?.category, "chat", "Asset dicatat sebagai lampiran chat");
  const linkState = await rig.db.query("SELECT count(*)::int AS n FROM pesan.lampiran WHERE asset_id = $1", [pesanLampiran.lampiran[0].id]);
  assert.equal(linkState.rows[0]?.n, 1, "Asset terhubung ke pesan");
  const nativeSession = await fetch(`${BASE}/api/mobile/session`, {
    headers: { authorization: `Bearer ${tokAnggota}` },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(nativeSession.status, 200, `Bearer session resolves for recipient: ${await nativeSession.text()}`);
  const unduhDenganCookie = await fetch(`${BASE}${pesanLampiran.lampiran[0].url}`, {
    headers: { ...cookie(tokAnggota) },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(unduhDenganCookie.status, 200, `Penerima dapat mengunduh dengan sesi web: ${await unduhDenganCookie.text()}`);
  const unduhLampiran = await fetch(`${BASE}${pesanLampiran.lampiran[0].url}`, {
    headers: { authorization: `Bearer ${tokAnggota}` },
    signal: AbortSignal.timeout(15000),
  });
  const hasilUnduh = await unduhLampiran.text();
  assert.equal(unduhLampiran.status, 200, `Penerima dapat mengunduh berkas dengan bearer token mobile: ${hasilUnduh}`);
  assert.match(hasilUnduh, /^%PDF-1\.4/, "Isi berkas terunduh utuh");
  const unduhOrangLuar = await fetch(`${BASE}${pesanLampiran.lampiran[0].url}`, {
    headers: { authorization: `Bearer ${cookies.sekretaris}` },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(unduhOrangLuar.status, 404, "Bukan peserta percakapan tidak dapat mengunduh lampiran");

  console.log("• kegagalan penyimpanan file tidak mengirim pesan palsu…");
  const gagalForm = new FormData();
  gagalForm.append("isi", "Isi ini tidak boleh terkirim tanpa berkas");
  gagalForm.append("lampiran", new File([Buffer.from("%PDF-1.4\nfixture\n%%EOF")], "kegagalan-uji.pdf", { type: "application/pdf" }));
  await rig.db.query("ALTER TABLE v9.file_blobs RENAME TO file_blobs_unavailable_test");
  try {
    const gagalLampiran = await api(tokAdmin, `/api/pesan/${dmId}/kirim`, { method: "POST", body: gagalForm });
    assert.equal(gagalLampiran.status, 503, "Penyimpanan file gagal dikembalikan sebagai 503");
    assert.equal(gagalLampiran.data.kode, "lampiran", "Kegagalan memiliki kode lampiran yang dapat ditangani UI");
    const riwayatGagal = await api(tokAnggota, `/api/pesan/${dmId}`);
    assert.ok(!riwayatGagal.data.pesan.some((item) => item.isi === "Isi ini tidak boleh terkirim tanpa berkas"), "Pesan tanpa lampiran yang gagal tidak terlihat oleh penerima");
    const fileGagal = await rig.db.query("SELECT status FROM v9.file_assets WHERE file_name = 'kegagalan-uji.pdf' ORDER BY created_at DESC LIMIT 1");
    assert.equal(fileGagal.rows[0]?.status, "revoked", "Aset parsial dicabut saat storage gagal");
  } finally {
    await rig.db.query("ALTER TABLE v9.file_blobs_unavailable_test RENAME TO file_blobs");
  }

  console.log("• reaksi, sematan, teruskan…");
  const reaksi = await api(tokAnggota, `/api/pesan/${dmId}/pesan/${pesanId}/reaksi`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ emoji: "👍" }),
  });
  assert.equal(reaksi.status, 200, "Reaksi 200");
  const riwayat2 = await api(tokAdmin, `/api/pesan/${dmId}`);
  const dgnReaksi = riwayat2.data.pesan.find((p) => p.id === pesanId);
  assert.equal(dgnReaksi.reaksi[0]?.emoji, "👍", "Reaksi tampil untuk lawan");
  assert.equal(dgnReaksi.reaksi[0]?.jumlah, 1, "Jumlah reaksi akurat");

  const pin = await api(tokAdmin, `/api/pesan/${dmId}/pin`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pesanId }),
  });
  assert.equal(pin.status, 200, "Sematkan 200");
  const pinGet = await api(tokAnggota, `/api/pesan/${dmId}/pin`);
  assert.equal(pinGet.data.pinned.pesanId, pesanId, "Sematan terlihat lawan");

  const grup = await api(tokAdmin, "/api/pesan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ judul: "Grup Uji E2E", anggota: [anggotaId] }),
  });
  const grupId = grup.data.percakapanId;
  const teruskan = await api(tokAdmin, `/api/pesan/${dmId}/pesan/${pesanId}/teruskan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kePercakapanId: grupId }),
  });
  assert.equal(teruskan.status, 200, "Teruskan 200");
  const riwayatGrup = await api(tokAnggota, `/api/pesan/${grupId}`);
  const hasilTerusan = riwayatGrup.data.pesan.find((p) => p.id === teruskan.data.pesanId);
  assert.ok(hasilTerusan, "Hasil terusan tiba di grup");
  assert.equal(hasilTerusan.teruskanDari, dgnReaksi.pengirimNama, "Jejak sumber (teruskan_dari_nama) = pengirim asli");

  console.log("• arsip, suara, preferensi, komunitas…");
  const arsip = await api(tokAdmin, `/api/pesan/${dmId}/arsip`, { method: "POST" });
  assert.equal(arsip.status, 200, "Arsipkan 200");
  const arsipList = await api(tokAdmin, "/api/pesan?arsip=1");
  const dmArsip = arsipList.data.percakapan.find((p) => p.id === dmId);
  assert.equal(dmArsip.arsip, true, "Status arsip tersimpan");
  const batalArsip = await api(tokAdmin, `/api/pesan/${dmId}/arsip`, { method: "DELETE" });
  assert.equal(batalArsip.status, 200, "Batal arsip 200");

  const suara = new FormData();
  suara.append("isi", "");
  suara.append("lampiran", new File([Buffer.from([1, 2, 3, 4])], "suara.webm", { type: "audio/webm" }));
  const kirimSuara = await api(tokAnggota, `/api/pesan/${dmId}/kirim`, { method: "POST", body: suara });
  assert.equal(kirimSuara.status, 200, "Kirim voice note 200");
  const riwayatSuara = await api(tokAdmin, `/api/pesan/${dmId}`);
  const itemSuara = riwayatSuara.data.pesan.find((p) => p.id === kirimSuara.data.pesanId);
  assert.equal(itemSuara.jenis, "suara", "Pesan suara tersimpan dengan jenis benar");
  assert.equal(itemSuara.lampiran.length, 1, "Voice note punya lampiran audio");

  const pref = await api(tokAnggota, "/api/pesan/preferensi", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tandaBaca: false, notifikasiPush: true }),
  });
  assert.equal(pref.status, 200, "Preferensi 200");
  assert.equal(pref.data.preferensi.tandaBaca, false, "Preferensi tersimpan efektif");

  // Komunitas — bukan anggota ditolak; anggota dapat membuka grup (lazy).
  await rig.db.query("INSERT INTO komunitas.anggota_komunitas (user_id, peran) VALUES ($1, 'anggota')", [adminId]);
  const komunitasAdmin = await api(tokAdmin, "/api/pesan/komunitas", { method: "POST" });
  assert.equal(komunitasAdmin.status, 200, "Anggota komunitas membuka grup 200");
  const komunitasAsing = await api(tokAnggota, "/api/pesan/komunitas", { method: "POST" });
  assert.equal(komunitasAsing.status, 403, "Bukan anggota komunitas DITOLAK (otorisasi nyata)");
  const kId = komunitasAdmin.data.percakapanId;
  const kirimKomunitas = await api(tokAdmin, `/api/pesan/${kId}/kirim`, {
    method: "POST",
    body: (() => { const f = new FormData(); f.append("isi", "Salam komunitas"); return f; })(),
  });
  assert.equal(kirimKomunitas.status, 200, "Kirim ke grup komunitas 200");

  console.log("• langganan push + SSE (koneksi persisten)…");
  const langganan = await api(tokAnggota, "/api/pesan/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      langganan: {
        endpoint: "https://fcm.googleapis.com/fcm/send/uji-e2e-endpoint",
        keys: { p256dh: "kunci-p256dh-uji", auth: "kunci-auth-uji" },
      },
    }),
  });
  assert.equal(langganan.status, 200, "Langganan push tersimpan");
  const vapid = await api(tokAnggota, "/api/pesan/push/vapid");
  assert.equal(vapid.status, 200, "Endpoint VAPID menjawab");
  assert.equal(typeof vapid.data.tersedia, "boolean", "Status VAPID jujur (boolean)");

  // SSE: klien terhubung, admin mengirim, peristiwa `pesan` tiba.
  const controller = new AbortController();
  const sseRes = await fetch(`${BASE}/api/pesan/stream?percakapan=${dmId}`, {
    headers: cookie(tokAnggota),
    signal: controller.signal,
  });
  assert.equal(sseRes.status, 200, "Stream SSE 200");
  assert.match(sseRes.headers.get("content-type") ?? "", /text\/event-stream/, "Konten SSE benar");
  const pembaca = sseRes.body.getReader();
  let buffer = "";
  const kirimDiTengah = setTimeout(() => {
    void api(tokAdmin, `/api/pesan/${dmId}/kirim`, {
      method: "POST",
      body: (() => { const f = new FormData(); f.append("isi", "Pesan masuk via SSE"); return f; })(),
    });
  }, 1200);
  const batas = Date.now() + 12000;
  let dapatPesanSse = false;
  while (Date.now() < batas && !dapatPesanSse) {
    const { value, done } = await pembaca.read().catch(() => ({ done: true }));
    if (done) break;
    buffer += new TextDecoder().decode(value);
    if (buffer.includes("event: pesan") && buffer.includes("Pesan masuk via SSE")) dapatPesanSse = true;
    if (buffer.includes("event: sambung") && buffer.length > 64 && Math.random() < 0) break;
  }
  clearTimeout(kirimDiTengah);
  // Baca satu blok lagi (heartbeat ~2,5 dtk) sebelum menutup.
  if (!buffer.includes("event: heartbeat") && !buffer.includes("event: hadir")) {
    const blok = await Promise.race([
      pembaca.read().catch(() => ({ done: true, value: undefined })),
      new Promise((r) => setTimeout(() => r({ done: true, value: undefined }), 4000)),
    ]);
    if (blok && !blok.done && blok.value) buffer += new TextDecoder().decode(blok.value);
  }
  controller.abort();
  assert.ok(dapatPesanSse, "Peristiwa pesan TIBA lewat SSE (koneksi persisten, bukan polling klien)");
  assert.ok(buffer.includes("event: sambung"), "Handshake SSE tercatat");
  assert.ok(buffer.includes("event: heartbeat") || buffer.includes("event: hadir"), "Denyut/kehadiran SSE berjalan");

  console.log("• asisten & sapaan pengguna baru…");
  // Sapaan otomatis: percakapan Asisten Srikandi Buana tersedia + pesan pembuka (sekali).
  const kotakAs = await api(tokAdmin, "/api/pesan");
  assert(kotakAs.data.asisten && kotakAs.data.asisten.percakapanId, "Info asisten tersedia di kotak masuk");
  const idAs = kotakAs.data.asisten.percakapanId;
  assert(kotakAs.data.percakapan.some((p) => p.id === idAs), "Percakapan asisten tampil di kotak masuk");
  const riaAs1 = await api(tokAdmin, `/api/pesan/${idAs}`);
  assert.equal(riaAs1.status, 200, "Riwayat asisten 200");
  const botPertama = riaAs1.data.pesan.filter((p) => p.pengirimNama === "Asisten Srikandi Buana");
  assert.equal(botPertama.length, 1, "Tepat satu sapaan pembuka");
  assert(/halo/i.test(botPertama[0].isi) && /asisten srikandi buana/i.test(botPertama[0].isi), "Sapaan memperkenalkan Asisten Srikandi Buana");

  // Tanya jawab berfungsi (mesin LOKAL — tanpa API berbayar).
  const tanyaProfil = await api(tokAdmin, `/api/pesan/${idAs}/kirim`, {
    method: "POST",
    body: (() => { const f = new FormData(); f.append("isi", "Bagaimana cara mengubah profil?"); return f; })(),
  });
  assert.equal(tanyaProfil.status, 200, "Tanya asisten 200");
  const riaAs2 = await api(tokAdmin, `/api/pesan/${idAs}`);
  const botKini = riaAs2.data.pesan.filter((p) => p.pengirimNama === "Asisten Srikandi Buana");
  assert.equal(botKini.length, 2, "Asisten membalas otomatis");
  assert(/profil/i.test(botKini[1].isi), "Jawaban sesuai topik (profil)");
  assert(botKini[1].id !== botKini[0].id, "Balasan = pesan terpisah dari sapaan");

  const tanyaMenu = await api(tokAdmin, `/api/pesan/${idAs}/kirim`, {
    method: "POST",
    body: (() => { const f = new FormData(); f.append("isi", "bantuan"); return f; })(),
  });
  assert.equal(tanyaMenu.status, 200, "Tanya bantuan 200");
  const riaAs3 = await api(tokAdmin, `/api/pesan/${idAs}`);
  const botAkhir = riaAs3.data.pesan.filter((p) => p.pengirimNama === "Asisten Srikandi Buana");
  assert.equal(botAkhir.length, 3, "Jawaban bantuan terkirim");
  assert(/topik/i.test(botAkhir[2].isi), "Menu bantuan berisi daftar topik");

  // Idempoten: sapaan tidak pernah berulang.
  const kotakAs2 = await api(tokAdmin, "/api/pesan");
  assert.equal(kotakAs2.data.asisten.baru, false, "Sapaan hanya sekali (idempoten)");
  const riaAs4 = await api(tokAdmin, `/api/pesan/${idAs}`);
  assert.equal(
    riaAs4.data.pesan.filter((p) => p.pengirimNama === "Asisten Srikandi Buana").length,
    3,
    "Tidak ada sapaan tambahan setelah kunjungan berikutnya",
  );

  console.log("• sapu bersih (kebersihan data)…");
  // Kosongkan riwayat SATU percakapan — hanya di sisi pelaku.
  const bersih = await api(tokAnggota, `/api/pesan/${dmId}/bersihkan`, { method: "POST" });
  assert.equal(bersih.status, 200, "Kosongkan riwayat percakapan 200");
  assert(bersih.data.disembunyikan >= 1, "Ada pesan yang dikosongkan dari tampilan");
  const riaBersih = await api(tokAnggota, `/api/pesan/${dmId}`);
  assert.equal(riaBersih.data.pesan.length, 0, "Riwayat kosong di sisi anggota");
  const riaAdmin = await api(tokAdmin, `/api/pesan/${dmId}`);
  assert(riaAdmin.data.pesan.length > 0, "Lawan bicara TETAP melihat riwayatnya (non-destruktif)");
  const kotakBersih = await api(tokAnggota, "/api/pesan?arsip=1");
  const barisDm = kotakBersih.data.percakapan.find((p) => p.id === dmId);
  assert.equal(barisDm && barisDm.pratinjau, "Riwayat dikosongkan", "Pratinjau kotak masuk ikut bersih");
  // Pesan baru setelah sapu tetap diterima.
  const kirimBaru = await api(tokAdmin, `/api/pesan/${dmId}/kirim`, {
    method: "POST",
    body: (() => { const f = new FormData(); f.append("isi", "Setelah sapu bersih"); return f; })(),
  });
  assert.equal(kirimBaru.status, 200, "Kirim setelah sapu 200");
  const riaBaru = await api(tokAnggota, `/api/pesan/${dmId}`);
  assert.equal(riaBaru.data.pesan.length, 1, "Pesan baru tetap masuk setelah sapu");

  // Sapu bersih akun — semua percakapan + data sementara; idempoten.
  const sapu = await api(tokAdmin, "/api/pesan/sapu", { method: "POST" });
  assert.equal(sapu.status, 200, "Sapu bersih akun 200");
  assert(typeof sapu.data.tersembunyi === "number", "Jumlah pesan tersembunyi dilaporkan");
  const riaAkhir = await api(tokAdmin, `/api/pesan/${dmId}`);
  assert.equal(riaAkhir.data.pesan.length, 0, "Riwayat admin kosong setelah sapu akun");
  const sapu2 = await api(tokAdmin, "/api/pesan/sapu", { method: "POST" });
  assert.equal(sapu2.status, 200, "Sapu bersih ulang (idempoten) 200");
  assert.equal(sapu2.data.tersembunyi, 0, "Tidak ada yang tersembunyi dua kali");

  console.log("✓ test-pesan-e2e: SEMUA BERHASIL (DM, lampiran unggah/unduh, reaksi, pin, teruskan, arsip, suara, komunitas, push, SSE, asisten, sapu bersih)");
} catch (error) {
  gagal = () => {};
  console.error("✗ test-pesan-e2e:", error.message);
  process.exitCode = 1;
} finally {
  try {
    next?.kill("SIGTERM");
  } catch { /* sudah mati */ }
  try {
    await rig?.stop();
  } catch { /* abaikan */ }
}
void gagal;
