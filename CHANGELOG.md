# Changelog

All notable changes for Srikandi Buana V9.2 are recorded here.

## 2026-12-09 — User-experience architecture: one profile page, one settings hub

### Changed
- The four user spaces are now separated by responsibility (spec: `docs/USER-EXPERIENCE-ARCHITECTURE.md`): **Profil** is output only (`/app/profil`, canonical for every role), **Pengaturan** is the single input hub (`/app/pengaturan`), **Aktivitas** (`/app/aktivitas`) is the interaction centre, and **Riwayat** (`/app/riwayat`) is the read-only chronological archive. Input is no longer mixed into the profile page.
- All profile editing (display name, WhatsApp, complete address, interests, About/education/experience/skills, photo & banner upload with preview) moved from the profile page into `/app/pengaturan` sections (01 Profil pribadi, 02–04 Tentang, 05 Akun, 06 Keamanan, 09 Notifikasi) with internal section navigation. The profile page shows the same data read-only with tabs Postingan · Tentang · Komunitas · Media and an "Edit profil" button that jumps to Settings.
- `GET /app/anggota/profil` now redirects to `/app/profil` (compatibility address only — no second profile page). Inter-member read-only profiles stay at `/app/anggota/profil/[personId]`.
- Global navigation is one system for all shells, grouped as Jelajahi · Sosial & Komunitas · Ruang Pribadi · Preferensi · Aplikasi, filtered by role and permission.

### Added
- Aktivitas page: the user's real community interactions (forum topics, comments, appreciations given/received) with an honest note that personal status, follows and direct messages arrive in later architecture stages.
- Riwayat page: archival categories (organisasi, agenda & kehadiran, penugasan, kontribusi, akun) aggregated from existing organisational transactions — read-only by design; account history is owner-only.

### Fixed
- `test-workspace-density` and `test-launcher-layout` module harnesses now map the `react` and `@/lib/ttl-cache` imports like their other stubs (both had been failing to load since `ttl-cache` was introduced).

## 2026-12-08 — Complete-address form with cascading region dropdowns

### Changed
- Address entry now works like a postal/shipping form in three places (user decision 2026-12-08): the member profile page (the free-text "Desa" field is replaced), the join-interest form (`/app/cepat` and the JoinForm component, replacing the free-text "Alamat / dusun"), and the business order customer form (replacing the free-text "Alamat"). Each now uses one shared `AlamatLengkapInput` component: cascading dropdowns Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan with the postal code auto-filled from the selected village, plus a street/hamlet detail line. When the region list cannot be loaded the component falls back to plain text inputs so the forms stay usable.
- Complete Indonesian administrative-region data (Kepmendagri 2025, 38 provinces / 514 regencies / 7,285 districts / 83,762 villages with PT Pos codes) ships as four compact JSON files under `src/data/wilayah/`, generated from the `@nusawilayah/data` devDependency by `npm run data:wilayah`, and is served to the dropdowns through `GET /api/wilayah` (cached for a week).

### Added
- Structured address persistence for member profiles: `updateMemberProfile` now stores address detail, district, regency, province and postal code (migration `0073_people_postal_code.sql`) alongside the village, and the self-profile loader returns them for re-editing. The join-interest and order-customer flows store the composed single-line shipping-style address text as before (limit raised to 600 characters).
- Contract test `scripts/verify-alamat-lengkap-contract.mjs` pinning the region data, the API route, the shared component (including its offline fallback), and the three form wirings.

## 2026-11-30 — Profile photos that change on upload, and member-visible profiles

### Fixed
- Profile photo and banner uploads now take effect immediately, even without Cloudinary credentials: when `CLOUDINARY_*` is not configured, file bytes are stored in `v9.file_blobs` (migration `0072_file_blob_storage.sql`) and served back through `/api/files/[id]` (the Cloudinary path remains for environments that configure it). Previously every upload failed with "Cloudinary environment is not configured", so the displayed photo never changed.
- Profile media (`profile_photo`/`profile_banner`) can now be read by any member of the organisation so photos render on other members' profile pages (previously only the owner could load them).

### Added
- Member-visible profiles, Facebook-style: every signed-in member can open another member's profile page (`/app/anggota/profil/[personId]`) with the cover banner, circular photo, member number, join date, village, and the read-only "Tentang" section (summary, education, experience, skills). Contact data (email/phone) is never shown to other members; the page links back to the new directory and, for one's own profile, to the editor.
- Member directory (`/app/anggota/direktori`, linked from the member portal): browse active members and open their profiles.
- Contract test `scripts/verify-member-profile-visibility.mjs` pinning the storage fallback, profile-media readability, and the read-only/no-contact profile view.

