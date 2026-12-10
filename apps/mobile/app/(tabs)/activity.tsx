import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/theme";

const filters = ["Semua", "Pesan", "Tugas", "Persetujuan"];

export default function ActivityScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>PUSAT INFORMASI</Text>
        <Text style={styles.title}>Aktivitas</Text>
        <Text style={styles.subtitle}>Pantau hal yang perlu Anda ketahui dan tindak lanjuti.</Text>
        <View style={styles.filters}>
          {filters.map((item, index) => (
            <View key={item} style={[styles.filter, index === 0 && styles.activeFilter]}>
              <Text style={[styles.filterText, index === 0 && styles.activeFilterText]}>{item}</Text>
            </View>
          ))}
        </View>
        <View style={styles.empty}>
          <Text style={styles.emptyGlyph}>▤</Text>
          <Text style={styles.emptyTitle}>Belum ada aktivitas untuk ditampilkan</Text>
          <Text style={styles.emptyBody}>
            Aktivitas, pesan masuk, pekerjaan, dan persetujuan akan ditampilkan dari API sesuai izin akun.
          </Text>
          <Text style={styles.pending}>Integrasi aktivitas: belum aktif</Text>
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
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 21 },
  filter: { backgroundColor: theme.color.surface, borderRadius: 30, borderWidth: 1, borderColor: theme.color.border, paddingVertical: 8, paddingHorizontal: 12 },
  activeFilter: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  activeFilterText: { color: "#FFFFFF" },
  empty: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 20, alignItems: "center", padding: 28, marginTop: 22 },
  emptyGlyph: { color: theme.color.primary, fontSize: 29 },
  emptyTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", textAlign: "center", marginTop: 13 },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 8 },
  pending: { color: theme.color.primary, fontSize: 10, fontWeight: "800", marginTop: 14 }
});
