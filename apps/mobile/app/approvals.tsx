import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type FinanceApproval = {
  id: string;
  reference_no: string;
  journal_date: string;
  description: string;
  source_type: string;
  total_debit: string;
  total_credit: string;
  creator_name: string;
  submitted_at: string;
  created_by: string;
};

type MembershipApproval = {
  id: string;
  reference_no: string;
  applicant_name: string;
  phone: string;
  address: string;
  interest_area: string | null;
  experience_level: string | null;
  message: string | null;
  status: "submitted" | "under_review";
  created_at: string;
  email: string | null;
  email_verified_at: string | null;
};

type WorkplanApproval = {
  id: string;
  reference_no: string;
  field_key: string;
  field_name: string;
  title: string;
  objective: string | null;
  period_start: string;
  period_end: string;
  creator_name: string;
  created_at: string;
  created_by: string;
};

type ApprovalKind = "finance" | "membership" | "workplan";
type ApprovalDecision = "under_review" | "approved" | "rejected";
type PendingDecision = {
  type: ApprovalKind;
  id: string;
  decision: ApprovalDecision;
  title: string;
  requiresReason: boolean;
};

type ApprovalPayload = {
  ok: true;
  finance: FinanceApproval[];
  memberships: MembershipApproval[];
  workplans: WorkplanApproval[];
  permissions: {
    canReadFinance: boolean;
    canReadMembership: boolean;
    canReadWorkplans: boolean;
    canReviewFinance: boolean;
    canReviewMembership: boolean;
    canApproveWorkplans: boolean;
  };
  errors: ("finance" | "membership" | "workplan")[];
};

const ERROR_LABEL: Record<ApprovalPayload["errors"][number], string> = {
  finance: "keuangan",
  membership: "keanggotaan",
  workplan: "rencana bidang",
};

function formatCurrency(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount)
    : "Nominal tidak tersedia";
}

function DecisionButton({ label, tone, onPress }: { label: string; tone: "primary" | "danger"; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.decisionButton, tone === "danger" ? styles.decisionDanger : styles.decisionPrimary, pressed && styles.pressed]}>
      <Text style={styles.decisionButtonText}>{label}</Text>
    </Pressable>
  );
}

