import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";

const ONBOARD_KEY = "sb_mobile_onboarded_v1";
const SLOW_LOADING_MS = 9000;

export default function IndexScreen() {
  const { status, refresh, error } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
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
      <View style={styles.splash}>
        <StatusBar style="dark" />
        <View style={styles.brandBlock}>
          {!logoFailed ? (
            <Image
              source={require("../assets/logo-srikandi.png")}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="Logo Srikandi Buana"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <View style={styles.logoFallback}>
              <Image
                source={require("../assets/brand-mark.png")}
                style={styles.logoFallbackMark}
                resizeMode="contain"
                accessibilityLabel="Lambang Srikandi Buana"
              />
              <Text style={styles.logoFallbackName}>Srikandi Buana</Text>
            </View>
          )}
          <Text style={styles.tagline}>Bersama Tumbuh, Bersama Berdaya</Text>
        </View>

        <View style={styles.footer}>
          <ActivityIndicator color={theme.color.forest} />
          <Text style={styles.footerText}>Memuat ruang kerja Anda...</Text>
          {slow ? (
            <View style={styles.slowBox}>
              <Text style={styles.slowText}>
                Koneksi sedang lambat. Anda bisa mencoba lagi atau masuk ke halaman masuk.
              </Text>
              {error ? <Text style={styles.slowError}>{error}</Text> : null}
              <View style={styles.slowActions}>
                <Pressable
                  style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={() => {
                    if (retryingRef.current) return;
                    retryingRef.current = true;
                    void refresh().finally(() => {
                      retryingRef.current = false;
                    });
                  }}
                >
                  <Text style={styles.retryBtnText}>Coba lagi</Text>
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
      </View>
    );
  }

  if (!onboarded) return <Redirect href="/onboarding" />;
  if (status === "signed-out") return <Redirect href="/login" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: "#FAF8F3",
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
    width: 280,
    height: 280,
    marginBottom: 18
  },
  logoFallback: {
    width: 280,
    height: 280,
    marginBottom: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 14
  },
  logoFallbackMark: {
    width: 120,
    height: 120
  },
  logoFallbackName: {
    color: theme.color.forestDeep,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5
  },
  tagline: {
    color: theme.color.gold,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textAlign: "center"
  },
  footer: {
    alignItems: "center",
    gap: 12,
    minHeight: 120,
    width: "100%"
  },
  footerText: {
    color: theme.color.inkSoft,
    fontSize: 13,
    fontWeight: "600"
  },
  slowBox: {
    marginTop: 8,
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8
  },
  slowText: {
    color: theme.color.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center"
  },
  slowError: {
    color: theme.color.muted,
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
  retryBtn: {
    backgroundColor: theme.color.forest,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800"
  },
  secondaryBtn: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border
  },
  secondaryBtnText: {
    color: theme.color.ink,
    fontSize: 12,
    fontWeight: "700"
  },
  pressed: {
    opacity: 0.86
  }
});
