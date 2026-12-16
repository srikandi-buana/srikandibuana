import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Card, ErrorNotice, LoadingState, PageHeader, PrimaryButton, Screen, SectionHeader } from "@/ui";

type Category = { slug: string; nama: string };
type CommunityPayload = { ok: true; communities: Category[] };
const kinds = [
  { key: "diskusi", label: "Diskusi" },
  { key: "pengetahuan", label: "Pengetahuan" },
  { key: "kolaborasi", label: "Kolaborasi" },
] as const;

export default function ForumNewTopicScreen() {
  const { status, refresh } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categorySlug, setCategorySlug] = useState("");
  const [kind, setKind] = useState<(typeof kinds)[number]["key"]>("diskusi");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApi<CommunityPayload>("/api/mobile/community");
      setCategories(result.communities);
      setCategorySlug((current) => current || result.communities[0]?.slug || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kategori forum belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void loadCategories(); }, [loadCategories]);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function submit() {
    if (saving) return;
    setError("");
    if (title.trim().length < 8) return setError("Judul minimal 8 karakter.");
    if (content.trim().length < 10) return setError("Isi topik minimal 10 karakter.");
    if (!categorySlug) return setError("Pilih kategori komunitas.");

    setSaving(true);
    try {
      const result = await mobileApi<{ ok: true; slug: string; pesan: string }>("/api/mobile/forum/topics", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), content: content.trim(), categorySlug, kind }),
      });
      router.replace(("/forum/" + encodeURIComponent(result.slug)) as never);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Topik belum dapat diterbitkan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <PageHeader eyebrow="RUANG DISKUSI" title="Buat topik" subtitle="Bagikan pertanyaan atau pengetahuan kepada komunitas." onBack={() => router.back()} />
      {loading ? <LoadingState label="Memuat kategori..." /> : null}
      {!loading && categories.length === 0 ? <ErrorNotice message="Belum ada kategori yang dapat dipilih." onRetry={() => void loadCategories()} /> : null}
      {categories.length > 0 ? (
        <>
          <SectionHeader title="Kategori" subtitle="Pilih ruang diskusi yang paling sesuai." />
          <View style={styles.choices}>
            {categories.map((category) => (
              <Pressable key={category.slug} onPress={() => setCategorySlug(category.slug)} style={[styles.choice, categorySlug === category.slug && styles.choiceActive]}>
                <Text style={[styles.choiceText, categorySlug === category.slug && styles.choiceTextActive]}>{category.nama}</Text>
              </Pressable>
            ))}
          </View>
          <SectionHeader title="Jenis topik" />
          <View style={styles.choices}>
            {kinds.map((item) => (
              <Pressable key={item.key} onPress={() => setKind(item.key)} style={[styles.choice, kind === item.key && styles.choiceActive]}>
                <Text style={[styles.choiceText, kind === item.key && styles.choiceTextActive]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          <Card style={styles.formCard}>
            <Text style={styles.label}>Judul · minimal 8, maksimal 160 karakter</Text>
            <TextInput value={title} onChangeText={setTitle} maxLength={160} placeholder="Tuliskan judul yang jelas" placeholderTextColor={theme.color.muted} style={styles.titleInput} returnKeyType="next" />
            <Text style={styles.label}>Isi · minimal 10, maksimal 8.000 karakter</Text>
            <TextInput value={content} onChangeText={setContent} maxLength={8000} multiline textAlignVertical="top" placeholder="Jelaskan konteks, pertanyaan, atau pengetahuan yang ingin dibagikan..." placeholderTextColor={theme.color.muted} style={styles.contentInput} />
            <Text style={styles.counter}>{content.length}/8000</Text>
            {!!error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <PrimaryButton label={saving ? "Menerbitkan..." : "Terbitkan topik"} onPress={() => void submit()} disabled={saving || loading || !categories.length} loading={saving} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  choice: { minHeight: 38, justifyContent: "center", paddingHorizontal: 13, borderRadius: 999, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  choiceActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  choiceText: { color: theme.color.inkSoft, fontSize: 11, fontWeight: "700" },
  choiceTextActive: { color: "#fff" },
  formCard: { gap: 8 },
  label: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginTop: 8 },
  titleInput: { minHeight: 46, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, paddingHorizontal: 12, color: theme.color.ink, backgroundColor: "#FBFDFC", fontSize: 13 },
  contentInput: { minHeight: 180, maxHeight: 320, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, padding: 12, color: theme.color.ink, backgroundColor: "#FBFDFC", fontSize: 13, lineHeight: 19 },
  counter: { color: theme.color.muted, fontSize: 10, textAlign: "right" },
  errorText: { color: "#A93B35", fontSize: 12, lineHeight: 17 },
});
