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

  // Self-fetch an RSC page from inside this lambda to observe real status/timing.
  const origin = process.env.APP_URL || "https://srikandibuana.vercel.app";
  for (const path of ["/faq", "/"]) {
    const pageR = await withTimeout(
      (async () => {
        const start = Date.now();
        const res = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(25000), cache: "no-store" });
        const text = await res.text();
        return `status=${res.status} total=${Date.now() - start}ms size=${text.length} head=${text.slice(0, 120).replace(/\s+/g, " ")}`;
      })(),
      30000,
      `page${path}`,
    );
    lines.push(`page${path} ok=${pageR.ok} ${pageR.ms}ms ${pageR.detail}`);
  }

  return new NextResponse(lines.join("\n"), { status: 200, headers: { "content-type": "text/plain" } });
}
