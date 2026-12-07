# Changelog

All notable changes for Srikandi Buana V9.2 are recorded here.

## 2026-11-30 — WYSIWYG rich text editor (Tiptap)

### Added
- Tiptap-powered WYSIWYG editor (`RichTextEditor`) replaces prose textareas across 49 form fields (forum posts/replies, announcements, agendas, minutes, decisions, documents, programs, workplans, tasks, activities, product descriptions & farmer stories, lot/order/partner notes, training, finance notes, budget notes, website pages, Studio policies & site settings): bold/italic/strike/underline, H2–H4, bullet & numbered lists, blockquote, code, horizontal rule, undo/redo, with form-mode hidden input (server actions unchanged) and controlled mode for Studio state.
- Single sanitized render path (`RichTextContent`) with allowlist sanitization (`sanitize-html`); zero raw HTML rendering. `excerptFromRichHtml` for cards/tables/search previews.
- Migration `0070_wysiwyg_richtext.sql` with idempotent `v9.richtext_from_plain()` converts legacy plain text (columns, Studio JSON `public_site`/`public_policies`, document generation `content_json`) to paragraph HTML; already-HTML values untouched.

### Kept plain (deliberate)
- Technical/structured fields stay textareas: CSV/SQL import, image path lists, postal addresses, distribution recipients, short announcement/mission/panel copy, login-page title fields, generic data-table cell editor.

### Verified
- `npx tsc --noEmit`, `verify-ui-consistency` (220 files), `test-form-interactions` 7/10 baseline kept (F forum now types through the WYSIWYG), `test-responsive-pages` 118 routes × 3 widths PASS.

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