## 2026-11-30 — Instant membership with automatic member numbers, and complete member profiles

### Added
- Instant membership (user decision 2026-11-30): a registrant whose email is verified now immediately becomes an active member and receives an automatically issued member number `KWT-YYYY-NNNN` — no application or approval step for individuals. Issuance is idempotent (advisory lock per organisation, `ON CONFLICT DO NOTHING`), promotes legacy pending rows to active, and is recorded as a `membership.auto_activated` audit event; migration `0071_member_profile_and_auto_membership.sql` backfills verified registrants who were not yet members.
- Complete member profiles (migration 0071): self summary, education, work/organisation experience, and skills (`v9.person_profiles`, `person_educations`, `person_experiences`, `person_skills`), edited on the profile page in a Facebook-style "Tentang" (About) section (`saveProfileCv`), plus profile photo and cover banner uploads (`saveProfileMedia`, categories `profile_photo`/`profile_banner` on private Cloudinary assets served through `/api/files/[id]`).
- The profile page is laid out like a social profile: cover banner with dark scrim, circular profile photo with upload affordance, "No ID anggota" line, a "Tentang" nav anchor, and an always-visible "Langkah lanjutan" card with a "Kirim ulang email verifikasi" action (`resendCommunityVerification`).
- New contract and scenario tests: `scripts/verify-registration-pathways-contract.mjs` (policy pins) and `scripts/test-auto-membership.mjs` (PGlite: issuance, idempotency, sequence, pending promotion, 0071 backfill, profile persistence and validation).

### Changed
- Per user decision, the profile is presented like a Facebook profile and is never labelled a "CV": cover banner, circular profile photo, and a "Tentang" (About) section holding summary, education, experience and skills.
- The verification success page for individual registration now announces "you are now a member" with the issued member number; the old "verification is not activation" honesty copy is kept only for the legacy formal application path (`MGB-`, institution use).
- The staged registration popup no longer embeds the membership application form for individuals; its membership step explains automatic membership and links to `/masuk?mode=daftar`. Institutional partners (NGO, government, foundations) still apply through the Mitra & Pemangku Kepentingan path (`MIT-`).
- Management/technical roles are stated (and assigned) only by organisation admins through Penugasan Peran — copy across terms, privacy, contact, public profile, and secretariat screens now says so instead of implying an application route.
- The test harness mock maps cover the new server-action modules (`profile-cv`, `registration-pathways`, `editor-media`, `cloudinary-files`) so browser-level responsive tests keep bundling cleanly.

### Fixed
- Field workplan/program/activity/task server actions (`field-operations.ts`) carried unbalanced parentheses in their audit CTEs (`jsonb_build_object(...))`): every create/submit/approve/status-change query failed with a SQL syntax error at runtime. All fifteen templates are now balanced and parse-verified (caught by `test-pilot-kegiatan-bidang`).
- Three contract pins had drifted from the code they guard (public hero credit component prop, coming-soon shell marker variable, masuk loading background token) and are updated to match the shipped code; `npm run test:core-shell-contract` is green end-to-end again.

## 2026-11-30 — Balanced member card and a calmer brand scale

### Changed
- The topbar brand logo is scaled back to 200px on an 80px bar (was 264px on 104px), keeping it balanced with the sidebar width and the member card; the collapse toggle now hugs the logo inside the same 264px sidebar column.
- The member card keeps its realistic debit-card craft (chip, contactless mark, embossed member number and name, hologram, "GOLD" tag) but is rebalanced to the theme: a deep Emerald green base with restrained gold accents instead of full metallic gold, and the card now carries the exact same wordmark as the main logo (official dark-background variant).

## 2026-11-30 — Gold member ID card, maximized brand logo, and a separate user settings page

### Changed
- The sidebar member card is now an ultra-realistic international Gold debit-card treatment: metallic gold sheen with guilloché lines, the organisation's flame logo on the card, a gold chip and contactless mark, embossed member number and name, and a hologram seal. The whole card links to the profile page (replacing the previous panel-style card and its "Kelola Akun" button).
- The topbar brand logo is strengthened and maximized to the sidebar column width (264px on wide screens, with a taller bar to carry it), and the sidebar collapse toggle moved next to the logo.
- The account dropdown now includes "Pengaturan" (gear icon) between "Profil Saya" and "Pusat bantuan" — matching the reference mockup.

