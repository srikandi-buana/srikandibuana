import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, type Href, Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";

type FeedItem = { id: string; judul: string; isi: string; jenis: string; penulis: string; kategori: string; waktu: string; jumlahBalasan: number; jumlahSuka: number };
type CommunityItem = { slug: string; nama: string; deskripsi: string | null; jumlahTopik: number; jumlahPengikut: number; diikuti: boolean };
type EventItem = { id: string; title: string; date: string; timeLabel: string | null; location: string | null };
type TaskItem = { id: string; title: string; status: string; isOverdue: boolean; dueDate: string | null };
type HomePayload = {
  ok: true;
  profile: { name: string; memberId: string; role: string; roleKey: string };
  feed: FeedItem[];
  communities: CommunityItem[];
  popular: FeedItem[];
  agenda: EventItem[];
  tasks: TaskItem[];
  availability: { profile: boolean; feed: boolean; communities: boolean; popular: boolean; agenda: boolean; tasks?: boolean };
};

const shortcuts: Array<{ title: string; description: string; icon: "community" | "forum" | "agenda" | "message"; href: Href }> = [
  { title: "Komunitas", description: "Ruang partisipasi & kolaborasi", icon: "community", href: "/(tabs)/community" },
  { title: "Forum", description: "Diskusi dan berbagi informasi", icon: "forum", href: "/forum" },
  { title: "Agenda", description: "Kegiatan & jadwal organisasi", icon: "agenda", href: "/agenda" },
  { title: "Pesan", description: "Komunikasi antaranggota", icon: "message", href: "/messages" }
];