export default function ApprovalsScreen() {
  const { status, refresh, identity } = useAuth();
  const [data, setData] = useState<ApprovalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await mobileApi<ApprovalPayload>("/api/mobile/approvals"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Antrean persetujuan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  function beginDecision(next: PendingDecision) {
    setPendingDecision(next);
    setReviewNote("");
    setActionError("");
    setActionMessage("");
  }

  async function submitDecision() {
    if (!pendingDecision || saving) return;
    const note = reviewNote.trim();
    const maxLength = pendingDecision.type === "finance" ? 2000 : 1000;
    if (pendingDecision.requiresReason && note.length < 3) {
      setActionError("Alasan wajib diisi minimal 3 karakter.");
      return;
    }
    if (note.length > maxLength) {
      setActionError(`Catatan maksimal ${maxLength} karakter.`);
      return;
    }

    setSaving(true);
    setActionError("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/approvals/decision", {
        method: "POST",
        body: JSON.stringify({
          type: pendingDecision.type,
          id: pendingDecision.id,
          decision: pendingDecision.decision,
          reviewNote: note,
        }),
      });
      setPendingDecision(null);
      setReviewNote("");
      setActionMessage(result.pesan || "Keputusan berhasil disimpan.");
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Keputusan belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  const total = (data?.finance.length ?? 0) + (data?.memberships.length ?? 0) + (data?.workplans.length ?? 0);

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <PageHeader
        eyebrow="PUSAT PEKERJAAN"
        title="Antrean persetujuan"
        subtitle="Tinjau dan putuskan antrean yang diizinkan untuk konteks aktif. Setiap keputusan dicatat oleh server."
        onBack={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/more")}
      />

      {loading && !data ? <LoadingState label="Memuat antrean resmi..." /> : null}
      {!!error && !data ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

      {data ? (
        <>
          <Card tone="forest" style={styles.summary}>
            <Text style={styles.summaryLabel}>{data.errors.length ? "ITEM BERHASIL DIMUAT" : "ITEM MENUNGGU"}</Text>
            <Text style={styles.summaryNumber}>{total}</Text>
            <Text style={styles.summaryBody}>Antrean hanya mencakup modul yang diizinkan untuk konteks aktif.</Text>
          </Card>
          {!!actionMessage ? <Card tone="soft" style={styles.actionNotice}><Text style={styles.actionNoticeText}>{actionMessage}</Text></Card> : null}

          {data.errors.length > 0 ? (
            <ErrorNotice message={`Sebagian sumber antrean tidak tersedia: ${data.errors.map((key) => ERROR_LABEL[key]).join(", ")}. Data tersebut tidak dihitung sebagai antrean kosong.`} onRetry={() => void load()} />
          ) : null}

          {data.permissions.canReadFinance ? (
            <>
              <SectionHeader title="Jurnal keuangan" subtitle={`${data.finance.length} menunggu keputusan`} />
              {data.errors.includes("finance") ? null : data.finance.length ? data.finance.map((item) => (
                <Card key={item.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <Text style={styles.reference}>{item.reference_no}</Text>
                    <BadgePill label="Menunggu" tone="warning" />
                  </View>
                  <Text style={styles.itemTitle}>{item.description || "Jurnal tanpa uraian"}</Text>
                  <Text style={styles.itemMeta}>{item.journal_date} · Diajukan {item.submitted_at}</Text>
                  <Text style={styles.itemMeta}>Pengaju: {item.creator_name}</Text>
                  <View style={styles.amountRow}>
                    <Text style={styles.amountLabel}>Debit</Text><Text style={styles.amount}>{formatCurrency(item.total_debit)}</Text>
                  </View>
                  <View style={styles.amountRow}>
                    <Text style={styles.amountLabel}>Kredit</Text><Text style={styles.amount}>{formatCurrency(item.total_credit)}</Text>
                  </View>
                  {data.permissions.canReviewFinance && item.created_by !== identity?.userId ? (
                    <View style={styles.actionRow}>
                      <DecisionButton label="Setujui" tone="primary" onPress={() => beginDecision({ type: "finance", id: item.id, decision: "approved", title: item.reference_no, requiresReason: false })} />
                      <DecisionButton label="Tolak" tone="danger" onPress={() => beginDecision({ type: "finance", id: item.id, decision: "rejected", title: item.reference_no, requiresReason: true })} />
                    </View>
                  ) : (
                    <Text style={styles.viewOnly}>{item.created_by === identity?.userId ? "Pembuat jurnal tidak boleh memutuskan jurnalnya sendiri." : "Akun Anda memiliki akses baca, bukan kewenangan persetujuan jurnal."}</Text>
                  )}
                </Card>
              )) : <EmptyState icon="task" title="Tidak ada jurnal menunggu" body="Antrean keuangan yang dapat Anda akses sedang kosong." />}
            </>
          ) : null}

          {data.permissions.canReadMembership ? (
            <>
              <SectionHeader title="Keanggotaan" subtitle={`${data.memberships.length} menunggu peninjauan`} />
              {data.errors.includes("membership") ? null : data.memberships.length ? data.memberships.map((item) => (
                <Card key={item.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <Text style={styles.reference}>{item.reference_no}</Text>
                    <BadgePill label={item.status === "under_review" ? "Dalam peninjauan" : "Diajukan"} tone="warning" />
                  </View>
                  <Text style={styles.itemTitle}>{item.applicant_name}</Text>
                  <Text style={styles.itemMeta}>{item.email ?? "Email belum dicatat"} · {item.phone}</Text>
                  <Text style={styles.itemMeta}>{item.interest_area ?? "Minat belum dipilih"} · Diajukan {item.created_at}</Text>
                  <View style={styles.actionRow}>
                    {item.status === "submitted" ? <DecisionButton label="Mulai tinjau" tone="primary" onPress={() => beginDecision({ type: "membership", id: item.id, decision: "under_review", title: item.reference_no, requiresReason: false })} /> : null}
                    <DecisionButton label="Terima minat" tone="primary" onPress={() => beginDecision({ type: "membership", id: item.id, decision: "approved", title: item.reference_no, requiresReason: false })} />
                    <DecisionButton label="Tolak" tone="danger" onPress={() => beginDecision({ type: "membership", id: item.id, decision: "rejected", title: item.reference_no, requiresReason: false })} />
                  </View>
                  {item.status === "submitted" ? <Text style={styles.viewOnly}>Penerimaan menyiapkan keanggotaan berstatus menunggu verifikasi, sesuai alur web.</Text> : null}
                </Card>
              )) : <EmptyState icon="profile" title="Tidak ada pengajuan anggota" body="Antrean keanggotaan yang dapat Anda akses sedang kosong." />}
            </>
          ) : null}

          {data.permissions.canReadWorkplans ? (
            <>
              <SectionHeader title="Rencana kerja bidang" subtitle={`${data.workplans.length} menunggu keputusan`} />
              {data.errors.includes("workplan") ? null : data.workplans.length ? data.workplans.map((item) => (
                <Card key={item.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <Text style={styles.reference}>{item.reference_no}</Text>
                    <BadgePill label="Menunggu" tone="warning" />
                  </View>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemMeta}>{item.field_name} · {item.period_start} – {item.period_end}</Text>
                  <Text style={styles.itemMeta}>Pengaju: {item.creator_name} · {item.created_at}</Text>
                  {item.objective ? <Text style={styles.objective}>{item.objective}</Text> : null}
                  {data.permissions.canApproveWorkplans && item.created_by !== identity?.userId ? (
                    <View style={styles.actionRow}>
                      <DecisionButton label="Setujui rencana" tone="primary" onPress={() => beginDecision({ type: "workplan", id: item.id, decision: "approved", title: item.reference_no, requiresReason: true })} />
                    </View>
                  ) : (
                    <Text style={styles.viewOnly}>{item.created_by === identity?.userId ? "Pengaju rencana tidak boleh menyetujui rencananya sendiri." : "Akun Anda memiliki akses baca, bukan kewenangan persetujuan rencana."}</Text>
                  )}
                </Card>
              )) : <EmptyState icon="task" title="Tidak ada rencana menunggu" body="Antrean rencana bidang yang dapat Anda akses sedang kosong." />}
            </>
          ) : null}

          {total === 0 && data.errors.length === 0 ? (
            <Card style={styles.notice}><Text style={styles.noticeText}>Tidak ada item yang menunggu pada antrean yang diizinkan untuk akun ini.</Text></Card>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => router.push("/settings")} style={styles.helpLink}>
            <Text style={styles.helpText}>Antrean ditentukan oleh peran dan konteks aktif. Ganti konteks di Pengaturan bila akun memiliki penugasan lain.</Text>
          </Pressable>
        </>
      ) : null}
      <Modal visible={!!pendingDecision} transparent animationType="fade" onRequestClose={() => { if (!saving) setPendingDecision(null); }}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>KONFIRMASI KEPUTUSAN</Text>
            <Text style={styles.modalTitle}>
              {pendingDecision?.decision === "approved" ? "Setujui" : pendingDecision?.decision === "rejected" ? "Tolak" : "Mulai tinjau"} · {pendingDecision?.title}
            </Text>
            <Text style={styles.modalBody}>
              Keputusan akan disimpan ke sumber data resmi dan dicatat pada audit organisasi. Pastikan item dan catatan sudah benar.
            </Text>
            <Text style={styles.inputLabel}>{pendingDecision?.requiresReason ? "Alasan wajib (min. 3 karakter)" : "Catatan (opsional)"}</Text>
            <TextInput
              value={reviewNote}
              onChangeText={setReviewNote}
              editable={!saving}
              multiline
              maxLength={pendingDecision?.type === "finance" ? 2000 : 1000}
              placeholder={pendingDecision?.requiresReason ? "Tuliskan alasan keputusan..." : "Tambahkan catatan bila diperlukan..."}
              placeholderTextColor={theme.color.muted}
              style={styles.noteInput}
              textAlignVertical="top"
              accessibilityLabel="Catatan keputusan"
            />
            {!!actionError ? <Text accessibilityRole="alert" style={styles.actionError}>{actionError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable disabled={saving} onPress={() => setPendingDecision(null)} style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable disabled={saving} onPress={() => void submitDecision()} style={({ pressed }) => [styles.confirmButton, pressed && styles.pressed, saving && styles.disabledButton]}>
                <Text style={styles.confirmText}>{saving ? "Menyimpan..." : "Konfirmasi"}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { marginBottom: 8 },
  summaryLabel: { color: "rgba(255,255,255,0.76)", fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  summaryNumber: { color: "#fff", fontSize: 32, fontWeight: "900", marginTop: 5 },
  summaryBody: { color: "rgba(255,255,255,0.88)", fontSize: 12, lineHeight: 18, marginTop: 4 },
  itemCard: { marginBottom: 10 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  decisionButton: { minHeight: 40, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, borderRadius: 12 },
  decisionPrimary: { backgroundColor: theme.color.forest },
  decisionDanger: { backgroundColor: "#A93B35" },
  decisionButtonText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  itemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  reference: { color: theme.color.primary, fontSize: 11, fontWeight: "800", flex: 1 },
  itemTitle: { color: theme.color.ink, fontSize: 15, lineHeight: 21, fontWeight: "800", marginTop: 10 },
  itemMeta: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  amountRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: theme.color.border, marginTop: 9, paddingTop: 8 },
  amountLabel: { color: theme.color.muted, fontSize: 11 },
  amount: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  objective: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 8 },
  viewOnly: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 10, fontStyle: "italic" },
  notice: { marginTop: 14 },
  noticeText: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18 },
  helpLink: { paddingVertical: 14 },
  helpText: { color: theme.color.muted, fontSize: 11, lineHeight: 17, textAlign: "center" },
  actionNotice: { marginTop: 12 },
  actionNoticeText: { color: theme.color.forest, fontSize: 12, lineHeight: 18, fontWeight: "700" },
  modalOverlay: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(12,24,19,0.58)" },
  modalCard: { backgroundColor: theme.color.surface, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: theme.color.border },
  modalEyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.1 },
  modalTitle: { color: theme.color.ink, fontSize: 18, lineHeight: 25, fontWeight: "900", marginTop: 7 },
  modalBody: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 8 },
  inputLabel: { color: theme.color.ink, fontSize: 12, fontWeight: "800", marginTop: 16, marginBottom: 7 },
  noteInput: { minHeight: 100, maxHeight: 180, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, backgroundColor: "#FBFDFC", padding: 12, color: theme.color.ink, fontSize: 13, lineHeight: 19 },
  actionError: { color: "#A93B35", fontSize: 12, lineHeight: 17, marginTop: 8 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  cancelButton: { minHeight: 42, justifyContent: "center", paddingHorizontal: 15, borderRadius: 12, borderWidth: 1, borderColor: theme.color.border },
  cancelText: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  confirmButton: { minHeight: 42, justifyContent: "center", paddingHorizontal: 17, borderRadius: 12, backgroundColor: theme.color.forest },
  confirmText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  disabledButton: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
});
