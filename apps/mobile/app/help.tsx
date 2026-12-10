import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";

const links = [
  { title: "Panduan penggunaan", body: "Panduan layanan dan fitur Srikandi Buana.", path: "/bantuan", mark: "?" },
  { title: "Pertanyaan umum", body: "Jawaban untuk pertanyaan yang sering diajukan.", path: "/faq", mark: "Q" },
  { title: "Hubungi organisasi", body: "Kanal komunikasi resmi dan dukungan.", path: "/kontak", mark: "✉" },
  { title: "Kebijakan Privasi", body: "Informasi pengelolaan data dan privasi.", path: "/privasi", mark: "◇" }
];

export default function HelpScreen() {
  const [error, setError] = useState("");
  async function open(path: string) {
    setError("");
    try { await Linking.openURL(API_ORIGIN + path); }
    catch { setError("Halaman bantuan belum dapat dibuka. Periksa koneksi perangkat."); }
  }
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>PUSAT INFORMASI</Text>
        <Text style={styles.title}>Bantuan</Text>
        <Text style={styles.subtitle}>Temukan panduan dan kanal dukungan resmi Srikandi Buana.</Text>
        <View style={styles.list}>
          {links.map((item) => (
            <Pressable key={item.path} onPress={() => void open(item.path)} accessibilityRole="link" style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
              <View style={styles.mark}><Text style={styles.markText}>{item.mark}</Text></View>
              <View style={styles.copy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
              </View>
              <Text style={styles.arrow}>↗</Text>
            </Pressable>
          ))}
        </View>
        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        <View style={styles.note}>
          <Text style={styles.noteTitle}>Dukungan operasional</Text>
          <Text style={styles.noteBody}>Jangan membagikan kata sandi atau token sesi kepada siapa pun, termasuk pihak yang mengaku sebagai petugas dukungan.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "900", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 8 },
  list: { marginTop: 22, gap: 9 },
  item: { minHeight: 72, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 13 },
  pressed: { opacity: 0.8 },
  mark: { width: 39, height: 39, borderRadius: 12, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  markText: { color: theme.color.forest, fontSize: 15, fontWeight: "900" },
  copy: { flex: 1, marginLeft: 11 },
  itemTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  arrow: { color: theme.color.primary, fontSize: 17, paddingHorizontal: 4 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 12, padding: 12, marginTop: 14 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  note: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 15, marginTop: 19 },
  noteTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "900" },
  noteBody: { color: theme.color.muted, fontSize: 9, lineHeight: 15, marginTop: 6 }
});