function formatDate(value: string): string {
  const parsed = new Date(value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default function HomeScreen() {
  const { identity, status, error, refresh } = useAuth();
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [unreadTotal, setUnreadTotal] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [result, unread] = await Promise.all([
        mobileApi<HomePayload>("/api/mobile/home"),
        mobileApi<{ ok: true; total: number }>("/api/pesan/unread").catch(() => null)
      ]);
      setData(result);
      setUnreadTotal(unread?.total ?? 0);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Beranda belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  const name = data?.profile.name ?? identity?.name ?? "Anggota";
  const firstName = name.split(" ").filter(Boolean)[0] ?? name;
  const openTaskItems = (data?.tasks ?? []).filter((t) => t.status !== "selesai" && t.status !== "dibatalkan");
  const openTasks = openTaskItems.length;
  const overdueTasks = openTaskItems.filter((t) => t.isOverdue).length;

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
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <View style={styles.topline}>
          <Image source={require("../../assets/wordmark-alpha.png")} style={styles.wordmark} resizeMode="contain" accessibilityLabel="Logo Srikandi Buana" />
          <View style={styles.toplineSpacer} />
          <Pressable accessibilityRole="button" accessibilityLabel="Buka pencarian" onPress={() => router.push("/search")} style={styles.iconButton}>
            <AppIcon name="search" color={theme.color.forest} size={20} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Buka notifikasi" onPress={() => router.push("/notifications")} style={[styles.iconButton, styles.iconButtonLast]}>
            <AppIcon name="bell" color={theme.color.forest} size={20} />
            {unreadTotal > 0 ? (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{unreadTotal > 99 ? "99+" : unreadTotal}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <View style={styles.greetingCard}>
          <View style={styles.greetingCopy}>
            <Text style={styles.greetingEyebrow}>{greeting().toUpperCase()}</Text>
            <Text style={styles.greetingName}>{firstName}</Text>
            <Text style={styles.greetingRole}>{data?.profile.role ?? identity?.role ?? "Memuat identitas..."}</Text>
          </View>
          <View style={[styles.statusPill, status === "signed-in" ? styles.statusOnline : styles.statusOffline]}>
            <View style={[styles.statusDot, status === "signed-in" ? styles.dotOnline : styles.dotOffline]} />
            <Text style={styles.statusText}>{status === "signed-in" ? "Aktif" : "Offline"}</Text>
          </View>
        </View>

        <LinearGradient
          colors={["#0C7A5A", "#055C43", "#044733"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.kicker}>RUANG TUMBUH BERSAMA</Text>
          <Text style={styles.heroTitle}>Bersama Tumbuh,{"\n"}Bersama Berdaya.</Text>
          <Text style={styles.heroDescription}>
            Akses komunitas, kegiatan, pesan, dan ruang kerja organisasi dalam satu aplikasi.
          </Text>
          <View style={styles.heroRule} />
          <Text style={styles.heroFooter}>Satu identitas · Satu ekosistem · Banyak ruang kerja</Text>
        </LinearGradient>

        {openTasks > 0 ? (
          <Pressable
            style={({ pressed }) => [styles.taskBanner, pressed && styles.pressed]}
            onPress={() => router.push(overdueTasks > 0 ? { pathname: "/tasks", params: { filter: "terlambat" } } as never : "/tasks")}
            accessibilityRole="button"
          >
            <IconBadge name="task" background={overdueTasks > 0 ? "#FBECEC" : "#FFF6D8"} color={overdueTasks > 0 ? "#A73A32" : "#8A6500"} />
            <View style={styles.taskBannerCopy}>
              <Text style={styles.taskBannerTitle}>
                {overdueTasks > 0
                  ? `${overdueTasks} tugas terlambat perlu perhatian`
                  : `${openTasks} tugas perlu ditindaklanjuti`}
              </Text>
              <Text style={styles.taskBannerBody}>
                {overdueTasks > 0 ? "Buka daftar tugas terlambat Anda." : "Lihat daftar tugas dan tenggat Anda."}
              </Text>
            </View>
            <AppIcon name="chevron" color={theme.color.muted} />
          </Pressable>
        ) : null}

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Akses cepat</Text>
          <Text style={styles.sectionSub}>Layanan utama Srikandi Buana</Text>
        </View>
        <View style={styles.shortcutGrid}>
          {shortcuts.map((item) => (
            <Pressable
              key={item.title}
              accessibilityRole="button"
              accessibilityLabel={"Buka " + item.title}
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
            >
              <IconBadge name={item.icon} />
              <Text style={styles.shortcutTitle}>{item.title}</Text>
              <Text style={styles.shortcutDescription}>{item.description}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Komunitas pilihan</Text>
          <Pressable onPress={() => router.push("/(tabs)/community")} accessibilityRole="button"><Text style={styles.link}>Lihat semua</Text></Pressable>
        </View>
        {loading && !data ? (
          <View style={styles.loadingCard}><ActivityIndicator color={theme.color.forest} /><Text style={styles.loadingText}>Memuat data...</Text></View>
        ) : data?.communities.length ? (
          <View style={styles.list}>
            {data.communities.slice(0, 3).map((item) => (
              <Pressable key={item.slug} onPress={() => router.push("/(tabs)/community")} style={({ pressed }) => [styles.listCard, pressed && styles.pressed]}>
                <IconBadge name="community" />
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{item.nama}</Text>
                  <Text style={styles.listMeta}>{item.jumlahTopik} topik · {item.jumlahPengikut} pengikut</Text>
                </View>
                <AppIcon name="chevron" color={theme.color.muted} />
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.communities === false ? "Data komunitas sementara tidak tersedia." : "Belum ada komunitas yang dapat ditampilkan."}</Text></View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Kabar terbaru</Text>
          <Pressable onPress={() => router.push("/forum")} accessibilityRole="button"><Text style={styles.link}>Buka forum</Text></Pressable>
        </View>
        {data?.feed.length ? (
          <View style={styles.list}>
            {data.feed.slice(0, 3).map((item) => (
              <View key={item.id} style={styles.feedCard}>
                <View style={styles.feedMeta}>
                  <Text style={styles.feedCategory}>{item.kategori}</Text>
                  <Text style={styles.feedDate}>{formatDate(item.waktu)}</Text>
                </View>
                <Text style={styles.feedTitle}>{item.judul}</Text>
                <Text style={styles.feedBody} numberOfLines={3}>{item.isi}</Text>
                <Text style={styles.feedAuthor}>{item.penulis} · {item.jumlahSuka} suka · {item.jumlahBalasan} balasan</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.feed === false ? "Data kabar sementara tidak tersedia." : "Belum ada kabar yang dapat ditampilkan."}</Text></View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Agenda mendatang</Text>
          <Pressable onPress={() => router.push("/agenda")} accessibilityRole="button"><Text style={styles.link}>Lihat agenda</Text></Pressable>
        </View>
        {data?.agenda.length ? (
          <View style={styles.list}>
            {data.agenda.slice(0, 3).map((item) => (
              <View key={item.id} style={styles.listCard}>
                <View style={styles.dateBox}><Text style={styles.dateText}>{formatDate(item.date)}</Text></View>
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{item.title}</Text>
                  <Text style={styles.listMeta}>{[item.timeLabel, item.location].filter(Boolean).join(" · ") || "Informasi kegiatan"}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.agenda === false ? "Data agenda sementara tidak tersedia." : "Belum ada agenda terbuka yang akan datang."}</Text></View>
        )}

        {(status === "offline" || loadError) && (
          <View style={styles.offlineNotice}>
            <Text style={styles.offlineTitle}>Data belum dapat diperbarui</Text>
            <Text style={styles.noticeBody}>{loadError || error || "Periksa koneksi internet lalu coba lagi."}</Text>
            <Pressable onPress={() => void load()} accessibilityRole="button" style={styles.retry}><Text style={styles.retryText}>Coba lagi</Text></Pressable>
          </View>
        )}

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Akses Anda di aplikasi ini</Text>
          <Text style={styles.noticeBody}>
            Menu dan ruang kerja menyesuaikan identitas, peran, dan izin yang divalidasi server. Gunakan tab Lainnya untuk melihat profil, pengaturan, dan ruang kerja.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  topline: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  wordmark: { width: 156, height: 44 },
  toplineSpacer: { flex: 1 },
  iconButton: { height: 40, width: 40, borderRadius: 20, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  iconButtonLast: { marginLeft: 8 },
  notifBadge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#D9534F", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: theme.color.canvas },
  notifBadgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "900", lineHeight: 11 },
  greetingCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: theme.color.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 18 },
  greetingCopy: { flex: 1, paddingRight: 12 },
  greetingEyebrow: { color: theme.color.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  greetingName: { color: theme.color.ink, fontSize: 20, fontWeight: "800", marginTop: 4 },
  greetingRole: { color: theme.color.inkSoft, fontSize: 11, marginTop: 4 },
  statusPill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  statusOnline: { backgroundColor: theme.color.primarySoft },
  statusOffline: { backgroundColor: theme.color.goldSoft },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  dotOnline: { backgroundColor: theme.color.success },
  dotOffline: { backgroundColor: theme.color.gold },
  statusText: { color: theme.color.ink, fontSize: 10, fontWeight: "700" },
  hero: { backgroundColor: theme.color.forestDeep, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 24, overflow: "hidden" },
  kicker: { color: "#E8C46B", fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  heroTitle: { color: "#FFFFFF", fontSize: 28, lineHeight: 34, fontWeight: "800", marginTop: 12, letterSpacing: -0.7 },
  heroDescription: { color: "#E0EEE8", fontSize: 13, lineHeight: 20, marginTop: 12, maxWidth: 300 },
  heroRule: { width: 42, height: 3, backgroundColor: theme.color.gold, borderRadius: 4, marginTop: 20 },
  heroFooter: { color: "#D4E6DE", fontSize: 10, marginTop: 10, fontWeight: "600" },
  taskBanner: { marginTop: 14, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  taskBannerCopy: { flex: 1, marginLeft: 12, marginRight: 8 },
  taskBannerTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  taskBannerBody: { color: theme.color.muted, fontSize: 11, marginTop: 3 },
  sectionHeading: { marginTop: 26, marginBottom: 14 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 18, fontWeight: "800" },
  sectionSub: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  link: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  shortcutGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  shortcut: { width: "48%", flexGrow: 1, minHeight: 132, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 18, padding: 14 },
  pressed: { opacity: 0.84, transform: [{ scale: 0.995 }] },
  shortcutTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 12 },
  shortcutDescription: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  list: { gap: 10 },
  listCard: { minHeight: 70, flexDirection: "row", alignItems: "center", borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, padding: 14 },
  listCopy: { flex: 1, marginLeft: 12, marginRight: 6 },
  listTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  listMeta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  feedCard: { borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, padding: 15 },
  feedMeta: { flexDirection: "row", justifyContent: "space-between" },
  feedCategory: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  feedDate: { color: theme.color.muted, fontSize: 9 },
  feedTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 8 },
  feedBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 6 },
  feedAuthor: { color: theme.color.muted, fontSize: 9, marginTop: 11 },
  dateBox: { backgroundColor: theme.color.primarySoft, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 10, minWidth: 54, alignItems: "center" },
  dateText: { color: theme.color.forest, fontSize: 10, fontWeight: "800", textAlign: "center" },
  emptyCard: { borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, borderRadius: 16, padding: 16 },
  emptyText: { color: theme.color.muted, fontSize: 11, lineHeight: 16, textAlign: "center" },
  loadingCard: { minHeight: 74, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 8 },
  loadingText: { color: theme.color.muted, fontSize: 11 },
  offlineNotice: { padding: 15, marginTop: 16, backgroundColor: theme.color.goldSoft, borderRadius: 16, borderWidth: 1, borderColor: "#F0E2B8" },
  offlineTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  retry: { alignSelf: "flex-start", marginTop: 10, backgroundColor: theme.color.forestDeep, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 11 },
  retryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  notice: { padding: 17, marginTop: 20, borderRadius: 18, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  noticeTitle: { fontSize: 13, color: theme.color.ink, fontWeight: "800" },
  noticeBody: { fontSize: 11, color: theme.color.inkSoft, lineHeight: 17, marginTop: 7 }
});
