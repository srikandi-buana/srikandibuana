import { useEffect, useRef, useState } from "react";
import { Animated, Dimensions, Easing, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";

const KEY = "sb_mobile_onboarded_v1";
const { width } = Dimensions.get("window");

const slides = [
  {
    eyebrow: "SELAMAT DATANG",
    title: "Satu aplikasi untuk ekosistem Srikandi Buana.",
    body: "Akses komunitas, informasi organisasi, dan layanan anggota dalam satu ruang mobile yang rapi dan mudah digunakan."
  },
  {
    eyebrow: "TERHUBUNG",
    title: "Ikut komunitas, ngobrol, dan tetap update.",
    body: "Ikuti diskusi forum, kirim pesan, lihat agenda, dan pantau aktivitas penting tanpa pindah-pindah aplikasi."
  },
  {
    eyebrow: "SESUAI PERAN",
    title: "Ruang kerja muncul sesuai kewenangan Anda.",
    body: "Anggota, pengurus, dan tim operasional melihat menu yang relevan. Akses tetap divalidasi oleh server."
  }
];

export async function hasSeenOnboarding(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(KEY);
  return value === "1";
}

export async function markOnboardingSeen(): Promise<void> {
  await SecureStore.setItemAsync(KEY, "1");
}

export default function OnboardingScreen() {
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<(typeof slides)[number]>>(null);
  const emblemScale = useRef(new Animated.Value(0.97)).current;
  const emblemOpacity = useRef(new Animated.Value(0.76)).current;

  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(emblemScale, { toValue: 1.035, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(emblemOpacity, { toValue: 1, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(emblemScale, { toValue: 0.97, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(emblemOpacity, { toValue: 0.76, duration: 1250, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [emblemOpacity, emblemScale]);

  async function finish() {
    await markOnboardingSeen();
    router.replace("/login");
  }

  function next() {
    if (index < slides.length - 1) {
      const nextIndex = index + 1;
      listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
      setIndex(nextIndex);
    } else {
      void finish();
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <StatusBar style="dark" />
      <View style={styles.top}>
        <Image source={require("../assets/wordmark-alpha.png")} style={styles.wordmark} resizeMode="contain" />
        <Pressable onPress={() => void finish()} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.skip}>Lewati</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(item) => item.title}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const nextIndex = Math.round(e.nativeEvent.contentOffset.x / width);
          setIndex(nextIndex);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={styles.visual}>
              <View style={styles.visualCircle}>
                <Animated.View style={[styles.visualHalo, { opacity: emblemOpacity, transform: [{ scale: emblemScale }] }]} />
                <Animated.Image
                  source={require("../assets/brand-mark.png")}
                  style={[styles.visualLogo, { opacity: emblemOpacity, transform: [{ scale: emblemScale }] }]}
                  resizeMode="contain"
                  accessibilityLabel="Lambang Srikandi Buana"
                />
              </View>
            </View>
            <Text style={styles.eyebrow}>{item.eyebrow}</Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <Pressable style={({ pressed }) => [styles.buttonWrap, pressed && styles.pressed]} onPress={next} accessibilityRole="button">
          <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
            <Text style={styles.buttonText}>{index === slides.length - 1 ? "Mulai" : "Lanjut"}</Text>
          </LinearGradient>
        </Pressable>
        <Text style={styles.footerNote}>Srikandi Buana · Bersama Tumbuh, Bersama Berdaya</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 10, paddingBottom: 10 },
  wordmark: { width: 160, height: 54 },
  skip: { color: theme.color.muted, fontSize: 13, fontWeight: "700" },
  slide: { paddingHorizontal: 28, paddingTop: 20, justifyContent: "center" },
  visual: { alignItems: "center", marginBottom: 34 },
  visualCircle: { width: 184, height: 184, borderRadius: 92, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D3E7DE", overflow: "hidden" },
  visualHalo: { position: "absolute", width: 154, height: 154, borderRadius: 77, borderWidth: 1, borderColor: "#E5BE58", backgroundColor: "rgba(255,255,255,0.34)" },
  visualLogo: { width: 92, height: 126 },
  eyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 2, marginBottom: 10 },
  title: { color: theme.color.ink, fontSize: 30, lineHeight: 37, fontWeight: "800", letterSpacing: -0.8 },
  body: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 24, marginTop: 14, maxWidth: 320 },
  footer: { paddingHorizontal: 24, paddingBottom: 20, paddingTop: 10 },
  dots: { flexDirection: "row", gap: 8, marginBottom: 22 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D2DDD8" },
  dotActive: { width: 22, backgroundColor: "#0A8A64" },
  buttonWrap: { borderRadius: 16, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  button: { minHeight: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.88 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  footerNote: { color: theme.color.muted, fontSize: 10, textAlign: "center", marginTop: 16 }
});
