import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, type Href, Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type FeedItem = {
  id: string;
  judul: string;
  isi: string;
  jenis: string;
  penulis: string;
  kategori: string;
  waktu: string;
  jumlahBalasan: number;
  jumlahSuka: number;
};
type CommunityItem = {
  slug: string;
  nama: string;
  deskripsi: string | null;
  jumlahTopik: number;
  jumlahPengikut: number;
  diikuti: boolean;
};
type EventItem = {
  id: string;
  title: string;
  date: string;
  timeLabel: string | null;
  location: string | null;
};

type HomePayload = {
  ok: true;
  profile: { name: string; memberId: string; role: string; roleKey: string };
  feed: FeedItem[];
  communities: CommunityItem[];
  popular: FeedItem[];
  agenda: EventItem[];
  availability: {
    profile: boolean;
    feed: boolean;
    communities: boolean;
    popular: boolean;
    agenda: boolean;
  };
};

const shortcuts: Array<{ title: string; description: string; symbol: string; href: Href }> = [
  { title: "Komunitas", description: "Ruang partisipasi dan kolaborasi", symbol: "◉", href: "/(tabs)/community" },
  { title: "Forum", description: "Diskusi dan berbagi informasi", symbol: "▤", href: "/forum" },
  { title: "Agenda", description: "Kegiatan dan jadwal organisasi", symbol: "▦", href: "/agenda" },
  { title: "Pesan", description: "Komunikasi antaranggota", symbol: "✉", href: "/messages" }
];

