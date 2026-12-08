/**
 * Uji coba Horizon 2 — lot panen per produk (petak → lot → produk).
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
  assert.notEqual(startIndex, -1, `${functionName} harus ada`);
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

const migrations = [
  "db/migrations/0015_business_catalog_inventory.sql",
  "db/migrations/0060_product_story_traceability.sql",
  "db/migrations/0061_business_product_images.sql",
  "db/migrations/0062_business_product_lots.sql",
];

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
  for (const relPath of migrations) {
    await db.exec(readFileSync(`${root}${relPath}`, "utf8"));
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

async function seedProduct(db, identity, sku, slug) {
  await db.query(
    `INSERT INTO v9.business_products
       (organization_id, field_key, sku, slug, product_name, unit_label, selling_price, status, publication_status, track_stock, created_by, updated_by)
     VALUES ($1, 'usaha', $2, $3, 'Produk Uji', '1 kg', 10000, 'active', 'private', true, $4, $4)`,
    [identity.organizationId, sku, slug, identity.userId],
  );
  return (await db.query(`SELECT id::text AS id FROM v9.business_products WHERE sku = $1`, [sku])).rows[0].id;
}

let passed = 0;

async function scenario(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } finally {
    /* noop */
  }
}

const qr = await loadTs("src/lib/product-qr.ts");
const lotSource = readFileSync(`${root}src/app/actions/business-lots.ts`, "utf8");
const catalogSource = readFileSync(`${root}src/app/actions/business-catalog.ts`, "utf8");

const identity = {
  organizationId: "00000000-0000-4000-8000-000000000001",
  userId: "00000000-0000-4000-8000-000000000002",
};

await scenario("lotPublicUrl dan lotQrLabelLines membentuk QR lot yang jujur", () => {
  delete process.env.APP_URL;
  delete process.env.DOCUMENT_VERIFICATION_ORIGIN;
  assert.equal(qr.lotPublicUrl("lot-2026-001"), "https://srikandibuana.vercel.app/lot/lot-2026-001");
  process.env.APP_URL = "http://tidak-aman.example";
  assert.throws(() => qr.lotPublicUrl("lot-2026-001"), /trusted HTTPS/i);
  delete process.env.APP_URL;
  const lines = qr.lotQrLabelLines("LOT-2026-001", "Keripik Pisang Manis Gintung", "20 Nov 2026");
  assert.equal(lines.code, "LOT-2026-001");
  assert.equal(lines.product, "Keripik Pisang Manis Gintung");
  assert.equal(lines.harvest, "Panen 20 Nov 2026");
  assert.match(lines.hint, /lot panen/);
  assert.equal(qr.lotQrLabelLines("LOT-1", "Produk", null).harvest, "Panen tercatat kelompok");
});

