import { existsSync } from 'node:fs';
import nextEnv from '@next/env';
const major = Number(process.versions.node.split('.')[0]);
let failed = false;
const check = (ok, message) => { console.log(`${ok ? 'OK' : 'PERLU DIISI'}: ${message}`); if (!ok) failed = true; };
check(major >= 22 && major < 27, 'Node.js 22/24 LTS direkomendasikan untuk paket lokal');
check(existsSync('.env.local'), '.env.local tersedia (npm run local:setup)');
// Match Next.js development loading rules; do not print env contents.
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const env = process.env;
let validUrl = false;
try {
  const u = new URL(env.V9_DATABASE_URL || '');
  validUrl = ['postgres:', 'postgresql:'].includes(u.protocol) && Boolean(u.hostname && u.username && u.password) && !['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
} catch {}
check(validUrl, 'V9_DATABASE_URL berformat PostgreSQL non-localhost; gunakan Neon development V9');
check((env.V9_HASH_PEPPER || '').length >= 32, 'V9_HASH_PEPPER minimal 32 karakter');
console.log('INFO: Pemeriksaan ini offline, tidak memverifikasi koneksi, skema, izin, akun, atau keberhasilan fitur.');
console.log('INFO: Cloudinary/email/cron opsional; tidak diaktifkan otomatis. Lihat README.md.');
if (failed) process.exitCode = 1;
