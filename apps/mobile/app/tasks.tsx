import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, SectionHeader } from "@/ui";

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
type FilterKey = "semua" | "aktif" | "terlambat" | "selesai";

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

const fieldLabel: Record<string, string> = {
  sekretariat: "Sekretariat",
  keuangan: "Keuangan",
  usaha: "Usaha",
  pertanian: "Pertanian",
  pelatihan: "Pelatihan",
  organisasi: "Organisasi",
  pengelola: "Pengelola"
};

function labelField(key: string): string {
  return fieldLabel[key] ?? key.replace(/[_-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

function formatDate(value: string | null): string {
  if (!value) return "Belum ditetapkan";
  const d = new Date(value + "T00:00:00");
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function statusTone(task: Task): "neutral" | "success" | "warning" | "danger" | "info" {
  if (task.isOverdue) return "danger";
  if (task.status === "selesai") return "success";
  if (task.status === "proses") return "info";
  if (task.status === "dibatalkan") return "neutral";
  return "warning";
}

function statusText(task: Task): string {
  if (task.isOverdue && task.status !== "selesai" && task.status !== "dibatalkan") return "Terlambat";
  return statusLabel[task.status];
}

export default function TasksScreen() {
  const { status, refresh } = useAuth();
  const params = useLocalSearchParams<{ field?: string; taskId?: string; filter?: string }>();
  const deepLinkedTaskId = typeof params.taskId === "string" ? params.taskId : null;
  const openedTaskRef = useRef<string | null>(null);
  const initialFilter = ((): FilterKey => {
    const raw = typeof params.filter === "string" ? params.filter : "";
    return raw === "aktif" || raw === "terlambat" || raw === "selesai" ? raw : "semua";
  })();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [fieldFilter, setFieldFilter] = useState<string | null>(
    typeof params.field === "string" && params.field.trim() ? params.field.trim().toLowerCase() : null
  );
  const [selected, setSelected] = useState<Task | null>(null);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await mobileApi<Payload>("/api/mobile/tasks");
      setData(next);
      setSelected((prev) => (prev ? next.tasks.find((t) => t.id === prev.id) ?? prev : prev));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  async function updateTaskStatus(task: Task, nextStatus: "proses" | "selesai") {
    setSavingTaskId(task.id);
    setActionMessage(null);
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      setActionMessage({ kind: "ok", text: result.pesan || "Status tugas diperbarui." });
      await load();
    } catch (cause) {
      setActionMessage({
        kind: "error",
        text: cause instanceof Error ? cause.message : "Status tugas belum dapat diperbarui."
      });
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingTaskId(null);
    }
  }

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!deepLinkedTaskId || !data || openedTaskRef.current === deepLinkedTaskId) return;
    const match = data.tasks.find((t) => t.id === deepLinkedTaskId);
    if (match) {
      openedTaskRef.current = deepLinkedTaskId;
      setFieldFilter(null);
      setFilter("semua");
      setSelected(match);
      setActionMessage(null);
    } else {
      // Mark as attempted so we don't keep retrying; the list is still visible.
      openedTaskRef.current = deepLinkedTaskId;
    }
  }, [data, deepLinkedTaskId]);

  const scopedTasks = useMemo(() => {
    const tasks = data?.tasks ?? [];
    if (!fieldFilter) return tasks;
    return tasks.filter((t) => t.fieldKey.toLowerCase() === fieldFilter);
  }, [data, fieldFilter]);

  const counts = useMemo(() => {
    return {
      semua: scopedTasks.length,
      aktif: scopedTasks.filter((t) => t.status !== "selesai" && t.status !== "dibatalkan").length,
      terlambat: scopedTasks.filter((t) => t.isOverdue).length,
      selesai: scopedTasks.filter((t) => t.status === "selesai").length
    };
  }, [scopedTasks]);

  const filtered = useMemo(() => {
    return scopedTasks.filter((t) => {
      if (filter === "aktif") return t.status !== "selesai" && t.status !== "dibatalkan";
      if (filter === "terlambat") return t.isOverdue;
      if (filter === "selesai") return t.status === "selesai";
      return true;
    });
  }, [scopedTasks, filter]);

  if (status === "signed-out") return <Redirect href="/login" />;

  const unavailable = data?.availability.tasks === false;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <PageHeader
          eyebrow="PUSAT PEKERJAAN"
          title="Tugas saya"
          subtitle={
            fieldFilter
              ? `Tugas bidang ${labelField(fieldFilter)} yang ditugaskan kepada akun Anda.`
              : "Tugas yang ditugaskan kepada akun Anda. Data dimuat langsung dari server Srikandi Buana."
          }
          onBack={() => router.back()}
        />

        {fieldFilter ? (
          <View style={styles.fieldBanner}>
            <View style={styles.fieldBannerCopy}>
              <Text style={styles.fieldBannerLabel}>FILTER BIDANG</Text>
              <Text style={styles.fieldBannerValue}>{labelField(fieldFilter)}</Text>
            </View>
            <Pressable
              onPress={() => setFieldFilter(null)}
              accessibilityRole="button"
              accessibilityLabel="Hapus filter bidang"
              style={({ pressed }) => [styles.fieldBannerClear, pressed && styles.pressed]}
            >
              <Text style={styles.fieldBannerClearText}>Tampilkan semua</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.summaryRow}>
          <SummaryCard label="Aktif" value={data ? counts.aktif : "—"} active={filter === "aktif"} onPress={() => setFilter("aktif")} />
          <SummaryCard label="Terlambat" value={data ? counts.terlambat : "—"} tone={counts.terlambat > 0 ? "danger" : "default"} active={filter === "terlambat"} onPress={() => setFilter("terlambat")} />
          <SummaryCard label="Selesai" value={data ? counts.selesai : "—"} active={filter === "selesai"} onPress={() => setFilter("selesai")} />
        </View>

        <SectionHeader title="Daftar tugas" subtitle="Ketuk tugas untuk melihat detail." />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(["semua", "aktif", "terlambat", "selesai"] as FilterKey[]).map((key) => (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === key }}
              style={({ pressed }) => [styles.filterChip, filter === key && styles.filterChipActive, pressed && styles.pressed]}
            >
              <Text style={[styles.filterChipText, filter === key && styles.filterChipTextActive]}>
                {key[0].toUpperCase() + key.slice(1)}
              </Text>
              <View style={[styles.filterCount, filter === key && styles.filterCountActive]}>
                <Text style={[styles.filterCountText, filter === key && styles.filterCountTextActive]}>{data ? counts[key] : "—"}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {loading && !data ? (
          <LoadingState label="Memuat tugas..." />
        ) : unavailable ? (
          <EmptyState
            icon="task"
            title="Data tugas belum tersedia"
            body="Server belum dapat memuat tugas saat ini. Coba lagi beberapa saat lagi."
            actionLabel="Muat ulang"
            onAction={() => void load()}
          />
        ) : filtered.length > 0 ? (
          <View style={styles.list}>
            {filtered.map((task) => (
              <Pressable
                key={task.id}
                style={({ pressed }) => [styles.taskCard, task.isOverdue && styles.taskCardOverdue, pressed && styles.pressed]}
                onPress={() => { setSelected(task); setActionMessage(null); }}
                accessibilityRole="button"
                accessibilityLabel={`Buka detail tugas ${task.title}`}
              >
                <View style={styles.taskTop}>
                  <View style={styles.taskRefRow}>
                    <Text style={styles.taskRef}>{task.referenceNo}</Text>
                    <Text style={styles.taskField}>{labelField(task.fieldKey)}</Text>
                  </View>
                  <BadgePill label={statusText(task)} tone={statusTone(task)} />
                </View>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <View style={styles.taskMetaRow}>
                  <MetaChip icon="clock" text={formatDate(task.dueDate)} danger={task.isOverdue} />
                  <MetaChip icon="info" text={`Prioritas ${priorityLabel[task.priority]}`} />
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <EmptyState
            icon="task"
            title={
              scopedTasks.length > 0
                ? "Tidak ada tugas untuk filter ini"
                : fieldFilter
                  ? `Belum ada tugas ${labelField(fieldFilter)}`
                  : "Belum ada tugas"
            }
            body={
              scopedTasks.length > 0
                ? "Coba pilih filter status lain untuk melihat tugas dengan status berbeda."
                : fieldFilter
                  ? "Tidak ada tugas pada bidang ini untuk akun Anda. Anda bisa melihat semua bidang."
                  : "Tugas yang ditugaskan kepada akun ini akan muncul di sini."
            }
            actionLabel={scopedTasks.length > 0 ? "Lihat semua status" : fieldFilter ? "Lihat semua bidang" : undefined}
            onAction={
              scopedTasks.length > 0
                ? () => setFilter("semua")
                : fieldFilter
                  ? () => setFieldFilter(null)
                  : undefined
            }
          />
        )}

        {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}

        <SectionHeader title="Persetujuan & permintaan" subtitle="Alur persetujuan organisasi akan tampil di sini." />
        <Card style={styles.approvalCard}>
          <View style={styles.approvalRow}>
            <IconBadge name="shield" background={theme.color.surfaceSoft} color={theme.color.muted} />
            <View style={styles.approvalCopy}>
              <Text style={styles.approvalTitle}>Belum terhubung ke sumber persetujuan</Text>
              <Text style={styles.approvalBody}>
                Endpoint mobile untuk persetujuan/permintaan workflow belum tersedia. Saat sudah terhubung, item yang menunggu keputusan Anda akan muncul di bagian ini tanpa data palsu.
              </Text>
            </View>
          </View>
        </Card>

        <Card style={styles.footerCard} tone="soft">
          <Text style={styles.footerTitle}>Catatan</Text>
          <Text style={styles.footerBody}>
            Anda dapat memperbarui status tugas yang ditugaskan kepada akun Anda (mulai dikerjakan / tandai selesai). Aksi lanjutan seperti komentar, lampiran, dan persetujuan workflow akan ditambahkan saat endpoint mobile tersedia.
          </Text>
        </Card>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => { setSelected(null); setActionMessage(null); }}>
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalDismiss} onPress={() => { setSelected(null); setActionMessage(null); }} accessibilityLabel="Tutup detail" />
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>DETAIL TUGAS</Text>
            <Text style={styles.modalTitle}>{selected?.title ?? ""}</Text>
            {selected ? <View style={styles.modalBadgeRow}><BadgePill label={statusText(selected)} tone={statusTone(selected)} /></View> : null}

            <View style={styles.modalRows}>
              <DetailRow label="Referensi" value={selected?.referenceNo ?? "-"} />
              <DetailRow label="Bidang" value={selected ? labelField(selected.fieldKey) : "-"} />
              <DetailRow label="Prioritas" value={selected ? priorityLabel[selected.priority] : "-"} />
              <DetailRow label="Tenggat" value={selected ? formatDate(selected.dueDate) : "-"} danger={selected?.isOverdue} />
              <DetailRow label="Status" value={selected ? statusLabel[selected.status] : "-"} />
            </View>

            {actionMessage ? (
              <View style={[styles.actionMessage, actionMessage.kind === "ok" ? styles.actionMessageOk : styles.actionMessageErr]}>
                <Text style={[styles.actionMessageText, actionMessage.kind === "ok" ? styles.actionMessageTextOk : styles.actionMessageTextErr]}>{actionMessage.text}</Text>
              </View>
            ) : null}

            {selected && (selected.status === "belum" || selected.status === "proses") ? (
              <Pressable
                disabled={savingTaskId === selected.id}
                onPress={() => void updateTaskStatus(selected, selected.status === "belum" ? "proses" : "selesai")}
                accessibilityRole="button"
                accessibilityLabel={selected.status === "belum" ? "Mulai kerjakan tugas" : "Tandai tugas selesai"}
                style={({ pressed }) => [
                  styles.primaryActionWrap,
                  (pressed || savingTaskId === selected.id) && styles.pressed,
                  savingTaskId === selected.id && styles.actionDisabled
                ]}
              >
                <LinearGradient
                  colors={selected.status === "belum" ? ["#0B8C66", "#066145"] : ["#0E7A5A", "#044E38"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryAction}
                >
                  {savingTaskId === selected.id ? (
                    <Text style={styles.primaryActionText}>Menyimpan...</Text>
                  ) : (
                    <Text style={styles.primaryActionText}>
                      {selected.status === "belum" ? "Mulai kerjakan" : "Tandai selesai"}
                    </Text>
                  )}
                </LinearGradient>
              </Pressable>
            ) : null}

            <View style={styles.modalNoteBox}>
              <IconBadge name="info" size={16} badgeSize={30} background={theme.color.infoBg} color={theme.color.info} />
              <Text style={styles.modalNote}>
                {selected && (selected.status === "belum" || selected.status === "proses")
                  ? "Anda dapat memperbarui status tugas milik Anda. Komentar, lampiran, dan persetujuan workflow menyusul."
                  : "Komentar, lampiran, dan persetujuan workflow menyusul saat endpoint mobile tersedia."}
              </Text>
            </View>

            <Pressable style={({ pressed }) => [styles.modalClose, pressed && styles.pressed]} onPress={() => { setSelected(null); setActionMessage(null); }} accessibilityRole="button">
              <Text style={styles.modalCloseText}>Tutup</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SummaryCard({
  label,
  value,
  tone = "default",
  active,
  onPress
}: {
  label: string;
  value: number | string;
  tone?: "default" | "danger";
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.summaryCard, active && styles.summaryCardActive, pressed && styles.pressed]}
    >
      <Text style={[styles.summaryValue, tone === "danger" && styles.dangerValue, active && styles.summaryValueActive]}>{value}</Text>
      <Text style={[styles.summaryLabel, active && styles.summaryLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function MetaChip({ icon, text, danger = false }: { icon: "clock" | "info"; text: string; danger?: boolean }) {
  return (
    <View style={styles.metaChip}>
      <AppIcon name={icon} size={13} color={danger ? theme.color.danger : theme.color.muted} style={styles.metaChipIcon} />
      <Text style={[styles.metaChipText, danger && styles.dangerText]}>{text}</Text>
    </View>
  );
}

function DetailRow({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, danger && styles.dangerText]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28 },
  summaryRow: { flexDirection: "row", gap: 10, marginBottom: 6 },
  fieldBanner: {
    marginTop: 10,
    marginBottom: 8,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.primarySoft,
    borderWidth: 1,
    borderColor: "#CFE3D9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  fieldBannerCopy: { flex: 1 },
  fieldBannerLabel: { color: theme.color.forest, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  fieldBannerValue: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 4 },
  fieldBannerClear: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  fieldBannerClearText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  summaryCard: {
    flex: 1,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.md,
    padding: 14,
    minHeight: 82
  },
  summaryCardActive: { borderColor: theme.color.primary, backgroundColor: theme.color.primarySoft },
  summaryValue: { color: theme.color.forest, fontSize: 26, fontWeight: "900" },
  summaryValueActive: { color: theme.color.forestDeep },
  dangerValue: { color: theme.color.danger },
  summaryLabel: { color: theme.color.muted, fontSize: 11, marginTop: 6, fontWeight: "600" },
  summaryLabelActive: { color: theme.color.forest },
  filterRow: { gap: 8, paddingBottom: 4, marginBottom: 12 },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  filterChipActive: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  filterChipText: { color: theme.color.inkSoft, fontSize: 12, fontWeight: "700" },
  filterChipTextActive: { color: "#FFFFFF" },
  filterCount: { minWidth: 22, paddingHorizontal: 6, height: 22, borderRadius: 11, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center" },
  filterCountActive: { backgroundColor: "rgba(255,255,255,0.18)" },
  filterCountText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  filterCountTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  taskCard: {
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.lg,
    padding: 16
  },
  taskCardOverdue: { borderColor: "#EBCFCB", backgroundColor: "#FFFBFA" },
  taskTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  taskRefRow: { flex: 1, paddingTop: 2 },
  taskRef: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  taskField: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  taskTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginTop: 10, lineHeight: 22 },
  taskMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 12 },
  metaChip: { flexDirection: "row", alignItems: "center", minHeight: 20 },
  metaChipIcon: { marginRight: 2 },
  metaChipText: { color: theme.color.muted, fontSize: 11, lineHeight: 16 },
  dangerText: { color: theme.color.danger, fontWeight: "700" },
  approvalCard: { padding: 14 },
  approvalRow: { flexDirection: "row", alignItems: "flex-start" },
  approvalCopy: { flex: 1, marginLeft: 12 },
  approvalTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  approvalBody: { color: theme.color.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  footerCard: { marginTop: 18 },
  footerTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  footerBody: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 6 },
  pressed: { opacity: 0.84 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(16, 35, 28, 0.34)", justifyContent: "flex-end" },
  modalDismiss: { flex: 1 },
  modalCard: {
    backgroundColor: theme.color.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: theme.color.border
  },
  modalHandle: { alignSelf: "center", width: 42, height: 4, borderRadius: 2, backgroundColor: "#D7E4DE", marginBottom: 16 },
  modalEyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.6 },
  modalTitle: { color: theme.color.ink, fontSize: 24, lineHeight: 30, fontWeight: "800", marginTop: 8 },
  modalBadgeRow: { marginTop: 12, marginBottom: 4 },
  modalRows: { marginTop: 8 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  detailLabel: { color: theme.color.muted, fontSize: 12, lineHeight: 18 },
  detailValue: { color: theme.color.ink, fontSize: 12, lineHeight: 18, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  modalNoteBox: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 16, padding: 14, backgroundColor: theme.color.infoBg, borderRadius: theme.radius.md },
  modalNote: { flex: 1, color: theme.color.inkSoft, fontSize: 12, lineHeight: 18 },
  primaryActionWrap: { marginTop: 18, borderRadius: 14, overflow: "hidden" },
  primaryAction: { minHeight: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primaryActionDone: { backgroundColor: theme.color.forestDeep },
  primaryActionText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  actionDisabled: { opacity: 0.6 },
  actionMessage: { marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1 },
  actionMessageOk: { backgroundColor: "#EDF8F2", borderColor: "#CFE6D8" },
  actionMessageErr: { backgroundColor: "#FFF6F5", borderColor: "#F0D8D5" },
  actionMessageText: { fontSize: 12, lineHeight: 18, fontWeight: "600" },
  actionMessageTextOk: { color: theme.color.forest },
  actionMessageTextErr: { color: theme.color.danger },
  modalClose: { marginTop: 10, minHeight: 50, borderRadius: 14, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  modalCloseText: { color: theme.color.forest, fontSize: 14, fontWeight: "800" }
});
