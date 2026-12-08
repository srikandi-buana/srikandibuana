# Administrator Onboarding — Preview UAT Gate

**Project:** Srikandi Buana V9.2  
**Target branch:** `arena/63969216-srikandi-buana`  
**Target account:** `kwt.srikandibuana@gmail.com`  
**Status:** BLOCKED — implementation and end-to-end UAT are not yet verified  
**Production:** out of scope; do not modify.

## Verified constraints and current findings

- Preserve `qa-admin@srikandibuana.test`; do not delete, demote, or overwrite it before the replacement administrator passes UAT.
- The target Gmail address is a new registration identity, not a recovery address for the QA account.
- Preview environment has `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and a branch-scoped HTTPS `MEMBER_ACTIVATION_ORIGIN`. This confirms configuration presence only, not SMTP acceptance or inbox delivery.
- Neon Preview database currently contains `qa-admin@srikandibuana.test` as active, with `legacy_auth_eligible=true`, `email_verified_at` unset, and an active `organization_admin` assignment. This audit did not verify its password or perform a login.
- `kwt.srikandibuana@gmail.com` is not present in the inspected Preview `v9.user_accounts` table.
- The `v9.member_portal_invitations` table is absent from the inspected Preview database; its migration has not been applied there.
- **Migration identity conflict:** Neon ledger records 0044 tenant RLS, 0045 tenant scope, 0046 finance reversal draft, 0047 business order stock lifecycle, 0048 inventory movement idempotency, and 0049 default privilege hardening. The branch's same-numbered migration files contain different migration identities/content. Do not apply/replay 0044–0049 or member onboarding migrations until the ledger/file mapping and checksums are reconciled by an authorized database operator.
- Preview runtime role `v9_app` exists but is not a migration role. Never bypass RLS or grant DDL privileges to the runtime role. No `V9_MIGRATION_DATABASE_URL` scoped to this branch was found; no credentials were printed or modified.
- The existing bootstrap script is for an empty database and must not be used to add a second administrator.
- No production database, production environment variables, production domain, or production deployment may be changed as part of this work.

## Database reconciliation — blocking issue (30 November 2026)

The inspected Neon branch is `v9.2-rehab-preview-20261129`. Its migration ledger contains these identities:

- `0044_tenant_row_level_security.sql`
- `0045_tenant_scope_field_application_identity.sql`
- `0046_finance_reversal_draft_transaction.sql`
- `0047_business_order_stock_lifecycle_transaction.sql`
- `0048_business_inventory_movement_idempotency.sql`
- `0049_v9_default_privilege_hardening.sql`

The Git branch contains different files at those sequence numbers (including `0046_member_portal_invitations.sql` and `0047_member_invitation_email_delivery.sql`). This is a migration identity collision, not a harmless missing-table condition. The inspected DB has no `v9.member_portal_invitations` table and no corresponding 0046/0047 onboarding ledger rows. Do not run the repo's 0044–0049 batch, renumber or overwrite ledger entries, or apply member onboarding SQL until an authorized operator reconciles the full migration manifest/checksums and establishes a safe forward-only migration plan. Runtime role must remain least-privilege; use a separately authorized Preview-only migration credential.

## Required implementation

1. Add an administrator invitation workflow restricted to an already-authorized organization administrator or a separately approved provisioning operator.
2. Generate a cryptographically random, single-use activation token. Store only its hash, bind it to the exact email and organization, and enforce a short expiry (maximum 48 hours).
3. Send the activation link using the existing SMTP transport. Derive the URL from a trusted Preview origin; do not trust request Host headers.
4. Make activation atomic: validate token hash, expiry, unused state, email binding, and organization; create/activate the account and consume the token in one transaction.
5. Assign `organization_admin` only through an explicit, audited provisioning action. Do not grant it from public self-registration or ordinary member activation.
6. Add rate limits, generic responses against account enumeration, CSRF/origin protections where applicable, and structured audit events. Never log passwords, raw tokens, SMTP secrets, or full activation URLs.
7. Keep the existing QA account unchanged until replacement UAT passes.

## Migration and deployment controls

- Use a dedicated Neon UAT migration credential via a Sensitive Vercel Preview variable scoped only to `arena/63969216-srikandi-buana`, if migrations are required.
- Do not use the application runtime database URL as a migration credential.
- Review migration SQL, table ownership, RLS policies, grants, rollback strategy, and backup/restore readiness before applying.
- Deploy only the Preview branch. Verify the deployment commit and environment scope after deployment.

## Mandatory UAT evidence

- SMTP test delivered to an authorized test inbox; record provider message ID and timestamp, never secret values.
- Valid activation succeeds exactly once.
- Expired, malformed, reused, and wrong-email tokens fail safely.
- Public registration cannot self-assign privileged roles.
- Target account has the expected organization membership and `organization_admin` assignment.
- Login succeeds; session cookie is secure, HttpOnly, SameSite-appropriate; logout/revocation works.
- Dashboard loads and each privileged route/API enforces authorization server-side.
- Existing QA account still works and retains its prior assignments.
- No production resources were modified.
- Build, lint, typecheck, migration checks, and security tests pass.

## Current disposition

**BLOCKED.** Gmail credentials and a trusted activation origin are present in Preview scope, but SMTP delivery has not been tested. Existing QA admin remains in the database and its active organization-admin assignment is intact; its password/login was not tested. The target Gmail admin account is absent. No privileged account was created, no account password or role was changed, no schema migration was applied, and Production was not modified.

## Completion rule

Do not mark this work complete until code changes are committed to the target Preview branch, a new Preview deployment is READY, and the evidence above is recorded in this document and the release changelog. A page returning HTTP 200 is not proof of successful authentication.
