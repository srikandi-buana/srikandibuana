import "server-only";
import { neon } from "@neondatabase/serverless";
import postgres from "postgres";
import { CONNECT_ERROR_CODES, isGuardTimeout, shouldRetryQuery } from "@/lib/db-errors";

type V9Sql = ReturnType<typeof neon>;

type V9Global = typeof globalThis & {
  __srikandiV9Sql?: V9Sql;
};

/**
 * Server-only connection for the V9 application schema.
 * It intentionally uses a dedicated env name so an old DATABASE_URL cannot
 * accidentally point this generation at the legacy application database.
 *
 * Two transports are supported, returning the same row-array shape:
 * - Neon hosts (`*.neon.tech`) use the Neon SQL-over-HTTP driver, unchanged.
 * - Any other PostgreSQL host (for example Supabase) uses postgres.js over
 *   TCP with prepared statements disabled, which is safe with transaction
 *   poolers and mirrors the stateless one-statement query contract that the
 *   Neon HTTP driver enforces.
 */
export function getV9Sql(): V9Sql {
  const connectionString = process.env.V9_DATABASE_URL?.trim();

  if (!connectionString) {
    throw new Error("V9_DATABASE_URL is not configured.");
  }

  if (!/^postgres(?:ql)?:\/\//i.test(connectionString)) {
    throw new Error("V9_DATABASE_URL must be a PostgreSQL connection URL.");
  }

  const globalForV9 = globalThis as V9Global;
  if (!globalForV9.__srikandiV9Sql) {
    globalForV9.__srikandiV9Sql = isNeonHost(connectionString)
      ? neon(connectionString)
      : createTcpSql(connectionString);
  }

  return globalForV9.__srikandiV9Sql;
}

