import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasPermission, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { BadgePill, Card, ErrorNotice, PageHeader, Screen, SectionHeader } from "@/ui";

type Meeting = { id: string; referenceNo: string; title: string; type: "pengurus" | "bidang" | "anggota"; date: string; timeLabel: string | null; location: string | null; description: string | null; status: "scheduled" | "completed" | "cancelled"; openToPublic: boolean; unitName: string | null };
type Minutes = { id: string; revisionNo: number; status: "draft" | "final"; opening: string; discussion: string; closing: string; preparedBy: string | null; updatedAt: string };
type Decision = { id: string; orderNo: number; text: string; responsible: string | null; dueDate: string | null; status: "open" | "in_progress" | "completed" | "cancelled" };
type Attendee = { id: string; membershipId: string | null; displayName: string; role: string | null; status: "hadir" | "izin" | "sakit" | "alpa"; note: string | null; signatureRecorded: boolean };
type Member = { id: string; name: string; memberNumber: string | null; position: string | null; status: "pending" | "active" };
type Payload = { ok: true; meeting: Meeting; minutes: Minutes | null; decisions: Decision[]; attendance: Attendee[]; members: Member[]; attendanceCount: number; capabilities: { status: boolean; minutes: boolean; attendance: boolean }; notice: string };
type AttendanceStatus = Attendee["status"];
const ATTENDANCE_OPTIONS: Array<{ key: AttendanceStatus; label: string }> = [
  { key: "hadir", label: "Hadir" }, { key: "izin", label: "Izin" }, { key: "sakit", label: "Sakit" }, { key: "alpa", label: "Alpa" },
];
const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { hadir: "Hadir", izin: "Izin", sakit: "Sakit", alpa: "Tanpa keterangan" };
const DECISION_STATUS: Record<Decision["status"], string> = { open: "Terbuka", in_progress: "Berjalan", completed: "Selesai", cancelled: "Dibatalkan" };
function dateLabel(value: string) { const d = new Date(`${value}T00:00:00`); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }

