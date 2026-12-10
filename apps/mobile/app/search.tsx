import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { theme } from "@/theme";
import { IconBadge } from "@/icons";
import { Card, PageHeader, Screen, SectionHeader } from "@/ui";

const TARGETS = [
  { key: "directory", icon: "directory" as const, title: "Direktori anggota", body: "Cari nama anggota untuk melihat profil atau memulai pesan.", route: "/directory" },
  { key: "forum", icon: "forum" as const, title: "Forum", body: "Cari dan ikuti diskusi komunitas.", route: "/forum" },
  { key: "messages", icon: "message" as const, title: "Pesan", body: "Buka kotak pesan dan percakapan.", route: "/messages" },
  { key: "agenda", icon: "agenda" as const, title: "Agenda", body: "Lihat kegiatan, rapat, dan pelatihan.", route: "/agenda" }
];

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? TARGETS.filter((t) => (t.title + " " + t.body).toLowerCase().includes(q))
    : TARGETS;

  return (
    <Screen>
      <PageHeader
        eyebrow="PENCARIAN"
        title="Cari"
        subtitle="Temukan anggota, diskusi, pesan, atau agenda. Pencarian global lintas modul akan diperluas bertahap."
        onBack={() => router.back()}
      />

      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari anggota, forum, pesan, agenda..."
          placeholderTextColor={theme.color.muted}
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>

      <SectionHeader title="Tujuan pencarian" />
      <View style={styles.list}>
        {filtered.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            onPress={() => router.push(item.route as never)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <IconBadge name={item.icon} />
            <View style={styles.copy}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <Card style={styles.empty}>
          <Text style={styles.emptyTitle}>Tidak ada tujuan yang cocok</Text>
          <Text style={styles.emptyBody}>Coba kata kunci lain, atau buka direktori untuk mencari nama anggota.</Text>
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
    justifyContent: "center"
  },
  searchInput: { color: theme.color.ink, fontSize: 14, minHeight: 52 },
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
  chevron: { color: theme.color.muted, fontSize: 22 },
  empty: { marginTop: 12, padding: 18 },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 6 }
});
