import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasPermission, mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type Direction = "masuk" | "keluar";
type DirectionFilter = "semua" | Direction;
type LetterStatus = "baru" | "diproses" | "selesai";
type StatusFilter = "semua" | LetterStatus;
type SecretariatLetter = {
  id: string;
  referenceNo: string;
  version: string;
  direction: Direction;
  number: string | null;
  subject: string;
  counterpart: string;
  date: string;
  status: LetterStatus;
  assignee: string;
  documentId: string | null;
};
type LetterFields = { direction: Direction; subject: string; counterpart: string; number: string; assignee: string; letterDate: string };
type RegisterPayload = {
  ok: true;
  letters: SecretariatLetter[];
  total: number;
  page: { offset: number; limit: number; hasMore: boolean };
  filter: { direction: DirectionFilter; status: StatusFilter; query: string; limit: number };
  capabilities: { read: boolean; write: boolean; generate: boolean };
};

const DIRECTIONS: Array<{ key: DirectionFilter; label: string }> = [
  { key: "semua", label: "Semua" }, { key: "masuk", label: "Masuk" }, { key: "keluar", label: "Keluar" },
];
const STATUSES: Array<{ key: StatusFilter; label: string }> = [
  { key: "semua", label: "Semua status" }, { key: "baru", label: "Baru" },
  { key: "diproses", label: "Diproses" }, { key: "selesai", label: "Selesai" },
];
const STATUS_LABEL: Record<LetterStatus, string> = { baru: "Baru", diproses: "Diproses", selesai: "Selesai" };
const EMPTY_FIELDS = (name: string): LetterFields => ({ direction: "masuk", subject: "", counterpart: "", number: "", assignee: name || "Sekretariat", letterDate: "" });

function dateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export default function SecretariatLettersScreen() {
  const { status: authStatus, identity, refresh } = useAuth();
  const canRead = hasPermission(identity, "secretariat:read");
  const canWrite = hasPermission(identity, "secretariat:letters:write");
  const canGenerate = hasPermission(identity, "secretariat:documents:write");
  const [direction, setDirection] = useState<DirectionFilter>("semua");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("semua");
  const [queryDraft, setQueryDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [data, setData] = useState<RegisterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [success, setSuccess] = useState("");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [fields, setFields] = useState<LetterFields>(() => EMPTY_FIELDS(identity?.name ?? ""));
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState("");
  const [editing, setEditing] = useState<SecretariatLetter | null>(null);
  const [editFields, setEditFields] = useState<LetterFields | null>(null);
  const [editReason, setEditReason] = useState("");
  const [editError, setEditError] = useState("");
  const [actionBusyId, setActionBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError(""); setPageError(""); setData(null);
    try {
      const query = new URLSearchParams({ direction, status: statusFilter, limit: "100" });
      if (searchQuery) query.set("q", searchQuery);
      setData(await mobileApi<RegisterPayload>(`/api/mobile/secretariat/letters?${query.toString()}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Register surat belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [direction, refresh, searchQuery, statusFilter]);

  useFocusEffect(useCallback(() => {
    if (authStatus !== "signed-in" || !canRead) return;
    void load();
  }, [authStatus, canRead, load]));

  async function loadMore() {
    if (!data?.page.hasMore || loadingMore) return;
    setLoadingMore(true); setPageError("");
    const query = new URLSearchParams({ direction, status: statusFilter, limit: String(data.page.limit), offset: String(data.letters.length) });
    if (searchQuery) query.set("q", searchQuery);
    try {
      const next = await mobileApi<RegisterPayload>(`/api/mobile/secretariat/letters?${query.toString()}`);
      setData((current) => current ? { ...next, letters: [...current.letters, ...next.letters.filter((item) => !current.letters.some((existing) => existing.id === item.id))] } : next);
    } catch (cause) {
      setPageError(cause instanceof Error ? cause.message : "Surat berikutnya belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoadingMore(false); }
  }

  function setField<K extends keyof LetterFields>(key: K, value: LetterFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
  }
  function setEditField<K extends keyof LetterFields>(key: K, value: LetterFields[K]) {
    setEditFields((current) => current ? { ...current, [key]: value } : current);
  }

  async function registerLetter() {
    if (registerBusy) return;
    setRegisterBusy(true); setRegisterError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; letter: { reference_no: string }; pesan: string }>("/api/mobile/secretariat/letters", {
        method: "POST", body: JSON.stringify(fields),
      });
      setSuccess(`${result.pesan} Referensi ${result.letter.reference_no}. Nomor resmi tidak dibuat otomatis.`);
      setRegisterOpen(false);
      setFields(EMPTY_FIELDS(identity?.name ?? ""));
      await load();
    } catch (cause) {
      setRegisterError(cause instanceof Error ? cause.message : "Registrasi surat belum tersimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setRegisterBusy(false); }
  }

  function beginCorrection(letter: SecretariatLetter) {
    setEditing(letter);
    setEditFields({ direction: letter.direction, subject: letter.subject, counterpart: letter.counterpart, number: letter.number ?? "", assignee: letter.assignee, letterDate: letter.date });
    setEditReason(""); setEditError("");
  }

  async function saveCorrection() {
    if (!editing || !editFields || actionBusyId) return;
    setActionBusyId(editing.id); setEditError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/letters/${editing.id}`, {
        method: "PATCH", body: JSON.stringify({ action: "correct", version: editing.version, ...editFields, reason: editReason }),
      });
      setEditing(null); setEditFields(null); setSuccess(result.pesan); await load();
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Koreksi surat belum tersimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setActionBusyId(""); }
  }

  async function advanceLetter(letter: SecretariatLetter, next: "diproses" | "selesai") {
    if (actionBusyId) return;
    setActionBusyId(letter.id); setError(""); setSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/letters/${letter.id}`, {
        method: "PATCH", body: JSON.stringify({ action: "advance", next }),
      });
      setSuccess(result.pesan); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status surat belum dapat diperbarui.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setActionBusyId(""); }
  }

  function confirmAdvance(letter: SecretariatLetter) {
    const next = letter.status === "baru" ? "diproses" : "selesai";
    Alert.alert(
      next === "diproses" ? "Mulai tindak lanjut?" : "Tandai tindak lanjut selesai?",
      next === "selesai" ? "Status selesai mencatat tindak lanjut internal, bukan bukti surat telah diterima tujuan." : "Surat akan berpindah dari baru ke diproses.",
      [{ text: "Batal", style: "cancel" }, { text: next === "selesai" ? "Tandai selesai" : "Mulai proses", onPress: () => void advanceLetter(letter, next) }],
    );
  }

  if (authStatus === "signed-out") return <Redirect href="/login" />;
  if (!canRead) return <Screen><PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Surat masuk & keluar" onBack={() => router.back()} /><Card tone="soft"><Text style={styles.emptyTitle}>Akses register surat tidak tersedia</Text><Text style={styles.muted}>Pilih konteks organisasi yang memiliki izin baca Sekretariat.</Text></Card></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Surat masuk & keluar" subtitle="Register surat dan status tindak lanjut internal." onBack={() => router.back()} />
      <SectionHeader title="Register surat" subtitle="Registrasi internal tidak menetapkan nomor surat resmi." actionLabel="Dokumen" onAction={() => router.push("/secretariat" as never)} />
      {canWrite ? <Pressable accessibilityRole="button" onPress={() => { setRegisterError(""); setFields(EMPTY_FIELDS(identity?.name ?? "")); setRegisterOpen(true); }} style={({ pressed }) => [styles.registerButton, pressed && styles.pressed]}><AppIcon name="plus" color="#FFFFFF" size={16} /><Text style={styles.registerButtonText}>Registrasi surat</Text></Pressable> : null}

      {!!success && <Text accessibilityRole="status" style={styles.success}>{success}</Text>}
      <View style={styles.searchRow}>
        <TextInput value={queryDraft} onChangeText={setQueryDraft} onSubmitEditing={() => setSearchQuery(queryDraft.trim())} returnKeyType="search" maxLength={100} placeholder="Cari perihal, nomor, pihak…" style={styles.searchInput} accessibilityLabel="Cari register surat" />
        <Pressable accessibilityRole="button" onPress={() => setSearchQuery(queryDraft.trim())} style={styles.searchButton}><Text style={styles.searchButtonText}>Cari</Text></Pressable>
        {searchQuery ? <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => { setQueryDraft(""); setSearchQuery(""); }} style={styles.clearSearch}><Text style={styles.clearSearchText}>×</Text></Pressable> : null}
      </View>
      <View style={styles.filters}>{DIRECTIONS.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: direction === item.key }} onPress={() => setDirection(item.key)} style={[styles.filter, direction === item.key && styles.filterActive]}><Text style={[styles.filterText, direction === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
      <View style={styles.filters}>{STATUSES.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: statusFilter === item.key }} onPress={() => setStatusFilter(item.key)} style={[styles.statusFilter, statusFilter === item.key && styles.statusFilterActive]}><Text style={[styles.filterText, statusFilter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
      <Card tone="soft" style={styles.noticeCard}><Text style={styles.noticeText}>Status selesai mencatat tindak lanjut internal, bukan bukti surat diterima tujuan. Draf surat keluar dapat disusun oleh akun dengan izin dokumen; hasilnya tidak difinalkan atau dikirim otomatis.</Text></Card>
      {!!error && <ErrorNotice message={error} />}
      {loading && !data ? <LoadingState label="Memuat register surat…" /> : null}
      {!loading && !error && data?.letters.length === 0 ? <EmptyState title={searchQuery ? "Surat tidak ditemukan" : "Belum ada surat"} body={searchQuery ? "Tidak ada surat yang cocok. Ubah atau hapus pencarian." : "Registrasi surat masuk dan keluar yang terlihat pada organisasi akan muncul di sini."} /> : null}
      {data?.letters.map((letter) => (
        <Card key={letter.id} style={styles.letterCard}>
          <View style={styles.letterTitleRow}>
            <View style={styles.letterCopy}>
              <Text style={styles.reference}>{letter.referenceNo} · {letter.direction === "masuk" ? "MASUK" : "KELUAR"}</Text>
              <Text style={styles.letterTitle}>{letter.subject}</Text>
            </View>
            <BadgePill label={STATUS_LABEL[letter.status]} tone={letter.status === "selesai" ? "success" : letter.status === "diproses" ? "warning" : "neutral"} />
          </View>
          <Text style={styles.meta}>{letter.counterpart} · {dateLabel(letter.date)}</Text>
          <Text style={styles.meta}>{letter.number ? `Nomor resmi: ${letter.number}` : "Nomor resmi belum diisi"} · PIC {letter.assignee}</Text>
          <View style={styles.letterActions}>
            {canWrite && letter.status !== "selesai" ? <>
              <Pressable accessibilityRole="button" onPress={() => beginCorrection(letter)} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Koreksi data</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={!!actionBusyId} onPress={() => confirmAdvance(letter)} style={[styles.primaryAction, !!actionBusyId && styles.busy]}><Text style={styles.primaryActionText}>{actionBusyId === letter.id ? "Menyimpan…" : letter.status === "baru" ? "Mulai proses" : "Tandai selesai"}</Text></Pressable>
            </> : null}
            {canGenerate && letter.direction === "keluar" ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/secretariat-letter-draft", params: { letterId: letter.id } } as never)} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>{letter.documentId ? "Buka / revisi draf naskah" : "Susun draf naskah"}</Text></Pressable> : null}
          </View>
        </Card>
      ))}
      {data ? <Text style={styles.count}>Menampilkan {data.letters.length} dari {data.total} surat.</Text> : null}
      {!!pageError && <ErrorNotice message={pageError} />}
      {data?.page.hasMore ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void loadMore()} style={styles.moreButton}>{loadingMore ? <ActivityIndicator size="small" color={theme.color.forest} /> : null}<Text style={styles.moreText}>{loadingMore ? "Memuat…" : "Muat surat berikutnya"}</Text></Pressable> : null}

      <Modal visible={registerOpen} transparent animationType="slide" onRequestClose={() => setRegisterOpen(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Registrasi surat</Text>
            <Text style={styles.modalHint}>Referensi REG dibuat sistem. Nomor surat resmi opsional dan tidak diada-adakan.</Text>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Arah surat</Text>
              <View style={styles.choiceRow}>{(["masuk", "keluar"] as Direction[]).map((value) => <Pressable key={value} onPress={() => setField("direction", value)} style={[styles.choice, fields.direction === value && styles.choiceActive]}><Text style={[styles.choiceText, fields.direction === value && styles.choiceTextActive]}>{value === "masuk" ? "Masuk" : "Keluar"}</Text></Pressable>)}</View>
              <Text style={styles.fieldLabel}>Perihal *</Text><TextInput value={fields.subject} onChangeText={(value) => setField("subject", value)} maxLength={300} placeholder="Perihal surat" style={styles.input} />
              <Text style={styles.fieldLabel}>{fields.direction === "masuk" ? "Pengirim" : "Tujuan"} *</Text><TextInput value={fields.counterpart} onChangeText={(value) => setField("counterpart", value)} maxLength={200} placeholder={fields.direction === "masuk" ? "Nama pengirim" : "Nama tujuan"} style={styles.input} />
              <Text style={styles.fieldLabel}>Nomor surat resmi (opsional)</Text><TextInput value={fields.number} onChangeText={(value) => setField("number", value)} maxLength={100} placeholder="Diisi sesuai aturan organisasi" style={styles.input} />
              <Text style={styles.fieldLabel}>Penanggung jawab *</Text><TextInput value={fields.assignee} onChangeText={(value) => setField("assignee", value)} maxLength={120} style={styles.input} />
              <Text style={styles.fieldLabel}>Tanggal surat (opsional)</Text><TextInput value={fields.letterDate} onChangeText={(value) => setField("letterDate", value)} maxLength={10} placeholder="YYYY-MM-DD; kosong = hari ini" style={styles.input} autoCapitalize="none" />
            </ScrollView>
            {!!registerError && <ErrorNotice message={registerError} />}
            <View style={styles.modalActions}><Pressable disabled={registerBusy} onPress={() => setRegisterOpen(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Batal</Text></Pressable><Pressable disabled={registerBusy} onPress={() => void registerLetter()} style={[styles.primaryAction, registerBusy && styles.busy]}>{registerBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}<Text style={styles.primaryActionText}>{registerBusy ? "Menyimpan…" : "Simpan surat"}</Text></Pressable></View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={!!editing && !!editFields} transparent animationType="slide" onRequestClose={() => { setEditing(null); setEditFields(null); }}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Koreksi register surat</Text>
            <Text style={styles.modalHint}>Versi data diperiksa server; setiap koreksi memerlukan alasan dan masuk audit.</Text>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {editFields ? <>
                <Text style={styles.fieldLabel}>Perihal *</Text><TextInput value={editFields.subject} onChangeText={(value) => setEditField("subject", value)} maxLength={300} style={styles.input} />
                <Text style={styles.fieldLabel}>{editFields.direction === "masuk" ? "Pengirim" : "Tujuan"} *</Text><TextInput value={editFields.counterpart} onChangeText={(value) => setEditField("counterpart", value)} maxLength={200} style={styles.input} />
                <Text style={styles.fieldLabel}>Nomor resmi</Text><TextInput value={editFields.number} onChangeText={(value) => setEditField("number", value)} maxLength={100} style={styles.input} />
                <Text style={styles.fieldLabel}>Penanggung jawab *</Text><TextInput value={editFields.assignee} onChangeText={(value) => setEditField("assignee", value)} maxLength={120} style={styles.input} />
                <Text style={styles.fieldLabel}>Tanggal surat *</Text><TextInput value={editFields.letterDate} onChangeText={(value) => setEditField("letterDate", value)} maxLength={10} placeholder="YYYY-MM-DD" style={styles.input} autoCapitalize="none" />
                <Text style={styles.fieldLabel}>Alasan koreksi * (10–1000 karakter)</Text><TextInput value={editReason} onChangeText={setEditReason} maxLength={1000} multiline style={[styles.input, styles.multiline]} />
              </> : null}
            </ScrollView>
            {!!editError && <ErrorNotice message={editError} />}
            <View style={styles.modalActions}><Pressable disabled={!!actionBusyId} onPress={() => { setEditing(null); setEditFields(null); }} style={styles.cancelButton}><Text style={styles.cancelText}>Batal</Text></Pressable><Pressable disabled={!!actionBusyId || !editing || !editFields} onPress={() => void saveCorrection()} style={[styles.primaryAction, !!actionBusyId && styles.busy]}>{!!actionBusyId ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}<Text style={styles.primaryActionText}>{actionBusyId ? "Menyimpan…" : "Simpan koreksi"}</Text></Pressable></View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  registerButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 11, backgroundColor: theme.color.forest, marginBottom: 12, paddingHorizontal: 14 },
  registerButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 5, marginBottom: 10 },
  searchInput: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 12, fontSize: 11 },
  searchButton: { minHeight: 42, justifyContent: "center", alignItems: "center", borderRadius: 11, backgroundColor: theme.color.forest, paddingHorizontal: 14 },
  searchButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  clearSearch: { width: 36, height: 42, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: theme.color.primarySoft },
  clearSearchText: { color: theme.color.forest, fontSize: 22, lineHeight: 25 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 10 },
  filter: { borderRadius: 999, backgroundColor: "#FFFFFF", borderColor: theme.color.border, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 13 },
  filterActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  filterTextActive: { color: "#FFFFFF" },
  statusFilter: { borderRadius: 999, backgroundColor: "#FFFFFF", borderColor: theme.color.border, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 10 },
  statusFilterActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  noticeCard: { padding: 11, marginBottom: 12 },
  noticeText: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15 },
  letterCard: { padding: 14, marginBottom: 10 },
  letterTitleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  letterCopy: { flex: 1 },
  reference: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 0.3 },
  letterTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", lineHeight: 18, marginTop: 4 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 6 },
  letterActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 11 },
  primaryAction: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 10, backgroundColor: theme.color.forest, paddingHorizontal: 13 },
  primaryActionText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  secondaryAction: { minHeight: 40, justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", paddingHorizontal: 13 },
  secondaryActionText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  count: { color: theme.color.muted, textAlign: "center", fontSize: 10, marginVertical: 8 },
  moreButton: { minHeight: 42, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", marginTop: 4 },
  moreText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  emptyTitle: { color: theme.color.ink, fontWeight: "800", fontSize: 13, marginBottom: 5 },
  muted: { color: theme.color.muted, fontSize: 11, lineHeight: 17 },
  success: { color: theme.color.forest, fontSize: 10, lineHeight: 15, marginBottom: 9, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10, 31, 24, 0.48)" },
  modalCard: { width: "100%", maxHeight: "92%", backgroundColor: theme.color.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 },
  modalTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  modalHint: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4, marginBottom: 8 },
  fieldLabel: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginTop: 10, marginBottom: 5 },
  input: { minHeight: 40, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 10, paddingVertical: 8, fontSize: 11 },
  multiline: { minHeight: 68, textAlignVertical: "top" },
  choiceRow: { flexDirection: "row", gap: 8 },
  choice: { minHeight: 36, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", paddingHorizontal: 14 },
  choiceActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft },
  choiceText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  choiceTextActive: { color: theme.color.forest, fontWeight: "800" },
  modalActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8, paddingTop: 12 },
  cancelButton: { minHeight: 40, justifyContent: "center", borderRadius: 10, backgroundColor: theme.color.surfaceSoft, paddingHorizontal: 13 },
  cancelText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  busy: { opacity: 0.7 },
  pressed: { opacity: 0.8 },
});
