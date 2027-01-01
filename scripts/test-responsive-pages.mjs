// Uji responsif halaman nyata (G3) — mobile/tablet/desktop.
//
// Menjalankan aplikasi Next.js secara lokal apa adanya terhadap database
// PostgreSQL dalam proses (scripts/lib/local-app-db.mjs), lalu mengunjungi
// seluruh halaman publik + /app pada lebar 320/768/1200 dan memeriksa:
//   1. halaman dirender (status 200/404, bukan 500),
//   2. meta viewport ada,
//   3. tidak ada overflow dokumen; CTA tidak keluar viewport, terklip ancestor,
//      atau memiliki isi yang melebihi bounds tombol,
//   4. tabel yang melebihi wadahnya punya wadah scroll (overflow-x),
//   5. navigasi berlipat: tombol menu tampil di 320, sembunyi di 1200,
//   6. tombol sentuh utama (form/nav) tidak lebih kecil dari 24px.
//
// Dependensi browser (playwright-core + @sparticuz/chromium) berada di
// .cache/responsive-test yang diabaikan Git — lihat docs/TOPBAR-ACTION-DIRECTORY.md:
//   npm install --prefix .cache/responsive-test --no-package-lock --ignore-scripts esbuild playwright-core @sparticuz/chromium
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, existsSync, writeFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startLocalDatabase, SESSION_TOKENS } from './lib/local-app-db.mjs';

const root = process.cwd();
const harness = createRequire(new URL('../.cache/responsive-test/package.json', import.meta.url));
let playwright, chromium;
try {
  ({ chromium: playwright } = harness('playwright-core'));
  ({ default: chromium } = await import(pathToFileURL(harness.resolve('@sparticuz/chromium')).href));
} catch {
  console.error('DEPENDENSI BELUM TERPASANG — jalankan:');
  console.error('  npm install --prefix .cache/responsive-test --no-package-lock --ignore-scripts esbuild playwright-core @sparticuz/chromium');
  process.exit(1);
}

// Sandbox minimal bisa kekurangan NSS — pakai pustaka bawaan paket browser.
if (process.platform === 'linux') {
  const libraryRoot = join(root, '.cache/responsive-test/al2023');
  if (!existsSync(join(libraryRoot, 'lib/libnspr4.so'))) {
    mkdirSync(libraryRoot, { recursive: true });
    const archive = join(root, '.cache/responsive-test/al2023.tar');
    writeFileSync(archive, brotliDecompressSync(readFileSync(join(dirname(harness.resolve('@sparticuz/chromium')), '../bin/al2023.tar.br'))));
    execFileSync('tar', ['-xf', archive, '-C', libraryRoot]);
  }
  process.env.LD_LIBRARY_PATH = join(libraryRoot, 'lib') + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}

/* ── Temukan rute dari page.tsx di bawah src/app ───────────────────── */
function discoverRoutes() {
  const routes = [];
  const walk = (dir, urlParts) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_')) continue;
        if (entry.name.startsWith('(') && entry.name.endsWith(')')) {
          walk(full, urlParts); // route group tidak muncul di URL
        } else {
          walk(full, [...urlParts, entry.name]);
        }
      } else if (entry.name === 'page.tsx') {
        const url = '/' + urlParts.join('/');
        routes.push({ file: full, url: url === '/' ? '/' : url.replace(/\/$/, '') });
      }
    }
  };
  walk(join(root, 'src/app'), []);
  return routes.map((route) => ({
    ...route,
    url: route.url
      .replace(/\[([^\]]+)\]/g, (_, name) =>
        name.includes('token') ? 'a'.repeat(64) : name.includes('id') ? '00000000-0000-4000-8000-000000000000' : 'uji'
      ),
  }));
}

// Standar V9.2 (2026-12-30): 360/768/1200/1440 — 320 dipertahankan sebagai batas terketat.
const WIDTHS = [320, 360, 768, 1200, 1440];
const appEnv = (dbUrl) => ({
  ...process.env,
  V9_DATABASE_URL: dbUrl,
  V9_HASH_PEPPER: 'pepper-uji',
  APP_URL: 'http://127.0.0.1:3210',
  MEMBER_ACTIVATION_ORIGIN: 'http://127.0.0.1:3210',
  DOCUMENT_VERIFICATION_ORIGIN: 'http://127.0.0.1:3210',
  GMAIL_USER: 'uji@example.test',
  GMAIL_APP_PASSWORD: 'sandi-aplikasi-uji',
  SMTP_PORT: '587',
  CRON_SECRET: 'rahasia-uji',
  NEXT_TELEMETRY_DISABLED: '1',
});

