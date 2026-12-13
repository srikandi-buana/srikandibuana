import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function unauthorized() {
  return NextResponse.json(
    { ok: false, pesan: "Sesi perangkat tidak valid atau sudah kedaluwarsa." },
    { status: 401, headers: NO_STORE }
  );
}

function badRequest(pesan: string, status = 400) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function readBearer(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization) return null;
  const match = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  return match ? match[1] : null;
}

type RegisterBody = {
  token?: unknown;
  provider?: unknown;
  platform?: unknown;
  deviceName?: unknown;
  appVersion?: unknown;
};

function normalizeProvider(value: unknown): "expo" | "fcm" | "apns" | null {
  return value === "expo" || value === "fcm" || value === "apns" ? value : null;
}

function normalizePlatform(value: unknown): "android" | "ios" | null {
  return value === "android" || value === "ios" ? value : null;
}

function normalizeToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  if (!token || token.length > 4096) return null;
  // Expo push tokens: ExponentPushToken[...] or ExpoPushToken[...]
  // FCM/APNs tokens are opaque strings. Allow a conservative charset.
  if (!/^[A-Za-z0-9:_\-\[\].=]+$/.test(token)) return null;
  return token;
}

function normalizeOptionalText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  return text.slice(0, max);
}

/** Register or refresh a native mobile push token for the authenticated account. */
export async function POST(request: Request) {
  if (!readBearer(request)) return unauthorized();
  const identity = await getIdentity();
  if (!identity) return unauthorized();

  let body: RegisterBody;
  try {
    body = (await request.json()) as RegisterBody;
  } catch {
    return badRequest("Format permintaan tidak valid.");
  }

  const token = normalizeToken(body.token);
  const provider = normalizeProvider(body.provider);
  const platform = normalizePlatform(body.platform);
  if (!token) return badRequest("Token push tidak valid.");
  if (!provider) return badRequest("Provider push tidak dikenali.");
  if (!platform) return badRequest("Platform push tidak dikenali.");

  const deviceName = normalizeOptionalText(body.deviceName, 120);
  const appVersion = normalizeOptionalText(body.appVersion, 40);

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO v9.mobile_push_tokens (
        user_id, organization_id, token, provider, platform, device_name, app_version,
        created_at, updated_at, last_seen_at, revoked_at, failure_count, last_failure_at
      ) VALUES (
        ${identity.userId}, ${identity.organizationId}, ${token}, ${provider}, ${platform},
        ${deviceName}, ${appVersion},
        now(), now(), now(), NULL, 0, NULL
      )
      ON CONFLICT (token) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        organization_id = EXCLUDED.organization_id,
        provider = EXCLUDED.provider,
        platform = EXCLUDED.platform,
        device_name = EXCLUDED.device_name,
        app_version = EXCLUDED.app_version,
        updated_at = now(),
        last_seen_at = now(),
        revoked_at = NULL
      RETURNING id::text AS id
    `);

    return NextResponse.json({
      ok: true,
      registered: true,
      tokenId: rows[0]?.id ?? null,
      delivery: "not_configured",
      pesan: "Token perangkat disimpan. Pengiriman push native akan aktif setelah kredensial server dikonfigurasi."
    }, { headers: NO_STORE });
  } catch (reason) {
    const name = safeErrorName(reason);
    // Missing table means migration has not been applied in this environment.
    if (name === "PostgresError" || name === "NeonDbError") {
      console.warn("[mobile-push-token] register failed", name);
    } else {
      console.warn("[mobile-push-token] register failed", name);
    }
    return NextResponse.json({
      ok: false,
      pesan: "Token push belum dapat disimpan. Pastikan migrasi database sudah diterapkan."
    }, { status: 503, headers: NO_STORE });
  }
}

/** Revoke a native mobile push token for the authenticated account. */
export async function DELETE(request: Request) {
  if (!readBearer(request)) return unauthorized();
  const identity = await getIdentity();
  if (!identity) return unauthorized();

  let body: { token?: unknown };
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return badRequest("Format permintaan tidak valid.");
  }

  const token = normalizeToken(body.token);
  if (!token) return badRequest("Token push tidak valid.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ token: string }>(await sql`
      UPDATE v9.mobile_push_tokens
      SET revoked_at = now(), updated_at = now()
      WHERE token = ${token}
        AND user_id = ${identity.userId}
        AND revoked_at IS NULL
      RETURNING token
    `);
    return NextResponse.json({ ok: true, revoked: rows.length > 0 }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-push-token] revoke failed", safeErrorName(reason));
    return NextResponse.json({
      ok: false,
      pesan: "Token push belum dapat dicabut."
    }, { status: 503, headers: NO_STORE });
  }
}
