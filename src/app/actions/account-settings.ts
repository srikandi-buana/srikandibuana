"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/identity";
import { changePasswordForSession, type AccountSettingsResult } from "@/lib/account-settings";

export type { AccountSettingsResult };

export async function changeOwnPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<AccountSettingsResult> {
  const identity = await requireIdentity();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? "";
  const result = await changePasswordForSession(identity, token, input);
  if (result.ok) revalidatePath("/app/profil");
  return result;
}
