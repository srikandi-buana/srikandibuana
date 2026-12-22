// Audit perilaku klik — uji submit form end-to-end per modul (butir 3
// rencana lanjutan docs/AUDIT-INTERAKSI-APP.md).
//
// Menjalankan aplikasi nyata terhadap database PostgreSQL dalam proses
// (scripts/lib/local-app-db.mjs) lalu MENGKLIK formulir sungguhan di browser:
//   A. Sekretariat — rapat baru (server action) + umpan balik ?result=
//   B. Validasi   — submit form kosong harus terblokir tanpa efek
//   C. Keuangan   — tambah akun bagan (draf) + umpan balik
//   D. Bidang usaha — tambah produk (ModalForm) + produk tampil
//   E. Pengurus   — tugas baru (modal client) + tugas tampil
//   F. Forum      — tulis topik baru + topik tampil
//
// Dependensi browser: docs/TOPBAR-ACTION-DIRECTORY.md —
//   npm install --prefix .cache/responsive-test --no-package-lock --ignore-scripts esbuild playwright-core @sparticuz/chromium
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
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

const PORT = 3300 + Math.floor(Math.random() * 500);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const appEnv = (dbUrl) => ({
  ...process.env,
  V9_DATABASE_URL: dbUrl,
  V9_HASH_PEPPER: 'pepper-uji',
  // https agar product-qr (label cetak) mau membuat URL QR — pemeriksaan
  // 'trusted HTTPS' by design; host tetap 127.0.0.1 lokal.
  APP_URL: `https://127.0.0.1:${PORT}`,
  MEMBER_ACTIVATION_ORIGIN: ORIGIN,
  DOCUMENT_VERIFICATION_ORIGIN: ORIGIN,
  GMAIL_USER: 'uji@example.test',
  GMAIL_APP_PASSWORD: 'sandi-aplikasi-uji',
  SMTP_PORT: '587',
  CRON_SECRET: 'rahasia-uji',
  NEXT_TELEMETRY_DISABLED: '1',
});

const db = await startLocalDatabase();
console.log(`DB lokal siap (wire ${db.sslPort}, ${readdirSync(join(root, 'db/migrations')).filter((f) => f.endsWith('.sql')).length} migrasi).`);

