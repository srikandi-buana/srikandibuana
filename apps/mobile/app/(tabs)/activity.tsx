import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";

type Task = {
  id: string; referenceNo: string; title: string; fieldKey: string; dueDate: string | null;
  priority: "tinggi" | "sedang" | "rendah"; status: "belum" | "proses" | "selesai" | "dibatalkan"; isOverdue: boolean;
};
type Home = { ok: true; tasks: Task[]; trainings: Array<{ id: string; title: string; date: string; registrationStatus: string | null }>; availability: { tasks: boolean; trainings: boolean } };
type Unread = { ok: true; pesan: number; permintaan: number; total: number };

const statusLabel: Record<Task["status"], string> = {
  belum: "Belum dikerjakan",
  proses: "Dalam proses",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan"
};

export default function ActivityScreen() {
  const { status, refresh } = useAuth();
  const [home, setHome] = useState<Home | null>(null);
  const [unread, setUnread] = useState<Unread | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskFilter, setTaskFilter] = useState<"semua" | "aktif" | "terlambat" | "selesai">("semua");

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

  const openTasks = (home?.tasks ?? []).filter((t) => t.status !== "selesai" && t.status !== "dibatalkan");
  const filteredTasks = (home?.tasks ?? []).filter((t) => {
    if (taskFilter === "aktif") return t.status !== "selesai" && t.status !== "dibatalkan";
    if (taskFilter === "terlambat") return t.isOverdue;
    if (taskFilter === "selesai") return t.status === "selesai";
    return true;
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && !!home} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <Text style={styles.eyebrow}>PUSAT AKTIVITAS</Text>
        <Text style={styles.title}>Aktivitas</Text>
        <Text style={styles.subtitle}>Pantau pesan, tugas, dan tindak lanjut Anda di satu tempat.</Text>

        <View style={styles.summaryRow}>
          <Pressable style={({ pressed }) => [styles.summaryCard, pressed && styles.pressed]} onPress={() => router.push("/messages")} accessibilityRole="button">
            <Text style={styles.summaryValue}>{unread?.pesan ?? "—"}</Text>
            <Text style={styles.summaryLabel}>Pesan baru</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.summaryCard, pressed && styles.pressed]} onPress={() => router.push("/messages")} accessibilityRole="button">
            <Text style={styles.summaryValue}>{unread?.permintaan ?? "—"}</Text>
            <Text style={styles.summaryLabel}>Permintaan</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.summaryCard, pressed && styles.pressed]} onPress={() => router.push("/tasks")} accessibilityRole="button">
            <Text style={styles.summaryValue}>{openTasks.length}</Text>
            <Text style={styles.summaryLabel}>Tugas aktif</Text>
          </Pressable>
        </View>

        <Pressable onPress={() => router.push("/messages")} style={({ pressed }) => [styles.messageCard, pressed && styles.pressed]} accessibilityRole="button">
          <IconBadge name="message" color="#FFFFFF" background="#FFFFFF22" />
          <View style={styles.messageCopy}>
            <Text style={styles.messageTitle}>Kotak pesan</Text>
            <Text style={styles.messageDescription}>
              {(unread?.total ?? 0) > 0 ? `${unread?.total} pembaruan belum dibaca` : "Buka percakapan dan permintaan pesan"}
            </Text>
          </View>
          <AppIcon name="chevron" color="#D8E9E2" />
        </Pressable>

        <View style={styles.sectionRow}>
          <View>
            <Text style={styles.sectionTitle}>Tugas saya</Text>
            <Text style={styles.sectionSub}>Tindak lanjut yang ditugaskan kepada Anda.</Text>
          </View>
          <Pressable onPress={() => router.push("/tasks")} accessibilityRole="button">
            <Text style={styles.sectionLink}>Lihat semua</Text>
          </Pressable>
        </View>
        <View style={styles.filterRow}>
          {(["semua", "aktif", "terlambat", "selesai"] as const).map((key) => (
            <Pressable key={key} onPress={() => setTaskFilter(key)} style={[styles.filterChip, taskFilter === key && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, taskFilter === key && styles.filterChipTextActive]}>{key[0].toUpperCase() + key.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
        {loading && !home ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View>
        ) : filteredTasks.length ? (
          <View style={styles.list}>
            {filteredTasks.map((task) => (
              <Pressable key={task.id} style={({ pressed }) => [styles.task, pressed && styles.pressed]} onPress={() => setSelectedTask(task)} accessibilityRole="button">
                <View style={styles.taskTop}>
                  <Text style={styles.taskRef}>{task.referenceNo}</Text>
                  <Text style={[styles.status, task.isOverdue && styles.overdue]}>
                    {task.isOverdue ? "Terlambat" : statusLabel[task.status]}
                  </Text>
                </View>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <Text style={styles.taskMeta}>{task.fieldKey}{task.dueDate ? " · Tenggat " + task.dueDate : ""}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{home?.availability.tasks === false ? "Data tugas belum tersedia" : (home?.tasks.length ? "Tidak ada tugas untuk filter ini" : "Belum ada tugas")}</Text>
            <Text style={styles.muted}>{home?.tasks.length ? "Coba pilih filter lain." : "Tugas yang ditugaskan kepada akun ini akan tampil di sini."}</Text>
          </View>
        )}

        <View style={styles.sectionRow}>
          <View>
            <Text style={styles.sectionTitle}>Pelatihan mendatang</Text>
            <Text style={styles.sectionSub}>Program yang relevan untuk Anda.</Text>
          </View>
          <Text style={styles.sectionNote}>{home?.trainings.length ?? 0}</Text>
        </View>
        {home?.trainings.length ? home.trainings.slice(0, 4).map((item) => (
          <View key={item.id} style={styles.training}>
            <Text style={styles.trainingTitle}>{item.title}</Text>
            <Text style={styles.taskMeta}>{item.date}{item.registrationStatus ? " · " + item.registrationStatus : ""}</Text>
          </View>
        )) : (
          <View style={styles.empty}><Text style={styles.muted}>{home?.availability.trainings === false ? "Data pelatihan belum tersedia." : "Belum ada pelatihan mendatang."}</Text></View>
        )}

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Cakupan pusat aktivitas</Text>
          <Text style={styles.infoBody}>Saat ini menampilkan pesan, tugas, dan pelatihan yang sudah terhubung. Persetujuan, revisi, dan riwayat pekerjaan lintas modul akan ditambahkan saat endpoint workflow mobile tersedia.</Text>
        </View>

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}
      </ScrollView>

      <Modal visible={!!selectedTask} transparent animationType="fade" onRequestClose={() => setSelectedTask(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>DETAIL TUGAS</Text>
            <Text style={styles.modalTitle}>{selectedTask?.title ?? ""}</Text>
            <View style={styles.modalMetaRow}><Text style={styles.modalMetaLabel}>Referensi</Text><Text style={styles.modalMetaValue}>{selectedTask?.referenceNo ?? "-"}</Text></View>
            <View style={styles.modalMetaRow}><Text style={styles.modalMetaLabel}>Status</Text><Text style={[styles.modalMetaValue, selectedTask?.isOverdue && styles.overdue]}>{selectedTask ? (selectedTask.isOverdue ? "Terlambat" : statusLabel[selectedTask.status]) : "-"}</Text></View>
            <View style={styles.modalMetaRow}><Text style={styles.modalMetaLabel}>Bidang</Text><Text style={styles.modalMetaValue}>{selectedTask?.fieldKey ?? "-"}</Text></View>
            <View style={styles.modalMetaRow}><Text style={styles.modalMetaLabel}>Tenggat</Text><Text style={styles.modalMetaValue}>{selectedTask?.dueDate ?? "Belum ditetapkan"}</Text></View>
            <View style={styles.modalMetaRow}><Text style={styles.modalMetaLabel}>Prioritas</Text><Text style={styles.modalMetaValue}>{selectedTask?.priority ?? "-"}</Text></View>
            <Text style={styles.modalNote}>Tindakan lanjutan tugas (ubah status/komentar/lampiran) akan tersedia saat endpoint workflow mobile diaktifkan.</Text>
            <Pressable style={styles.modalClose} onPress={() => setSelectedTask(null)} accessibilityRole="button"><Text style={styles.modalCloseText}>Tutup</Text></Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 20, paddingTop: 14, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 30, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  summaryRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  summaryCard: { flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14, minHeight: 82 },
  summaryValue: { color: theme.color.forest, fontSize: 24, fontWeight: "900" },
  summaryLabel: { color: theme.color.muted, fontSize: 10, marginTop: 6, lineHeight: 14 },
  messageCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.forestDeep, borderRadius: 18, padding: 15, marginTop: 14 },
  messageCopy: { flex: 1, marginLeft: 12, marginRight: 8 },
  messageTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  messageDescription: { color: "#D8E9E2", fontSize: 10, marginTop: 4, lineHeight: 15 },
  sectionRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginTop: 26, marginBottom: 12, gap: 12 },
  sectionTitle: { color: theme.color.ink, fontSize: 16, fontWeight: "800" },
  sectionSub: { color: theme.color.muted, fontSize: 10, marginTop: 4, lineHeight: 15 },
  sectionNote: { color: theme.color.primary, fontSize: 12, fontWeight: "800", paddingTop: 2 },
  sectionLink: { color: theme.color.primary, fontSize: 12, fontWeight: "800", paddingTop: 2 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  filterChipActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterChipText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  filterChipTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  task: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  taskTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  taskRef: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  status: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" },
  overdue: { color: theme.color.danger },
  taskTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 8, lineHeight: 19 },
  taskMeta: { color: theme.color.muted, fontSize: 10, marginTop: 6, lineHeight: 15 },
  empty: { padding: 18, borderRadius: 16, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginBottom: 6 },
  muted: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center" },
  training: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 13, marginBottom: 8 },
  trainingTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  loading: { padding: 25, alignItems: "center" },
  infoBox: { marginTop: 20, padding: 15, borderRadius: 16, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  infoTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  infoBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 6 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 16 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 8 },
  pressed: { opacity: 0.84 },
  modalBackdrop: { flex: 1, backgroundColor: "#00000066", justifyContent: "flex-end" },
  modalCard: { backgroundColor: theme.color.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28 },
  modalEyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.5 },
  modalTitle: { color: theme.color.ink, fontSize: 20, fontWeight: "800", marginTop: 8, marginBottom: 14 },
  modalMetaRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  modalMetaLabel: { color: theme.color.muted, fontSize: 12 },
  modalMetaValue: { color: theme.color.ink, fontSize: 12, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  modalNote: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 14 },
  modalClose: { marginTop: 16, minHeight: 48, borderRadius: 14, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  modalCloseText: { color: theme.color.forest, fontSize: 13, fontWeight: "800" }
});
