import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasPermission, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, PageHeader, Screen, SectionHeader } from "@/ui";

type MeetingType = "pengurus" | "bidang" | "anggota";
type MeetingStatus = "scheduled" | "completed" | "cancelled";
type Meeting = {
  id: string; referenceNo: string; title: string; type: MeetingType; date: string;
  timeLabel: string | null; location: string | null; description: string | null;
  status: MeetingStatus; openToPublic: boolean; unitName: string | null;
  attendanceCount: number; minutes: { id: string; revisionNo: number; status: "draft" | "final" } | null;
};
type Payload = {
  ok: true; meetings: Meeting[]; total: number;
  capabilities: { read: boolean; create: boolean; updateStatus: boolean; minutes: boolean; attendance: boolean };
};
type DraftFields = { title: string; type: MeetingType; date: string; timeLabel: string; location: string; description: string; unitKey: string; openToPublic: boolean };
const UNITS = [
  { key: "", label: "Lintas organisasi" }, { key: "pengurus-harian", label: "Pengurus Harian" },
  { key: "sekretariat", label: "Sekretariat" }, { key: "keuangan", label: "Keuangan" },
  { key: "organisasi", label: "Organisasi & Keanggotaan" }, { key: "pertanian", label: "Pertanian & Produksi" },
  { key: "pelatihan", label: "Pemberdayaan & Pelatihan" }, { key: "usaha", label: "Usaha & Kemitraan" },
];
const TYPES: Array<{ key: MeetingType; label: string }> = [
  { key: "pengurus", label: "Pengurus" }, { key: "bidang", label: "Bidang" }, { key: "anggota", label: "Anggota" },
];
const STATUS_FILTERS: Array<{ key: "semua" | MeetingStatus; label: string }> = [
  { key: "semua", label: "Semua" }, { key: "scheduled", label: "Terjadwal" },
  { key: "completed", label: "Terlaksana" }, { key: "cancelled", label: "Batal" },
];
const STATUS_LABEL: Record<MeetingStatus, string> = { scheduled: "Terjadwal", completed: "Terlaksana", cancelled: "Dibatalkan" };
const TYPE_LABEL: Record<MeetingType, string> = { pengurus: "Rapat pengurus", bidang: "Rapat bidang", anggota: "Rapat anggota" };
function dateLabel(value: string) {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
const EMPTY_DRAFT = (): DraftFields => ({ title: "", type: "pengurus", date: today(), timeLabel: "", location: "", description: "", unitKey: "sekretariat", openToPublic: false });

export default function SecretariatMeetingsScreen() {
  const { status: authStatus, identity, refresh } = useAuth();
  const canRead = hasPermission(identity, "secretariat:read");
  const [filter, setFilter] = useState<"semua" | MeetingStatus>("semua");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<DraftFields>(EMPTY_DRAFT);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ status: filter, limit: "200" });
      if (appliedQuery) params.set("q", appliedQuery);
      setPayload(await mobileApi<Payload>(`/api/mobile/secretariat/meetings?${params.toString()}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Daftar rapat belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [appliedQuery, canRead, filter, refresh]);
  useFocusEffect(useCallback(() => {
    if (authStatus === "signed-in" && canRead) void load();
  }, [authStatus, canRead, load]));

  async function createMeeting() {
    if (busy) return;
    setBusy("create"); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; meeting: Meeting; pesan: string }>("/api/mobile/secretariat/meetings", {
        method: "POST", body: JSON.stringify(draft),
      });
      setSuccess(`${result.pesan} Referensi internal ${result.meeting.referenceNo}.`);
      setFormOpen(false); setDraft(EMPTY_DRAFT()); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Agenda rapat belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setBusy(""); }
  }

  async function advance(meeting: Meeting, next: "completed" | "cancelled") {
    if (busy) return;
    setBusy(meeting.id); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/meetings/${meeting.id}`, {
        method: "POST", body: JSON.stringify({ action: "status", next }),
      });
      setSuccess(result.pesan); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status rapat belum dapat diperbarui.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setBusy(""); }
  }

  function confirmAdvance(meeting: Meeting, next: "completed" | "cancelled") {
    Alert.alert(next === "completed" ? "Tandai rapat terlaksana?" : "Batalkan rapat?",
      next === "completed" ? "Status ini membuka tahap finalisasi notulen setelah isi atau keputusan dicatat." : "Agenda tetap tersimpan dalam riwayat sebagai dibatalkan.",
      [{ text: "Kembali", style: "cancel" }, { text: next === "completed" ? "Tandai terlaksana" : "Batalkan rapat", style: next === "cancelled" ? "destructive" : "default", onPress: () => void advance(meeting, next) }]);
  }

  if (authStatus === "signed-out") return <Redirect href="/login" />;
  if (!canRead) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Rapat & notulen" onBack={() => router.back()} /><Card tone="soft"><Text style={styles.title}>Akses Sekretariat tidak tersedia</Text><Text style={styles.muted}>Pilih konteks organisasi yang memiliki izin baca Sekretariat.</Text></Card></Screen>;

  return <Screen refreshing={loading} onRefresh={() => void load()}>
    <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Rapat & notulen" subtitle="Agenda, daftar hadir, notulen berversi, dan keputusan rapat." onBack={() => router.back()} />
    <View style={styles.linkRow}>
      <Pressable accessibilityRole="button" onPress={() => router.push("/secretariat" as never)} style={styles.linkButton}><AppIcon name="doc" color={theme.color.forest} size={15} /><Text style={styles.linkText}>Register dokumen</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push("/secretariat-letters" as never)} style={styles.linkButton}><AppIcon name="agenda" color={theme.color.forest} size={15} /><Text style={styles.linkText}>Register surat</Text></Pressable>
    </View>
    {!!error && <ErrorNotice message={error} />}
    {!!success && <Card tone="soft"><Text style={styles.success}>{success}</Text></Card>}
    {payload?.capabilities.create ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: formOpen }} onPress={() => setFormOpen((value) => !value)} style={styles.toggle}><Text style={styles.toggleText}>{formOpen ? "Tutup formulir agenda" : "Buat agenda rapat"}</Text><AppIcon name="chevron" color={theme.color.forest} size={16} /></Pressable> : null}
    {formOpen ? <Card style={styles.card}>
      <Text style={styles.sectionTitle}>Agenda baru</Text><Text style={styles.hint}>Sistem membuat referensi internal dan draf notulen kosong. Ini tidak mengirim undangan.</Text>
      <Text style={styles.label}>Nama rapat *</Text><TextInput value={draft.title} onChangeText={(title) => setDraft((v) => ({ ...v, title }))} maxLength={300} style={styles.input} placeholder="Rapat koordinasi bulanan" />
      <Text style={styles.label}>Jenis</Text><View style={styles.choices}>{TYPES.map((item) => <Pressable key={item.key} onPress={() => setDraft((v) => ({ ...v, type: item.key }))} style={[styles.choice, draft.type === item.key && styles.choiceActive]}><Text style={[styles.choiceText, draft.type === item.key && styles.choiceTextActive]}>{item.label}</Text></Pressable>)}</View>
      <View style={styles.row}><View style={styles.flex}><Text style={styles.label}>Tanggal *</Text><TextInput value={draft.date} onChangeText={(date) => setDraft((v) => ({ ...v, date }))} maxLength={10} style={styles.input} placeholder="YYYY-MM-DD" autoCapitalize="none" /></View><View style={styles.flex}><Text style={styles.label}>Waktu</Text><TextInput value={draft.timeLabel} onChangeText={(timeLabel) => setDraft((v) => ({ ...v, timeLabel }))} maxLength={80} style={styles.input} placeholder="09.00–12.00 WIB" /></View></View>
      <Text style={styles.label}>Lingkup</Text><View style={styles.choices}>{UNITS.map((item) => <Pressable key={item.key || "all"} onPress={() => setDraft((v) => ({ ...v, unitKey: item.key }))} style={[styles.choice, draft.unitKey === item.key && styles.choiceActive]}><Text style={[styles.choiceText, draft.unitKey === item.key && styles.choiceTextActive]}>{item.label}</Text></Pressable>)}</View>
      <Text style={styles.label}>Tempat</Text><TextInput value={draft.location} onChangeText={(location) => setDraft((v) => ({ ...v, location }))} maxLength={300} style={styles.input} placeholder="Lokasi rapat" />
      <Text style={styles.label}>Agenda pokok / keterangan</Text><TextInput value={draft.description} onChangeText={(description) => setDraft((v) => ({ ...v, description }))} maxLength={4000} multiline style={[styles.input, styles.multiline]} placeholder="Pokok pembahasan (opsional)" />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: draft.openToPublic }} onPress={() => setDraft((v) => ({ ...v, openToPublic: !v.openToPublic }))} style={styles.checkbox}><View style={[styles.check, draft.openToPublic && styles.checkOn]}>{draft.openToPublic ? <AppIcon name="check" color="#FFFFFF" size={13} /> : null}</View><Text style={styles.choiceText}>Kegiatan dapat dihadiri publik</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => void createMeeting()} style={[styles.primary, busy === "create" && styles.disabled]}>{busy === "create" ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}<Text style={styles.primaryText}>{busy === "create" ? "Menyimpan…" : "Simpan agenda"}</Text></Pressable>
    </Card> : null}

    <SectionHeader title="Daftar rapat" subtitle={`${payload?.total ?? 0} agenda sesuai filter.`} />
    <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => setAppliedQuery(query.trim())} returnKeyType="search" maxLength={100} style={styles.input} placeholder="Cari judul, referensi, lokasi" />
    <View style={styles.actions}><Pressable onPress={() => setAppliedQuery(query.trim())} style={styles.primarySmall}><Text style={styles.primaryText}>Cari</Text></Pressable>{appliedQuery ? <Pressable onPress={() => { setAppliedQuery(""); setQuery(""); }} style={styles.secondarySmall}><Text style={styles.secondaryText}>Hapus</Text></Pressable> : null}</View>
    <View style={styles.filters}>{STATUS_FILTERS.map((item) => <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
    {loading && !payload ? <Card><ActivityIndicator color={theme.color.forest} /></Card> : null}
    {payload?.meetings.length ? payload.meetings.map((meeting) => <Card key={meeting.id} style={styles.card}>
      <View style={styles.heading}><View style={styles.flex}><Text style={styles.reference}>{meeting.referenceNo}</Text><Text style={styles.title}>{meeting.title}</Text></View><BadgePill label={STATUS_LABEL[meeting.status]} tone={meeting.status === "completed" ? "success" : meeting.status === "scheduled" ? "info" : "neutral"} /></View>
      <Text style={styles.meta}>{TYPE_LABEL[meeting.type]} · {dateLabel(meeting.date)}{meeting.timeLabel ? ` · ${meeting.timeLabel}` : ""}</Text>
      {meeting.location ? <Text style={styles.meta}>Lokasi: {meeting.location}</Text> : null}
      {meeting.unitName ? <Text style={styles.meta}>Lingkup: {meeting.unitName}</Text> : null}
      {meeting.description ? <Text style={styles.copy}>{meeting.description}</Text> : null}
      <View style={styles.badges}><BadgePill label={`${meeting.attendanceCount} catatan hadir`} tone="neutral" /><BadgePill label={meeting.minutes ? `${meeting.minutes.status === "final" ? "Final" : "Draf"} notulen v${meeting.minutes.revisionNo}` : "Notulen belum ada"} tone={meeting.minutes?.status === "final" ? "success" : "warning"} />{meeting.openToPublic ? <BadgePill label="Terbuka untuk publik" tone="info" /> : null}</View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => router.push(`/secretariat-meeting-detail?id=${encodeURIComponent(meeting.id)}` as never)} style={styles.secondarySmall}><Text style={styles.secondaryText}>Notulen & daftar hadir</Text><AppIcon name="chevron" color={theme.color.forest} size={14} /></Pressable>
        {payload.capabilities.updateStatus && meeting.status === "scheduled" ? <>
          <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => confirmAdvance(meeting, "completed")} style={styles.statusButton}><Text style={styles.statusText}>Terlaksana</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => confirmAdvance(meeting, "cancelled")} style={styles.cancelButton}><Text style={styles.cancelText}>Batalkan</Text></Pressable>
        </> : null}
      </View>
    </Card>) : payload ? <EmptyState title={appliedQuery || filter !== "semua" ? "Tidak ada rapat yang cocok" : "Belum ada agenda rapat"} body="Buat agenda jika memiliki izin rapat, atau ubah filter pencarian." /> : null}
    <Card tone="soft" style={styles.note}><Text style={styles.hint}>Undangan email otomatis tidak dikirim. Referensi rapat adalah referensi internal, bukan nomor surat resmi.</Text></Card>
  </Screen>;
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: "row", gap: 8, marginBottom: 12 }, linkButton: { flex: 1, minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", paddingHorizontal: 6 }, linkText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" },
  card: { padding: 14, marginBottom: 10 }, note: { marginTop: 5, padding: 12 }, toggle: { minHeight: 42, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", borderRadius: 11, paddingHorizontal: 13, marginBottom: 12 }, toggleText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  heading: { flexDirection: "row", alignItems: "flex-start", gap: 8 }, flex: { flex: 1 }, reference: { color: theme.color.primary, fontSize: 10, fontWeight: "800" }, title: { color: theme.color.ink, fontSize: 14, lineHeight: 19, fontWeight: "800", marginTop: 4 }, sectionTitle: { color: theme.color.ink, fontWeight: "800", fontSize: 13 }, meta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 5 }, copy: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15, marginTop: 6 }, hint: { color: theme.color.muted, fontSize: 10, lineHeight: 15 }, success: { color: theme.color.forest, fontSize: 10, lineHeight: 16, fontWeight: "700" }, muted: { color: theme.color.muted, fontSize: 10, lineHeight: 15 },
  label: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginTop: 11, marginBottom: 5 }, input: { minHeight: 40, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 10, paddingVertical: 8, fontSize: 11 }, multiline: { minHeight: 68, textAlignVertical: "top" }, row: { flexDirection: "row", gap: 9 }, choices: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, choice: { borderWidth: 1, borderColor: theme.color.border, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: "#FFFFFF" }, choiceActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft }, choiceText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" }, choiceTextActive: { color: theme.color.forest }, checkbox: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }, check: { width: 20, height: 20, borderWidth: 1, borderColor: theme.color.border, borderRadius: 6, alignItems: "center", justifyContent: "center" }, checkOn: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  primary: { minHeight: 42, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 7, backgroundColor: theme.color.forest, borderRadius: 10, paddingHorizontal: 13, marginTop: 13 }, primaryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" }, actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 7, marginTop: 10 }, primarySmall: { minHeight: 37, justifyContent: "center", backgroundColor: theme.color.forest, borderRadius: 9, paddingHorizontal: 13 }, secondarySmall: { minHeight: 37, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", borderRadius: 9, paddingHorizontal: 10 }, secondaryText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" }, statusButton: { minHeight: 37, justifyContent: "center", borderRadius: 9, backgroundColor: theme.color.primarySoft, paddingHorizontal: 10 }, statusText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" }, cancelButton: { minHeight: 37, justifyContent: "center", borderRadius: 9, backgroundColor: "#FFF7F6", paddingHorizontal: 10 }, cancelText: { color: theme.color.danger, fontSize: 9, fontWeight: "800" }, disabled: { opacity: 0.65 }, badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 9 }, filters: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12, marginBottom: 10 }, filter: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: theme.color.border }, filterActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest }, filterText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" }, filterTextActive: { color: "#FFFFFF" },
});
