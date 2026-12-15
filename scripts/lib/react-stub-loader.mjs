// Pendaftaran hook resolusi stub-react untuk skrip uji harness.
// Dipakai lewat: node --import ./scripts/lib/react-stub-loader.mjs scripts/…
import { register } from "node:module";

register(new URL("./react-stub-hooks.mjs", import.meta.url));
