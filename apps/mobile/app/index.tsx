import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import * as SecureStore from "expo-secure-store";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { useAuth } from "@/auth-context";
import { readSplashSoundEnabled } from "@/preferences";
import { theme } from "@/theme";

const ONBOARD_KEY = "sb_mobile_onboarded_v1";
const SLOW_LOADING_MS = 9000;
const MIN_SPLASH_MS = 1450;
const DUST_POSITIONS = [
  { left: 40, bottom: 38, size: 4 },
  { left: 76, bottom: 112, size: 3 },
  { right: 53, bottom: 54, size: 4 },
  { right: 34, bottom: 130, size: 3 },
  { left: 112, bottom: 24, size: 3 }
] as const;

export default function IndexScreen() {
  const { status, refresh, error } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const [launchFrameReady, setLaunchFrameReady] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean | null>(null);
  const retryingRef = useRef(false);
  const soundPlayedRef = useRef(false);
  const player = useAudioPlayer(require("../assets/splash-chime.wav"));

  const emblemOpacity = useRef(new Animated.Value(0)).current;
  const emblemScale = useRef(new Animated.Value(0.84)).current;
  const emblemY = useRef(new Animated.Value(16)).current;
  const wordmarkReveal = useRef(new Animated.Value(0)).current;
  const sweepProgress = useRef(new Animated.Value(-1)).current;
  const loadingSweep = useRef(new Animated.Value(0.15)).current;
  const dust = useRef(DUST_POSITIONS.map(() => new Animated.Value(0))).current;
  const stillLoading = status === "loading" || onboarded === null || !launchFrameReady;

  useEffect(() => {
    const timer = setTimeout(() => setLaunchFrameReady(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const entrance = Animated.parallel([
      Animated.timing(emblemOpacity, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(emblemScale, { toValue: 1, damping: 16, stiffness: 92, mass: 0.85, useNativeDriver: true }),
      Animated.timing(emblemY, { toValue: 0, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true })
    ]);
    const sweep = Animated.sequence([
      Animated.delay(260),
      Animated.timing(sweepProgress, { toValue: 1, duration: 1050, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })
    ]);
    const wordmark = Animated.sequence([
      Animated.delay(540),
      Animated.timing(wordmarkReveal, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: false })
    ]);
    const footerSweep = Animated.loop(Animated.sequence([
      Animated.timing(loadingSweep, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(loadingSweep, { toValue: 0.15, duration: 180, useNativeDriver: true })
    ]));
    const particleLoops = dust.map((value, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 230),
      Animated.timing(value, { toValue: 1, duration: 1450 + (i % 2) * 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true })
    ])));

    entrance.start();
    sweep.start();
    wordmark.start();
    footerSweep.start();
    particleLoops.forEach((animation) => animation.start());
    return () => {
      entrance.stop();
      sweep.stop();
      wordmark.stop();
      footerSweep.stop();
      particleLoops.forEach((animation) => animation.stop());
    };
  }, [dust, emblemOpacity, emblemScale, emblemY, loadingSweep, sweepProgress, wordmarkReveal]);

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
        if (active) setOnboarded(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (status !== "loading" && onboarded !== null) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_LOADING_MS);
    return () => clearTimeout(timer);
  }, [status, onboarded]);

  const offlineButKnown = status === "offline" && onboarded !== null;

  if (stillLoading && !offlineButKnown) {
    const wordmarkWidth = wordmarkReveal.interpolate({ inputRange: [0, 1], outputRange: [0, 250] });
    const sweepX = sweepProgress.interpolate({ inputRange: [-1, 1], outputRange: [-165, 165] });

    return (
      <View style={styles.splash}>
        <StatusBar style="dark" />
        <View style={styles.brandBlock}>
          <View style={styles.emblemStage}>
            <Animated.Image
              source={require("../assets/brand-mark.png")}
              style={[styles.emblem, { opacity: emblemOpacity, transform: [{ translateY: emblemY }, { scale: emblemScale }] }]}
              resizeMode="contain"
              accessibilityLabel="Lambang Srikandi Buana"
            />
            <Animated.View pointerEvents="none" style={[styles.sweepClip, { transform: [{ translateX: sweepX }, { rotate: "-18deg" }] }]}>
              <LinearGradient
                colors={["rgba(255,255,255,0)", "rgba(255,225,139,0.8)", "rgba(255,250,226,0.92)", "rgba(255,255,255,0)"]}
                locations={[0, 0.38, 0.54, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
            {DUST_POSITIONS.map((point, i) => {
              const value = dust[i];
              const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [0, -34 - (i % 3) * 9] });
              const opacity = value.interpolate({ inputRange: [0, 0.18, 0.72, 1], outputRange: [0, 0.8, 0.5, 0] });
              return (
                <Animated.View
                  key={i}
                  pointerEvents="none"
                  style={[styles.dust, point, { width: point.size, height: point.size, opacity, transform: [{ translateY }] }]}
                />
              );
            })}
          </View>

          <Animated.View style={[styles.wordmarkClip, { width: wordmarkWidth }]} accessibilityLabel="Srikandi Buana">
            <Image source={require("../assets/wordmark-alpha.png")} style={styles.wordmarkImage} resizeMode="stretch" />
          </Animated.View>
          <Text style={styles.tagline}>BERSAMA TUMBUH · BERSAMA BERDAYA</Text>
        </View>

        <View style={styles.footer}>
          <View style={styles.loadingRow}>
            <Animated.View style={[styles.loadingDot, { opacity: loadingSweep, transform: [{ scale: loadingSweep }] }]} />
            <Text style={styles.footerText}>Memuat ruang kerja Anda...</Text>
          </View>
          {slow ? (
            <View style={styles.slowBox}>
              <Text style={styles.slowText}>Koneksi sedang lambat. Anda bisa mencoba lagi atau masuk ke halaman masuk.</Text>
              {error ? <Text style={styles.slowError}>{error}</Text> : null}
              <View style={styles.slowActions}>
                <Pressable
                  style={({ pressed }) => [styles.retryBtnWrap, pressed && styles.pressed]}
                  accessibilityRole="button"
                  onPress={() => {
                    if (retryingRef.current) return;
                    retryingRef.current = true;
                    void refresh().finally(() => { retryingRef.current = false; });
                  }}
                >
                  <LinearGradient colors={["#F2C85E", "#D9A92E"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.retryBtn}>
                    <Text style={styles.retryBtnText}>Coba lagi</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]} accessibilityRole="button" onPress={() => router.replace("/login")}>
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
  splash: { flex: 1, alignItems: "center", justifyContent: "space-between", paddingHorizontal: 28, paddingTop: 72, paddingBottom: 40, backgroundColor: "#FFFFFF" },
  brandBlock: { flex: 1, alignItems: "center", justifyContent: "center", width: "100%", paddingBottom: 20 },
  emblemStage: { width: 260, height: 214, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  emblem: { width: 154, height: 184 },
  sweepClip: { position: "absolute", top: 16, left: 106, width: 46, height: 180, overflow: "hidden", borderRadius: 24 },
  dust: { position: "absolute", borderRadius: 4, backgroundColor: "#E3AD36" },
  wordmarkClip: { height: 96, overflow: "hidden", alignItems: "center", alignSelf: "center", position: "relative" },
  wordmarkImage: { position: "absolute", left: -75, top: -4, width: 330, height: 110 },
  tagline: { marginTop: 12, color: "#4A695D", fontSize: 9, fontWeight: "800", letterSpacing: 1.4, textAlign: "center" },
  footer: { alignItems: "center", gap: 14, minHeight: 120, width: "100%" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  loadingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#D9A92E" },
  footerText: { color: theme.color.inkSoft, fontSize: 13, fontWeight: "600" },
  slowBox: { marginTop: 4, alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: theme.color.border },
  slowText: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, textAlign: "center" },
  slowError: { color: theme.color.danger, fontSize: 11, lineHeight: 16, textAlign: "center" },
  slowActions: { flexDirection: "row", gap: 10, marginTop: 4, flexWrap: "wrap", justifyContent: "center" },
  retryBtnWrap: { borderRadius: 14, overflow: "hidden" },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  retryBtnText: { color: "#0A3D2C", fontSize: 12, fontWeight: "800" },
  secondaryBtn: { backgroundColor: "#FFFFFF", paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.color.border },
  secondaryBtnText: { color: theme.color.forest, fontSize: 12, fontWeight: "700" },
  pressed: { opacity: 0.86 }
});