function isNeonHost(connectionString: string): boolean {
  try {
    return /\.neon\.tech$/i.test(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

function createTcpSql(connectionString: string): V9Sql {
  let client = postgres(connectionString, {
    // Supabase Supavisor (transaction pooler) membatasi klien; tiap fungsi
    // serverless sebaiknya memegang segelintir soket saja. max:1 menghindari
    // stampede koneksi antar-lambda yang menyebabkan antrean pool macet
    // (kueri paralel di halaman tetap berjalan, hanya berbagi satu soket).
    max: 1,
    prepare: false,
    // TLS WAJIB bawaan (produksi); lingkungan e2e/self-host tanpa TLS menon-
    // aktifkan secara eksplisit lewat V9_DATABASE_SSL=disable — tanpa diam-diam
    // melemahkan koneksi yang tidak menyatakannya.
    ssl: process.env.V9_DATABASE_SSL === "disable" ? false : "require",
    // Warm functions keep one session open across request bursts; closing it
    // too eagerly forced a fresh TLS handshake on every quiet gap between
    // visitors, but idle yang terlalu lama menahan soket pooler (dan soket
    // yang dipotong pooler di sisi server berubah jadi lubang hitam 20 detik).
    idle_timeout: 15,
    connect_timeout: 10,
    // Soket yang terlalu tua memicu CONNECTION_CLOSED dari pooler; buang
    // sebelum pooler yang menutup agar tidak ada kueri yang menulis ke soket
    // mati.
    max_lifetime: 60,
    types: {
      // Contract parity with the Neon driver: string parameters pass through
      // raw so SQL casts (e.g. `::jsonb`) interpret them exactly once. Without
      // this override postgres.js JSON-stringifies values destined for
      // json/jsonb, double-encoding app-side JSON strings into JSON string
      // scalars (which then fail CHECK(jsonb_typeof(x) = 'object') constraints).
      json: {
        to: 114,
        from: [114, 3802],
        serialize: (x: unknown): string =>
          typeof x === "string" ? x : JSON.stringify(x),
        parse: (x: string): unknown => JSON.parse(x),
      },
    },
  });

  // Bunuh koneksi/pool yang macet dan bangun ulang — kueri yang menggantung
  // tanpa batas akan mengunci soket tunggal selamanya tanpa guard ini.
  const QUERY_TIMEOUT_MS = 15_000;
  // Anggaran total per panggilan kueri (termasuk seluruh retry): mencegah
  // halaman menunggu 40-60 detik saat pooler sedang buruk (layar putih).
  const QUERY_BUDGET_MS = 24_000;
  const recycle = (): void => {
    try {
      void (client as unknown as { end: (o: { timeout: number }) => Promise<void> }).end({ timeout: 1 });
    } catch {
      // diamkan
    }
    client = postgres(connectionString, {
      max: 1,
      prepare: false,
      ssl: "require",
      idle_timeout: 15,
      connect_timeout: 10,
      max_lifetime: 60,
      types: {
        json: {
          to: 114,
          from: [114, 3802],
          serialize: (x: unknown): string =>
            typeof x === "string" ? x : JSON.stringify(x),
          parse: (x: string): unknown => JSON.parse(x),
        },
      },
    });
  };

  const RETRY_DELAYS_MS = [0, 60, 240];
  // Eksekusi kueri diantrekan serial di sini (bukan hanya di postgres.js):
  // guard dihitung sejak kueri benar-benar berjalan, bukan sejak dipanggil —
  // dan recycle saat timeout hanya menyentuh kueri yang sedang berjalan tanpa
  // membunuh kueri saudara (badai guard-retry pada burst Promise.all adalah
  // penyebab "sumber tidak tersedia" masal & layar putih 47 detik).
  let queueTail: Promise<unknown> = Promise.resolve();
  const runner = async (
    queryOrStrings: TemplateStringsArray | string,
    ...values: unknown[]
  ): Promise<Record<string, unknown>[]> => {
    const queryText = typeof queryOrStrings === "string" ? queryOrStrings : queryOrStrings[0];
    const executeChain = async (): Promise<Record<string, unknown>[]> => {
      const startedAt = Date.now();
      for (let attempt = 0; ; attempt += 1) {
        const remainingBudget = QUERY_BUDGET_MS - (Date.now() - startedAt);
        if (remainingBudget <= 0) {
          const error = new Error(`Query budget exceeded after ${QUERY_BUDGET_MS}ms.`) as Error & { code?: string };
          error.code = "CONNECT_TIMEOUT";
          throw error;
        }
        const execute = async (): Promise<Record<string, unknown>[]> => {
          const result =
            typeof queryOrStrings === "string"
              ? await client.unsafe(queryOrStrings, values as never[], { prepare: false })
              : await client(queryOrStrings, ...(values as never[]));
          return result as unknown as Record<string, unknown>[];
        };
        let timer: ReturnType<typeof setTimeout> | undefined;
        const guard = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            recycle();
            const error = new Error(`Query timed out after ${QUERY_TIMEOUT_MS}ms; pool recycled.`) as Error & { code?: string };
            error.code = "CONNECT_TIMEOUT";
            reject(error);
          }, Math.min(QUERY_TIMEOUT_MS, remainingBudget));
        });
        try {
          return await Promise.race([execute(), guard]);
        } catch (error) {
          // Kueri baca yang gagal karena soket mati/timeout aman diulang
          // (idempoten); kueri tulis tidak pernah diulang otomatis (risiko
          // ganda). Retry TANPA mematikan pool — recycle hanya terjadi di
          // guard, saat tidak ada kueri lain yang sedang berjalan.
          if (attempt < RETRY_DELAYS_MS.length - 1 && shouldRetryQuery(error, queryText)) {
            if (RETRY_DELAYS_MS[attempt + 1] > 0) {
              await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt + 1]));
            }
            continue;
          }
          throw error;
        } finally {
          clearTimeout(timer);
        }
      }
    };
    const task = queueTail.then(() => executeChain());
    queueTail = task.catch(() => undefined);
    return task;
  };

  return runner as unknown as V9Sql;
}

/** Normalize Neon HTTP query output to a row array without trusting its shape. */
export function rowsFromResult<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];

  if (result && typeof result === "object" && "rows" in result) {
    const rows = (result as { rows?: unknown }).rows;
    if (Array.isArray(rows)) return rows as T[];
  }

  return [];
}

// Daftar kode koneksi dipusatkan di src/lib/db-errors.ts (CONNECTION_DESTROYED
// termasuk — penyebab insiden 500 intermiten 2026-12-01).

/**
 * The Supabase pooler occasionally resets fresh connections (observed as
 * sporadic ECONNRESET while connecting, sometimes in short bursts). A few
 * immediate retries with tiny backoff turn those blips into milliseconds
 * instead of a failed page. Only wrap read-only work: a retried write could
 * apply twice.
 */
export async function withConnectRetry<T>(run: () => Promise<T>): Promise<T> {
  const delays = [0, 60, 240];
  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt] > 0) {
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
    try {
      return await run();
    } catch (error) {
      const code = (error as { code?: string }).code;
      // Timeout stall (guard/anggaran) sudah dihitung dalam anggaran kueri —
      // jangan diulang lagi oleh pembungkus ini (melipatgandakan waktu tunggu
      // menjadi 40-60 detik = layar putih).
      if (!code || !CONNECT_ERROR_CODES.has(code) || isGuardTimeout(error) || attempt === delays.length - 1) {
        throw error;
      }
    }
  }
  throw new Error("unreachable");
}
