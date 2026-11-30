# Approved isolated Preview batch 0044–0049

The user explicitly confirmed the current branch-scoped Preview V9 connection points to isolated Neon UAT `v9.2-rehab-preview-20261129` and approved migrations 0044–0049. This is not authorization for Production, other databases, owner-credential discovery, changing grants on baseline tables, account resets or real email sends.

## Execution

`scripts/migrate-approved-preview.mjs` is deliberately **not** in prebuild or the normal build command. It can run once via the Vercel deployment-specific build-command override:

```
node scripts/migrate-approved-preview.mjs --apply-approved-0044-0049 && npm run build
```

Requires `VERCEL_ENV=preview`, exact current branch and project ID, explicit argument, and the already-approved `V9_DATABASE_URL`. It never tries integration/legacy/Production credentials. If an authorized operator supplies a separate sensitive branch-scoped `V9_MIGRATION_DATABASE_URL`, the script accepts it only when hostname (ignoring Neon's pooled suffix), port, database path and endpoint override options match the approved runtime URL. A different endpoint/database is rejected before connecting. Supplying this new credential is not done by this script. Scope rejection occurs before any connection. Existing Vercel sensitive secrets are not read back or printed.

Preflight checks schema USAGE/CREATE, migration-ledger SELECT/INSERT, required baseline relations and runtime-role existence. A runtime role lacking privileges causes `BLOCKED` and a nonzero exit **before DDL**. Do not grant CREATE/owner access to the runtime just to bypass this gate. No ownership/role escalation is implemented.

If permitted, the exact six SQL files run in one PostgreSQL DO statement/implicit transaction with transaction-local lock/statement timeouts and a transaction advisory lock. Only missing ledger entries are applied. An existing different migration marker aborts. Exceptions roll back all changes in this batch, including ledger rows and functions/triggers. Expected feature tables must exist before commit. This does not certify all column definitions/policies on an already-divergent schema.

Only safe permission booleans, dependency names, fixed migration filenames and SQLSTATE are logged. Raw DB errors, URLs, role identity, tokens and user data are not logged. A failed one-off deployment does not promote or replace the previous READY alias.

## Tests

`node scripts/test-approved-preview-migration.mjs` executes the actual generated batch with PGlite and tests:
- Production/wrong branch/wrong project/invalid connection/argument rejection before connecting.
- All six migrations, atomic rollback when the final migration fails, including trigger and ledger rollback.
- Idempotent ledger-aware re-execution and refusal on marker mismatch.
- Runtime role without schema CREATE rejected before any DDL.

PGlite does not verify Neon network, target identity or Production policies. Migration success is not authenticated login or delivery acceptance.

## If preflight blocks

Stop; do not retry against another env URL. The approved UAT database needs an authorized migration-role connection or an owner-operated SQL Editor transaction on the same isolated branch. Never paste its credentials in chat. Adding a separate sensitive migration connection requires exact scope and explicit connection approval; it must not replace `V9_DATABASE_URL`. Before applying with a privileged connection, review grants/default privileges, RLS and trigger privileges for runtime operations. No real email delivery is triggered by creating the schema alone.

## Observed one-off Vercel attempt

Deployment `dpl_2AyGVGEWN498rd7cgsSMfGr7wH4p` at `9745b21` executed the approved command. Remote preflight returned:

- schema USAGE: true;
- schema CREATE: false;
- ledger SELECT/INSERT: false/false;
- runtime role exists: true;
- missing baseline dependencies: none.

The gate correctly returned BLOCKED, exited nonzero and attempted **no DDL**. No migration in 0044–0049 was applied. This is a migration-privilege blocker, not a missing baseline or connection failure. No grants were escalated. The normal Preview build command is unchanged; migration override was deployment-specific, not a persistent project setting.

Next external prerequisite: an authorized operator must supply `V9_MIGRATION_DATABASE_URL` for the **same isolated UAT endpoint/database** as a **Sensitive** environment variable limited to Preview branch `arena/63969216-srikandi-buana`. Do not change `V9_DATABASE_URL`, put the migration credential in Production, or send it through chat. No additional attempt should be made until the separate migration connection has been supplied/approved. Runtime grants/RLS acceptance remains a separate step after schema installation.
