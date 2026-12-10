import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/theme";

const sections = [
  { title: "Program dan kegiatan", body: "Agenda, pelatihan, dan aktivitas organisasi.", mark: "▦" },
  { title: "Produk anggota", body: "Produk, cerita usaha, dan informasi katalog.", mark: "◈" },
  { title: "Direktori", body: "Temukan anggota, mitra, dan unit komunitas.", mark: "◎" },
  { title: "Informasi organisasi", body: "Profil, bidang, berita, dan dokumen publik.", mark: "⌘" }
];

export default function ExploreScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>TEMUKAN LEBIH BANYAK</Text>
        <Text style={styles.title}>Jelajahi</Text>
        <Text style={styles.subtitle}>Informasi dan layanan dalam ekosistem Srikandi Buana.</Text>
        <View style={styles.list}>
          {sections.map((item) => (
            <View key={item.title} style={styles.item}>
              <View style={styles.icon}><Text style={styles.iconText}>{item.mark}</Text></View>
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </View>
          ))}
        </View>
        <Text style={styles.footnote}>
          Konten akan ditampilkan dari sumber data server; aplikasi tidak menyimpan salinan data organisasi secara terpisah.
        </Text>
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
  list: { marginTop: 23, gap: 10 },
  item: { minHeight: 78, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 17, paddingHorizontal: 13, paddingVertical: 12 },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  iconText: { color: theme.color.forest, fontSize: 20, fontWeight: "700" },
  itemCopy: { flex: 1, marginLeft: 12 },
  itemTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  chevron: { color: theme.color.muted, fontSize: 24, paddingHorizontal: 4 },
  footnote: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 19 }
});
