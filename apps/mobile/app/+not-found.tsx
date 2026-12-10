import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "@/theme";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Halaman tidak ditemukan", headerShown: false }} />
      <View style={styles.container}>
        <Text style={styles.code}>404</Text>
        <Text style={styles.title}>Halaman tidak ditemukan</Text>
        <Text style={styles.body}>Tautan yang Anda buka tidak tersedia di aplikasi ini.</Text>
        <Link href="/(tabs)" style={styles.link}>
          <Text style={styles.linkText}>Kembali ke Beranda</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.color.canvas, alignItems: "center", justifyContent: "center", padding: 28 },
  code: { color: theme.color.primary, fontSize: 14, fontWeight: "800", letterSpacing: 2 },
  title: { color: theme.color.ink, fontSize: 24, fontWeight: "800", marginTop: 10, textAlign: "center" },
  body: { color: theme.color.muted, fontSize: 13, lineHeight: 20, marginTop: 10, textAlign: "center", maxWidth: 280 },
  link: { marginTop: 22, backgroundColor: theme.color.forest, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14 },
  linkText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" }
});
