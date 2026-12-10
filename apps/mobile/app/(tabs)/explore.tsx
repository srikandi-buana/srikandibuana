import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";

const sections = [
  { title: "Agenda", body: "Kegiatan, rapat, dan pelatihan mendatang.", mark: "▦", route: "/agenda" as const },
  { title: "Komunitas", body: "Ruang partisipasi dan kolaborasi anggota.", mark: "◉", route: "/(tabs)/community" as const },
  { title: "Forum", body: "Diskusi, topik, dan berbagi pengetahuan.", mark: "▤", route: "/forum" as const },
  { title: "Direktori anggota", body: "Cari anggota aktif dan mulai percakapan.", mark: "◎", route: "/directory" as const },
  { title: "Produk anggota", body: "Jelajahi katalog produk yang disetujui pengurus.", mark: "◈", route: "/products" as const }
];
const publicSections = [
  { title: "Profil organisasi", body: "Identitas, informasi, dan kanal resmi Srikandi Buana.", mark: "⌘", path: "/profil" },
  { title: "Pusat bantuan", body: "Panduan publik dan informasi layanan.", mark: "?", path: "/bantuan" }
];

export default function ExploreScreen() {
  const [error, setError] = useState("");
  async function openPublic(path: string) {
    setError("");
    try { await Linking.openURL(API_ORIGIN + path); }
    catch { setError("Halaman resmi belum dapat dibuka. Periksa koneksi perangkat."); }
  }
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TEMUKAN LEBIH BANYAK</Text>
        <Text style={styles.title}>Jelajahi</Text>
        <Text style={styles.subtitle}>Layanan utama aplikasi dan halaman resmi Srikandi Buana.</Text>
        <Text style={styles.sectionTitle}>Di dalam aplikasi</Text>
        <View style={styles.list}>
          {sections.map((item) => (
            <Pressable key={item.title} onPress={() => router.push(item.route)} style={({ pressed }) => [styles.item, pressed && styles.pressed]} accessibilityRole="button">
              <View style={styles.icon}><Text style={styles.iconText}>{item.mark}</Text></View>
              <View style={styles.itemCopy}><Text style={styles.itemTitle}>{item.title}</Text><Text style={styles.itemBody}>{item.body}</Text></View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.sectionTitle}>Halaman resmi</Text>
        <View style={styles.list}>
          {publicSections.map((item) => (
            <Pressable key={item.title} onPress={() => void openPublic(item.path)} style={({ pressed }) => [styles.item, pressed && styles.pressed]} accessibilityRole="link">
              <View style={[styles.icon, styles.publicIcon]}><Text style={styles.iconText}>{item.mark}</Text></View>
              <View style={styles.itemCopy}><Text style={styles.itemTitle}>{item.title}</Text><Text style={styles.itemBody}>{item.body}</Text></View>
              <Text style={styles.external}>↗</Text>
            </Pressable>
          ))}
        </View>
        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        <Text style={styles.footnote}>Data operasional tetap dimuat dari layanan V9. Halaman publik tertentu dibuka melalui situs resmi.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  sectionTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "900", marginTop: 24, marginBottom: 11 },
  list: { gap: 9 },
  item: { minHeight: 75, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11 },
  pressed: { opacity: 0.8 },
  icon: { width: 41, height: 41, borderRadius: 13, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  publicIcon: { backgroundColor: theme.color.surfaceSoft },
  iconText: { color: theme.color.forest, fontSize: 19, fontWeight: "800" },
  itemCopy: { flex: 1, marginLeft: 11 },
  itemTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  chevron: { color: theme.color.muted, fontSize: 24, paddingHorizontal: 4 },
  external: { color: theme.color.primary, fontSize: 17, paddingHorizontal: 4 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 12, padding: 12, marginTop: 14 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  footnote: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 18 }
});
