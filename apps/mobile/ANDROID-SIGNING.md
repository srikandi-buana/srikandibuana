# Android signing for a public APK now and Google Play later

## Chosen distribution plan

The organization chose to publish a direct-download APK before opening a Play Console account, and accepted that the later Play install will use a different signing certificate.

- **Public APK now:** sign with an organization-owned APK release key, stored in GitHub Actions environment `android-public-apk-signing`.
- **Google Play later:** use Play App Signing with a Google-generated app-signing key and a separate organization-owned upload key. The AAB workflow uses the upload key in environment `android-release-signing`.
- **Upgrade limitation:** Android will not install the Play-signed app over the earlier APK when their signing certificates differ. Users will need to uninstall the public APK before installing the Play version; this may remove local app data. Server-side account data is unaffected.
- Do not reuse or upload the APK release key as the Play upload key. Keep the two environments and keys separate.

Google Play App Signing keeps the app-signing key on Google's infrastructure and uses an upload key to authenticate AAB uploads. See [Use Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en).

## Generate the public-APK key locally

Run these commands one at a time in a trusted local Bash terminal (for example, the VS Code terminal). This key is created outside the repository. `keytool` prompts for passwords; do not add passwords as command-line flags.

```bash
mkdir -p "$HOME/.android/srikandi-buana-signing"
chmod 700 "$HOME/.android/srikandi-buana-signing"
umask 077
```

```bash
keytool -genkeypair -v \
  -keystore "$HOME/.android/srikandi-buana-signing/public-apk-key.jks" \
  -storetype PKCS12 \
  -alias srikandi-public-apk \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Export the public certificate for inventory and future verification:

```bash
keytool -exportcert -rfc \
  -keystore "$HOME/.android/srikandi-buana-signing/public-apk-key.jks" \
  -alias srikandi-public-apk \
  -file "$HOME/.android/srikandi-buana-signing/public-apk-certificate.pem"
```

## Protect the APK release key

- Store the `.jks` and its passwords in the organization's approved encrypted password manager or secrets vault, with a second protected backup.
- Limit access to the release owners and use a strong password. This workflow uses a PKCS12 keystore; set `ANDROID_KEY_PASSWORD` to the same value as `ANDROID_KEYSTORE_PASSWORD`. Keep the password in the approved vault and record the SHA-256 certificate fingerprint.
- Do not commit the keystore, passwords, or their Base64 encoding; do not send them in chat or issues.
- The APK release key is distinct from the future Play upload key and Play app-signing key. Losing it means already-distributed APKs cannot be updated with the same certificate; users would have to uninstall before installing a differently signed build.

## Configure the GitHub Actions environment

Create a GitHub Actions environment named `android-public-apk-signing`. Add a required reviewer (the organization's release owner), and add these environment secrets/values:

- `ANDROID_KEYSTORE_BASE64` — Base64 encoding of `public-apk-key.jks`.
- `ANDROID_KEYSTORE_PASSWORD` — keystore password.
- `ANDROID_KEY_ALIAS` — `srikandi-public-apk`.
- `ANDROID_KEY_PASSWORD` — private-key password.

From the repository root, the GitHub CLI can send the Base64 value to the environment secret store without printing it:

```bash
base64 < "$HOME/.android/srikandi-buana-signing/public-apk-key.jks" | tr -d '\r\n' | gh secret set ANDROID_KEYSTORE_BASE64 --env android-public-apk-signing
```

Set password secrets through **Settings → Environments → android-public-apk-signing → Environment secrets**; do not place their values in shell history. `gh secret set` requires GitHub CLI authorization and repository access. GitHub supports environment-scoped secrets, and the reviewer gate helps prevent unreviewed runs from accessing them.

The workflow `.github/workflows/android-public-apk.yml` builds an APK candidate and a SHA-256 checksum. It stores them as a temporary Actions artifact for 30 days; it does not publish the APK publicly. First review and test the APK, then choose the organization's public download location. Do not call a build artifact a release until device, security, and policy checks are complete.

## Google Play setup later

When the organization opens Play Console:

1. Create the app with package ID `id.srikandibuana.mobile` and opt into Play App Signing with a Google-generated app-signing key.
2. Generate a **new** upload key and certificate for AAB uploads. Do not reuse the public APK release key.
3. Create the protected GitHub Actions environment `android-release-signing` and configure its own `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` values for that upload key.
4. Increase `android.versionCode` in `apps/mobile/app.json`, then run the manual **Android signed app bundle** workflow. It creates an AAB signed by the Play upload key.
5. Plan the APK-to-Play migration: because the signatures differ by design, direct users will need to uninstall the earlier APK and install the Play build. Warn them before the switch; server-side member/account data remains online, but local-only settings and sessions may be cleared.

## Direct distribution and Android verification

A public APK can be built without a Play Console account, but building is not the same as being cleared for broad distribution. Android's developer-verification rollout started in Indonesia on September 30, 2026 for participating stores. For direct distribution beyond those stores, Android's guidance recommends registering the developer and package in Android Developer Console ahead of the wider rollout. Check the current requirements before public release: [Android developer verification](https://developer.android.com/developer-verification/guides).
