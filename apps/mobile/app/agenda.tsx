import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type EventItem = { id: string; title: string; date: string; timeLabel: string | null; location: string | null; kind: "kegiatan" | "rapat"; referenceNo: string };
type TrainingItem = { id: string; title: string; date: string; startTime: string | null; location: string | null; topic: string | null; registrationStatus: string | null };
type Payload = { ok: true; agenda: EventItem[]; trainings: TrainingItem[]; availability: { agenda: boolean; trainings: boolean } };

function dateParts(value: string) {
  const d = new Date(value + "T00:00:00");
  return { day: d.toLocaleDateString("id-ID", { day: "2-digit" }), month: d.toLocaleDateString("id-ID", { month: "short" }), full: d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) };
}

export default function AgendaScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setData(await mobileApi<Payload>("/api/mobile/home")); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "Agenda belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>KALENDER ORGANISASI</Text>
        <Text style={styles.title}>Agenda</Text>
        <Text style={styles.subtitle}>Kegiatan publik, rapat anggota, dan pelatihan mendatang.</Text>

        <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Kegiatan dan rapat</Text><Text style={styles.count}>{data?.agenda.length ?? 0}</Text></View>
        {loading && !data ? <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View> :
          data?.agenda.length ? <View style={styles.list}>{data.agenda.map((event) => {
            const date = dateParts(event.date);
            return (
              <View key={event.id} style={styles.event}>
                <View style={styles.date}><Text style={styles.day}>{date.day}</Text><Text style={styles.month}>{date.month}</Text></View>
                <View style={styles.eventCopy}>
                  <Text style={styles.kind}>{event.kind === "rapat" ? "RAPAT ANGGOTA" : "KEGIATAN"}</Text>
                  <Text style={styles.eventTitle}>{event.title}</Text>
                  <Text style={styles.eventMeta}>{date.full}</Text>
                  {!!event.timeLabel && <Text style={styles.eventMeta}>{event.timeLabel}</Text>}
                  {!!event.location && <Text style={styles.eventMeta}>{event.location}</Text>}
                </View>
              </View>
            );
          })}</View> : <View style={styles.empty}><Text style={styles.emptyText}>{data?.availability.agenda === false ? "Data agenda sementara tidak tersedia." : "Belum ada agenda terbuka yang akan datang."}</Text></View>
        }

        <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Program pelatihan</Text><Text style={styles.count}>{data?.trainings.length ?? 0}</Text></View>
        {data?.trainings.length ? data.trainings.map((training) => (
          <View key={training.id} style={styles.training}>
            <Text style={styles.trainingTitle}>{training.title}</Text>
            {!!training.topic && <Text style={styles.eventMeta}>{training.topic}</Text>}
            <Text style={styles.eventMeta}>{dateParts(training.date).full}{training.startTime ? " · " + training.startTime : ""}</Text>
            {!!training.location && <Text style={styles.eventMeta}>{training.location}</Text>}
            {!!training.registrationStatus && <Text style={styles.registration}>Status: {training.registrationStatus}</Text>}
          </View>
        )) : <View style={styles.empty}><Text style={styles.emptyText}>{data?.availability.trainings === false ? "Data pelatihan sementara tidak tersedia." : "Belum ada pelatihan yang dibuka."}</Text></View>}

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}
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
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 25, marginBottom: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800" }, count: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  list: { gap: 9 },
  event: { flexDirection: "row", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 13 },
  date: { width: 48, height: 54, borderRadius: 12, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  day: { color: theme.color.forest, fontSize: 18, fontWeight: "900" }, month: { color: theme.color.forest, fontSize: 9, fontWeight: "800" },
  eventCopy: { flex: 1, marginLeft: 12 }, kind: { color: theme.color.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  eventTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", lineHeight: 18, marginTop: 5 },
  eventMeta: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 3 },
  empty: { backgroundColor: theme.color.surface, borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, padding: 18, alignItems: "center" },
  emptyText: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center" },
  training: { backgroundColor: theme.color.surface, borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, padding: 14, marginBottom: 9 },
  trainingTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  registration: { color: theme.color.primary, fontSize: 9, fontWeight: "800", marginTop: 6 },
  loading: { padding: 25, alignItems: "center" },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 15 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 8 }
});
