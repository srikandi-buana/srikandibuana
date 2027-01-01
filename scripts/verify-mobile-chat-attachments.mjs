import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const screen = read("../apps/mobile/app/messages/[id].tsx");
const server = read("../src/lib/pesan-kirim.ts");
const downloadRoute = read("../src/app/api/files/[id]/route.ts");
const mobilePackage = JSON.parse(read("../apps/mobile/package.json"));

assert.match(screen, /expo-file-system\/legacy/);
assert.match(screen, /expo-sharing/);
assert.match(screen, /Authorization: `Bearer \$\{token\}`/);
assert.match(screen, /FileSystem\.downloadAsync\(/, "Mobile attachment links must download with authenticated headers.");
assert.match(screen, /download\.status < 200 \|\| download\.status >= 300/);
assert.match(screen, /setAttachmentPreview\(/, "Image attachments should have an in-app preview.");
assert.match(screen, /Sharing\.shareAsync\(/, "Attachments should be exportable to compatible apps or device storage.");
assert.doesNotMatch(screen, /Linking\.openURL\(/, "Native bearer-protected files cannot be opened as unauthenticated links.");
assert.match(downloadRoute, /authorization/);
assert.match(server, /Lampiran gagal disimpan/);
assert.match(server, /DELETE FROM v9\.file_blobs/);
assert.equal(mobilePackage.dependencies["expo-file-system"], "~58.0.18");
assert.equal(mobilePackage.dependencies["expo-sharing"], "~58.0.25");

console.log("Mobile authenticated chat attachment preview/download contract: OK");
