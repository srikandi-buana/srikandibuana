// Audit pola interaksi 66 halaman modul /app (penerus AUDIT-UX-GLOBAL P4).
//
// Pemindaian statis atas src/app/app/**/page.tsx + komponen lokal yang
// dipakainya. Mencetak matriks markdown ke stdout:
//   judul | PageHeader | EmptyState | umpan balik (result=) | form |
//   tabel | aksi destruktif+konfirmasi | filter/pagination | catatan
// Jalankan: node scripts/audit-app-interactions.mjs > /tmp/audit.md
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = process.cwd();

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('_')) walk(full, out);
    } else if (entry.name === 'page.tsx') {
      out.push(full);
    }
  }
  return out;
}

/** Impor lokal ('@/components/x', './y', '../../components/z') dari sebuah file. */
function localImports(file) {
  const src = readFileSync(file, 'utf8');
  const found = new Set();
  for (const m of src.matchAll(/from\s+["']((?:@\/|\.\.?\/)[^"']+)["']/g)) {
    const spec = m[1];
    let base = spec.startsWith('@/')
      ? join(root, 'src', spec.slice(2))
      : resolve(dirname(file), spec);
    for (const candidate of [base + '.tsx', base + '.ts', join(base, 'index.tsx')]) {
      if (existsSync(candidate)) { found.add(candidate); break; }
    }
  }
  return [...found];
}

/** Semua file yang relevan untuk sebuah halaman: dirinya + komponen lokal (1 level + rekursif terbatas). */
function closure(file) {
  const seen = new Set([file]);
  const queue = [file];
  while (queue.length) {
    const current = queue.shift();
    for (const next of localImports(current)) {
      if (!seen.has(next) && next.includes('/src/components/')) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return [...seen];
}

const DESTRUCTIVE = /action=\{(?:[a-z]*[Dd]elete|hapus|remove|batalkan)[A-Za-z]*\}|export async function (?:delete|hapus)[A-Za-z]*|>\s*(?:Hapus|Hapus permanen|Arsipkan)\s*</;
const CONFIRMING = /confirmDelete|Konfirmasi hapus|onConfirm|window\.confirm|Yakin|tidak dapat dibatalkan|Tindakan ini menghapus|<Modal\b/;
const FORBIDDEN_TERMS = /\bJALUR\b|zona wadah|Rumah Komunitas|\bmock\b|\bdummy\b|\blorem\b|\bTODO\b|\bFIXME\b/;
const HEX = /(?:bg|text|border|from|to|ring)-\[#[0-9a-fA-F]{3,8}\]|#[0-9a-fA-F]{6}\b(?![-\w])/;

const pages = walk(join(root, 'src/app/app'));
const rows = [];
const issues = [];

for (const page of pages) {
  const url = page.slice(join(root, 'src/app').length).replace(/\/page\.tsx$/, '').replace(/\((?:area|launcher)\)\//g, '').replace(/\[([^\]]+)\]/g, '[$1]');
  const files = closure(page);
  const all = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const pageSrc = readFileSync(page, 'utf8');
  const names = files.map((f) => f.slice(root.length + 1));

  const meta = /export const metadata[^=]*=/.test(pageSrc) || /export (async )?function generateMetadata/.test(pageSrc) || /redirect\(/.test(pageSrc);
  const pageHeader = /<PageHeader\b/.test(all);
  const emptyState = /<EmptyState\b/.test(all);
  const feedback = /searchParams/.test(pageSrc) && /(result|message|status|sukses|galat)/.test(pageSrc) && /<Notice\b/.test(all);
  const form = /<form\b/.test(all);
  const table = /<table\b|<DataTable\b|<CrudTable\b|Crud\b/.test(all);
  const destructive = DESTRUCTIVE.test(all);
  const confirming = CONFIRMING.test(all);
  const filter = /searchParams/.test(pageSrc) && /(filter|q=|kursor|cursor|halaman|page|status=)/.test(pageSrc);
  const forbidden = FORBIDDEN_TERMS.test(all);
  const hex = HEX.test(pageSrc);

  // Kontrol form tanpa nama aksesibel (heuristik kasar per file halaman+komp.).
  let unlabeled = 0;
  for (const m of all.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const attrs = m[2];
    if (/type=["']hidden["']/.test(attrs) || /type=["']submit["']/.test(attrs)) continue;
    if (/aria-label|aria-labelledby|id=["']/.test(attrs)) continue;
    unlabeled += 1;
  }

  const flags = [];
  if (!meta) flags.push('tanpa-metadata');
  if (!pageHeader) flags.push('tanpa-PageHeader');
  if (!emptyState) flags.push('tanpa-EmptyState');
  if (form && !feedback && /action=/.test(all)) flags.push('aksi-tanpa-umpan-balik');
  if (destructive && !confirming) flags.push('DESTRUKTIF-TANPA-KONFIRMASI');
  if (unlabeled > 0) flags.push(`${unlabeled}-kontrol-tanpa-label`);
  if (forbidden) flags.push('istilah-terlarang');
  if (hex) flags.push('hex-di-halaman');

  rows.push({ url, meta, pageHeader, emptyState, feedback, form, table, destructive, confirming, filter, flags, names: names.length });
  for (const flag of flags) issues.push({ url, flag });
}

// Cetak laporan markdown.
const mark = (b) => (b ? '✅' : '·');
console.log('# Matriks audit interaksi — 66 halaman /app\n');
console.log('| Halaman | judul | PageHeader | EmptyState | umpan balik | form | tabel | filter | destruktif→konfirmasi | catatan |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const dest = r.destructive ? (r.confirming ? 'ya→✅' : 'ya→❌ TANPA') : '—';
  console.log(`| \`${r.url}\` | ${mark(r.meta)} | ${mark(r.pageHeader)} | ${mark(r.emptyState)} | ${mark(r.feedback)} | ${mark(r.form)} | ${mark(r.table)} | ${mark(r.filter)} | ${dest} | ${r.flags.join(', ') || ''} |`);
}
console.log(`\n## Rekap (${rows.length} halaman)\n`);
const count = (fn) => rows.filter(fn).length;
console.log(`- metadata.title: ${count((r) => r.meta)}/${rows.length}`);
console.log(`- PageHeader: ${count((r) => r.pageHeader)}/${rows.length}`);
console.log(`- EmptyState: ${count((r) => r.emptyState)}/${rows.length}`);
console.log(`- umpan balik (result= → Notice): ${count((r) => r.feedback)}/${rows.length}`);
console.log(`- form: ${count((r) => r.form)}/${rows.length} · tabel: ${count((r) => r.table)}/${rows.length} · filter/pagination: ${count((r) => r.filter)}/${rows.length}`);
console.log(`- aksi destruktif: ${count((r) => r.destructive)} (dengan konfirmasi: ${count((r) => r.destructive && r.confirming)}, TANPA: ${count((r) => r.destructive && !r.confirming)})`);
console.log(`- istilah terlarang: ${count((r) => r.flags.includes('istilah-terlarang'))} · hex di halaman: ${count((r) => r.flags.includes('hex-di-halaman'))}`);
console.log(`\n## Detail temuan mentah\n`);
for (const i of issues) console.log(`- \`${i.url}\` — ${i.flag}`);
