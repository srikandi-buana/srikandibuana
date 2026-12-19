import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile, Paths } from "expo-file-system";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, hasAnyPermission, hasPermission, mobileApi, MobileApiError, readMobileToken } from "@/api";
import { bacaCache, simpanCache, waktuSingkat } from "@/offline-cache";
import { RichText } from "@/rich-text";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, SectionHeader } from "@/ui";

type Task = {
  id: string;
  referenceNo: string;
  title: string;
  description: string | null;
  fieldKey: string;
  dueDate: string | null;
  priority: "tinggi" | "sedang" | "rendah";
  status: "belum" | "proses" | "selesai" | "dibatalkan";
  isOverdue: boolean;
};
type TaskHistory = { id: string; action: string; status: string | null; actor: string; occurredAt: string };
type TaskComment = { id: string; taskId?: string; body: string | null; author: string | null; authorUserId: string | null; createdAt: string | null };
type TaskCommentsPayload = { ok: true; comments: TaskComment[] };
type TaskCommentCreatePayload = { ok: true; comment: TaskComment; pesan: string };
type TaskAttachment = { id: string; assetId: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string; downloadPath: string };
type TaskAttachmentsPayload = { ok: true; attachments: TaskAttachment[] };
type TaskAttachmentCreatePayload = { ok: true; attachment: TaskAttachment; pesan: string };
type TaskDetailPayload = { ok: true; task: Task; history: TaskHistory[] };
type Payload = {
  ok: true;
  tasks: Task[];
  summary: { total: number; aktif: number; terlambat: number; selesai: number };
  page: { offset: number; limit: number; filteredTotal: number; hasMore: boolean };
  availability: { tasks: boolean };
};
type FilterKey = "semua" | "aktif" | "terlambat" | "selesai";

const statusLabel: Record<Task["status"], string> = {
  belum: "Belum dikerjakan",
  proses: "Dalam proses",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan"
};

const priorityLabel: Record<Task["priority"], string> = {
  tinggi: "Tinggi",
  sedang: "Sedang",
  rendah: "Rendah"
};

const fieldLabel: Record<string, string> = {
  sekretariat: "Sekretariat",
  keuangan: "Keuangan",
  usaha: "Usaha",
  pertanian: "Pertanian",
  pelatihan: "Pelatihan",
  organisasi: "Organisasi",
  pengelola: "Pengelola"
};

