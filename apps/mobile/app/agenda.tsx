import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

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
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <PageHeader
          eyebrow="KALENDER ORGANISASI"
          title="Agenda"
          subtitle="Kegiatan publik, rapat anggota, dan pelatihan mendatang."
          onBack={() => router.back()}
        />

        <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Kegiatan dan rapat</Text><Text style={styles.count}>{data?.agenda.length ?? 0}</Text></View>
        {loading && !data ? <LoadingState label="Memuat agenda..." /> :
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
          })}</View> : <EmptyState icon="agenda" title={data?.availability.agenda === false ? "Agenda belum tersedia" : "Belum ada agenda"} body={data?.availability.agenda === false ? "Data agenda sementara tidak tersedia." : "Belum ada agenda terbuka yang akan datang."} />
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
        )) : <EmptyState icon="task" title={data?.availability.trainings === false ? "Pelatihan belum tersedia" : "Belum ada pelatihan"} body={data?.availability.trainings === false ? "Data pelatihan sementara tidak tersedia." : "Belum ada pelatihan yang dibuka."} />}

        {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 24, marginBottom: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 17, fontWeight: "800" }, count: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  list: { gap: 10 },
  event: { flexDirection: "row", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  date: { width: 50, height: 56, borderRadius: 12, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  day: { color: theme.color.forest, fontSize: 18, fontWeight: "900" }, month: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  eventCopy: { flex: 1, marginLeft: 12 }, kind: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  eventTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 5 },
  eventMeta: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  training: { backgroundColor: theme.color.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, padding: 15, marginBottom: 10 },
  trainingTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  registration: { color: theme.color.primary, fontSize: 11, fontWeight: "800", marginTop: 8 }
});
