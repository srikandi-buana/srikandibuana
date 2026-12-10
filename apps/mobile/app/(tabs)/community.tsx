import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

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
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>RUANG PARTISIPASI</Text>
        <Text style={styles.title}>Komunitas</Text>
        <Text style={styles.subtitle}>Temukan ruang belajar, kegiatan, dan kolaborasi dalam ekosistem Srikandi Buana.</Text>

        {data?.stats && (
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalKomunitas}</Text><Text style={styles.statLabel}>Komunitas</Text></View>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalAnggota}</Text><Text style={styles.statLabel}>Partisipan</Text></View>
            <View style={styles.stat}><Text style={styles.statValue}>{data.stats.totalTopik}</Text><Text style={styles.statLabel}>Topik</Text></View>
          </View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Semua komunitas</Text>
          <Pressable onPress={() => router.push("/forum")} accessibilityRole="button"><Text style={styles.link}>Buka forum</Text></Pressable>
        </View>

        {loading && !data ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.muted}>Memuat data komunitas...</Text></View>
        ) : data?.communities.length ? (
          <View style={styles.list}>
            {data.communities.map((item) => (
              <View key={item.slug} style={styles.card}>
                <View style={styles.mark}><Text style={styles.markText}>◉</Text></View>
                <View style={styles.copy}>
                  <Text style={styles.name}>{item.nama}</Text>
                  {!!item.deskripsi && <Text style={styles.description} numberOfLines={2}>{item.deskripsi}</Text>}
                  <Text style={styles.meta}>{item.jumlahTopik} topik · {item.jumlahPengikut} pengikut</Text>
                </View>
                {item.diikuti ? <Text style={styles.following}>Diikuti</Text> : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Belum ada komunitas</Text><Text style={styles.muted}>Tidak ada komunitas yang dapat ditampilkan saat ini.</Text></View>
        )}

        {!!data?.popular.length && (
          <>
            <Text style={[styles.sectionTitle, styles.popularHeading]}>Diskusi populer</Text>
            {data.popular.map((item) => (
              <View key={item.slug} style={styles.popularCard}>
                <Text style={styles.popularCategory}>{item.kategori}</Text>
                <Text style={styles.popularTitle}>{item.judul}</Text>
                <Text style={styles.meta}>{item.dilihat} dilihat · {item.jumlahBalasan} balasan</Text>
              </View>
            ))}
          </>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void load()} accessibilityRole="button"><Text style={styles.retry}>Coba lagi</Text></Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  stats: { flexDirection: "row", gap: 9, marginTop: 20 },
  stat: { flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 13 },
  statValue: { color: theme.color.forest, fontSize: 20, fontWeight: "900" },
  statLabel: { color: theme.color.muted, fontSize: 9, marginTop: 4 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 25, marginBottom: 13 },
  sectionTitle: { color: theme.color.ink, fontSize: 16, fontWeight: "800" },
  link: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  list: { gap: 9 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 17, padding: 13 },
  mark: { width: 40, height: 40, borderRadius: 13, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  markText: { color: theme.color.forest, fontSize: 21 },
  copy: { flex: 1, marginLeft: 11 },
  name: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  description: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15, marginTop: 4 },
  meta: { color: theme.color.muted, fontSize: 9, marginTop: 5 },
  following: { color: theme.color.primary, fontSize: 9, fontWeight: "800", marginLeft: 6 },
  empty: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 17, padding: 22, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 7 },
  muted: { color: theme.color.muted, fontSize: 10, lineHeight: 15 },
  loading: { padding: 28, alignItems: "center", gap: 9 },
  popularHeading: { marginTop: 27, marginBottom: 12 },
  popularCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 14, marginBottom: 9 },
  popularCategory: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  popularTitle: { color: theme.color.ink, fontSize: 12, lineHeight: 18, fontWeight: "700", marginTop: 5 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 14, padding: 14, marginTop: 15 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 9 }
});
