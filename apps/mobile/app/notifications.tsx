import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, Redirect, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { IconBadge } from "@/icons";
import { Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type UnreadPayload = { ok: true; pesan: number; permintaan: number; total: number };
type HomePayload = { ok: true; tasks: Array<{ id: string; status: string; isOverdue: boolean; title: string; dueDate: string | null }>; availability: { tasks?: boolean } };

export default function NotificationsScreen() {
  const { status, refresh } = useAuth();
  const [unread, setUnread] = useState<UnreadPayload | null>(null);
  const [tasks, setTasks] = useState<HomePayload["tasks"]>([]);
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

  const hasMessageUpdates = (unread?.total ?? 0) > 0;
  const openTasks = tasks.filter((t) => t.status !== "selesai" && t.status !== "dibatalkan");
  const overdueTasks = openTasks.filter((t) => t.isOverdue);
  const hasTaskUpdates = openTasks.length > 0;

  return (
    <Screen refreshing={loading && !!unread} onRefresh={() => void load()}>
      <PageHeader
        eyebrow="PEMBARUAN"
        title="Notifikasi"
        subtitle="Pembaruan penting terkait pesan, permintaan, dan tugas Anda."
        onBack={() => router.back()}
      />

      <SectionHeader title="Perlu perhatian" />
      {loading && !unread ? (
        <LoadingState label="Memeriksa pembaruan..." />
      ) : (hasMessageUpdates || hasTaskUpdates) ? (
        <View style={styles.list}>
          {hasMessageUpdates ? (
            <Pressable style={({ pressed }) => [styles.item, pressed && styles.pressed]} onPress={() => router.push("/messages")} accessibilityRole="button">
              <IconBadge name="message" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>Pesan belum dibaca</Text>
                <Text style={styles.itemBody}>
                  {unread?.pesan ?? 0} pesan belum dibaca{(unread?.permintaan ?? 0) > 0 ? ` dan ${unread?.permintaan} permintaan pesan.` : "."}
                </Text>
              </View>
              <View style={styles.count}><Text style={styles.countText}>{unread?.total ?? 0}</Text></View>
            </Pressable>
          ) : null}
          {hasTaskUpdates ? (
            <Pressable style={({ pressed }) => [styles.item, pressed && styles.pressed]} onPress={() => router.push("/tasks")} accessibilityRole="button">
              <IconBadge name="task" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemTitle}>{overdueTasks.length > 0 ? "Tugas perlu perhatian" : "Tugas aktif"}</Text>
                <Text style={styles.itemBody}>
                  {openTasks.length} tugas aktif{overdueTasks.length > 0 ? `, ${overdueTasks.length} di antaranya terlambat.` : "."}
                </Text>
              </View>
              <View style={[styles.count, overdueTasks.length > 0 && styles.countDanger]}><Text style={styles.countText}>{openTasks.length}</Text></View>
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
        <ChannelRow label="Push native Android" value="Belum diaktifkan" tone="warning" />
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
  countDanger: { backgroundColor: "#F2C9C5" },
  countText: { color: theme.color.forestDeep, fontSize: 11, fontWeight: "900" },
  channelCard: { paddingVertical: 4, paddingHorizontal: 14 },
  channelRow: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: theme.color.border, flexDirection: "row", justifyContent: "space-between", gap: 12 },
  channelLast: { borderBottomWidth: 0 },
  channelLabel: { color: theme.color.ink, fontSize: 12, fontWeight: "600", flex: 1 },
  channelValue: { fontSize: 11, fontWeight: "800" },
  channelSuccess: { color: theme.color.primary },
  channelWarning: { color: "#8A6500" }
});
