/**
 * verify-ui-consistency — penjaga konsistensi UI (docs/AUDIT-UX-GLOBAL.md).
 *
 * Gagal jika:
 *  1. ada tombol rakitan inline (`rounded-full bg-[var(--sb-primary…)]`) —
 *     tombol wajib memakai kelas standar `.sb-btn` (globals.css);
 *  2. ada input rakitan inline (`w-full rounded-xl border border-[var(--sb-border-strong)]…`)
 *     — input/textarea wajib memakai kelas standar `.sb-input`;
 *  3. ada istilah internal desain ("Rumah Komunitas", "zona wadah") di file .tsx
 *     yang tampil ke pengguna — istilah dokumentasi tidak boleh bocor ke UI.
 *
 * Jalankan: node scripts/verify-ui-consistency.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

/**
 * Pengecualian: file shell lama yang dikunci kontrak uji (verify-core-shell-contract)
 * dan pin sesi — TIDAK boleh dirapikan otomatis; penyimpangannya dicatat sebagai
 * warisan di docs/AUDIT-UX-GLOBAL.md (P2-5) dan tidak boleh dicontoh kode baru.
 */
const KECUALIAN = new Set([
  "app-shell.tsx", // core-shell-contract territory
  "account-menu.tsx", // elemen identitas yang diekstrak dari app-shell (kontrak sama)
  "core-shell.tsx",
  "public-shell.tsx", // pin sesi
  "join-form.tsx", // pin sesi
  "gabung-form.tsx", // pin sesi
]);

const files = [...walk(join(root, "src/app")), ...walk(join(root, "src/components"))].filter(
  (f) => !KECUALIAN.has(f.slice(f.lastIndexOf("/") + 1)),
);
assert.ok(files.length > 50, `pemindaian aneh: hanya ${files.length} file .tsx ditemukan.`);

const LARANGAN = [
  {
    // tombol rakitan: elemen interaktif (Link/button/a) yang merakit pill sendiri —
    // badge, dot indikator, dan wadah tab BUKAN tombol, jadi di luar aturan ini.
    polaTag: /<(?:Link|button|a\b)[^]{0,500}?rounded-full bg-\[var\(--sb-(primary|accent)/g,
    pesan: "tombol rakitan inline — gunakan `sb-btn sb-btn-primary` / `sb-btn-accent`",
  },
  {
    pola: /w-full rounded-xl border border-\[var\(--sb-border-strong\)\]/,
    pesan: "input rakitan inline — gunakan kelas `sb-input`",
  },
  {
    pola: /Rumah Komunitas|zona wadah/i,
    pesan: "istilah internal desain bocor ke UI — hapus dari teks/komentar yang tampil",
  },
  {
    // G5 (JOURNEY-MAP): angka statistik harus data riil — literal angka
    // berformat ribuan ("12.500+", "1.234") dalam kode .tsx = angka hiasan.
    pola: /\b[1-9]\d{0,2}(?:\.\d{3})+\+?\b/,
    pesan: "angka hiasan berformat ribuan — statistik harus dari data riil, bukan literal (G5)",
  },
];

let pelanggaran = 0;
for (const file of files) {
  const rel = file.slice(root.length + 1);
  const src = readFileSync(file, "utf8");
  for (const { pola, polaTag, pesan } of LARANGAN) {
    if (polaTag) {
      for (const m of src.matchAll(polaTag)) {
        pelanggaran += 1;
        console.error(`✗ ${rel}:${src.slice(0, m.index).split("\n").length} — ${pesan}`);
      }
      continue;
    }
    const baris = src.split("\n");
    baris.forEach((isi, i) => {
      if (pola.test(isi)) {
        pelanggaran += 1;
        console.error(`✗ ${rel}:${i + 1} — ${pesan}`);
      }
    });
  }
}

assert.equal(
  pelanggaran,
  0,
  `verify-ui-consistency: ${pelanggaran} pelanggaran konsistensi UI (lihat daftar di atas).`,
);
console.log(`✓ verify-ui-consistency: ${files.length} file .tsx bersih (tombol/input standar, tanpa istilah internal, statistik data riil).`);
