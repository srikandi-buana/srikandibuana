/**
 * Uji coba Horizon 1 ketertelusuran produk — cerita petani, asal usaha,
 * label mitra, dan QR kemasan (tautan ke halaman publik produk).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = new URL("..", import.meta.url).pathname;
const nodeRequire = createRequire(import.meta.url);

async function loadTs(relPath) {
  const ts = await import("typescript");
  const source = readFileSync(`${root}${relPath}`, "utf8");
  const out = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText.replace(/from "([^."][^"]*)"/g, (match, spec) => {
    return `from "${pathToFileURL(nodeRequire.resolve(spec)).href}"`;
  });
  return import(`data:text/javascript;base64,${Buffer.from(out, "utf8").toString("base64")}`);
}

function extractQueryParams(source, functionName) {
  const startIndex = source.indexOf(`export async function ${functionName}(`);
  assert.notEqual(startIndex, -1, `${functionName} harus ada di business-catalog.ts`);
  const endIndex = source.indexOf("export async function", startIndex + 10);
  const body = source.slice(startIndex, endIndex === -1 ? source.length : endIndex);
  const sqlIndex = body.indexOf("sql`");
  assert.notEqual(sqlIndex, -1, `${functionName} harus punya template SQL`);
  const sqlStart = sqlIndex + 4;
  const sqlEnd = body.indexOf("`", sqlStart);
  return body.slice(sqlStart, sqlEnd);
}

function toPositionalQuery(text, context) {
  const values = [];
  const transformed = text.replace(/\$\{([A-Za-z0-9_.]+)\}/g, (_match, path) => {
    let value = context;
    for (const segment of path.split(".")) value = value?.[segment];
    values.push(value);
    return `$${values.length}`;
  });
  return { sql: transformed, values };
}

const migrations = {
  "0015": "db/migrations/0015_business_catalog_inventory.sql",
  "0060": "db/migrations/0060_product_story_traceability.sql",
  "0061": "db/migrations/0061_business_product_images.sql",
  "0062": "db/migrations/0062_business_product_lots.sql",
};

async function makeDatabase() {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS v9;
    CREATE TABLE IF NOT EXISTS v9.organizations (id uuid PRIMARY KEY, name text NOT NULL, slug text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'active');
    CREATE TABLE IF NOT EXISTS v9.user_accounts (id uuid PRIMARY KEY, email text, status text);
    CREATE TABLE IF NOT EXISTS v9.schema_migrations (name text PRIMARY KEY, checksum text, applied_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS v9.audit_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid NOT NULL REFERENCES v9.organizations(id),
      actor_user_id uuid REFERENCES v9.user_accounts(id),
      action text NOT NULL,
      entity_type text NOT NULL,
      entity_id text,
      before_state jsonb,
      after_state jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS v9.field_applications (
      field_key text NOT NULL,
      organization_id uuid NOT NULL REFERENCES v9.organizations(id),
      is_enabled boolean NOT NULL DEFAULT true,
      PRIMARY KEY (field_key, organization_id)
    );
    CREATE ROLE v9_app;
    GRANT USAGE ON SCHEMA v9 TO v9_app;
  `);
  for (const key of ["0015", "0060", "0061", "0062"]) {
    await db.exec(readFileSync(`${root}${migrations[key]}`, "utf8"));
  }
  await db.exec(`
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA v9 TO v9_app;
    INSERT INTO v9.organizations (id, name, slug, status) VALUES ('00000000-0000-4000-8000-000000000001', 'KWT Srikandi Buana', 'srikandi-buana', 'active');
    INSERT INTO v9.user_accounts (id, email, status) VALUES ('00000000-0000-4000-8000-000000000002', 'tester@example.test', 'active');
    INSERT INTO v9.field_applications (field_key, organization_id, is_enabled) VALUES ('usaha', '00000000-0000-4000-8000-000000000001', true);
  `);
  return {
    async query(text, values = []) {
      return db.query(text, values);
    },
    async exec(text) {
      return db.exec(text);
    },
  };
}

let passed = 0;

async function scenario(name, fn) {
  const original = { ...process.env };
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in original)) delete process.env[key];
    }
    Object.assign(process.env, original);
  }
}

const input = await loadTs("src/lib/business-product-input.ts");
const qr = await loadTs("src/lib/product-qr.ts");
const catalogSource = readFileSync(`${root}src/app/actions/business-catalog.ts`, "utf8");

await scenario("parsePartnerLabels memvalidasi label mitra", () => {
  assert.equal(input.parsePartnerLabels("Care Peduli, Rainforest Alliance").labels.join("|"), "Care Peduli|Rainforest Alliance");
  assert.equal(input.parsePartnerLabels("Care Peduli, care peduli ,  Care Peduli  ").labels.length, 1, "duplikat dihapus tanpa mempedulikan huruf besar");
  assert.equal(input.parsePartnerLabels("").labels.length, 0, "kosong valid menjadi daftar kosong");
  assert.equal(input.parsePartnerLabels("A").ok, false, "label terlalu pendek ditolak");
  assert.equal(input.parsePartnerLabels(Array.from({ length: 11 }, (_, index) => `Label ${index + 1}`).join(", ")).ok, false, "maksimal 10 label");
  assert.equal(input.parseImagePaths("/images/produk/a-kemasan.jpg\n/isi.jpg").paths.length, 2);
  assert.equal(input.parseImagePaths("javascript:alert(1)").ok, false, "jalur tidak sah ditolak");
  assert.equal(input.parseImagePaths("https://cdn.contoh.id/foto.jpg").ok, true, "https diizinkan");
  assert.equal(input.parseImagePaths([...Array(11)].map((_, index) => `/f${index}.jpg`).join("\n")).ok, false, "maksimal 10 foto");
  assert.equal(input.imagePathsToFormValue(["/a.jpg", "/b.jpg"]), "/a.jpg\n/b.jpg");
  assert.equal(input.isValidOriginLabel(""), true);
  assert.equal(input.isValidOriginLabel("Dusun Gintung"), true);
  assert.equal(input.isValidOriginLabel("x"), false);
  assert.equal(input.isValidFarmerStory("Cerita petani yang panjangnya cukup."), true);
  assert.equal(input.isValidFarmerStory("pendek"), false);
  assert.equal(input.partnerLabelsToFormValue(["a", "b"]), "a, b");
});

await scenario("productPublicUrl dan productQrLabelLines membentuk tautan QR yang jujur", () => {
  delete process.env.APP_URL;
  delete process.env.DOCUMENT_VERIFICATION_ORIGIN;
  assert.equal(qr.productPublicUrl("kopi-kintamani"), "https://srikandibuana.vercel.app/produk/kopi-kintamani");
  process.env.DOCUMENT_VERIFICATION_ORIGIN = "https://contoh.vercel.app";
  assert.equal(qr.productPublicUrl("kopi tubruk"), "https://contoh.vercel.app/produk/kopi%20tubruk");
  process.env.APP_URL = "http://tidak-aman.example";
  assert.throws(() => qr.productPublicUrl("kopi"), /trusted HTTPS/i, "asal non-https ditolak");
  delete process.env.APP_URL;
  const withOrigin = qr.productQrLabelLines("Kopi Kintamani", "Dusun Gintung");
  assert.equal(withOrigin.name, "Kopi Kintamani");
  assert.equal(withOrigin.origin, "Asal: Dusun Gintung");
  assert.equal(withOrigin.footer, "KWT Srikandi Buana");
  assert.match(withOrigin.hint, /Pindai/);
  const withoutOrigin = qr.productQrLabelLines("Kopi Kintamani", null);
  assert.equal(withoutOrigin.origin, "Asal: KWT Srikandi Buana");
});

await scenario("skema 0060 menambah kolom cerita, asal, dan label mitra", async () => {
  const db = await makeDatabase();
  const columns = await db.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'v9' AND table_name = 'business_products'
       AND column_name IN ('origin_label','farmer_story','partner_labels')`,
  );
  assert.equal(columns.rows.length, 3, "ketiga kolom wajib ada");
  const migrationRow = await db.query(
    `SELECT count(*)::int AS total FROM v9.schema_migrations WHERE name = '0060_product_story_traceability.sql'`,
  );
  assert.equal(migrationRow.rows[0].total, 1, "migrasi tercatat di schema_migrations");
});

await scenario("createBusinessProduct dan updateBusinessProduct memakai kolom ketertelusuran", async () => {
  const db = await makeDatabase();
  const identity = {
    organizationId: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000002",
  };
  const createParams = toPositionalQuery(extractQueryParams(catalogSource, "createBusinessProduct"), {
    identity,
    sku: "KPI-001",
    slug: "kopi-kintamani",
    name: "Kopi Kintamani",
    category: "Kopi",
    kind: "physical",
    unit: "250 g",
    sellingPrice: 45000,
    costEstimate: 30000,
    description: "Kopi arabika dari kebun anggota.",
    producer: "KWT Srikandi Buana",
    originLabel: "Dusun Gintung, Kaliwungu Selatan",
    farmerStory: "Ditanam oleh Ibu Sri di kebun keluarga sejak 2019.",
    partners: { labels: ["Care Peduli", "Rainforest Alliance"] },
    trackStock: true,
  });
  await db.query(createParams.sql, createParams.values);
  const created = await db.query(
    `SELECT origin_label, farmer_story, partner_labels FROM v9.business_products WHERE sku = 'KPI-001'`,
  );
  assert.equal(created.rows[0].origin_label, "Dusun Gintung, Kaliwungu Selatan");
  assert.equal(created.rows[0].farmer_story, "Ditanam oleh Ibu Sri di kebun keluarga sejak 2019.");
  assert.deepEqual([...created.rows[0].partner_labels], ["Care Peduli", "Rainforest Alliance"]);
  const createAudit = await db.query(
    `SELECT after_state FROM v9.audit_events WHERE action = 'business_product.created'`,
  );
  assert.equal(createAudit.rows.length, 1);
  assert.equal(createAudit.rows[0].after_state.origin_label, "Dusun Gintung, Kaliwungu Selatan");

  const updateParams = toPositionalQuery(extractQueryParams(catalogSource, "updateBusinessProduct"), {
    identity,
    productId: (await db.query(`SELECT id::text AS id FROM v9.business_products WHERE sku = 'KPI-001'`)).rows[0].id,
    category: "Kopi",
    unit: "250 g",
    sellingPrice: 50000,
    costEstimate: 30000,
    producer: "KWT Srikandi Buana",
    description: "Kopi arabika dari kebun anggota.",
    originLabel: "Dusun Gintung",
    farmerStory: "Cerita diperbarui setelah panen raya November 2026.",
    partners: { labels: [] },
  });
  await db.query(updateParams.sql, updateParams.values);
  const updated = await db.query(
    `SELECT selling_price::int AS selling_price, origin_label, farmer_story, partner_labels FROM v9.business_products WHERE sku = 'KPI-001'`,
  );
  assert.equal(updated.rows[0].selling_price, 50000);
  assert.equal(updated.rows[0].origin_label, "Dusun Gintung");
  assert.equal(updated.rows[0].farmer_story, "Cerita diperbarui setelah panen raya November 2026.");
  assert.deepEqual([...updated.rows[0].partner_labels], [], "label mitra dapat dikosongkan");
});

await scenario("galeri foto ikut terhapus berantai dan hapus produk dijaga riwayat", async () => {
  const db = await makeDatabase();
  const identity = {
    organizationId: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000002",
  };
  const createParams = toPositionalQuery(extractQueryParams(catalogSource, "createBusinessProduct"), {
    identity,
    sku: "GAL-001",
    slug: "produk-galeri",
    name: "Produk Galeri",
    category: "Uji",
    kind: "physical",
    unit: "1 pcs",
    sellingPrice: 10000,
    costEstimate: 5000,
    description: "Bahan uji galeri foto produk.",
    producer: "KWT Uji",
    originLabel: "Dusun Uji",
    farmerStory: "Cerita uji galeri foto produk.",
    partners: { labels: [] },
    trackStock: true,
  });
  await db.query(createParams.sql, createParams.values);
  const productId = (await db.query(`SELECT id::text AS id FROM v9.business_products WHERE sku = 'GAL-001'`)).rows[0].id;
  await db.query(
    `INSERT INTO v9.business_product_images (organization_id, field_key, product_id, image_path, alt_text, caption, position, created_by)
     VALUES ($1, 'usaha', $2::uuid, '/images/produk/a-kemasan.jpg', 'Foto a', 'Kemasan', 0, $3::uuid),
            ($1, 'usaha', $2::uuid, '/images/produk/a-isi.jpg', 'Foto b', 'Isi', 1, $3::uuid)`,
    [identity.organizationId, productId, identity.userId],
  );
  const deleteParams = toPositionalQuery(extractQueryParams(catalogSource, "deleteBusinessProduct"), {
    identity,
    productId,
  });
  await db.query(deleteParams.sql, deleteParams.values);
  const imagesLeft = await db.query(
    `SELECT count(*)::int AS total FROM v9.business_product_images WHERE product_id = $1::uuid`,
    [productId],
  );
  assert.equal(imagesLeft.rows[0].total, 0, "foto terhapus berantai saat produk dihapus");
  const audit = await db.query(
    `SELECT count(*)::int AS total FROM v9.audit_events WHERE action = 'business_product.deleted'`,
  );
  assert.equal(audit.rows[0].total, 1, "penghapusan meninggalkan jejak audit");

  const create2 = toPositionalQuery(extractQueryParams(catalogSource, "createBusinessProduct"), {
    identity,
    sku: "GAL-002",
    slug: "produk-berstok",
    name: "Produk Berstok",
    category: "Uji",
    kind: "physical",
    unit: "1 pcs",
    sellingPrice: 10000,
    costEstimate: 5000,
    description: "Bahan uji penjagaan hapus.",
    producer: "KWT Uji",
    originLabel: "Dusun Uji",
    farmerStory: "Cerita uji penjagaan hapus produk.",
    partners: { labels: [] },
    trackStock: true,
  });
  await db.query(create2.sql, create2.values);
  const secondId = (await db.query(`SELECT id::text AS id FROM v9.business_products WHERE sku = 'GAL-002'`)).rows[0].id;
  await db.query(
    `INSERT INTO v9.business_warehouses (organization_id, field_key, warehouse_code, warehouse_name, created_by)
     VALUES ($1, 'usaha', 'GDG-TES', 'Gudang Uji', $2::uuid)`,
    [identity.organizationId, identity.userId],
  );
  const warehouseId = (await db.query(`SELECT id::text AS id FROM v9.business_warehouses WHERE warehouse_code = 'GDG-TES'`)).rows[0].id;
  await db.query(
    `INSERT INTO v9.business_product_stock (product_id, warehouse_id, organization_id, field_key, on_hand, reserved, updated_by)
     VALUES ($1::uuid, $2::uuid, $3, 'usaha', 5, 0, $4::uuid)`,
    [secondId, warehouseId, identity.organizationId, identity.userId],
  );
  const blockedParams = toPositionalQuery(extractQueryParams(catalogSource, "deleteBusinessProduct"), {
    identity,
    productId: secondId,
  });
  await db.query(blockedParams.sql, blockedParams.values);
  const stillThere = await db.query(
    `SELECT count(*)::int AS total FROM v9.business_products WHERE id = $1::uuid`,
    [secondId],
  );
  assert.equal(stillThere.rows[0].total, 1, "produk berstok/mutasi tidak dapat dihapus");
});

await scenario("batas basis data menolak data di luar aturan", async () => {
  const db = await makeDatabase();
  await db.query(
    `INSERT INTO v9.business_products
       (organization_id, field_key, sku, slug, product_name, unit_label, selling_price, status, publication_status, track_stock)
     VALUES ('00000000-0000-4000-8000-000000000001', 'usaha', 'KPI-002', 'kopi-robusta', 'Kopi Robusta', '250 g', 30000, 'draft', 'private', true)`,
  );
  const idRow = await db.query(`SELECT id::text AS id FROM v9.business_products WHERE sku = 'KPI-002'`);
  const productId = idRow.rows[0].id;
  await assert.rejects(
    db.query(
      `UPDATE v9.business_products SET partner_labels = $1::text[] WHERE id = $2::uuid`,
      [[...Array(11)].map((_, index) => `Label ${index + 1}`), productId],
    ),
    /business_products_partner_labels_size|violates check constraint/i,
    "lebih dari 10 label mitra ditolak basis data",
  );
  await assert.rejects(
    db.query(`UPDATE v9.business_products SET farmer_story = $1 WHERE id = $2::uuid`, ["pendek", productId]),
    /business_products_farmer_story_len|violates check constraint/i,
    "cerita terlalu pendek ditolak basis data",
  );
  await assert.rejects(
    db.query(`UPDATE v9.business_products SET origin_label = $1 WHERE id = $2::uuid`, ["x", productId]),
    /business_products_origin_label_len|violates check constraint/i,
    "asal usaha terlalu pendek ditolak basis data",
  );
});

console.log(`\n${passed} skenario lolos`);
