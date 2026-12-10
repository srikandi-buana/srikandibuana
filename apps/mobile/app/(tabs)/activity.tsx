import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type Task = {
  id: string; referenceNo: string; title: string; fieldKey: string; dueDate: string | null;
  priority: "tinggi" | "sedang" | "rendah"; status: "belum" | "proses" | "selesai" | "dibatalkan"; isOverdue: boolean;
};
type Home = { ok: true; tasks: Task[]; trainings: Array<{ id: string; title: string; date: string; registrationStatus: string | null }>; availability: { tasks: boolean; trainings: boolean } };
type Unread = { ok: true; pesan: number; permintaan: number; total: number };

export default function ActivityScreen() {
  const { status, refresh } = useAuth();
  const [home, setHome] = useState<Home | null>(null);
  const [unread, setUnread] = useState<Unread | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [h, u] = await Promise.all([
        mobileApi<Home>("/api/mobile/home"),
        mobileApi<Unread>("/api/pesan/unread")
      ]);
      setHome(h);
      setUnread(u);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Aktivitas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>PUSAT TINDAK LANJUT</Text>
        <Text style={styles.title}>Aktivitas</Text>
        <Text style={styles.subtitle}>Pesan masuk, tugas, dan kegiatan yang berkaitan dengan penugasan Anda.</Text>

        <Pressable onPress={() => router.push("/messages")} style={styles.messageCard} accessibilityRole="button">
          <View style={styles.messageIcon}><Text style={styles.messageGlyph}>✉</Text></View>
          <View style={styles.messageCopy}>
            <Text style={styles.messageTitle}>Pesan belum dibaca</Text>
            <Text style={styles.messageDescription}>Percakapan dan permintaan pesan</Text>
          </View>
          <View style={styles.count}><Text style={styles.countText}>{unread?.total ?? "—"}</Text></View>
        </Pressable>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Tugas saya</Text>
          <Text style={styles.sectionNote}>{home?.tasks.length ?? 0} tugas</Text>
        </View>
        {loading && !home ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View>
        ) : home?.tasks.length ? (
          <View style={styles.list}>
            {home.tasks.map((task) => (
              <View key={task.id} style={styles.task}>
                <View style={styles.taskTop}>
                  <Text style={styles.taskRef}>{task.referenceNo}</Text>
                  <Text style={[styles.status, task.isOverdue && styles.overdue]}>
                    {task.isOverdue ? "Terlambat" : task.status === "belum" ? "Belum dikerjakan" : task.status === "proses" ? "Dalam proses" : task.status === "selesai" ? "Selesai" : "Dibatalkan"}
                  </Text>
                </View>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <Text style={styles.taskMeta}>{task.fieldKey}{task.dueDate ? " · Tenggat " + task.dueDate : ""}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.empty}><Text style={styles.emptyTitle}>{home?.availability.tasks === false ? "Data tugas belum tersedia" : "Belum ada tugas"}</Text><Text style={styles.muted}>Tugas yang ditugaskan kepada akun ini akan tampil di sini.</Text></View>
        )}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Pelatihan mendatang</Text>
          <Text style={styles.sectionNote}>{home?.trainings.length ?? 0} program</Text>
        </View>
        {home?.trainings.length ? home.trainings.slice(0, 4).map((item) => (
          <View key={item.id} style={styles.training}>
            <Text style={styles.trainingTitle}>{item.title}</Text>
            <Text style={styles.taskMeta}>{item.date}{item.registrationStatus ? " · " + item.registrationStatus : ""}</Text>
          </View>
        )) : (
          <View style={styles.empty}><Text style={styles.muted}>{home?.availability.trainings === false ? "Data pelatihan belum tersedia." : "Belum ada pelatihan mendatang."}</Text></View>
        )}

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
  messageCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.forestDeep, borderRadius: 17, padding: 15, marginTop: 21 },
  messageIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: "#FFFFFF22", alignItems: "center", justifyContent: "center" },
  messageGlyph: { color: "#FFFFFF", fontSize: 19 },
  messageCopy: { flex: 1, marginLeft: 11 },
  messageTitle: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  messageDescription: { color: "#D8E9E2", fontSize: 9, marginTop: 4 },
  count: { minWidth: 28, height: 28, borderRadius: 14, backgroundColor: theme.color.gold, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  countText: { color: theme.color.forestDeep, fontSize: 11, fontWeight: "900" },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800" },
  sectionNote: { color: theme.color.muted, fontSize: 9 },
  list: { gap: 9 },
  task: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 14 },
  taskTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  taskRef: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  status: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" },
  overdue: { color: theme.color.danger },
  taskTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginTop: 8 },
  taskMeta: { color: theme.color.muted, fontSize: 9, marginTop: 6 },
  empty: { padding: 17, borderRadius: 15, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginBottom: 6 },
  muted: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center" },
  training: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 13, marginBottom: 8 },
  trainingTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  loading: { padding: 25, alignItems: "center" },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 16 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 8 }
});
