import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type Contribution = { id: string; referenceNo: string; journalDate: string; description: string; memberNumber: string | null; amount: string; note: string | null };
type Payload = { ok: true; contributions: Contribution[]; total: string; limit: number };

function formatMoney(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return "Nilai tidak tersedia";
  const major = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = (match[2] ?? "").padEnd(2, "0");
  return `Rp ${major},${cents}`;
}
function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export default function ContributionsScreen() {
  const { status, refresh } = useAuth();
  const [items, setItems] = useState<Contribution[]>([]);
  const [total, setTotal] = useState("0.00");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await mobileApi<Payload>("/api/mobile/contributions");
      setItems(result.contributions); setTotal(result.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Riwayat kontribusi belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);
  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  return <Screen refreshing={loading && items.length > 0} onRefresh={() => void load()}>
    <PageHeader eyebrow="PORTAL ANGGOTA" title="Kontribusi saya" subtitle="Alokasi dari jurnal organisasi yang telah diposting dan dihubungkan ke keanggotaan Anda." onBack={() => router.back()} />
    <Card style={styles.totalCard}>
      <Text style={styles.totalLabel}>Total kontribusi tercatat</Text>
      <Text style={styles.total}>{loading && !items.length ? "Memuat…" : formatMoney(total)}</Text>
      <Text style={styles.disclaimer}>Ini bukan tagihan, iuran wajib, atau daftar tunggakan.</Text>
    </Card>
    <SectionHeader title="Riwayat kontribusi" subtitle={`Maksimal ${200} catatan terbaru dari jurnal terposting.`} />
    {loading && !items.length ? <LoadingState label="Memuat riwayat kontribusi..." /> : items.length ? <View style={styles.list}>
      {items.map((item) => <Card key={item.id} style={styles.entry}>
        <View style={styles.row}><Text style={styles.reference}>{item.referenceNo}</Text><BadgePill label="Terposting" tone="success" /></View>
        <Text style={styles.description}>{item.description || "Kontribusi organisasi"}</Text>
        <Text style={styles.meta}>{formatDate(item.journalDate)}{item.memberNumber ? ` · No. anggota ${item.memberNumber}` : ""}</Text>
        {!!item.note ? <Text style={styles.note}>Catatan: {item.note}</Text> : null}
        <View style={styles.amountRow}><Text style={styles.amountLabel}>Nilai kontribusi</Text><Text style={styles.amount}>{formatMoney(item.amount)}</Text></View>
      </Card>)}
    </View> : !error ? <EmptyState title="Belum ada kontribusi" body="Catatan muncul setelah pengelola Keuangan mengalokasikan kontribusi terposting ke keanggotaan Anda. Tidak ada nilai perkiraan yang ditampilkan." /> : null}
    {!!error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  totalCard: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep, padding: 18 },
  totalLabel: { color: "#DDEDE5", fontSize: 10, fontWeight: "700" },
  total: { color: "#FFFFFF", fontSize: 24, fontWeight: "900", marginTop: 6 },
  disclaimer: { color: "#DDEDE5", fontSize: 9, lineHeight: 14, marginTop: 7 },
  list: { gap: 9 }, entry: { padding: 14 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  reference: { color: theme.color.primary, fontFamily: "monospace", fontSize: 9, fontWeight: "800", flex: 1 },
  description: { color: theme.color.ink, fontSize: 12, lineHeight: 18, fontWeight: "800", marginTop: 9 },
  meta: { color: theme.color.muted, fontSize: 9, marginTop: 5 },
  note: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15, marginTop: 6 },
  amountRow: { borderTopWidth: 1, borderTopColor: theme.color.border, marginTop: 11, paddingTop: 9, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  amountLabel: { color: theme.color.muted, fontSize: 9 }, amount: { color: theme.color.ink, fontSize: 12, fontWeight: "900" },
});
