import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { EmptyState, ErrorNotice, LoadingState, PageHeader, SectionHeader } from "@/ui";

type Community = {
  slug: string;
  nama: string;
  deskripsi: string | null;
  jumlahTopik: number;
  jumlahPengikut: number;
  aktivitasTerakhir: string | null;
  diikuti: boolean;
};
type CommunityPayload = {
  ok: true;
  communities: Community[];
  stats: { totalKomunitas: number; totalAnggota: number; totalTopik: number; diskusiHariIni: number };
  popular: Array<{ slug: string; judul: string; kategori: string; dilihat: number; balasan: number }>;
};

export default function CommunityScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<CommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await mobileApi<CommunityPayload>("/api/mobile/community"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Komunitas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <LinearGradient
        colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.3, y: 1 }}
        style={StyleSheet.absoluteFill}
      />{/* GRADIENT_BG */}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <PageHeader
          eyebrow="RUANG PARTISIPASI"
          title="Komunitas"
          subtitle="Temukan ruang belajar, kegiatan, dan kolaborasi. Untuk percakapan topik, gunakan Forum."
        />

        {data?.stats ? (
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalKomunitas}</Text><Text style={styles.statLabel}>Komunitas</Text></View>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalAnggota}</Text><Text style={styles.statLabel}>Partisipan</Text></View>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalTopik}</Text><Text style={styles.statLabel}>Topik</Text></View>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <Pressable style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]} onPress={() => router.push("/forum")} accessibilityRole="button">
            <IconBadge name="forum" />
            <View style={styles.actionCopy}>
              <Text style={styles.actionTitle}>Buka Forum</Text>
              <Text style={styles.actionBody}>Diskusi dan berbagi pengetahuan.</Text>
            </View>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]} onPress={() => router.push("/agenda")} accessibilityRole="button">
            <IconBadge name="agenda" />
            <View style={styles.actionCopy}>
              <Text style={styles.actionTitle}>Agenda</Text>
              <Text style={styles.actionBody}>Kegiatan dan pelatihan.</Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Semua komunitas</Text>
          <Text style={styles.sectionMeta}>{data?.communities.length ?? 0}</Text>
        </View>

        {loading && !data ? (
          <LoadingState label="Memuat data komunitas..." />
        ) : data?.communities.length ? (
          <View style={styles.list}>
            {data.communities.map((item) => (
              <View key={item.slug} style={styles.card}>
                <IconBadge name="community" />
                <View style={styles.copy}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>{item.nama}</Text>
                    {item.diikuti ? <View style={styles.followingPill}><Text style={styles.followingText}>Diikuti</Text></View> : null}
                  </View>
                  {!!item.deskripsi && <Text style={styles.description} numberOfLines={2}>{item.deskripsi}</Text>}
                  <Text style={styles.meta}>{item.jumlahTopik} topik · {item.jumlahPengikut} pengikut</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState icon="community" title="Belum ada komunitas" body="Tidak ada komunitas yang dapat ditampilkan saat ini." />
        )}

        {!!data?.popular.length && (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Diskusi populer</Text>
              <Pressable onPress={() => router.push("/forum")} accessibilityRole="button"><Text style={styles.link}>Lihat forum</Text></Pressable>
            </View>
            {data.popular.map((item) => (
              <View key={item.slug} style={styles.popularCard}>
                <Text style={styles.popularCategory}>{item.kategori}</Text>
                <Text style={styles.popularTitle}>{item.judul}</Text>
                <Text style={styles.meta}>{item.dilihat} dilihat · {item.balasan} balasan</Text>
              </View>
            ))}
          </>
        )}

        {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 20, paddingTop: 14, paddingBottom: 30 },
  stats: { flexDirection: "row", gap: 10, marginBottom: 6 },
  stat: { flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  statValue: { color: theme.color.forest, fontSize: 22, fontWeight: "900" },
  statLabel: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionCard: { flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  actionCopy: { marginTop: 10 },
  actionTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  actionBody: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 24, marginBottom: 12, gap: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 17, fontWeight: "800" },
  sectionMeta: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  link: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  list: { gap: 10 },
  card: { flexDirection: "row", alignItems: "flex-start", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 18, padding: 14 },
  copy: { flex: 1, marginLeft: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { color: theme.color.ink, fontSize: 14, fontWeight: "800", flex: 1 },
  description: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 5 },
  meta: { color: theme.color.muted, fontSize: 11, marginTop: 6 },
  followingPill: { backgroundColor: theme.color.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  followingText: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  popularCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14, marginBottom: 10 },
  popularCategory: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  popularTitle: { color: theme.color.ink, fontSize: 14, lineHeight: 20, fontWeight: "700", marginTop: 5 },
  pressed: { opacity: 0.84 }
});
