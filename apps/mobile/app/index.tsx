import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";

const ONBOARD_KEY = "sb_mobile_onboarded_v1";
const SLOW_LOADING_MS = 9000;

export default function IndexScreen() {
  const { status, refresh, error } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const retryingRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const value = await SecureStore.getItemAsync(ONBOARD_KEY);
        if (active) setOnboarded(value === "1");
      } catch {
        // If local storage is unavailable, default to onboarding/login flow (never trap on splash).
        if (active) setOnboarded(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (status !== "loading" && onboarded !== null) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_LOADING_MS);
    return () => clearTimeout(timer);
  }, [status, onboarded]);

  const stillLoading = status === "loading" || onboarded === null;

  // Offline means we have a local session token but cannot verify it now.
  // Do not trap the user on the splash: let them enter the app shell (which
  // surfaces the connection state) instead of looping forever.
  const offlineButKnown = status === "offline" && onboarded !== null;

  if (stillLoading && !offlineButKnown) {
    return (
      <LinearGradient colors={["#0A6A4D", "#055C43", "#043F2D"]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.splash}>
        <StatusBar style="light" />
        <View style={styles.brandBlock}>
          <Image
            source={require("../assets/brand-mark.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Logo Srikandi Buana"
          />
          <Text style={styles.brandName}>Srikandi Buana</Text>
          <Text style={styles.tagline}>EKOSISTEM ORGANISASI</Text>
        </View>

        <View style={styles.footer}>
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#E8C46B" />
            <Text style={styles.footerText}>Memuat ruang kerja Anda...</Text>
          </View>
          {slow ? (
            <View style={styles.slowBox}>
              <Text style={styles.slowText}>
                Koneksi sedang lambat. Anda bisa mencoba lagi atau masuk ke halaman masuk.
              </Text>
              {error ? <Text style={styles.slowError}>{error}</Text> : null}
              <View style={styles.slowActions}>
                <Pressable
                  style={({ pressed }) => [styles.retryBtnWrap, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={() => {
                    if (retryingRef.current) return;
                    retryingRef.current = true;
                    void refresh().finally(() => {
                      retryingRef.current = false;
                    });
                  }}
                >
                  <LinearGradient colors={["#F2C85E", "#D9A92E"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.retryBtn}>
                    <Text style={styles.retryBtnText}>Coba lagi</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={() => router.replace("/login")}
                >
                  <Text style={styles.secondaryBtnText}>Ke halaman masuk</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </LinearGradient>
    );
  }

  if (!onboarded) return <Redirect href="/onboarding" />;
  if (status === "signed-out") return <Redirect href="/login" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 32,
    paddingTop: 120,
    paddingBottom: 56
  },
  brandBlock: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%"
  },
  logo: {
    width: 132,
    height: 132,
    marginBottom: 22
  },
  brandName: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.8,
    textAlign: "center"
  },
  tagline: {
    marginTop: 10,
    color: "#E7C86A",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 2.2,
    textAlign: "center"
  },
  footer: {
    alignItems: "center",
    gap: 14,
    minHeight: 120,
    width: "100%"
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  footerText: {
    color: "#D6E8E1",
    fontSize: 13,
    fontWeight: "600"
  },
  slowBox: {
    marginTop: 4,
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8
  },
  slowText: {
    color: "#D6E8E1",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center"
  },
  slowError: {
    color: "#C7DDD4",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center"
  },
  slowActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
    flexWrap: "wrap",
    justifyContent: "center"
  },
  retryBtnWrap: {
    borderRadius: 14,
    overflow: "hidden"
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  retryBtnText: {
    color: "#0A3D2C",
    fontSize: 12,
    fontWeight: "800"
  },
  secondaryBtn: {
    backgroundColor: "rgba(255,255,255,0.08)",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)"
  },
  secondaryBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700"
  },
  pressed: {
    opacity: 0.86
  }
});
