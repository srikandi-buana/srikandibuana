import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mobileRoot = resolve(here, "..");
const app = JSON.parse(readFileSync(resolve(mobileRoot, "app.json"), "utf8")).expo;
const eas = JSON.parse(readFileSync(resolve(mobileRoot, "eas.json"), "utf8"));
const easIgnorePath = resolve(mobileRoot, ".easignore");
const easIgnore = existsSync(easIgnorePath) ? readFileSync(easIgnorePath, "utf8") : "";
const errors = [];
const warnings = [];
const requireRelease = (condition, message) => {
  if (!condition) errors.push(message);
};

requireRelease(app.name === "Srikandi Buana", "Nama aplikasi Android harus Srikandi Buana.");
requireRelease(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(app.version), "Versi aplikasi harus mengikuti format semver.");
requireRelease(app.android?.package === "id.srikandibuana.mobile", "Application ID harus id.srikandibuana.mobile yang telah dikonfirmasi.");
requireRelease(Number.isInteger(app.android?.versionCode) && app.android.versionCode > 0, "android.versionCode harus bilangan bulat positif.");
requireRelease(Boolean(app.extra?.eas?.projectId), "EAS projectId belum disetel.");
requireRelease(Boolean(app.owner), "EAS owner belum disetel.");
requireRelease(eas.cli?.appVersionSource === "local", "Sumber versi EAS harus mengikuti versi aplikasi lokal yang ditinjau.");
requireRelease(eas.build?.production?.android?.buildType === "app-bundle", "Profil production harus menghasilkan Android App Bundle.");
requireRelease(eas.build?.production?.autoIncrement === true, "Profil production harus menaikkan versionCode secara otomatis.");
requireRelease(app.scheme === "srikandibuana", "Deep-link scheme tidak sesuai kontrak aplikasi.");
const splashPlugin = (app.plugins ?? []).find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-splash-screen");
requireRelease(app.splash === undefined, "SDK 58 tidak menerima field splash legacy; konfigurasi splash harus menggunakan plugin expo-splash-screen.");
requireRelease(splashPlugin?.[1]?.image === "./assets/splash-logo.png", "Splash native harus memakai lockup logo vertikal resmi melalui plugin expo-splash-screen.");
requireRelease(existsSync(resolve(mobileRoot, "assets/splash-chime.wav")), "Nada pembuka tidak ditemukan.");
requireRelease(existsSync(easIgnorePath), "apps/mobile/.easignore wajib ada agar arsip EAS tidak mengirim kredensial lokal.");
for (const pattern of ["node_modules/", ".expo/", "android/", "credentials/", "credentials.json", "*.jks", "*.keystore", "*-firebase-adminsdk-*.json", "*service-account*.json"]) {
  requireRelease(easIgnore.includes(pattern), `.easignore wajib mengecualikan pola ${pattern}.`);
}
requireRelease(!existsSync(resolve(mobileRoot, "android")), "Folder android/ hasil prebuild lokal terdeteksi. Gunakan proyek Expo managed yang bersih agar app.json dan plugin diterapkan.");

for (const asset of [
  app.icon,
  app.splash?.image,
  app.android?.adaptiveIcon?.foregroundImage,
  splashPlugin?.[1]?.image,
  ...((app.plugins ?? []).filter((plugin) => Array.isArray(plugin) && plugin[0] === "expo-notifications").map((plugin) => plugin[1]?.icon)),
]) {
  if (typeof asset === "string") requireRelease(existsSync(resolve(mobileRoot, asset)), `Aset konfigurasi tidak ditemukan: ${asset}`);
}

const help = readFileSync(resolve(mobileRoot, "app/help.tsx"), "utf8");
const settings = readFileSync(resolve(mobileRoot, "app/settings.tsx"), "utf8");
const register = readFileSync(resolve(mobileRoot, "app/register.tsx"), "utf8");
for (const [screen, source] of [["Bantuan", help], ["Pengaturan", settings]]) {
  requireRelease(source.includes("/kebijakan/privasi"), `${screen} harus menautkan ke kebijakan privasi umum, bukan hanya kebijakan formulir bergabung.`);
  requireRelease(source.includes("/kebijakan/hak-data-pribadi"), `${screen} harus menyediakan jalur ke prosedur hak data/penghapusan.`);
  requireRelease(source.includes("/kontak?tujuan=privasi"), `${screen} harus menyediakan jalur yang dapat digunakan untuk mengajukan permintaan data/penghapusan akun.`);
}

requireRelease(register.includes('path === "privasi" ? "/kebijakan/privasi" : "/syarat"'), "Pendaftaran harus menautkan persetujuan ke kebijakan privasi umum.");

const contactPage = readFileSync(resolve(mobileRoot, "../../src/app/(public)/kontak/page.tsx"), "utf8");
requireRelease(contactPage.includes("permintaan hak data pribadi atau penutupan akun"), "Halaman kontak harus menjelaskan permintaan hak data/penghapusan akun.");
requireRelease(contactPage.includes("mailto:") && contactPage.includes("Kirim permintaan melalui kanal resmi"), "Halaman kontak harus menyediakan tindakan permintaan nyata melalui kanal resmi yang dikonfigurasi.");

const firebaseConfig = resolve(mobileRoot, "google-services.json");
if (!existsSync(firebaseConfig)) warnings.push("google-services.json belum tersedia: push FCM native tidak dapat dibuktikan aktif; jangan mengiklankan push sebagai layanan siap.");

if (errors.length) {
  console.error("Android release preflight: FAIL");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("Android release configuration preflight: PASS");
  console.log(`- ${app.name} ${app.version} (${app.android.package}), versionCode ${app.android.versionCode}`);
  console.log(`- Production profile: Android ${eas.build.production.android.buildType}, autoIncrement enabled`);
  console.log("- Privacy and data-rights links are present in Help and Settings.");
  console.log("- EAS archive excludes generated native folders and local signing/admin credentials.");
  for (const warning of warnings) console.warn(`WARN: ${warning}`);
  console.warn("This is a static config check only; it does not replace a signed EAS build, Play policy review, account-deletion verification, or physical-device QA.");
}
