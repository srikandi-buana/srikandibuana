import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type Person = { userId: string; nama: string; avatarUrl: string | null };
type Payload = { ok: true; anggota: Person[] };
type StartPayload = { ok: true; percakapanId: string };

export default function DirectoryScreen() {
  const { status, refresh } = useAuth();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (search = query) => {
    setLoading(true);
    setError("");
    try {
      const suffix = search.trim() ? "?q=" + encodeURIComponent(search.trim()) : "";
      const result = await mobileApi<Payload>("/api/pesan/direktori" + suffix);
      setPeople(result.anggota);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Direktori belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [query, refresh]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (status === "signed-out") return <Redirect href="/login" />;

  async function openChat(person: Person) {
    setStarting(person.userId);
    setError("");
    try {
      const result = await mobileApi<StartPayload>("/api/pesan", {
        method: "POST",
        body: JSON.stringify({ kepada: person.userId })
      });
      router.push({ pathname: "/messages/[id]", params: { id: result.percakapanId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Percakapan belum dapat dibuat.");
    } finally { setStarting(""); }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>EKOSISTEM ANGGOTA</Text>
        <Text style={styles.title}>Direktori anggota</Text>
        <Text style={styles.subtitle}>Temukan anggota aktif dalam organisasi yang sama.</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari nama anggota..."
          placeholderTextColor={theme.color.muted}
          style={styles.search}
          returnKeyType="search"
          onSubmitEditing={() => void load()}
          autoCapitalize="words"
        />
        <Pressable onPress={() => void load()} accessibilityRole="button" style={styles.searchButton}>
          <Text style={styles.searchButtonText}>Cari anggota</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.count}>{people.length} hasil ditampilkan · maksimal 50</Text>
        {loading ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.emptyText}>Memuat direktori...</Text></View>
        ) : people.length ? (
          <View style={styles.list}>
            {people.map((person) => (
              <Pressable
                key={person.userId}
                disabled={!!starting}
                onPress={() => void openChat(person)}
                style={({ pressed }) => [styles.person, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={"Mulai pesan dengan " + person.nama}
              >
                <View style={styles.avatar}><Text style={styles.avatarText}>{person.nama.trim().slice(0,1).toUpperCase()}</Text></View>
                <View style={styles.personCopy}>
                  <Text style={styles.name}>{person.nama}</Text>
                  <Text style={styles.caption}>Anggota aktif</Text>
                </View>
                {starting === person.userId ? <ActivityIndicator color={theme.color.forest} /> : <Text style={styles.action}>Pesan ›</Text>}
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Anggota tidak ditemukan</Text><Text style={styles.emptyText}>Periksa ejaan nama atau gunakan kata kunci lain.</Text></View>
        )}
        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}
        <Text style={styles.privacy}>Direktori hanya menampilkan nama anggota aktif. Data kontak pribadi tidak ditampilkan.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  header: { paddingHorizontal: 21, paddingTop: 18, paddingBottom: 15 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 27, fontWeight: "900", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 6 },
  search: { minHeight: 47, borderWidth: 1, borderColor: theme.color.border, borderRadius: 13, backgroundColor: theme.color.surface, paddingHorizontal: 13, color: theme.color.ink, fontSize: 12, marginTop: 15 },
  searchButton: { alignSelf: "flex-end", backgroundColor: theme.color.forest, borderRadius: 10, paddingHorizontal: 15, paddingVertical: 9, marginTop: 8 },
  searchButtonText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  content: { paddingHorizontal: 17, paddingBottom: 28 },
  count: { color: theme.color.muted, fontSize: 9, marginBottom: 10 },
  list: { gap: 8 },
  person: { minHeight: 69, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15 },
  pressed: { opacity: 0.8 },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.color.forest, fontSize: 17, fontWeight: "900" },
  personCopy: { flex: 1, marginLeft: 11 },
  name: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  caption: { color: theme.color.muted, fontSize: 9, marginTop: 4 },
  action: { color: theme.color.primary, fontSize: 10, fontWeight: "900" },
  loading: { alignItems: "center", padding: 30, gap: 9 },
  empty: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 22, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginBottom: 6 },
  emptyText: { color: theme.color.muted, fontSize: 10, textAlign: "center", lineHeight: 15 },
  errorBox: { padding: 13, borderRadius: 13, backgroundColor: theme.color.goldSoft, marginTop: 14 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "900", marginTop: 8 },
  privacy: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 17 }
});
