# Srikandi Buana Mobile

Native application workspace: Expo SDK 58 / React Native 0.88.

## Status

This is an isolated native foundation with initial app screens and a shared V9 mobile-session API. Browser and native login now call the same V9 credential/session issuer. The API returns an opaque bearer token once; the app stores it in Expo SecureStore, while the server stores only its SHA-256 hash in v9.sessions. GET validates the device session and DELETE revokes it.

The screens for Beranda, Komunitas, Aktivitas, Jelajahi, Lainnya, Forum, Pesan, Agenda, Workspace, Profil, Pengaturan and Bantuan are still an initial UI shell. Except for authentication/session lifecycle, their production data workflows are not connected. Do not distribute this build.

## Local setup

Requirements: Node.js 22.13.x or newer, Android Studio + Android SDK for local Android builds, and an Expo account for EAS builds.

Run these commands from apps/mobile:

- npm install
- npx expo install --check
- npx expo-doctor
- npm run typecheck
- npx expo start

Set EXPO_PUBLIC_SRIKANDI_API_URL to the HTTPS origin of the Srikandi Buana API for non-production test environments. Do not put secrets in EXPO_PUBLIC_* variables.

## Build profiles

- preview: internal Android APK.
- production: Android App Bundle for Play Store distribution.

The Android package ID id.srikandibuana.mobile is provisional and must be confirmed before publishing. The official Srikandi Buana mark and wordmark are bundled. A final signed release and app-store artwork still require review.
