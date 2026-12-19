import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { mobileApi, MobileApiError } from "@/api";
import { bacaCache, simpanCache, waktuSingkat } from "@/offline-cache";
import { theme } from "@/theme";
import { Card, EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type MateriRingkas = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  video_url: string | null;
  duration_label: string | null;
  category_label: string | null;
};

type MateriDetail = MateriRingkas & { body: string; updated_at: string };

type Payload = { ok: true; materials: MateriRingkas[] };

/**
 * Materi belajar anggota (langkah 46) — perpustakaan tutorial/video yang
 * dipublikasikan organisasi. Hanya konten published yang tampil; isi draf
 * tidak pernah dikirim ke aplikasi anggota.
 */
export default function MaterialsScreen() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, MateriDetail>>({});
  const [memuatDetail, setMemuatDetail] = useState<string | null>(null);
  const [luring, setLuring] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setError(null);
    try {
      const hasil = await mobileApi<Payload>("/api/mobile/materials?limit=30");
      setPayload(hasil);
      setLuring(null);
      void simpanCache("materi", hasil);
    } catch (reason) {
      if (reason instanceof MobileApiError && reason.status === 0) {
        const cache = await bacaCache<Payload>("materi");
        if (cache) {
          setPayload(cache.data);
          setLuring(waktuSingkat(cache.disimpanPada));
          return;
        }
      }
      setError(reason instanceof MobileApiError ? reason.message : "Materi belajar tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const buka = useCallback(
    async (item: MateriRingkas) => {
      if (terbuka === item.slug) {
        setTerbuka(null);
        return;
      }
      setTerbuka(item.slug);
      if (detail[item.slug]) return;
      setMemuatDetail(item.slug);
      try {
        const hasil = await mobileApi<{ ok: true; material: MateriDetail }>(
          `/api/mobile/materials?slug=${encodeURIComponent(item.slug)}`,
        );
        setDetail((d) => ({ ...d, [item.slug]: hasil.material }));
      } catch (reason) {
        const pesan = reason instanceof MobileApiError ? reason.message : "Isi materi tidak dapat dimuat.";
        setError(pesan);
        setTerbuka(null);
      } finally {
        setMemuatDetail(null);
      }
    },
    [detail, terbuka],
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader
          eyebrow="Anggota"
          title="Materi Belajar"
          subtitle="Tutorial dan video pembelajaran yang dipublikasikan organisasi."
          onBack={() => router.back()}
        />

        {loading ? <LoadingState label="Memuat materi belajar..." /> : null}
        {!loading && luring ? (
          <Text style={styles.luring}>
            Mode luring — menampilkan data tersimpan {luring}. Materi terbaru belum tersedia sampai perangkat
            terhubung kembali.
          </Text>
        ) : null}
        {!loading && error ? <ErrorNotice message={error} onRetry={() => void muat()} /> : null}
        {!loading && !error && (payload?.materials.length ?? 0) === 0 ? (
          <EmptyState
            icon="directory"
            title="Belum ada materi"
            body="Materi belajar akan tampil di sini setelah dipublikasikan oleh pengurus."
          />
        ) : null}

        {!loading && !error
          ? (payload?.materials ?? []).map((item) => {
              const isi = detail[item.slug];
              const isOpen = terbuka === item.slug;
              return (
                <Card key={item.id} style={styles.card}>
                  <Pressable accessibilityRole="button" onPress={() => void buka(item)}>
                    <Text style={styles.judul}>{item.title}</Text>
                    <View style={styles.metaRow}>
                      {item.category_label ? <Text style={styles.meta}>{item.category_label}</Text> : null}
                      {item.duration_label ? <Text style={styles.meta}>· {item.duration_label}</Text> : null}
                    </View>
                    {item.summary ? <Text style={styles.ringkas}>{item.summary}</Text> : null}
                    <Text style={styles.tautan}>{isOpen ? "Tutup isi materi" : "Buka isi materi"}</Text>
                  </Pressable>
                  {isOpen ? (
                    <View style={styles.isi}>
                      {memuatDetail === item.slug ? <ActivityIndicator color={theme.color.forest} /> : null}
                      {isi ? <Text style={styles.isiText}>{isi.body}</Text> : null}
                      {isi?.video_url ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void Linking.openURL(isi.video_url as string)}
                          style={styles.tombolVideo}
                        >
                          <Text style={styles.tombolVideoText}>Tonton video</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            })
          : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 16, paddingBottom: 32 },
  card: { marginTop: 12 },
  luring: {
    marginTop: 12, fontSize: 12, color: theme.color.inkSoft, backgroundColor: theme.color.goldSoft,
    borderRadius: 10, padding: 10, lineHeight: 17,
  },
  judul: { fontSize: 14, fontWeight: "700", color: theme.color.ink },
  metaRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  meta: { fontSize: 11.5, color: theme.color.muted, fontWeight: "600" },
  ringkas: { fontSize: 12.5, lineHeight: 19, color: theme.color.inkSoft, marginTop: 6 },
  tautan: { fontSize: 12, color: theme.color.forest, fontWeight: "700", marginTop: 8 },
  isi: { marginTop: 10, borderTopWidth: 1, borderTopColor: theme.color.border, paddingTop: 10, gap: 10 },
  isiText: { fontSize: 12.5, lineHeight: 20, color: theme.color.ink },
  tombolVideo: { borderRadius: 12, backgroundColor: theme.color.forest, paddingVertical: 11, alignItems: "center" },
  tombolVideoText: { color: theme.color.white, fontSize: 13, fontWeight: "700" },
});
