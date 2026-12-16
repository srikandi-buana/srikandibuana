const fs = require("node:fs");
const path = require("node:path");

/**
 * Firebase configuration is intentionally not committed. Include it only when
 * a local/EAS build has supplied the ignored google-services.json file.
 */
module.exports = ({ config }) => {
  const googleServicesPath = path.join(__dirname, "google-services.json");
  return {
    ...config,
    android: {
      ...config.android,
      ...(fs.existsSync(googleServicesPath)
        ? { googleServicesFile: "./google-services.json" }
        : {}),
    },
  };
};
