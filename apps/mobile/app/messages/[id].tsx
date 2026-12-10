import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type MessageItem = {
  id: string; jenis: "teks" | "gambar" | "dokumen" | "sistem" | "suara";
  isi: string; dibuatPada: string; pengirimNama: string; milikSaya: boolean;
  dihapus: boolean; ditarik: boolean;
  lampiran: Array<{ id: string; nama: string; mime: string; url: string }>;
};
type DetailPayload = {
  ok: true;
  percakapan: {
    id: string; jenis: "pribadi" | "grup" | "komunitas"; judul: string | null;
    anggota: Array<{ userId: string; nama: string; peran: "anggota" | "admin"; keluar: boolean }>;
    lawan: { nama: string; online: boolean; mengetik: boolean } | null;
  };
  pesan: MessageItem[]; kursor: string | null; adaLagi: boolean;
};

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, refresh } = useAuth();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await mobileApi<DetailPayload>("/api/pesan/" + encodeURIComponent(id));
      setData(result);
      await mobileApi<{ ok: true }>("/api/pesan/" + encodeURIComponent(id) + "/baca", { method: "POST" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Percakapan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [id, refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  const send = async () => {
    const isi = text.trim();
    if (!isi || sending || !id) return;
    setSending(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/kirim", {
        method: "POST", body: JSON.stringify({ isi })
      });
      setText("");
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum terkirim.");
    } finally {
      setSending(false);
    }
  };

  const conversation = data?.percakapan;
  const title = conversation?.jenis === "pribadi"
    ? (conversation.lawan?.nama ?? "Percakapan")
    : (conversation?.judul ?? "Grup");

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.back}><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.headerSub}>
            {conversation?.jenis === "grup" || conversation?.jenis === "komunitas"
              ? (conversation.anggota.filter((person) => !person.keluar).length + " anggota")
              : (conversation?.lawan?.online ? "Online" : "Pesan pribadi")}
          </Text>
        </View>
        <Pressable onPress={() => void load()} accessibilityRole="button" style={styles.refresh}><Text style={styles.refreshText}>↻</Text></Pressable>
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.messages} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />} keyboardShouldPersistTaps="handled">
          {loading && !data ? (
            <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /><Text style={styles.meta}>Memuat percakapan...</Text></View>
          ) : data?.pesan.length ? data.pesan.map((message) => (
            message.jenis === "sistem" ? (
              <View key={message.id} style={styles.systemMessage}><Text style={styles.systemText}>{message.isi}</Text></View>
            ) : (
              <View key={message.id} style={[styles.messageRow, message.milikSaya && styles.myMessageRow]}>
                <View style={[styles.bubble, message.milikSaya ? styles.myBubble : styles.otherBubble]}>
                  {!message.milikSaya && <Text style={styles.sender}>{message.pengirimNama}</Text>}
                  {message.ditarik ? <Text style={styles.deleted}>Pesan ditarik</Text> :
                    message.dihapus ? <Text style={styles.deleted}>Pesan dihapus</Text> :
                    message.jenis === "teks" ? <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>{message.isi}</Text> :
                    <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>
                      {message.jenis === "suara" ? "Pesan suara" : message.jenis === "gambar" ? "Foto" : "Dokumen"}
                    </Text>}
                  {message.lampiran.map((file) => <Text key={file.id} style={styles.attachment}>Lampiran: {file.nama}</Text>)}
                  <Text style={[styles.time, message.milikSaya && styles.myTime]}>{new Date(message.dibuatPada).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</Text>
                </View>
              </View>
            )
          )) : (
            <View style={styles.empty}><Text style={styles.emptyTitle}>Mulai percakapan</Text><Text style={styles.meta}>Kirim pesan pertama untuk memulai komunikasi.</Text></View>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
        <View style={styles.composer}>
          <TextInput value={text} onChangeText={setText} placeholder="Tulis pesan..." placeholderTextColor={theme.color.muted} multiline maxLength={4000} style={styles.input} editable={!sending} accessibilityLabel="Isi pesan" />
          <Pressable onPress={() => void send()} disabled={!text.trim() || sending} accessibilityRole="button" accessibilityLabel="Kirim pesan" style={[styles.send, (!text.trim() || sending) && styles.sendDisabled]}>
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.sendText}>↑</Text>}
          </Pressable>
        </View>
        <Text style={styles.transportNote}>Pembaruan percakapan langsung, voice note, dan push native belum diaktifkan.</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas }, flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.color.surface, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  back: { width: 38, height: 38, alignItems: "center", justifyContent: "center" }, backText: { color: theme.color.forest, fontSize: 30, lineHeight: 34 },
  headerCopy: { flex: 1, marginLeft: 5 }, headerTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" }, headerSub: { color: theme.color.muted, fontSize: 9, marginTop: 3 },
  refresh: { width: 38, height: 38, alignItems: "center", justifyContent: "center" }, refreshText: { color: theme.color.forest, fontSize: 22 },
  messages: { padding: 15, paddingBottom: 22, flexGrow: 1, justifyContent: "flex-end" }, loading: { flex: 1, padding: 35, alignItems: "center", justifyContent: "center", gap: 10 },
  messageRow: { width: "100%", flexDirection: "row", justifyContent: "flex-start", marginBottom: 9 }, myMessageRow: { justifyContent: "flex-end" },
  bubble: { maxWidth: "84%", borderRadius: 17, paddingHorizontal: 13, paddingVertical: 10 }, myBubble: { backgroundColor: theme.color.forest, borderBottomRightRadius: 5 },
  otherBubble: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderBottomLeftRadius: 5 },
  sender: { color: theme.color.primary, fontSize: 9, fontWeight: "800", marginBottom: 5 }, messageText: { color: theme.color.ink, fontSize: 12, lineHeight: 18 },
  myMessageText: { color: "#FFFFFF" }, deleted: { color: theme.color.muted, fontSize: 11, fontStyle: "italic" }, attachment: { color: theme.color.primary, fontSize: 10, marginTop: 6 },
  time: { color: theme.color.muted, fontSize: 8, alignSelf: "flex-end", marginTop: 6 }, myTime: { color: "#D1E8DD" },
  systemMessage: { alignSelf: "center", backgroundColor: theme.color.surfaceSoft, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 11 }, systemText: { color: theme.color.muted, fontSize: 9 },
  empty: { alignItems: "center", justifyContent: "center", padding: 30 }, emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 7 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 16, textAlign: "center" }, error: { color: theme.color.danger, fontSize: 10, marginVertical: 10 },
  composer: { flexDirection: "row", alignItems: "flex-end", padding: 11, backgroundColor: theme.color.surface, borderTopWidth: 1, borderTopColor: theme.color.border, gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 110, backgroundColor: theme.color.canvas, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, paddingHorizontal: 13, paddingVertical: 10, fontSize: 12, color: theme.color.ink },
  send: { width: 44, height: 44, backgroundColor: theme.color.forest, borderRadius: 14, alignItems: "center", justifyContent: "center" }, sendDisabled: { opacity: 0.42 }, sendText: { color: "#FFFFFF", fontSize: 23, fontWeight: "800" },
  transportNote: { color: theme.color.muted, fontSize: 8, textAlign: "center", paddingBottom: 5, backgroundColor: theme.color.surface }
});
