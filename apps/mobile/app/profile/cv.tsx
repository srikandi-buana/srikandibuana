import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Card, ErrorNotice, LoadingState, PageHeader, PrimaryButton, Screen, SectionHeader } from "@/ui";

type Education = { institution: string; level: string; fieldOfStudy: string; startYear: string; endYear: string; notes: string };
type Experience = { organizationName: string; roleTitle: string; kind: string; description: string; startYear: string; endYear: string };
type Cv = { summary: string; educations: Education[]; experiences: Experience[]; skills: string[] };
type ApiEducation = Omit<Education, "startYear" | "endYear"> & { startYear: number | null; endYear: number | null };
type ApiExperience = Omit<Experience, "startYear" | "endYear"> & { startYear: number | null; endYear: number | null };
type Payload = { ok: true; cv: { summary: string; educations: ApiEducation[]; experiences: ApiExperience[]; skills: string[] } };
const blankEducation = (): Education => ({ institution: "", level: "", fieldOfStudy: "", startYear: "", endYear: "", notes: "" });
const blankExperience = (): Experience => ({ organizationName: "", roleTitle: "", kind: "pekerjaan", description: "", startYear: "", endYear: "" });
const year = (value: string) => value.trim() ? Number(value.trim()) : null;

export default function ProfileCvScreen() {
  const { status, refresh } = useAuth();
  const [cv, setCv] = useState<Cv>({ summary: "", educations: [], experiences: [], skills: [] });
  const [skillsText, setSkillsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await mobileApi<Payload>("/api/mobile/profile/cv");
      const next: Cv = {
        summary: result.cv.summary ?? "",
        educations: result.cv.educations.map((item) => ({ ...item, startYear: item.startYear?.toString() ?? "", endYear: item.endYear?.toString() ?? "" })),
        experiences: result.cv.experiences.map((item) => ({ ...item, startYear: item.startYear?.toString() ?? "", endYear: item.endYear?.toString() ?? "" })),
        skills: result.cv.skills ?? [],
      };
      setCv(next); setSkillsText(next.skills.join(", "));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CV pribadi belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);
  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  function updateEducation(index: number, field: keyof Education, value: string) {
    setCv((current) => ({ ...current, educations: current.educations.map((item, i) => i === index ? { ...item, [field]: value } : item) }));
  }
  function updateExperience(index: number, field: keyof Experience, value: string) {
    setCv((current) => ({ ...current, experiences: current.experiences.map((item, i) => i === index ? { ...item, [field]: value } : item) }));
  }
  async function save() {
    if (saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/profile/cv", {
        method: "PUT",
        body: JSON.stringify({
          summary: cv.summary,
          educations: cv.educations.map(({ startYear, endYear, ...item }) => ({ ...item, startYear: year(startYear), endYear: year(endYear) })),
          experiences: cv.experiences.map(({ startYear, endYear, ...item }) => ({ ...item, startYear: year(startYear), endYear: year(endYear) })),
          skills: skillsText.split(",").map((item) => item.trim()).filter(Boolean),
        }),
      });
      setMessage(result.pesan); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CV belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSaving(false); }
  }

  return <Screen>
    <PageHeader eyebrow="PROFIL LENGKAP" title="Tentang & CV" subtitle="Kelola ringkasan, pendidikan, pengalaman, dan keterampilan milik Anda." onBack={() => router.back()} />
    {loading ? <LoadingState label="Memuat CV..." /> : <>
      <SectionHeader title="Ringkasan diri" subtitle="Maksimal 2.000 karakter." />
      <Card style={styles.card}><TextInput value={cv.summary} onChangeText={(summary) => setCv((current) => ({ ...current, summary }))} maxLength={2000} multiline textAlignVertical="top" placeholder="Ceritakan pengalaman, kontribusi, atau tujuan Anda..." placeholderTextColor={theme.color.muted} style={[styles.input, styles.summaryInput]} /><Text style={styles.counter}>{cv.summary.length}/2000</Text></Card>

      <SectionHeader title="Pendidikan" subtitle="Maksimal 20 catatan; institusi wajib diisi." />
      {cv.educations.map((item, index) => <Card key={`edu-${index}`} style={styles.card}>
        <View style={styles.cardHeader}><Text style={styles.cardTitle}>Pendidikan {index + 1}</Text><Pressable onPress={() => setCv((current) => ({ ...current, educations: current.educations.filter((_, i) => i !== index) }))}><Text style={styles.remove}>Hapus</Text></Pressable></View>
        <Field label="Institusi *" value={item.institution} onChange={(v) => updateEducation(index, "institution", v)} maxLength={160} />
        <Field label="Jenjang" value={item.level} onChange={(v) => updateEducation(index, "level", v)} maxLength={40} />
        <Field label="Bidang studi" value={item.fieldOfStudy} onChange={(v) => updateEducation(index, "fieldOfStudy", v)} maxLength={120} />
        <View style={styles.row}><Field label="Tahun mulai" value={item.startYear} onChange={(v) => updateEducation(index, "startYear", v)} maxLength={4} keyboardType="number-pad" /><Field label="Tahun selesai" value={item.endYear} onChange={(v) => updateEducation(index, "endYear", v)} maxLength={4} keyboardType="number-pad" /></View>
        <Field label="Catatan" value={item.notes} onChange={(v) => updateEducation(index, "notes", v)} maxLength={500} />
      </Card>)}
      {cv.educations.length < 20 ? <AddButton label="＋ Tambah pendidikan" onPress={() => setCv((current) => ({ ...current, educations: [...current.educations, blankEducation()] }))} /> : null}

      <SectionHeader title="Pengalaman" subtitle="Maksimal 30 pengalaman; organisasi wajib diisi." />
      {cv.experiences.map((item, index) => <Card key={`exp-${index}`} style={styles.card}>
        <View style={styles.cardHeader}><Text style={styles.cardTitle}>Pengalaman {index + 1}</Text><Pressable onPress={() => setCv((current) => ({ ...current, experiences: current.experiences.filter((_, i) => i !== index) }))}><Text style={styles.remove}>Hapus</Text></Pressable></View>
        <Field label="Organisasi / tempat kerja *" value={item.organizationName} onChange={(v) => updateExperience(index, "organizationName", v)} maxLength={160} />
        <Field label="Jabatan" value={item.roleTitle} onChange={(v) => updateExperience(index, "roleTitle", v)} maxLength={120} />
        <Text style={styles.label}>Jenis pengalaman</Text>
        <View style={styles.kindRow}>{(["pekerjaan", "organisasi", "relawan", "lainnya"] as const).map((kind) => <Pressable key={kind} onPress={() => updateExperience(index, "kind", kind)} style={[styles.kind, item.kind === kind && styles.kindActive]}><Text style={[styles.kindText, item.kind === kind && styles.kindTextActive]}>{kind}</Text></Pressable>)}</View>
        <Field label="Deskripsi" value={item.description} onChange={(v) => updateExperience(index, "description", v)} maxLength={1000} multiline />
        <View style={styles.row}><Field label="Tahun mulai" value={item.startYear} onChange={(v) => updateExperience(index, "startYear", v)} maxLength={4} keyboardType="number-pad" /><Field label="Tahun selesai" value={item.endYear} onChange={(v) => updateExperience(index, "endYear", v)} maxLength={4} keyboardType="number-pad" /></View>
      </Card>)}
      {cv.experiences.length < 30 ? <AddButton label="＋ Tambah pengalaman" onPress={() => setCv((current) => ({ ...current, experiences: [...current.experiences, blankExperience()] }))} /> : null}

      <SectionHeader title="Keterampilan" subtitle="Pisahkan keterampilan dengan koma; maksimal 30." />
      <Card style={styles.card}><TextInput value={skillsText} onChangeText={setSkillsText} maxLength={2400} multiline placeholder="Contoh: komunikasi, pembukuan, budidaya kopi" placeholderTextColor={theme.color.muted} style={styles.input} /></Card>
      {!!error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {!!message ? <Text accessibilityRole="status" style={styles.success}>{message}</Text> : null}
      <PrimaryButton label={saving ? "Menyimpan..." : "Simpan CV"} onPress={() => void save()} disabled={saving} loading={saving} />
      <Text style={styles.note}>Data disimpan untuk profil Anda sendiri. Tahun harus empat digit, 1940–2100, dan tahun selesai tidak boleh mendahului tahun mulai.</Text>
    </>}
  </Screen>;
}