function labelField(key: string): string {
  return fieldLabel[key] ?? key.replace(/[_-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

function formatDate(value: string | null): string {
  if (!value) return "Belum ditetapkan";
  const d = new Date(value + "T00:00:00");
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Baru saja";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function statusTone(task: Task): "neutral" | "success" | "warning" | "danger" | "info" {
  if (task.isOverdue) return "danger";
  if (task.status === "selesai") return "success";
  if (task.status === "proses") return "info";
  if (task.status === "dibatalkan") return "neutral";
  return "warning";
}

function statusText(task: Task): string {
  if (task.isOverdue && task.status !== "selesai" && task.status !== "dibatalkan") return "Terlambat";
  return statusLabel[task.status];
}

export default function TasksScreen() {
  const { status, refresh, identity } = useAuth();
  const params = useLocalSearchParams<{ field?: string; taskId?: string; filter?: string }>();
  const deepLinkedTaskId = typeof params.taskId === "string" ? params.taskId : null;
  const openedTaskRef = useRef<string | null>(null);
  const initialFilter = ((): FilterKey => {
    const raw = typeof params.filter === "string" ? params.filter : "";
    return raw === "aktif" || raw === "terlambat" || raw === "selesai" ? raw : "semua";
  })();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [luring, setLuring] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [fieldFilter, setFieldFilter] = useState<string | null>(
    typeof params.field === "string" && params.field.trim() ? params.field.trim().toLowerCase() : null
  );
  const [selected, setSelected] = useState<Task | null>(null);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [history, setHistory] = useState<TaskHistory[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [paginationError, setPaginationError] = useState("");
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const [savingComment, setSavingComment] = useState(false);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [pendingAttachmentAssetId, setPendingAttachmentAssetId] = useState<string | null>(null);
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);

  const tasksUrl = useCallback((offset: number) => {
    const query = new URLSearchParams({ offset: String(offset), limit: "25", filter });
    if (fieldFilter) query.set("field", fieldFilter);
    return `/api/mobile/tasks?${query.toString()}`;
  }, [filter, fieldFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(""); setPaginationError("");
    try {
      const next = await mobileApi<Payload>(tasksUrl(0));
      setData(next);
      setSelected((prev) => (prev ? next.tasks.find((t) => t.id === prev.id) ?? prev : prev));
      setLuring(null);
      void simpanCache("tugas", next);
    } catch (cause) {
      if (cause instanceof MobileApiError && cause.status === 0) {
        const cache = await bacaCache<Payload>("tugas");
        if (cache) {
          setData(cache.data);
          setLuring(waktuSingkat(cache.disimpanPada));
          return;
        }
      }
      setError(cause instanceof Error ? cause.message : "Tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh, tasksUrl]);

  async function loadMore() {
    if (!data?.page.hasMore || loadingMore) return;
    setLoadingMore(true); setPaginationError("");
    try {
      const next = await mobileApi<Payload>(tasksUrl(data.tasks.length));
      setData((current) => current ? {
        ...next,
        tasks: [...current.tasks, ...next.tasks.filter((task) => !current.tasks.some((existing) => existing.id === task.id))],
      } : next);
    } catch (cause) {
      setPaginationError(cause instanceof Error ? cause.message : "Tugas berikutnya belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoadingMore(false); }
  }

  async function updateTaskStatus(task: Task, nextStatus: "proses" | "selesai") {
    setSavingTaskId(task.id);
    setActionMessage(null);
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>(`/api/mobile/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      setActionMessage({ kind: "ok", text: result.pesan || "Status tugas diperbarui." });
      setSelected((current) => current?.id === task.id ? { ...current, status: nextStatus, isOverdue: false } : current);
      await load();
    } catch (cause) {
      setActionMessage({
        kind: "error",
        text: cause instanceof Error ? cause.message : "Status tugas belum dapat diperbarui."
      });
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setSavingTaskId(null);
    }
  }

  async function addComment() {
    const text = commentDraft.trim();
    if (!selected || !text || text.length > 3000 || savingComment) return;
    setSavingComment(true); setCommentsError("");
    try {
      const result = await mobileApi<TaskCommentCreatePayload>(`/api/mobile/tasks/${selected.id}/comments`, {
        method: "POST", body: JSON.stringify({ body: text }),
      });
      setComments((current) => [...current, result.comment]);
      setCommentDraft("");
    } catch (cause) {
      setCommentsError(cause instanceof Error ? cause.message : "Komentar belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSavingComment(false); }
  }

  async function linkTaskAttachment(assetId: string) {
    if (!selected) return;
    const result = await mobileApi<TaskAttachmentCreatePayload>(`/api/mobile/tasks/${selected.id}/attachments`, {
      method: "POST", body: JSON.stringify({ assetId }),
    });
    setAttachments((current) => [result.attachment, ...current.filter((item) => item.assetId !== result.attachment.assetId)]);
    setPendingAttachmentAssetId(null);
  }

  async function retryAttachmentLink() {
    if (!pendingAttachmentAssetId || uploadingAttachment) return;
    setUploadingAttachment(true); setAttachmentError("");
    try { await linkTaskAttachment(pendingAttachmentAssetId); }
    catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : "Lampiran belum dapat ditautkan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setUploadingAttachment(false); }
  }

  async function addAttachment() {
    if (!selected || uploadingAttachment) return;
    setUploadingAttachment(true); setAttachmentError("");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true, multiple: false,
        type: ["application/pdf", "image/*", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "video/mp4"],
      });
      if (picked.canceled || !picked.assets[0]) return;
      const file = picked.assets[0];
      if (file.size !== undefined && (file.size < 1 || file.size > 3 * 1024 * 1024)) {
        throw new Error("Ukuran lampiran maksimal 3 MiB.");
      }
      const form = new FormData();
      form.append("file", { uri: file.uri, name: file.name, type: file.mimeType || "application/octet-stream" } as unknown as Blob);
      form.append("scope_kind", "self");
      form.append("category", "task_attachment");
      const uploaded = await mobileApi<{ id: string }>("/api/files", { method: "POST", body: form });
      setPendingAttachmentAssetId(uploaded.id);
      await linkTaskAttachment(uploaded.id);
    } catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : "Lampiran belum dapat ditambahkan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setUploadingAttachment(false); }
  }

  async function openAttachment(attachment: TaskAttachment) {
    if (downloadingAssetId) return;
    setDownloadingAssetId(attachment.assetId); setAttachmentError("");
    try {
      const token = await readMobileToken();
      if (!token) throw new MobileApiError("Sesi perangkat tidak tersedia.", 401);
      const safeName = attachment.fileName.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100) || "lampiran";
      const localFile = await ExpoFile.downloadFileAsync(
        API_ORIGIN + attachment.downloadPath,
        new ExpoFile(Paths.cache, `${attachment.assetId}-${safeName}`),
        { headers: { Authorization: `Bearer ${token}` }, idempotent: true },
      );
      await localFile.preview();
    } catch (cause) {
      setAttachmentError(cause instanceof Error ? cause.message : "Lampiran belum dapat dibuka.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setDownloadingAssetId(null); }
  }

  useEffect(() => {
    if (!hasPermission(identity, "member:self")) { setLoading(false); return; }
    void load();
  }, [identity, load]);

  useEffect(() => {
    if (!selected) { setComments([]); setCommentDraft(""); setCommentsError(""); return; }
    let active = true;
    setCommentsLoading(true); setCommentsError("");
    void mobileApi<TaskCommentsPayload>(`/api/mobile/tasks/${selected.id}/comments`).then((result) => {
      if (active) setComments(result.comments ?? []);
    }).catch(async (cause) => {
      if (!active) return;
      setCommentsError(cause instanceof Error ? cause.message : "Komentar tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    }).finally(() => { if (active) setCommentsLoading(false); });
    return () => { active = false; };
  }, [selected?.id, refresh]);

  useEffect(() => {
    if (!selected) { setAttachments([]); setAttachmentError(""); setPendingAttachmentAssetId(null); return; }
    let active = true;
    setPendingAttachmentAssetId(null);
    setAttachmentsLoading(true); setAttachmentError("");
    void mobileApi<TaskAttachmentsPayload>(`/api/mobile/tasks/${selected.id}/attachments`).then((result) => {
      if (active) setAttachments(result.attachments ?? []);
    }).catch(async (cause) => {
      if (!active) return;
      setAttachmentError(cause instanceof Error ? cause.message : "Lampiran tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    }).finally(() => { if (active) setAttachmentsLoading(false); });
    return () => { active = false; };
  }, [selected?.id, refresh]);

  useEffect(() => {
    if (!selected) { setHistory([]); setDetailError(""); return; }
    let active = true;
    setDetailLoading(true); setDetailError("");
    void mobileApi<TaskDetailPayload>(`/api/mobile/tasks/${selected.id}`).then((detail) => {
      if (!active) return;
      setHistory(detail.history ?? []);
      setSelected((current) => current?.id === detail.task.id ? { ...current, ...detail.task } : current);
    }).catch(async (cause) => {
      if (!active) return;
      setDetailError(cause instanceof Error ? cause.message : "Riwayat tugas belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    }).finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selected?.id, selected?.status, refresh]);

  useEffect(() => {
    if (!deepLinkedTaskId || openedTaskRef.current === deepLinkedTaskId) return;
    openedTaskRef.current = deepLinkedTaskId;
    setFieldFilter(null);
    setFilter("semua");
    const match = data?.tasks.find((task) => task.id === deepLinkedTaskId);
    if (match) {
      setSelected(match); setActionMessage(null);
      return;
    }
    let active = true;
    void mobileApi<TaskDetailPayload>(`/api/mobile/tasks/${deepLinkedTaskId}`).then((detail) => {
      if (active) { setSelected(detail.task); setActionMessage(null); }
    }).catch(async (cause) => {
      if (!active) return;
      setActionMessage({ kind: "error", text: cause instanceof Error ? cause.message : "Tugas dari notifikasi tidak dapat dibuka." });
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    });
    return () => { active = false; };
  }, [data, deepLinkedTaskId, refresh]);

  const scopedTasks = useMemo(() => data?.tasks ?? [], [data]);
  const counts = data?.summary ?? { total: 0, aktif: 0, terlambat: 0, selesai: 0 };
  const filtered = scopedTasks;

  if (status === "signed-out") return <Redirect href="/login" />;

  const unavailable = data?.availability.tasks === false;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
      >
        <PageHeader
          eyebrow="PUSAT PEKERJAAN"
          title="Tugas saya"
          subtitle={
            fieldFilter
              ? `Tugas bidang ${labelField(fieldFilter)} yang ditugaskan kepada akun Anda.`
              : "Tugas yang ditugaskan kepada akun Anda. Data dimuat langsung dari server Srikandi Buana."
          }
          onBack={() => router.back()}
        />

        {fieldFilter ? (
          <View style={styles.fieldBanner}>
            <View style={styles.fieldBannerCopy}>
              <Text style={styles.fieldBannerLabel}>FILTER BIDANG</Text>
              <Text style={styles.fieldBannerValue}>{labelField(fieldFilter)}</Text>
            </View>
            <Pressable
              onPress={() => setFieldFilter(null)}
              accessibilityRole="button"
              accessibilityLabel="Hapus filter bidang"
              style={({ pressed }) => [styles.fieldBannerClear, pressed && styles.pressed]}
            >
              <Text style={styles.fieldBannerClearText}>Tampilkan semua</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.summaryRow}>
          <SummaryCard label="Aktif" value={data ? counts.aktif : "—"} active={filter === "aktif"} onPress={() => setFilter("aktif")} />
          <SummaryCard label="Terlambat" value={data ? counts.terlambat : "—"} tone={counts.terlambat > 0 ? "danger" : "default"} active={filter === "terlambat"} onPress={() => setFilter("terlambat")} />
          <SummaryCard label="Selesai" value={data ? counts.selesai : "—"} active={filter === "selesai"} onPress={() => setFilter("selesai")} />
        </View>

        <SectionHeader title="Daftar tugas" subtitle="Ketuk tugas untuk melihat detail." />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(["semua", "aktif", "terlambat", "selesai"] as FilterKey[]).map((key) => (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === key }}
              style={({ pressed }) => [styles.filterChip, filter === key && styles.filterChipActive, pressed && styles.pressed]}
            >
              <Text style={[styles.filterChipText, filter === key && styles.filterChipTextActive]}>
                {key[0].toUpperCase() + key.slice(1)}
              </Text>
              <View style={[styles.filterCount, filter === key && styles.filterCountActive]}>
                <Text style={[styles.filterCountText, filter === key && styles.filterCountTextActive]}>{data ? (key === "semua" ? counts.total : counts[key]) : "—"}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {loading && !data ? (
          <LoadingState label="Memuat tugas..." />
        ) : !hasPermission(identity, "member:self") ? (
          <EmptyState icon="task" title="Daftar tugas anggota" body={deepLinkedTaskId ? "Detail tugas dibuka dari notifikasi sesuai cakupan akses akun Anda." : "Daftar tugas hanya tersedia untuk anggota. Buka tugas yang dibagikan melalui notifikasi jika Anda memiliki akses pengelola."} />
        ) : unavailable ? (
          <EmptyState
            icon="task"
            title="Data tugas belum tersedia"
            body="Server belum dapat memuat tugas saat ini. Coba lagi beberapa saat lagi."
            actionLabel="Muat ulang"
            onAction={() => void load()}
          />
        ) : filtered.length > 0 ? (
          <View style={styles.list}>
            {filtered.map((task) => (
              <Pressable
                key={task.id}
                style={({ pressed }) => [styles.taskCard, task.isOverdue && styles.taskCardOverdue, pressed && styles.pressed]}
                onPress={() => { setSelected(task); setActionMessage(null); }}
                accessibilityRole="button"
                accessibilityLabel={`Buka detail tugas ${task.title}`}
              >
                <View style={styles.taskTop}>
                  <View style={styles.taskRefRow}>
                    <Text style={styles.taskRef}>{task.referenceNo}</Text>
                    <Text style={styles.taskField}>{labelField(task.fieldKey)}</Text>
                  </View>
                  <BadgePill label={statusText(task)} tone={statusTone(task)} />
                </View>
                <Text style={styles.taskTitle}>{task.title}</Text>
                <View style={styles.taskMetaRow}>
                  <MetaChip icon="clock" text={formatDate(task.dueDate)} danger={task.isOverdue} />
                  <MetaChip icon="info" text={`Prioritas ${priorityLabel[task.priority]}`} />
                </View>
              </Pressable>
            ))}
            {data?.page.hasMore ? <Pressable
              accessibilityRole="button"
              disabled={loadingMore}
              onPress={() => void loadMore()}
              style={({ pressed }) => [styles.loadMoreButton, pressed && styles.pressed, loadingMore && styles.actionDisabled]}
            ><Text style={styles.loadMoreText}>{loadingMore ? "Memuat tugas..." : `Muat tugas berikutnya (${Math.max((data?.page.filteredTotal ?? 0) - (data?.tasks.length ?? 0), 0)} tersisa)`}</Text></Pressable> : null}
            {paginationError ? <Text accessibilityRole="alert" style={styles.historyError}>{paginationError}</Text> : null}
          </View>
        ) : (
          <EmptyState
            icon="task"
            title={
              (data?.summary.total ?? 0) > 0
                ? "Tidak ada tugas untuk filter ini"
                : fieldFilter
                  ? `Belum ada tugas ${labelField(fieldFilter)}`
                  : "Belum ada tugas"
            }
            body={
              (data?.summary.total ?? 0) > 0
                ? "Coba pilih filter status lain untuk melihat tugas dengan status berbeda."
                : fieldFilter
                  ? "Tidak ada tugas pada bidang ini untuk akun Anda. Anda bisa melihat semua bidang."
                  : "Tugas yang ditugaskan kepada akun ini akan muncul di sini."
            }
            actionLabel={(data?.summary.total ?? 0) > 0 ? "Lihat semua status" : fieldFilter ? "Lihat semua bidang" : undefined}
            onAction={
              (data?.summary.total ?? 0) > 0
                ? () => setFilter("semua")
                : fieldFilter
                  ? () => setFieldFilter(null)
                  : undefined
            }
          />
        )}

        {luring ? (
          <Text style={styles.luringBanner}>
            Mode luring — menampilkan data tersimpan {luring}. Tindakan tetap butuh koneksi server agar waktu
            kejadian tercatat jujur.
          </Text>
        ) : null}
        {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}

        {hasPermission(identity, "organization:read") && hasAnyPermission(identity, ["approval:read", "finance:journal:approve", "field:organisasi:review", "organization:team:approve"]) ? <>
          <SectionHeader title="Persetujuan organisasi" subtitle="Tinjau item yang menunggu keputusan Anda." />
          <Pressable accessibilityRole="button" onPress={() => router.push("/approvals")} style={({ pressed }) => [styles.approvalCard, pressed && styles.pressed]}>
            <View style={styles.approvalRow}>
              <IconBadge name="shield" background={theme.color.surfaceSoft} color={theme.color.forest} />
              <View style={styles.approvalCopy}>
                <Text style={styles.approvalTitle}>Buka antrean persetujuan</Text>
                <Text style={styles.approvalBody}>Lihat dan tindak lanjuti jurnal, pengajuan keanggotaan, atau rencana bidang sesuai akses akun Anda.</Text>
              </View>
              <Text style={styles.approvalArrow}>›</Text>
            </View>
          </Pressable>
        </> : null}

        <Card style={styles.footerCard} tone="soft">
          <Text style={styles.footerTitle}>Catatan</Text>
          <Text style={styles.footerBody}>
            Anda dapat memperbarui status, berdiskusi, dan menambahkan lampiran ke tugas sesuai cakupan akses akun. Berkas divalidasi server dan hanya dapat diunduh oleh peserta/pengelola tugas yang berwenang.
          </Text>
        </Card>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => { setSelected(null); setActionMessage(null); }}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable style={styles.modalDismiss} onPress={() => { setSelected(null); setActionMessage(null); }} accessibilityLabel="Tutup detail" />
          <View style={styles.modalCard}>
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>DETAIL TUGAS</Text>
            <Text style={styles.modalTitle}>{selected?.title ?? ""}</Text>
            {selected ? <View style={styles.modalBadgeRow}><BadgePill label={statusText(selected)} tone={statusTone(selected)} /></View> : null}

            <View style={styles.descriptionBox}>
              <Text style={styles.descriptionLabel}>Deskripsi dan instruksi</Text>
              {selected?.description ? <RichText value={selected.description} style={styles.descriptionText} /> : <Text style={styles.descriptionEmpty}>Tidak ada deskripsi tambahan pada tugas ini.</Text>}
            </View>

            <View style={styles.modalRows}>
              <DetailRow label="Referensi" value={selected?.referenceNo ?? "-"} />
              <DetailRow label="Bidang" value={selected ? labelField(selected.fieldKey) : "-"} />
              <DetailRow label="Prioritas" value={selected ? priorityLabel[selected.priority] : "-"} />
              <DetailRow label="Tenggat" value={selected ? formatDate(selected.dueDate) : "-"} danger={selected?.isOverdue} />
              <DetailRow label="Status" value={selected ? statusLabel[selected.status] : "-"} />
            </View>

            <View style={styles.historyBox}>
              <Text style={styles.descriptionLabel}>Riwayat perubahan</Text>
              {detailLoading ? <Text style={styles.historyHint}>Memuat riwayat...</Text> : detailError ? <Text style={styles.historyError}>{detailError}</Text> : history.length ? history.map((item) => (
                <View key={item.id} style={styles.historyRow}>
                  <View style={styles.historyDot} />
                  <View style={styles.historyCopy}>
                    <Text style={styles.historyTitle}>{item.status && item.status in statusLabel ? statusLabel[item.status as Task["status"]] : item.action.replace(/[._]/g, " ")}</Text>
                    <Text style={styles.historyMeta}>{item.actor} · {item.occurredAt}</Text>
                  </View>
                </View>
              )) : <Text style={styles.historyHint}>Belum ada riwayat perubahan yang tercatat.</Text>}
            </View>

            {actionMessage ? (
              <View style={[styles.actionMessage, actionMessage.kind === "ok" ? styles.actionMessageOk : styles.actionMessageErr]}>
                <Text style={[styles.actionMessageText, actionMessage.kind === "ok" ? styles.actionMessageTextOk : styles.actionMessageTextErr]}>{actionMessage.text}</Text>
              </View>
            ) : null}

            {selected && hasPermission(identity, "member:self") && (selected.status === "belum" || selected.status === "proses") ? (
              <Pressable
                disabled={savingTaskId === selected.id}
                onPress={() => void updateTaskStatus(selected, selected.status === "belum" ? "proses" : "selesai")}
                accessibilityRole="button"
                accessibilityLabel={selected.status === "belum" ? "Mulai kerjakan tugas" : "Tandai tugas selesai"}
                style={({ pressed }) => [
                  styles.primaryActionWrap,
                  (pressed || savingTaskId === selected.id) && styles.pressed,
                  savingTaskId === selected.id && styles.actionDisabled
                ]}
              >
                <LinearGradient
                  colors={selected.status === "belum" ? ["#0B8C66", "#066145"] : ["#0E7A5A", "#044E38"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryAction}
                >
                  {savingTaskId === selected.id ? (
                    <Text style={styles.primaryActionText}>Menyimpan...</Text>
                  ) : (
                    <Text style={styles.primaryActionText}>
                      {selected.status === "belum" ? "Mulai kerjakan" : "Tandai selesai"}
                    </Text>
                  )}
                </LinearGradient>
              </Pressable>
            ) : null}

            <View style={styles.commentsBox}>
              <View style={styles.commentsHeading}><Text style={styles.descriptionLabel}>Komentar tugas</Text><Text style={styles.commentsCount}>{comments.length}</Text></View>
              {commentsLoading ? <Text style={styles.historyHint}>Memuat komentar...</Text> : null}
              {commentsError ? <Text accessibilityRole="alert" style={styles.historyError}>{commentsError}</Text> : null}
              {!commentsLoading && !commentsError && comments.length === 0 ? <Text style={styles.historyHint}>Belum ada komentar. Tambahkan catatan agar perkembangan tugas tercatat.</Text> : null}
              {comments.map((comment) => <View key={comment.id} style={styles.commentItem}>
                <View style={styles.commentMeta}><Text style={styles.commentAuthor}>{comment.author || "Anggota"}</Text><Text style={styles.commentDate}>{formatTimestamp(comment.createdAt)}</Text></View>
                <Text selectable style={styles.commentBody}>{comment.body}</Text>
              </View>)}
              <TextInput
                value={commentDraft}
                onChangeText={setCommentDraft}
                multiline
                maxLength={3000}
                editable={!savingComment}
                placeholder="Tulis komentar tentang tugas ini..."
                placeholderTextColor={theme.color.muted}
                style={styles.commentInput}
                textAlignVertical="top"
                accessibilityLabel="Tulis komentar tugas"
              />
              <Pressable
                accessibilityRole="button"
                disabled={!commentDraft.trim() || savingComment}
                onPress={() => void addComment()}
                style={({ pressed }) => [styles.commentButton, (!commentDraft.trim() || savingComment) && styles.actionDisabled, pressed && styles.pressed]}
              ><Text style={styles.commentButtonText}>{savingComment ? "Menyimpan komentar..." : "Kirim komentar"}</Text></Pressable>
              <View style={styles.attachmentSection}>
                <Text style={styles.descriptionLabel}>Lampiran</Text>
                {attachmentsLoading ? <Text style={styles.historyHint}>Memuat lampiran...</Text> : null}
                {attachmentError ? <Text accessibilityRole="alert" style={styles.historyError}>{attachmentError}</Text> : null}
                {attachments.map((attachment) => <Pressable
                  key={attachment.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Buka lampiran ${attachment.fileName}`}
                  disabled={downloadingAssetId !== null}
                  onPress={() => void openAttachment(attachment)}
                  style={({ pressed }) => [styles.attachmentItem, pressed && styles.pressed]}
                >
                  <View style={styles.attachmentCopy}>
                    <Text numberOfLines={2} style={styles.attachmentName}>{attachment.fileName}</Text>
                    <Text style={styles.attachmentMeta}>{Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB · {formatTimestamp(attachment.createdAt)}</Text>
                  </View>
                  <Text style={styles.attachmentAction}>{downloadingAssetId === attachment.assetId ? "Membuka..." : "Buka"}</Text>
                </Pressable>)}
                <Pressable
                  accessibilityRole="button"
                  disabled={uploadingAttachment}
                  onPress={() => void (pendingAttachmentAssetId ? retryAttachmentLink() : addAttachment())}
                  style={({ pressed }) => [styles.attachButton, uploadingAttachment && styles.actionDisabled, pressed && styles.pressed]}
                ><Text style={styles.attachButtonText}>{uploadingAttachment ? (pendingAttachmentAssetId ? "Menautkan..." : "Mengunggah...") : pendingAttachmentAssetId ? "Coba tautkan file yang sudah diunggah" : "Pilih dan unggah lampiran"}</Text></Pressable>
                <Text style={styles.attachmentNote}>PDF, gambar, dokumen Office, atau MP4 · maksimum 3 MiB per file. File diverifikasi server dan privat untuk pengguna yang berwenang atas tugas.</Text>
              </View>
            </View>

            <Pressable style={({ pressed }) => [styles.modalClose, pressed && styles.pressed]} onPress={() => { setSelected(null); setActionMessage(null); }} accessibilityRole="button">
              <Text style={styles.modalCloseText}>Tutup</Text>
            </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function SummaryCard({
  label,
  value,
  tone = "default",
  active,
  onPress
}: {
  label: string;
  value: number | string;
  tone?: "default" | "danger";
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.summaryCard, active && styles.summaryCardActive, pressed && styles.pressed]}
    >
      <Text style={[styles.summaryValue, tone === "danger" && styles.dangerValue, active && styles.summaryValueActive]}>{value}</Text>
      <Text style={[styles.summaryLabel, active && styles.summaryLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function MetaChip({ icon, text, danger = false }: { icon: "clock" | "info"; text: string; danger?: boolean }) {
  return (
    <View style={styles.metaChip}>
      <AppIcon name={icon} size={13} color={danger ? theme.color.danger : theme.color.muted} style={styles.metaChipIcon} />
      <Text style={[styles.metaChipText, danger && styles.dangerText]}>{text}</Text>
    </View>
  );
}

function DetailRow({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, danger && styles.dangerText]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28 },
  luringBanner: {
    fontSize: 12, color: theme.color.inkSoft, backgroundColor: theme.color.goldSoft,
    borderRadius: 10, padding: 10, lineHeight: 17, marginBottom: 10,
  },
  summaryRow: { flexDirection: "row", gap: 10, marginBottom: 6 },
  fieldBanner: {
    marginTop: 10,
    marginBottom: 8,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.primarySoft,
    borderWidth: 1,
    borderColor: "#CFE3D9",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  fieldBannerCopy: { flex: 1 },
  fieldBannerLabel: { color: theme.color.forest, fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  fieldBannerValue: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginTop: 4 },
  fieldBannerClear: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  fieldBannerClearText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  summaryCard: {
    flex: 1,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.md,
    padding: 14,
    minHeight: 82
  },
  summaryCardActive: { borderColor: theme.color.primary, backgroundColor: theme.color.primarySoft },
  summaryValue: { color: theme.color.forest, fontSize: 26, fontWeight: "900" },
  summaryValueActive: { color: theme.color.forestDeep },
  dangerValue: { color: theme.color.danger },
  summaryLabel: { color: theme.color.muted, fontSize: 11, marginTop: 6, fontWeight: "600" },
  summaryLabelActive: { color: theme.color.forest },
  filterRow: { gap: 8, paddingBottom: 4, marginBottom: 12 },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  filterChipActive: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  filterChipText: { color: theme.color.inkSoft, fontSize: 12, fontWeight: "700" },
  filterChipTextActive: { color: "#FFFFFF" },
  filterCount: { minWidth: 22, paddingHorizontal: 6, height: 22, borderRadius: 11, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center" },
  filterCountActive: { backgroundColor: "rgba(255,255,255,0.18)" },
  filterCountText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  filterCountTextActive: { color: "#FFFFFF" },
  list: { gap: 10 },
  taskCard: {
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.lg,
    padding: 16
  },
  taskCardOverdue: { borderColor: "#EBCFCB", backgroundColor: "#FFFBFA" },
  loadMoreButton: { minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, marginTop: 6, backgroundColor: theme.color.surface },
  loadMoreText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  taskTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  taskRefRow: { flex: 1, paddingTop: 2 },
  taskRef: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  taskField: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  taskTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginTop: 10, lineHeight: 22 },
  taskMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 12 },
  metaChip: { flexDirection: "row", alignItems: "center", minHeight: 20 },
  metaChipIcon: { marginRight: 2 },
  metaChipText: { color: theme.color.muted, fontSize: 11, lineHeight: 16 },
  dangerText: { color: theme.color.danger, fontWeight: "700" },
  approvalCard: { padding: 14 },
  approvalRow: { flexDirection: "row", alignItems: "flex-start" },
  approvalCopy: { flex: 1, marginLeft: 12 },
  approvalArrow: { color: theme.color.forest, fontSize: 24, fontWeight: "700", alignSelf: "center", marginLeft: 8 },
  approvalTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  approvalBody: { color: theme.color.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  footerCard: { marginTop: 18 },
  footerTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  footerBody: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18, marginTop: 6 },
  pressed: { opacity: 0.84 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(16, 35, 28, 0.34)", justifyContent: "flex-end" },
  modalDismiss: { flex: 1 },
  modalCard: {
    maxHeight: "90%",
    backgroundColor: theme.color.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    borderWidth: 1,
    borderColor: theme.color.border
  },
  modalScroll: { flexShrink: 1 },
  modalScrollContent: { paddingBottom: 18 },
  modalHandle: { alignSelf: "center", width: 42, height: 4, borderRadius: 2, backgroundColor: "#D7E4DE", marginBottom: 16 },
  modalEyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.6 },
  modalTitle: { color: theme.color.ink, fontSize: 24, lineHeight: 30, fontWeight: "800", marginTop: 8 },
  modalBadgeRow: { marginTop: 12, marginBottom: 4 },
  descriptionBox: { marginTop: 10, padding: 12, borderRadius: 13, backgroundColor: "#F7FAF8", borderWidth: 1, borderColor: theme.color.border },
  descriptionLabel: { color: theme.color.ink, fontSize: 11, fontWeight: "800", marginBottom: 5 },
  descriptionText: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 18 },
  descriptionEmpty: { color: theme.color.muted, fontSize: 11, lineHeight: 16 },
  modalRows: { marginTop: 8 },
  historyBox: { marginTop: 13, padding: 12, borderRadius: 13, backgroundColor: "#F7FAF8", borderWidth: 1, borderColor: theme.color.border },
  historyRow: { flexDirection: "row", alignItems: "flex-start", gap: 9, paddingTop: 10 },
  historyDot: { width: 7, height: 7, marginTop: 4, borderRadius: 4, backgroundColor: theme.color.primary },
  historyCopy: { flex: 1 },
  historyTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "800", textTransform: "capitalize" },
  historyMeta: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  historyHint: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 6 },
  historyError: { color: theme.color.danger, fontSize: 10, lineHeight: 15, marginTop: 6 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  detailLabel: { color: theme.color.muted, fontSize: 12, lineHeight: 18 },
  detailValue: { color: theme.color.ink, fontSize: 12, lineHeight: 18, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  modalNoteBox: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 16, padding: 14, backgroundColor: theme.color.infoBg, borderRadius: theme.radius.md },
  modalNote: { flex: 1, color: theme.color.inkSoft, fontSize: 12, lineHeight: 18 },
  primaryActionWrap: { marginTop: 18, borderRadius: 14, overflow: "hidden" },
  primaryAction: { minHeight: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primaryActionDone: { backgroundColor: theme.color.forestDeep },
  primaryActionText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  actionDisabled: { opacity: 0.6 },
  actionMessage: { marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1 },
  actionMessageOk: { backgroundColor: "#EDF8F2", borderColor: "#CFE6D8" },
  actionMessageErr: { backgroundColor: "#FFF6F5", borderColor: "#F0D8D5" },
  actionMessageText: { fontSize: 12, lineHeight: 18, fontWeight: "600" },
  actionMessageTextOk: { color: theme.color.forest },
  actionMessageTextErr: { color: theme.color.danger },
  commentsBox: { marginTop: 14, padding: 12, borderRadius: 13, backgroundColor: "#F7FAF8", borderWidth: 1, borderColor: theme.color.border },
  commentsHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  commentsCount: { color: theme.color.muted, fontSize: 10, fontWeight: "800" },
  commentItem: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  commentMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  commentAuthor: { color: theme.color.ink, fontSize: 10, fontWeight: "800", flexShrink: 1 },
  commentDate: { color: theme.color.muted, fontSize: 9 },
  commentBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 16, marginTop: 5 },
  commentInput: { minHeight: 82, maxHeight: 150, borderWidth: 1, borderColor: theme.color.border, borderRadius: 10, backgroundColor: theme.color.surface, padding: 10, color: theme.color.ink, fontSize: 11, lineHeight: 16, marginTop: 12 },
  commentButton: { minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: theme.color.forest, marginTop: 8 },
  commentButtonText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  attachmentSection: { marginTop: 15, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.color.border },
  attachmentItem: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  attachmentCopy: { flex: 1 },
  attachmentName: { color: theme.color.ink, fontSize: 10, fontWeight: "700" },
  attachmentMeta: { color: theme.color.muted, fontSize: 9, marginTop: 4 },
  attachmentAction: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  attachButton: { minHeight: 40, alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderColor: theme.color.primary, borderRadius: 10, marginTop: 10 },
  attachButtonText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  attachmentNote: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 9 },
  modalClose: { marginTop: 10, minHeight: 50, borderRadius: 14, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  modalCloseText: { color: theme.color.forest, fontSize: 14, fontWeight: "800" }
});
