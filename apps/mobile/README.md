# Srikandi Buana Mobile

Native application workspace: Expo SDK 58 / React Native 0.88 (Expo Router).

## Current status

Native mobile foundation for Srikandi Buana, connected to the existing V9 web/API backend (no direct DB access from mobile).

### Implemented
- **Auth/session**: native sign-in uses the same V9 credential/session issuer. Server returns an opaque bearer token once; app stores it in SecureStore (V9 stores SHA-256 hash only). Identity/role/scope/permissions resolved server-side. Context switch only across server-issued assignments.
- **Shell**: branded splash, onboarding (first run), login/register, 5-tab navigation (Beranda/Komunitas/Aktivitas/Jelajahi/Lainnya), global search hub, notification center, 404 screen.
- **Home**: profile greeting, quick actions, task summary, feed, communities, agenda; loading/offline/error states.
- **Community/Forum/Agenda/Directory/Products**: read views backed by existing mobile/domain APIs.
- **Messaging**: inbox (utama/arsip), message requests (accept/reject/block), direct chat + group creation, conversation detail with SSE + polling fallback, typing/presence, text, voice note record/play, image/camera/document attachments, reply, reactions, forward, pin, edit, copy, unsend, hide-for-me, in-conversation search, archive/mute, group info (rename/photo/add/remove/leave).
- **Activity**: unread messages/requests + tasks + trainings summary.
- **Profile**: output-only identity/membership view + digital member card.
- **Settings**: session/device status, account/privacy links, role-aware workspace entry (honest status for features not yet wired).
- **Workspace**: active context + server-validated context switch + permission-aware module map.
- **Role-aware UI**: menu visibility follows server identity/permissions (server remains the authorization source).

### Not production-ready yet
- Native Android push (FCM) + server-side token registry (Web Push is not a substitute).
- Real-device / EAS dev-build QA (camera/gallery/mic/audio/SSE/attachments/permissions/deep links).
- Mobile API contracts for organization workflows (approvals/revisions/history) and operational modules (Sekretariat/Keuangan/Bidang/POS) beyond foundation.
- Full dark mode, deeper deep-link handling, and release hardening (EAS owner/signing/Firebase/privacy).

## Local setup

Requirements: Node.js 22.13.x or newer, Android Studio + Android SDK for local Android builds, Expo account for EAS builds.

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

The Android package ID `id.srikandibuana.mobile` is provisional and must be confirmed before release. A final signed release requires EAS ownership, Android signing, Firebase/FCM credentials, privacy declarations, and physical-device QA.
