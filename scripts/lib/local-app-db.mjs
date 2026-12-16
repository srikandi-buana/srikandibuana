/**
 * Harness database lokal untuk uji responsif halaman (scripts/test-responsive-pages.mjs).
 *
 * Menjalankan PostgreSQL penuh dalam proses (PGlite) di belakang protokol wire
 * standar (pglite-socket) sehingga aplikasi Next.js dapat berjalan apa adanya
 * melalui driver postgres.js (ssl:"require") — termasuk jembatan TLS kecil yang
 * memahami paket SSLRequest PostgreSQL. Seluruh 74 migrasi diterapkan, lalu
 * di-seed organisasi, empat akun peran, keanggotaan aktif, dan token sesi
 * (cookie `sb_v9_session`) untuk login palsu tanpa layanan autentikasi eksternal.
 *
 * Modul ini murni infrastruktur uji; tidak dipakai oleh aplikasi.
 */
import { readdirSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";
import tls from "node:tls";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function loadHarnessDeps() {
  try {
    return {
      PGlite: require("@electric-sql/pglite").PGlite,
      PGLiteSocketServer: require("@electric-sql/pglite-socket").PGLiteSocketServer,
    };
  } catch {
    throw new Error(
      "Dependensi harness tidak lengkap. Jalankan: npm ci --include=dev"
    );
  }
}

/** Token sesi deterministik per peran — dipakai sebagai nilai cookie uji. */
export const SESSION_TOKENS = {
  admin: "token-sesi-uji-admin-000000000000000000000000000000000000",
  pendiri: "token-sesi-uji-pendiri-000000000000000000000000000000000000",
  sekretaris: "token-sesi-uji-sekretaris-000000000000000000000000000000000000",
  bendahara: "token-sesi-uji-bendahara-000000000000000000000000000000000000",
  anggota: "token-sesi-uji-anggota-000000000000000000000000000000000000",
};

export async function startLocalDatabase() {
  const { PGlite, PGLiteSocketServer } = loadHarnessDeps();
  const db = await PGlite.create();

  // PGLiteSocketServer mengabaikan port:0 (selalu 5432) — pilih acak + retry.
  let server;
  for (let attempt = 0; attempt < 20; attempt++) {
    server = new PGLiteSocketServer({
      db,
      port: 20000 + Math.floor(Math.random() * 20000),
      host: "127.0.0.1",
    });
    try {
      await server.start();
      break;
    } catch (error) {
      if (!/EADDRINUSE/.test(String(error?.code ?? error))) throw error;
      server = undefined;
    }
  }
  if (!server) throw new Error("Tidak ada port bebas untuk PGLiteSocketServer");

  for (const role of ["v9_app", "v9_migrator"]) {
    try {
      await db.exec(`CREATE ROLE ${role}`);
    } catch {
      /* sudah dibuat migrasi */
    }
  }

  const files = readdirSync(join(root, "db/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    try {
      await db.exec(readFileSync(join(root, "db/migrations", file), "utf8"));
    } catch (error) {
      throw new Error(`Migrasi ${file} gagal: ${error.message}`);
    }
  }

  const q = async (text, params = []) => (await db.query(text, params)).rows;
  await q(
    "INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('srikandi-buana','KWT Srikandi Buana','Srikandi Buana') ON CONFLICT (slug) DO NOTHING"
  );
  const org = (
    await q("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")
  )[0].id;

  const people = {};
  for (const [key, name, email] of [
    ["admin", "Ratna Wulandari", "admin@example.test"],
    ["sekretaris", "Siti Aminah", "sekretaris@example.test"],
    ["bendahara", "Dewi Lestari", "bendahara@example.test"],
    ["anggota", "Sari Wijayanti", "anggota@example.test"],
    ["pendiri", "Rahmawati Putri", "pendiri@example.test"],
  ]) {
    people[key] = (
      await q("INSERT INTO v9.people(full_name,email) VALUES($1,$2) RETURNING id", [
        name,
        email,
      ])
    )[0].id;
  }

  const accounts = {};
  for (const [key, personId] of Object.entries(people)) {
    accounts[key] = (
      await q(
        "INSERT INTO v9.user_accounts(person_id,email,password_hash,status,email_verified_at,must_change_password) VALUES($1,$2,$3,'active',now(),false) RETURNING id",
        [personId, `${key}@example.test`, "x"]
      )
    )[0].id;
    await q(
      "INSERT INTO v9.memberships(organization_id,person_id,member_number,status,valid_from) VALUES($1,$2,$3,'active',current_date)",
      [org, personId, `KWT-2026-${String(Object.keys(accounts).length).padStart(4, "0")}`]
    );
  }

  const roles = {
    admin: "organization_admin",
    sekretaris: "secretary",
    bendahara: "treasurer",
    anggota: "member",
    pendiri: "super_admin",
  };
  for (const [key, roleKey] of Object.entries(roles)) {
    await q(
      "INSERT INTO v9.role_assignments(organization_id,user_id,role_key,scope_kind,is_active) VALUES($1,$2,$3,'organization',true)",
      [org, accounts[key], roleKey]
    );
    await q(
      "INSERT INTO v9.sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')",
      [accounts[key], createHash("sha256").update(SESSION_TOKENS[key]).digest("hex")]
    );
  }

  // Jembatan TLS: aplikasi memakai ssl:"require" sedangkan pglite-socket polos.
  // Protokol PG: klien kirim SSLRequest (8 byte) → balas "S" → TLS handshake
  // → paket startup PG diteruskan polos ke pglite-socket.
  const tlsDir = join(root, ".cache/responsive-test/tls");
  if (!existsSync(join(tlsDir, "server.pem"))) {
    mkdirSync(tlsDir, { recursive: true });
    execFileSync("openssl", [
      "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "3650",
      "-keyout", join(tlsDir, "server.key"), "-out", join(tlsDir, "server.pem"),
      "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1",
    ]);
  }
  const secureContext = tls.createSecureContext({
    key: readFileSync(join(tlsDir, "server.key")),
    cert: readFileSync(join(tlsDir, "server.pem")),
  });
  const bridge = net.createServer((raw) => {
    raw.once("data", (first) => {
      const upstream = net.connect(server.port, "127.0.0.1");
      const sslRequest = first.length >= 8 && first.readUInt32BE(4) === 80877103;
      const wire = sslRequest
        ? (raw.write(Buffer.from("S")),
          new tls.TLSSocket(raw, { isServer: true, secureContext }))
        : raw;
      if (first.length > (sslRequest ? 8 : 0)) {
        upstream.write(first.subarray(sslRequest ? 8 : 0));
      }
      wire.pipe(upstream).pipe(wire);
      upstream.on("error", () => wire.destroy());
    });
    raw.on("error", () => {});
  });
  await new Promise((resolve) => bridge.listen(0, "127.0.0.1", resolve));

  return {
    db,
    port: server.port,
    sslPort: bridge.address().port,
    /** URL koneksi yang aman untuk V9_DATABASE_URL (postgres.js, ssl require). */
    url: `postgres://postgres@127.0.0.1:${bridge.address().port}/postgres`,
    cookies: Object.fromEntries(
      Object.entries(SESSION_TOKENS).map(([key, token]) => [key, token])
    ),
    org,
    async stop() {
      bridge.close();
      await server.stop();
    },
  };
}
