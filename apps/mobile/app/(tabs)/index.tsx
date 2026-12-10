import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/theme";

const shortcuts = [
  { title: "Komunitas", description: "Ruang partisipasi dan kolaborasi", symbol: "◉" },
  { title: "Forum", description: "Diskusi dan berbagi informasi", symbol: "▤" },
  { title: "Agenda", description: "Kegiatan dan jadwal organisasi", symbol: "▦" },
  { title: "Pesan", description: "Komunikasi antaranggota", symbol: "✉" }
];

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topline}>
          <View style={styles.brandIcon}><Text style={styles.brandLetter}>S</Text></View>
          <View style={styles.brandText}>
            <Text style={styles.brandName}>Srikandi Buana</Text>
            <Text style={styles.brandTag}>EKOSISTEM ORGANISASI</Text>
          </View>
          <View style={styles.notification}><Text style={styles.bell}>♧</Text></View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.kicker}>RUANG TUMBUH BERSAMA</Text>
          <Text style={styles.heroTitle}>Bergerak, belajar, dan bertumbuh bersama.</Text>
          <Text style={styles.heroDescription}>
            Satu ruang untuk komunitas, kegiatan, komunikasi, dan kerja organisasi.
          </Text>
          <View style={styles.heroRule} />
          <Text style={styles.heroFooter}>Satu identitas · Banyak ruang kerja</Text>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Akses cepat</Text>
          <Text style={styles.sectionSub}>Layanan utama Srikandi Buana</Text>
        </View>

        <View style={styles.shortcutGrid}>
          {shortcuts.map((item) => (
            <View key={item.title} style={styles.shortcut}>
              <View style={styles.shortcutGlyph}><Text style={styles.glyph}>{item.symbol}</Text></View>
              <Text style={styles.shortcutTitle}>{item.title}</Text>
              <Text style={styles.shortcutDescription}>{item.description}</Text>
            </View>
          ))}
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Ruang kerja Anda</Text>
          <Text style={styles.noticeBody}>
            Modul dan pekerjaan organisasi akan dimunculkan sesuai identitas, peran, dan izin akun yang tervalidasi di server.
          </Text>
          <Text style={styles.noticeStatus}>Integrasi data mobile: tahap berikutnya</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  topline: { flexDirection: "row", alignItems: "center", marginBottom: 24 },
  brandIcon: {
    width: 42, height: 42, borderRadius: 14, backgroundColor: theme.color.forest,
    borderWidth: 1.5, borderColor: theme.color.gold, alignItems: "center", justifyContent: "center"
  },
  brandLetter: { color: "#FFFFFF", fontSize: 24, fontWeight: "800" },
  brandText: { marginLeft: 10, flex: 1 },
  brandName: { color: theme.color.ink, fontSize: 16, fontWeight: "800" },
  brandTag: { color: theme.color.gold, fontSize: 8, fontWeight: "800", letterSpacing: 1.3, marginTop: 2 },
  notification: {
    height: 40, width: 40, borderRadius: 20, borderWidth: 1, borderColor: theme.color.border,
    backgroundColor: theme.color.surface, alignItems: "center", justifyContent: "center"
  },
  bell: { fontSize: 20, color: theme.color.forest },
  hero: {
    backgroundColor: theme.color.forestDeep,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 25,
    overflow: "hidden"
  },
  kicker: { color: "#E8C46B", fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  heroTitle: { color: "#FFFFFF", fontSize: 27, lineHeight: 33, fontWeight: "800", marginTop: 13, letterSpacing: -0.7 },
  heroDescription: { color: "#E0EEE8", fontSize: 13, lineHeight: 20, marginTop: 12 },
  heroRule: { width: 42, height: 3, backgroundColor: theme.color.gold, borderRadius: 4, marginTop: 23 },
  heroFooter: { color: "#D4E6DE", fontSize: 10, marginTop: 11, fontWeight: "600" },
  sectionHeading: { marginTop: 27, marginBottom: 14 },
  sectionTitle: { color: theme.color.ink, fontSize: 18, fontWeight: "800" },
  sectionSub: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  shortcutGrid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  shortcut: {
    width: "48%", flexGrow: 1, minHeight: 130, backgroundColor: theme.color.surface,
    borderWidth: 1, borderColor: theme.color.border, borderRadius: 18, padding: 14
  },
  shortcutGlyph: {
    width: 34, height: 34, borderRadius: 11, backgroundColor: theme.color.primarySoft,
    alignItems: "center", justifyContent: "center"
  },
  glyph: { color: theme.color.forest, fontSize: 18, fontWeight: "700" },
  shortcutTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 11 },
  shortcutDescription: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  notice: {
    padding: 17, marginTop: 18, borderRadius: 18, borderWidth: 1,
    borderColor: theme.color.border, backgroundColor: theme.color.surface
  },
  noticeTitle: { fontSize: 13, color: theme.color.ink, fontWeight: "800" },
  noticeBody: { fontSize: 11, color: theme.color.inkSoft, lineHeight: 17, marginTop: 7 },
  noticeStatus: { fontSize: 10, color: theme.color.primary, fontWeight: "800", marginTop: 11 }
});
