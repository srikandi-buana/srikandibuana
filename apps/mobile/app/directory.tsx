import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type Person = { userId: string; nama: string; avatarUrl: string | null };
type Payload = { ok: true; anggota: Person[] };
type StartPayload = { ok: true; percakapanId: string };

export default function DirectoryScreen() {
  const { status, refresh } = useAuth();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQ = typeof params.q === "string" ? params.q : "";
  const [query, setQuery] = useState(initialQ);
  const queryRef = useRef(initialQ);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (search: string) => {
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
  }, [refresh]);

  useFocusEffect(useCallback(() => { void load(queryRef.current); }, [load]));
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
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <View style={styles.header}>
        <PageHeader
          eyebrow="EKOSISTEM ANGGOTA"
          title="Direktori anggota"
          subtitle="Temukan anggota aktif dalam organisasi yang sama."
          onBack={() => router.back()}
        />
        <TextInput
          value={query}
          onChangeText={(v) => { setQuery(v); queryRef.current = v; }}
          placeholder="Cari nama anggota..."
          placeholderTextColor={theme.color.muted}
          style={styles.search}
          returnKeyType="search"
          onSubmitEditing={() => void load(queryRef.current)}
          autoCapitalize="words"
        />
        <Pressable onPress={() => void load(queryRef.current)} accessibilityRole="button" style={({ pressed }) => [styles.searchButtonWrap, pressed && styles.pressed]}>
          <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchButton}>
            <Text style={styles.searchButtonText}>Cari anggota</Text>
          </LinearGradient>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}>
        <Text style={styles.count}>{people.length} hasil ditampilkan · maksimal 50</Text>
        {loading ? (
          <LoadingState label="Memuat direktori..." />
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
          <EmptyState
            icon="directory"
            title="Anggota tidak ditemukan"
            body="Periksa ejaan nama atau gunakan kata kunci lain."
          />
        )}
        {!!error && <ErrorNotice message={error} onRetry={() => void load(queryRef.current)} />}
        <Text style={styles.privacy}>Direktori hanya menampilkan nama anggota aktif. Data kontak pribadi tidak ditampilkan.</Text>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14 },
  search: { minHeight: 48, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, backgroundColor: theme.color.surface, paddingHorizontal: 14, color: theme.color.ink, fontSize: 13, marginTop: 0 },
  searchButtonWrap: { alignSelf: "flex-end", borderRadius: 12, overflow: "hidden", marginTop: 10 },
  searchButton: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  searchButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  content: { paddingHorizontal: 20, paddingBottom: 28 },
  count: { color: theme.color.muted, fontSize: 11, marginBottom: 12 },
  list: { gap: 8 },
  person: { minHeight: 72, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16 },
  pressed: { opacity: 0.84 },
  avatar: { width: 44, height: 44, borderRadius: 15, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.color.forest, fontSize: 17, fontWeight: "900" },
  personCopy: { flex: 1, marginLeft: 12 },
  name: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  caption: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  action: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  loading: { alignItems: "center", padding: 30, gap: 9 },
  empty: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 22, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 6 },
  emptyText: { color: theme.color.muted, fontSize: 12, textAlign: "center", lineHeight: 18 },
  privacy: { color: theme.color.muted, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 18 }
});
