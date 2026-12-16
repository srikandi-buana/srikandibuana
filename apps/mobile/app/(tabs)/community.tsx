import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { EmptyState, ErrorNotice, LoadingState, PageHeader, SectionHeader } from "@/ui";
import { RichText } from "@/rich-text";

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
  communities: Community[];
  stats: { totalKomunitas: number; totalAnggota: number; totalTopik: number; diskusiHariIni: number };
  popular: Array<{ slug: string; judul: string; kategori: string; dilihat: number; balasan: number }>;
  announcements: Array<{ id: string; judul: string; isi: string; waktu: string }>;
  communityAgenda: Array<{ id: string; judul: string; deskripsi: string | null; lokasi: string | null; mulai: string; selesai: string | null; mendatang: boolean }>;
};

const EMPTY_STATS = { totalKomunitas: 0, totalAnggota: 0, totalTopik: 0, diskusiHariIni: 0 };

/** API deployment may temporarily lag behind the installed mobile bundle. */
function normalizeCommunityPayload(value: unknown): CommunityPayload {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? value as Partial<CommunityPayload>
    : {};
  return {
    communities: Array.isArray(raw.communities) ? raw.communities : [],
    stats: raw.stats && typeof raw.stats === "object" ? { ...EMPTY_STATS, ...raw.stats } : EMPTY_STATS,
    popular: Array.isArray(raw.popular) ? raw.popular : [],
    announcements: Array.isArray(raw.announcements) ? raw.announcements : [],
    communityAgenda: Array.isArray(raw.communityAgenda) ? raw.communityAgenda : [],
  };
}

export default function CommunityScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<CommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingSlug, setSavingSlug] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [actionKind, setActionKind] = useState<"success" | "error">("success");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await mobileApi<unknown>("/api/mobile/community");
      setData(normalizeCommunityPayload(payload));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Komunitas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  async function toggleFollow(item: Community) {
    if (savingSlug) return;
    setSavingSlug(item.slug);
    setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; slug: string; diikuti: boolean; pesan: string }>("/api/mobile/community/follow", {
        method: "POST",
        body: JSON.stringify({ slug: item.slug, follow: !item.diikuti }),
      });
      setData((current) => current ? {
        ...current,
        communities: current.communities.map((community) => community.slug === result.slug
          ? { ...community, diikuti: result.diikuti }
          : community),
      } : current);
      setActionKind("success");
      setActionMessage(result.pesan);
    } catch (cause) {
      setActionKind("error");
      setActionMessage(cause instanceof Error ? cause.message : "Status komunitas belum dapat diperbarui.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingSlug(null);
    }
  }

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
          <Text style={styles.sectionTitle}>Pengumuman resmi</Text>
          <Text style={styles.sectionMeta}>{data?.announcements.length ?? 0}</Text>
        </View>
        {loading && !data ? <LoadingState label="Memuat pengumuman..." /> : data?.announcements.length ? (
          <View style={styles.list}>
            {data.announcements.map((announcement) => (
              <View key={announcement.id} style={styles.contentCard}>
                <Text style={styles.contentEyebrow}>PENGUMUMAN · {announcement.waktu}</Text>
                <Text style={styles.contentTitle}>{announcement.judul}</Text>
                <RichText value={announcement.isi} style={styles.richBody} numberOfLines={8} />
              </View>
            ))}
          </View>
        ) : <View style={styles.emptyInline}><Text style={styles.emptyText}>Belum ada pengumuman resmi.</Text></View>}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Agenda komunitas</Text>
          <Text style={styles.sectionMeta}>{data?.communityAgenda.length ?? 0}</Text>
        </View>
        {loading && !data ? <LoadingState label="Memuat agenda komunitas..." /> : data?.communityAgenda.length ? (
          <View style={styles.list}>
            {data.communityAgenda.map((event) => (
              <View key={event.id} style={styles.contentCard}>
                <Text style={styles.contentEyebrow}>{event.mendatang ? "AKAN DATANG" : "SELESAI"} · {event.mulai}</Text>
                <Text style={styles.contentTitle}>{event.judul}</Text>
                {event.deskripsi ? <RichText value={event.deskripsi} style={styles.richBody} numberOfLines={6} /> : null}
                {!!event.lokasi ? <Text style={styles.eventLocation}>Lokasi: {event.lokasi}</Text> : null}
              </View>
            ))}
          </View>
        ) : <View style={styles.emptyInline}><Text style={styles.emptyText}>Belum ada agenda komunitas.</Text></View>}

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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.diikuti ? `Berhenti mengikuti ${item.nama}` : `Ikuti ${item.nama}`}
                    disabled={savingSlug !== null}
                    onPress={() => void toggleFollow(item)}
                    style={({ pressed }) => [styles.followAction, item.diikuti && styles.followingAction, savingSlug !== null && styles.disabledAction, pressed && savingSlug === null && styles.pressed]}
                  >
                    {savingSlug === item.slug ? <ActivityIndicator size="small" color={item.diikuti ? theme.color.forest : "#fff"} /> : null}
                    <Text style={[styles.followActionText, item.diikuti && styles.followingActionText]}>{savingSlug === item.slug ? "Menyimpan..." : item.diikuti ? "Mengikuti · Ketuk untuk berhenti" : "Ikuti komunitas"}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState icon="community" title="Belum ada komunitas" body="Tidak ada komunitas yang dapat ditampilkan saat ini." />
        )}
        {!!actionMessage && <Text accessibilityRole={actionKind === "error" ? "alert" : "text"} style={[styles.actionMessage, actionKind === "error" && styles.actionMessageError]}>{actionMessage}</Text>}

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
  contentCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  contentEyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 0.7 },
  contentTitle: { color: theme.color.ink, fontSize: 14, lineHeight: 20, fontWeight: "800", marginTop: 6 },
  richBody: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 6 },
  eventLocation: { color: theme.color.inkSoft, fontSize: 11, fontWeight: "700", marginTop: 8 },
  emptyInline: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 14 },
  emptyText: { color: theme.color.muted, fontSize: 11 },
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
  followAction: { minHeight: 38, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 11, backgroundColor: theme.color.forest, paddingHorizontal: 12, marginTop: 10 },
  followingAction: { backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: theme.color.border },
  disabledAction: { opacity: 0.6 },
  followActionText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  followingActionText: { color: theme.color.forest },
  actionMessage: { color: theme.color.forest, backgroundColor: theme.color.primarySoft, borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 18, marginTop: 10 },
  actionMessageError: { color: "#A93B35", backgroundColor: "#FBECEB" },
  popularCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14, marginBottom: 10 },
  popularCategory: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  popularTitle: { color: theme.color.ink, fontSize: 14, lineHeight: 20, fontWeight: "700", marginTop: 5 },
  pressed: { opacity: 0.84 }
});
