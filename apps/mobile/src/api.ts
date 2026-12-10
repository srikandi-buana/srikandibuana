import * as SecureStore from "expo-secure-store";

export const MOBILE_SESSION_KEY = "sb_mobile_session";
export const MOBILE_CONTEXT_KEY = "sb_mobile_context";
export const API_ORIGIN =
  process.env.EXPO_PUBLIC_SRIKANDI_API_URL?.replace(/\/+$/, "") ??
  "https://srikandibuana.vercel.app";

export interface MobileIdentity {
  userId: string;
  organizationId: string;
  name: string;
  memberId: string;
  role: string;
  roleKey: string;
  scope: string;
  home: string;
  field: string | null;
  permissions: string[];
  assignmentId: string;
  contexts: Array<{
    assignmentId: string;
    roleKey: string;
    role: string;
    scope: string;
    field?: string;
    home: string;
  }>;
}

export class MobileApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "MobileApiError";
  }
}

export async function readMobileToken(): Promise<string | null> {
  return SecureStore.getItemAsync(MOBILE_SESSION_KEY);
}

export async function storeMobileToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(MOBILE_SESSION_KEY, token);
}

export async function deleteMobileToken(): Promise<void> {
  await SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
  await SecureStore.deleteItemAsync(MOBILE_CONTEXT_KEY);
}

export async function readMobileContext(): Promise<string | null> {
  return SecureStore.getItemAsync(MOBILE_CONTEXT_KEY);
}

export async function setMobileContext(assignmentId: string | null): Promise<void> {
  if (assignmentId) await SecureStore.setItemAsync(MOBILE_CONTEXT_KEY, assignmentId);
  else await SecureStore.deleteItemAsync(MOBILE_CONTEXT_KEY);
}

export async function mobileApi<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = await readMobileToken();
  if (!token) throw new MobileApiError("Sesi perangkat tidak tersedia.", 401);

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", "Bearer " + token);
  const context = await SecureStore.getItemAsync(MOBILE_CONTEXT_KEY);
  if (context) headers.set("X-SB-Context", context);
  // React Native fetch must generate the multipart boundary for FormData.
  // Only JSON/string payloads receive an explicit JSON content type.
  if (
    init.body !== undefined &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(API_ORIGIN + path, { ...init, headers });
  } catch {
    throw new MobileApiError("Tidak dapat terhubung ke server. Periksa jaringan Anda.", 0);
  }

  const payload = await response.json().catch(() => ({})) as {
    pesan?: string;
    error?: string;
  } & T;

  if (response.status === 401) {
    await deleteMobileToken();
    throw new MobileApiError(
      payload.pesan ?? "Sesi perangkat berakhir. Silakan masuk kembali.",
      401
    );
  }
  if (!response.ok) {
    throw new MobileApiError(
      payload.pesan ?? payload.error ?? "Permintaan belum dapat diproses.",
      response.status
    );
  }

  return payload;
}
