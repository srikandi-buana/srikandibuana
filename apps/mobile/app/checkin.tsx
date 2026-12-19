import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Card, EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type JenisAbsensi = "kegiatan" | "pelatihan" | "rapat" | "mandiri";

type CheckinItem = {
  id: string;
  kind: JenisAbsensi;
  ref_id: string | null;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  note: string | null;
  checked_in_at: string;
};

type Payload = {
  ok: true;
  checkins: CheckinItem[];
  summary: { today: number; maxPerDay: number };
};

const JENIS: Array<{ key: JenisAbsensi; label: string }> = [
  { key: "mandiri", label: "Mandiri" },
  { key: "kegiatan", label: "Kegiatan" },
  { key: "pelatihan", label: "Pelatihan" },
  { key: "rapat", label: "Rapat" },
];

const LABEL_JENIS: Record<JenisAbsensi, string> = {
  kegiatan: "Kegiatan",
  pelatihan: "Pelatihan",
  rapat: "Rapat",
  mandiri: "Mandiri",
};

/**
 * Absensi GPS anggota (langkah 46) — check-in dengan koordinat perangkat
 * apa adanya. Koordinat disimpan untuk verifikasi; bila izin lokasi ditolak
 * atau GPS tidak wajar, kegagalan dilaporkan jujur (tidak ada absen palsu).
 */
export default function CheckinScreen() {
  const { identity } = useAuth();
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jenis, setJenis] = useState<JenisAbsensi>("mandiri");
  const [mengirim, setMengirim] = useState(false);

  const muat = useCallback(async () => {
    setError(null);
    try {
      const data = await mobileApi<Payload>("/api/mobile/checkins?limit=20");
      setPayload(data);
    } catch (reason) {
      setError(reason instanceof MobileApiError ? reason.message : "Riwayat absensi tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const absen = useCallback(async () => {
    if (mengirim) return;
    setMengirim(true);
    try {
      const izin = await Location.requestForegroundPermissionsAsync();
      if (!izin.granted) {
        Alert.alert("Izin lokasi ditolak", "Absensi GPS memerlukan izin lokasi perangkat. Aktifkan izin lalu coba lagi — absen tidak dapat dilakukan tanpa koordinat asli.");
        return;
      }
      const posisi = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await mobileApi("/api/mobile/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: jenis,
          latitude: posisi.coords.latitude,
          longitude: posisi.coords.longitude,
          accuracyM: Math.max(1, Math.round(posisi.coords.accuracy ?? 100)),
        }),
      });
      await muat();
      Alert.alert("Absensi tercatat", "Check-in Anda tersimpan beserta koordinat GPS apa adanya.");
    } catch (reason) {
      const pesan = reason instanceof MobileApiError ? reason.message : "Absensi gagal dikirim — periksa koneksi dan coba lagi.";
      Alert.alert("Absensi gagal", pesan);
    } finally {
      setMengirim(false);
    }
  }, [jenis, mengirim, muat]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader
          eyebrow="Anggota"
          title="Absensi GPS"
          subtitle="Check-in dengan lokasi perangkat apa adanya untuk verifikasi kehadiran."
          onBack={() => router.back()}
        />

        <Card style={styles.card}>
          <Text style={styles.label}>Jenis absensi</Text>
          <View style={styles.chips}>
            {JENIS.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                onPress={() => setJenis(item.key)}
                style={[styles.chip, jenis === item.key && styles.chipAktif]}
              >
                <Text style={[styles.chipText, jenis === item.key && styles.chipTextAktif]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void absen()}
            disabled={mengirim}
            style={({ pressed }) => [styles.tombol, (pressed || mengirim) && styles.tombolTekan]}
          >
            {mengirim ? (
              <ActivityIndicator color={theme.color.white} />
            ) : (
              <Text style={styles.tombolText}>Absen sekarang</Text>
            )}
          </Pressable>
          <Text style={styles.catatan}>
            Koordinat dan akurasi GPS disimpan apa adanya untuk verifikasi. Izin lokasi diperlukan; tanpa izin,
            absen tidak dapat dilakukan.
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.label}>
            Hari ini: {payload?.summary.today ?? 0} dari maksimal {payload?.summary.maxPerDay ?? 20} check-in
          </Text>
          {loading ? <LoadingState label="Memuat riwayat absensi..." /> : null}
          {!loading && error ? <ErrorNotice message={error} onRetry={() => void muat()} /> : null}
          {!loading && !error && (payload?.checkins.length ?? 0) === 0 ? (
            <EmptyState
              icon="compass"
              title="Belum ada absensi"
              body="Tekan tombol di atas untuk melakukan check-in pertama Anda."
            />
          ) : null}
          {!loading && !error
            ? (payload?.checkins ?? []).map((item) => (
                <View key={item.id} style={styles.baris}>
                  <View style={styles.barisKiri}>
                    <Text style={styles.barisJudul}>{LABEL_JENIS[item.kind] ?? item.kind}</Text>
                    <Text style={styles.barisSub}>
                      {item.checked_in_at} · GPS {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                    </Text>
                    {item.note ? <Text style={styles.barisSub}>{item.note}</Text> : null}
                  </View>
                  <View style={styles.barisKanan}>
                    <Text style={styles.barisAkurasi}>±{Math.round(item.accuracy_m)} m</Text>
                  </View>
                </View>
              ))
            : null}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 16, paddingBottom: 32 },
  card: { marginTop: 12 },
  label: { fontSize: 13, fontWeight: "700", color: theme.color.ink, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 14, paddingVertical: 7 },
  chipAktif: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  chipText: { fontSize: 12.5, color: theme.color.ink },
  chipTextAktif: { color: theme.color.white, fontWeight: "700" },
  tombol: { borderRadius: 12, backgroundColor: theme.color.forest, paddingVertical: 13, alignItems: "center" },
  tombolTekan: { opacity: 0.75 },
  tombolText: { color: theme.color.white, fontSize: 14, fontWeight: "700" },
  catatan: { marginTop: 10, fontSize: 11.5, lineHeight: 17, color: theme.color.muted },
  baris: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.color.border },
  barisKiri: { flex: 1, paddingRight: 10 },
  barisKanan: { alignItems: "flex-end" },
  barisJudul: { fontSize: 13, fontWeight: "700", color: theme.color.ink },
  barisSub: { fontSize: 11.5, color: theme.color.muted, marginTop: 2 },
  barisAkurasi: { fontSize: 11.5, color: theme.color.forest, fontWeight: "700" },
});
