# Srikandi Buana Mobile

Native application workspace: Expo SDK 58 / React Native 0.88.

## Current status

This is an isolated native app foundation with shared V9 authentication and initial connected domain reads.

- Browser and native sign-in use the same V9 credential/session issuer.
- The native API returns an opaque bearer token once. Expo SecureStore stores the token; V9 stores only its SHA-256 hash.
- The server resolves identity, role, organization scope, and permissions from the same V9 assignments used by the website.
- Mobile can switch only between server-issued role assignments; the selected context is stored in SecureStore and validated again by the server.
- Native home reads profile, feed, community directory, tasks, training, and agenda data via existing V9 domain loaders.
- Community and forum screens are read-only and backed by the existing domain loaders.
- Messaging currently reads inbox and directory, creates a direct conversation, reads message history, marks it read, and sends text through the existing Pesan API. Refresh is manual; native streaming, voice notes, media upload, reactions, forwarding, pinning, archiving, and native push remain unimplemented.
- Agenda and member profile screens read data via the shared member-area loader.
- Workspace, settings, and help are still partial UI/workflow surfaces.

**Do not distribute this build. It is not a production APK.** The current work is in an isolated draft PR and has not been deployed or merged to main.

## Local setup

Requirements: Node.js 22.13.x or newer, Android Studio + Android SDK for local Android builds, and an Expo account for EAS builds.

Run these commands from apps/mobile:

- npm install
- npx expo install --check
- npx expo-doctor
- npm run typecheck
- npm run export:android

Set EXPO_PUBLIC_SRIKANDI_API_URL to the HTTPS origin of the Srikandi Buana API for non-production test environments. Never put secrets in EXPO_PUBLIC_* variables.

## Build profiles

- preview: internal Android APK.
- production: Android App Bundle for Play Store distribution.

The Android package ID id.srikandibuana.mobile is provisional and must be confirmed before release. The official Srikandi Buana mark and wordmark are bundled. A final signed release requires the app owner to configure EAS ownership, Android signing, Firebase/FCM credentials, privacy declarations, and physical-device QA.
