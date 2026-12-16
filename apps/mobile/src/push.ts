import { useEffect } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { router } from "expo-router";
import { mobileApi } from "@/api";

export type PushRegistrationStatus =
  | { ok: true; state: "registered" | "already-registered"; token: string; delivery: string }
  | { ok: false; state: "unsupported" | "permission-denied" | "unavailable" | "error"; message: string };

// Prevent noisy foreground alerts; in-app UI already shows updates.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: true
  })
});

function getProjectId(): string | undefined {
  return (
    (Constants.easConfig as { projectId?: string } | null)?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId
  );
}

function isAndroidPushEnabled(): boolean {
  return Constants.expoConfig?.extra?.androidPushEnabled === true;
}

export async function registerPushToken(): Promise<PushRegistrationStatus> {
  try {
    if (!Device.isDevice) {
      return { ok: false, state: "unsupported", message: "Push native memerlukan perangkat fisik (bukan emulator/simulator)." };
    }
    if (Platform.OS !== "android" && Platform.OS !== "ios") {
      return { ok: false, state: "unsupported", message: "Platform ini belum mendukung push native." };
    }
    if (Platform.OS === "android" && !isAndroidPushEnabled()) {
      return { ok: false, state: "unavailable", message: "Push belum diaktifkan untuk build ini. Kotak masuk dalam aplikasi tetap tersedia." };
    }

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const asked = await Notifications.requestPermissionsAsync();
      status = asked.status;
    }
    if (status !== "granted") {
      return { ok: false, state: "permission-denied", message: "Izin notifikasi belum diberikan di perangkat." };
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Pembaruan Srikandi Buana",
        importance: Notifications.AndroidImportance.DEFAULT
      });
    }

    const projectId = getProjectId();
    const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenResult.data;
    if (!token) {
      return { ok: false, state: "unavailable", message: "Token push tidak tersedia pada perangkat ini." };
    }

    const appVersion = Constants.expoConfig?.version ?? undefined;
    const deviceName = Device.deviceName ?? Device.modelName ?? undefined;

    const result = await mobileApi<{ ok: true; delivery?: string; pesan?: string }>(
      "/api/mobile/push-token",
      {
        method: "POST",
        body: JSON.stringify({
          token,
          provider: "expo",
          platform: Platform.OS,
          deviceName,
          appVersion
        })
      }
    );

    return {
      ok: true,
      state: "registered",
      token,
      delivery: result.delivery ?? "unverified"
    };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Registrasi push belum berhasil.";
    return { ok: false, state: "error", message };
  }
}

export async function unregisterPushToken(): Promise<boolean> {
  try {
    if (Platform.OS === "android" && !isAndroidPushEnabled()) return false;
    const projectId = getProjectId();
    const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenResult.data;
    if (!token) return false;
    const result = await mobileApi<{ ok: true; revoked: boolean }>("/api/mobile/push-token", {
      method: "DELETE",
      body: JSON.stringify({ token })
    });
    return result.revoked;
  } catch {
    // Best-effort: local sign-out should still proceed.
    return false;
  }
}

/**
 * When a user taps a native push notification, route to an internal screen.
 * Payload convention: { route: "/tasks?taskId=..." } (internal app path only).
 */
export function useNotificationResponseHandler() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      const route = typeof data?.route === "string" ? data.route : null;
      if (!route || !route.startsWith("/")) return;
      try {
        router.push(route as never);
      } catch {
        // Ignore malformed routes.
      }
    });
    return () => sub.remove();
  }, []);
}
