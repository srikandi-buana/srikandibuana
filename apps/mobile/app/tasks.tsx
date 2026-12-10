import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type Task = {
  id: string;
  referenceNo: string;
  title: string;
  fieldKey: string;
  dueDate: string | null;
  priority: "tinggi" | "sedang" | "rendah";
  status: "belum" | "proses" | "selesai" | "dibatalkan";
  isOverdue: boolean;
};
type Payload = {
  ok: true;
  tasks: Task[];
  summary: { total: number; aktif: number; terlambat: number; selesai: number };
  availability: { tasks: boolean };
};

const statusLabel: Record<Task["status"], string> = {
  belum: "Belum dikerjakan",
  proses: "Dalam proses",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan"
};

const priorityLabel: Record<Task["priority"], string> = {
  tinggi: "Tinggi",
  sedang: "Sedang",
  rendah: "Rendah"
};

export default function TasksScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"semua" | "aktif" | "terlambat" | "selesai">("semua");
  const [selected, setSelected] = useState<Task | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await mobileApi<Payload>("/api/mobile/tasks"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  const filtered = (data?.tasks ?? []).filter((t) => {
    if (filter === "aktif") return t.status !== "selesai" && t.status !== "dibatalkan";
    if (filter === "terlambat") return t.isOverdue;
    if (filter === "selesai") return t.status === "selesai";
    return true;
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <Text style={styles.eyebrow}>PUSAT PEKERJAAN</Text>
        <Text style={styles.title}>Tugas saya</Text>
        <Text style={styles.subtitle}>Daftar tugas yang ditugaskan kepada akun Anda. Data dimuat dari server V9.</Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}><Text style={styles.summaryValue}>{data?.summary.aktif ?? "—"}</Text><Text style={styles.summaryLabel}>Aktif</Text></View>
          <View style={styles.summaryCard}><Text style={[styles.summaryValue, (data?.summary.terlambat ?? 0) > 0 && styles.dangerValue]}>{data?.summary.terlambat ?? "—"}</Text><Text style={styles.summaryLabel}>Terlambat</Text></View>
          <View style={styles.summaryCard}><Text style={styles.summaryValue}>{data?.summary.selesai ?? "—"}</Text><Text style={styles.summaryLabel}>Selesai</Text></View>
        </View>

        <View style={styles.filterRow}>
          {(["semua", "aktif", "terlambat", "selesai"] as const).map((key) => (
            <Pressable key={key} onPress={() => setFilter(key)} style={[styles.filterChip, filter === key && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, filter === key && styles.filterChipTextActive]}>{key[0].toUpperCase() + key.slice(1)}</Text>
            </Pressable>
          ))}
        </View>

        {loading && !data ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.muted}>Memuat tugas...</Text></View>
        ) : filtered.length ? (
          <View style={styles.list}>
            {filtered.map((task) => (
              <Pressable key={task.id} style={({ pressed }) => [styles.task, pressed && styles.pressed]} onPress={() => setSelected(task)} accessibilityRole="button">
                <View style={styles.taskTop}>
                  <Text style={styles.taskRef}>{task.referenceNo}</Text>
                  <Text style={[styles.status, task.isOverdue && styles.overdue]}>{task.isOverdue ? "Terlambat" : statusLabel[task.status]}</Text>
                </View>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <Text style={styles.taskMeta}>{task.fieldKey} · Prioritas {priorityLabel[task.priority]}{task.dueDate ? " · Tenggat " + task.dueDate : ""}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{data?.availability.tasks === false ? "Data tugas belum tersedia" : (data?.tasks.length ? "Tidak ada tugas untuk filter ini" : "Belum ada tugas")}</Text>
            <Text style={styles.muted}>{data?.tasks.length ? "Coba pilih filter lain." : "Tugas yang ditugaskan kepada akun ini akan tampil di sini."}</Text>
          </View>
        )}

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}

        <Text style={styles.footerNote}>Tampilan ini read-only. Perubahan status/komentar tugas akan ditambahkan saat endpoint workflow mobile tersedia.</Text>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>DETAIL TUGAS</Text>
            <Text style={styles.modalTitle}>{selected?.title ?? ""}</Text>
            <Meta label="Referensi" value={selected?.referenceNo ?? "-"} />
            <Meta label="Status" value={selected ? (selected.isOverdue ? "Terlambat" : statusLabel[selected.status]) : "-"} danger={selected?.isOverdue} />
            <Meta label="Bidang" value={selected?.fieldKey ?? "-"} />
            <Meta label="Prioritas" value={selected ? priorityLabel[selected.priority] : "-"} />
            <Meta label="Tenggat" value={selected?.dueDate ?? "Belum ditetapkan"} />
            <Text style={styles.modalNote}>Aksi workflow (ubah status, komentar, lampiran, persetujuan) menyusul saat endpoint mobile tersedia.</Text>
            <Pressable style={styles.modalClose} onPress={() => setSelected(null)} accessibilityRole="button"><Text style={styles.modalCloseText}>Tutup</Text></Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Meta({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.modalMetaRow}>
      <Text style={styles.modalMetaLabel}>{label}</Text>
      <Text style={[styles.modalMetaValue, danger && styles.overdue]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 20, paddingTop: 14, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 30, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  summaryRow: { flexDirection: "row", gap: 10, marginTop: 20, marginBottom: 16 },
  summaryCard: { flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14, minHeight: 78 },
  summaryValue: { color: theme.color.forest, fontSize: 24, fontWeight: "900" },
  dangerValue: { color: theme.color.danger },
  summaryLabel: { color: theme.color.muted, fontSize: 10, marginTop: 6 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  filterChipActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterChipText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  filterChipTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  task: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14 },
  pressed: { opacity: 0.84 },
  taskTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  taskRef: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  status: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" },
  overdue: { color: theme.color.danger },
  taskTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 8, lineHeight: 19 },
  taskMeta: { color: theme.color.muted, fontSize: 10, marginTop: 6, lineHeight: 15 },
  loading: { padding: 28, alignItems: "center", gap: 10 },
  muted: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center" },
  empty: { padding: 20, borderRadius: 16, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, alignItems: "center" },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginBottom: 6, textAlign: "center" },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 16 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 8 },
  footerNote: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 20 },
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
