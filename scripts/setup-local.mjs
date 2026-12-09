import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

// No network, database connection, migration, account creation or secret lookup.
const target = resolve('.env.local');
if (existsSync(target)) {
  console.log('[local:setup] .env.local sudah ada; tidak ditimpa.');
} else {
  const sample = readFileSync(resolve('env.sample'), 'utf8');
  const content = sample
    .replace(/^V9_HASH_PEPPER=$/m, `V9_HASH_PEPPER=${randomBytes(32).toString('hex')}`)
    .replace(/^CRON_SECRET=$/m, `CRON_SECRET=${randomBytes(32).toString('hex')}`);
  try {
    writeFileSync(target, content, { flag: 'wx', mode: 0o600 });
    console.log('[local:setup] .env.local dibuat dengan secret lokal acak (tidak ditampilkan).');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.log('[local:setup] .env.local sudah dibuat proses lain; tidak ditimpa.');
  }
}
console.log('[local:setup] Isi V9_DATABASE_URL dengan Neon development V9, lalu npm run local:check dan npm run dev. Tidak ada migrasi dijalankan.');
