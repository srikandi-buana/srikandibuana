import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { RichText } from "@/rich-text";
import { theme } from "@/theme";
import { BadgePill, Card, EmptyState, ErrorNotice, LoadingState, PageHeader, PrimaryButton, Screen, SectionHeader } from "@/ui";

type Reply = {
  id: string; penulis: string; penulisId: string; isi: string; waktu: string; status: string;
  catatanModerasi: string | null; jumlahSuka: number; disukaiSaya: boolean; canEdit: boolean; canReport: boolean;
};
type Topic = {
  id: string; slug: string; judul: string; isi: string; penulis: string; penulisId: string;
  kategori: string; kategoriSlug: string; jenis: string; status: string; catatanModerasi: string | null;
  waktu: string; dilihat: number; jumlahSuka: number; disukaiSaya: boolean; balasan: Reply[];
};
type Payload = { ok: true; topic: Topic; permissions: { canReply: boolean; canEdit: boolean; canReport: boolean; canModerate: boolean } };
const reportReasons = [
  { key: "spam", label: "Spam" }, { key: "pelecehan", label: "Pelecehan" },
  { key: "data_pribadi", label: "Data pribadi" }, { key: "informasi_salah", label: "Informasi salah" },
  { key: "lainnya", label: "Lainnya" },
] as const;

function ReportForm({ reason, setReason, detail, setDetail, onSubmit, onCancel }: {
  reason: string; setReason: (value: string) => void; detail: string; setDetail: (value: string) => void;
  onSubmit: () => void; onCancel: () => void;
}) {
  return <View style={styles.inlineForm}>
    <Text style={styles.formLabel}>Alasan laporan</Text>
    <View style={styles.actionsRow}>{reportReasons.map((item) => <Pressable key={item.key} onPress={() => setReason(item.key)} style={[styles.reason, reason === item.key && styles.reasonActive]}><Text style={[styles.reasonText, reason === item.key && styles.reasonTextActive]}>{item.label}</Text></Pressable>)}</View>
    <TextInput value={detail} onChangeText={setDetail} maxLength={1500} multiline placeholder="Keterangan opsional" placeholderTextColor={theme.color.muted} style={styles.replyInput} />
    <View style={styles.actionsRow}><Pressable onPress={onSubmit}><Text style={styles.dangerLink}>Kirim laporan</Text></Pressable><Pressable onPress={onCancel}><Text style={styles.actionLink}>Batal</Text></Pressable></View>
  </View>;
}

function ModerationForm({ note, setNote, onDecide }: { note: string; setNote: (value: string) => void; onDecide: (decision: "aktif" | "disembunyikan" | "ditolak" | "dihapus") => void }) {
  return <View style={styles.moderationForm}>
    <Text style={styles.formLabel}>Moderasi pengurus</Text>
    <TextInput value={note} onChangeText={setNote} maxLength={1000} placeholder="Catatan untuk penulis (opsional)" placeholderTextColor={theme.color.muted} style={styles.titleInput} />
    <View style={styles.actionsRow}>
      <Pressable onPress={() => onDecide("aktif")}><Text style={styles.actionLink}>Terbitkan</Text></Pressable>
      <Pressable onPress={() => onDecide("disembunyikan")}><Text style={styles.actionLink}>Sembunyikan</Text></Pressable>
      <Pressable onPress={() => onDecide("ditolak")}><Text style={styles.dangerLink}>Tolak</Text></Pressable>
      <Pressable onPress={() => Alert.alert("Hapus konten?", "Tindakan ini akan menghapus konten dari forum.", [{ text: "Batal", style: "cancel" }, { text: "Hapus", style: "destructive", onPress: () => onDecide("dihapus") }])}><Text style={styles.dangerLink}>Hapus</Text></Pressable>
    </View>
  </View>;
}

function plainText(value: string) {
  return value.replace(/<br\s*\/?\s*>/gi, "\n").replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").trim();
}

