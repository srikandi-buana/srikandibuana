import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const origin = "https://srikandibuana.vercel.app";
const staleOrigin = "https://srikandi-buana.vercel.app";
const publicRoutes = [
  { file: "../src/app/(public)/page.tsx", path: "/" },
  { file: "../src/app/(public)/profil/page.tsx", path: "/profil" },
  { file: "../src/app/(public)/program/page.tsx", path: "/program" },
  { file: "../src/app/(public)/pelatihan/page.tsx", path: "/pelatihan" },
  { file: "../src/app/(public)/kegiatan/page.tsx", path: "/kegiatan" },
  { file: "../src/app/(public)/kabar/page.tsx", path: "/kabar" },
  { file: "../src/app/(public)/galeri/page.tsx", path: "/galeri" },
  { file: "../src/app/(public)/kemitraan/page.tsx", path: "/kemitraan" },
  { file: "../src/app/(public)/dokumen/page.tsx", path: "/dokumen" },
  { file: "../src/app/(public)/faq/page.tsx", path: "/faq" },
  { file: "../src/app/(public)/kontak/page.tsx", path: "/kontak" },
  { file: "../src/app/(public)/gabung/page.tsx", path: "/gabung" },
  { file: "../src/app/(public)/privasi/page.tsx", path: "/privasi" },
  { file: "../src/app/(public)/bantuan/page.tsx", path: "/bantuan" },
];

const [layout, robots, sitemap, publicLayout, home, nextConfig, llms, publicMetadata] = await Promise.all([
  readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/robots.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app/sitemap.ts", import.meta.url), "utf8"),
  readFile(new URL("../src/app/(public)/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/(public)/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../next.config.ts", import.meta.url), "utf8"),
  readFile(new URL("../public/llms.txt", import.meta.url), "utf8"),
  readFile(new URL("../src/lib/public-metadata.ts", import.meta.url), "utf8"),
]);
const routeMetadata = await Promise.all(
  publicRoutes.map(({ file }) => readFile(new URL(file, import.meta.url), "utf8")),
);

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
assert.ok(publicMetadata.includes("alternates: { canonical: path }"), "Shared page metadata must emit canonical URLs.");
assert.ok(publicMetadata.includes("url: path"), "Shared page metadata must emit each route's Open Graph URL.");
assert.ok(publicMetadata.includes("siteName: \"Srikandi Buana\""), "Open Graph data must identify the site.");
assert.ok(publicMetadata.includes("images:"), "Open Graph data must retain a share image.");
assert.ok(publicMetadata.includes("description,"), "Open Graph data must retain the page description.");
for (const [index, route] of publicRoutes.entries()) {
  assert.ok(
    routeMetadata[index].includes("publicPageMetadata({"),
    `Public route ${route.path} must use the shared metadata contract.`,
  );
  assert.ok(
    routeMetadata[index].includes(`path: "${route.path}"`),
    `Missing canonical/share path on public route ${route.path}.`,
  );
}
assert.ok(llms.startsWith("# Srikandi Buana"), "The public llms.txt guide must be present.");
assert.ok(nextConfig.includes("Content-Security-Policy"), "The application must publish a CSP header.");
assert.ok(nextConfig.includes("Permissions-Policy"), "The application must publish a Permissions-Policy header.");

console.log("Public SEO metadata, structured data, security headers and route visibility contracts passed.");
