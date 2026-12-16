import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const gradlePath = resolve(mobileRoot, "android/app/build.gradle");
const required = [
  "ANDROID_KEYSTORE_PATH",
  "ANDROID_KEYSTORE_PASSWORD",
  "ANDROID_KEY_ALIAS",
  "ANDROID_KEY_PASSWORD",
];

for (const key of required) {
  if (!process.env[key]) throw new Error(`Required signing input is missing: ${key}`);
}
if (!existsSync(process.env.ANDROID_KEYSTORE_PATH)) {
  throw new Error("The configured Android upload keystore file is missing.");
}
if (!existsSync(gradlePath)) {
  throw new Error("Generated android/app/build.gradle not found; run Expo prebuild first.");
}

let gradle = readFileSync(gradlePath, "utf8");
const signingConfigs = gradle.match(/    signingConfigs \{\n([\s\S]*?)\n    \}\n    buildTypes \{/);
if (!signingConfigs) throw new Error("Could not find the expected Expo signingConfigs block.");
if (/\brelease\s*\{/.test(signingConfigs[1])) {
  throw new Error("A release signing config already exists; refusing to patch it twice.");
}

gradle = gradle.replace(
  signingConfigs[0],
  `    signingConfigs {\n${signingConfigs[1]}\n        release {\n            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))\n            storeType "PKCS12"\n            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")\n            keyAlias System.getenv("ANDROID_KEY_ALIAS")\n            keyPassword System.getenv("ANDROID_KEY_PASSWORD")\n        }\n    }\n    buildTypes {`,
);

const buildTypesStart = gradle.indexOf("    buildTypes {");
const releaseStart = gradle.indexOf("        release {", buildTypesStart);
const releaseEnd = gradle.indexOf("\n        }", releaseStart);
if (buildTypesStart < 0 || releaseStart < 0 || releaseEnd < 0) {
  throw new Error("Could not locate the generated release build type.");
}
const releaseBlock = gradle.slice(releaseStart, releaseEnd);
if (!releaseBlock.includes("signingConfig signingConfigs.debug")) {
  throw new Error("Expected Expo's default debug signing in release; refusing to continue.");
}
gradle = `${gradle.slice(0, releaseStart)}${releaseBlock.replace(
  "signingConfig signingConfigs.debug",
  "signingConfig signingConfigs.release",
)}${gradle.slice(releaseEnd)}`;

writeFileSync(gradlePath, gradle);
console.log("Generated Android release build is configured to use the protected upload-key environment variables.");
