/**
 * Klasifikasi error koneksi database untuk kebijakan retry — modul murni
 * tanpa I/O agar dapat diuji langsung oleh scripts/verify-db-retry-contract.mjs.
 *
 * Latar (insiden 2026-12-01): Supavisor sesekali mematikan soket yang sedang
 * dipakai; postgres.js melempar `write CONNECTION_DESTROYED host:port`
 * (Errors.connection) yang TIDAK ada dalam daftar retry lama, sehingga render
 * halaman gagal menjadi 500 walaupun kueri tidak pernah terkirim.
 */

export const CONNECT_ERROR_CODES = new Set([
  "ECONNRESET",
  "ECONNABORTED",
  "EPIPE",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "CONNECTION_CLOSED",
  "CONNECTION_DESTROYED",
  "CONNECTION_ERROR",
  "CONNECT_TIMEOUT",
  "CONNECT_ERROR",
  "SOCKET_ERROR",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/** Awal kueri yang idempoten (aman diulang tanpa efek samping). */
const READ_VERB = /^\s*(?:SELECT|SHOW|EXPLAIN|TABLE|WITH)\b/i;

/** Kata kunci DML/DDL — bila muncul, kueri dianggap tulis (konservatif). */
const WRITE_KEYWORD = /\b(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE|CALL|DO)\b/i;

const SOCKET_MESSAGE = /\b(?:ECONNRESET|ECONNABORTED|EPIPE|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|CONNECTION_DESTROYED|CONNECTION_CLOSED)\b/;

export function errorCodeOf(error: unknown): string | null {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" ? code : null;
}

/**
 * Penanda timeout buatan sendiri: guard per percobaan ("Query timed out
 * after ...") atau anggaran total kueri ("Query budget exceeded ...").
 * Keduanya dihitung dalam anggaran kueri — jangan dilipatgandakan oleh
 * pembungkus retry luar.
 */
export function isGuardTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.startsWith("Query timed out after") || error.message.startsWith("Query budget exceeded"))
  );
}

export function isConnectionError(error: unknown): boolean {
  const code = errorCodeOf(error);
  if (code && CONNECT_ERROR_CODES.has(code)) return true;
  return error instanceof Error && SOCKET_MESSAGE.test(error.message);
}

/**
 * Hanya kueri baca (idempoten) yang boleh diulang otomatis. `WITH` dihitung
 * baca selama tidak memuat kata kunci DML/DDL (CTE modifikasi data dianggap
 * tulis). Kata kunci di literal teks → klasifikasi tulis → aman (tanpa retry).
 */
export function isReadOnlyQuery(queryText: string): boolean {
  return READ_VERB.test(queryText) && !WRITE_KEYWORD.test(queryText);
}

/**
 * Retry otomatis hanya untuk kueri BACA + error koneksi (termasuk timeout
 * guard — baca idempoten). Kueri tulis tidak pernah diulang otomatis (risiko
 * terpakai dua kali).
 */
export function shouldRetryQuery(error: unknown, queryText: string): boolean {
  return isReadOnlyQuery(queryText) && isConnectionError(error);
}
