/**
 * verify-legacy-free.mjs — Penjaga pemantauan §5 langkah 5 (ADR-008 gerbang 5).
 *
 * Memverifikasi src/ bebas referensi 28 tabel legacy (komunitas.* + pesan.*)
 * dengan ATURAN YANG SAMA dengan 7 penjaga Tahap C yang telah terbukti
 * (test-tahap-c-{kategori,topik,sosial,moderasi,wadah,pesan-trunk,pesan-rest}):
 * pola per klaster + pengecualian yang terdokumentasi (komentar, *_arsip,
 * string audit `'komunitas.topik:'` dst., field-chain JS `pesan.lampiran.`).
 *
 * Dipakai sebagai bukti "tanpa baca legacy" per rilis pada
 * docs/operasi/PEMANTAUAN-LANGKAH-5.md — nol referensi di src berarti
 * tidak ada kode yang BISA membaca skema lama.
 *
 * Jalankan: npm run verify:legacy-free
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const files = [];
const walk = (dir) => {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${ent.name}`;
    if (ent.isDirectory()) walk(full);
    else if (/\.tsx?$/.test(ent.name)) files.push(full);
  }
};
walk(new URL("../src", import.meta.url).pathname);

// 7 aturan penjaga — identik dengan harness Tahap C (satu sumber kebenaran).
const aturan = [
  { nama: "kategori", pola: /komunitas\.kategori\b(?!_)/, kecuali: null },
  {
    nama: "topik+balasan",
    pola: /komunitas\.(topik|balasan)\b(?!_)/,
    kecuali: (line) => line.includes("'komunitas.topik:'") || line.includes("'komunitas.balasan:'"),
  },
  {
    nama: "sosial (5 tabel)",
    pola: /komunitas\.(suka|ikuti_kategori|ikuti_pengguna|favorit_profil|anggota_komunitas)\b(?!_)/,
    kecuali: null,
  },
  {
    nama: "moderasi (laporan)",
    pola: /komunitas\.laporan(akun)?\b(?!_)/,
    kecuali: (line) => /komunitas\.laporan_akun[:.](dibuat|ditindak|')|komunitas_laporan_akun/.test(line),
  },
  {
    nama: "wadah (4 tabel)",
    pola: /komunitas\.(pengumuman|agenda|lampiran|riwayat_sosial)\b(?!_)/,
    kecuali: null,
  },
  {
    nama: "pesan trunk (6 tabel)",
    pola: /pesan\.(percakapan|peserta|pembaca|sembunyi)\b(?!_)|pesan\.pesan\b(?!_)|pesan\.lampiran\b(?![.\w])/,
    kecuali: null,
  },
  {
    nama: "pesan rest (8 tabel)",
    pola: /pesan\.(permintaan|preferensi|blokir|kehadiran|langganan_push|email_ringkasan|reaksi|pin)\b(?!_)/,
    kecuali: null,
  },
];

const komentar = /^\s*(\/\*|\*|\/\/)/;
const sisa = [];
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const [i, line] of src.split("\n").entries()) {
    if (komentar.test(line)) continue;
    for (const r of aturan) {
      if (!r.pola.test(line)) continue;
      if (r.kecuali && r.kecuali(line)) continue;
      sisa.push(`${f}:${i + 1} [${r.nama}] ${line.trim().slice(0, 100)}`);
    }
  }
}

assert.deepEqual(sisa, [], `src/ masih merujuk tabel legacy:\n${sisa.join("\n")}`);
console.log(
  `verify-legacy-free: PASS — ${files.length} file src/ bebas referensi 28 tabel legacy (7 aturan penjaga Tahap C; komentar, *_arsip, string audit, dan field-chain JS dikecualikan seperti terdokumentasi)`,
);
