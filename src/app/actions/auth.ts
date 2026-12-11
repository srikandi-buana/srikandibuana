"use server";

import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authenticateCredentials } from "@/lib/auth-service";
import { SESSION_COOKIE, CONTEXT_COOKIE } from "@/lib/identity";
import { revokeCurrentSession, requireIdentity } from "@/lib/session";

export interface LoginState {
  error?: string;
}

/** Browser login uses the shared V9 credential/session issuer. */
export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  let result;
  try {
    const requestHeaders = await headers();
    const forwardedIp =
      requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      requestHeaders.get("x-real-ip") ||
      "unknown";
    result = await authenticateCredentials(email, password, {
      ipAddress: forwardedIp,
      userAgent: requestHeaders.get("user-agent")
    });
  } catch {
    return { error: "Layanan masuk sedang tidak tersedia. Silakan coba kembali." };
  }

  if (!result.ok) return { error: result.error };

  const jar = await cookies();
  jar.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: result.expiresIn
  });

  redirect(result.redirectTo);
}

export async function logout(): Promise<void> {
  await revokeCurrentSession();
  redirect("/masuk");
}

/**
 * Switch the active role binding ("context") of the current account.
 * The target must be one of the server-resolved assignments for this account.
 */
export async function switchIdentityContext(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const target = String(formData.get("assignment_id") ?? "").trim();
  const match = (identity.contexts ?? []).find((ctx) => ctx.assignmentId === target);
  if (!match) redirect("/app");

  const jar = await cookies();
  jar.set(CONTEXT_COOKIE, match.assignmentId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8
  });

  redirect(match.home);
}
