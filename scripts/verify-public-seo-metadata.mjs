import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const origin = "https://srikandibuana.vercel.app";
const staleOrigin = "https://srikandi-buana.vercel.app";

const [layout, robots, sitemap, publicLayout, home] = await Promise.all([
  readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/robots.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app/sitemap.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app/(public)/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/(public)/page.tsx", import.meta.url), "utf8"),
]);

assert.ok(
  layout.includes(`metadataBase: new URL(process.env.APP_URL || "${origin}")`),
  "Root metadataBase must honor APP_URL with the existing domain as compatibility fallback.",
);
assert.ok(!layout.includes(staleOrigin), "Root metadata must not retain the retired domain.");
assert.ok(robots.includes("process.env.APP_URL"));
assert.ok(sitemap.includes("process.env.APP_URL"));
assert.ok(robots.includes(origin), "robots.ts must publish the canonical host.");
assert.ok(robots.includes("/app/") && robots.includes("/studio/"), "Robots rules must exclude private workspaces.");
assert.ok(robots.includes("/api/"), "Robots rules must exclude API routes.");
assert.ok(sitemap.includes(origin), "sitemap.ts must use the verified Production origin.");
assert.ok(!sitemap.includes(staleOrigin), "Sitemap must not reference the retired domain.");
assert.ok(!sitemap.includes('"/app/'), "Sitemap must not publish authenticated workspace URLs.");
assert.ok(!sitemap.includes('"/studio/'), "Sitemap must not publish Studio URLs.");
assert.ok(!sitemap.includes('"/api/'), "Sitemap must not publish API URLs.");
assert.ok(!sitemap.includes('"/kebijakan'), "Sitemap must not advertise policy CMS routes that currently return 404.");
assert.ok(publicLayout.includes('type="application/ld+json"'), "Public layout must emit structured organization and website data.");
assert.ok(publicLayout.includes('"@type": "Organization"') && publicLayout.includes('"@type": "WebSite"'), "Public layout must describe the organization and website.");
assert.ok(
  home.includes("{settings.home.products && settings.features.productCatalogue ? ("),
  "The product section must render only when both product flags are enabled.",
);
assert.ok(
  !home.includes('hidden={!settings.home.products || !settings.features.productCatalogue}'),
  "A disabled product section must not leave hidden dead links in the HTML.",
);

console.log("Public SEO metadata and public-route visibility contract passed.");
