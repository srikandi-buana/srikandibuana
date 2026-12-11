import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { theme } from "@/theme";
import { AppIcon, IconBadge, type IconName } from "@/icons";
import { Card, PageHeader, Screen, SectionHeader } from "@/ui";

type Target = {
  key: string;
  icon: IconName;
  title: string;
  body: string;
  route: string;
  keywords: string;
};

const TARGETS: Target[] = [
  { key: "directory", icon: "directory", title: "Direktori anggota", body: "Cari nama anggota untuk melihat profil atau memulai pesan.", route: "/directory", keywords: "anggota orang nama profil pesan" },
  { key: "messages", icon: "message", title: "Pesan", body: "Buka kotak pesan dan percakapan.", route: "/messages", keywords: "chat pesan percakapan inbox" },
  { key: "forum", icon: "forum", title: "Forum", body: "Diskusi dan kabar komunitas.", route: "/forum", keywords: "forum diskusi topik kabar posting" },
  { key: "community", icon: "community", title: "Komunitas", body: "Ruang komunitas dan partisipasi.", route: "/(tabs)/community", keywords: "komunitas group ruang" },
  { key: "agenda", icon: "agenda", title: "Agenda", body: "Kegiatan, rapat, dan pelatihan.", route: "/agenda", keywords: "agenda kegiatan rapat pelatihan event jadwal" },
  { key: "products", icon: "explore", title: "Marketplace", body: "Produk dan layanan komunitas.", route: "/products", keywords: "produk marketplace toko belanja umkm" },
  { key: "tasks", icon: "task", title: "Tugas saya", body: "Tugas aktif, tenggat, dan riwayat.", route: "/tasks", keywords: "tugas kerja pekerjaan deadline" },
  { key: "notifications", icon: "bell", title: "Notifikasi", body: "Pembaruan pesan dan aktivitas.", route: "/notifications", keywords: "notifikasi update pemberitahuan" }
];

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? TARGETS.filter((t) => (t.title + " " + t.body + " " + t.keywords).toLowerCase().includes(q))
    : TARGETS;

  function openTarget(item: Target) {
    if (item.key === "directory" && query.trim()) {
      router.push({ pathname: "/directory", params: { q: query.trim() } } as never);
      return;
    }
    router.push(item.route as never);
  }

  function searchDirectory() {
    const trimmed = query.trim();
    if (!trimmed) {
      router.push("/directory");
      return;
    }
    router.push({ pathname: "/directory", params: { q: trimmed } } as never);
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="PENCARIAN"
        title="Cari"
        subtitle="Cari anggota atau buka tujuan di ekosistem Srikandi Buana."
        onBack={() => router.back()}
      />

      <View style={styles.searchWrap}>
        <AppIcon name="search" color={theme.color.muted} size={18} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari nama anggota atau tujuan..."
          placeholderTextColor={theme.color.muted}
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={searchDirectory}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel="Hapus pencarian" hitSlop={8}>
            <Text style={styles.clearText}>Hapus</Text>
          </Pressable>
        ) : null}
      </View>

      {q ? (
        <>
          <SectionHeader title="Hasil cepat" />
          <Pressable
            accessibilityRole="button"
            onPress={searchDirectory}
            style={({ pressed }) => [styles.primaryAction, pressed && styles.pressed]}
          >
            <IconBadge name="directory" />
            <View style={styles.copy}>
              <Text style={styles.title}>Cari anggota: “{query.trim()}”</Text>
              <Text style={styles.body}>Cari nama di direktori anggota organisasi.</Text>
            </View>
            <AppIcon name="chevron" color={theme.color.primary} />
          </Pressable>
        </>
      ) : null}

      <SectionHeader title={q ? "Tujuan terkait" : "Tujuan pencarian"} />
      <View style={styles.list}>
        {filtered.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            onPress={() => openTarget(item)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <IconBadge name={item.icon} />
            <View style={styles.copy}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
            <AppIcon name="chevron" color={theme.color.muted} />
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 && !q ? null : filtered.length === 0 ? (
        <Card style={styles.empty}>
          <Text style={styles.emptyTitle}>Tidak ada tujuan yang cocok</Text>
          <Text style={styles.emptyBody}>Coba kata kunci lain, atau gunakan pencarian anggota di atas.</Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  searchInput: { color: theme.color.ink, fontSize: 14, minHeight: 52, flex: 1 },
  clearText: { color: theme.color.primary, fontSize: 11, fontWeight: "700" },
  primaryAction: {
    minHeight: 74,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.primarySoft,
    borderWidth: 1,
    borderColor: "#CFE3D9",
    borderRadius: 16,
    padding: 14
  },
  list: { gap: 10 },
  item: {
    minHeight: 74,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    padding: 14
  },
  pressed: { opacity: 0.84 },
  copy: { flex: 1, marginLeft: 12, marginRight: 8 },
  title: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  body: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  empty: { marginTop: 12, padding: 18 },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 6 }
});