function Field({ label, value, onChange, maxLength, keyboardType, multiline }: { label: string; value: string; onChange: (value: string) => void; maxLength: number; keyboardType?: "number-pad"; multiline?: boolean }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChange} maxLength={maxLength} keyboardType={keyboardType} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} style={[styles.input, multiline && styles.multiline]} placeholder={label} placeholderTextColor={theme.color.muted} /></View>;
}
function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.addButton}><Text style={styles.addText}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  card: { gap: 10, marginBottom: 10 }, field: { flex: 1, gap: 5 }, label: { color: theme.color.ink, fontSize: 10, fontWeight: "800" },
  input: { minHeight: 42, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, color: theme.color.ink, backgroundColor: "#FBFDFC", fontSize: 11 },
  summaryInput: { minHeight: 120 }, multiline: { minHeight: 70, paddingVertical: 9 }, counter: { color: theme.color.muted, fontSize: 9, textAlign: "right" },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, cardTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "900" }, remove: { color: "#A93B35", fontSize: 10, fontWeight: "800", padding: 5 },
  row: { flexDirection: "row", gap: 9 }, kindRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, kind: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border }, kindActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest }, kindText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700", textTransform: "capitalize" }, kindTextActive: { color: "#fff" },
  addButton: { minHeight: 40, justifyContent: "center", alignItems: "center", borderWidth: 1, borderStyle: "dashed", borderColor: theme.color.primary, borderRadius: 11, marginBottom: 8 }, addText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  success: { color: theme.color.forest, fontSize: 12, marginBottom: 10 }, note: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 10 },
});
