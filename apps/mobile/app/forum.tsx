import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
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
  disukaiSaya: boolean;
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
  const [savingTopicId, setSavingTopicId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [actionFailed, setActionFailed] = useState(false);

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

  async function toggleLike(topic: Topic) {
    if (savingTopicId) return;
    setSavingTopicId(topic.id);
    setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; jumlah_suka: number; disukai_saya: boolean }>("/api/mobile/forum/like", {
        method: "POST",
        body: JSON.stringify({ topicId: topic.id, liked: !topic.disukaiSaya }),
      });
      setTopics((current) => current.map((item) => item.id === topic.id
        ? { ...item, jumlahSuka: result.jumlah_suka, disukaiSaya: result.disukai_saya }
        : item));
      setActionFailed(false);
      setActionMessage(result.disukai_saya ? "Apresiasi Anda tercatat." : "Apresiasi dibatalkan.");
    } catch (cause) {
      setActionFailed(true);
      setActionMessage(cause instanceof Error ? cause.message : "Apresiasi belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingTopicId(null);
    }
  }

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
          onPress={() => router.push("/forum/new")}
          style={({ pressed }) => [styles.createBtn, pressed && styles.pressed]}
        >
          <Text style={styles.createBtnText}>＋  Buat topik baru</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/forum/reports" as never)} style={({ pressed }) => [styles.reportsLink, pressed && styles.pressed]}>
          <Text style={styles.reportsLinkText}>Antrean laporan komunitas →</Text>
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
                  <Text style={styles.meta}>{topic.jumlahBalasan} balasan · {topic.dilihat} dilihat</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => router.push(("/forum/" + encodeURIComponent(topic.slug)) as never)} style={({ pressed }) => [styles.openTopic, pressed && styles.pressed]}>
                  <Text style={styles.openTopicText}>Buka diskusi dan balasan →</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={topic.disukaiSaya ? `Batalkan apresiasi untuk ${topic.judul}` : `Apresiasi ${topic.judul}`}
                  disabled={savingTopicId !== null}
                  onPress={() => void toggleLike(topic)}
                  style={({ pressed }) => [styles.likeButton, topic.disukaiSaya && styles.likeActive, savingTopicId !== null && styles.disabled, pressed && savingTopicId === null && styles.pressed]}
                >
                  {savingTopicId === topic.id ? <ActivityIndicator size="small" color={topic.disukaiSaya ? theme.color.forest : "#fff"} /> : null}
                  <Text style={[styles.likeText, topic.disukaiSaya && styles.likeTextActive]}>{savingTopicId === topic.id ? "Menyimpan..." : topic.disukaiSaya ? `♥ Disukai · ${topic.jumlahSuka}` : `♡ Suka · ${topic.jumlahSuka}`}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState icon="forum" title="Belum ada diskusi untuk filter ini" body="Coba filter lain atau kembali lagi nanti." />
        )}
        {!!actionMessage && <Text accessibilityRole={actionFailed ? "alert" : "text"} style={[styles.actionMessage, actionFailed && styles.actionMessageError]}>{actionMessage}</Text>}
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
  reportsLink: { alignSelf: "flex-end", paddingHorizontal: 5, paddingVertical: 8 },
  reportsLinkText: { color: theme.color.muted, fontSize: 10, fontWeight: "700" },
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
  meta: { color: theme.color.muted, fontSize: 11 },
  openTopic: { alignSelf: "flex-start", paddingVertical: 9 },
  openTopicText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  likeButton: { minHeight: 38, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 12, borderRadius: 11, backgroundColor: theme.color.forest, marginTop: 12 },
  likeActive: { backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: theme.color.border },
  likeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  likeTextActive: { color: theme.color.forest },
  disabled: { opacity: 0.6 },
  actionMessage: { color: theme.color.forest, backgroundColor: theme.color.primarySoft, borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 18, marginTop: 10 },
  actionMessageError: { color: "#A93B35", backgroundColor: "#FBECEB" }
});
