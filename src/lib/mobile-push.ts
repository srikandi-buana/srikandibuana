/**
 * Native mobile push delivery via Expo Push API.
 *
 * This sends to registered Expo push tokens (provider='expo') stored in
 * v9.mobile_push_tokens. Delivery depends on FCM/APNs credentials being
 * configured for the Expo project; when credentials are missing, Expo will
 * report an error and we record it honestly (no fake "sent" claims).
 *
 * Web Push (VAPID) remains separate in src/lib/pesan-push.ts.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";

type PushPayload = {
  title: string;
  body: string;
  route?: string;
  channelId?: string;
};

type TokenRow = {
  id: string;
  token: string;
  provider: string;
};

type ExpoTicket = {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
};

function isExpoToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[A-Za-z0-9\-_+\/=]+\]$/.test(token);
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

async function loadActiveTokens(userId: string): Promise<TokenRow[]> {
  const sql = getV9Sql();
  return rowsFromResult<TokenRow>(await sql`
    SELECT id::text AS id, token, provider
    FROM v9.mobile_push_tokens
    WHERE user_id = ${userId}
      AND revoked_at IS NULL
      AND provider = 'expo'
      AND COALESCE((SELECT push_notifications FROM v9.messages_preferences WHERE user_id = ${userId}), true)
    ORDER BY last_seen_at DESC
    LIMIT 20
  `);
}

async function markFailure(tokenId: string): Promise<void> {
  const sql = getV9Sql();
  await sql`
    UPDATE v9.mobile_push_tokens
    SET failure_count = failure_count + 1,
        last_failure_at = now(),
        updated_at = now()
    WHERE id = ${tokenId}::uuid
  `;
}

async function revokeToken(tokenId: string): Promise<void> {
  const sql = getV9Sql();
  await sql`
    UPDATE v9.mobile_push_tokens
    SET revoked_at = now(),
        updated_at = now(),
        last_failure_at = now()
    WHERE id = ${tokenId}::uuid AND revoked_at IS NULL
  `;
}

/** Send a native push notification to all active mobile devices for a user. */
export async function kirimPushMobileKePengguna(
  userId: string,
  payload: PushPayload
): Promise<number> {
  let tokens: TokenRow[];
  try {
    tokens = await loadActiveTokens(userId);
  } catch (reason) {
    // Migration may not be applied yet; fail quietly so business flows continue.
    console.warn("[mobile-push] load tokens failed", safeErrorName(reason));
    return 0;
  }

  const eligible = tokens.filter((t) => isExpoToken(t.token));
  if (eligible.length === 0) return 0;

  const messages = eligible.map((t) => ({
    to: t.token,
    title: payload.title,
    body: payload.body,
    sound: "default" as const,
    channelId: payload.channelId ?? "default",
    priority: "high" as const,
    data: payload.route ? { route: payload.route } : {}
  }));

  let tickets: ExpoTicket[] = [];
  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(8_000)
    });
    const json = (await response.json().catch(() => null)) as { data?: ExpoTicket[] } | null;
    if (!response.ok) {
      await Promise.allSettled(eligible.map((token) => markFailure(token.id)));
      console.warn("[mobile-push] expo push request rejected", response.status);
      return 0;
    }
    tickets = Array.isArray(json?.data) ? json!.data : [];
  } catch (reason) {
    await Promise.allSettled(eligible.map((token) => markFailure(token.id)));
    console.warn("[mobile-push] expo push request failed", safeErrorName(reason));
    return 0;
  }

  let sent = 0;
  for (let i = 0; i < eligible.length; i++) {
    const token = eligible[i];
    const ticket = tickets[i];
    if (!ticket) {
      await markFailure(token.id).catch(() => undefined);
      continue;
    }
    if (ticket.status === "ok") {
      sent += 1;
      continue;
    }
    const errorCode = ticket.details?.error;
    if (errorCode === "DeviceNotRegistered") {
      await revokeToken(token.id).catch(() => undefined);
    } else {
      await markFailure(token.id).catch(() => undefined);
    }
  }
  return sent;
}
