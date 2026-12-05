# Changelog

All notable changes for Srikandi Buana V9.2 are recorded here.

## 2026-11-30 — Preview rehabilitation audit

### Documentation
- Recorded the current Preview UAT gate for administrator onboarding.
- Documented the exact Neon migration-ledger identity conflict against the same-numbered Git branch migration files.
- Added an explicit no-promotion/no-replay warning until an authorized database operator reconciles migration identities and checksums.
- Recorded the known Preview SMTP/origin configuration and clarified that configuration presence is not proof of delivery.

### Verified state
- Existing QA administrator remains active with an active organization-admin assignment and legacy authentication eligibility; its password and login were not tested or changed.
- Requested Gmail administrator account is not registered in the inspected Preview database.
- Preview database does not contain the member portal invitation table.
- No migration was applied, no DDL privilege was escalated, no privileged account was provisioned, and Production was not modified.

### Release gate
**BLOCKED — not UAT complete.** Resolve migration identity drift with a separately authorized Preview-only migration connection, implement audited administrator provisioning, test SMTP acceptance and activation, then complete login/authorization UAT before considering promotion.

## 2026-11-29 — Clean-account installation package

- Added `INSTALL-BARU.md`, `install.sample`, and an offline fresh-install generator for a new, empty Neon database; no old project IDs or owner credentials are required by this installation path.
- Generated private SQL runs all 51 migration files atomically and creates a restricted runtime login with a random password matching the generated `.env.local`.
- Rejects existing schema/public tables/runtime role rather than upgrading or dropping existing data. The existing Preview drift gate remains unchanged and does not apply to an empty database installation.
- Fixed first-admin bootstrap completion: insert the one-time latch after account creation in the same statement, not an update to a just-inserted row invisible to the statement snapshot. Added the explicit audit email parameter type.
- Public metadata/robots/sitemap honor `APP_URL` for the new deployment domain.
- All 30 package test suites, typecheck, build, and separate migration safety tests pass locally. Added full-schema PGlite tests for runtime permissions, installer rollback, first-admin success/repeat refusal/audit rollback, existing DB refusal, and no-overwrite generator behavior. No remote new-account deployment or authenticated UAT is claimed.
