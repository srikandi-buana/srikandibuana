import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, Redirect, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type UnreadPayload = { ok: true; pesan: number; permintaan: number; total: number };
type Task = { id: string; status: string; isOverdue: boolean; title: string; dueDate: string | null; referenceNo?: string; fieldKey?: string; priority?: string };
type HomePayload = { ok: true; tasks: Task[]; availability: { tasks?: boolean } };

function isOpenTask(task: Task): boolean {
  return task.status !== "selesai" && task.status !== "dibatalkan";
}

function dueSoon(task: Task): boolean {
  if (!task.dueDate || task.isOverdue || !isOpenTask(task)) return false;
  const due = new Date(task.dueDate + "T00:00:00");
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  return diffDays >= 0 && diffDays <= 2;
}

function formatDue(value: string | null): string {
  if (!value) return "Tanpa tenggat";
  const d = new Date(value + "T00:00:00");
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

export default function NotificationsScreen() {
  const { status, refresh } = useAuth();
  const [unread, setUnread] = useState<UnreadPayload | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskAvailable, setTaskAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [u, h] = await Promise.all([
        mobileApi<UnreadPayload>("/api/pesan/unread"),
        mobileApi<HomePayload>("/api/mobile/home").catch(() => null)
      ]);
      setUnread(u);
      if (h) {
        setTasks(h.tasks ?? []);
        setTaskAvailable(h.availability?.tasks !== false);
      } else {
        setTaskAvailable(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Notifikasi belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (status === "signed-out") return <Redirect href="/login" />;

  const pendingRequests = unread?.permintaan ?? 0;
  const unreadMessages = unread?.pesan ?? 0;
  const openTasks = useMemo(() => tasks.filter(isOpenTask), [tasks]);
  const overdueTasks = useMemo(() => openTasks.filter((t) => t.isOverdue), [openTasks]);
  const soonTasks = useMemo(() => openTasks.filter((t) => dueSoon(t)), [openTasks]);
  const otherActiveCount = Math.max(0, openTasks.length - overdueTasks.length - soonTasks.length);

  const hasAnything = pendingRequests > 0 || unreadMessages > 0 || openTasks.length > 0;

  return (
    <Screen refreshing={loading && !!unread} onRefresh={() => void load()}>
      <PageHeader
        eyebrow="PEMBARUAN"
        title="Notifikasi"
        subtitle="Pembaruan penting terkait pesan, permintaan, dan tugas Anda."
        onBack={() => router.back()}
      />

      <SectionHeader title="Perlu perhatian" subtitle="Ketuk item untuk membuka detailnya." />
      {loading && !unread ? (
        <LoadingState label="Memeriksa pembaruan..." />
      ) : hasAnything ? (
        <View style={styles.list}>
          {pendingRequests > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              onPress={() => router.push("/messages")}
              accessibilityRole="button"
              accessibilityLabel="Buka permintaan pesan"
            >
              <IconBadge name="message" background="#FFF6D8" color="#8A6500" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>Permintaan pesan</Text>
                <Text style={styles.itemBody}>{pendingRequests} permintaan menunggu keputusan Anda.</Text>
              </View>
              <View style={[styles.count, styles.countWarn]}><Text style={styles.countText}>{pendingRequests}</Text></View>
            </Pressable>
          ) : null}

          {unreadMessages > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              onPress={() => router.push("/messages")}
              accessibilityRole="button"
              accessibilityLabel="Buka pesan belum dibaca"
            >
              <IconBadge name="message" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>Pesan belum dibaca</Text>
                <Text style={styles.itemBody}>{unreadMessages} pesan belum dibaca di kotak masuk Anda.</Text>
              </View>
              <View style={styles.count}><Text style={styles.countText}>{unreadMessages}</Text></View>
            </Pressable>
          ) : null}

          {overdueTasks.length > 0 ? (
            <View style={styles.group}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupTitle}>Tugas terlambat</Text>
                <BadgePill label={`${overdueTasks.length}`} tone="danger" />
              </View>
              {overdueTasks.slice(0, 3).map((task) => (
                <Pressable
                  key={task.id}
                  style={({ pressed }) => [styles.taskRow, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: "/tasks", params: { taskId: task.id } } as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`Buka tugas ${task.title}`}
                >
                  <View style={styles.taskDotDanger} />
                  <View style={styles.itemCopy}>
                    <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
                    <Text style={styles.taskMeta}>Tenggat {formatDue(task.dueDate)}</Text>
                  </View>
                  <AppIcon name="chevron" color={theme.color.muted} size={18} />
                </Pressable>
              ))}
              {overdueTasks.length > 3 ? (
                <Pressable style={({ pressed }) => [styles.moreLink, pressed && styles.pressed]} onPress={() => router.push({ pathname: "/tasks", params: { filter: "terlambat" } } as never)}>
                  <Text style={styles.moreLinkText}>Lihat {overdueTasks.length - 3} tugas terlambat lainnya</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {soonTasks.length > 0 ? (
            <View style={styles.group}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupTitle}>Segera jatuh tempo</Text>
                <BadgePill label={`${soonTasks.length}`} tone="warning" />
              </View>
              {soonTasks.slice(0, 2).map((task) => (
                <Pressable
                  key={task.id}
                  style={({ pressed }) => [styles.taskRow, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: "/tasks", params: { taskId: task.id } } as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`Buka tugas ${task.title}`}
                >
                  <View style={styles.taskDotWarn} />
                  <View style={styles.itemCopy}>
                    <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
                    <Text style={styles.taskMeta}>Tenggat {formatDue(task.dueDate)}</Text>
                  </View>
                  <AppIcon name="chevron" color={theme.color.muted} size={18} />
                </Pressable>
              ))}
            </View>
          ) : null}

          {otherActiveCount > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              onPress={() => router.push("/tasks")}
              accessibilityRole="button"
              accessibilityLabel="Buka daftar tugas aktif"
            >
              <IconBadge name="task" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>Tugas aktif</Text>
                <Text style={styles.itemBody}>
                  {otherActiveCount} tugas aktif{(overdueTasks.length > 0 || soonTasks.length > 0) ? " lainnya" : ""} menunggu tindak lanjut.
                </Text>
              </View>
              <AppIcon name="chevron" color={theme.color.muted} size={18} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <EmptyState
          icon="bell"
          title="Belum ada pembaruan baru"
          body="Saat ada pesan, permintaan, atau tugas baru, pembaruan akan muncul di sini."
          actionLabel="Buka aktivitas"
          onAction={() => router.push("/(tabs)/activity")}
        />
      )}

      {!taskAvailable ? (
        <View style={{ marginTop: 12 }}>
          <ErrorNotice message="Data tugas belum dapat dimuat dari server." onRetry={() => void load()} />
        </View>
      ) : null}

      <SectionHeader title="Saluran notifikasi" subtitle="Status kanal pada fondasi mobile saat ini." />
      <Card style={styles.channelCard}>
        <ChannelRow label="Pembaruan pesan" value="Aktif (saat dibuka)" tone="success" />
        <ChannelRow label="Permintaan pesan" value="Aktif (saat dibuka)" tone="success" />
        <ChannelRow label="Ringkasan tugas" value="Aktif (saat dibuka)" tone="success" />
        <ChannelRow label="Push native Android" value="Siap (butuh migrasi/FCM/build)" tone="warning" />
        <ChannelRow label="Pusat notifikasi organisasi" value="Fondasi" tone="warning" last />
      </Card>

      {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}
    </Screen>
  );
}

function ChannelRow({ label, value, tone, last = false }: { label: string; value: string; tone: "success" | "warning"; last?: boolean }) {
  return (
    <View style={[styles.channelRow, last && styles.channelLast]}>
      <Text style={styles.channelLabel}>{label}</Text>
      <Text style={[styles.channelValue, tone === "success" ? styles.channelSuccess : styles.channelWarning]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  item: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    padding: 14
  },
  pressed: { opacity: 0.84 },
  itemCopy: { flex: 1, marginLeft: 12, marginRight: 10 },
  itemTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  count: { minWidth: 28, height: 28, borderRadius: 14, backgroundColor: theme.color.gold, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  countWarn: { backgroundColor: "#F6DDA3" },
  countDanger: { backgroundColor: "#F2C9C5" },
  countText: { color: theme.color.forestDeep, fontSize: 11, fontWeight: "900" },
  group: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 14, gap: 2 },
  groupHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  groupTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  taskRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.color.border },
  taskDotDanger: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.danger, marginLeft: 2 },
  taskDotWarn: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D39A1E", marginLeft: 2 },
  taskTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  taskMeta: { color: theme.color.muted, fontSize: 10, marginTop: 3 },
  moreLink: { paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.color.border },
  moreLinkText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  channelCard: { paddingVertical: 4, paddingHorizontal: 14 },
  channelRow: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: theme.color.border, flexDirection: "row", justifyContent: "space-between", gap: 12 },
  channelLast: { borderBottomWidth: 0 },
  channelLabel: { color: theme.color.ink, fontSize: 12, fontWeight: "600", flex: 1 },
  channelValue: { fontSize: 11, fontWeight: "800" },
  channelSuccess: { color: theme.color.primary },
  channelWarning: { color: "#8A6500" }
});
