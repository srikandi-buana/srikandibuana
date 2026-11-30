import { NextResponse } from "next/server";

// TEMPORARY runtime diagnostics — DELETE after use.
export const dynamic = "force-dynamic";

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<{ label: string; ms: number; ok: boolean; detail: string }> {
  const start = Date.now();
  return Promise.race([
    p.then(
      (v) => ({ label, ms: Date.now() - start, ok: true, detail: typeof v === "string" ? v : JSON.stringify(v).slice(0, 300) }),
      (e) => ({ label, ms: Date.now() - start, ok: false, detail: `${(e as Error)?.name}: ${(e as Error)?.message}`.slice(0, 300) }),
    ),
    new Promise<{ label: string; ms: number; ok: boolean; detail: string }>((resolve) =>
      setTimeout(() => resolve({ label, ms: Date.now() - start, ok: false, detail: `TIMEOUT after ${ms}ms` }), ms),
    ),
  ]);
}

export async function GET() {
  const lines: string[] = [];
  lines.push(`env=${process.env.VERCEL_ENV ?? "?"} node=${process.version}`);
  const url = process.env.V9_DATABASE_URL ?? "";
  try {
    const u = new URL(url);
    lines.push(`host=${u.hostname} port=${u.port || "(default)"} user=${u.username}`);
  } catch {
    lines.push("V9_DATABASE_URL missing/invalid");
    return new NextResponse(lines.join("\n"), { status: 200, headers: { "content-type": "text/plain" } });
  }

  const { lookup } = await import("node:dns/promises");
  const { default: net } = await import("node:net");
  const { default: tls } = await import("node:tls");
  const u = new URL(url);

  const dnsR = await withTimeout(lookup(u.hostname), 5000, "dns");
  lines.push(`dns ok=${dnsR.ok} ${dnsR.ms}ms ${dnsR.detail}`);

  const tcpR = await withTimeout(
    new Promise<string>((resolve, reject) => {
      const s = net.connect({ host: u.hostname, port: Number(u.port || 5432) });
      s.setTimeout(4000, () => { s.destroy(); reject(new Error("tcp socket timeout")); });
      s.on("connect", () => { const d = `connected to ${s.remoteAddress}`; s.destroy(); resolve(d); });
      s.on("error", reject);
    }),
    5000,
    "tcp",
  );
  lines.push(`tcp ok=${tcpR.ok} ${tcpR.ms}ms ${tcpR.detail}`);

  const tlsR = await withTimeout(
    new Promise<string>((resolve, reject) => {
      const s = tls.connect({ host: u.hostname, port: Number(u.port || 5432), servername: u.hostname, rejectUnauthorized: true });
      s.setTimeout(4000, () => { s.destroy(); reject(new Error("tls socket timeout")); });
      s.on("secureConnect", () => { const d = `tls ok ${s.getProtocol()}`; s.destroy(); resolve(d); });
      s.on("error", reject);
    }),
    6000,
    "tls",
  );
  lines.push(`tls ok=${tlsR.ok} ${tlsR.ms}ms ${tlsR.detail}`);

  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const queryR = await withTimeout(
    (async () => {
      const sql = getV9Sql();
      const r = rowsFromResult(await sql`select current_user as u, (select count(*)::int as n from v9.organizations)`);
      return JSON.stringify(r);
    })(),
    10000,
    "query",
  );
  lines.push(`query ok=${queryR.ok} ${queryR.ms}ms ${queryR.detail}`);

  // Two sequential queries on one shared client.
  const seqR = await withTimeout(
    (async () => {
      const sql = getV9Sql();
      await sql`select 1 as a`;
      const r = rowsFromResult(await sql`select 2 as b`);
      return JSON.stringify(r);
    })(),
    10000,
    "seq2",
  );
  lines.push(`seq2 ok=${seqR.ok} ${seqR.ms}ms ${seqR.detail}`);

  // Four parallel queries on one shared client (matches page render pattern).
  const parR = await withTimeout(
    (async () => {
      const sql = getV9Sql();
      const rs = await Promise.all([sql`select 1 as a`, sql`select 2 as b`, sql`select 3 as c`, sql`select 4 as d`]);
      return JSON.stringify(rs.map(rowsFromResult));
    })(),
    10000,
    "par4-6543",
  );
  lines.push(`par4-6543 ok=${parR.ok} ${parR.ms}ms ${parR.detail}`);

  // Four parallel queries on a fresh session-mode (5432) client.
  const { default: postgres } = await import("postgres");
  const sessionUrl = url.replace(`:${u.port || 6543}/`, ":5432/");
  const par5432R = await withTimeout(
    (async () => {
      const s = postgres(sessionUrl, { max: 1, prepare: false, ssl: "require", idle_timeout: 20, connect_timeout: 15 });
      try {
        const rs = await Promise.all([s`select 1 as a`, s`select 2 as b`, s`select 3 as c`, s`select 4 as d`]);
        return JSON.stringify(rs.map((r) => [...r]));
      } finally {
        await s.end({ timeout: 5 });
      }
    })(),
    10000,
    "par4-5432",
  );
  lines.push(`par4-5432 ok=${par5432R.ok} ${par5432R.ms}ms ${par5432R.detail}`);

  // Self-fetch an RSC page from inside this lambda to observe real status/timing.
  const origin = process.env.APP_URL || "https://srikandibuana.vercel.app";
  for (const path of ["/faq"]) {
    const pageR = await withTimeout(
      (async () => {
        const start = Date.now();
        const res = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
        const text = await res.text();
        return `status=${res.status} total=${Date.now() - start}ms size=${text.length} head=${text.slice(0, 120).replace(/\s+/g, " ")}`;
      })(),
      10000,
      `page${path}`,
    );
    lines.push(`page${path} ok=${pageR.ok} ${pageR.ms}ms ${pageR.detail}`);
  }

  return new NextResponse(lines.join("\n"), { status: 200, headers: { "content-type": "text/plain" } });
}
