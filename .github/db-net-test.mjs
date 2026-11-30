// TEMPORARY connectivity test run at Vercel build time (reads V9_DATABASE_URL
// from the build env; prints only hosts and status, never credentials).
import postgres from 'postgres';

const url = (process.env.V9_DATABASE_URL || '').trim();
if (!url) {
  console.log('[db-net-test] V9_DATABASE_URL not set at build time');
  process.exit(0);
}

let directHost = 'unknown';
let user = '';
let ref = '';
try {
  const u = new URL(url);
  directHost = u.hostname;
  user = decodeURIComponent(u.username);
  ref = directHost.split('.')[0];
} catch {
  console.log('[db-net-test] V9_DATABASE_URL unparseable');
  process.exit(0);
}

const poolerHost = 'aws-0-ap-southeast-1.pooler.supabase.com';
const password = decodeURIComponent(new URL(url).password);
const variants = [
  ['direct', url],
  ['pooler-6543-role.ref', `postgresql://${user}.${ref}:${encodeURIComponent(password)}@${poolerHost}:6543/postgres?sslmode=require`],
  ['pooler-6543-plain-role', `postgresql://${user}:${encodeURIComponent(password)}@${poolerHost}:6543/postgres?sslmode=require`],
  ['pooler-5432-role.ref', `postgresql://${user}.${ref}:${encodeURIComponent(password)}@${poolerHost}:5432/postgres?sslmode=require`],
];

for (const [label, testUrl] of variants) {
  const sql = postgres(testUrl, {
    max: 1,
    prepare: false,
    ssl: 'require',
    idle_timeout: 20,
    connect_timeout: 15,
  });
  const started = Date.now();
  try {
    const r = await sql`SELECT current_user AS u, (SELECT count(*) FROM v9.organizations) AS orgs`;
    console.log(`[db-net-test] ${label} OK in ${Date.now() - started}ms`, JSON.stringify(r));
  } catch (e) {
    console.log(`[db-net-test] ${label} FAIL in ${Date.now() - started}ms`);
    console.log(`[db-net-test] ${label} name=${e?.name} code=${e?.code ?? '(none)'}`);
    console.log(`[db-net-test] ${label} message=${String(e?.message ?? e).slice(0, 300)}`);
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {});
  }
}
