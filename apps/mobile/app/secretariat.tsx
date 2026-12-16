import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile, Paths } from "expo-file-system";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, hasPermission, mobileApi, MobileApiError, readMobileContext, readMobileToken } from "@/api";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type RegisterDocument = {
  id: string;
  referenceNo: string;
  number: string | null;
  title: string;
  category: string;
  documentDate: string;
  ownerLabel: string;
  visibility: "publik" | "internal" | "terbatas";
  status: "draft" | "final" | "arsip";
  description: string | null;
  hasGeneratedContent: boolean;
  file: { name: string; revisionNo: number; mimeType: string; sizeBytes: number; downloadPath: string } | null;
};
type StatusFilter = "semua" | "draft" | "final" | "arsip";
type DocumentCategory = "SK" | "Laporan" | "SOP" | "Surat" | "Notulen" | "Publikasi";
type CategoryFilter = "semua" | DocumentCategory;
type DraftFields = { number: string; title: string; category: DocumentCategory; documentDate: string; ownerLabel: string; visibility: "internal" | "terbatas" | "publik"; description: string };
type RegisterPayload = {
  ok: true;
  documents: RegisterDocument[];
  total: number;
  page: { offset: number; limit: number; hasMore: boolean };
  filter: { status: StatusFilter; query: string; category: CategoryFilter; dateFrom: string; dateTo: string; limit: number };
  capabilities: { read: boolean; register: boolean; edit: boolean; finalize: boolean; archive: boolean };
};

const CATEGORIES: DocumentCategory[] = ["SK", "Laporan", "SOP", "Surat", "Notulen", "Publikasi"];
const CATEGORY_FILTERS: CategoryFilter[] = ["semua", ...CATEGORIES];
const FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: "semua", label: "Semua" }, { key: "draft", label: "Draf" },
  { key: "final", label: "Final" }, { key: "arsip", label: "Arsip" },
];
const statusLabel: Record<RegisterDocument["status"], string> = { draft: "Draf", final: "Final", arsip: "Arsip" };
const visibilityLabel: Record<RegisterDocument["visibility"], string> = { publik: "Publik", internal: "Internal", terbatas: "Terbatas" };

function dateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}
function sizeLabel(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function parseDateOnly(value: string) {
  return isDateOnly(value) ? new Date(`${value}T00:00:00.000Z`) : null;
}
function dateOnlyValue(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function todayDateOnly() {
  const today = new Date();
  return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
}

function CalendarDatePicker({ visible, value, onClose, onSelect }: {
  visible: boolean;
  value: string;
  onClose: () => void;
  onSelect: (value: string) => void;
}) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initial = todayDateOnly();
    return new Date(Date.UTC(initial.getUTCFullYear(), initial.getUTCMonth(), 1));
  });

  useEffect(() => {
    if (!visible) return;
    const selected = parseDateOnly(value) ?? todayDateOnly();
    setVisibleMonth(new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth(), 1)));
  }, [value, visible]);

  const year = visibleMonth.getUTCFullYear();
  const month = visibleMonth.getUTCMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;
  const firstCell = Date.UTC(year, month, 1 - mondayOffset);
  const today = dateOnlyValue(todayDateOnly());
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstCell + index * 24 * 60 * 60 * 1000);
    return { value: dateOnlyValue(date), day: date.getUTCDate(), inMonth: date.getUTCMonth() === month };
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.datePickerBackdrop}>
        <View style={styles.datePickerCard}>
          <Text style={styles.datePickerTitle}>Pilih tanggal dokumen</Text>
          <View style={styles.calendarHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Bulan sebelumnya" onPress={() => setVisibleMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1)))} style={styles.calendarNavButton}><AppIcon name="arrowLeft" color={theme.color.forest} size={17} /></Pressable>
            <Text style={styles.calendarMonth}>{visibleMonth.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bulan berikutnya" onPress={() => setVisibleMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1)))} style={styles.calendarNavButton}><AppIcon name="arrowRight" color={theme.color.forest} size={17} /></Pressable>
          </View>
          <View style={styles.calendarGrid}>
            {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((weekday) => <Text key={weekday} style={styles.calendarWeekday}>{weekday}</Text>)}
            {days.map((day) => {
              const selected = day.value === value;
              const isToday = day.value === today;
              return <Pressable key={day.value} accessibilityRole="button" accessibilityLabel={dateLabel(day.value)} accessibilityState={{ selected }} onPress={() => onSelect(day.value)} style={[styles.calendarDay, selected && styles.calendarDaySelected, isToday && !selected && styles.calendarDayToday]}><Text style={[styles.calendarDayText, !day.inMonth && styles.calendarDayOutside, selected && styles.calendarDayTextSelected]}>{day.day}</Text></Pressable>;
            })}
          </View>
          <View style={styles.datePickerActions}>
            <Pressable accessibilityRole="button" onPress={() => onSelect("")} style={styles.datePickerClear}><Text style={styles.datePickerClearText}>Hapus tanggal</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.datePickerCancel}><Text style={styles.datePickerCancelText}>Batal</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function SecretariatScreen() {
  const { status, identity, refresh } = useAuth();
  const [filter, setFilter] = useState<StatusFilter>("semua");
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [queryDraft, setQueryDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("semua");
  const [dateFromInput, setDateFromInput] = useState("");
  const [dateToInput, setDateToInput] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [datePickerTarget, setDatePickerTarget] = useState<"from" | "to" | null>(null);
  const [filterError, setFilterError] = useState("");
  const [data, setData] = useState<RegisterPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [draftFields, setDraftFields] = useState<DraftFields>({
    number: "", title: "", category: "Surat", documentDate: new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10),
    ownerLabel: identity?.name ?? "Sekretariat", visibility: "internal", description: "",
  });
  const [draftFile, setDraftFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [pendingAssetId, setPendingAssetId] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState("");
  const [registerSuccess, setRegisterSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [pendingRevision, setPendingRevision] = useState<{ documentId: string; assetId: string } | null>(null);
  const [editingDocument, setEditingDocument] = useState<RegisterDocument | null>(null);
  const [editFields, setEditFields] = useState<DraftFields | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError(""); setPageError(""); setData(null);
    try {
      const query = new URLSearchParams({ status: filter, limit: "100", category: categoryFilter });
      if (searchQuery) query.set("q", searchQuery);
      if (dateFrom) query.set("dateFrom", dateFrom);
      if (dateTo) query.set("dateTo", dateTo);
      const next = await mobileApi<RegisterPayload>(`/api/mobile/secretariat/documents?${query.toString()}`);
      setData(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Register dokumen belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [categoryFilter, dateFrom, dateTo, filter, refresh, searchQuery]);

  useFocusEffect(useCallback(() => {
    if (status !== "signed-in" || !hasPermission(identity, "secretariat:read")) return;
    void load();
  }, [identity, load, status]));

  async function loadMore() {
    if (!data?.page.hasMore || loadingMore) return;
    setLoadingMore(true); setPageError("");
    const query = new URLSearchParams({ status: filter, limit: String(data.page.limit), offset: String(data.documents.length), category: categoryFilter });
    if (searchQuery) query.set("q", searchQuery);
    if (dateFrom) query.set("dateFrom", dateFrom);
    if (dateTo) query.set("dateTo", dateTo);
    try {
      const next = await mobileApi<RegisterPayload>(`/api/mobile/secretariat/documents?${query.toString()}`);
      setData((current) => current ? {
        ...next,
        documents: [...current.documents, ...next.documents.filter((item) => !current.documents.some((existing) => existing.id === item.id))],
      } : next);
    } catch (cause) {
      setPageError(cause instanceof Error ? cause.message : "Dokumen berikutnya belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoadingMore(false); }
  }

  function applyDateFilters() {
    const from = dateFromInput.trim();
    const to = dateToInput.trim();
    if ((from && !isDateOnly(from)) || (to && !isDateOnly(to))) {
      setFilterError("Gunakan tanggal yang valid dengan format YYYY-MM-DD.");
      return;
    }
    if (from && to && from > to) {
      setFilterError("Tanggal awal harus sebelum atau sama dengan tanggal akhir.");
      return;
    }
    setFilterError("");
    setDateFrom(from);
    setDateTo(to);
  }

  function clearAdvancedFilters() {
    setCategoryFilter("semua");
    setDateFromInput("");
    setDateToInput("");
    setDateFrom("");
    setDateTo("");
    setFilterError("");
  }

  async function pickDraftFile() {
    setRegisterError(""); setRegisterSuccess("");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
      });
      if (picked.canceled || !picked.assets[0]) return;
      const file = picked.assets[0];
      if (file.size !== undefined && (file.size < 1 || file.size > 3 * 1024 * 1024)) throw new Error("Ukuran berkas maksimal 3 MiB.");
      setDraftFile(file); setPendingAssetId(null);
    } catch (cause) {
      setRegisterError(cause instanceof Error ? cause.message : "Berkas belum dapat dipilih.");
    }
  }

  async function registerDraft() {
    if (registering) return;
    setRegistering(true); setRegisterError(""); setRegisterSuccess("");
    try {
      let assetId = pendingAssetId;
      if (draftFile && !assetId) {
        const form = new FormData();
        form.append("file", { uri: draftFile.uri, name: draftFile.name, type: draftFile.mimeType || "application/octet-stream" } as unknown as Blob);
        form.append("scope_kind", "organization");
        form.append("category", "document");
        const uploaded = await mobileApi<{ id: string }>("/api/files", { method: "POST", body: form });
        assetId = uploaded.id;
        setPendingAssetId(uploaded.id);
      }
      const result = await mobileApi<{ ok: true; document: { id: string; reference_no: string }; pesan: string }>("/api/mobile/secretariat/documents", {
        method: "POST",
        body: JSON.stringify({ ...draftFields, assetId }),
      });
      setRegisterSuccess(`${result.pesan} Nomor referensi ${result.document.reference_no}.`);
      setDraftFields({ number: "", title: "", category: "Surat", documentDate: new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10), ownerLabel: identity?.name ?? "Sekretariat", visibility: "internal", description: "" });
      setDraftFile(null); setPendingAssetId(null); setShowRegisterForm(false);
      await load();
    } catch (cause) {
      setRegisterError(cause instanceof Error ? cause.message : "Draf dokumen belum dapat diregistrasi.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setRegistering(false); }
  }

  function startEditing(document: RegisterDocument) {
    setEditFields({
      number: document.number ?? "", title: document.title, category: document.category as DocumentCategory,
      documentDate: document.documentDate, ownerLabel: document.ownerLabel,
      visibility: document.visibility, description: document.description ?? "",
    });
    setEditingDocument(document); setEditError("");
  }

  async function saveDraftMetadata() {
    if (!editingDocument || !editFields || savingEdit) return;
    setSavingEdit(true); setEditError("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/documents/${editingDocument.id}`, {
        method: "PATCH", body: JSON.stringify({ action: "update", ...editFields }),
      });
      setActionSuccess(result.pesan || "Metadata draf diperbarui.");
      setEditingDocument(null); setEditFields(null);
      await load();
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Metadata draf belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSavingEdit(false); }
  }

  async function uploadRevision(document: RegisterDocument) {
    if (actionBusyId) return;
    setActionBusyId(document.id); setActionError(""); setActionSuccess("");
    try {
      let assetId = pendingRevision?.documentId === document.id ? pendingRevision.assetId : null;
      if (!assetId) {
        const picked = await DocumentPicker.getDocumentAsync({
          copyToCacheDirectory: true,
          multiple: false,
          type: ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
        });
        if (picked.canceled || !picked.assets[0]) return;
        const file = picked.assets[0];
        if (file.size !== undefined && (file.size < 1 || file.size > 3 * 1024 * 1024)) throw new Error("Ukuran revisi maksimal 3 MiB.");
        const form = new FormData();
        form.append("file", { uri: file.uri, name: file.name, type: file.mimeType || "application/octet-stream" } as unknown as Blob);
        form.append("scope_kind", "organization");
        form.append("category", "document");
        const uploaded = await mobileApi<{ id: string }>("/api/files", { method: "POST", body: form });
        assetId = uploaded.id;
        setPendingRevision({ documentId: document.id, assetId });
      }
      const result = await mobileApi<{ ok: true; revisionNo: number; pesan: string }>(`/api/mobile/secretariat/documents/${document.id}`, {
        method: "PATCH", body: JSON.stringify({ action: "revision", assetId }),
      });
      setPendingRevision(null);
      setActionSuccess(`${result.pesan} Revisi ${result.revisionNo}.`);
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Revisi belum dapat ditautkan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setActionBusyId(null); }
  }

  async function performDocumentAction(document: RegisterDocument, action: "finalize" | "archive") {
    if (actionBusyId) return;
    setActionBusyId(document.id); setActionError(""); setActionSuccess("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/secretariat/documents/${document.id}`, {
        method: "PATCH", body: JSON.stringify({ action }),
      });
      setActionSuccess(result.pesan || "Status dokumen diperbarui.");
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Aksi dokumen belum berhasil disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setActionBusyId(null); }
  }

  function confirmDocumentAction(document: RegisterDocument, action: "finalize" | "archive") {
    const finalize = action === "finalize";
    Alert.alert(
      finalize ? "Finalkan dokumen?" : "Pindahkan ke arsip?",
      finalize ? "Dokumen akan dikunci sebagai versi final. Perubahan selanjutnya memerlukan unggahan revisi." : "Dokumen akan disimpan di arsip dan tidak lagi dapat dibuka dari register aktif.",
      [
        { text: "Batal", style: "cancel" },
        { text: finalize ? "Finalkan" : "Arsipkan", style: "destructive", onPress: () => void performDocumentAction(document, action) },
      ],
    );
  }

  async function openDocument(document: RegisterDocument) {
    if (!document.file || openingId) return;
    setOpeningId(document.id); setError("");
    try {
      const token = await readMobileToken();
      if (!token) throw new MobileApiError("Sesi perangkat tidak tersedia.", 401);
      const context = await readMobileContext();
      const safeName = document.file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100) || "dokumen";
      const localFile = await ExpoFile.downloadFileAsync(
        API_ORIGIN + document.file.downloadPath,
        new ExpoFile(Paths.cache, `${document.id}-${safeName}`),
        { headers: { Authorization: `Bearer ${token}`, ...(context ? { "X-SB-Context": context } : {}) }, idempotent: true },
      );
      await localFile.preview();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dokumen belum dapat diunduh.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setOpeningId(null); }
  }

  if (status === "signed-out") return <Redirect href="/login" />;
  const allowed = hasPermission(identity, "secretariat:read");
  const advancedFiltersActive = categoryFilter !== "semua" || Boolean(dateFrom || dateTo);
  const activeFilterSummary = [
    ...(searchQuery ? [`Kata kunci: ${searchQuery}`] : []),
    ...(filter !== "semua" ? [`Status: ${FILTERS.find((item) => item.key === filter)?.label ?? filter}`] : []),
    ...(categoryFilter !== "semua" ? [`Kategori: ${categoryFilter}`] : []),
    ...(dateFrom || dateTo ? [`Tanggal: ${dateFrom ? dateLabel(dateFrom) : "awal apa saja"} – ${dateTo ? dateLabel(dateTo) : "akhir apa saja"}`] : []),
  ].join(" · ");

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <PageHeader eyebrow="WORKSPACE · SEKRETARIAT" title="Register dokumen" subtitle="Daftar dokumen organisasi sesuai konteks dan izin aktif." onBack={() => router.back()} />
      {allowed ? <>
        <Pressable accessibilityRole="button" onPress={() => router.push("/secretariat-letters" as never)} style={({ pressed }) => [styles.lettersLink, pressed && styles.pressed]}><AppIcon name="agenda" color={theme.color.forest} size={17} /><Text style={styles.lettersLinkText}>Buka register surat masuk & keluar</Text><AppIcon name="chevron" color={theme.color.muted} size={16} /></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/secretariat-meetings" as never)} style={({ pressed }) => [styles.lettersLink, pressed && styles.pressed]}><AppIcon name="agenda" color={theme.color.forest} size={17} /><Text style={styles.lettersLinkText}>Buka rapat, notulen & daftar hadir</Text><AppIcon name="chevron" color={theme.color.muted} size={16} /></Pressable>
      </> : null}
      {!allowed ? (
        <Card tone="soft"><Text style={styles.emptyTitle}>Akses Sekretariat tidak tersedia</Text><Text style={styles.muted}>Pilih konteks organisasi yang memiliki izin baca Sekretariat.</Text></Card>
      ) : <>
        <SectionHeader title="Dokumen organisasi" subtitle="Tinjau register dan buka berkas sesuai izin aktif." actionLabel="Tugas" onAction={() => router.push("/tasks?field=sekretariat")} />
        {hasPermission(identity, "secretariat:documents:write") ? <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showRegisterForm }} onPress={() => setShowRegisterForm((value) => !value)} style={({ pressed }) => [styles.registerToggle, pressed && styles.pressed]}><Text style={styles.registerToggleText}>{showRegisterForm ? "Tutup formulir draf" : "Daftarkan draf"}</Text><AppIcon name="chevron" color={theme.color.forest} size={16} /></Pressable>
          {showRegisterForm ? <Card style={styles.registerCard}>
            <Text style={styles.formTitle}>Daftarkan dokumen sebagai draf</Text>
            <Text style={styles.formHint}>Pendaftaran tidak langsung memfinalkan atau memublikasikan dokumen.</Text>
            <Text style={styles.fieldLabel}>Judul dokumen *</Text>
            <TextInput value={draftFields.title} onChangeText={(title) => setDraftFields((current) => ({ ...current, title }))} placeholder="Contoh: Notulen rapat koordinasi" maxLength={300} style={styles.input} />
            <Text style={styles.fieldLabel}>Kategori</Text>
            <View style={styles.choiceWrap}>{CATEGORIES.map((category) => <Pressable key={category} onPress={() => setDraftFields((current) => ({ ...current, category }))} style={[styles.choice, draftFields.category === category && styles.choiceActive]}><Text style={[styles.choiceText, draftFields.category === category && styles.choiceTextActive]}>{category}</Text></Pressable>)}</View>
            <View style={styles.formRow}>
              <View style={styles.formColumn}><Text style={styles.fieldLabel}>Tanggal *</Text><TextInput value={draftFields.documentDate} onChangeText={(documentDate) => setDraftFields((current) => ({ ...current, documentDate }))} placeholder="YYYY-MM-DD" maxLength={10} autoCapitalize="none" style={styles.input} /></View>
              <View style={styles.formColumn}><Text style={styles.fieldLabel}>Nomor (opsional)</Text><TextInput value={draftFields.number} onChangeText={(number) => setDraftFields((current) => ({ ...current, number }))} placeholder="Nomor dokumen" maxLength={100} style={styles.input} /></View>
            </View>
            <Text style={styles.fieldLabel}>Penanggung jawab *</Text>
            <TextInput value={draftFields.ownerLabel} onChangeText={(ownerLabel) => setDraftFields((current) => ({ ...current, ownerLabel }))} placeholder="Nama unit atau petugas" maxLength={160} style={styles.input} />
            <Text style={styles.fieldLabel}>Klasifikasi</Text>
            <View style={styles.choiceWrap}>{(["internal", "terbatas", ...(hasPermission(identity, "documents:publish") ? ["publik"] : [])] as DraftFields["visibility"][]).map((visibility) => <Pressable key={visibility} onPress={() => setDraftFields((current) => ({ ...current, visibility }))} style={[styles.choice, draftFields.visibility === visibility && styles.choiceActive]}><Text style={[styles.choiceText, draftFields.visibility === visibility && styles.choiceTextActive]}>{visibilityLabel[visibility]}</Text></Pressable>)}</View>
            <Text style={styles.fieldLabel}>Keterangan</Text>
            <TextInput value={draftFields.description} onChangeText={(description) => setDraftFields((current) => ({ ...current, description }))} placeholder="Ringkasan singkat (opsional)" maxLength={4000} multiline style={[styles.input, styles.multiline]} />
            <Pressable accessibilityRole="button" onPress={() => void pickDraftFile()} disabled={registering} style={({ pressed }) => [styles.filePicker, pressed && styles.pressed]}><AppIcon name="doc" color={theme.color.forest} size={16} /><Text style={styles.filePickerText}>{draftFile ? draftFile.name : "Lampirkan PDF, gambar, atau berkas Office (opsional)"}</Text></Pressable>
            {!!registerError && <ErrorNotice message={registerError} />}
            {!!registerSuccess && <Text style={styles.successText}>{registerSuccess}</Text>}
            <Pressable accessibilityRole="button" disabled={registering} onPress={() => void registerDraft()} style={({ pressed }) => [styles.submitButton, pressed && styles.pressed, registering && styles.busy]}>{registering ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}<Text style={styles.submitText}>{registering ? "Menyimpan draf…" : pendingAssetId ? "Coba simpan draf lagi" : "Daftarkan draf"}</Text></Pressable>
          </Card> : null}
        </> : null}
        <View style={styles.searchRow}>
          <TextInput value={queryDraft} onChangeText={setQueryDraft} onSubmitEditing={() => setSearchQuery(queryDraft.trim())} returnKeyType="search" maxLength={100} placeholder="Cari judul, nomor, kategori" style={styles.searchInput} accessibilityLabel="Cari dokumen Sekretariat" />
          <Pressable accessibilityRole="button" onPress={() => setSearchQuery(queryDraft.trim())} style={styles.searchButton}><Text style={styles.searchButtonText}>Cari</Text></Pressable>
          {searchQuery ? <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => { setQueryDraft(""); setSearchQuery(""); }} style={styles.clearSearch}><Text style={styles.clearSearchText}>×</Text></Pressable> : null}
        </View>
        <View style={styles.filters}>
          {FILTERS.map((item) => <Pressable key={item.key} onPress={() => setFilter(item.key)} accessibilityRole="button" accessibilityState={{ selected: filter === item.key }} style={[styles.filter, filter === item.key && styles.filterActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}
        </View>
        <Text style={styles.filterSectionLabel}>Kategori</Text>
        <View style={styles.categoryFilters}>
          {CATEGORY_FILTERS.map((item) => <Pressable key={item} onPress={() => { setCategoryFilter(item); setFilterError(""); }} accessibilityRole="button" accessibilityState={{ selected: categoryFilter === item }} style={[styles.filter, categoryFilter === item && styles.filterActive]}><Text style={[styles.filterText, categoryFilter === item && styles.filterTextActive]}>{item === "semua" ? "Semua kategori" : item}</Text></Pressable>)}
        </View>
        <Text style={styles.filterSectionLabel}>Rentang tanggal dokumen</Text>
        <View style={styles.dateInputs}>
          <View style={styles.dateInputColumn}><Text style={styles.dateInputLabel}>Dari</Text><Pressable accessibilityRole="button" accessibilityLabel={`Pilih tanggal awal${dateFromInput ? `, ${dateLabel(dateFromInput)}` : ""}`} onPress={() => setDatePickerTarget("from")} style={({ pressed }) => [styles.dateInput, pressed && styles.pressed]}><Text style={[styles.dateInputValue, !dateFromInput && styles.dateInputPlaceholder]}>{dateFromInput ? dateLabel(dateFromInput) : "Pilih tanggal"}</Text><AppIcon name="agenda" color={theme.color.forest} size={15} /></Pressable></View>
          <View style={styles.dateInputColumn}><Text style={styles.dateInputLabel}>Sampai</Text><Pressable accessibilityRole="button" accessibilityLabel={`Pilih tanggal akhir${dateToInput ? `, ${dateLabel(dateToInput)}` : ""}`} onPress={() => setDatePickerTarget("to")} style={({ pressed }) => [styles.dateInput, pressed && styles.pressed]}><Text style={[styles.dateInputValue, !dateToInput && styles.dateInputPlaceholder]}>{dateToInput ? dateLabel(dateToInput) : "Pilih tanggal"}</Text><AppIcon name="agenda" color={theme.color.forest} size={15} /></Pressable></View>
        </View>
        <View style={styles.filterActions}>
          <Pressable accessibilityRole="button" onPress={applyDateFilters} style={({ pressed }) => [styles.applyFilterButton, pressed && styles.pressed]}><Text style={styles.applyFilterText}>Terapkan tanggal</Text></Pressable>
          {categoryFilter !== "semua" || dateFrom || dateTo || dateFromInput || dateToInput ? <Pressable accessibilityRole="button" onPress={clearAdvancedFilters} style={styles.clearFilterButton}><Text style={styles.clearFilterText}>Hapus filter</Text></Pressable> : null}
        </View>
        {!!filterError && <ErrorNotice message={filterError} />}
        {!!activeFilterSummary && <View style={styles.activeFilterSummary}><Text style={styles.activeFilterLabel}>Filter aktif</Text><Text style={styles.activeFilterText}>{activeFilterSummary}</Text></View>}
        {!!error && <ErrorNotice message={error} />}
        {loading && !data ? <LoadingState label="Memuat register dokumen…" /> : null}
        {!loading && !error && data?.documents.length === 0 ? <EmptyState title={searchQuery || advancedFiltersActive ? "Dokumen tidak ditemukan" : "Belum ada dokumen"} body={searchQuery || advancedFiltersActive ? "Tidak ada dokumen yang cocok dengan pencarian atau filter aktif. Ubah atau hapus filter untuk mencoba lagi." : "Dokumen yang terlihat pada konteks ini akan muncul di register."} /> : null}
        {!!actionError && <ErrorNotice message={actionError} />}
        {!!actionSuccess && <Text style={styles.successText}>{actionSuccess}</Text>}
        {data?.documents.map((document) => (
          <Card key={document.id} style={styles.documentCard}>
            <View style={styles.titleRow}>
              <View style={styles.titleCopy}>
                <Text style={styles.reference}>{document.referenceNo}{document.number ? ` · ${document.number}` : ""}</Text>
                <Text style={styles.title}>{document.title}</Text>
              </View>
              <BadgePill label={statusLabel[document.status]} tone={document.status === "final" ? "success" : document.status === "arsip" ? "neutral" : "warning"} />
            </View>
            <Text style={styles.meta}>{document.category} · {dateLabel(document.documentDate)} · {visibilityLabel[document.visibility]}</Text>
            <Text style={styles.meta}>Penanggung jawab: {document.ownerLabel}</Text>
            {document.description ? <Text style={styles.description} numberOfLines={3}>{document.description}</Text> : null}
            {document.file && document.status !== "arsip" ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Buka dokumen ${document.file.name}`} disabled={openingId !== null} onPress={() => void openDocument(document)} style={({ pressed }) => [styles.fileButton, pressed && styles.pressed, openingId === document.id && styles.busy]}>
                {openingId === document.id ? <ActivityIndicator size="small" color={theme.color.forest} /> : <AppIcon name="doc" color={theme.color.forest} size={17} />}
                <View style={styles.fileCopy}><Text style={styles.fileName} numberOfLines={1}>{document.file.name}</Text><Text style={styles.fileMeta}>Revisi {document.file.revisionNo} · {sizeLabel(document.file.sizeBytes)} · Ketuk untuk melihat atau menyimpan</Text></View>
                <AppIcon name="chevron" color={theme.color.muted} size={16} />
              </Pressable>
            ) : document.file ? <Text style={styles.noFile}>Unduhan berkas ditutup setelah dokumen masuk arsip.</Text> : <Text style={styles.noFile}>Belum ada berkas terlampir.</Text>}
            {hasPermission(identity, "secretariat:documents:write") && document.status !== "arsip" ? (
              <View style={styles.documentActions}>
                {document.hasGeneratedContent && document.category === "Surat" ? <Pressable accessibilityRole="button" onPress={() => router.push(`/secretariat-document-finalization?id=${encodeURIComponent(document.id)}` as never)} style={[styles.documentAction, styles.finalizeAction]}><Text style={styles.finalizeText}>Pengesahan & tindak lanjut</Text></Pressable> : null}
                {document.status === "draft" && !document.hasGeneratedContent ? <Pressable accessibilityRole="button" onPress={() => startEditing(document)} style={[styles.documentAction, styles.editAction]}><Text style={styles.editText}>Edit draf</Text></Pressable> : null}
                <Pressable accessibilityRole="button" disabled={actionBusyId !== null} onPress={() => void uploadRevision(document)} style={[styles.documentAction, styles.revisionAction, actionBusyId === document.id && styles.busy]}><Text style={styles.revisionText}>{actionBusyId === document.id ? "Menyimpan…" : pendingRevision?.documentId === document.id ? "Coba tautkan revisi lagi" : "Unggah revisi"}</Text></Pressable>
                {document.status === "draft" && document.file && !document.hasGeneratedContent && (document.visibility !== "publik" || hasPermission(identity, "documents:publish")) ? <Pressable accessibilityRole="button" disabled={actionBusyId !== null} onPress={() => confirmDocumentAction(document, "finalize")} style={[styles.documentAction, styles.finalizeAction, actionBusyId === document.id && styles.busy]}><Text style={styles.finalizeText}>{actionBusyId === document.id ? "Menyimpan…" : "Finalkan"}</Text></Pressable> : null}
                <Pressable accessibilityRole="button" disabled={actionBusyId !== null} onPress={() => confirmDocumentAction(document, "archive")} style={[styles.documentAction, styles.archiveAction, actionBusyId === document.id && styles.busy]}><Text style={styles.archiveText}>{actionBusyId === document.id ? "Menyimpan…" : "Arsipkan"}</Text></Pressable>
              </View>
            ) : null}
            {document.status === "draft" && document.hasGeneratedContent ? <Text style={styles.workflowHint}>Dokumen generator memakai alur pengesahan Sekretariat khusus.</Text> : null}
          </Card>
        ))}
        {data ? <Text style={styles.count}>Menampilkan {data.documents.length} dari {data.total} dokumen yang dapat diakses.</Text> : null}
        {!!pageError && <ErrorNotice message={pageError} />}
        {data?.page.hasMore ? <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void loadMore()} style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}>{loadingMore ? <ActivityIndicator size="small" color={theme.color.forest} /> : null}<Text style={styles.moreText}>{loadingMore ? "Memuat…" : "Muat dokumen berikutnya"}</Text></Pressable> : null}
      </>}
      <Modal visible={!!editingDocument && !!editFields} transparent animationType="slide" onRequestClose={() => { setEditingDocument(null); setEditFields(null); }}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalCard}>
            <Text style={styles.formTitle}>Edit metadata draf</Text>
            <Text style={styles.formHint}>{editingDocument?.referenceNo} · Perubahan hanya diizinkan selama status masih draf.</Text>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {editFields ? <>
                <Text style={styles.fieldLabel}>Judul dokumen *</Text>
                <TextInput value={editFields.title} onChangeText={(title) => setEditFields((current) => current ? { ...current, title } : current)} maxLength={300} style={styles.input} />
                <Text style={styles.fieldLabel}>Kategori</Text>
                <View style={styles.choiceWrap}>{CATEGORIES.map((category) => <Pressable key={category} onPress={() => setEditFields((current) => current ? { ...current, category } : current)} style={[styles.choice, editFields.category === category && styles.choiceActive]}><Text style={[styles.choiceText, editFields.category === category && styles.choiceTextActive]}>{category}</Text></Pressable>)}</View>
                <View style={styles.formRow}>
                  <View style={styles.formColumn}><Text style={styles.fieldLabel}>Tanggal *</Text><TextInput value={editFields.documentDate} onChangeText={(documentDate) => setEditFields((current) => current ? { ...current, documentDate } : current)} placeholder="YYYY-MM-DD" maxLength={10} style={styles.input} /></View>
                  <View style={styles.formColumn}><Text style={styles.fieldLabel}>Nomor</Text><TextInput value={editFields.number} onChangeText={(number) => setEditFields((current) => current ? { ...current, number } : current)} maxLength={100} style={styles.input} /></View>
                </View>
                <Text style={styles.fieldLabel}>Penanggung jawab *</Text>
                <TextInput value={editFields.ownerLabel} onChangeText={(ownerLabel) => setEditFields((current) => current ? { ...current, ownerLabel } : current)} maxLength={160} style={styles.input} />
                <Text style={styles.fieldLabel}>Klasifikasi</Text>
                <View style={styles.choiceWrap}>{(["internal", "terbatas", ...(hasPermission(identity, "documents:publish") || editingDocument?.visibility === "publik" ? ["publik"] : [])] as DraftFields["visibility"][]).map((visibility) => <Pressable key={visibility} onPress={() => setEditFields((current) => current ? { ...current, visibility } : current)} style={[styles.choice, editFields.visibility === visibility && styles.choiceActive]}><Text style={[styles.choiceText, editFields.visibility === visibility && styles.choiceTextActive]}>{visibilityLabel[visibility]}</Text></Pressable>)}</View>
                <Text style={styles.fieldLabel}>Keterangan</Text>
                <TextInput value={editFields.description} onChangeText={(description) => setEditFields((current) => current ? { ...current, description } : current)} maxLength={4000} multiline style={[styles.input, styles.multiline]} />
              </> : null}
            </ScrollView>
            {!!editError && <ErrorNotice message={editError} />}
            <View style={styles.modalActions}>
              <Pressable disabled={savingEdit} onPress={() => { setEditingDocument(null); setEditFields(null); }} style={[styles.documentAction, styles.archiveAction]}><Text style={styles.archiveText}>Batal</Text></Pressable>
              <Pressable disabled={savingEdit || !editingDocument || !editFields} onPress={() => void saveDraftMetadata()} style={[styles.submitButton, savingEdit && styles.busy]}>{savingEdit ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}<Text style={styles.submitText}>{savingEdit ? "Menyimpan…" : "Simpan perubahan"}</Text></Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <CalendarDatePicker
        visible={datePickerTarget !== null}
        value={datePickerTarget === "from" ? dateFromInput : dateToInput}
        onClose={() => setDatePickerTarget(null)}
        onSelect={(value) => {
          if (datePickerTarget === "from") setDateFromInput(value);
          if (datePickerTarget === "to") setDateToInput(value);
          setFilterError("");
          setDatePickerTarget(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  lettersLink: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 11, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", paddingHorizontal: 12, marginBottom: 12 },
  lettersLinkText: { color: theme.color.forest, fontSize: 10, fontWeight: "800", flex: 1 },
  registerToggle: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 11, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", paddingHorizontal: 13, marginBottom: 10 },
  registerToggleText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 12 },
  searchInput: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 12, fontSize: 11 },
  searchButton: { minHeight: 42, justifyContent: "center", alignItems: "center", borderRadius: 11, backgroundColor: theme.color.forest, paddingHorizontal: 14 },
  searchButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  clearSearch: { width: 36, height: 42, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: theme.color.primarySoft },
  clearSearchText: { color: theme.color.forest, fontSize: 22, lineHeight: 25 },
  filterSectionLabel: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginBottom: 6 },
  categoryFilters: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 9 },
  dateInputs: { flexDirection: "row", gap: 10 },
  dateInputColumn: { flex: 1 },
  dateInputLabel: { color: theme.color.muted, fontSize: 9, fontWeight: "700", marginBottom: 4 },
  dateInput: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", paddingHorizontal: 10 },
  dateInputValue: { color: theme.color.ink, fontSize: 10, fontWeight: "700", flexShrink: 1 },
  dateInputPlaceholder: { color: theme.color.muted, fontWeight: "500" },
  activeFilterSummary: { borderRadius: 10, backgroundColor: theme.color.primarySoft, paddingHorizontal: 11, paddingVertical: 9, marginBottom: 10 },
  activeFilterLabel: { color: theme.color.forest, fontSize: 9, fontWeight: "800", marginBottom: 3 },
  activeFilterText: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15 },
  datePickerBackdrop: { flex: 1, justifyContent: "center", padding: 18, backgroundColor: "rgba(10, 31, 24, 0.48)" },
  datePickerCard: { width: "100%", maxWidth: 420, alignSelf: "center", borderRadius: 20, backgroundColor: theme.color.surface, padding: 17 },
  datePickerTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginBottom: 10 },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  calendarNavButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: theme.color.primarySoft },
  calendarMonth: { color: theme.color.ink, fontSize: 13, fontWeight: "800", textTransform: "capitalize" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarWeekday: { width: "14.2857%", height: 30, textAlign: "center", textAlignVertical: "center", color: theme.color.muted, fontSize: 9, fontWeight: "800" },
  calendarDay: { width: "14.2857%", height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20 },
  calendarDaySelected: { backgroundColor: theme.color.forest },
  calendarDayToday: { borderWidth: 1, borderColor: theme.color.forest },
  calendarDayText: { color: theme.color.ink, fontSize: 11, fontWeight: "700" },
  calendarDayOutside: { color: theme.color.muted, fontWeight: "500" },
  calendarDayTextSelected: { color: "#FFFFFF", fontWeight: "800" },
  datePickerActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 12 },
  datePickerClear: { minHeight: 38, justifyContent: "center", paddingHorizontal: 12 },
  datePickerClearText: { color: theme.color.danger, fontSize: 10, fontWeight: "800" },
  datePickerCancel: { minHeight: 38, justifyContent: "center", borderRadius: 10, backgroundColor: theme.color.surfaceSoft, paddingHorizontal: 14 },
  datePickerCancelText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  filterActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, marginBottom: 12 },
  applyFilterButton: { minHeight: 38, justifyContent: "center", borderRadius: 10, backgroundColor: theme.color.forest, paddingHorizontal: 13 },
  applyFilterText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  clearFilterButton: { minHeight: 38, justifyContent: "center", borderRadius: 10, backgroundColor: theme.color.surfaceSoft, paddingHorizontal: 13 },
  clearFilterText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  registerCard: { padding: 15, marginBottom: 16 },
  formTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  formHint: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 4, marginBottom: 9 },
  fieldLabel: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800", marginTop: 10, marginBottom: 5 },
  input: { minHeight: 40, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: "#FFFFFF", color: theme.color.ink, paddingHorizontal: 10, paddingVertical: 8, fontSize: 11 },
  multiline: { minHeight: 68, textAlignVertical: "top" },
  formRow: { flexDirection: "row", gap: 10 },
  formColumn: { flex: 1 },
  choiceWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: { borderWidth: 1, borderColor: theme.color.border, borderRadius: 999, backgroundColor: "#FFFFFF", paddingHorizontal: 10, paddingVertical: 7 },
  choiceActive: { backgroundColor: theme.color.primarySoft, borderColor: theme.color.forest },
  choiceText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" },
  choiceTextActive: { color: theme.color.forest },
  filePicker: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: theme.color.forest, paddingHorizontal: 10, marginTop: 12 },
  filePickerText: { color: theme.color.forest, fontSize: 10, fontWeight: "700", flex: 1 },
  submitButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 11, backgroundColor: theme.color.forest, paddingHorizontal: 14, marginTop: 12 },
  submitText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  successText: { color: theme.color.forest, fontSize: 10, lineHeight: 15, marginTop: 8, fontWeight: "700" },
  filters: { flexDirection: "row", gap: 8, marginBottom: 14 },
  filter: { borderRadius: 999, backgroundColor: "#FFFFFF", borderColor: theme.color.border, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 13 },
  filterActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  filterText: { color: theme.color.inkSoft, fontSize: 11, fontWeight: "700" },
  filterTextActive: { color: "#FFFFFF" },
  documentCard: { padding: 15, marginBottom: 10 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  titleCopy: { flex: 1 },
  reference: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 0.25 },
  title: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 5 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 7 },
  description: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 9 },
  fileButton: { flexDirection: "row", alignItems: "center", gap: 9, borderRadius: 12, backgroundColor: theme.color.primarySoft, padding: 11, marginTop: 13 },
  fileCopy: { flex: 1 },
  fileName: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  fileMeta: { color: theme.color.inkSoft, fontSize: 9, marginTop: 3 },
  noFile: { color: theme.color.muted, fontSize: 10, marginTop: 12, fontStyle: "italic" },
  documentActions: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 8, marginTop: 12 },
  revisionAction: { backgroundColor: "#FFFFFF", borderColor: theme.color.border },
  revisionText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  workflowHint: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 8, textAlign: "right" },
  documentAction: { borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1 },
  editAction: { backgroundColor: "#FFFFFF", borderColor: theme.color.forest },
  editText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10, 31, 24, 0.48)" },
  modalCard: { width: "100%", maxHeight: "92%", backgroundColor: theme.color.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 10, paddingTop: 12 },
  finalizeAction: { backgroundColor: theme.color.primarySoft, borderColor: theme.color.forest },
  finalizeText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  archiveAction: { backgroundColor: "#FFF8F7", borderColor: "#E9D2CE" },
  archiveText: { color: "#8B3C32", fontSize: 10, fontWeight: "800" },
  count: { color: theme.color.muted, textAlign: "center", fontSize: 10, marginVertical: 8 },
  moreButton: { minHeight: 42, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, backgroundColor: "#FFFFFF", marginTop: 4 },
  moreText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  emptyTitle: { color: theme.color.ink, fontWeight: "800", fontSize: 13, marginBottom: 5 },
  muted: { color: theme.color.muted, fontSize: 11, lineHeight: 17 },
  busy: { opacity: 0.7 },
  pressed: { opacity: 0.8 },
});
