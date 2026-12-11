import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import {
  API_ORIGIN,
  deleteMobileToken,
  MobileApiError,
  mobileApi,
  MOBILE_SESSION_KEY,
  readMobileToken,
  readMobileContext,
  setMobileContext,
  storeMobileToken,
  type MobileIdentity
} from "@/api";
import { registerPushToken, unregisterPushToken } from "@/push";

type AuthStatus = "loading" | "signed-in" | "signed-out" | "offline";

interface AuthContextValue {
  status: AuthStatus;
  identity: MobileIdentity | null;
  error: string | null;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchContext: (assignmentId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [identity, setIdentity] = useState<MobileIdentity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pushRegisteredRef = useRef(false);

  const ensurePushRegistered = useCallback(() => {
    if (pushRegisteredRef.current) return;
    pushRegisteredRef.current = true;
    void registerPushToken().then((result) => {
      // Retry later only for transient failures. Permission denial/unsupported are stable for this session.
      if (!result.ok && (result.state === "error" || result.state === "unavailable")) {
        pushRegisteredRef.current = false;
      }
    });
  }, []);

  const refresh = useCallback(async () => {
    let token: string | null = null;
    try {
      token = await readMobileToken();
    } catch {
      pushRegisteredRef.current = false;
      setIdentity(null);
      setError("Sesi perangkat belum dapat dibaca. Silakan masuk kembali.");
      setStatus("signed-out");
      return;
    }
    if (!token) {
      pushRegisteredRef.current = false;
      setIdentity(null);
      setError(null);
      setStatus("signed-out");
      return;
    }
    try {
      const response = await mobileApi<{ ok: true; identity: MobileIdentity }>(
        "/api/mobile/session"
      );
      setIdentity(response.identity);
      setError(null);
      setStatus("signed-in");
      ensurePushRegistered();
    } catch (cause) {
      if (cause instanceof MobileApiError && cause.status === 401) {
        pushRegisteredRef.current = false;
        setIdentity(null);
        setError(cause.message);
        setStatus("signed-out");
      } else {
        setError(cause instanceof Error ? cause.message : "Status sesi belum dapat diperiksa.");
        setStatus("offline");
      }
    }
  }, [ensurePushRegistered]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const response = await fetch(API_ORIGIN + "/api/mobile/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password })
    }).catch(() => {
      throw new MobileApiError("Tidak dapat terhubung ke server. Periksa jaringan Anda.", 0);
    });

    const payload = await response.json().catch(() => ({})) as {
      token?: string;
      pesan?: string;
    };
    if (!response.ok) {
      const message =
        payload.pesan ??
        (response.status === 404
          ? "Layanan masuk mobile belum tersedia di server ini. Pastikan server Srikandi Buana sudah diperbarui."
          : response.status >= 500
            ? "Server Srikandi Buana sedang bermasalah. Coba lagi beberapa saat."
            : "Email atau kata sandi belum dapat diverifikasi.");
      throw new MobileApiError(message, response.status);
    }
    if (!payload.token || payload.token.length < 40) {
      throw new MobileApiError("Server tidak mengembalikan token sesi yang valid.", 502);
    }

    await setMobileContext(null);
    await storeMobileToken(payload.token);
    try {
      const current = await mobileApi<{ ok: true; identity: MobileIdentity }>(
        "/api/mobile/session"
      );
      setIdentity(current.identity);
      setStatus("signed-in");
      setError(null);
      ensurePushRegistered();
    } catch (cause) {
      if (cause instanceof MobileApiError && cause.status === 401) {
        await deleteMobileToken();
        throw cause;
      }
      setStatus("offline");
      setError("Sesi perangkat tersimpan, tetapi profil belum dapat dimuat. Periksa koneksi.");
    }
  }, [ensurePushRegistered]);

  const switchContext = useCallback(async (assignmentId: string) => {
    const currentIdentity = identity;
    if (!currentIdentity || !currentIdentity.contexts.some((context) => context.assignmentId === assignmentId)) {
      throw new MobileApiError("Ruang kerja tidak termasuk penugasan akun ini.", 403);
    }
    const previous = await readMobileContext();
    await setMobileContext(assignmentId);
    try {
      const response = await mobileApi<{ ok: true; identity: MobileIdentity }>("/api/mobile/session");
      if (response.identity.assignmentId !== assignmentId) {
        throw new MobileApiError("Server tidak mengaktifkan ruang kerja yang diminta.", 403);
      }
      setIdentity(response.identity);
      setStatus("signed-in");
      setError(null);
    } catch (cause) {
      await setMobileContext(previous);
      throw cause;
    }
  }, [identity]);

  const signOut = useCallback(async () => {
    let token: string | null = null;
    try {
      token = await readMobileToken();
    } catch {
      token = null;
    }
    if (token) {
      // Best-effort: revoke this device token before the session is removed.
      try {
        await unregisterPushToken();
      } catch {
        // ignore
      }
      try {
        await mobileApi<{ ok: true }>("/api/mobile/session", { method: "DELETE" });
      } catch (cause) {
        if (!(cause instanceof MobileApiError && cause.status === 401)) {
          throw cause;
        }
      }
    }
    try {
      await deleteMobileToken();
    } catch {
      // If secure storage is unavailable, still clear in-memory state so the UI is not stuck signed-in.
    }
    pushRegisteredRef.current = false;
    setIdentity(null);
    setError(null);
    setStatus("signed-out");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ status, identity, error, refresh, signIn, signOut, switchContext }),
    [status, identity, error, refresh, signIn, signOut, switchContext]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