const db = await startLocalDatabase();
console.log(`DB lokal siap (wire ${db.sslPort}, ${readdirSync(join(root, 'db/migrations')).filter((f) => f.endsWith('.sql')).length} migrasi).`);

let next;
try {
  console.log('next build (produksi)…');
  execFileSync('node', ['node_modules/next/dist/bin/next', 'build'], { env: appEnv(db.url), cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  next = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', '3210'], { env: appEnv(db.url), cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const res = await fetch('http://127.0.0.1:3210/masuk', { redirect: 'manual', signal: AbortSignal.timeout(3000) });
      if (res.status < 500) break;
    } catch { /* belum siap */ }
    if (i === 59) throw new Error('next start tidak siap');
  }

  const routes = discoverRoutes();
  console.log(`${routes.length} rute ditemukan — menguji ${WIDTHS.join('/')}px…`);

  const browser = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const context = await browser.newContext();
  await context.addCookies([{ name: 'sb_v9_session', value: SESSION_TOKENS.admin, url: 'http://127.0.0.1:3210' }]);
  const page = await context.newPage();

  const failures = [];
  const warnings = [];
  const touchWarnings = [];

  // Halaman boleh melakukan navigasi klien (redirect sesi dsb.) — evaluasi
  // diulang sampai konteks stabil, bukan langsung gagal.
  const evaluateStable = async (fn) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await page.evaluate(fn);
      } catch (error) {
        if (attempt >= 2 || !/Execution context was destroyed|navigat/i.test(error.message)) throw error;
        await page.waitForLoadState('domcontentloaded').catch(() => {});
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  };

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    for (const { url } of routes) {
      let status = 0;
      try {
        const response = await page.goto('http://127.0.0.1:3210' + url, { waitUntil: 'load', timeout: 45000 });
        status = response?.status() ?? 0;
      } catch (error) {
        if (/ERR_ABORTED/.test(error.message)) {
          // Redirect/navigasi klien yang sah dapat membatalkan muat — coba lagi
          // sekali dengan syarat lebih longgar, nilai keadaan akhir halaman.
          try {
            const response = await page.goto('http://127.0.0.1:3210' + url, { waitUntil: 'domcontentloaded', timeout: 45000 });
            status = response?.status() ?? 0;
          } catch (retryError) {
            failures.push(`${width}px ${url}: gagal dimuat — ${retryError.message.split('\n')[0]}`);
            continue;
          }
        } else {
          failures.push(`${width}px ${url}: gagal dimuat — ${error.message.split('\n')[0]}`);
          continue;
        }
      }
      // Redirect diikuti; status akhir harus halaman, bukan galat server.
      if (status >= 500) {
        failures.push(`${width}px ${url}: status ${status}`);
        continue;
      }
      const report = await evaluateStable(() => {
        const out = { viewport: false, overflow: 0, clippedTables: [], clippedActions: [], smallTaps: [] };
        out.viewport = !!document.querySelector('meta[name="viewport"]');
        out.overflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
        for (const table of document.querySelectorAll('table')) {
          const wrapper = table.parentElement;
          if (!wrapper) continue;
          const style = getComputedStyle(wrapper);
          const scrolls = ['auto', 'scroll'].includes(style.overflowX);
          if (table.scrollWidth > wrapper.clientWidth + 1 && !scrolls) {
            out.clippedTables.push((table.querySelector('caption')?.textContent || table.className || 'tabel').slice(0, 60));
          }
        }
        for (const el of document.querySelectorAll('a.sb-btn, button.sb-btn')) {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) continue;
          if (el.closest('[aria-hidden="true"], [inert]')) continue;
          let intentionalScroll = false;
          let clippingAncestor = null;
          for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement) {
            const ancestorStyle = getComputedStyle(ancestor);
            const scrolls = ['auto', 'scroll'].includes(ancestorStyle.overflowX);
            const clips = ['hidden', 'clip'].includes(ancestorStyle.overflowX);
            if (!scrolls && !clips) continue;
            const ancestorRect = ancestor.getBoundingClientRect();
            const visibleLeft = ancestorRect.left + ancestor.clientLeft;
            const visibleRight = visibleLeft + ancestor.clientWidth;
            if (rect.left >= visibleLeft - 1 && rect.right <= visibleRight + 1) continue;
            const table = el.closest('table');
            const intentional = scrolls && (
              (table && ancestor.contains(table)) ||
              ancestor.matches('nav, [role="tablist"], [role="toolbar"], [data-allow-horizontal-scroll]')
            );
            if (intentional) {
              intentionalScroll = true;
              break;
            }
            const className = typeof ancestor.className === 'string' ? ancestor.className : '';
            const shortClass = className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
            clippingAncestor = `${ancestor.tagName.toLowerCase()}${shortClass ? `.${shortClass}` : ''} (${ancestor.scrollWidth}/${ancestor.clientWidth}px)`;
            break;
          }
          if (intentionalScroll) continue;
          const parent = el.parentElement;
          const parentStyle = parent ? getComputedStyle(parent) : null;
          const parentOverflow = parent && parent.scrollWidth > parent.clientWidth + 1 && !['auto', 'scroll'].includes(parentStyle.overflowX);
          const clippedByViewport = rect.left < -1 || rect.right > window.innerWidth + 1;
          const contentOverflow = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
          if (clippedByViewport || clippingAncestor || parentOverflow || contentOverflow) {
            const label = (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 48);
            const details = [
              clippingAncestor ? `terklip ${clippingAncestor}` : '',
              parentOverflow ? `wadah ${parent.scrollWidth}/${parent.clientWidth}px` : '',
              contentOverflow ? `isi ${el.scrollWidth}/${el.clientWidth}px` : '',
            ].filter(Boolean).join(', ');
            out.clippedActions.push(`${el.tagName.toLowerCase()}“${label}” [${Math.round(rect.left)},${Math.round(rect.right)}] viewport ${window.innerWidth}${details ? ` (${details})` : ''}`);
          }
        }
        for (const el of document.querySelectorAll('button, [role="button"], nav a')) {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0) continue;
          if (rect.height > 0 && rect.height < 24) {
            out.smallTaps.push(`${el.tagName.toLowerCase()}“${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}” ${Math.round(rect.height)}px`);
          }
        }
        return out;
      });
      if (!report.viewport) failures.push(`${width}px ${url}: meta viewport hilang`);
      if (report.overflow > 1) failures.push(`${width}px ${url}: overflow horizontal ${report.overflow}px`);
      for (const table of report.clippedTables) failures.push(`${width}px ${url}: tabel “${table}” melebihi wadah tanpa overflow-x`);
      for (const action of report.clippedActions) failures.push(`${width}px ${url}: CTA terpotong ${action}`);
      for (const tap of report.smallTaps) touchWarnings.push(`${width}px ${url}: target sentuh ${tap}`);
    }
    console.log(`  ${width}px selesai.`);
  }

  // Navigasi berlipat: tombol menu tampil di 320, sembunyi di 1200 (dua shell).
  for (const [label, url, selector] of [
    ['shell publik', '/', 'button[aria-label*="Buka"], button[aria-label*="Menu"], button[aria-expanded]'],
    ['shell aplikasi', '/app', 'button[aria-label*="Buka navigasi"]'],
  ]) {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('http://127.0.0.1:3210' + url, { waitUntil: 'load', timeout: 45000 });
    const small = await page.evaluate((sel) => {
      const buttons = [...document.querySelectorAll(sel)].filter((b) => {
        const r = b.getBoundingClientRect();
        const s = getComputedStyle(b);
        return r.width > 0 && s.display !== 'none' && s.visibility !== 'hidden' && b.offsetParent !== null;
      });
      return buttons.map((b) => ({ label: b.getAttribute('aria-label') || b.textContent?.slice(0, 20), expanded: b.getAttribute('aria-expanded') }));
    }, selector);
    if (!small.length) failures.push(`320px ${label}: tombol menu mobile tidak ditemukan`);
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.reload({ waitUntil: 'load', timeout: 45000 });
    const large = await page.evaluate((sel) => {
      return [...document.querySelectorAll(sel)].some((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && b.offsetParent !== null && (b.getAttribute('aria-label') || '').match(/Buka|Menu/i);
      });
    }, selector);
    if (large && label === 'shell aplikasi') failures.push(`1200px ${label}: tombol menu mobile seharusnya tersembunyi`);
    console.log(`  navigasi ${label}: ${small.length ? 'tombol 320px ✓' : 'TIDAK ADA'}; tersembunyi di 1200: ${label === 'shell aplikasi' ? String(!large) : '(publik fleksibel)'}`);
  }

  await browser.close();

  if (touchWarnings.length) {
    console.log(`\nPERINGATAN target sentuh < 24px: ${touchWarnings.length}`);
    for (const w of touchWarnings.slice(0, 12)) console.log('  ' + w);
    if (touchWarnings.length > 12) console.log(`  … +${touchWarnings.length - 12} lagi`);
  }
  if (failures.length) {
    console.error(`\nGAGAL (${failures.length}):`);
    for (const f of failures) console.error('  ' + f);
    process.exitCode = 1;
  } else {
    console.log(`\nPASS test-responsive-pages: ${routes.length} rute × ${WIDTHS.join('/')}px — tanpa overflow horizontal/CTA terpotong, tabel terjaga, navigasi berlipat benar.`);
  }
} finally {
  next?.kill('SIGKILL');
  await db.stop();
}
