# Android signing for GitHub Actions and Google Play

## Chosen signing model

- Use **Play App Signing** and let Google generate and protect the app-signing key.
- Keep a separate organization-owned **upload key**. GitHub Actions uses this key to sign the AAB that is uploaded to Play.
- For a public APK that can update the Play-installed app, distribute the **universal APK signed by Google Play** from the app bundle. Do not publish a CI APK signed with the upload key: Play re-signs delivered APKs with the app-signing key, so the certificates would differ.
- A preview before the first Play-signed build can use Play internal testing. Do not label a separately signed APK as interchangeable with the Play version.

Google recommends keeping the upload key and app-signing key separate. Play App Signing can also provide a Google-signed universal APK for distribution outside Play. See [Use Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en).

## Generate the upload key locally

Run these commands in a trusted local Bash terminal (for example, the VS Code terminal). The key is created outside the repository. `keytool` prompts for passwords; do not add passwords as command-line flags.

```bash
SIGNING_DIR="$HOME/.android/srikandi-buana-signing"
mkdir -p "$SIGNING_DIR"
chmod 700 "$SIGNING_DIR"
umask 077

keytool -genkeypair -v \
  -keystore "$SIGNING_DIR/upload-key.jks" \
  -alias srikandi-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

keytool -exportcert -rfc \
  -keystore "$SIGNING_DIR/upload-key.jks" \
  -alias srikandi-upload \
  -file "$SIGNING_DIR/upload-certificate.pem"
```

`upload-certificate.pem` is the public certificate. Register it as the upload key in Play Console when configuring Play App Signing. Never upload `upload-key.jks` to the repository or share it in chat.

## Back up and protect the private key

- Store the `.jks` in the organization's approved encrypted password manager or encrypted secrets vault, with at least one protected backup.
- Store the keystore and key passwords in the same approved vault, with access restricted to the release owners. Keep a recovery copy under organization control.
- Do not put the keystore, passwords, or their Base64 encoding in Git, an issue, a pull request, or a chat.
- Google can reset a compromised upload key; the Google-managed app-signing key is a different key and must remain managed by Play.

## Configure GitHub Actions secrets

Create a GitHub Actions environment named `android-release-signing`. Protect it with a required reviewer (the organization's release owner), and add these environment secrets/values:

- `ANDROID_KEYSTORE_BASE64` — Base64 encoding of `upload-key.jks`.
- `ANDROID_KEYSTORE_PASSWORD` — keystore password.
- `ANDROID_KEY_ALIAS` — `srikandi-upload`.
- `ANDROID_KEY_PASSWORD` — private-key password.

From the repository root, the GitHub CLI can send only the Base64 value to the secret store without printing it in the terminal:

```bash
SIGNING_DIR="$HOME/.android/srikandi-buana-signing"
base64 < "$SIGNING_DIR/upload-key.jks" | tr -d '\r\n' | gh secret set ANDROID_KEYSTORE_BASE64 --env android-release-signing
```

Set the password secrets using GitHub's **Settings → Environments → android-release-signing → Environment secrets** page; do not include their values in shell history. `gh secret set` requires GitHub CLI authorization and access to this repository; if unavailable, use the GitHub settings page instead.

The workflow at `.github/workflows/android-signed-bundle.yml` runs manually, gates signing secrets behind that environment, creates an AAB, and uploads the AAB plus a SHA-256 checksum as a temporary Actions artifact. Once the AAB is uploaded to Play and Google has generated the app-signed APKs, download the universal APK from Play Console for the public direct-download channel.

## Before running a release build

- Confirm the Play Console app/package ID is `id.srikandibuana.mobile` and choose Play App Signing with a Google-generated app-signing key.
- Register the upload certificate in Play Console.
- Add the four environment values above, then run **Android signed app bundle** from the repository's GitHub Actions tab. The workflow uses the committed `android.versionCode`; increase it in `apps/mobile/app.json` and commit that change before each subsequent Play upload.
- Review the build log and checksum. Never share the `.jks` or any password to troubleshoot a failed run.
