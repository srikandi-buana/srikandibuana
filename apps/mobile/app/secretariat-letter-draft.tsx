import { useCallback, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasPermission, mobileApi, MobileApiError } from "@/api";
import { AppIcon } from "@/icons";
import { theme } from "@/theme";
import { BadgePill, Card, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type TemplateField = { key: string; label: string; type: "text" | "date" | "time" | "textarea"; required: boolean; maxLength: number; placeholder: string; rows?: number };
type TemplateSection = { title: string; fields: string[] };
type DraftData = {
  ok: true;
  source: { id: string; referenceNo: string; version: string; direction: "keluar"; number: string | null; subject: string; counterpart: string; date: string; assignee: string };
  template: { code: string; name: string; purpose: string; category: string; documentHeading: string; fields: TemplateField[]; sections: TemplateSection[] };
  organization: { legalName: string; shortName: string; address: string | null };
  initialValues: Record<string, string>;
  distribution: { recipients: string; channel: "internal_review" | "manual"; note: string };
  document: { id: string; referenceNo: string; title: string; number: string | null; date: string; ownerLabel: string; visibility: "internal" | "terbatas"; status: "draft" | "final"; revisionNo: number } | null;
  capabilities: { generate: boolean; revise: boolean };
};
type Distribution = DraftData["distribution"];

function today() { return new Date().toISOString().slice(0, 10); }

export default function SecretariatLetterDraftScreen() {
  const { status: authStatus, identity, refresh } = useAuth();
  const { letterId: rawId } = useLocalSearchParams<{ letterId?: string | string[] }>();
  const letterId = Array.isArray(rawId) ? rawId[0] : rawId ?? "";
  const canGenerate = hasPermission(identity, "secretariat:documents:write");
  const [data, setData] = useState<DraftData | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("");
  const [number, setNumber] = useState("");
  const [documentDate, setDocumentDate] = useState(today());
  const [ownerLabel, setOwnerLabel] = useState("");
  const [visibility, setVisibility] = useState<"internal" | "terbatas">("internal");
  const [distribution, setDistribution] = useState<Distribution>({ recipients: "", channel: "internal_review", note: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!letterId) { setError("ID surat keluar tidak tersedia."); setLoading(false); return; }
    if (!canGenerate) return;
    setLoading(true); setError("");
    try {
      const result = await mobileApi<DraftData>(`/api/mobile/secretariat/letters/${letterId}/draft`);
      setData(result);
      setFields(result.initialValues);
      setTitle(result.document?.title ?? result.source.subject);
      setNumber(result.document?.number ?? result.source.number ?? "");
      setDocumentDate(result.document?.date ?? result.source.date ?? today());
      setOwnerLabel(result.document?.ownerLabel ?? result.source.assignee);
      setVisibility(result.document?.visibility ?? "internal");
      setDistribution(result.distribution);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Data naskah belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [canGenerate, letterId, refresh]);

  useFocusEffect(useCallback(() => {
    if (authStatus === "signed-in" && canGenerate) void load();
  }, [authStatus, canGenerate, load]));

  async function saveDraft() {
    if (!data || saving) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; document: { id: string; reference_no: string; revision_no: number; operation: "created" | "revised" }; pesan: string }>(
        `/api/mobile/secretariat/letters/${data.source.id}/draft`,
        { method: "POST", body: JSON.stringify({
          sourceVersion: data.source.version,
          documentId: data.document?.id ?? null,
          expectedRevision: data.document?.revisionNo ?? null,
          title, number, documentDate, ownerLabel, visibility, fields, distribution,
        }) },
      );
      setSuccess(`${result.pesan} Referensi ${result.document.reference_no} · revisi ${result.document.revision_no}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Draf naskah belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSaving(false); }
  }

  if (authStatus === "signed-out") return <Redirect href="/login" />;
  if (!canGenerate) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Penyusunan naskah" onBack={() => router.back()} /><Card><Text style={styles.title}>Izin penyusunan dokumen diperlukan</Text><Text style={styles.note}>Akun ini memerlukan izin secretariat:documents:write.</Text></Card></Screen>;

  const fieldDefinitions = new Map((data?.template.fields ?? []).map((field) => [field.key, field]));
  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Draf surat keluar" subtitle="Isi dan tinjau naskah sebelum pemeriksaan dan pengesahan." onBack={() => router.back()} />
      {loading && !data ? <LoadingState label="Memuat sumber surat dan template…" /> : null}
      {!!error && <ErrorNotice message={error} />}
      {!!success && <Card tone="soft"><Text style={styles.successText}>{success}</Text></Card>}
      {data ? <>
        <Card tone="soft" style={styles.sourceCard}>
          <Text style={styles.eyebrow}>SUMBER REGISTER · {data.source.referenceNo}</Text>
          <Text style={styles.sourceTitle}>{data.source.subject}</Text>
          <Text style={styles.note}>Tujuan: {data.source.counterpart} · tanggal surat {data.source.date}</Text>
          <Text style={styles.note}>Data sumber diverifikasi ulang saat menyimpan. Perubahan sumber akan meminta Anda memuat ulang.</Text>
        </Card>
        <SectionHeader title="Identitas draf" subtitle="Nomor resmi tidak dibuat otomatis. Hasil disimpan sebagai draf pada Register Dokumen." />
        {data.document ? <Card tone="soft" style={styles.sourceCard}><Text style={styles.eyebrow}>{data.document.referenceNo} · REVISI {data.document.revisionNo} · {data.document.status.toUpperCase()}</Text><Text style={styles.note}>Simpan perubahan akan menambah versi baru; versi sebelumnya tetap tersimpan. Jika mengubah naskah final, statusnya kembali menjadi draf.</Text></Card> : null}
        <Card style={styles.formCard}>
          <Text style={styles.label}>Judul dokumen *</Text><TextInput value={title} onChangeText={setTitle} maxLength={300} style={styles.input} placeholder="Judul surat" />
          <Text style={styles.label}>Nomor resmi (opsional)</Text><TextInput value={number} onChangeText={setNumber} maxLength={100} style={styles.input} placeholder="Diisi sesuai ketentuan penomoran" />
          <Text style={styles.label}>Tanggal dokumen *</Text><TextInput value={documentDate} onChangeText={setDocumentDate} maxLength={10} style={styles.input} placeholder="YYYY-MM-DD" autoCapitalize="none" />
          <Text style={styles.label}>Penanggung jawab / penyusun *</Text><TextInput value={ownerLabel} onChangeText={setOwnerLabel} maxLength={160} style={styles.input} />
          <Text style={styles.label}>Klasifikasi akses</Text>
          <View style={styles.choiceRow}>{(["internal", "terbatas"] as const).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: visibility === item }} onPress={() => setVisibility(item)} style={[styles.choice, visibility === item && styles.choiceActive]}><Text style={[styles.choiceText, visibility === item && styles.choiceTextActive]}>{item === "internal" ? "Internal" : "Terbatas"}</Text></Pressable>)}</View>
          <Text style={styles.note}>Akses terbatas hanya dapat dipilih pengurus berwenang. Nama penerima di bawah bukan pemberian akses.</Text>
        </Card>
        <SectionHeader title="Rencana penanganan hasil" subtitle="Generator menyimpan draf; tidak mengirim surat atau membagikan akses kepada penerima." />
        <Card style={styles.formCard}>
          <Text style={styles.label}>Penerima untuk pemeriksaan / penyerahan *</Text><TextInput value={distribution.recipients} onChangeText={(value) => setDistribution((current) => ({ ...current, recipients: value }))} maxLength={1500} multiline style={[styles.input, styles.multiline]} placeholder="Nama, jabatan, atau instansi tujuan" />
          <Text style={styles.label}>Cara penanganan</Text>
          <View style={styles.choiceRow}>{([{ key: "internal_review", label: "Periksa internal" }, { key: "manual", label: "Serah manual" }] as const).map((item) => <Pressable key={item.key} onPress={() => setDistribution((current) => ({ ...current, channel: item.key }))} style={[styles.choice, distribution.channel === item.key && styles.choiceActive]}><Text style={[styles.choiceText, distribution.channel === item.key && styles.choiceTextActive]}>{item.label}</Text></Pressable>)}</View>
          <Text style={styles.label}>Petunjuk penyerahan (opsional)</Text><TextInput value={distribution.note} onChangeText={(value) => setDistribution((current) => ({ ...current, note: value }))} maxLength={1500} multiline style={[styles.input, styles.multiline]} placeholder="Catatan internal" />
        </Card>
        <SectionHeader title={data.template.name} subtitle="Isi berdasarkan keterangan dan keputusan yang sudah diverifikasi." />
        {data.template.sections.map((section, index) => <Card key={section.title} style={styles.formCard}>
          <Text style={styles.sectionTitle}>{index + 1}. {section.title}</Text>
          {section.fields.map((key) => {
            const field = fieldDefinitions.get(key);
            if (!field) return null;
            const multiline = field.type === "textarea";
            return <View key={field.key}>
              <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
              <TextInput value={fields[field.key] ?? ""} onChangeText={(value) => setFields((current) => ({ ...current, [field.key]: value }))} maxLength={field.maxLength} placeholder={field.placeholder} style={[styles.input, multiline && styles.multiline]} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} autoCapitalize="sentences" />
            </View>;
          })}
        </Card>)}
        <SectionHeader title="Tinjau isi draf" subtitle="Pratinjau ringkas sebelum disimpan. Naskah masih memerlukan pemeriksaan serta pengesahan sesuai kewenangan." />
        <Card style={styles.previewCard}>
          <Text style={styles.previewOrganization}>{data.organization.legalName}</Text>
          {!!data.organization.address && <Text style={styles.note}>{data.organization.address}</Text>}
          <Text style={styles.previewHeading}>{data.template.documentHeading}</Text>
          <Text style={styles.previewTitle}>{title || "Judul surat"}</Text>
          <Text style={styles.note}>Kepada: {fields.tujuan || "—"} · Perihal: {fields.perihal || "—"}</Text>
          {data.template.sections.map((section) => <View key={section.title} style={styles.previewSection}>
            {section.fields.map((key) => {
              const definition = fieldDefinitions.get(key);
              const value = fields[key]?.trim();
              if (!definition || !value) return null;
              return <View key={key} style={styles.previewField}><Text style={styles.previewLabel}>{definition.label}</Text><Text style={styles.previewValue}>{value}</Text></View>;
            })}
          </View>)}
          <Text style={styles.note}>Penanggung jawab: {ownerLabel || "—"} · Penerima rencana: {distribution.recipients || "—"}</Text>
        </Card>
        <View style={styles.warning}><AppIcon name="info" color={theme.color.forest} size={16} /><Text style={styles.note}>Draf tidak ditandatangani, tidak difinalkan, dan tidak dikirim otomatis. Nomor resmi harus ditetapkan organisasi.</Text></View>
        <Pressable accessibilityRole="button" disabled={saving || loading} onPress={() => void saveDraft()} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, (saving || loading) && styles.disabled]}>
          {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}<Text style={styles.saveButtonText}>{saving ? "Menyimpan draf…" : data.document ? "Simpan sebagai revisi draf" : "Simpan draf di Register Dokumen"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>Kembali ke register surat</Text></Pressable>
      </> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sourceCard: { marginBottom: 12 },
  formCard: { marginBottom: 12, gap: 9 },
  previewCard: { marginBottom: 12, padding: 18 },
  eyebrow: { color: theme.color.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginBottom: 6 },
  sourceTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginBottom: 5 },
  title: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginBottom: 6 },
  note: { color: theme.color.muted, fontSize: 11, lineHeight: 17 },
  successText: { color: theme.color.forest, fontWeight: "700", fontSize: 12, lineHeight: 18 },
  label: { color: theme.color.ink, fontSize: 11, fontWeight: "700", marginTop: 7 },
  input: { minHeight: 43, borderWidth: 1, borderColor: theme.color.border, borderRadius: 9, backgroundColor: "#FFFFFF", paddingHorizontal: 11, paddingVertical: 9, color: theme.color.ink, fontSize: 13 },
  multiline: { minHeight: 78, textAlignVertical: "top" },
  choiceRow: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  choice: { minHeight: 38, borderWidth: 1, borderColor: theme.color.border, borderRadius: 9, paddingHorizontal: 11, justifyContent: "center", backgroundColor: "#FFFFFF" },
  choiceActive: { borderColor: theme.color.forest, backgroundColor: "#EDF4E8" },
  choiceText: { fontSize: 10, color: theme.color.muted, fontWeight: "700" },
  choiceTextActive: { color: theme.color.forest },
  sectionTitle: { color: theme.color.forest, fontSize: 12, fontWeight: "800", marginBottom: 5 },
  previewOrganization: { color: theme.color.ink, fontSize: 15, fontWeight: "800", textAlign: "center" },
  previewHeading: { color: theme.color.ink, fontSize: 14, fontWeight: "800", textAlign: "center", marginTop: 17 },
  previewTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "700", textAlign: "center", marginTop: 4, marginBottom: 12 },
  previewSection: { borderTopWidth: 1, borderColor: theme.color.border, paddingTop: 8, marginTop: 8, gap: 6 },
  previewField: { gap: 2 },
  previewLabel: { color: theme.color.muted, fontSize: 9, fontWeight: "700" },
  previewValue: { color: theme.color.ink, fontSize: 11, lineHeight: 16 },
  warning: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, padding: 12, marginBottom: 12 },
  saveButton: { minHeight: 48, borderRadius: 11, backgroundColor: theme.color.forest, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, marginVertical: 4, paddingHorizontal: 12 },
  saveButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
  backButton: { minHeight: 42, alignItems: "center", justifyContent: "center" },
  backText: { color: theme.color.forest, fontSize: 11, fontWeight: "700" },
});
