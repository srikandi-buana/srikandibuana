import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type Report = {
  id: string; sasaran: "topik" | "balasan"; sasaranId: string; judulTopik: string; slugTopik: string;
  cuplikan: string; penulis: string; pelapor: string; alasan: string; detail: string | null;
  status: "terbuka" | "diproses" | "selesai"; waktu: string; canHandle: boolean;
};
type Payload = { ok: true; reports: Report[]; terbuka: number; total: number };
const filters = [
  { key: "semua", label: "Semua" }, { key: "terbuka", label: "Terbuka" },
  { key: "diproses", label: "Diproses" }, { key: "selesai", label: "Selesai" },
] as const;
const statusName: Record<Report["status"], string> = { terbuka: "Terbuka", diproses: "Diproses", selesai: "Selesai" };

export default function ForumReportsScreen() {
  const { status, refresh } = useAuth();
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("terbuka");
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const query = filter === "semua" ? "" : `?status=${filter}`;
      setPayload(await mobileApi<Payload>(`/api/mobile/forum/reports${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Antrean laporan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [filter, refresh]);
  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function act(report: Report, nextStatus: "diproses" | "selesai") {
    if (savingId) return;
    setSavingId(report.id); setMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/forum/reports", {
        method: "POST", body: JSON.stringify({ reportId: report.id, status: nextStatus }),
      });
      setMessage(result.pesan); await load();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Tindakan laporan gagal disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSavingId(null); }
  }

  return <Screen refreshing={loading} onRefresh={() => void load()}>
    <PageHeader eyebrow="MODERASI FORUM" title="Antrean laporan" subtitle="Tinjau laporan anggota dan catat tindak lanjut sesuai kewenangan." onBack={() => router.back()} />
    {payload ? <Card style={styles.summary}><Text style={styles.summaryTitle}>{payload.terbuka} laporan terbuka</Text><Text style={styles.summaryCopy}>{payload.total} laporan dalam antrean yang dimuat.</Text></Card> : null}
    <SectionHeader title="Status laporan" />
    <View style={styles.filters}>{filters.map((item) => <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
    {loading && !payload ? <LoadingState label="Memuat antrean laporan..." /> : null}
    {!!error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
    {payload && !payload.reports.length ? <EmptyState icon="forum" title="Tidak ada laporan pada filter ini" body="Coba filter status lain atau muat ulang nanti." /> : null}
    {payload?.reports.map((report) => <Card key={report.id} style={styles.reportCard}>
      <View style={styles.badges}><BadgePill label={report.sasaran === "topik" ? "Topik" : "Balasan"} tone="info" /><BadgePill label={report.status === "terbuka" ? "Terbuka" : statusName[report.status]} tone={report.status === "selesai" ? "success" : "warning"} /><BadgePill label={report.alasan} /></View>
      <Pressable accessibilityRole="link" onPress={() => router.push(("/forum/" + encodeURIComponent(report.slugTopik)) as never)}><Text style={styles.title}>{report.judulTopik}</Text></Pressable>
      <Text style={styles.meta}>{report.waktu} · Penulis: {report.penulis} · Pelapor: {report.pelapor}</Text>
      <Text style={styles.excerpt}>{report.cuplikan}</Text>
      {report.detail ? <Text style={styles.detail}>Keterangan pelapor: {report.detail}</Text> : null}
      {report.status !== "selesai" && report.canHandle ? <View style={styles.actions}>
        {report.status === "terbuka" ? <Pressable accessibilityRole="button" disabled={savingId !== null} onPress={() => void act(report, "diproses")} style={styles.actionButton}><Text style={styles.actionText}>{savingId === report.id ? "Menyimpan..." : "Tandai diproses"}</Text></Pressable> : null}
        <Pressable accessibilityRole="button" disabled={savingId !== null} onPress={() => void act(report, "selesai")} style={[styles.actionButton, styles.completeButton]}><Text style={[styles.actionText, styles.completeText]}>{savingId === report.id ? "Menyimpan..." : "Selesaikan"}</Text></Pressable>
      </View> : report.status !== "selesai" ? <Text style={styles.restricted}>Anda tidak dapat menindak laporan atas konten sendiri atau laporan yang Anda kirim.</Text> : null}
    </Card>)}
    {!!message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  summary: { marginBottom: 8, backgroundColor: theme.color.primarySoft }, summaryTitle: { color: theme.color.forest, fontSize: 16, fontWeight: "900" },
  summaryCopy: { color: theme.color.inkSoft, fontSize: 11, marginTop: 4 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 12 },
  filter: { minHeight: 34, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  filterActive: { borderColor: theme.color.forest, backgroundColor: theme.color.forest }, filterText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" }, filterTextActive: { color: "#fff" },
  reportCard: { marginBottom: 9 }, badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, title: { color: theme.color.ink, fontSize: 14, lineHeight: 20, fontWeight: "900", marginTop: 10 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 5 }, excerpt: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, padding: 10, marginTop: 10, borderRadius: 10, backgroundColor: "#F5F8F6" },
  detail: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 7 }, actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 13 },
  actionButton: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.color.primarySoft }, actionText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  completeButton: { backgroundColor: theme.color.forest }, completeText: { color: "#fff" }, restricted: { color: theme.color.muted, fontSize: 10, marginTop: 11 }, message: { color: theme.color.forest, fontSize: 12, marginTop: 10 },
});
