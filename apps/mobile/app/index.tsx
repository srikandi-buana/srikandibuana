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
        <StatusBar style="light" />
        <View style={styles.glow} />
        <Image
          source={require("../assets/brand-mark.png")}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Logo Srikandi Buana"
        />
        <Text style={styles.name}>Srikandi Buana</Text>
        <Text style={styles.tagline}>EKOSISTEM ORGANISASI</Text>
        <View style={styles.footer}>
          <View style={styles.rule} />
          <Text style={styles.footerText}>Memuat ruang kerja Anda...</Text>
          <ActivityIndicator color="#D4E6DE" style={styles.spinner} />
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
    backgroundColor: theme.color.forestDeep,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32
  },
  glow: {
    position: "absolute",
    top: "18%",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#0A6A4D",
    opacity: 0.45
  },
  logo: {
    width: 96,
    height: 96,
    marginBottom: 18
  },
  name: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5
  },
  tagline: {
    color: "#E8C46B",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2.2,
    marginTop: 10
  },
  footer: {
    position: "absolute",
    bottom: 48,
    alignItems: "center",
    paddingHorizontal: 24,
    width: "100%"
  },
  rule: {
    width: 36,
    height: 3,
    borderRadius: 3,
    backgroundColor: theme.color.gold,
    marginBottom: 14
  },
  footerText: {
    color: "#D4E6DE",
    fontSize: 12,
    fontWeight: "600"
  },
  spinner: {
    marginTop: 14
  },
  slowBox: {
    marginTop: 14,
    alignItems: "center",
    gap: 10
  },
  slowText: {
    color: "#D4E6DE",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center"
  },
  slowError: {
    color: "#E8C46B",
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
    backgroundColor: theme.color.gold,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12
  },
  retryBtnText: {
    color: "#1A2E14",
    fontSize: 12,
    fontWeight: "800"
  },
  secondaryBtn: {
    backgroundColor: "transparent",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#6FA58E"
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