function formatDate(value: string): string {
  const parsed = new Date(value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

export default function HomeScreen() {
  const { identity, status, error, refresh } = useAuth();
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await mobileApi<HomePayload>("/api/mobile/home");
      setData(result);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : "Beranda belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) {
        await refresh();
      }
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);

  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topline}>
          <Image source={require("../../assets/brand-mark.png")} style={styles.brandIcon} resizeMode="contain" accessibilityLabel="Lambang Srikandi Buana" />
          <View style={styles.brandText}>
            <Text style={styles.brandName}>Srikandi Buana</Text>
            <Text style={styles.brandTag}>EKOSISTEM ORGANISASI</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Buka aktivitas dan notifikasi" onPress={() => router.push("/(tabs)/activity")} style={styles.notification}>
            <Text style={styles.bell}>♧</Text>
          </Pressable>
        </View>

        <View style={styles.memberGreeting}>
          <View style={styles.greetingCopy}>
            <Text style={styles.greetingEyebrow}>RUANG PRIBADI</Text>
            <Text style={styles.greetingName}>
              {data?.profile.name ?? identity?.name ?? "Selamat datang"}
            </Text>
            <Text style={styles.greetingRole}>
              {data?.profile.role ?? identity?.role ?? (status === "offline" ? "Sesi tersimpan · offline" : "Memeriksa identitas")}
            </Text>
          </View>
          <View style={[styles.sessionDot, status === "signed-in" ? styles.sessionOnline : styles.sessionOffline]} />
        </View>

        <View style={styles.hero}>
          <Text style={styles.kicker}>RUANG TUMBUH BERSAMA</Text>
          <Text style={styles.heroTitle}>Bersama Tumbuh, Bersama Berdaya.</Text>
          <Text style={styles.heroDescription}>
            Ruang digital untuk komunitas, kegiatan, kolaborasi, dan pemberdayaan perempuan.
          </Text>
          <View style={styles.heroRule} />
          <Text style={styles.heroFooter}>Satu identitas · Banyak ruang kerja</Text>
        </View>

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
              style={({ pressed }) => [styles.shortcut, pressed && styles.shortcutPressed]}
            >
              <View style={styles.shortcutGlyph}><Text style={styles.glyph}>{item.symbol}</Text></View>
              <Text style={styles.shortcutTitle}>{item.title}</Text>
              <Text style={styles.shortcutDescription}>{item.description}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionHeading}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Komunitas pilihan</Text>
            <Pressable onPress={() => router.push("/(tabs)/community")} accessibilityRole="button"><Text style={styles.link}>Lihat semua</Text></Pressable>
          </View>
        </View>
        {loading && !data ? (
          <View style={styles.loadingCard}><ActivityIndicator color={theme.color.forest} /><Text style={styles.loadingText}>Memuat komunitas...</Text></View>
        ) : data?.communities.length ? (
          <View style={styles.list}>
            {data.communities.slice(0, 3).map((item) => (
              <Pressable key={item.slug} onPress={() => router.push("/(tabs)/community")} style={({ pressed }) => [styles.listCard, pressed && styles.shortcutPressed]}>
                <View style={styles.communityMark}><Text style={styles.communityGlyph}>◉</Text></View>
                <View style={styles.listCopy}>
                  <Text style={styles.listTitle}>{item.nama}</Text>
                  <Text style={styles.listMeta}>{item.jumlahTopik} topik · {item.jumlahPengikut} pengikut</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.communities === false ? 'Data komunitas sementara tidak tersedia.' : 'Belum ada komunitas yang dapat ditampilkan.'}</Text></View>
        )}

        <View style={styles.sectionHeading}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Kabar terbaru</Text>
            <Pressable onPress={() => router.push("/forum")} accessibilityRole="button"><Text style={styles.link}>Buka forum</Text></Pressable>
          </View>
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
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.feed === false ? 'Data kabar sementara tidak tersedia.' : 'Belum ada kabar yang dapat ditampilkan.'}</Text></View>
        )}

        <View style={styles.sectionHeading}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Agenda mendatang</Text>
            <Pressable onPress={() => router.push("/agenda")} accessibilityRole="button"><Text style={styles.link}>Lihat agenda</Text></Pressable>
          </View>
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
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{data?.availability.agenda === false ? 'Data agenda sementara tidak tersedia.' : 'Belum ada agenda terbuka yang akan datang.'}</Text></View>
        )}

        {(status === "offline" || loadError) && (
          <View style={styles.offlineNotice}>
            <Text style={styles.offlineTitle}>Data belum dapat diperbarui</Text>
            <Text style={styles.noticeBody}>{loadError || error || "Periksa koneksi internet lalu coba lagi."}</Text>
            <Pressable onPress={() => void load()} accessibilityRole="button" style={styles.retry}><Text style={styles.retryText}>Coba lagi</Text></Pressable>
          </View>
        )}

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Ruang kerja Anda</Text>
          <Text style={styles.noticeBody}>
            Modul operasional muncul sesuai identitas, penugasan, dan izin yang divalidasi oleh server.
          </Text>
          <Text style={styles.noticeStatus}>
            {identity ? "Identitas terverifikasi oleh V9" : "Menunggu verifikasi identitas"}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  topline: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  brandIcon: { width: 44, height: 44 },
  brandText: { marginLeft: 10, flex: 1 },
  brandName: { color: theme.color.ink, fontSize: 16, fontWeight: "800" },
  brandTag: { color: theme.color.gold, fontSize: 8, fontWeight: "800", letterSpacing: 1.3, marginTop: 2 },
  notification: { height: 40, width: 40, borderRadius: 20, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, alignItems: "center", justifyContent: "center" },
  bell: { fontSize: 20, color: theme.color.forest },
  memberGreeting: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: theme.color.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 15, paddingVertical: 12, marginBottom: 18 },
  greetingCopy: { flex: 1 },
  greetingEyebrow: { color: theme.color.muted, fontSize: 8, fontWeight: "800", letterSpacing: 1.3 },
  greetingName: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 4 },
  greetingRole: { color: theme.color.inkSoft, fontSize: 10, marginTop: 3 },
  sessionDot: { width: 9, height: 9, borderRadius: 5, marginLeft: 10 },
  sessionOnline: { backgroundColor: theme.color.success },
  sessionOffline: { backgroundColor: theme.color.gold },
  hero: { backgroundColor: theme.color.forestDeep, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 25, overflow: "hidden" },
  kicker: { color: "#E8C46B", fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  heroTitle: { color: "#FFFFFF", fontSize: 27, lineHeight: 33, fontWeight: "800", marginTop: 13, letterSpacing: -0.7 },
  heroDescription: { color: "#E0EEE8", fontSize: 13, lineHeight: 20, marginTop: 12 },
  heroRule: { width: 42, height: 3, backgroundColor: theme.color.gold, borderRadius: 4, marginTop: 23 },
  heroFooter: { color: "#D4E6DE", fontSize: 10, marginTop: 11, fontWeight: "600" },
  sectionHeading: { marginTop: 27, marginBottom: 14 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { color: theme.color.ink, fontSize: 18, fontWeight: "800" },
  sectionSub: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  link: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  shortcutGrid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  shortcut: { width: "48%", flexGrow: 1, minHeight: 130, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 18, padding: 14 },
  shortcutPressed: { opacity: 0.84, transform: [{ scale: 0.99 }] },
  shortcutGlyph: { width: 34, height: 34, borderRadius: 11, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  glyph: { color: theme.color.forest, fontSize: 18, fontWeight: "700" },
  shortcutTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 11 },
  shortcutDescription: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  list: { gap: 9 },
  listCard: { minHeight: 68, flexDirection: "row", alignItems: "center", borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, padding: 13 },
  listCopy: { flex: 1, marginLeft: 11 },
  listTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  listMeta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  communityMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  communityGlyph: { color: theme.color.forest, fontSize: 19 },
  chevron: { color: theme.color.muted, fontSize: 22 },
  feedCard: { borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, padding: 15 },
  feedMeta: { flexDirection: "row", justifyContent: "space-between" },
  feedCategory: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  feedDate: { color: theme.color.muted, fontSize: 9 },
  feedTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 8 },
  feedBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 6 },
  feedAuthor: { color: theme.color.muted, fontSize: 9, marginTop: 11 },
  dateBox: { backgroundColor: theme.color.primarySoft, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 10 },
  dateText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  emptyCard: { borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, borderRadius: 15, padding: 16 },
  emptyText: { color: theme.color.muted, fontSize: 11, lineHeight: 16, textAlign: "center" },
  loadingCard: { minHeight: 70, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, borderRadius: 15, alignItems: "center", justifyContent: "center", gap: 8 },
  loadingText: { color: theme.color.muted, fontSize: 10 },
  offlineNotice: { padding: 15, marginTop: 16, backgroundColor: theme.color.goldSoft, borderRadius: 16 },
  offlineTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  retry: { alignSelf: "flex-start", marginTop: 10, backgroundColor: theme.color.forestDeep, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 11 },
  retryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  notice: { padding: 17, marginTop: 18, borderRadius: 18, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  noticeTitle: { fontSize: 13, color: theme.color.ink, fontWeight: "800" },
  noticeBody: { fontSize: 11, color: theme.color.inkSoft, lineHeight: 17, marginTop: 7 },
  noticeStatus: { fontSize: 10, color: theme.color.primary, fontWeight: "800", marginTop: 11 }
});