### Added
- User settings page at /app/pengaturan ("Pengaturan pengguna"), separate from Profil: account security (password change, moved out of the profile page) and activity-email preferences. The legacy /app/preferensi-email route (linked from sent emails) now redirects here, and the preference save action lands here too.

## 2026-11-30 — Mockup-aligned topbar, app launcher, member ID card, and auto-hide sidebar

### Changed
- Guest CTA on the public site is now a single green "Masuk" button (was the outline "Masuk atau Daftar" pill) in the header, the mobile menu row, and the ⌘K palette; registration stays reachable from the Daftar tab on the /masuk card and the community band.
- The dashboard topbar follows the reference mockup: a light bar with one family of white rounded chip buttons (search icon kept compact per the earlier pin, bell with badge, new simple app grid, white identity chip) and the light-background brand lock-up.
- The app switcher moved out of the sidebar card into a simple 9-dot grid icon in the topbar, opening an "Aplikasi Srikandi" popover with a 3-column tile grid (icon + label per app, active app marked, coming-soon dimmed, permission-filtered).
- The account dropdown matches the mockup treatment: icon menu items ("Profil Saya", "Pusat bantuan", "Keluar") under the shared identity header.

### Added
- Member ID card ("Kartu Anggota") at the top of the left sidebar — a business-ID-style card with gold accent stripe and chip, initials medallion, name/role, member number, and a "Kelola Akun" link; it replaces the old app-switcher card and the "Profil & keanggotaan" card.
- Auto-hide left sidebar: a topbar toggle collapses/expands the panel (preference persisted in localStorage); viewports under 1280px start collapsed.

## 2026-11-30 — One shared identity element across dashboard and public site

### Changed
- The account identity treatment is now a single shared component (`AccountMenu`, extracted verbatim from the dashboard topbar): avatar+name+role pill opening a dropdown with identity info, role-context switcher, "Buka dasbor" (outside the workspace only), "Profil & preferensi", "Pusat bantuan", and "Keluar". The public header renders the exact same element as the dashboard — no more separate Dasbor/Keluar buttons.
- Guest state is one element too: a single "Masuk atau Daftar" CTA (the /masuk card serves both sign-in and registration) replaces the old icon-only login affordance in the header, mobile menu, and ⌘K palette. Anonymous visitors cannot be distinguished as "has account" vs "no account" server-side, so one element presents both paths.

## 2026-11-30 — Public site auth buttons now reflect login state

### Fixed
- The public header, mobile menu, ⌘K palette, help page, and homepage hero no longer show "Masuk"/"Daftar" to visitors who are already signed in: they get "Dasbor"/"Buka ruang kerja" (links to their workspace home) and a "Keluar" logout button instead. Guests see the exact previous UI.
- The homepage recruitment banner ("Daftar akun gratis…") is hidden for signed-in visitors.
- The /komunitas page shows "Tulis Topik" (forum composer) for signed-in users — posting there enrols community membership automatically — and keeps "Gabung sebagai Kontributor" for guests only.

## 2026-11-30 — WYSIWYG editor upgraded to a CMS toolkit

### Added
- **Image insert & options on every rich text field**: upload a new image (max 3 MB, jpg/png/webp/gif, stored in `file_assets` category `content-image`) or pick one from the user's Berkas library; alt text, caption, size (33%/60%/100%) and alignment (left/center/right); clicking a selected image reopens the options dialog. Uploads pass through a pan+zoom cropper that outputs a fresh PNG.
- **Table support**: insert a 3×3 header table, add/remove rows and columns, delete the table (Tiptap Table/TableRow/TableHeader/TableCell).
- **File attachments**: insert a link to an uploaded file (category `content-attachment`, served through `/api/files/{id}` with authorization).
- **HTML source view**: inspect and edit the underlying HTML of any rich text field; changes are re-sanitized on apply.
- **Public image serving route** `GET /api/public-media/{id}` (category `content-image` only, 1-day cache) and `listEditorMedia` server action for the media picker (60 newest own files).
- Content images are stored with a `/api/public-media/{uuid}` src and a `data-caption` attribute; sanitization turns captions into structured `figure/figcaption` markup and rejects any other image source.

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
