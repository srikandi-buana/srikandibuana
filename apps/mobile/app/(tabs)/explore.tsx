import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { PageHeader, RowLink, Screen, SectionHeader } from "@/ui";

export default function ExploreScreen() {
  const [error, setError] = useState("");

  async function openPublic(path: string) {
    setError("");
    try { await Linking.openURL(API_ORIGIN + path); }
    catch { setError("Halaman resmi belum dapat dibuka. Periksa koneksi perangkat."); }
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="TEMUKAN"
        title="Jelajahi"
        subtitle="Cari anggota, lihat agenda, dan temukan layanan organisasi."
      />

      <Pressable accessibilityRole="button" onPress={() => router.push("/search")} style={styles.searchBar}>
        <AppIcon name="search" color={theme.color.muted} size={18} />
        <Text style={styles.searchPlaceholder}>Cari anggota, forum, agenda...</Text>
      </Pressable>

      <SectionHeader title="Layanan utama" />
      <RowLink icon="directory" title="Direktori anggota" body="Cari anggota aktif dan mulai percakapan." onPress={() => router.push("/directory")} />
      <RowLink icon="agenda" title="Agenda & pelatihan" body="Kegiatan, rapat, dan program pelatihan mendatang." onPress={() => router.push("/agenda")} />
      <RowLink icon="forum" title="Forum" body="Diskusi, topik, dan berbagi pengetahuan." onPress={() => router.push("/forum")} />
      <RowLink icon="community" title="Komunitas" body="Ruang partisipasi dan kolaborasi anggota." onPress={() => router.push("/(tabs)/community")} />
      <RowLink icon="doc" title="Produk anggota" body="Katalog produk yang disetujui pengurus." onPress={() => router.push("/products")} />

      <SectionHeader title="Informasi organisasi" />
      <RowLink icon="org" title="Profil organisasi" body="Identitas, informasi, dan kanal resmi." onPress={() => void openPublic("/profil")} />
      <RowLink icon="help" title="Pusat bantuan" body="Panduan penggunaan dan informasi layanan." onPress={() => router.push("/help")} />

      {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
      <Text style={styles.footnote}>Data operasional dimuat dari layanan Srikandi Buana. Halaman publik tertentu dibuka melalui situs resmi.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center"
  },
  searchPlaceholder: { color: theme.color.muted, fontSize: 13, marginLeft: 8 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 12, padding: 12, marginTop: 14 },
  errorText: { color: theme.color.ink, fontSize: 11 },
  footnote: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 18 }
});
