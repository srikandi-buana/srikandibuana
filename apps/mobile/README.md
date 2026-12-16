# Srikandi Buana Mobile

Native application workspace: Expo SDK 58 / React Native 0.88 (Expo Router).

## Current status

Native mobile foundation for Srikandi Buana, connected to the existing V9 web/API backend (no direct DB access from mobile).

### Implemented
- **Auth/session**: native sign-in uses the same V9 credential/session issuer. Server returns an opaque bearer token once; app stores it in SecureStore (V9 stores SHA-256 hash only). Identity/role/scope/permissions resolved server-side. Context switch only across server-issued assignments.
- **Shell**: branded splash, onboarding (first run), login/register, 5-tab navigation (Beranda/Komunitas/Aktivitas/Jelajahi/Lainnya), global search hub, notification center, 404 screen.
- **Home**: profile greeting, quick actions, task summary, feed, communities, agenda; loading/offline/error states.
- **Community/Forum/Agenda/Directory/Products**: read views backed by existing mobile/domain APIs.
- **Messaging**: inbox (utama/arsip) with authenticated SSE refresh + polling fallback, message requests (accept/reject/block), direct chat + group creation, conversation detail with SSE + polling fallback, typing/presence, text, voice note record/play, image/camera/document attachments, reply, reactions, forward, pin, edit, copy, unsend, hide-for-me, in-conversation search, archive/mute, group info (rename/photo/add/remove/leave). The latest message auto-scrolls above the composer; received attachments download with bearer auth, images preview in-app, and other files open the native share/save sheet. Send failures are surfaced rather than silently dropping a file.

- **Tasks**: paginated and server-filtered assigned task list, deep-linked details, server-backed status/history, append-only comments, and private attachments with authenticated download (3 MiB per file). `npm run test:mobile-tasks` includes route mocks and local PostgreSQL/PGlite integration for migration grants, task access, persistence, audit rollback, idempotent linking, and private download.
- **Activity**: unread messages/requests + tasks + trainings summary.
- **Profile**: identity/membership view + digital member card; self-service editable contact/address/interests, structured CV, avatar and banner using authenticated mobile APIs. Legal name, member number, and membership status remain organization-managed.
- **Settings**: session/device status, native password change (verifies the current password and revokes other sessions), account/privacy links, server-backed messaging/privacy preferences, role-aware workspace entry (honest status for features not yet wired).
- **Workspace**: active context + server-validated context switch + permission-aware module map. Secretariat has a scoped mobile register with keyword/category filters, an interactive calendar for inclusive date ranges, and an active-filter summary; private attachment preview/download; audited draft create/edit; revision upload (which resets final documents to draft); finalization guardrails; and archive actions. Mobile now exposes the incoming/outgoing letter register, internal status progression, audited corrections, and permission-gated drafting of outgoing letters from the existing `TPL-KEL` generator; generated content is versioned in the Secretariat document register as a draft. Mobile does not finalize or send these drafts, and meetings or other generator templates remain unavailable; `npm run test:mobile-workspace` exercises the API and access rules against local PGlite.
- **Role-aware UI**: menu visibility follows server identity/permissions (server remains the authorization source).

### Public release readiness
The first public release is scoped to a focused Android MVP, not full parity with every web workflow. Before public distribution, the app still needs signed production EAS builds, physical-device and live-account QA, verified production privacy/data-deletion routes and account-deletion handling, Play Console declarations/listing, and production API smoke tests. EAS CLI currently reports that this workspace is not logged in. See [`ANDROID-PUBLIC-RELEASE.md`](./ANDROID-PUBLIC-RELEASE.md) for the release gates and recorded decisions.

- Migration `0085_field_task_discussion.sql` is applied to the connected Srikandi Buana Supabase project; table/index presence and `v9_app` read/insert-only grants were verified. Request-time smoke tests with real accounts and an Android device remain.
- Android push is disabled by default in the app build until Firebase client config and end-to-end delivery are deliberately enabled and verified on physical devices. Web Push is not a substitute; push is not promised as an MVP capability.
- Approval inbox/decisions are limited to journals, membership applications, and field workplans. Secretariat mobile is partial (register and document lifecycle foundation only); full parity for letters, meetings, and generated-document endorsement, plus broader finance/field/POS workflows, remains outside the first-release scope.

## Local setup

Requirements: Node.js 24.3 or newer (the mobile CI/release workflows use Node.js 24), JDK 25 for the repository's Android release workflows, Android Studio + Android SDK for local Android builds, and an Expo account for EAS builds.

Run from `apps/mobile`:

```bash
npm install --legacy-peer-deps
npx expo install --check
npx expo-doctor
npm run typecheck
npm run export:android
```

Set `EXPO_PUBLIC_SRIKANDI_API_URL` to the HTTPS origin of the Srikandi Buana API. Default saat ini: `https://srikandibuana.vercel.app` (website publik aktif). Never put secrets in `EXPO_PUBLIC_*` variables.

## Build APK (siap instal)

Profil EAS sudah disiapkan (`apps/mobile/eas.json`): `preview` menghasilkan **APK** internal.

```bash
cd apps/mobile
npm install --legacy-peer-deps
npx eas login
npx eas build -p android --profile preview
```

Setelah build selesai, EAS akan menampilkan **tautan unduh APK** di halaman build Expo. Tautan itu yang bisa dibagikan untuk instalasi langsung di perangkat Android.

## Build profiles

- `preview`: internal Android APK.
- `production`: Android App Bundle for Play Store distribution.

The Android package ID `id.srikandibuana.mobile` has been confirmed for the first release by the product owner. `npm run release:preflight` checks static app/EAS configuration and mobile privacy-link presence; it does not replace a signed AAB, Play Console review, or physical-device QA. For the GitHub APK workflow, the ignored `google-services.json` can be restored from the protected `GOOGLE_SERVICES_JSON_BASE64` secret in the `android-public-apk-signing` environment; the workflow validates its package ID and removes the temporary file after the run. Native push also requires the matching FCM service-account credentials configured securely in the Expo/EAS project. Do not paste Firebase or signing credentials into chat or commit them. Android bundle export works without Firebase configuration, but native push is not cleared until FCM credentials, token registration/revocation, notification routing, and physical-device delivery have been verified.
