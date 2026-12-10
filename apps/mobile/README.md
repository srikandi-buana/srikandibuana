# Srikandi Buana Mobile

Native application workspace: Expo SDK 58 / React Native 0.88.

## Status

This is the native foundation and initial sign-in screen. The mobile session API at /api/mobile/session is intentionally not considered complete yet. The current screen reports the missing server integration rather than pretending that login succeeded. Do not distribute this build.

## Local setup

Requirements: Node.js 22.13.x or newer, Android Studio + Android SDK for local Android builds, and an Expo account for EAS builds.

Run these commands from apps/mobile:

- npm install
- npx expo install --fix
- npx expo-doctor
- npm run typecheck
- npx expo start

Set EXPO_PUBLIC_SRIKANDI_API_URL to the HTTPS origin of the Srikandi Buana API for non-production test environments. Do not put secrets in EXPO_PUBLIC_* variables.

## Build profiles

- preview: internal Android APK.
- production: Android App Bundle for Play Store distribution.

The Android package ID id.srikandibuana.mobile is provisional and must be confirmed before publishing. App icons and final store artwork also remain to be added from approved brand assets.