export default function SecretariatMeetingDetailScreen() {
  const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { status: authStatus, identity, refresh } = useAuth();
  const canRead = hasPermission(identity, "secretariat:read");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [opening, setOpening] = useState("");
  const [discussion, setDiscussion] = useState("");
  const [closing, setClosing] = useState("");
  const [decisionText, setDecisionText] = useState("");
  const [decisionResponsible, setDecisionResponsible] = useState("");
  const [decisionDueDate, setDecisionDueDate] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>("hadir");
  const [attendanceNote, setAttendanceNote] = useState("");

  const load = useCallback(async () => {
    if (!id || !canRead) return;
    setLoading(true); setError("");
    try {
      const result = await mobileApi<Payload>(`/api/mobile/secretariat/meetings/${encodeURIComponent(id)}`);
      setData(result);
      setOpening(result.minutes?.opening ?? ""); setDiscussion(result.minutes?.discussion ?? ""); setClosing(result.minutes?.closing ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Detail rapat belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [canRead, id, refresh]);
  useFocusEffect(useCallback(() => {
    if (authStatus === "signed-in" && canRead && id) void load();
  }, [authStatus, canRead, id, load]));

  const filteredMembers = useMemo(() => {
    const normalized = memberQuery.trim().toLocaleLowerCase("id-ID");
    return (data?.members ?? []).filter((member) => !normalized ||
      member.name.toLocaleLowerCase("id-ID").includes(normalized) || (member.memberNumber ?? "").toLocaleLowerCase("id-ID").includes(normalized)).slice(0, 12);
  }, [data?.members, memberQuery]);

  async function perform(action: string, body: Record<string, unknown>, successText?: string) {
    if (!id || busy) return;
    setBusy(action); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan?: string }>(`/api/mobile/secretariat/meetings/${encodeURIComponent(id)}`, {
        method: "POST", body: JSON.stringify({ action, ...body }),
      });
      setSuccess(successText ?? result.pesan ?? "Perubahan tersimpan."); await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Perubahan belum tersimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
      return false;
    } finally { setBusy(""); }
  }

  async function saveMinutes() {
    if (!data?.minutes) return;
    await perform("save_minutes", { version: data.minutes.updatedAt, opening, discussion, closing });
  }
  async function addDecision() {
    const done = await perform("add_decision", { text: decisionText, responsible: decisionResponsible, dueDate: decisionDueDate });
    if (done) { setDecisionText(""); setDecisionResponsible(""); setDecisionDueDate(""); }
  }
  async function recordAttendance() {
    const done = await perform("record_attendance", {
      membershipId: selectedMember?.id ?? "", guestName: selectedMember ? "" : guestName,
      role: selectedMember?.position ?? guestRole, status: attendanceStatus, note: attendanceNote,
    });
    if (done) { setSelectedMember(null); setMemberQuery(""); setGuestName(""); setGuestRole(""); setAttendanceNote(""); }
  }

  function confirmStatus(next: "completed" | "cancelled") {
    Alert.alert(next === "completed" ? "Tandai rapat terlaksana?" : "Batalkan rapat?",
      next === "completed" ? "Notulen dapat difinalkan setelah ada isi atau keputusan." : "Rapat tetap akan tersimpan sebagai dibatalkan.",
      [{ text: "Kembali", style: "cancel" }, { text: next === "completed" ? "Tandai terlaksana" : "Batalkan", style: next === "cancelled" ? "destructive" : "default", onPress: () => void perform("status", { next }) }]);
  }
  function confirmFinalize() {
    Alert.alert("Finalkan notulen?", "Revisi ini akan terkunci. Perubahan berikutnya harus dibuat sebagai revisi baru; isi final lama tetap tersimpan.",
      [{ text: "Periksa lagi", style: "cancel" }, { text: "Finalkan notulen", onPress: () => void perform("finalize_minutes", {}) }]);
  }
  function confirmRevision() {
    Alert.alert("Buat revisi notulen?", "Isi dan keputusan terakhir akan disalin ke draf revisi baru; revisi final lama tidak diubah.",
      [{ text: "Batal", style: "cancel" }, { text: "Buat revisi", onPress: () => void perform("create_minutes_revision", {}) }]);
  }

  if (authStatus === "signed-out") return <Redirect href="/login" />;
  if (!id) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Detail rapat" onBack={() => router.back()} /><ErrorNotice message="ID rapat tidak valid." /></Screen>;
  if (!canRead) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Detail rapat" onBack={() => router.back()} /><Card tone="soft"><Text style={styles.title}>Akses tidak tersedia</Text></Card></Screen>;

  const minutesDraft = data?.minutes?.status === "draft";
  const minutesFinal = data?.minutes?.status === "final";
  const meeting = data?.meeting;
  return <Screen refreshing={loading} onRefresh={() => void load()}>
    <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Detail rapat" subtitle="Daftar hadir, catatan notulen, dan keputusan." onBack={() => router.back()} />
    {!!error && <ErrorNotice message={error} />}
    {!!success && <Card tone="soft"><Text style={styles.success}>{success}</Text></Card>}
    {loading && !data ? <Card><ActivityIndicator color={theme.color.forest} /></Card> : null}
    {meeting && data ? <>
      <Card style={styles.card}>
        <View style={styles.heading}><View style={styles.flex}><Text style={styles.reference}>{meeting.referenceNo}</Text><Text style={styles.title}>{meeting.title}</Text></View><BadgePill label={meeting.status === "scheduled" ? "Terjadwal" : meeting.status === "completed" ? "Terlaksana" : "Dibatalkan"} tone={meeting.status === "completed" ? "success" : meeting.status === "scheduled" ? "info" : "neutral"} /></View>
        <Text style={styles.meta}>{dateLabel(meeting.date)}{meeting.timeLabel ? ` · ${meeting.timeLabel}` : ""}</Text>
        {meeting.location ? <Text style={styles.meta}>{meeting.location}</Text> : null}
        {meeting.unitName ? <Text style={styles.meta}>Lingkup: {meeting.unitName}</Text> : null}
        {meeting.description ? <Text style={styles.copy}>{meeting.description}</Text> : null}
        {meeting.status === "scheduled" && data.capabilities.status ? <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => confirmStatus("completed")} disabled={busy !== ""} style={styles.primarySmall}><Text style={styles.primaryText}>Tandai terlaksana</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => confirmStatus("cancelled")} disabled={busy !== ""} style={styles.cancelSmall}><Text style={styles.cancelText}>Batalkan rapat</Text></Pressable>
        </View> : null}
      </Card>

      <SectionHeader title="Notulen" subtitle="Teks biasa disimpan per revisi; finalisasi mengunci catatan internal, bukan tanda tangan pejabat." />
      <Card style={styles.card}>
        <View style={styles.heading}><Text style={styles.sectionTitle}>{data.minutes ? `Revisi ${data.minutes.revisionNo}` : "Belum ada draf"}</Text><BadgePill label={minutesFinal ? "Final · terkunci" : minutesDraft ? "Draf" : "Belum dibuat"} tone={minutesFinal ? "success" : "warning"} /></View>
        {minutesFinal && data.minutes ? <>
          <Text style={styles.label}>Pembukaan</Text><Text selectable style={styles.readText}>{data.minutes.opening || "—"}</Text>
          <Text style={styles.label}>Pokok pembahasan</Text><Text selectable style={styles.readText}>{data.minutes.discussion || "—"}</Text>
          <Text style={styles.label}>Penutup</Text><Text selectable style={styles.readText}>{data.minutes.closing || "—"}</Text>
          <Text style={styles.meta}>Penyusun: {data.minutes.preparedBy || "—"}</Text>
          {data.capabilities.minutes && meeting.status !== "cancelled" ? <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={confirmRevision} style={styles.secondary}><Text style={styles.secondaryText}>Buat revisi baru dari salinan final</Text></Pressable> : null}
        </> : minutesDraft && data.capabilities.minutes ? <>
          <Text style={styles.label}>Pembukaan</Text><TextInput value={opening} onChangeText={setOpening} maxLength={10000} multiline style={[styles.input, styles.textarea]} placeholder="Pimpinan rapat, waktu pembukaan, dan pengantar." />
          <Text style={styles.label}>Pokok pembahasan</Text><TextInput value={discussion} onChangeText={setDiscussion} maxLength={30000} multiline style={[styles.input, styles.largeTextarea]} placeholder="Ringkasan pembahasan, laporan, dan hal yang ditindaklanjuti." />
          <Text style={styles.label}>Penutup</Text><TextInput value={closing} onChangeText={setClosing} maxLength={10000} multiline style={[styles.input, styles.textarea]} placeholder="Catatan penutup dan waktu rapat selesai." />
          <Text style={styles.meta}>Penyusun: {data.minutes?.preparedBy || identity?.name || "Sekretariat"}</Text>
          <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => void saveMinutes()} style={[styles.primary, busy === "save_minutes" && styles.disabled]}>{busy === "save_minutes" ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}<Text style={styles.primaryText}>Simpan draf notulen</Text></Pressable>
          {meeting.status === "completed" ? <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={confirmFinalize} style={[styles.finalize, busy === "finalize_minutes" && styles.disabled]}>{busy === "finalize_minutes" ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}<Text style={styles.primaryText}>Finalkan revisi notulen</Text></Pressable> : <Text style={styles.hint}>Rapat perlu ditandai terlaksana sebelum notulen dapat difinalkan.</Text>}
        </> : <Text style={styles.muted}>Notulen tidak dapat diedit pada akun atau status rapat ini.</Text>}
      </Card>

      <SectionHeader title="Keputusan rapat" subtitle={`${data.decisions.length} keputusan pada revisi ini.`} />
      <Card style={styles.card}>
        {data.decisions.length ? data.decisions.map((decision) => <View key={decision.id} style={styles.decision}>
          <BadgePill label={String(decision.orderNo).padStart(2, "0")} tone="neutral" />
          <View style={styles.flex}><Text selectable style={styles.readText}>{decision.text}</Text><Text style={styles.meta}>{decision.responsible ? `PIC ${decision.responsible} · ` : ""}{decision.dueDate ? `Tenggat ${decision.dueDate} · ` : ""}{DECISION_STATUS[decision.status]}</Text></View>
        </View>) : <Text style={styles.muted}>Belum ada keputusan yang dicatat.</Text>}
        {minutesDraft && data.capabilities.minutes ? <>
          <Text style={styles.label}>Keputusan / tindak lanjut *</Text><TextInput value={decisionText} onChangeText={setDecisionText} maxLength={3000} multiline style={[styles.input, styles.textarea]} placeholder="Tuliskan keputusan yang disepakati." />
          <Text style={styles.label}>Penanggung jawab</Text><TextInput value={decisionResponsible} onChangeText={setDecisionResponsible} maxLength={160} style={styles.input} placeholder="Nama atau bidang" />
          <Text style={styles.label}>Tenggat (opsional)</Text><TextInput value={decisionDueDate} onChangeText={setDecisionDueDate} maxLength={10} style={styles.input} placeholder="YYYY-MM-DD" />
          <Pressable accessibilityRole="button" disabled={busy !== ""} onPress={() => void addDecision()} style={styles.secondary}><Text style={styles.secondaryText}>Tambahkan keputusan ke draf</Text></Pressable>
        </> : null}
      </Card>

      <SectionHeader title="Daftar hadir" subtitle={`${data.attendance.length} catatan · pencatatan oleh petugas Sekretariat.`} />
      <Card tone="soft" style={styles.card}><Text style={styles.hint}>{data.notice}</Text></Card>
      {data.attendance.length ? <Card style={styles.card}>{data.attendance.map((person) => <View key={person.id} style={styles.attendee}>
        <View style={styles.flex}><Text style={styles.attendeeName}>{person.displayName}</Text><Text style={styles.meta}>{person.role || (person.membershipId ? "Anggota" : "Tamu")}{person.note ? ` · ${person.note}` : ""}{person.signatureRecorded ? " · tanda tangan tercatat pada sumber lain" : ""}</Text></View>
        <BadgePill label={ATTENDANCE_LABEL[person.status]} tone={person.status === "hadir" ? "success" : person.status === "sakit" ? "warning" : "neutral"} />
      </View>)}</Card> : null}
      {data.capabilities.attendance && meeting.status !== "cancelled" ? <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Catat kehadiran</Text>
        <Text style={styles.hint}>Catatan ini tidak merekam tanda tangan peserta dan bukan bukti kehadiran independen.</Text>
        <Text style={styles.label}>Cari anggota</Text><TextInput value={memberQuery} onChangeText={(value) => { setMemberQuery(value); setSelectedMember(null); }} maxLength={100} style={styles.input} placeholder="Nama atau nomor anggota; atau kosongkan untuk tamu" />
        {!selectedMember && memberQuery.trim() ? <View style={styles.memberResults}>{filteredMembers.map((member) => <Pressable key={member.id} onPress={() => { setSelectedMember(member); setMemberQuery(member.name); setGuestName(""); }} style={styles.memberOption}><Text style={styles.attendeeName}>{member.name}</Text><Text style={styles.meta}>{member.memberNumber ? `${member.memberNumber} · ` : ""}{member.position || member.status}</Text></Pressable>)}{filteredMembers.length === 0 ? <Text style={styles.meta}>Anggota tidak ditemukan; hapus pencarian untuk mencatat tamu.</Text> : null}</View> : null}
        {selectedMember ? <View style={styles.selected}><Text style={styles.attendeeName}>{selectedMember.name}</Text><Pressable onPress={() => { setSelectedMember(null); setMemberQuery(""); }}><Text style={styles.secondaryText}>Ganti</Text></Pressable></View> : !memberQuery.trim() ? <>
          <Text style={styles.label}>Nama tamu *</Text><TextInput value={guestName} onChangeText={setGuestName} maxLength={160} style={styles.input} placeholder="Nama tamu" />
          <Text style={styles.label}>Peran tamu</Text><TextInput value={guestRole} onChangeText={setGuestRole} maxLength={160} style={styles.input} placeholder="Undangan / narasumber" />
        </> : null}
        <Text style={styles.label}>Status</Text><View style={styles.choices}>{ATTENDANCE_OPTIONS.map((option) => <Pressable key={option.key} onPress={() => setAttendanceStatus(option.key)} style={[styles.choice, attendanceStatus === option.key && styles.choiceActive]}><Text style={[styles.choiceText, attendanceStatus === option.key && styles.choiceTextActive]}>{option.label}</Text></Pressable>)}</View>
        <Text style={styles.label}>Catatan (opsional)</Text><TextInput value={attendanceNote} onChangeText={setAttendanceNote} maxLength={1000} style={styles.input} placeholder="Catatan singkat" />
        <Pressable accessibilityRole="button" disabled={busy !== "" || (!selectedMember && guestName.trim().length < 2)} onPress={() => void recordAttendance()} style={[styles.primary, busy === "record_attendance" && styles.disabled]}>{busy === "record_attendance" ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}<Text style={styles.primaryText}>Simpan catatan kehadiran</Text></Pressable>
      </Card> : null}
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  card: { padding: 14, marginBottom: 10 }, heading: { flexDirection: "row", alignItems: "flex-start", gap: 8 }, flex: { flex: 1 }, reference: { color: theme.color.primary, fontSize: 10, fontWeight: "800" }, title: { color: theme.color.ink, fontSize: 14, lineHeight: 19, fontWeight: "800", marginTop: 4 }, sectionTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" }, meta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 5 }, copy: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 16, marginTop: 8 }, muted: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 8 }, hint: { color: theme.color.muted, fontSize: 10, lineHeight: 15 }, success: { color: theme.color.forest, fontSize: 10, lineHeight: 16, fontWeight: "700" },
  label: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginTop: 11, marginBottom: 5 }, input: { minHeight: 40, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 10, paddingVertical: 8, fontSize: 11 }, textarea: { minHeight: 74, textAlignVertical: "top" }, largeTextarea: { minHeight: 150, textAlignVertical: "top" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 }, primarySmall: { minHeight: 37, justifyContent: "center", borderRadius: 9, backgroundColor: theme.color.forest, paddingHorizontal: 11 }, primary: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, backgroundColor: theme.color.forest, paddingHorizontal: 12, marginTop: 12 }, finalize: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, backgroundColor: "#244E77", paddingHorizontal: 12, marginTop: 8 }, primaryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", textAlign: "center" }, secondary: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, paddingHorizontal: 10, marginTop: 10 }, secondaryText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" }, cancelSmall: { minHeight: 37, justifyContent: "center", borderRadius: 9, backgroundColor: "#FFF7F6", paddingHorizontal: 11 }, cancelText: { color: theme.color.danger, fontSize: 9, fontWeight: "800" }, disabled: { opacity: 0.65 },
  decision: { flexDirection: "row", alignItems: "flex-start", gap: 9, borderBottomWidth: 1, borderBottomColor: theme.color.border, paddingVertical: 10 }, readText: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 16 }, attendee: { flexDirection: "row", gap: 8, alignItems: "center", borderBottomWidth: 1, borderBottomColor: theme.color.border, paddingVertical: 9 }, attendeeName: { color: theme.color.ink, fontSize: 10, fontWeight: "800" }, choices: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, choice: { borderWidth: 1, borderColor: theme.color.border, borderRadius: 999, backgroundColor: "#FFFFFF", paddingHorizontal: 9, paddingVertical: 7 }, choiceActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft }, choiceText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" }, choiceTextActive: { color: theme.color.forest }, memberResults: { borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, marginTop: 6, overflow: "hidden" }, memberOption: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.color.border }, selected: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, backgroundColor: theme.color.primarySoft, padding: 10, marginTop: 6 },
});
