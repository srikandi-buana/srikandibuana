const fs = require("node:fs");
const path = require("node:path");

/**
 * Firebase configuration is intentionally not committed. Include it only when
 * a local/EAS build has supplied the ignored google-services.json file.
 */
module.exports = ({ config }) => {
  const googleServicesPath = path.join(__dirname, "google-services.json");
  const androidPushConfigured = fs.existsSync(googleServicesPath);
  // Push stays opt-in per build until client config and delivery are verified
  // together on real devices; a Firebase file alone is not an operational test.
  const androidPushEnabled = androidPushConfigured && process.env.EXPO_PUBLIC_ANDROID_PUSH_ENABLED === "true";
  return {
    ...config,
    android: {
      ...config.android,
      ...(androidPushConfigured ? { googleServicesFile: "./google-services.json" } : {}),
    },
    extra: {
      ...config.extra,
      // Fail closed in builds without Firebase's Android client configuration.
      // Calling the native token API without it can terminate some Android builds.
      androidPushConfigured,
      androidPushEnabled,
    },
  };
};
