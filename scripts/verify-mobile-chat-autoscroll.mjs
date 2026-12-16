import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const screen = readFileSync(new URL("../apps/mobile/app/messages/[id].tsx", import.meta.url), "utf8");

assert.match(screen, /const messagesScrollRef = useRef<ScrollViewInstance \| null>\(null\)/);
assert.match(screen, /scrollToEnd\(\{ animated \}\)/, "Messages should offer a reusable scroll-to-latest action.");
assert.match(screen, /onContentSizeChange=\{\(\) => scrollToLatestMessage\(\)\}/, "New or resized messages should remain visible above the composer.");
assert.match(screen, /Keyboard\.addListener\(eventName, \(\) => scrollToLatestMessage\(\)\)/, "Opening the keyboard should keep the latest message in view.");
assert.match(screen, /<View style=\{styles\.composer\} onLayout=\{\(\) => scrollToLatestMessage\(\)\}/, "Composer height changes should adjust the message viewport to its end.");

console.log("Mobile chat latest-message auto-scroll contract: OK");
