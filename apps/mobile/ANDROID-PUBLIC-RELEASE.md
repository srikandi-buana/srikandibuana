# Android public release — readiness gate

**Status: NOT CLEARED FOR PUBLIC RELEASE.** This document scopes the first Android public release to the focused mobile MVP approved for this work. It is not a claim of parity with all web workflows or an app-store approval.

## Approved release scope

Ship only flows that are backed by real APIs and server-side authorization: account sign-in/registration, profile and permitted self-service edits, messaging, community/forum, agenda/training flows, assigned tasks (including comments/private attachments), and the supported subset of approvals. Legal name, member number, and membership status remain organization-managed.

Do not advertise or represent these as available in the first release: finance, POS checkout, secretary/administrative workflows, general-purpose organization notification inbox, full web parity, or reliable native push delivery. Screens that describe an unavailable capability must say so plainly and must not imply that a placeholder is operational.

## Release decisions recorded

- Distribution: Google Play and a publicly downloadable APK.
- Android application ID: `id.srikandibuana.mobile` confirmed by the product owner.
- Release scope: focused mobile MVP; not full web parity.
- Privacy policy and data-request procedure: product owner reports that the organization's policy is approved. Mobile Help/Settings link to `/kebijakan/privasi`, `/kebijakan/hak-data-pribadi`, and a public request page at `/kontak?tujuan=privasi`. The configured public organization contact is `kwt.srikandibuana@gmail.com`; the request page opens a pre-addressed email with safety instructions. Live website behavior and operational handling still need verification before release.

## Verified in this checkout

- Android JS bundle export completes (`npm run export:android`). This is a Metro export, **not** a signed APK/AAB and not device QA.
- Mobile TypeScript check passes.
- Mobile task route/authorization, comments, attachment, and local PGlite integration suites pass.
- Mobile account-security and push opt-in contract tests pass.
- Mobile production dependency audit reports zero vulnerabilities.
- Static Android/EAS release configuration is checked by `npm run release:preflight`.
- Expo Doctor passes 18/20 checks; its Expo schema and React Native Directory checks could not fetch metadata because of network/TLS errors.

## Blocking gates before a public release

### 1. Organization / policy verification

- Verify the live routes `/kebijakan/privasi`, `/kebijakan/hak-data-pribadi`, and `/kontak?tujuan=privasi` return published content, and that the configured official email remains reachable. The contact page opens a mail client; it does not store the request as a server-side ticket.
- Verify the stated data collection, purposes, processors, retention, and account/data deletion procedure specifically cover native app behavior (including profile/CV/media, task attachments, messages, session identifiers, and optional push tokens).
- Test that an account holder can submit a deletion request without signing in to the account being deleted, and that the organization has an operational process for handling the request and legally retained records. Requests use the public email path; the mobile app does not directly erase accounts or implement a server-side request-tracking workflow.
- Complete Play Console Data safety, account deletion, target audience/content rating, and app-access declarations with the organization. Do not infer or fabricate these answers from code.

### 2. Build / signing / distribution

- The selected build path is GitHub Actions on standard Linux runners for this public repository; see `apps/mobile/ANDROID-SIGNING.md` and `.github/workflows/android-signed-bundle.yml`. The workflow is manual and requires the organization to configure protected signing secrets first. No signed CI build has been run yet.
- Use Google Play App Signing with a Google-generated app-signing key and a separate organization-owned upload key. The upload key and its passwords must be backed up securely and must never be committed or shared in chat.
- The workflow creates a signed AAB using the upload key. To keep APK installs compatible with Play installs, distribute the universal APK signed by Google Play from the app bundle; do not publish a separate APK signed with the upload key.
- For pre-release device acceptance, use a Play internal-testing track so the installed APK is signed by Play. The current repo has no `google-services.json`; native push delivery is therefore not cleared for release.
- Configure Play listing, screenshots, icon/feature graphic, support URL, privacy URL, content rating, and release notes. No Play Console submission or public APK upload has been performed.

### 3. Runtime and device acceptance

- Test on at least one supported physical Android device and a second device/API level before general release. Validate clean install, sign-in, registration, session expiry, sign-out, update/upgrade, back navigation, keyboard, safe areas, poor/offline network and retry.
- Exercise camera/gallery/document selection, audio recording/playback, attachment upload/download, notification opt-in/opt-out, universal/custom deep links, and file permissions on device.
- Run role-based smoke tests with approved test accounts for member and permitted manager flows; confirm both allowed and denied requests at the backend. No live-account or physical-device QA has been completed yet.
- Push delivery is optional and not part of the launch promise until FCM credentials, token registration/revocation, notification routing and end-to-end delivery have passed on device.

### 4. Operational sign-off

- Record acceptance results, known limitations, support/incident ownership, rollback plan, and a versioned release artifact checksum.
- Verify production backend migrations and API compatibility for the exact release commit; do not treat local mocks/PGlite or Vercel preview as production smoke tests.
- Keep Android version name/code and Play listing consistent. Application ID is confirmed; the owner must still retain signing and Play Console control.

## Commands

From `apps/mobile`:

```bash
npm ci
npm run typecheck
npm run release:preflight
npm run export:android
npx expo-doctor
```

The signed Play upload bundle is built manually from GitHub Actions workflow **Android signed app bundle** after the organization configures the protected `android-release-signing` environment secrets and increments `android.versionCode` for each new Play upload. See `ANDROID-SIGNING.md` for key creation and handling.

From repository root:

```bash
npm run test:mobile-tasks
npm run test:mobile-security
npm run test:mobile-push-opt-in
npm audit --omit=dev
```

The preflight checks repository configuration and link presence only. A passing preflight is not a release approval.