export default function ForumTopicDetailScreen() {
  const { slug: rawSlug } = useLocalSearchParams<{ slug: string }>();
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
  const { status, refresh } = useAuth();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replyText, setReplyText] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [savingLike, setSavingLike] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionFailed, setActionFailed] = useState(false);
  const [editTarget, setEditTarget] = useState<"topic" | string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [reportTarget, setReportTarget] = useState<{ type: "topic" | "reply"; id: string } | null>(null);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetail, setReportDetail] = useState("");
  const [moderationNote, setModerationNote] = useState("");

  const load = useCallback(async () => {
    if (!slug) return;
    setLoading(true); setError("");
    try { setData(await mobileApi<Payload>(`/api/mobile/forum/topics/${encodeURIComponent(slug)}`)); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "Detail topik belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [slug, refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function runAction(action: "edit" | "withdraw" | "delete" | "report" | "moderate", type: "topic" | "reply", id: string, extra: Record<string, unknown> = {}) {
    if (!data) return;
    setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/forum/actions", { method: "POST", body: JSON.stringify({ action, type, id, slug: data.topic.slug, ...extra }) });
      setActionFailed(false); setActionMessage(result.pesan); setEditTarget(null); setReportTarget(null); await load();
    } catch (cause) {
      setActionFailed(true); setActionMessage(cause instanceof Error ? cause.message : "Aksi belum dapat diselesaikan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    }
  }

  function startTopicEdit(current: Topic) {
    const begin = () => { setEditTarget("topic"); setEditTitle(current.judul); setEditContent(plainText(current.isi)); };
    if (/<[a-z][\s\S]*>/i.test(current.isi)) {
      Alert.alert("Format rich text", "Editor native saat ini menyimpan suntingan sebagai teks biasa. Format, tabel, dan gambar tertanam pada isi ini akan hilang jika Anda menyimpan perubahan.", [
        { text: "Batal", style: "cancel" }, { text: "Lanjutkan", onPress: begin },
      ]);
    } else begin();
  }

  function startReplyEdit(reply: Reply) {
    const begin = () => { setEditTarget(reply.id); setEditContent(plainText(reply.isi)); };
    if (/<[a-z][\s\S]*>/i.test(reply.isi)) {
      Alert.alert("Format rich text", "Editor native saat ini menyimpan suntingan sebagai teks biasa. Format pada balasan ini akan hilang jika Anda menyimpan perubahan.", [
        { text: "Batal", style: "cancel" }, { text: "Lanjutkan", onPress: begin },
      ]);
    } else begin();
  }

  function confirmAction(label: string, action: "withdraw" | "delete", type: "topic" | "reply", id: string) {
    Alert.alert(label, action === "delete" ? "Konten akan ditandai dihapus dari forum. Lanjutkan?" : "Konten akan ditarik dari forum. Lanjutkan?", [
      { text: "Batal", style: "cancel" }, { text: action === "delete" ? "Hapus" : "Tarik", style: "destructive", onPress: () => void runAction(action, type, id) },
    ]);
  }

  async function submitReply() {
    if (!data || savingReply) return;
    const content = replyText.trim();
    if (content.length < 2) { setActionFailed(true); setActionMessage("Balasan minimal 2 karakter."); return; }
    setSavingReply(true); setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/forum/reply", { method: "POST", body: JSON.stringify({ slug: data.topic.slug, content }) });
      setReplyText(""); setActionFailed(false); setActionMessage(result.pesan); await load();
    } catch (cause) {
      setActionFailed(true); setActionMessage(cause instanceof Error ? cause.message : "Balasan belum dapat dikirim.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSavingReply(false); }
  }

  async function toggleReplyLike(reply: Reply) {
    try {
      const result = await mobileApi<{ ok: true; jumlah_suka: number; disukai_saya: boolean }>("/api/mobile/forum/like", { method: "POST", body: JSON.stringify({ targetType: "reply", replyId: reply.id, liked: !reply.disukaiSaya }) });
      setData((current) => current ? { ...current, topic: { ...current.topic, balasan: current.topic.balasan.map((item) => item.id === reply.id ? { ...item, jumlahSuka: result.jumlah_suka, disukaiSaya: result.disukai_saya } : item) } } : current);
    } catch (cause) { setActionFailed(true); setActionMessage(cause instanceof Error ? cause.message : "Apresiasi balasan gagal disimpan."); }
  }

  async function toggleLike() {
    if (!data || savingLike) return;
    setSavingLike(true); setActionMessage("");
    try {
      const result = await mobileApi<{ ok: true; jumlah_suka: number; disukai_saya: boolean }>("/api/mobile/forum/like", { method: "POST", body: JSON.stringify({ topicId: data.topic.id, liked: !data.topic.disukaiSaya }) });
      setData((current) => current ? { ...current, topic: { ...current.topic, jumlahSuka: result.jumlah_suka, disukaiSaya: result.disukai_saya } } : current);
      setActionFailed(false); setActionMessage(result.disukai_saya ? "Apresiasi Anda tercatat." : "Apresiasi dibatalkan.");
    } catch (cause) { setActionFailed(true); setActionMessage(cause instanceof Error ? cause.message : "Apresiasi belum dapat disimpan."); }
    finally { setSavingLike(false); }
  }

  const topic = data?.topic;
  const activeReplies = topic?.balasan.filter((reply) => reply.status === "aktif") ?? [];

  return <Screen refreshing={loading} onRefresh={() => void load()}>
    <PageHeader eyebrow="RUANG DISKUSI" title="Detail topik" subtitle="Baca percakapan dan ikut berkontribusi." onBack={() => router.back()} />
    {loading && !topic ? <LoadingState label="Memuat topik dan balasan..." /> : null}
    {!!error && !topic ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
    {topic ? <>
      <Card style={styles.topicCard}>
        <View style={styles.badgeRow}><BadgePill label={topic.kategori} tone="info" /><BadgePill label={topic.jenis} />{topic.status !== "aktif" ? <BadgePill label={topic.status} tone="warning" /> : null}</View>
        <Text style={styles.title}>{topic.judul}</Text>
        <Text style={styles.meta}>{topic.penulis} · {topic.waktu} · {topic.dilihat} dilihat</Text>
        <RichText value={topic.isi} style={styles.body} />
        {topic.catatanModerasi ? <Text style={styles.moderation}>Catatan pengurus: {plainText(topic.catatanModerasi)}</Text> : null}
        {topic.status === "aktif" || topic.disukaiSaya ? <Pressable accessibilityRole="button" onPress={() => void toggleLike()} disabled={savingLike} style={[styles.likeButton, topic.disukaiSaya && styles.likeActive]}><Text style={[styles.likeText, topic.disukaiSaya && styles.likeTextActive]}>{savingLike ? "Menyimpan..." : topic.disukaiSaya ? `♥ Disukai · ${topic.jumlahSuka}` : `♡ Suka · ${topic.jumlahSuka}`}</Text></Pressable> : null}
        <View style={styles.actionsRow}>
          {data.permissions.canEdit ? <Pressable onPress={() => startTopicEdit(topic)}><Text style={styles.actionLink}>Sunting</Text></Pressable> : null}
          {data.permissions.canEdit && (topic.status === "aktif" || topic.status === "terkunci") ? <Pressable onPress={() => confirmAction("Tarik topik?", "withdraw", "topic", topic.id)}><Text style={styles.actionLink}>Tarik</Text></Pressable> : null}
          {data.permissions.canEdit ? <Pressable onPress={() => confirmAction("Hapus topik?", "delete", "topic", topic.id)}><Text style={styles.dangerLink}>Hapus</Text></Pressable> : null}
          {data.permissions.canReport ? <Pressable onPress={() => setReportTarget({ type: "topic", id: topic.id })}><Text style={styles.actionLink}>Laporkan</Text></Pressable> : null}
        </View>
        {editTarget === "topic" ? <View style={styles.inlineForm}><Text style={styles.formLabel}>Sunting topik</Text><TextInput value={editTitle} onChangeText={setEditTitle} maxLength={160} style={styles.titleInput} placeholder="Judul" /><TextInput value={editContent} onChangeText={setEditContent} multiline maxLength={8000} style={styles.replyInput} placeholder="Isi" /><View style={styles.actionsRow}><Pressable onPress={() => void runAction("edit", "topic", topic.id, { title: editTitle, content: editContent, resubmit: ["ditarik", "ditolak", "disembunyikan"].includes(topic.status) })}><Text style={styles.actionLink}>Simpan perubahan</Text></Pressable><Pressable onPress={() => setEditTarget(null)}><Text style={styles.actionLink}>Batal</Text></Pressable></View></View> : null}
        {reportTarget?.type === "topic" ? <ReportForm reason={reportReason} setReason={setReportReason} detail={reportDetail} setDetail={setReportDetail} onSubmit={() => void runAction("report", "topic", topic.id, { reason: reportReason, detail: reportDetail })} onCancel={() => setReportTarget(null)} /> : null}
        {data.permissions.canModerate ? <ModerationForm note={moderationNote} setNote={setModerationNote} onDecide={(decision) => void runAction("moderate", "topic", topic.id, { decision, note: moderationNote })} /> : null}
      </Card>
      <SectionHeader title="Balasan" subtitle={`${activeReplies.length} balasan`} />
      {topic.balasan.length ? topic.balasan.map((reply) => <Card key={reply.id} style={styles.replyCard}>
        <Text style={styles.meta}>{reply.penulis} · {reply.waktu}{reply.status !== "aktif" ? ` · ${reply.status}` : ""}</Text>
        <RichText value={reply.isi} style={styles.body} />
        {reply.catatanModerasi ? <Text style={styles.moderation}>Catatan pengurus: {plainText(reply.catatanModerasi)}</Text> : null}
        <View style={styles.actionsRow}>
          <Pressable onPress={() => void toggleReplyLike(reply)} style={[styles.likeButton, styles.replyLike, reply.disukaiSaya && styles.likeActive]}><Text style={[styles.likeText, reply.disukaiSaya && styles.likeTextActive]}>{reply.disukaiSaya ? "♥" : "♡"} {reply.jumlahSuka}</Text></Pressable>
          {reply.canEdit ? <Pressable onPress={() => startReplyEdit(reply)}><Text style={styles.actionLink}>Sunting</Text></Pressable> : null}
          {reply.canEdit && reply.status === "aktif" ? <Pressable onPress={() => confirmAction("Tarik balasan?", "withdraw", "reply", reply.id)}><Text style={styles.actionLink}>Tarik</Text></Pressable> : null}
          {reply.canEdit ? <Pressable onPress={() => confirmAction("Hapus balasan?", "delete", "reply", reply.id)}><Text style={styles.dangerLink}>Hapus</Text></Pressable> : null}
          {reply.canReport ? <Pressable onPress={() => setReportTarget({ type: "reply", id: reply.id })}><Text style={styles.actionLink}>Laporkan</Text></Pressable> : null}
        </View>
        {editTarget === reply.id ? <View style={styles.inlineForm}><Text style={styles.formLabel}>Sunting balasan</Text><TextInput value={editContent} onChangeText={setEditContent} multiline maxLength={8000} style={styles.replyInput} /><View style={styles.actionsRow}><Pressable onPress={() => void runAction("edit", "reply", reply.id, { content: editContent, resubmit: ["ditarik", "ditolak", "disembunyikan"].includes(reply.status) })}><Text style={styles.actionLink}>Simpan perubahan</Text></Pressable><Pressable onPress={() => setEditTarget(null)}><Text style={styles.actionLink}>Batal</Text></Pressable></View></View> : null}
        {reportTarget?.type === "reply" && reportTarget.id === reply.id ? <ReportForm reason={reportReason} setReason={setReportReason} detail={reportDetail} setDetail={setReportDetail} onSubmit={() => void runAction("report", "reply", reply.id, { reason: reportReason, detail: reportDetail })} onCancel={() => setReportTarget(null)} /> : null}
        {data.permissions.canModerate ? <ModerationForm note={moderationNote} setNote={setModerationNote} onDecide={(decision) => void runAction("moderate", "reply", reply.id, { decision, note: moderationNote })} /> : null}
      </Card>) : <EmptyState icon="forum" title="Belum ada balasan" body="Jadilah yang pertama memberi tanggapan." />}
      {!!actionMessage ? <Text accessibilityRole={actionFailed ? "alert" : "text"} style={[styles.actionMessage, actionFailed && styles.actionError]}>{actionMessage}</Text> : null}
      {data.permissions.canReply ? <Card style={styles.replyForm}><SectionHeader title="Tulis balasan" subtitle="Balasan minimal 2 karakter, maksimal 8.000 karakter." /><TextInput value={replyText} onChangeText={setReplyText} editable={!savingReply} maxLength={8000} multiline textAlignVertical="top" placeholder="Tulis tanggapan yang sopan dan relevan..." placeholderTextColor={theme.color.muted} style={styles.replyInput} /><Text style={styles.counter}>{replyText.length}/8000</Text><PrimaryButton label={savingReply ? "Mengirim..." : "Kirim balasan"} onPress={() => void submitReply()} disabled={savingReply || replyText.trim().length < 2} loading={savingReply} /></Card> : <Card style={styles.closed}><Text style={styles.closedText}>Topik ini sedang tidak menerima balasan.</Text></Card>}
    </> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  topicCard: { marginBottom: 8 }, badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  title: { color: theme.color.ink, fontSize: 21, lineHeight: 29, fontWeight: "900", marginTop: 12 },
  meta: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 8 },
  body: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 23, marginTop: 14 },
  moderation: { color: "#8A5A12", backgroundColor: "#FFF5DC", fontSize: 11, lineHeight: 17, borderRadius: 10, padding: 10, marginTop: 12 },
  likeButton: { minHeight: 38, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 13, borderRadius: 11, backgroundColor: theme.color.forest, marginTop: 14 },
  replyLike: { minHeight: 32, paddingHorizontal: 10, marginTop: 0 }, likeActive: { backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: theme.color.border },
  likeText: { color: "#fff", fontSize: 11, fontWeight: "800" }, likeTextActive: { color: theme.color.forest },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, marginTop: 12 },
  actionLink: { color: theme.color.primary, fontSize: 11, fontWeight: "800" }, dangerLink: { color: "#A93B35", fontSize: 11, fontWeight: "800" },
  inlineForm: { gap: 8, marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: "#F7FAF8", borderWidth: 1, borderColor: theme.color.border },
  moderationForm: { gap: 7, marginTop: 14, padding: 11, borderRadius: 12, backgroundColor: "#FFF8E8", borderWidth: 1, borderColor: "#E9D6A5" },
  formLabel: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  reason: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border }, reasonActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  reasonText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" }, reasonTextActive: { color: "#fff" },
  titleInput: { minHeight: 42, borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, paddingHorizontal: 11, color: theme.color.ink, backgroundColor: "#fff", fontSize: 12 },
  replyCard: { marginBottom: 8 }, replyForm: { marginTop: 14 },
  replyInput: { minHeight: 100, maxHeight: 260, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, padding: 12, color: theme.color.ink, backgroundColor: "#FBFDFC", fontSize: 13, lineHeight: 19 },
  counter: { color: theme.color.muted, fontSize: 10, textAlign: "right", marginTop: 5, marginBottom: 10 },
  closed: { marginTop: 14 }, closedText: { color: theme.color.muted, fontSize: 12 },
  actionMessage: { color: theme.color.forest, backgroundColor: theme.color.primarySoft, borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 18, marginTop: 10, marginBottom: 10 },
  actionError: { color: "#A93B35", backgroundColor: "#FBECEB" },
});
