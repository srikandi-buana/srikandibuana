import { useEffect } from "react";
import { Link, Stack, router, usePathname, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";

function mapWebPathToAppRoute(pathname: string): string | null {
  const path = pathname.split("?")[0] || "/";
  // Web pesan -> mobile messages
  const pesanDetail = path.match(/^\/app\/pesan\/([^/]+)$/);
  if (pesanDetail) return `/messages/${pesanDetail[1]}`;
  if (path === "/app/pesan" || path === "/app/pesan/") return "/messages";
  // Common web member routes -> mobile equivalents
  if (path === "/app" || path === "/app/") return "/(tabs)";
  if (path.startsWith("/app/pengumuman")) return "/notifications";
  if (path.startsWith("/app/komunitas/forum") || path.startsWith("/komunitas/forum")) return "/forum";
  if (path.startsWith("/app/organisasi/produk") || path.startsWith("/produk")) return "/products";
  if (path.startsWith("/app/organisasi/kalender") || path.startsWith("/kalender")) return "/agenda";
  if (path.startsWith("/app/profil")) return "/profile";
  if (path.startsWith("/app/pengaturan")) return "/settings";
  if (path.startsWith("/app/bantuan")) return "/help";
  if (path.startsWith("/app/tugas")) return "/tasks";
  return null;
}

export default function NotFoundScreen() {
  const pathname = usePathname();

  useEffect(() => {
    const mapped = mapWebPathToAppRoute(pathname || "/");
    if (mapped) {
      router.replace(mapped as Href);
    }
  }, [pathname]);

  const mapped = mapWebPathToAppRoute(pathname || "/");
  return (
    <>
      <Stack.Screen options={{ title: "Halaman tidak ditemukan", headerShown: false }} />
      <View style={styles.container}>
        <Text style={styles.code}>404</Text>
        <Text style={styles.title}>{mapped ? "Membuka halaman..." : "Halaman tidak ditemukan"}</Text>
        <Text style={styles.body}>
          {mapped
            ? "Tautan sedang diarahkan ke tampilan mobile yang sesuai."
            : "Tautan yang Anda buka tidak tersedia di aplikasi ini."}
        </Text>
        <Pressable onPress={() => router.replace("/(tabs)" as Href)} accessibilityRole="button" style={({ pressed }) => [styles.linkWrap, pressed && { opacity: 0.88 }]}>
          <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.link}>
            <Text style={styles.linkText}>Kembali ke Beranda</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF8F3", alignItems: "center", justifyContent: "center", padding: 28 },
  code: { color: theme.color.primary, fontSize: 14, fontWeight: "800", letterSpacing: 2 },
  title: { color: theme.color.ink, fontSize: 24, fontWeight: "800", marginTop: 10, textAlign: "center" },
  body: { color: theme.color.muted, fontSize: 13, lineHeight: 20, marginTop: 10, textAlign: "center", maxWidth: 280 },
  linkWrap: { marginTop: 22, borderRadius: 14, overflow: "hidden" },
  link: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14 },
  linkText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" }
});
