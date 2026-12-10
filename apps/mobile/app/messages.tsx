import { useCallback, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Redirect, useFocusEffect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type Conversation = {
  id: string;
  jenis: "pribadi" | "grup" | "komunitas";
  judul: string | null;
  fotoUrl: string | null;
  lawanNama: string | null;
  pratinjau: string;
  waktu: string | null;
  belumBaca: number;
  bisu: boolean;
  arsip: boolean;
  mengetik: boolean;
};
type MessageRequest = { id: string; percakapanId: string; pengirimNama: string; status: "menunggu" | "diterima" | "ditolak" | "diblokir"; pratinjau: string; kategori: "diikuti" | "lainnya" | "ditolak" | "diblokir" };
type InboxPayload = { ok: true; percakapan: Conversation[]; permintaan: MessageRequest[]; asisten: unknown };
type DirectoryPerson = { userId: string; nama: string; avatarUrl: string | null };
type DirectoryPayload = { ok: true; anggota: DirectoryPerson[] };
type StartPayload = { ok: true; percakapanId: string };

export default function MessagesScreen() {
  const { status, refresh } = useAuth();
  const [items, setItems] = useState<Conversation[]>([]);
  const [viewArchived, setViewArchived] = useState(false);
  const [requests, setRequests] = useState<MessageRequest[]>([]);
  const [requestBusy, setRequestBusy] = useState("");
  const [showGroup, setShowGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showDirectory, setShowDirectory] = useState(false);
  const [directory, setDirectory] = useState<DirectoryPerson[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [starting, setStarting] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApi<InboxPayload>("/api/pesan?tab=semua" + (viewArchived ? "&arsip=1" : ""));
      setItems(result.percakapan);
      setRequests(result.permintaan ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kotak pesan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      setLoading(false);
    }
  }, [refresh, viewArchived]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const openDirectory = async () => {
    setShowDirectory(true);
    setDirectoryLoading(true);
    try {
      const result = await mobileApi<DirectoryPayload>("/api/pesan/direktori");
      setDirectory(result.anggota);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Direktori anggota belum dapat dimuat.");
    } finally {
      setDirectoryLoading(false);
    }
  };

  const toggleGroupMember = (userId: string) => {
    setGroupMembers((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]
    );
  };

  const createGroup = async () => {
    const judul = groupTitle.trim();
    if (!judul || groupMembers.length < 1) {
      setError("Nama grup dan minimal satu anggota lain wajib dipilih.");
      return;
    }
    setStarting("group");
    setError("");
    try {
      const result = await mobileApi<StartPayload>("/api/pesan", {
        method: "POST",
        body: JSON.stringify({ judul, anggota: groupMembers })
      });
      setShowGroup(false);
      setShowDirectory(false);
      setGroupTitle("");
      setGroupMembers([]);
      router.push({ pathname: "/messages/[id]", params: { id: result.percakapanId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Grup belum dapat dibuat.");
    } finally {
      setStarting("");
    }
  };

  const resolveRequest = async (requestId: string, aksi: "terima" | "tolak" | "blokir") => {
    setRequestBusy(requestId + ":" + aksi);
    setError("");
    try {
      const result = await mobileApi<{ ok: true; permintaan: MessageRequest[] }>("/api/pesan/permintaan", {
        method: "POST",
        body: JSON.stringify({ permintaanId: requestId, aksi })
      });
      setRequests(result.permintaan ?? []);
      if (aksi === "terima") await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Permintaan pesan belum dapat diproses.");
    } finally {
      setRequestBusy("");
    }
  };

  const startDirect = async (person: DirectoryPerson) => {
    setStarting(person.userId);
    setError("");
    try {
      const result = await mobileApi<StartPayload>("/api/pesan", {
        method: "POST",
        body: JSON.stringify({ kepada: person.userId })
      });
      setShowDirectory(false);
      router.push({ pathname: "/messages/[id]", params: { id: result.percakapanId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Percakapan belum dapat dibuat.");
    } finally {
      setStarting("");
    }
  };

  if (status === "signed-out") return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>KOMUNIKASI</Text>
          <Text style={styles.title}>Pesan</Text>
          <Text style={styles.subtitle}>Percakapan pribadi dan grup anggota.</Text>
        </View>
        <Pressable onPress={() => void openDirectory()} accessibilityRole="button" style={styles.newButton}>
          <Text style={styles.newButtonText}>Pesan baru</Text>
        </Pressable>
      </View>

      <View style={styles.folderTabs}>
        <Pressable onPress={() => setViewArchived(false)} style={[styles.folderTab, !viewArchived && styles.folderTabActive]}>
          <Text style={[styles.folderTabText, !viewArchived && styles.folderTabTextActive]}>Utama</Text>
        </Pressable>
        <Pressable onPress={() => setViewArchived(true)} style={[styles.folderTab, viewArchived && styles.folderTabActive]}>
          <Text style={[styles.folderTabText, viewArchived && styles.folderTabTextActive]}>Arsip</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!viewArchived && requests.some((item) => item.status === "menunggu") ? (
          <View style={styles.requestSection}>
            <Text style={styles.requestHeading}>Permintaan pesan</Text>
            {requests.filter((item) => item.status === "menunggu").map((item) => (
              <View key={item.id} style={styles.requestCard}>
                <View style={styles.requestCopy}>
                  <Text style={styles.requestName}>{item.pengirimNama}</Text>
                  <Text style={styles.requestPreview} numberOfLines={2}>{item.pratinjau || "Meminta memulai percakapan."}</Text>
                </View>
                <View style={styles.requestActions}>
                  <Pressable disabled={!!requestBusy} onPress={() => void resolveRequest(item.id, "terima")} style={styles.acceptButton}>
                    {requestBusy === item.id + ":terima" ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.acceptText}>Terima</Text>}
                  </Pressable>
                  <Pressable disabled={!!requestBusy} onPress={() => void resolveRequest(item.id, "tolak")} style={styles.rejectButton}>
                    <Text style={styles.rejectText}>Tolak</Text>
                  </Pressable>
                  <Pressable disabled={!!requestBusy} onPress={() => void resolveRequest(item.id, "blokir")} style={styles.blockButton}>
                    <Text style={styles.blockText}>Blokir</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {loading && !items.length ? (
          <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.muted}>Memuat kotak pesan...</Text></View>
        ) : items.length ? (
          <View style={styles.list}>
            {items.filter((item) => viewArchived ? item.arsip : !item.arsip).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push({ pathname: "/messages/[id]", params: { id: item.id } })}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                accessibilityRole="button"
              >
                <View style={styles.avatar}><Text style={styles.avatarText}>{(item.judul ?? item.lawanNama ?? "SB").slice(0, 1).toUpperCase()}</Text></View>
                <View style={styles.itemCopy}>
                  <View style={styles.itemTop}>
                    <Text style={styles.name} numberOfLines={1}>{item.judul ?? item.lawanNama ?? "Percakapan"}</Text>
                    {item.waktu ? <Text style={styles.time}>{new Date(item.waktu).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</Text> : null}
                  </View>
                  <Text style={styles.preview} numberOfLines={1}>{item.mengetik ? "Sedang mengetik..." : item.pratinjau}</Text>
                </View>
                {item.belumBaca > 0 && <View style={styles.unread}><Text style={styles.unreadText}>{item.belumBaca > 99 ? "99+" : item.belumBaca}</Text></View>}
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <View style={styles.emptyMark}><Text style={styles.emptyGlyph}>✉</Text></View>
            <Text style={styles.emptyTitle}>{viewArchived ? "Belum ada percakapan di arsip" : "Belum ada percakapan"}</Text>
            <Text style={styles.muted}>{viewArchived ? "Percakapan yang Anda arsipkan akan tampil di sini." : "Mulai percakapan dengan anggota aktif organisasi Anda."}</Text>
            {!viewArchived ? <Pressable onPress={() => void openDirectory()} style={styles.emptyAction}><Text style={styles.emptyActionText}>Cari anggota</Text></Pressable> : null}
          </View>
        )}
        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}
        <Text style={styles.footerNote}>Daftar pesan dimuat dari layanan Pesan V9. Notifikasi push native dan pembaruan percakapan langsung belum diaktifkan.</Text>
      </ScrollView>

      <Modal visible={showDirectory} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowDirectory(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View><Text style={styles.modalTitle}>Pesan baru</Text><Text style={styles.muted}>Anggota aktif organisasi Anda</Text></View>
            <View style={styles.modalHeaderActions}>
              <Pressable onPress={() => { setShowDirectory(false); setShowGroup(true); }}><Text style={styles.close}>Buat grup</Text></Pressable>
              <Pressable onPress={() => setShowDirectory(false)}><Text style={styles.close}>Tutup</Text></Pressable>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent}>
            {directoryLoading ? <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View> : directory.map((person) => (
              <Pressable key={person.userId} disabled={!!starting} onPress={() => void startDirect(person)} style={styles.directoryItem}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{person.nama.slice(0,1).toUpperCase()}</Text></View>
                <Text style={styles.directoryName}>{person.nama}</Text>
                {starting === person.userId ? <ActivityIndicator color={theme.color.forest} /> : <Text style={styles.chevron}>›</Text>}
              </Pressable>
            ))}
            {!directoryLoading && !directory.length && <Text style={styles.muted}>Tidak ada anggota yang tersedia.</Text>}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={showGroup} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowGroup(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View><Text style={styles.modalTitle}>Buat grup</Text><Text style={styles.muted}>Pilih anggota dan nama grup.</Text></View>
            <Pressable onPress={() => setShowGroup(false)}><Text style={styles.close}>Tutup</Text></Pressable>
          </View>
          <View style={styles.groupForm}>
            <TextInput value={groupTitle} onChangeText={setGroupTitle} placeholder="Nama grup" placeholderTextColor={theme.color.muted} style={styles.groupInput} maxLength={120} />
            <Text style={styles.groupCount}>{groupMembers.length} anggota dipilih</Text>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent}>
            {directory.map((person) => {
              const selected = groupMembers.includes(person.userId);
              return (
                <Pressable key={person.userId} onPress={() => toggleGroupMember(person.userId)} style={[styles.directoryItem, selected && styles.directorySelected]}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{person.nama.slice(0,1).toUpperCase()}</Text></View>
                  <Text style={styles.directoryName}>{person.nama}</Text>
                  <Text style={styles.groupCheck}>{selected ? "✓" : "+"}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.groupFooter}>
            <Pressable disabled={starting === "group" || !groupTitle.trim() || !groupMembers.length} onPress={() => void createGroup()} style={[styles.createGroupButton, (starting === "group" || !groupTitle.trim() || !groupMembers.length) && styles.disabledButton]}>
              {starting === "group" ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.createGroupText}>Buat grup</Text>}
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 15, paddingBottom: 15 },
  headerCopy: { flex: 1 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 6 },
  subtitle: { color: theme.color.inkSoft, fontSize: 11, marginTop: 5 },
  newButton: { backgroundColor: theme.color.forest, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, marginLeft: 10 },
  newButtonText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  content: { paddingHorizontal: 17, paddingBottom: 25, flexGrow: 1 },
  folderTabs: { flexDirection: "row", gap: 7, paddingHorizontal: 20, paddingBottom: 10 },
  folderTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  folderTabActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  folderTabText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "800" },
  folderTabTextActive: { color: "#FFFFFF" },
  list: { gap: 7 },
  item: { minHeight: 76, borderRadius: 15, backgroundColor: theme.color.surface, borderColor: theme.color.border, borderWidth: 1, padding: 12, flexDirection: "row", alignItems: "center" },
  itemPressed: { opacity: 0.82 },
  avatar: { width: 43, height: 43, borderRadius: 15, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.color.forest, fontSize: 17, fontWeight: "900" },
  itemCopy: { flex: 1, marginLeft: 11 },
  itemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 7 },
  name: { flex: 1, color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  time: { color: theme.color.muted, fontSize: 9 },
  preview: { color: theme.color.muted, fontSize: 10, marginTop: 6 },
  unread: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: theme.color.forest, alignItems: "center", justifyContent: "center", paddingHorizontal: 5, marginLeft: 7 },
  unreadText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
  loading: { padding: 32, alignItems: "center", gap: 10 },
  muted: { color: theme.color.muted, fontSize: 10, lineHeight: 16 },
  empty: { marginTop: 50, backgroundColor: theme.color.surface, borderColor: theme.color.border, borderWidth: 1, borderRadius: 18, padding: 25, alignItems: "center" },
  emptyMark: { backgroundColor: theme.color.primarySoft, width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  emptyGlyph: { color: theme.color.forest, fontSize: 24 },
  emptyTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 15, marginBottom: 8 },
  emptyAction: { backgroundColor: theme.color.forest, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 15, marginTop: 15 },
  emptyActionText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  errorBox: { backgroundColor: theme.color.goldSoft, padding: 13, borderRadius: 12, marginTop: 15 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  retry: { color: theme.color.forest, fontWeight: "800", fontSize: 10, marginTop: 8 },
  footerNote: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 20 },
  modalSafe: { flex: 1, backgroundColor: theme.color.canvas },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 20, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  modalTitle: { color: theme.color.ink, fontSize: 18, fontWeight: "800", marginBottom: 4 },
  close: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  modalContent: { padding: 16, gap: 8 },
  directoryItem: { minHeight: 62, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  directoryName: { color: theme.color.ink, fontSize: 12, fontWeight: "700", flex: 1 },
  chevron: { color: theme.color.muted, fontSize: 22 },
  requestSection: { marginBottom: 18, gap: 9 },
  requestHeading: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  requestCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, padding: 13 },
  requestCopy: { marginBottom: 10 },
  requestName: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  requestPreview: { color: theme.color.muted, fontSize: 10, marginTop: 4, lineHeight: 15 },
  requestActions: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  acceptButton: { backgroundColor: theme.color.forest, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, minWidth: 70, alignItems: "center" },
  acceptText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
  rejectButton: { backgroundColor: theme.color.surfaceSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  rejectText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "800" },
  blockButton: { backgroundColor: "#FFF2F0", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  blockText: { color: theme.color.danger, fontSize: 9, fontWeight: "800" },
  modalHeaderActions: { flexDirection: "row", alignItems: "center", gap: 16 },
  directorySelected: { borderColor: theme.color.primary, backgroundColor: theme.color.primarySoft },
  groupForm: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  groupInput: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, paddingHorizontal: 13, color: theme.color.ink, fontSize: 12 },
  groupCount: { color: theme.color.muted, fontSize: 9, marginTop: 8 },
  groupCheck: { color: theme.color.forest, fontSize: 17, fontWeight: "900", paddingHorizontal: 7 },
  groupFooter: { padding: 15, borderTopWidth: 1, borderTopColor: theme.color.border },
  createGroupButton: { minHeight: 48, backgroundColor: theme.color.forest, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  createGroupText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  disabledButton: { opacity: 0.45 }
});
