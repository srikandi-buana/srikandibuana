import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasPermission, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { BadgePill, Card, ErrorNotice, PageHeader, Screen, SectionHeader } from "@/ui";

type SignStage = "penyusun" | "penanggung_jawab";
type FinalizationData = {
  ok: true;
  document: {
    id: string; referenceNo: string; number: string | null; title: string; date: string; ownerLabel: string;
    visibility: string; status: "draft" | "final"; version: string; generationId: string; generationRevision: number;
    templateCode: string; contentHash: string;
    file: { name: string; mimeType: string; revisionNo: number; sizeBytes: number; sha256: string; downloadPath: string } | null;
  };
  chain: Array<{ id: string; role: "chair" | "secretary"; roleLabel: string; stageLabel: string; name: string; signedAt: string; generationId: string; revisionNo: number; isCurrent: boolean }>;
  capabilities: { upload: boolean; print: boolean; signCompiler: boolean; signApprover: boolean; final: boolean; verificationUrl: string | null };
  notice: string;
};
type HandoverLog = { id: string; action: "planned" | "follow_up"; status: string; recipient: string; method: string; plannedAt: string | null; completedAt: string | null; note: string | null; actorName: string; createdAt: string };
type HandoverData = { ok: true; logs: HandoverLog[]; notice: string };