let next;
const mulaiServer = async () => {
  next = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: appEnv(db.url), cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const res = await fetch(ORIGIN + '/masuk', { redirect: 'manual', signal: AbortSignal.timeout(3000) });
      if (res.status < 500) return;
    } catch { /* belum siap */ }
  }
  throw new Error('next start tidak siap');
};
const hentikanServer = async () => {
  try { next?.kill(); } catch { /* sudah mati */ }
  // tunggu port benar-benar lepas sebelum start ulang
  await new Promise((r) => setTimeout(r, 1500));
};
try {
  console.log('next build (produksi)…');
  execFileSync('node', ['node_modules/next/dist/bin/next', 'build'], { env: appEnv(db.url), cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  await mulaiServer();

  // Siapkan peran bidang usaha (D): akun koordinator usaha dengan penugasan
  // field_coordinator pada unit 'usaha' — role 'admin' (organization_admin)
  // sengaja tidak punya izin tulis bidang, jadi uji memerlukan peran bidang.
  {
    const { createHash } = await import('node:crypto');
    const token = 'token-sesi-uji-koordinator-usaha-000000';
    // unit 'usaha' + field_applications sudah di-seed migrasi 0001 — cukup
    // buat akun koordinator dengan penugasan field_coordinator pada unit itu.
    await db.db.query("INSERT INTO v9.people(full_name) VALUES('Koordinator Usaha Uji')");
    await db.db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash, status, must_change_password, email_verified_at) SELECT id, 'koordinator-usaha@example.test', 'x', 'active', false, now() FROM v9.people WHERE full_name='Koordinator Usaha Uji' LIMIT 1");
    await db.db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key, scope_kind, scope_unit_id) SELECT $1, u.id, 'field_coordinator', 'unit', fa.unit_id FROM v9.user_accounts u, v9.field_applications fa WHERE u.email='koordinator-usaha@example.test' AND fa.field_key='usaha' AND fa.organization_id=$1", [db.org]);
    await db.db.query("INSERT INTO v9.memberships(organization_id, person_id, unit_id, member_number, status, valid_from) SELECT $1, p.id, fa.unit_id, 'KWT-UJI-USAHA', 'active', current_date FROM v9.people p, v9.field_applications fa WHERE p.full_name='Koordinator Usaha Uji' AND fa.field_key='usaha'", [db.org]);
    await db.db.query("INSERT INTO v9.sessions(user_id, token_hash, expires_at) SELECT id, $1::text, now() + interval '1 day' FROM v9.user_accounts WHERE email='koordinator-usaha@example.test'", [createHash('sha256').update(token).digest('hex')]);
    SESSION_TOKENS.koordinator_usaha = token;
    console.log('Peran koordinator usaha siap.');
  }

  const browser = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const results = [];
  const produkUji = { nama: '', slug: '' }; // dibuat kasus D — dipakai G/J/H
  const catat = (id, modul, ok, detail) => {
    results.push({ id, modul, ok, detail });
    console.log(`${ok ? '✓' : '✗'} ${id} — ${modul}${detail ? `: ${detail}` : ''}`);
  };

  // —— alat bantu ————————————————————————————————————————————————
  // Browser terpisah per kasus — mengisolasi cookie & cache per kasus
  // (interferensi sesi antar kasus dalam satu browser terbukti merusak hasil).
  const browserKasus = [];
  const sesi = async (peran) => {
    const b = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
    browserKasus.push(b);
    // Chromium headless terkadang mengirim fetch POST same-origin tanpa header
    // Origin — padahal browser asli selalu menyertakannya (dipakai pemeriksaan
    // CSRF rute berkas). Suntikkan header Origin sesuai halaman agar uji
    // merepresentasikan perilaku browser nyata.
    const context = await b.newContext({ extraHTTPHeaders: { origin: ORIGIN } });
    await context.addCookies([{ name: 'sb_v9_session', value: SESSION_TOKENS[peran], url: ORIGIN }]);
    return context.newPage();
  };
  const pilihOpsiPertama = async (page, selector) => {
    await page.selectOption(selector, (el) => {
      const opsi = [...el.options].find((o) => o.value !== '');
      return opsi ? opsi.value : el.options[0]?.value ?? '';
    }).catch(async () => { /* kosong — biarkan */ });
  };
  const isiTanggalISO = (offsetHari) => {
    const d = new Date(Date.now() + offsetHari * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  };

  // —— D. Bidang usaha: tambah produk ————————————————————————————
  {
    const page = await sesi('koordinator_usaha');
    try {
      await page.goto(`${ORIGIN}/app/bidang/usaha/katalog`, { waitUntil: 'load', timeout: 45000 });
      await page.click('button:has-text("Tambah produk")');
      await page.waitForSelector('input[name="sku"]', { timeout: 10000 });
      const nama = `Produk Uji Klik E2E ${Date.now() % 100000}`;
      await page.fill('input[name="product_name"]', nama);
      await page.fill('input[name="sku"]', `UJI-${Date.now() % 1000000}`);
      await page.fill('input[name="unit_label"]', 'pcs');
      await page.fill('input[name="selling_price"]', '15000');
      await pilihOpsiPertama(page, 'select[name="product_kind"]');
      await page.click('form:has(input[name="product_name"]) button[type="submit"]');
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForTimeout(2500);
      const isi = await page.textContent('body');
      const ok = isi.includes(nama) || /product-created/.test(page.url() + isi);
      produkUji.nama = nama;
      const baris = await db.db.query('SELECT slug FROM v9.business_products WHERE product_name = $1 LIMIT 1', [nama]);
      produkUji.slug = baris.rows?.[0]?.slug ?? '';
      catat('D', 'Bidang usaha — tambah produk', ok, ok ? 'produk tampil di katalog' : `produkTampil=${ok} url=${page.url().slice(0, 100)}`);
    } catch (error) {
      catat('D', 'Bidang usaha — tambah produk', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— G. Bidang usaha: sunting produk (update) ——————————————————————
  {
    const page = await sesi('koordinator_usaha');
    try {
      await page.goto(`${ORIGIN}/app/bidang/usaha/katalog`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(6000);
      const pemicuSunting = 'button:has-text("Sunting"), button[title*="Sunting"], [role="button"]:has-text("Sunting"), a:has-text("Sunting")';
      if (!(await page.locator(pemicuSunting).count())) {
        await page.reload({ waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(6000);
      }
      await page.locator(pemicuSunting).first().click({ timeout: 8000, force: true });
      await page.waitForSelector('input[name="selling_price"]', { timeout: 10000 });
      await page.fill('input[name="selling_price"]', '19500');
      await page.locator('button:text-is("Simpan perubahan")').click({ timeout: 8000, force: true });
      let isi = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Sunting Produk Uji') || page.url().includes('product-updated')) break;
      }
      const ok = page.url().includes('product-updated') && isi.includes('Sunting Produk Uji');
      catat('G', 'Bidang usaha — sunting produk (update)', ok, ok ? 'perubahan tersimpan & tampil' : `url=${page.url().slice(0, 110)} namaBaruTampil=${isi.includes('Sunting Produk Uji')}`);
    } catch (error) {
      catat('G', 'Bidang usaha — sunting produk (update)', false, error.message.slice(0, 120));
    } finally {
      await page.close();
    }
  }
  // —— J. Print — halaman cetak label kemasan produk ——————————————————————
  {
    const page = await sesi('koordinator_usaha');
    try {
      // Halaman cetak label hanya untuk produk terbit (active+published) —
      // naikkan status produk uji lewat DB lalu uji tampilan cetaknya.
      await db.db.query(`UPDATE v9.business_products SET status = 'active', publication_status = 'published',
        published_by = (SELECT id FROM v9.user_accounts WHERE email = 'koordinator-usaha@example.test'),
        published_at = now()
        WHERE product_name = $1`, [produkUji.nama]);
      const rute = `${ORIGIN}/app/bidang/usaha/label/produk/${produkUji.slug}`;
      await page.goto(rute, { waitUntil: 'load', timeout: 45000 });
      const isi = await page.textContent('body');
      const tombolCetak = await page.locator('button:has-text("Cetak label kemasan")').count();
      const ok = produkUji.slug !== '' && isi.includes(produkUji.nama) && tombolCetak > 0;
      catat('J', 'Print — label kemasan produk', ok, ok ? 'halaman cetak tampil + tombol Cetak ada' : `slug="${produkUji.slug}" namaTampil=${isi.includes(produkUji.nama)} tombol=${tombolCetak}`);
    } catch (error) {
      catat('J', 'Print — label kemasan produk', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— I. Share: bagikan → kelola → cabut tautan ——————————————————————
  {
    const page = await sesi('sekretaris');
    try {
      // Benih berkas milik sekretaris (canShare = pemilik) — tombol Bagikan muncul di barisnya.
      await db.db.query(`INSERT INTO v9.file_assets (organization_id, uploaded_by, category, scope_kind, file_name, mime_type, size_bytes, sha256, cloudinary_asset_id, cloudinary_public_id, cloudinary_resource_type, cloudinary_version)
        SELECT DISTINCT ra.organization_id, u.id, 'general', 'self', 'berkas-uji-bagikan.pdf', 'application/pdf', 2048, repeat('a', 64),
               'asset-uji-' || gen_random_uuid(), 'public-uji-' || gen_random_uuid(), 'raw', 1
        FROM v9.user_accounts AS u
        INNER JOIN v9.role_assignments AS ra ON ra.user_id = u.id
        WHERE u.email = 'sekretaris@example.test'`);
      await page.goto(`${ORIGIN}/app/berkas`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(6000);
      await page.locator('button:has-text("Bagikan")').first().click({ timeout: 8000, force: true });
      let isi = '';
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(1000);
        isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Tautan 7 hari dibuat')) break;
      }
      const tautanDibuat = isi.includes('Tautan 7 hari dibuat');
      await page.locator('button:has-text("Kelola tautan")').first().click({ timeout: 8000, force: true });
      await page.waitForTimeout(1500);
      isi = (await page.textContent('body')) ?? '';
      const aktifTampil = isi.includes('Aktif');
      await page.locator('button:has-text("Cabut")').first().click({ timeout: 8000, force: true });
      let dicabutTampil = false;
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(1000);
        isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Dicabut')) { dicabutTampil = true; break; }
      }
      const ok = tautanDibuat && aktifTampil && dicabutTampil;
      catat('I', 'Share — bagikan → kelola → cabut tautan', ok, ok ? 'siklus tautan berbagi lengkap' : `buat=${tautanDibuat} aktif=${aktifTampil} cabut=${dicabutTampil}`);
    } catch (error) {
      const probe = await page.evaluate(async () => {
        const a = document.querySelector('a[aria-label^="Unduh "]');
        const m = a ? (a.getAttribute('href') || '').match(/\/api\/files\/([^/]+)/) : null;
        if (!m) return 'probe: tanpa-id';
        const id = m[1];
        const g = await fetch(`/api/files/${id}/share`, { cache: 'no-store' });
        const p = await fetch(`/api/files/${id}/share`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresInDays: 7 }), cache: 'no-store' });
        return `probe: GET=${g.status} POST=${p.status} origin=${location.origin} body=${(await p.text()).slice(0, 70)}`;
      }).catch((e) => `probe gagal: ${e.message}`);
      catat('I', 'Share — bagikan → kelola → cabut tautan', false, `${error.message.slice(0, 70)} | ${probe}`);
    } finally {
      await page.close();
    }
  }
  // —— H. Delete: hapus produk + dialog konfirmasi ————————————————————
  // Penghapusan produk berstatus aksi ber-izin setuju (canApprove) — dijalankan
  // sebagai pendiri (super_admin) sesuai kebijakan tombol Hapus di UI.
  {
    const page = await sesi('pendiri');
    try {
      await page.goto(`${ORIGIN}/app/bidang/usaha/katalog`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(6000);
      let isi = (await page.textContent('body')) ?? '';
      const identitasTampil = (await page.locator('article').filter({ hasText: produkUji.nama }).count()) > 0;
      // buka dialog konfirmasi — klik tombol Hapus (ConfirmButton) yang aktif sampai dialog tampil
      let dialog = false;
      // Bidik tombol Hapus pada kartu produk uji (kasus D) — jangan produk benih lain.
      const pemicuHapus = page.locator('article').filter({ hasText: produkUji.nama }).locator('button:text-is("Hapus")');
      if (!(await pemicuHapus.count())) {
        await page.reload({ waitUntil: 'load', timeout: 45000 });
        await page.waitForTimeout(6000);
      }
      const jumlah = await pemicuHapus.count();
      for (let k = 0; k < jumlah && !dialog; k++) {
        const tombol = pemicuHapus.nth(k);
        if (await tombol.isDisabled().catch(() => true)) continue;
        await tombol.click({ timeout: 8000 }).catch(() => {});
        await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 5000 })
          .then(() => { dialog = true; }).catch(() => {});
        if (!dialog) await page.keyboard.press('Escape').catch(() => {});
      }
      // konfirmasi
      let produkHilang = false;
      if (dialog) {
        const konfirmasi = page.locator('[role="dialog"] button:has-text("Hapus permanen")');
        if (!(await konfirmasi.count())) {
          console.log('[debug H] isi dialog:', (await page.locator('[role="dialog"]').allInnerTexts()).join(' | ').slice(0, 300));
        }
        await konfirmasi.first().click({ timeout: 8000 });
        for (let i = 0; i < 12; i++) {
          await page.waitForTimeout(1000);
          isi = (await page.textContent('body')) ?? '';
          if ((await page.locator('article').filter({ hasText: produkUji.nama }).count()) === 0) { produkHilang = true; break; }
        }
      }
      const ok = identitasTampil && dialog && produkHilang;
      catat('H', 'Delete — hapus produk + konfirmasi', ok, ok ? 'dialog konfirmasi → produk terhapus' : `dialog=${dialog} identitas=${identitasTampil} hilang=${produkHilang} url=${page.url().slice(-80)}`);
    } catch (error) {
      catat('H', 'Delete — hapus produk + konfirmasi', false, error.message.slice(0, 120));
    } finally {
      await page.close();
    }
  }
  // —— A. Sekretariat: rapat baru ————————————————————————————————
  {
    const page = await sesi('sekretaris');
    try {
      await page.goto(`${ORIGIN}/app/sekretariat/rapat`, { waitUntil: 'load', timeout: 45000 });
      const judul = `Rapat Uji Klik E2E ${Date.now() % 100000}`;
      await page.fill('input[name="title"]', judul);
      await page.fill('input[name="meeting_date"]', isiTanggalISO(7));
      await pilihOpsiPertama(page, 'select[name="meeting_type"]');
      await pilihOpsiPertama(page, 'select[name="unit_key"]');
      await page.fill('input[name="time_label"]', '09.00');
      await page.fill('input[name="location"]', 'Balai Desa Uji');
      await page.click('form:has(input[name="title"]) button:has-text("Simpan")');
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForTimeout(2500);
      const url = page.url();
      const isi = await page.textContent('body');
      const ok = /result=created/.test(url) && isi.includes(judul);
      catat('A', 'Sekretariat — rapat baru', ok, ok ? 'umpan balik ?result=created & judul tampil' : `url=${url.slice(0, 120)} judulTampil=${isi.includes(judul)}`);
    } catch (error) {
      catat('A', 'Sekretariat — rapat baru', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— B. Validasi: form kosong terblokir ————————————————————————
  {
    const page = await sesi('sekretaris');
    try {
      await page.goto(`${ORIGIN}/app/sekretariat/rapat`, { waitUntil: 'load', timeout: 45000 });
      // Klik Simpan pada form yang belum diisi — validasi HTML5 harus
      // mencegah submit (URL tanpa result=, halaman tetap di form).
      await page.click('form:has(input[name="title"]) button:has-text("Simpan")');
      await page.waitForTimeout(1500);
      const url = page.url();
      const ok = !/result=/.test(url) && /sekretariat\/rapat/.test(url);
      catat('B', 'Validasi — submit kosong terblokir', ok, ok ? 'tanpa result= & tetap di form' : `url=${url.slice(0, 120)}`);
    } catch (error) {
      catat('B', 'Validasi — submit kosong terblokir', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— C. Keuangan: tambah akun bagan ————————————————————————————
  {
    const page = await sesi('bendahara');
    try {
      await page.goto(`${ORIGIN}/app/keuangan/bagan-akun`, { waitUntil: 'load', timeout: 45000 });
      const nama = `Akun Uji Klik E2E ${Date.now() % 100000}`;
      // form "Tambah akun baru" dikenali dari #finance-account-type (form edit
      // juga punya account_name — jangan salah sasaran ke form edit).
      await page.fill('#finance-account-code', `1-9${String(Date.now() % 100000).padStart(5, '0')}`);
      await page.fill('#finance-account-name', nama);
      await page.fill('#finance-account-group', 'Uji klik');
      await page.selectOption('#finance-account-type', 'aset').catch(() => {});
      await page.selectOption('#finance-account-normal', 'debit').catch(() => {});
      await page.click('form:has(#finance-account-type) button[type="submit"]');
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForTimeout(2500);
      await page.waitForTimeout(1500);
      const url = page.url();
      const isi = await page.textContent('body');
      const ok = /account-created/.test(url + ' ' + isi) || (isi.includes(nama) && /draf/i.test(isi));
      catat('C', 'Keuangan — tambah akun bagan', ok, ok ? 'akun tersimpan (draf) & tampil' : `url=${url.slice(0, 120)} namaTampil=${isi.includes(nama)} body="${isi.replace(/\s+/g, ' ').slice(0, 100)}"`);
    } catch (error) {
      catat('C', 'Keuangan — tambah akun bagan', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— E. Pengurus: tugas baru (modal client) ————————————————————
  {
    const page = await sesi('admin');
    try {
      await page.goto(`${ORIGIN}/app/pengurus/tugas`, { waitUntil: 'load', timeout: 45000 });
      await page.click('button:has-text("Tugas baru")');
      await page.waitForSelector('input[placeholder="mis. Menyusun draf laporan kegiatan"]', { timeout: 10000 });
      const judul = `Tugas Uji Klik E2E ${Date.now() % 100000}`;
      await page.fill('input[placeholder="mis. Menyusun draf laporan kegiatan"]', judul);
      await page.fill('input[type="date"]:visible', isiTanggalISO(14));
      await page.fill('input[placeholder="Nama atau pihak eksternal"]', 'Penguji E2E').catch(() => {});
      const nilaiTanggal = await page.locator('input[type="date"]:visible').first().inputValue().catch(() => '(?)');
      await page.click('button:has-text("Simpan tugas")');
      let isi = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        isi = (await page.textContent('body')) ?? '';
        if (isi.includes(judul)) break;
      }
      const alerts = await page.locator('p[role="alert"]').allTextContents().catch(() => []);
      const ok = isi.includes(judul);
      catat('E', 'Pengurus — tugas baru (modal)', ok, ok ? 'tugas tampil di daftar' : `tugasTampil=${ok} tanggal="${nilaiTanggal}" alert=${JSON.stringify(alerts.map((t) => t.slice(0, 70)))}`);
    } catch (error) {
      catat('E', 'Pengurus — tugas baru (modal)', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— F. Forum: tulis topik baru ————————————————————————————————
  {
    const page = await sesi('anggota');
    try {
      await page.goto(`${ORIGIN}/forum`, { waitUntil: 'load', timeout: 45000 });
      const judul = `Topik Uji Klik E2E ${Date.now() % 100000}`;
      // input topik kini berupa popup "Mulai Diskusi" (pola baku ModalForm)
      await page.click('button:has-text("Mulai topik diskusi baru")');
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 15000 });
      await page.fill('[role="dialog"] input[placeholder="Contoh: Cara membuat pupuk organik cair dari limbah dapur?"]', judul);
      await page.locator('[role="dialog"] .ProseMirror').first().click();
      await page.keyboard.insertText('Ini adalah topik uji perilaku klik end-to-end. Mohon abaikan.');
      // fitur CMS: sisip tabel lewat toolbar + terapkan sumber HTML
      await page.locator('[role="dialog"] button[aria-label="Sisip tabel"]').click();
      await page.waitForTimeout(500);
      const tabelDalamEditor = await page.locator('[role="dialog"] .ProseMirror table').count();
      await page.locator('[role="dialog"] button[aria-label="Sumber HTML"]').click();
      await page.waitForTimeout(800);
      await page.locator('[role="dialog"] textarea').last().fill('<p>Sumber <strong>HTML</strong> dan <table><tr><th>Kolom</th></tr><tr><td>Isi</td></tr></table></p>');
      await page.locator('[role="dialog"] button:has-text("Terapkan")').click();
      await page.waitForTimeout(500);
      const strongDalamEditor = await page.locator('[role="dialog"] .ProseMirror strong').count();
      console.log(`   [F] tabel=${tabelDalamEditor} sumberHTML-strong=${strongDalamEditor}`);
      await page.locator('[role="dialog"]').locator('button:has-text("Kirim Diskusi")').click();
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.waitForTimeout(3000);
      const isi = await page.textContent('body');
      const ok = isi.includes(judul) && isi.includes('Sumber') && tabelDalamEditor > 0 && strongDalamEditor > 0;
      catat('F', 'Forum — tulis topik', ok, ok ? 'topik tampil' : `topikTampil=${ok} url=${page.url().slice(0, 100)}`);
    } catch (error) {
      catat('F', 'Forum — tulis topik', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— K. Kabar dengan lampiran (tautan + foto) ————————————————————————
  {
    const page = await sesi('sekretaris');
    try {
      await page.goto(`${ORIGIN}/app/beranda`, { waitUntil: 'load', timeout: 45000 });
      const teks = `Kabar Uji Lampiran ${Date.now() % 100000}`;
      await page.fill('textarea[placeholder="Apa yang ingin Anda bagikan kepada komunitas?"]', teks);
      // lampiran tautan
      await page.click('button:has-text("Tautan")');
      await page.fill('input[name="tautan"]', 'https://contoh.org/artikel-kabar-uji');
      // lampiran foto (PNG 1×1 yang sah)
      const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
      await page.locator('input[type="file"][accept*="image"]').setInputFiles({ name: 'foto-uji.png', mimeType: 'image/png', buffer: png1x1 });
      await page.locator('img[alt="Pratinjau foto 1"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.click('button:has-text("Terbitkan")');
      let sukses = false;
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Kabar Anda sudah tayang')) { sukses = true; break; }
      }
      await page.waitForTimeout(1500);
      const isi = (await page.textContent('body')) ?? '';
      const fotoDiFeed = await page.locator('article img[src*="/api/files/"]').count();
      const ok = sukses && isi.includes(teks) && isi.includes('contoh.org') && fotoDiFeed > 0;
      // Petunjuk diagnosis untuk temuan terbuka: sorot pesan aksi yang tampil.
      const petunjuk = (isi.match(/Kabar[^.\n]{0,70}\.|Tunggu[^.\n]{0,70}\.|Kategori[^.\n]{0,70}\.|belum[^.\n]{0,70}\./) ?? ['-'])[0];
      catat('K', 'Kabar + tautan & foto', ok, ok ? 'lampiran tampil di feed' : `sukses=${sukses} teks=${isi.includes(teks)} tautan=${isi.includes('contoh.org')} foto=${fotoDiFeed} pesan="${petunjuk}"`);
    } catch (error) {
      catat('K', 'Kabar + tautan & foto', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— L. Pendiri memoderasi konten miliknya sendiri (panel moderasi) ——————
  {
    const page = await sesi('pendiri');
    try {
      await page.goto(`${ORIGIN}/forum`, { waitUntil: 'load', timeout: 45000 });
      const judul = `Topik Uji Pendiri ${Date.now() % 100000}`;
      await page.click('button:has-text("Mulai topik diskusi baru")');
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 15000 });
      await page.fill('[role="dialog"] input[placeholder="Contoh: Cara membuat pupuk organik cair dari limbah dapur?"]', judul);
      await page.locator('[role="dialog"] .ProseMirror').first().click();
      await page.keyboard.insertText('Topik uji swa-moderasi pendiri. Mohon abaikan.');
      await page.locator('[role="dialog"]').locator('button:has-text("Kirim Diskusi")').click();
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await page.locator('text=Moderasi pengurus').waitFor({ state: 'visible', timeout: 20000 });
      // Kebijakan (ARsitektur Komunitas §7.4 + penjaga 0069, asas creator≠verifier):
      // moderator TIDAK memoderasi konten sendiri — swa-moderasi wajib DITOLAK.
      await page.click('button:has-text("Terbitkan")');
      let suksesTerbit = false;
      let guardTerbit = false;
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Keputusan moderasi tersimpan.')) { suksesTerbit = true; break; }
        if (isi.includes('memoderasi konten miliknya sendiri')) { guardTerbit = true; break; }
      }
      // lalu coba Hapus lewat panel moderasi — juga harus tertolak penjaga yang sama.
      await page.locator('div:has(> p:text-is("Moderasi pengurus"))').locator('button:has-text("Hapus")').first().click();
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[role="dialog"] button:has-text("Ya, hapus")').click();
      let suksesHapus = false;
      let guardHapus = guardTerbit;
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        const jumlah = isi.split('Keputusan moderasi tersimpan.').length - 1;
        if (jumlah >= 1 || isi.includes('Topik dihapus.')) { suksesHapus = true; break; }
        if (isi.includes('memoderasi konten miliknya sendiri')) { guardHapus = true; break; }
      }
      const isiAkhir = (await page.textContent('body')) ?? '';
      const topikMasihAda = isiAkhir.includes(judul);
      // Kebijakan benar = swa-moderasi DITOLAK penjaga, konten tidak diubah.
      const ok = !suksesTerbit && !suksesHapus && guardTerbit && guardHapus && topikMasihAda;
      catat('L', 'Pendiri — swa-moderasi DITOLAK (creator≠verifier)', ok, ok ? 'penjaga menolak Terbitkan & Hapus konten sendiri' : `terbit=${suksesTerbit} hapus=${suksesHapus} guardTerbit=${guardTerbit} guardHapus=${guardHapus} topikAda=${topikMasihAda}`);
    } catch (error) {
      catat('L', 'Pendiri — moderasi konten sendiri', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— M. Penulis sunting + hapus kabar miliknya sendiri ————————————————————
  {
    const page = await sesi('admin');
    try {
      await page.goto(`${ORIGIN}/app/beranda`, { waitUntil: 'load', timeout: 45000 });
      const teks = `Kabar Uji Sunting ${Date.now() % 100000}`;
      await page.fill('textarea[placeholder="Apa yang ingin Anda bagikan kepada komunitas?"]', teks);
      await page.click('button:has-text("Terbitkan")');
      let tayang = false;
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        if (isi.includes('Kabar Anda sudah tayang') && isi.includes(teks)) { tayang = true; break; }
      }
      // sunting lewat popup
      await page.locator('button:has-text("Sunting")').first().click();
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 10000 });
      const teksBaru = `${teks} (revisi)`;
      await page.locator('[role="dialog"] textarea[name="isi"]').fill(teksBaru);
      await page.locator('[role="dialog"] button:has-text("Simpan perubahan")').click();
      let tersimpan = false;
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        if (isi.includes(teksBaru)) { tersimpan = true; break; }
      }
      // hapus lewat konfirmasi dialog (tombol Hapus milik kabar yang sama)
      await page.locator('article', { hasText: teksBaru }).locator('button:has-text("Hapus")').first().click();
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[role="dialog"] button:has-text("Ya, hapus")').click();
      let terhapus = false;
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(1000);
        const isi = (await page.textContent('body')) ?? '';
        if (!isi.includes(teksBaru)) { terhapus = true; break; }
      }
      const ok = tayang && tersimpan && terhapus;
      catat('M', 'Penulis — sunting + hapus kabar', ok, ok ? 'sunting & hapus konten sendiri sukses' : `tayang=${tayang} simpan=${tersimpan} hapus=${terhapus}`);
    } catch (error) {
      catat('M', 'Penulis — sunting + hapus kabar', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— N. Favorit profil + Laporkan akun + tindak pengurus ——————————————————
  {
    const page = await sesi('anggota');
    try {
      await page.goto(`${ORIGIN}/app/daftar-anggota`, { waitUntil: 'load', timeout: 45000 });
      // favoritkan kartu pertama
      await page.locator('button[aria-label^="Simpan"]').first().click();
      let favorit = false;
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(1000);
        if ((await page.locator('button[aria-label*="dari favorit"]').count()) > 0) { favorit = true; break; }
      }
      // daftar Favorit memuat kartu tersebut
      await page.goto(`${ORIGIN}/app/daftar-anggota?tab=favorit`, { waitUntil: 'load', timeout: 45000 });
      const diTabFavorit = (await page.locator('button[aria-label*="dari favorit"]').count()) > 0;
      // laporkan akun dari profil publik
      await page.locator('a[aria-label^="Profil "]').first().click();
      await page.waitForLoadState('load');
      await page.locator('button:has-text("Laporkan akun")').first().click();
      await page.locator('[role="dialog"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[role="dialog"] select[name="alasan"]').selectOption('lainnya');
      await page.locator('[role="dialog"] textarea[name="detail"]').fill('Uji alur laporan otomatis.');
      await page.locator('[role="dialog"] button:has-text("Kirim laporan")').click();
      let laporOk = false;
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(1000);
        const dialog = await page.locator('[role="dialog"]').count();
        const isi = (await page.textContent('body')) ?? '';
        if (dialog === 0 || isi.includes('sudah terkirim')) { laporOk = true; break; }
      }
      await page.close();
      // pengurus menindak laporan
      const admin = await sesi('admin');
      await admin.goto(`${ORIGIN}/app/pengurus/laporan-akun`, { waitUntil: 'load', timeout: 45000 });
      let terlihat = ((await admin.textContent('body')) ?? '').includes('Lainnya');
      await admin.locator('button:has-text("Proses")').first().click();
      let diproses = false;
      for (let i = 0; i < 10; i++) {
        await admin.waitForTimeout(1000);
        const isi = (await admin.textContent('body')) ?? '';
        if (isi.includes('Laporan sedang diproses.') || isi.includes('Diproses')) { diproses = true; break; }
      }
      await admin.locator('button:has-text("Selesai")').first().click();
      let selesai = false;
      for (let i = 0; i < 10; i++) {
        await admin.waitForTimeout(1000);
        const isi = (await admin.textContent('body')) ?? '';
        if (isi.includes('Laporan ditandai selesai.') || isi.includes('Selesai')) { selesai = true; break; }
      }
      await admin.close();
      const ok = favorit && diTabFavorit && laporOk && terlihat && diproses && selesai;
      catat('N', 'Favorit + Laporkan akun + tindak pengurus', ok,
        ok ? 'favorit → laporan → tindak pengurus sukses'
          : `favorit=${favorit} tab=${diTabFavorit} lapor=${laporOk} lihat=${terlihat} proses=${diproses} selesai=${selesai}`);
    } catch (error) {
      catat('N', 'Favorit + Laporkan akun + tindak pengurus', false, error.message.slice(0, 120));
    }
    await page.close().catch(() => {});
  }

  // —— O. Penugasan Peran (SK): saran nama + SK otomatis + ubah peran 1 klik ——
  {
    const page = await sesi('admin');
    try {
      // Benih: (1) sumber "satu berkas SK" terakhir untuk prefill; (2) orang
      // komunitas berakun untuk pencarian pintar + penugasan langsung.
      await db.db.query(`INSERT INTO v9.role_assignments(organization_id, user_id, role_key, scope_kind, conditions, valid_from)
        SELECT $1, u.id, 'field_staff', 'organization', jsonb_build_object('sk_nomor','01/SK-UJI/XII/2026','sk_tanggal','2026-12-01'), current_date
        FROM v9.user_accounts u WHERE u.email='sekretaris@example.test'`, [db.org]);
      await db.db.query("INSERT INTO v9.people(full_name, phone, email) VALUES('Siti Penugasan Uji', '081200000001', 'siti-penugasan@example.test')");
      await db.db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash, status, must_change_password, email_verified_at) SELECT id, 'siti-penugasan@example.test', 'x', 'active', false, now() FROM v9.people WHERE full_name='Siti Penugasan Uji' LIMIT 1");
      await db.db.query("INSERT INTO v9.memberships(organization_id, person_id, unit_id, member_number, status, valid_from) SELECT $1, p.id, NULL, 'KWT-UJI-PENUGASAN-O', 'active', current_date FROM v9.people p WHERE p.full_name='Siti Penugasan Uji'", [db.org]);

      await page.goto(`${ORIGIN}/app/pengurus/penugasan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('form:has(input[name="nama"]) input[name="sk_nomor"]', { timeout: 10000 });
      // (a) Nomor & tanggal SK terisi otomatis dari berkas SK terakhir; masa tugas mulai hari ini
      const skNomor = await page.locator('form:has(input[name="nama"]) input[name="sk_nomor"]').inputValue();
      const skTanggal = await page.locator('form:has(input[name="nama"]) input[name="sk_tanggal"]').inputValue();
      const validFrom = await page.locator('form:has(input[name="nama"]) input[name="valid_from"]').inputValue();
      const skOtomatis = skNomor === '01/SK-UJI/XII/2026' && skTanggal === '2026-12-01' && /^\d{4}-\d{2}-\d{2}$/.test(validFrom);

      // (c) Pencarian pintar nama → pilih saran → email & WhatsApp terisi otomatis
      await page.fill('form:has(input[name="nama"]) input[name="nama"]', 'Siti Penugasan');
      await page.locator('form:has(input[name="nama"]) button:has-text("siti-penugasan@example.test")').first().click({ timeout: 8000 });
      const emailTerisi = await page.locator('form:has(input[name="nama"]) input[name="email"]').inputValue();
      const teleponTerisi = await page.locator('form:has(input[name="nama"]) input[name="telepon"]').inputValue();
      const autofill = emailTerisi === 'siti-penugasan@example.test' && teleponTerisi === '081200000001';

      // Tambah pengurus → penugasan langsung aktif + isian SK tersimpan
      await page.locator('form:has(input[name="nama"]) select[name="role_key"]').selectOption('secretary');
      await page.locator('form:has(input[name="nama"]) button[type="submit"]').click();
      let urlSimpan = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        urlSimpan = page.url();
        if (urlSimpan.includes('result=')) break;
      }
      await page.waitForTimeout(1500);
      const skTersimpan = await db.db.query(`SELECT ra.conditions->>'sk_nomor' AS sk FROM v9.role_assignments ra
        INNER JOIN v9.user_accounts u ON u.id = ra.user_id
        WHERE u.email='siti-penugasan@example.test' AND ra.role_key='secretary' AND ra.is_active=true`);
      const simpanOk = urlSimpan.includes('result=') && skTersimpan.rows?.[0]?.sk === '01/SK-UJI/XII/2026';

      // (b) Ubah peran 1 klik — isian SK tidak tersentuh, jejak audit tercatat
      const baris = page.locator('tr', { hasText: 'Siti Penugasan Uji' });
      await baris.locator('form:has(button:text-is("Tetapkan")) select[name="role_key"]').selectOption('treasurer');
      await baris.locator('button:text-is("Tetapkan")').click();
      let urlUbah = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        urlUbah = page.url();
        if (urlUbah.includes('role-updated')) break;
      }
      const isiAkhir = (await page.textContent('body')) ?? '';
      const setelahUbah = await db.db.query(`SELECT ra.role_key, ra.conditions->>'sk_nomor' AS sk,
        (SELECT count(*)::int FROM v9.audit_events ae WHERE ae.action='role_assignment.updated') AS audit
        FROM v9.role_assignments ra INNER JOIN v9.user_accounts u ON u.id = ra.user_id
        WHERE u.email='siti-penugasan@example.test' AND ra.is_active=true`);
      const ubahOk = urlUbah.includes('role-updated') && isiAkhir.includes('Peran kepengurusan diperbarui')
        && setelahUbah.rows?.[0]?.role_key === 'treasurer' && setelahUbah.rows?.[0]?.sk === '01/SK-UJI/XII/2026'
        && Number(setelahUbah.rows?.[0]?.audit) >= 1;

      const ok = skOtomatis && autofill && simpanOk && ubahOk;
      catat('O', 'Penugasan Peran (SK) — saran nama + SK otomatis + ubah peran', ok,
        ok ? 'SK terisi otomatis, saran mengisi data, ubah peran 1 klik tersimpan'
          : `skOtomatis=${skOtomatis} autofill=${autofill} simpan=${simpanOk} ubah=${ubahOk}`);
    } catch (error) {
      catat('O', 'Penugasan Peran (SK) — saran nama + SK otomatis + ubah peran', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— R. Perbarui isian SK (satu berkas) ————————————————————————————————————
  {
    const page = await sesi('admin');
    try {
      await page.goto(`${ORIGIN}/app/pengurus/penugasan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('form:has(select[name="sasaran"]) select[name="sasaran"]', { timeout: 10000 });
      await page.fill('form:has(select[name="sasaran"]) input[name="sk_nomor"]', '02/SK-UJI/XII/2026');
      await page.fill('form:has(select[name="sasaran"]) input[name="sk_tanggal"]', '2026-12-15');
      await page.locator('form:has(select[name="sasaran"]) select[name="sasaran"]').selectOption('all');
      await page.locator('form:has(select[name="sasaran"]) button[type="submit"]').click();
      let urlSk = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        urlSk = page.url();
        if (urlSk.includes('sk-updated')) break;
      }
      const isi = (await page.textContent('body')) ?? '';
      const skBaru = await db.db.query(`SELECT ra.conditions->>'sk_nomor' AS sk FROM v9.role_assignments ra
        INNER JOIN v9.user_accounts u ON u.id = ra.user_id
        WHERE u.email='siti-penugasan@example.test' AND ra.is_active=true`);
      const ok = urlSk.includes('sk-updated') && isi.includes('Isian SK diperbarui')
        && skBaru.rows?.[0]?.sk === '02/SK-UJI/XII/2026';
      catat('R', 'Penugasan Peran — perbarui isian SK (satu berkas)', ok,
        ok ? 'SK baru terapkan ke semua penugasan aktif + umpan balik benar'
          : `url=${urlSk.slice(-60)} sk=${skBaru.rows?.[0]?.sk}`);
    } catch (error) {
      catat('R', 'Penugasan Peran — perbarui isian SK (satu berkas)', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— P. Penugasan Peran aman di layar mobile (390px) ————————————————————
  {
    const page = await sesi('admin');
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${ORIGIN}/app/pengurus/penugasan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('form:has(input[name="nama"]) input[name="nama"]', { timeout: 10000 });
      const ukuran = await page.evaluate(() => ({
        lebarDokumen: document.documentElement.scrollWidth,
        lebarLayar: window.innerWidth,
      }));
      const adaBaris = await page.locator('form:has(button:text-is("Tetapkan"))').count();
      const kotak = adaBaris ? await page.locator('form:has(button:text-is("Tetapkan")) select').first().boundingBox() : { width: 0 };
      const skTerlihat = await page.locator('form:has(input[name="nama"]) input[name="sk_nomor"]').isVisible();
      const ok = ukuran.lebarDokumen <= ukuran.lebarLayar + 2 && (kotak?.width ?? 999) <= 390 && skTerlihat;
      catat('P', 'Penugasan Peran — aman di layar mobile 390px', ok,
        ok ? 'tanpa luapan horizontal + kendali baris muat'
          : `lebarDokumen=${ukuran.lebarDokumen} lebarLayar=${ukuran.lebarLayar} lebarKendali=${kotak?.width} baris=${adaBaris}`);
    } catch (error) {
      catat('P', 'Penugasan Peran — aman di layar mobile 390px', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— Q. Footer menyingkir HANYA saat mengetik (mobile) ————————————————————
  {
    const page = await sesi('admin');
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${ORIGIN}/app/pengurus/penugasan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('form:has(input[name="nama"]) input[name="nama"]', { timeout: 10000 });
      // Gulir ke dasar pane agar footer muncul (aturan: tampil di < 8px) —
      // ulangi sampai tampil: tinggi halaman masih berubah saat hidrasi.
      const footer = page.locator('div.sb-main-col.shrink-0').first();
      const kelas = async () => (await footer.getAttribute('class')) ?? '';
      const footerTampil = async () => (await kelas()).includes('max-h-40');
      let tampilAwal = false;
      for (let i = 0; i < 10 && !tampilAwal; i++) {
        await page.evaluate(() => {
          const pane = document.querySelector('div.sb-main-col.overflow-y-auto');
          if (pane) pane.scrollTo({ top: pane.scrollHeight });
        });
        await page.waitForTimeout(500);
        tampilAwal = await footerTampil();
      }

      // Fokus kolom pencarian TANPA menggulir (preventScroll) → footer
      // MENYINGKIR karena benar-benar mengetik.
      await page.evaluate(() => {
        const el = document.querySelector('form input[name="nama"]');
        el?.focus({ preventScroll: true });
      });
      await page.waitForTimeout(400);
      const hilangSaatMengetik = !(await footerTampil());

      // Lepaskan fokus → footer KEMBALI (masih di dasar pane)
      await page.evaluate(() => { document.activeElement?.blur?.(); });
      await page.waitForTimeout(400);
      const tampilKembali = await footerTampil();

      // Fokus tombol "Tetapkan" TANPA menggulir → footer TETAP tampil
      await page.evaluate(() => {
        const tombol = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Tetapkan');
        tombol?.focus({ preventScroll: true });
      });
      await page.waitForTimeout(400);
      const tetapSaatTombol = await footerTampil();

      const ok = tampilAwal && hilangSaatMengetik && tampilKembali && tetapSaatTombol;
      catat('Q', 'Footer menyingkir hanya saat mengetik (mobile)', ok,
        ok ? 'tampil di dasar → sembunyi saat mengetik → kembali → tetap saat tombol difokus'
          : `tampilAwal=${tampilAwal} hilangSaatMengetik=${hilangSaatMengetik} tampilKembali=${tampilKembali} tetapSaatTombol=${tetapSaatTombol}`);
    } catch (error) {
      catat('Q', 'Footer menyingkir hanya saat mengetik (mobile)', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— S. Batalkan undangan aktivasi (konfirmasi + undangan mati + hilang) ——
  {
    const page = await sesi('admin');
    try {
      // Benih: undangan terbuka untuk orang tanpa akun — muncul di daftar
      // "Menunggu aktivasi akun". Tidak ada email yang dikirim pada kasus ini.
      await db.db.query("INSERT INTO v9.people(full_name, email) VALUES('Dewi Pembatalan Uji', 'dewi-batal@example.test')");
      await db.db.query("INSERT INTO v9.memberships(organization_id, person_id, unit_id, member_number, status, valid_from) SELECT $1, p.id, NULL, 'KWT-UJI-BATAL', 'active', current_date FROM v9.people p WHERE p.full_name='Dewi Pembatalan Uji'", [db.org]);
      await db.db.query(`INSERT INTO v9.member_portal_invitations(organization_id, membership_id, email, token_hash, created_by, delivery_method, pending_assignment, smtp_accepted_at)
        SELECT $1, m.id, 'dewi-batal@example.test', repeat('7', 64), u.id, 'email',
          jsonb_build_object('role_key','treasurer','scope_kind','organization','scope_unit_id','','valid_from',current_date::text,'valid_until','','sk_nomor','03/SK-UJI/XII/2026','sk_tanggal','2026-12-15','catatan',''), now()
        FROM v9.memberships m, v9.user_accounts u
        WHERE m.member_number='KWT-UJI-BATAL' AND u.email='sekretaris@example.test'`, [db.org]);

      await page.goto(`${ORIGIN}/app/pengurus/penugasan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('text=Menunggu aktivasi akun', { timeout: 10000 });

      // (a) Dialog konfirmasi menjaga — belum terkirim apa pun sebelum disetujui
      await page.locator('form:has(button:text-is("Batalkan undangan")) button:text-is("Batalkan undangan")').click({ timeout: 8000 });
      await page.waitForSelector('button:text-is("Ya, batalkan undangan")', { timeout: 5000 });
      const sebelum = await db.db.query("SELECT (revoked_at IS NOT NULL) AS batal FROM v9.member_portal_invitations WHERE email='dewi-batal@example.test'");
      const dialogJaga = sebelum.rows?.[0]?.batal === false;

      // (b) Setuju → undangan revoked, umpan balik benar, hilang dari daftar
      await page.locator('button:text-is("Ya, batalkan undangan")').click();
      let urlBatal = '';
      for (let i = 0; i < 15; i++) {
        await page.waitForTimeout(1000);
        urlBatal = page.url();
        if (urlBatal.includes('invitation-revoked')) break;
      }
      await page.waitForTimeout(1500);
      const sesudah = await db.db.query("SELECT (revoked_at IS NOT NULL) AS batal FROM v9.member_portal_invitations WHERE email='dewi-batal@example.test'");
      const isi = (await page.textContent('body')) ?? '';
      const hilang = (await page.locator('li:has-text("Dewi Pembatalan Uji")').count()) === 0;
      const ok = dialogJaga && urlBatal.includes('invitation-revoked') && isi.includes('Undangan dibatalkan')
        && sesudah.rows?.[0]?.batal === true && hilang;
      catat('S', 'Penugasan Peran — batalkan undangan aktivasi', ok,
        ok ? 'dialog konfirmasi menjaga, undangan dibatalkan, hilang dari daftar menunggu'
          : `dialogJaga=${dialogJaga} url=${urlBatal.slice(-50)} batal=${sesudah.rows?.[0]?.batal} hilang=${hilang}`);
    } catch (error) {
      catat('S', 'Penugasan Peran — batalkan undangan aktivasi', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— T. Pengaturan — status personal, privasi per bagian, hapus sosial massal ——
  {
    const page = await sesi('anggota');
    try {
      // Benih hubungan sosial nyata untuk dikelola massal. Kunci orang lewat
      // user_accounts (email unik) — people.email bisa kembar sehingga kueri
      // per-email tidak deterministik.
      const idOrang = (await db.db.query("SELECT u.person_id AS id FROM v9.user_accounts u WHERE u.email='anggota@example.test'")).rows[0].id;
      await db.db.query("INSERT INTO komunitas.ikuti_pengguna(pengikut_id, diikuti_id) SELECT a.id, s.id FROM v9.user_accounts a, v9.user_accounts s WHERE a.email='anggota@example.test' AND s.email='sekretaris@example.test' AND NOT EXISTS (SELECT 1 FROM komunitas.ikuti_pengguna existing WHERE existing.pengikut_id=a.id AND existing.diikuti_id=s.id)");
      await db.db.query("INSERT INTO komunitas.favorit_profil(pemilik_id, target_id) SELECT a.id, b.id FROM v9.user_accounts a, v9.user_accounts b WHERE a.email='anggota@example.test' AND b.email='bendahara@example.test' ON CONFLICT DO NOTHING");
      await db.db.query("INSERT INTO v9.person_interests(organization_id, person_id, interest_key, interest_label) SELECT o.id, $1, 'berkebun', 'Berkebun' FROM v9.organizations o WHERE o.slug='srikandi-buana' ON CONFLICT DO NOTHING", [idOrang]);

      await page.goto(`${ORIGIN}/app/pengaturan`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('#status-personal', { timeout: 15000 });

      // (a) Status personal — tunggu hidrasi (kontrol React), simpan, cek basis
      //     data. Balapan hidrasi terbukti membuat simpan pertama meleset → ulang sekali.
      let statusSimpan = null;
      for (let percobaan = 0; percobaan < 2 && statusSimpan !== 'Panen raya minggu ini'; percobaan++) {
        await page.waitForTimeout(1200);
        await page.fill('#status-personal', '');
        await page.fill('#status-personal', 'Panen raya minggu ini');
        const tombolSimpan = page.locator('button:text-is("Simpan status")');
        for (let i = 0; i < 12 && (await tombolSimpan.isDisabled()); i++) await page.waitForTimeout(400);
        await tombolSimpan.click();
        await page.waitForSelector('text=Tersimpan', { timeout: 8000 }).catch(() => {});
        for (let i = 0; i < 12; i++) {
          const cek = await db.db.query("SELECT status_personal FROM v9.person_profiles WHERE person_id=$1", [idOrang]);
          statusSimpan = cek.rows?.[0]?.status_personal ?? null;
          if (statusSimpan === 'Panen raya minggu ini') break;
          await page.waitForTimeout(500);
        }
      }

      // (b) Privasi per bagian — matikan "Tampilkan minat" → auto-simpan
      await page.locator('label:has-text("Tampilkan minat") input[type="checkbox"]').click();
      let minatMati = false;
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(500);
        const cek = await db.db.query("SELECT tampilkan_minat FROM v9.person_profiles WHERE person_id=$1", [idOrang]);
        if (cek.rows?.[0]?.tampilkan_minat === false) { minatMati = true; break; }
      }

      // (c) Kelola sosial massal — pilih semua pada tiap grup lalu hapus
      // Tombol berubah label menjadi "Kosongkan pilihan" setelah diklik —
      // selalu bidik sisa tombol "Pilih semua" dari awal agar tidak meleset.
      for (let guard = 0; guard < 6; guard++) {
        const sisa = page.locator('button:text-is("Pilih semua")');
        if ((await sisa.count()) === 0) break;
        await sisa.nth(0).click();
      }
      await page.locator('button:has-text("Hapus pilihan")').click();
      await page.waitForSelector('button:text-is("Ya, hapus")', { timeout: 5000 });
      await page.locator('button:text-is("Ya, hapus")').click();
      let massalBersih = false;
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(500);
        const cek = await db.db.query("SELECT (SELECT count(*) FROM komunitas.ikuti_pengguna ip INNER JOIN v9.user_accounts u ON u.id=ip.pengikut_id WHERE u.email='anggota@example.test')::int + (SELECT count(*) FROM komunitas.favorit_profil fp INNER JOIN v9.user_accounts u2 ON u2.id=fp.pemilik_id WHERE u2.email='anggota@example.test')::int AS n");
        if (cek.rows?.[0]?.n === 0) { massalBersih = true; break; }
      }
      const riwayat = await db.db.query("SELECT count(*)::int AS n FROM komunitas.riwayat_sosial rs INNER JOIN v9.user_accounts u ON u.id=rs.user_id WHERE u.email='anggota@example.test' AND rs.aksi IN ('berhenti_ikuti_pengguna','hapus_favorit_profil')");
      // (d) Profil publik patuh privasi: status tampil untuk semua, bagian
      //     tersembunyi berpesan jujur, isinya tidak bocor; pemilik melihat semua.
      // Konteks baru pada browser kasus yang sama — tanpa proses chromium baru
      // (peluncuran browser per-pengamat terbukti kehabisan sumber daya).
      const konteksPengamat = await page.context().browser().newContext({ extraHTTPHeaders: { origin: ORIGIN } });
      await konteksPengamat.addCookies([{ name: 'sb_v9_session', value: SESSION_TOKENS.sekretaris, url: ORIGIN }]);
      const pagePengamat = await konteksPengamat.newPage();
      const resPengamat = await pagePengamat.goto(`${ORIGIN}/app/anggota/profil/${idOrang}?tab=keterampilan`, { waitUntil: 'load', timeout: 45000 });
      let isiPengamat = '';
      for (let i = 0; i < 15; i++) {
        isiPengamat = (await pagePengamat.textContent('body')) ?? '';
        if (isiPengamat.includes('Panen raya minggu ini')) break;
        await pagePengamat.waitForTimeout(1000);
      }
      const urlPengamat = pagePengamat.url();
      const httpPengamat = resPengamat?.status() ?? 0;
      await konteksPengamat.close();
      await page.goto(`${ORIGIN}/app/anggota/profil/${idOrang}?tab=keterampilan`, { waitUntil: 'load', timeout: 45000 });
      let isiPemilik = (await page.textContent('body')) ?? '';
      for (let i = 0; i < 15 && !isiPemilik.includes('Panen raya minggu ini'); i++) {
        await page.waitForTimeout(1000);
        isiPemilik = (await page.textContent('body')) ?? '';
      }
      const pesanSembunyi = 'Bagian ini disembunyikan pemiliknya.';
      const profilPengamat = isiPengamat.includes('Panen raya minggu ini') && isiPengamat.includes(pesanSembunyi) && !isiPengamat.includes('Berkebun');
      const profilPemilik = isiPemilik.includes('Berkebun') && !isiPemilik.includes(pesanSembunyi);

      const ok = statusSimpan === 'Panen raya minggu ini' && minatMati && massalBersih && riwayat.rows?.[0]?.n >= 2 && profilPengamat && profilPemilik;
      catat('T', 'Pengaturan — status personal, privasi bagian, hapus sosial massal', ok,
        ok ? 'status tersimpan, minat disembunyikan, hubungan terpilih terhapus + tercatat, profil patuh privasi'
          : `status=${statusSimpan} minatMati=${minatMati} massalBersih=${massalBersih} riwayat=${riwayat.rows?.[0]?.n} http=${httpPengamat} url=${urlPengamat.slice(-46)} statusTampil=${isiPengamat.includes('Panen raya minggu ini')} pesan=${isiPengamat.includes(pesanSembunyi)} bocor=${isiPengamat.includes('Berkebun')} pemilikStatus=${isiPemilik.includes('Panen raya minggu ini')} pemilikBerkebun=${isiPemilik.includes('Berkebun')} pemilikPesan=${isiPemilik.includes(pesanSembunyi)}`);
    } catch (error) {
      catat('T', 'Pengaturan — status personal, privasi bagian, hapus sosial massal', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  // —— U. Riwayat sosial tampil & alamat sekretariat lama mengalihkan ——
  {
    const page = await sesi('admin');
    try {
      await db.db.query("INSERT INTO komunitas.riwayat_sosial(user_id, aksi, target_jenis, target_id, target_label) SELECT id, 'ikuti_pengguna', 'pengguna', id, 'Siti Aminah' FROM v9.user_accounts WHERE email='admin@example.test'");

      await page.goto(`${ORIGIN}/app/sekretariat/anggota`, { waitUntil: 'load', timeout: 45000 });
      const urlKan = page.url();
      await page.goto(`${ORIGIN}/app/sekretariat/anggota/akses`, { waitUntil: 'load', timeout: 45000 });
      const urlAkses = page.url();

      await page.goto(`${ORIGIN}/app/riwayat`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForSelector('text=Riwayat sosial', { timeout: 15000 });
      const isi = (await page.textContent('body')) ?? '';
      const ok = urlKan.includes('/app/sekretariat/keanggotaan') && urlAkses.includes('/app/sekretariat/keanggotaan/akses')
        && isi.includes('Riwayat sosial') && isi.includes('Siti Aminah');
      catat('U', 'Riwayat — seksi sosial tampil & alamat lama mengalihkan', ok,
        ok ? 'redirect permanen /anggota→/keanggotaan dan peristiwa sosial tampil'
          : `urlKan=${urlKan.slice(-40)} urlAkses=${urlAkses.slice(-40)} sosial=${isi.includes('Riwayat sosial')} label=${isi.includes('Siti Aminah')}`);
    } catch (error) {
      catat('U', 'Riwayat — seksi sosial tampil & alamat lama mengalihkan', false, error.message.slice(0, 120));
    }
    await page.close();
  }

  for (const b of browserKasus) await b.close().catch(() => {});
  await browser.close();

  const gagal = results.filter((r) => !r.ok);
  console.log(`\n${results.length - gagal.length}/${results.length} kasus lulus.`);
  if (gagal.length) {
    console.error(`FAIL test-form-interactions: ${gagal.length} kasus gagal — ${gagal.map((r) => r.id).join(', ')}.`);
    process.exitCode = 1;
  } else {
    console.log('PASS test-form-interactions: interaksi end-to-end (CRUD, share, print, validasi) per modul berperilaku benar.');
  }
} finally {
  try { next?.kill(); } catch { /* sudah mati */ }
  await new Promise((r) => setTimeout(r, 300));
  try { await db.stop(); } catch { /* sudah mati */ }
}
