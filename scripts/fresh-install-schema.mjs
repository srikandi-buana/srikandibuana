import { readFileSync, readdirSync } from 'node:fs';

export function freshMigrationFiles() {
  return readdirSync(new URL('../db/migrations/', import.meta.url))
    .filter(name => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort()
    .map(name => ({ name, sql: readFileSync(new URL('../db/migrations/' + name, import.meta.url), 'utf8') }));
}

// A single PostgreSQL statement/transaction. No destructive reset, no upgrade
// of existing installations, and no dependency on the old Preview project.
export function freshInstallSql(password, files = freshMigrationFiles()) {
  if (!/^[a-f0-9]{64}$/.test(password)) throw new Error('INVALID_RUNTIME_PASSWORD');
  const steps = files.map(({ sql }, i) => {
    const delimiter = `$fresh_file_${i}$`;
    if (sql.includes(delimiter) || sql.includes('$fresh_install$')) throw new Error('UNSAFE_DELIMITER');
    return `EXECUTE ${delimiter}${sql}${delimiter};`;
  });
  return `-- PRIVATE: contains a newly generated runtime password. Never commit/share.
-- Run once in the SQL Editor of your NEW, EMPTY Neon database, as its owner.
DO $fresh_install$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  IF NOT pg_try_advisory_xact_lock(63969216, 5000) THEN RAISE EXCEPTION 'INSTALL_BUSY'; END IF;
  IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='v9') THEN RAISE EXCEPTION 'DATABASE_NOT_EMPTY_V9'; END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')) THEN RAISE EXCEPTION 'DATABASE_NOT_EMPTY_PUBLIC'; END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='v9_app') THEN RAISE EXCEPTION 'RUNTIME_ROLE_ALREADY_EXISTS'; END IF;
  CREATE ROLE v9_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD '${password}';
  ${steps.join('\n  ')}
  REVOKE ALL ON SCHEMA v9 FROM PUBLIC;
  REVOKE ALL ON ALL TABLES IN SCHEMA v9 FROM PUBLIC;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA v9 FROM PUBLIC;
  GRANT USAGE ON SCHEMA v9 TO v9_app;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA v9 TO v9_app;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA v9 TO v9_app;
  REVOKE ALL ON v9.schema_migrations FROM v9_app;
  REVOKE UPDATE, DELETE ON v9.audit_events FROM v9_app;
  -- Akun sistem (mis. Asisten Srikandi Buana, domain .internal dari migrasi 0081)
  -- memang hadir sejak lahir; yang wajib nol adalah akun biasa.
  IF (SELECT count(*) FROM v9.user_accounts WHERE COALESCE(email,'') NOT LIKE '%@srikandibuana.internal') <> 0 THEN RAISE EXCEPTION 'UNEXPECTED_ACCOUNTS'; END IF;
END $fresh_install$;
`;
}
