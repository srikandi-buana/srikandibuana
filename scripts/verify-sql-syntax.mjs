// Gerbang QA: setiap templat sql`...` lengkap di src wajib lolos parser PostgreSQL
// (PGlite PREPARE). Galat sintaks (42601) dianggap cacat produksi; galat semantik
// (relasi/kolom belum dikenal) diabaikan karena pemindaian berjalan tanpa skema.
// Jalankan: node scripts/verify-sql-syntax.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// Ekstrak templat sql`...` (termasuk setelah sql( dengan argumen tag). Penanda
// \u0000 mewakili satu lubang ${...}; kurung di dalam ekspresi dihitung agar
// ekspresi TypeScript (mis. `as { url?: string }`) tidak bocor ke teks SQL.
function extractTemplates(source) {
  const out = [];
  for (let i = 0; i < source.length - 4; i++) {
    if (source[i] !== "`") continue;
    const before = source.slice(Math.max(0, i - 40), i);
    if (!/sql\s*$/.test(before) && !/sql\s*\(\s*$/.test(before)) continue;
    let depth = 0;
    let body = "";
    let j = i + 1;
    for (; j < source.length; j++) {
      const c = source[j];
      if (c === "\\") {
        body += source[j + 1] ?? "";
        j++;
        continue;
      }
      if (c === "$" && source[j + 1] === "{") {
        depth++;
        if (depth === 1) body += "\u0000";
        j++;
        continue;
      }
      if (depth > 0) {
        if (c === "{") depth++;
        else if (c === "}") depth--;
        continue;
      }
      if (c === "`") break;
      body += c;
    }
    out.push(body);
    i = j;
  }
  return out;
}

const db = new PGlite();
let total = 0;
let parsed = 0;
let skipped = 0;
const defects = [];
for (const file of walk("src")) {
  const source = readFileSync(file, "utf8");
  for (const body of extractTemplates(source)) {
    total++;
    let hole = 0;
    const text = body.replace(/\u0000/g, () => `$${++hole}`);
    if (!/^\s*(WITH|SELECT|INSERT|UPDATE|DELETE|VALUES)\b/i.test(text)) {
      skipped++;
      continue;
    }
    try {
      await db.query(`PREPARE verify_sql_syntax_${total} AS ${text}`);
      parsed++;
    } catch (error) {
      const message = String(error?.message ?? error);
      const isSyntax = /syntax error/i.test(message) || error?.code === "42601";
      const isMulti = /multiple commands/i.test(message);
      if (isSyntax && !isMulti) {
        const preview = text.trim().replace(/\s+/g, " ").slice(0, 120);
        defects.push({ file, message: message.split("\n")[0], preview });
      } else {
        skipped++;
      }
    }
  }
}

console.log(
  `verify-sql-syntax: ${total} templat, ${parsed} lolos parser, ${skipped} tidak diuji (fragmen/semantik), ${defects.length} galat sintaks`,
);
for (const defect of defects) {
  console.log(`  SINTAKS ${defect.file}: ${defect.message}`);
  console.log(`    ${defect.preview}`);
}
if (defects.length > 0) {
  console.error("verify-sql-syntax GAGAL: ada templat SQL yang tidak valid secara sintaks.");
  process.exit(1);
}
console.log("PASS verify-sql-syntax: semua templat SQL lengkap lolos parser PostgreSQL.");
