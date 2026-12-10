import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type Topic = {
  id: string;
  slug: string;
  judul: string;
  isi: string;
  penulis: string;
  kategori: string;
  waktu: string;
  jumlahBalasan: number;
  jumlahSuka: number;
  dilihat: number;
};
type ForumPayload = { ok: true; topics: Topic[] };
const filters = [
  { key: "semua", label: "Semua" },
  { key: "terbaru", label: "Terbaru" },
  { key: "populer", label: "Populer" },
  { key: "belum", label: "Belum dibalas" },
  { key: "ikuti", label: "Saya ikuti" }
] as const;

export default function ForumScreen() {
  const { status, refresh } = useAuth();
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("semua");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApi<ForumPayload>("/api/mobile/forum?tab=" + filter);
      setTopics(result.topics);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Forum belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [filter, refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>RUANG DISKUSI</Text>
            <Text style={styles.title}>Forum</Text>
            <Text style={styles.subtitle}>Diskusi dan berbagi pengetahuan di antara komunitas Srikandi Buana.</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => { void Linking.openURL(API_ORIGIN + "/forum").catch(() => {}); }}
          style={({ pressed }) => [styles.createBtn, pressed && styles.pressed]}
        >
          <Text style={styles.createBtnText}>＋  Buat topik di forum web</Text>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {filters.map((item) => (
            <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}>
              <Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {loading && !topics.length ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.meta}>Memuat diskusi...</Text></View>
        ) : topics.length ? (
          <View style={styles.list}>
            {topics.map((topic) => (
              <View key={topic.id} style={styles.card}>
                <Text style={styles.category}>{topic.kategori}</Text>
                <Text style={styles.topicTitle}>{topic.judul}</Text>
                <Text style={styles.topicBody} numberOfLines={3}>{topic.isi}</Text>
                <View style={styles.footer}>
                  <Text style={styles.meta}>{topic.penulis}</Text>
                  <Text style={styles.meta}>{topic.jumlahBalasan} balasan · {topic.jumlahSuka} suka</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Belum ada diskusi untuk filter ini.</Text><Text style={styles.meta}>Coba filter lain atau kembali lagi nanti.</Text></View>
        )}
        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
  headerCopy: { flex: 1 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  createBtn: { marginTop: 14, minHeight: 46, borderRadius: 14, backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: "#D3E7DE", alignItems: "center", justifyContent: "center" },
  createBtnText: { color: theme.color.forest, fontSize: 12, fontWeight: "800" },
  pressed: { opacity: 0.84 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  filters: { gap: 7, paddingVertical: 18 },
  filter: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 30, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  filterActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  filterTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  card: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 17, padding: 15 },
  category: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  topicTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 7 },
  topicBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 6 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, gap: 6 },
  meta: { color: theme.color.muted, fontSize: 9 },
  loading: { padding: 30, alignItems: "center", gap: 10 },
  empty: { backgroundColor: theme.color.surface, borderRadius: 16, padding: 24, alignItems: "center", borderWidth: 1, borderColor: theme.color.border },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginBottom: 6 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 14, padding: 14, marginTop: 15 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 9 }
});
