import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type EventItem = { id: string; title: string; date: string; timeLabel: string | null; location: string | null; kind: "kegiatan" | "rapat"; referenceNo: string };
type TrainingItem = {
  id: string;
  title: string;
  date: string;
  startTime: string | null;
  location: string | null;
  topic: string | null;
  trainer: string | null;
  status: "planned" | "registration_open";
  maxParticipants: number | null;
  registeredCount: number;
  registrationStatus: "registered" | "confirmed" | "waitlisted" | "cancelled" | null;
  attendanceStatus: "not_marked" | "hadir" | "izin" | "sakit" | "alpa" | null;
};
type AttendanceItem = { id: string; referenceNo: string; title: string; date: string; startTime: string | null; location: string | null; registrationStatus: string; attendanceStatus: string };
type AttendancePayload = { ok: true; attendance: AttendanceItem[] };
type Payload = {
  ok: true;
  agenda: EventItem[];
  trainings: TrainingItem[];
  member: { membershipId: string | null; membershipStatus: string | null } | null;
  availability: { agenda: boolean; trainings: boolean };
};

function dateParts(value: string) {
  const d = new Date(value + "T00:00:00");
  return { day: d.toLocaleDateString("id-ID", { day: "2-digit" }), month: d.toLocaleDateString("id-ID", { month: "short" }), full: d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) };
}

