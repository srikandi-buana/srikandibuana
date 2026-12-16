import { NextResponse } from "next/server";
import { authenticateCredentials } from "@/lib/auth-service";
import { getIdentity, revokeSessionToken } from "@/lib/session";
import { isSameOrigin } from "@/lib/request-origin";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function bearerToken(request: Request): string | null {
  const value = request.headers.get("authorization");
  if (!value) return null;
  const match = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(value);
  return match?.[1] ?? null;
}

function jsonError(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

/**
 * Native session endpoint. It issues the same V9 session as browser login,
 * but returns the opaque token once so the app can place it in SecureStore.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && !isSameOrigin(origin, [
    request.headers.get("host"),
    request.headers.get("x-forwarded-host")
  ])) {
    return jsonError(403, "Permintaan masuk ditolak karena asal tidak dikenal.");
  }

  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return jsonError(415, "Gunakan pengiriman JSON untuk masuk aplikasi.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Format data masuk tidak valid.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError(400, "Format data masuk tidak valid.");
  }
  const data = body as Record<string, unknown>;
  if (typeof data.email !== "string" || typeof data.password !== "string") {
    return jsonError(400, "Email dan kata sandi wajib diisi.");
  }

  const forwardedIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const result = await authenticateCredentials(data.email, data.password, {
    ipAddress: forwardedIp,
    userAgent: request.headers.get("user-agent")
  });

  if (!result.ok) {
    const status = result.error.startsWith("Percobaan masuk terlalu banyak") ? 429 : 401;
    return jsonError(status, result.error);
  }

  return NextResponse.json({
    ok: true,
    token: result.token,
    expiresIn: result.expiresIn
  }, { headers: NO_STORE });
}

/** Return only the server-resolved identity for an authenticated native token. */
export async function GET(request: Request) {
  if (!bearerToken(request)) return jsonError(401, "Token perangkat tidak tersedia.");
  const identity = await getIdentity();
  if (!identity) return jsonError(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  return NextResponse.json({
    ok: true,
    identity: {
      userId: identity.userId,
      organizationId: identity.organizationId,
      name: identity.name,
      memberId: identity.memberId,
      role: identity.role,
      roleKey: identity.roleKey,
      scope: identity.scope,
      home: identity.home,
      field: identity.field ?? null,
      permissions: identity.permissions,
      assignmentId: identity.assignmentId,
      contexts: identity.contexts
    }
  }, { headers: NO_STORE });
}

/** Revoke the V9 session on the server before the app clears SecureStore. */
export async function DELETE(request: Request) {
  const token = bearerToken(request);
  if (!token) return jsonError(401, "Token perangkat tidak tersedia.");
  const identity = await getIdentity();
  if (!identity) return jsonError(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  try {
    await revokeSessionToken(token);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return jsonError(503, "Sesi belum dapat ditutup. Silakan coba kembali.");
  }
}
