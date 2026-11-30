import "server-only";
import { neon } from "@neondatabase/serverless";
import postgres from "postgres";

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
  const client = postgres(connectionString, {
    max: 1,
    prepare: false,
    ssl: "require",
    idle_timeout: 20,
    connect_timeout: 30,
  });

  const runner = async (
    queryOrStrings: TemplateStringsArray | string,
    ...values: unknown[]
  ): Promise<Record<string, unknown>[]> => {
    const result =
      typeof queryOrStrings === "string"
        ? await client.unsafe(queryOrStrings, values as never[], { prepare: false })
        : await client(queryOrStrings, ...(values as never[]));
    return result as unknown as Record<string, unknown>[];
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
