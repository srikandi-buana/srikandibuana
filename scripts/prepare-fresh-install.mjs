import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { freshInstallSql } from './fresh-install-schema.mjs';

// Offline generator only: never reads owner credentials or connects to Neon.
const host = (process.env.V9_INSTALL_HOST || '').trim();
const database = (process.env.V9_INSTALL_DATABASE || 'neondb').trim();
const origin = (process.env.V9_INSTALL_ORIGIN || '').trim();
if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/.test(host) || !/^[a-zA-Z0-9_-]{1,63}$/.test(database)) {
  console.error('Isi host Neon dan nama database pada .env.install.local. Lihat INSTALL-BARU.md.');
  process.exit(1);
}
if (origin) {
  const u = new URL(origin);
  if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error('Origin wajib HTTPS tanpa path/query.');
}
if (existsSync('.env.local') || existsSync('.install/neon-fresh.sql')) {
  console.error('Dibatalkan: .env.local atau .install/neon-fresh.sql sudah ada. Tidak menimpa secret. Ikuti bagian pemulihan INSTALL-BARU.md.');
  process.exit(1);
}
const password = randomBytes(32).toString('hex');
const connection = `postgresql://v9_app:${password}@${host}/${database}?sslmode=require`;
const sample = readFileSync(new URL('../env.sample', import.meta.url), 'utf8');
const values = {
  V9_DATABASE_URL: connection,
  V9_HASH_PEPPER: randomBytes(32).toString('hex'),
  CRON_SECRET: randomBytes(32).toString('hex'),
  APP_URL: origin || 'http://localhost:3000',
  MEMBER_ACTIVATION_ORIGIN: origin,
  DOCUMENT_VERIFICATION_ORIGIN: origin,
};
let content = sample;
for (const [key, value] of Object.entries(values)) content = content.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);
mkdirSync('.install', { recursive: true, mode: 0o700 });
writeFileSync('.install/neon-fresh.sql', freshInstallSql(password), { flag: 'wx', mode: 0o600 });
try {
  writeFileSync('.env.local', content, { flag: 'wx', mode: 0o600 });
} catch (error) {
  // Do not leave a password-bearing orphan if the env write fails.
  rmSync('.install/neon-fresh.sql');
  throw error;
}
console.log('SIAP: .install/neon-fresh.sql dan .env.local dibuat. Tidak ada koneksi database atau perubahan remote.');
console.log('BERIKUTNYA: jalankan SELURUH SQL tersebut sekali di Neon SQL Editor database BARU sebagai owner. Lalu buat admin sesuai INSTALL-BARU.md.');
console.log('File SQL dan env berisi secret: jangan commit/unggah/kirim ke chat. Jangan gunakan local:setup untuk instalasi baru ini.');