const METHODS = [
  { key: "manual", label: "Langsung / manual" },
  { key: "courier", label: "Kurir" },
  { key: "internal", label: "Tindak lanjut internal" },
] as const;
function dateLabel(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

export default function SecretariatDocumentFinalizationScreen() {
  const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { status: authStatus, identity, refresh } = useAuth();
  const allowed = hasPermission(identity, "secretariat:documents:write");
  const [data, setData] = useState<FinalizationData | null>(null);
  const [logs, setLogs] = useState<HandoverData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [recipient, setRecipient] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]["key"]>("manual");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!id || !allowed) return;
    setLoading(true); setError("");
    try {
      const [preview, handover] = await Promise.all([
        mobileApi<FinalizationData>(`/api/mobile/secretariat/documents/${encodeURIComponent(id)}/finalization`),
        mobileApi<HandoverData>(`/api/mobile/secretariat/documents/${encodeURIComponent(id)}/handover`),
      ]);
      setData(preview); setLogs(handover);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Data pengesahan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [allowed, id, refresh]);

  useFocusEffect(useCallback(() => {
    if (authStatus === "signed-in" && allowed && id) void load();
  }, [allowed, authStatus, id, load]));

  async function openPrint() {
    if (!id || busy) return;
    setBusy("print"); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; url: string; expiresInSeconds: number }>(`/api/mobile/secretariat/documents/${encodeURIComponent(id)}/finalization`, {
        method: "POST", body: JSON.stringify({ action: "print" }),
      });
      await Linking.openURL(result.url);
      setSuccess("Pratinjau terbuka di browser. Tautan sementara hanya dapat dibuka sekali; gunakan Cetak / Simpan PDF lalu unggah PDF hasilnya sebagai revisi dokumen.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pratinjau cetak belum dapat dibuka.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setBusy(""); }
  }

  async function sign(stage: SignStage) {
    if (!id || !data || busy) return;
    setBusy(stage); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string; verificationUrl: string | null }>(`/api/mobile/secretariat/documents/${encodeURIComponent(id)}/finalization`, {
        method: "POST", body: JSON.stringify({ action: "sign", stage, confirm: true, version: data.document.version, generationId: data.document.generationId }),
      });
      setSuccess(result.pesan + (result.verificationUrl ? ` QR verifikasi tersedia pada tautan: ${result.verificationUrl}` : ""));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pengesahan belum tersimpan. Periksa ulang dokumen.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setBusy(""); }
  }

  function confirmSign(stage: SignStage) {
    if (!data) return;
    const compiler = stage === "penyusun";
    const message = compiler
      ? `Saya, ${identity?.name ?? "pengguna"}, mengesahkan diri sebagai Sekretaris (Penyusun) untuk isi revisi ${data.document.generationRevision} dan PDF revisi ${data.document.file?.revisionNo ?? "—"} yang tercantum. Ini bukan tanda tangan tersertifikasi.`
      : `Saya, ${identity?.name ?? "pengguna"}, mengesahkan diri sebagai Ketua (Penanggung Jawab) atas isi dan PDF yang sama dengan pengesahan Sekretaris. Dokumen akan difinalkan dan QR verifikasi diterbitkan. Ini bukan tanda tangan tersertifikasi.`;
    Alert.alert(compiler ? "Konfirmasi tanda tangan Penyusun" : "Konfirmasi pengesahan Ketua", message, [
      { text: "Batal", style: "cancel" },
      { text: compiler ? "Tandatangani sebagai Sekretaris" : "Sahkan sebagai Ketua", style: "default", onPress: () => void sign(stage) },
    ]);
  }

  async function recordHandover(action: "planned" | "follow_up") {
    if (!id || busy) return;
    setBusy(action); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/documents/${encodeURIComponent(id)}/handover`, {
        method: "POST", body: JSON.stringify({ action, recipient, method, date, note }),
      });
      setSuccess(result.pesan); setNote(""); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tindak lanjut belum tercatat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setBusy(""); }
  }

  function confirmHandover(action: "planned" | "follow_up") {
    Alert.alert(action === "planned" ? "Catat rencana tindak lanjut?" : "Catat tindak lanjut internal?",
      "Catatan ini tidak mengirim surat dan bukan bukti pengiriman, penyerahan, penerimaan, atau tanda terima.",
      [{ text: "Batal", style: "cancel" }, { text: "Catat internal", onPress: () => void recordHandover(action) }]);
  }

  if (authStatus === "signed-out") return <Redirect href="/login" />;
  if (!id) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Pengesahan surat" onBack={() => router.back()} /><ErrorNotice message="ID dokumen tidak valid." /></Screen>;
  if (!allowed) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Pengesahan surat" onBack={() => router.back()} /><Card tone="soft"><Text style={styles.title}>Akses tidak tersedia</Text><Text style={styles.copy}>Pilih konteks organisasi yang memiliki izin pengelolaan dokumen Sekretariat.</Text></Card></Screen>;

  return <Screen refreshing={loading} onRefresh={() => void load()}>
    <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Finalisasi & tindak lanjut" subtitle="Pengesahan berurutan dan pencatatan penyerahan manual." onBack={() => router.back()} />
    {!!error && <ErrorNotice message={error} />}
    {!!success && <Card tone="soft"><Text style={styles.success}>{success}</Text></Card>}
    {loading && !data ? <Card><ActivityIndicator color={theme.color.forest} /></Card> : null}
    {data ? <>
      <Card style={styles.card}>
        <View style={styles.heading}><View style={styles.flex}><Text style={styles.reference}>{data.document.referenceNo}{data.document.number ? ` · ${data.document.number}` : " · Nomor resmi belum ditetapkan"}</Text><Text style={styles.title}>{data.document.title}</Text></View><BadgePill label={data.document.status === "final" ? "Final" : "Draf"} tone={data.document.status === "final" ? "success" : "warning"} /></View>
        <Text style={styles.meta}>Revisi isi {data.document.generationRevision} · {data.document.date} · {data.document.visibility}</Text>
        <Text style={styles.meta}>Template {data.document.templateCode} · SHA-256 isi {data.document.contentHash}</Text>
        <View style={styles.filePanel}>
          <AppIcon name="doc" color={theme.color.forest} size={19} />
          <View style={styles.flex}><Text style={styles.fileName}>{data.document.file?.name ?? "Belum ada PDF terlampir"}</Text><Text style={styles.meta}>{data.document.file ? `Revisi berkas ${data.document.file.revisionNo} · ${data.document.file.mimeType} · SHA-256 ${data.document.file.sha256}` : "Tanda tangan memerlukan PDF yang diunggah lebih dahulu."}</Text></View>
        </View>
        <Text style={styles.copy}>{data.notice}</Text>
        {!data.document.number?.trim() ? <Text style={styles.warningSmall}>Nomor resmi wajib diisi sesuai ketentuan organisasi sebelum tanda tangan. Sistem tidak membuat nomor otomatis.</Text> : null}
        {!data.document.file ? <Text style={styles.warningSmall}>Simpan pratinjau sebagai PDF, lalu unggah PDF itu ke register sebelum pengesahan.</Text> : data.document.file.mimeType !== "application/pdf" ? <Text style={styles.warningSmall}>Berkas terbaru bukan PDF. Unggah PDF baru agar dapat disahkan.</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => void openPrint()} style={[styles.secondary, busy === "print" && styles.disabled]}>{busy === "print" ? <ActivityIndicator size="small" color={theme.color.forest} /> : <AppIcon name="doc" color={theme.color.forest} size={16} />}<Text style={styles.secondaryText}>{busy === "print" ? "Menyiapkan…" : "Pratinjau / cetak draf surat"}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/secretariat" as never)} style={styles.secondary}><AppIcon name="doc" color={theme.color.forest} size={16} /><Text style={styles.secondaryText}>Buka register untuk unggah PDF / revisi</Text></Pressable>
      </Card>

      <SectionHeader title="Rantai pengesahan" subtitle="Hanya pejabat aktif pada tahap yang sesuai dapat menandatangani." />
      {(["secretary", "chair"] as const).map((role) => {
        const entry = [...data.chain].reverse().find((item) => item.role === role && item.generationId === data.document.generationId);
        const stage: SignStage = role === "secretary" ? "penyusun" : "penanggung_jawab";
        const allowedNow = role === "secretary" ? data.capabilities.signCompiler : data.capabilities.signApprover;
        const label = role === "secretary" ? "Sekretaris · Penyusun" : "Ketua · Penanggung Jawab";
        return <Card key={role} style={styles.card}>
          <View style={styles.heading}><Text style={styles.sectionTitle}>{label}</Text><BadgePill label={entry?.isCurrent ? "Aktif pada revisi ini" : entry ? "Revisi/PDF berubah" : "Menunggu"} tone={entry?.isCurrent ? "success" : "warning"} /></View>
          {entry ? <Text style={styles.meta}>{entry.name} · {dateLabel(entry.signedAt)} · isi revisi {entry.revisionNo}{entry.isCurrent ? "" : " · pengesahan lama tidak berlaku untuk dokumen/PDF saat ini"}</Text> : <Text style={styles.copy}>Belum ada pengesahan pada revisi isi ini.</Text>}
          {allowedNow ? <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => confirmSign(stage)} style={[styles.primary, busy === stage && styles.disabled]}>{busy === stage ? <ActivityIndicator size="small" color="#fff" /> : null}<Text style={styles.primaryText}>{role === "secretary" ? "Saya Sekretaris — tanda tangani sebagai Penyusun" : "Saya Ketua — sahkan dan finalkan"}</Text></Pressable> : null}
        </Card>;
      })}
      {data.capabilities.final ? <Card tone="soft" style={styles.card}><Text style={styles.success}>Surat final · tahap tanda tangan organisasi lengkap.</Text>{data.capabilities.verificationUrl ? <Text selectable style={styles.meta}>Verifikasi QR: {data.capabilities.verificationUrl}</Text> : null}</Card> : null}

      <SectionHeader title="Penyerahan manual / tindak lanjut" subtitle="Hanya untuk surat yang telah final. Tidak ada pengiriman otomatis." />
      {data.capabilities.final ? <Card style={styles.card}>
        <Text style={styles.warning}>Catatan tindak lanjut bukan bukti pengiriman atau penerimaan.</Text>
        <Text style={styles.label}>Tujuan / kontak untuk catatan internal</Text><TextInput value={recipient} onChangeText={setRecipient} maxLength={300} placeholder="Nama penerima atau unit tujuan" style={styles.input} />
        <Text style={styles.label}>Metode tindak lanjut</Text><View style={styles.choices}>{METHODS.map((option) => <Pressable key={option.key} onPress={() => setMethod(option.key)} style={[styles.choice, method === option.key && styles.choiceActive]}><Text style={[styles.choiceText, method === option.key && styles.choiceTextActive]}>{option.label}</Text></Pressable>)}</View>
        <Text style={styles.label}>Tanggal (rencana atau tindak lanjut)</Text><TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={16} style={styles.input} />
        <Text style={styles.label}>Catatan opsional</Text><TextInput value={note} onChangeText={setNote} maxLength={1000} multiline style={[styles.input, styles.multiline]} placeholder="Hanya informasi internal" />
        <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => confirmHandover("planned")} style={[styles.secondaryButton, busy === "planned" && styles.disabled]}><Text style={styles.secondaryText}>Catat rencana</Text></Pressable><Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => confirmHandover("follow_up")} style={[styles.primaryButton, busy === "follow_up" && styles.disabled]}>{busy === "follow_up" ? <ActivityIndicator size="small" color="#fff" /> : null}<Text style={styles.primaryText}>Catat tindak lanjut</Text></Pressable></View>
      </Card> : <Card tone="soft" style={styles.card}><Text style={styles.copy}>Rencana penyerahan hanya dapat dicatat setelah Sekretaris dan Ketua mengesahkan revisi isi dan PDF yang sama.</Text></Card>}
      {logs?.logs.length ? <>
        <SectionHeader title="Riwayat catatan" subtitle={logs.notice} />
        {logs.logs.map((item) => <Card key={item.id} style={styles.logCard}>
          <View style={styles.heading}><Text style={styles.sectionTitle}>{item.action === "planned" ? "Rencana" : "Tindak lanjut internal"}</Text><Text style={styles.meta}>{dateLabel(item.createdAt)}</Text></View>
          <Text style={styles.copy}>{item.recipient} · {METHODS.find((option) => option.key === item.method)?.label ?? item.method}</Text>
          <Text style={styles.meta}>{item.plannedAt ? `Rencana: ${dateLabel(item.plannedAt)}` : item.completedAt ? `Dicatat: ${dateLabel(item.completedAt)}` : ""} · dicatat oleh {item.actorName}</Text>
          {item.note ? <Text style={styles.copy}>{item.note}</Text> : null}
          <Text style={styles.warningSmall}>Bukan bukti pengiriman atau penerimaan.</Text>
        </Card>)}
      </> : null}
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  card: { padding: 15, marginBottom: 11 }, logCard: { padding: 13, marginBottom: 9 },
  heading: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }, flex: { flex: 1 },
  reference: { color: theme.color.primary, fontSize: 10, fontWeight: "800" }, title: { color: theme.color.ink, fontSize: 15, lineHeight: 21, fontWeight: "800", marginTop: 5 },
  sectionTitle: { flex: 1, color: theme.color.ink, fontWeight: "800", fontSize: 12 }, meta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 6 },
  copy: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 9 }, filePanel: { flexDirection: "row", gap: 10, alignItems: "flex-start", backgroundColor: theme.color.primarySoft, borderRadius: 11, padding: 11, marginTop: 13 },
  fileName: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  secondary: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, backgroundColor: "#FFFFFF", paddingHorizontal: 12, marginTop: 9 },
  secondaryText: { color: theme.color.forest, fontSize: 10, fontWeight: "800", textAlign: "center", flexShrink: 1 }, primary: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 11, backgroundColor: theme.color.forest, paddingHorizontal: 12, marginTop: 12 },
  primaryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", textAlign: "center", flexShrink: 1 }, disabled: { opacity: 0.65 }, success: { color: theme.color.forest, fontSize: 11, lineHeight: 17, fontWeight: "700" },
  warning: { color: "#8A4D08", fontSize: 10, fontWeight: "800", lineHeight: 15 }, warningSmall: { color: "#8A4D08", fontSize: 9, fontWeight: "700", marginTop: 5 },
  label: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginTop: 11, marginBottom: 5 }, input: { minHeight: 40, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 11, paddingVertical: 8, fontSize: 11 }, multiline: { minHeight: 68, textAlignVertical: "top" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, choice: { borderWidth: 1, borderColor: theme.color.border, borderRadius: 999, backgroundColor: "#FFFFFF", paddingHorizontal: 10, paddingVertical: 8 }, choiceActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft }, choiceText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" }, choiceTextActive: { color: theme.color.forest },
  actions: { flexDirection: "row", gap: 8, marginTop: 13 }, secondaryButton: { minHeight: 42, flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 8 }, primaryButton: { minHeight: 42, flex: 1, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: theme.color.forest, paddingHorizontal: 8 },
});
