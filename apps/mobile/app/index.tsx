import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/auth-context";
import { readSplashSoundEnabled } from "@/preferences";
import { theme } from "@/theme";

const ONBOARD_KEY = "sb_mobile_onboarded_v1";
const SLOW_LOADING_MS = 9000;
const MIN_SPLASH_MS = 850;

export default function IndexScreen() {
  const { status, refresh, error } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const [launchFrameReady, setLaunchFrameReady] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean | null>(null);
  const retryingRef = useRef(false);
  const soundPlayedRef = useRef(false);
  const player = useAudioPlayer(require("../assets/splash-chime.wav"));
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.94)).current;
  const logoY = useRef(new Animated.Value(12)).current;
  const haloOpacity = useRef(new Animated.Value(0.12)).current;
  const haloScale = useRef(new Animated.Value(0.92)).current;
  const loadingSweep = useRef(new Animated.Value(0.25)).current;
  const stillLoading = status === "loading" || onboarded === null || !launchFrameReady;

  useEffect(() => {
    const timer = setTimeout(() => setLaunchFrameReady(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const entrance = Animated.parallel([
      Animated.timing(logoOpacity, { toValue: 1, duration: 720, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(logoScale, { toValue: 1, damping: 16, stiffness: 105, mass: 0.8, useNativeDriver: true }),
      Animated.timing(logoY, { toValue: 0, duration: 720, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    const halo = Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(haloOpacity, { toValue: 0.3, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(haloScale, { toValue: 1.08, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(haloOpacity, { toValue: 0.12, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(haloScale, { toValue: 0.92, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]));
    const sweep = Animated.loop(Animated.sequence([
      Animated.timing(loadingSweep, { toValue: 1, duration: 820, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(loadingSweep, { toValue: 0.25, duration: 120, useNativeDriver: true }),
    ]));
    entrance.start();
    halo.start();
    sweep.start();
    return () => { entrance.stop(); halo.stop(); sweep.stop(); };
  }, [haloOpacity, haloScale, loadingSweep, logoOpacity, logoScale, logoY]);

  useEffect(() => {
    let active = true;
    void readSplashSoundEnabled().then((enabled) => { if (active) setSoundEnabled(enabled); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!stillLoading || soundEnabled !== true || soundPlayedRef.current) return;
    soundPlayedRef.current = true;
    void setAudioModeAsync({ playsInSilentMode: false, allowsRecording: false, interruptionMode: "mixWithOthers" })
      .then(() => { player.volume = 0.16; player.play(); })
      .catch(() => { /* Audio is optional; never hold up app launch. */ });
  }, [player, soundEnabled, stillLoading]);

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

  // Offline means we have a local session token but cannot verify it now.
  // Do not trap the user on the splash: let them enter the app shell (which
  // surfaces the connection state) instead of looping forever.
  const offlineButKnown = status === "offline" && onboarded !== null;

  if (stillLoading && !offlineButKnown) {
    return (
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.splash}>
        <StatusBar style="dark" />
        <Animated.View style={[styles.brandBlock, { opacity: logoOpacity, transform: [{ translateY: logoY }, { scale: logoScale }] }]}>
          <View style={styles.logoStage}>
            <Animated.View style={[styles.halo, { opacity: haloOpacity, transform: [{ scale: haloScale }] }]} />
            <Image
              source={require("../assets/wordmark-alpha.png")}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="Logo utama Srikandi Buana"
            />
          </View>
          <View style={styles.goldRuleTrack}>
            <Animated.View style={[styles.goldRule, { transform: [{ scaleX: loadingSweep }] }]} />
          </View>
          <Text style={styles.tagline}>BERSAMA TUMBUH · BERSAMA BERDAYA</Text>
        </Animated.View>

        <View style={styles.footer}>
          <View style={styles.loadingRow}>
            <Animated.View style={[styles.loadingDot, { opacity: loadingSweep, transform: [{ scale: loadingSweep }] }]} />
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
    paddingHorizontal: 28,
    paddingTop: 76,
    paddingBottom: 42
  },
  brandBlock: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%"
  },
  logoStage: {
    width: "100%",
    maxWidth: 330,
    height: 152,
    alignItems: "center",
    justifyContent: "center"
  },
  halo: {
    position: "absolute",
    width: 244,
    height: 116,
    borderRadius: 58,
    borderWidth: 1,
    borderColor: "#E3BD5A",
    backgroundColor: "rgba(255,255,255,0.24)"
  },
  logo: {
    width: "100%",
    height: 108
  },
  goldRuleTrack: {
    width: 58,
    height: 4,
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: "#E7EDE9",
    marginTop: 20
  },
  goldRule: {
    width: 58,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D9A92E"
  },
  tagline: {
    marginTop: 15,
    color: theme.color.forest,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.35,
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
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#D9A92E"
  },
  footerText: {
    color: theme.color.inkSoft,
    fontSize: 13,
    fontWeight: "600"
  },
  slowBox: {
    marginTop: 4,
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.75)",
    borderWidth: 1,
    borderColor: theme.color.border
  },
  slowText: {
    color: theme.color.inkSoft,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center"
  },
  slowError: {
    color: theme.color.danger,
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
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.color.border
  },
  secondaryBtnText: {
    color: theme.color.forest,
    fontSize: 12,
    fontWeight: "700"
  },
  pressed: {
    opacity: 0.86
  }
});
