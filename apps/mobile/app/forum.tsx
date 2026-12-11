import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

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
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <PageHeader
          eyebrow="RUANG DISKUSI"
          title="Forum"
          subtitle="Diskusi dan berbagi pengetahuan di antara komunitas Srikandi Buana."
          onBack={() => router.back()}
        />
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
          <LoadingState label="Memuat diskusi..." />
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
          <EmptyState icon="forum" title="Belum ada diskusi untuk filter ini" body="Coba filter lain atau kembali lagi nanti." />
        )}
        {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  createBtn: { marginTop: 0, marginBottom: 4, minHeight: 48, borderRadius: 14, backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: "#D3E7DE", alignItems: "center", justifyContent: "center" },
  createBtnText: { color: theme.color.forest, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.84 },
  filters: { gap: 8, paddingVertical: 18 },
  filter: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 30, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  filterActive: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  filterText: { color: theme.color.inkSoft, fontSize: 12, fontWeight: "700" },
  filterTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  card: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 18, padding: 16 },
  category: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  topicTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", lineHeight: 22, marginTop: 8 },
  topicBody: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 6 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, gap: 8 },
  meta: { color: theme.color.muted, fontSize: 11 }
});