await scenario("skema 0062 mengunci riwayat lot dan aturan publikasi", async () => {
  const db = await makeDatabase();
  const columns = await db.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'v9' AND table_name = 'business_product_lots'
       AND column_name IN ('lot_code','harvest_date','plot_label','geo_point','geo_polygon','quantity_label')`,
  );
  assert.equal(columns.rows.length, 6);
  const productId = await seedProduct(db, identity, "LOTUJI-1", "produk-uji-1");
  await assert.rejects(
    db.query(
      `INSERT INTO v9.business_product_lots (organization_id, field_key, product_id, lot_code, slug, publication_status)
       VALUES ($1, 'usaha', $2::uuid, 'LOT-X1', 'lot-x1', 'published')`,
      [identity.organizationId, productId],
    ),
    /business_product_lots_publication_ck|violates check constraint/i,
    "publikasi tanpa penandatangan ditolak",
  );
});

await scenario("aksi lot: buat, sunting, terbitkan, dan hapus dengan jejak audit", async () => {
  const db = await makeDatabase();
  const productId = await seedProduct(db, identity, "LOTUJI-2", "produk-uji-2");
  const input = {
    productId,
    lotCode: "LOT-2026-901",
    slug: "lot-2026-901",
    harvestDate: "2026-11-20",
    plotLabel: "Kebun uji",
    geoPoint: "-6.9500, 110.1300",
    quantityLabel: "10 kg",
    notes: "Catatan uji lot panen.",
  };
  const createParams = toPositionalQuery(extractQueryParams(lotSource, "createBusinessProductLot"), { identity, input });
  await db.query(createParams.sql, createParams.values);
  const row = (await db.query(`SELECT id::text AS id, lot_code, publication_status FROM v9.business_product_lots WHERE lot_code = 'LOT-2026-901'`)).rows[0];
  assert.equal(row.lot_code, "LOT-2026-901");
  assert.equal(row.publication_status, "private");

  const updateParams = toPositionalQuery(extractQueryParams(lotSource, "updateBusinessProductLot"), {
    identity,
    lotId: row.id,
    input: { ...input, quantityLabel: "12 kg", plotLabel: "Kebun uji timur" },
  });
  await db.query(updateParams.sql, updateParams.values);
  const changed = (await db.query(`SELECT quantity_label, plot_label FROM v9.business_product_lots WHERE lot_code = 'LOT-2026-901'`)).rows[0];
  assert.equal(changed.quantity_label, "12 kg");
  assert.equal(changed.plot_label, "Kebun uji timur");

  const publishParams = toPositionalQuery(extractQueryParams(lotSource, "updateBusinessProductLotPublication"), {
    identity,
    lotId: row.id,
    target: "published",
  });
  await db.query(publishParams.sql, publishParams.values);
  const published = (await db.query(`SELECT publication_status, published_by IS NOT NULL AS signed FROM v9.business_product_lots WHERE lot_code = 'LOT-2026-901'`)).rows[0];
  assert.equal(published.publication_status, "published");
  assert.equal(published.signed, true);

  const deleteParams = toPositionalQuery(extractQueryParams(lotSource, "deleteBusinessProductLot"), {
    identity,
    lotId: row.id,
  });
  await db.query(deleteParams.sql, deleteParams.values);
  const gone = await db.query(`SELECT count(*)::int AS total FROM v9.business_product_lots WHERE lot_code = 'LOT-2026-901'`);
  assert.equal(gone.rows[0].total, 0);
  const audits = await db.query(
    `SELECT action FROM v9.audit_events WHERE entity_type = 'business_product_lot' ORDER BY action`,
  );
  assert.deepEqual(
    audits.rows.map((rowItem) => rowItem.action),
    ["business_product_lot.created", "business_product_lot.deleted", "business_product_lot.publication.published", "business_product_lot.updated"],
  );
});

await scenario("produk dengan riwayat lot tidak dapat dihapus", async () => {
  const db = await makeDatabase();
  const productId = await seedProduct(db, identity, "LOTUJI-3", "produk-uji-3");
  const input = {
    productId,
    lotCode: "LOT-2026-902",
    slug: "lot-2026-902",
    harvestDate: "2026-11-21",
    plotLabel: "Kebun uji",
    geoPoint: "-6.9500, 110.1300",
    quantityLabel: "5 kg",
    notes: "Catatan uji penjagaan.",
  };
  const createParams = toPositionalQuery(extractQueryParams(lotSource, "createBusinessProductLot"), { identity, input });
  await db.query(createParams.sql, createParams.values);

  const deleteParams = toPositionalQuery(extractQueryParams(catalogSource, "deleteBusinessProduct"), {
    identity,
    productId,
  });
  await db.query(deleteParams.sql, deleteParams.values);
  const still = await db.query(`SELECT count(*)::int AS total FROM v9.business_products WHERE id = $1::uuid`, [productId]);
  assert.equal(still.rows[0].total, 1, "produk berlot tidak terhapus");
});

console.log(`\n${passed} skenario lolos`);
