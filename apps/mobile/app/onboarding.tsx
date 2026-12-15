import { useRef, useState } from "react";
import { Dimensions, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { OnboardingIllustration, type OnboardingArtworkKind } from "@/launch-illustrations";

const KEY = "sb_mobile_onboarded_v1";
const { width } = Dimensions.get("window");

const slides: { eyebrow: string; title: string; body: string; artwork: OnboardingArtworkKind }[] = [
  {
    eyebrow: "SELAMAT DATANG",
    title: "Satu ruang untuk tumbuh dan berdaya.",
    body: "Akses komunitas, informasi organisasi, dan layanan anggota dalam satu ruang mobile yang rapi dan mudah digunakan.",
    artwork: "welcome"
  },
  {
    eyebrow: "KOMUNITAS",
    title: "Terhubung dan bertumbuh bersama.",
    body: "Ikuti diskusi, berbagi kabar, dan pantau agenda dengan komunitas Srikandi Buana.",
    artwork: "community"
  },
  {
    eyebrow: "RUANG KERJA",
    title: "Layanan kerja sesuai peran Anda.",
    body: "Lihat rencana, tugas, evaluasi, dan hasil kerja yang relevan dengan kewenangan akun Anda.",
    artwork: "workspace"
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
      <View style={styles.backgroundGlowTop} />
      <View style={styles.backgroundGlowBottom} />
      <StatusBar style="dark" />
      <View style={styles.top}>
        <Image source={require("../assets/wordmark-alpha.png")} style={styles.wordmark} resizeMode="contain" accessibilityLabel="Logo Srikandi Buana" />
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
              <OnboardingIllustration kind={item.artwork} />
            </View>
            <Text style={styles.eyebrow}>{item.eyebrow}</Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.footerTop}>
          <View style={styles.dots}>
            {slides.map((_, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
          <Text style={styles.pageCount}>{String(index + 1).padStart(2, "0")} / 03</Text>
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
  safe: { flex: 1, backgroundColor: "#FFFFFF", overflow: "hidden" },
  backgroundGlowTop: { position: "absolute", top: 110, right: -110, width: 260, height: 260, borderRadius: 130, backgroundColor: "#FDF7E9", opacity: 0.75 },
  backgroundGlowBottom: { position: "absolute", bottom: 140, left: -130, width: 260, height: 260, borderRadius: 130, backgroundColor: "#F1F8F4", opacity: 0.8 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 10, paddingBottom: 4 },
  wordmark: { width: 160, height: 54 },
  skip: { color: theme.color.muted, fontSize: 13, fontWeight: "700" },
  slide: { paddingHorizontal: 28, paddingTop: 6, paddingBottom: 6, justifyContent: "center" },
  visual: { alignItems: "center", justifyContent: "center", marginBottom: 18 },
  eyebrow: { color: theme.color.gold, fontSize: 10, fontWeight: "800", letterSpacing: 2, marginBottom: 10 },
  title: { color: theme.color.ink, fontSize: 29, lineHeight: 36, fontWeight: "800", letterSpacing: -0.65, maxWidth: 330 },
  body: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 23, marginTop: 12, maxWidth: 330 },
  footer: { paddingHorizontal: 24, paddingBottom: 18, paddingTop: 8 },
  footerTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  dots: { flexDirection: "row", gap: 8, alignItems: "center" },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#D6E0DA" },
  dotActive: { width: 24, backgroundColor: "#0A8A64" },
  pageCount: { color: "#87958E", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  buttonWrap: { borderRadius: 16, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  button: { minHeight: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.88 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  footerNote: { color: theme.color.muted, fontSize: 10, textAlign: "center", marginTop: 15 }
});
