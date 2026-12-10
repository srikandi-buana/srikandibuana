import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/theme";

const entries = [
  { title: "Ruang kerja organisasi", body: "Pengurus, sekretariat, keuangan, bidang, dan POS." },
  { title: "Profil dan kartu anggota", body: "Identitas dan status keanggotaan." },
  { title: "Pengaturan akun", body: "Keamanan, privasi, perangkat, dan preferensi." },
  { title: "Bantuan", body: "Panduan penggunaan dan dukungan." }
];

export default function MoreScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>PUSAT AKUN DAN LAYANAN</Text>
        <Text style={styles.title}>Lainnya</Text>
        <View style={styles.profile}>
          <View style={styles.avatar}><Text style={styles.avatarText}>SB</Text></View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileTitle}>Akun Srikandi Buana</Text>
            <Text style={styles.profileBody}>Identitas akan dimuat dari sesi V9 yang tervalidasi.</Text>
          </View>
        </View>
        <View style={styles.list}>
          {entries.map((item) => (
            <View key={item.title} style={styles.item}>
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </View>
          ))}
        </View>
        <View style={styles.note}>
          <Text style={styles.noteTitle}>Akses berbasis kewenangan</Text>
          <Text style={styles.noteBody}>
            Modul operasional tidak ditampilkan atau diaktifkan hanya berdasarkan pilihan di perangkat. Server menentukan izin dan lingkup data akun.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  profile: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.forestDeep, borderRadius: 18, padding: 16, marginTop: 22 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.color.goldSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.color.forestDeep, fontSize: 15, fontWeight: "900" },
  profileCopy: { flex: 1, marginLeft: 12 },
  profileTitle: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  profileBody: { color: "#D8E9E2", fontSize: 10, lineHeight: 15, marginTop: 4 },
  list: { marginTop: 18, gap: 9 },
  item: { minHeight: 70, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, paddingHorizontal: 15, paddingVertical: 12 },
  itemCopy: { flex: 1 },
  itemTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  chevron: { color: theme.color.muted, fontSize: 23, paddingHorizontal: 3 },
  note: { borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, padding: 15, backgroundColor: theme.color.surface, marginTop: 16 },
  noteTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  noteBody: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 6 }
});