export default function AgendaScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingSessionId, setSavingSessionId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [attendance, setAttendance] = useState<AttendanceItem[]>([]);
  const [attendanceError, setAttendanceError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const home = await mobileApi<Payload>("/api/mobile/home");
      setData(home);
      setAttendanceError("");
      if (home.member?.membershipId && home.member.membershipStatus === "active") {
        try {
          const history = await mobileApi<AttendancePayload>("/api/mobile/trainings/attendance");
          setAttendance(history.attendance);
        } catch (cause) {
          setAttendanceError(cause instanceof Error ? cause.message : "Riwayat kehadiran belum dapat dimuat.");
          if (cause instanceof MobileApiError && cause.status === 401) await refresh();
        }
      } else setAttendance([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Agenda belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);

  async function enroll(training: TrainingItem) {
    if (savingSessionId) return;
    setSavingSessionId(training.id);
    setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; status: "registered" | "waitlisted"; pesan: string }>("/api/mobile/trainings/enroll", {
        method: "POST",
        body: JSON.stringify({ sessionId: training.id }),
      });
      setActionMessage(result.pesan);
      await load();
    } catch (cause) {
      setActionMessage(cause instanceof Error ? cause.message : "Pendaftaran belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingSessionId(null);
    }
  }

  async function cancelEnrollment(training: TrainingItem) {
    if (savingSessionId) return;
    setSavingSessionId(training.id);
    setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/trainings/cancel", {
        method: "POST",
        body: JSON.stringify({ sessionId: training.id }),
      });
      setActionMessage(result.pesan);
      await load();
    } catch (cause) {
      setActionMessage(cause instanceof Error ? cause.message : "Pendaftaran belum dapat dibatalkan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingSessionId(null);
    }
  }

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
        {data?.trainings.length ? data.trainings.map((training) => {
          const canEnroll = Boolean(data.member?.membershipId && data.member.membershipStatus === "active");
          const alreadyRegistered = training.registrationStatus === "registered" || training.registrationStatus === "confirmed" || training.registrationStatus === "waitlisted";
          const registrationLabel = training.registrationStatus === "waitlisted" ? "Daftar tunggu" : training.registrationStatus === "confirmed" ? "Terkonfirmasi" : "Terdaftar";
          return (
            <View key={training.id} style={styles.training}>
              <Text style={styles.trainingTitle}>{training.title}</Text>
              {!!training.topic && <Text style={styles.eventMeta}>{training.topic}</Text>}
              <Text style={styles.eventMeta}>{dateParts(training.date).full}{training.startTime ? " · " + training.startTime : ""}</Text>
              {!!training.location && <Text style={styles.eventMeta}>{training.location}</Text>}
              {!!training.trainer && <Text style={styles.eventMeta}>Narasumber: {training.trainer}</Text>}
              <Text style={styles.eventMeta}>{training.registeredCount}{training.maxParticipants ? ` dari ${training.maxParticipants}` : ""} peserta tercatat</Text>
              {alreadyRegistered ? (
                <>
                  <View style={styles.registeredPill}><Text style={styles.registeredText}>{registrationLabel}</Text></View>
                  {training.status === "registration_open" && training.attendanceStatus === "not_marked" ? <>
                    <Pressable
                      accessibilityRole="button"
                      disabled={savingSessionId !== null}
                      onPress={() => Alert.alert(
                        "Batalkan pendaftaran?",
                        "Kuota dapat diberikan kepada peserta daftar tunggu. Untuk mendaftar kembali setelah dibatalkan, hubungi Bidang Pelatihan.",
                        [
                          { text: "Jangan batalkan", style: "cancel" },
                          { text: "Batalkan pendaftaran", style: "destructive", onPress: () => void cancelEnrollment(training) },
                        ],
                      )}
                      style={({ pressed }) => [styles.cancelButton, savingSessionId !== null && styles.disabled, pressed && styles.pressed]}
                    >
                      <Text style={styles.cancelText}>{savingSessionId === training.id ? "Memproses..." : "Batalkan pendaftaran"}</Text>
                    </Pressable>
                    <Text style={styles.cancelHint}>Pembatalan tercatat dan tidak bisa dipulihkan sendiri.</Text>
                  </> : null}
                </>
              ) : training.registrationStatus === "cancelled" ? (
                <Text style={styles.registration}>Pendaftaran dibatalkan; hubungi Bidang Pelatihan untuk mendaftar kembali.</Text>
              ) : training.status === "registration_open" ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={!canEnroll || savingSessionId !== null}
                  onPress={() => void enroll(training)}
                  style={({ pressed }) => [styles.enrollButton, (!canEnroll || savingSessionId !== null) && styles.disabled, pressed && canEnroll && styles.pressed]}
                >
                  {savingSessionId === training.id ? <ActivityIndicator color="#fff" size="small" /> : null}
                  <Text style={styles.enrollText}>{savingSessionId === training.id ? "Menyimpan..." : canEnroll ? "Daftar pelatihan" : "Keanggotaan aktif diperlukan"}</Text>
                </Pressable>
              ) : <Text style={styles.registration}>Pendaftaran belum dibuka.</Text>}
            </View>
          );
        }) : <EmptyState icon="task" title={data?.availability.trainings === false ? "Pelatihan belum tersedia" : "Belum ada pelatihan"} body={data?.availability.trainings === false ? "Data pelatihan sementara tidak tersedia." : "Belum ada pelatihan yang dibuka."} />}

        {data?.member?.membershipId && data.member.membershipStatus === "active" ? <>
          <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Riwayat kehadiran</Text><Text style={styles.count}>{attendance.length}</Text></View>
          {attendanceError ? <Text style={styles.registration}>{attendanceError}</Text> : attendance.length ? attendance.map((item) => {
            const stateLabel: Record<string, string> = { hadir: "Hadir", izin: "Izin", sakit: "Sakit", alpa: "Tidak hadir", not_marked: "Belum dicatat" };
            return <View key={item.id} style={styles.historyCard}>
              <Text style={styles.trainingTitle}>{item.title}</Text>
              <Text style={styles.eventMeta}>{dateParts(item.date).full}{item.startTime ? ` · ${item.startTime}` : ""}</Text>
              {!!item.location && <Text style={styles.eventMeta}>{item.location}</Text>}
              <Text style={[styles.attendanceStatus, item.attendanceStatus === "alpa" && styles.attendanceAbsent]}>{stateLabel[item.attendanceStatus] ?? item.attendanceStatus}</Text>
            </View>;
          }) : <Text style={styles.historyEmpty}>Riwayat kehadiran pelatihan akan tampil setelah sesi selesai atau kehadiran dicatat.</Text>}
        </> : null}
        {!!actionMessage && <Text accessibilityRole="alert" style={styles.actionMessage}>{actionMessage}</Text>}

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
  historyCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 14, marginBottom: 9 },
  attendanceStatus: { color: theme.color.forest, fontSize: 11, fontWeight: "800", marginTop: 8 },
  attendanceAbsent: { color: theme.color.danger },
  historyEmpty: { color: theme.color.muted, fontSize: 11, lineHeight: 17, padding: 12 },
  registration: { color: theme.color.primary, fontSize: 11, fontWeight: "800", marginTop: 8, lineHeight: 16 },
  registeredPill: { alignSelf: "flex-start", backgroundColor: theme.color.primarySoft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7, marginTop: 10 },
  registeredText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  cancelButton: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center", paddingHorizontal: 10, marginTop: 5 },
  cancelText: { color: theme.color.danger, fontSize: 10, fontWeight: "800" },
  cancelHint: { color: theme.color.muted, fontSize: 9, lineHeight: 13, marginTop: 2 },
  enrollButton: { minHeight: 42, borderRadius: 12, backgroundColor: theme.color.forest, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14, marginTop: 12 },
  enrollText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  disabled: { backgroundColor: "#93A69D" },
  pressed: { opacity: 0.82 },
  actionMessage: { color: theme.color.forest, backgroundColor: theme.color.primarySoft, padding: 12, borderRadius: 12, fontSize: 12, lineHeight: 18, marginTop: 10 }
});
