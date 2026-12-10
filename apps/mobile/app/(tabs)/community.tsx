import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/theme";

export default function CommunityScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>RUANG PARTISIPASI</Text>
        <Text style={styles.title}>Komunitas</Text>
        <Text style={styles.subtitle}>Temukan ruang belajar, kegiatan, dan kolaborasi.</Text>
        <View style={styles.search}><Text style={styles.searchText}>Cari komunitas atau topik</Text></View>
        <View style={styles.empty}>
          <View style={styles.symbol}><Text style={styles.symbolText}>◉</Text></View>
          <Text style={styles.emptyTitle}>Komunitas yang Anda ikuti</Text>
          <Text style={styles.emptyBody}>
            Daftar komunitas akan dimuat dari layanan komunitas V9 setelah API mobile dan sesi perangkat diaktifkan.
          </Text>
          <Text style={styles.pending}>Menunggu integrasi API</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  search: { height: 48, borderRadius: 14, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center", paddingHorizontal: 14, marginTop: 22 },
  searchText: { color: theme.color.muted, fontSize: 12 },
  empty: { backgroundColor: theme.color.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.color.border, alignItems: "center", paddingHorizontal: 22, paddingVertical: 32, marginTop: 24 },
  symbol: { height: 54, width: 54, borderRadius: 18, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  symbolText: { color: theme.color.forest, fontSize: 27, fontWeight: "700" },
  emptyTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginTop: 17 },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 9 },
  pending: { color: theme.color.primary, fontSize: 10, fontWeight: "800", marginTop: 15 }
});
