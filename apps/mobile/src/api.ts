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
  const context = await readMobileContext();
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

  const isUpload = typeof FormData !== "undefined" && init.body instanceof FormData;
  const controller = new AbortController();
  const timeoutMs = isUpload ? 60000 : 15000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // If caller provided a signal, forward abort.
  const callerSignal = init.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  }

  try {
    let response: Response;
    try {
      response = await fetch(API_ORIGIN + path, { ...init, headers, signal: controller.signal });
    } catch (cause) {
      const aborted = cause instanceof Error && cause.name === "AbortError";
      if (aborted && callerSignal?.aborted) {
        throw new MobileApiError("Permintaan dibatalkan.", 0);
      }
      if (aborted) {
        throw new MobileApiError("Server tidak merespons. Periksa jaringan Anda lalu coba lagi.", 0);
      }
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
      const message =
        payload.pesan ??
        payload.error ??
        (response.status === 404
          ? "Layanan ini belum tersedia di server. Pastikan server Srikandi Buana sudah diperbarui."
          : "Permintaan belum dapat diproses.");
      throw new MobileApiError(message, response.status);
    }

    return payload;
  } finally {
    clearTimeout(timer);
    if (callerSignal) callerSignal.removeEventListener("abort", onCallerAbort);
  }
}

export function hasPermission(identity: MobileIdentity | null | undefined, permission: string): boolean {
  if (!identity) return false;
  const perms = identity.permissions ?? [];
  if (perms.includes("*")) return true;
  if (perms.includes(permission)) return true;
  const parts = permission.split(":");
  for (let i = parts.length - 1; i >= 1; i--) {
    const prefix = parts.slice(0, i).join(":");
    if (perms.includes(prefix + ":*")) return true;
  }
  return false;
}

export function hasAnyPermission(identity: MobileIdentity | null | undefined, permissions: string[]): boolean {
  return permissions.some((permission) => hasPermission(identity, permission));
}

export function roleLabel(roleKey: string | undefined | null): string {
  const map: Record<string, string> = {
    chair: "Ketua",
    secretary: "Sekretariat",
    treasurer: "Bendahara",
    field_coordinator: "Koordinator Bidang",
    field_staff: "Anggota Tim",
    cashier: "Kasir",
    member: "Anggota",
    government_viewer: "Mitra Pemerintah",
    ngo_viewer: "Mitra NGO",
    partner_viewer: "Mitra/Rekanan",
    organization_admin: "Admin Organisasi",
    platform_admin: "Pengelola Sistem"
  };
  return (roleKey && map[roleKey]) || roleKey || "Pengguna";
}
