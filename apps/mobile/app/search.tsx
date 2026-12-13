import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon, IconBadge, type IconName } from "@/icons";
import { Card, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type Target = {
  key: string;
  icon: IconName;
  title: string;
  body: string;
  route: string;
  keywords: string;
};
type OperationalHit = { group: string; label: string; meta: string; href: string };
type SearchPayload = { groups: Array<{ group: string; hits: OperationalHit[] }> };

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
  const { status, refresh } = useAuth();
  const [query, setQuery] = useState("");
  const [operationalGroups, setOperationalGroups] = useState<SearchPayload["groups"]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [openError, setOpenError] = useState("");
  const [searchVersion, setSearchVersion] = useState(0);
  const normalizedQuery = query.trim().replace(/\\s+/g, " ").slice(0, 80);
  const q = normalizedQuery.toLowerCase();
  const filtered = q
    ? TARGETS.filter((t) => (t.title + " " + t.body + " " + t.keywords).toLowerCase().includes(q))
    : TARGETS;

  useEffect(() => {
    if (normalizedQuery.length < 2) {
      setOperationalGroups([]); setSearchError(""); setSearchLoading(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setSearchLoading(true); setSearchError("");
    const timer = setTimeout(() => {
      void mobileApi<SearchPayload>(`/api/search?q=${encodeURIComponent(normalizedQuery)}`, { signal: controller.signal })
        .then((result) => { if (active) setOperationalGroups(result.groups ?? []); })
        .catch(async (cause) => {
          if (!active) return;
          setOperationalGroups([]);
          setSearchError(cause instanceof Error ? cause.message : "Pencarian data organisasi belum dapat dimuat.");
          if (cause instanceof MobileApiError && cause.status === 401) await refresh();
        })
        .finally(() => { if (active) setSearchLoading(false); });
    }, 220);
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [normalizedQuery, refresh, searchVersion]);

  if (status === "signed-out") return <Redirect href="/login" />;

  async function openOperationalHit(hit: OperationalHit) {
    setOpenError("");
    if (hit.group === "Anggota") {
      router.push({ pathname: "/directory", params: { q: hit.label } } as never);
      return;
    }
    if (hit.group === "Produk") {
      router.push({ pathname: "/products", params: { q: hit.label } } as never);
      return;
    }
    const safePath = hit.href.startsWith("/app/") || hit.href === "/dokumen" ? hit.href : null;
    if (!safePath || safePath.startsWith("//")) {
      setOpenError("Tujuan hasil pencarian tidak tersedia di aplikasi ini.");
      return;
    }
    try { await Linking.openURL(API_ORIGIN + safePath); }
    catch { setOpenError("Halaman hasil pencarian belum dapat dibuka. Pastikan Anda masuk di browser."); }
  }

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

      {normalizedQuery.length >= 2 ? <>
        <SectionHeader title="Data organisasi" subtitle="Hasil mengikuti peran dan akses akun Anda." />
        {searchLoading ? <LoadingState label="Mencari data organisasi..." /> : null}
        {searchError ? <ErrorNotice message={searchError} onRetry={() => setSearchVersion((current) => current + 1)} /> : null}
        {!searchLoading && !searchError && operationalGroups.length ? <View style={styles.list}>
          {operationalGroups.map((group) => <View key={group.group} style={styles.group}>
            <Text style={styles.groupTitle}>{group.group}</Text>
            {group.hits.map((hit) => <Pressable key={`${group.group}-${hit.href}-${hit.label}`} onPress={() => void openOperationalHit(hit)} accessibilityRole="button" style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={2}>{hit.label}</Text>
                {!!hit.meta ? <Text style={styles.body} numberOfLines={2}>{hit.meta}</Text> : null}
              </View>
              <AppIcon name="chevron" color={theme.color.muted} />
            </Pressable>)}
          </View>)}
        </View> : null}
        {!searchLoading && !searchError && !operationalGroups.length ? <Card style={styles.empty}><Text style={styles.emptyTitle}>Tidak ada data organisasi yang cocok</Text><Text style={styles.emptyBody}>Hasil data operasional muncul sesuai peran dan izin server.</Text></Card> : null}
        {!!openError ? <Text accessibilityRole="alert" style={styles.openError}>{openError}</Text> : null}
      </> : null}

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
  group: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, paddingHorizontal: 13, paddingTop: 12 },
  groupTitle: { color: theme.color.primary, fontSize: 10, fontWeight: "900", letterSpacing: 0.4, textTransform: "uppercase", marginBottom: 3 },
  result: { minHeight: 58, flexDirection: "row", alignItems: "center", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.color.border },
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
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 6 },
  openError: { color: theme.color.danger, fontSize: 11, lineHeight: 16, marginTop: 10 }
});
