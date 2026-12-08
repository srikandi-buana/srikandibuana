/**
 * Instrumentasi runtime Next: mencatat error tak tertangani pada render/rute
 * ke v9.audit_events (aksi `runtime.page_error`) agar insiden produksi dapat
 * didiagnosis tanpa akses log runtime. Tidak pernah melempar — jalur error
 * tidak boleh mengganggu respons.
 */
export async function register(): Promise<void> {
  // Tidak ada yang perlu didaftarkan; hook onRequestError cukup.
}

export async function onRequestError(
  error: unknown,
  request: Request | { url?: string; method?: string },
  context: Record<string, unknown>,
): Promise<void> {
  try {
    const err = error as { name?: string; message?: string; stack?: string; digest?: string };
    const payload = JSON.stringify({
      name: String(err?.name ?? "unknown").slice(0, 80),
      message: String(err?.message ?? error).slice(0, 500),
      digest: err?.digest ?? null,
      stack: String(err?.stack ?? "").split("\n").slice(0, 12).join(" | ").slice(0, 800),
      route: String((request as { url?: string })?.url ?? "?").slice(0, 300),
      method: String((request as { method?: string })?.method ?? "?"),
      routerKind: String((context as { routerKind?: string })?.routerKind ?? "?"),
      routePath: String((context as { routePath?: string })?.routePath ?? "?"),
    });
    const { getV9Sql } = await import("@/lib/db");
    const sql = getV9Sql();
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (NULL, NULL, 'runtime.page_error', 'http_request', ${String((request as { url?: string })?.url ?? "unknown").slice(0, 300)}, ${payload}::jsonb)
    `;
  } catch {
    // Diamkan: instrumentasi tidak boleh menggagalkan apa pun.
  }
}
