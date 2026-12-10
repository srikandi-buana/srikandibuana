import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, mobileApi, MobileApiError, readMobileContext, readMobileToken } from "@/api";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState
} from "expo-audio";
import EventSource from "react-native-sse";
import { theme } from "@/theme";

type Reaction = { emoji: string; jumlah: number; olehSaya: boolean };
type MessageItem = {
  id: string;
  jenis: "teks" | "gambar" | "dokumen" | "sistem" | "suara";
  isi: string;
  dibuatPada: string;
  pengirimNama: string;
  milikSaya: boolean;
  dihapus: boolean;
  ditarik: boolean;
  dipin: boolean;
  reaksi: Reaction[];
  lampiran: Array<{ id: string; nama: string; mime: string; url: string }>;
  teruskanDari: string | null;
};
type Presence = {
  userId: string;
  online: boolean;
  terakhirDilihat: string | null;
  mengetik: boolean;
  terakhirBacaPada: string | null;
};
type ConversationListItem = {
  id: string;
  jenis: "pribadi" | "grup" | "komunitas";
  judul: string | null;
  lawanNama: string | null;
  pratinjau: string;
  waktu: string | null;
  arsip: boolean;
};
type DetailPayload = {
  ok: true;
  percakapan: {
    id: string;
    jenis: "pribadi" | "grup" | "komunitas";
    judul: string | null;
    anggota: Array<{ userId: string; nama: string; peran: "anggota" | "admin"; keluar: boolean }>;
    lawan: { userId: string; nama: string; online: boolean; mengetik: boolean } | null;
    sayaArsip: boolean;
    sayaBisu: boolean;
    sayaPeran: "anggota" | "admin";
  };
  pesan: MessageItem[];
  kursor: string | null;
  adaLagi: boolean;
};

const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

type VoiceAttachment = { id: string; nama: string; mime: string; url: string };

function formatAudioTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(safe / 60) + ":" + String(safe % 60).padStart(2, "0");
}

function VoiceAttachmentPlayer({ attachment }: { attachment: VoiceAttachment }) {
  const player = useAudioPlayer(null);
  const playback = useAudioPlayerStatus(player);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function prepare() {
      try {
        const token = await readMobileToken();
        const context = await readMobileContext();
        if (!token) throw new Error("Sesi perangkat berakhir. Masuk kembali untuk memutar audio.");
        if (!active) return;
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
        player.replace({
          uri: API_ORIGIN + attachment.url,
          headers: {
            Authorization: "Bearer " + token,
            ...(context ? { "X-SB-Context": context } : {})
          }
        });
        setReady(true);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Audio belum dapat dimuat.");
      }
    }
    void prepare();
    return () => {
      active = false;
      player.pause();
    };
  }, [attachment.id, attachment.url, player]);

  function togglePlayback() {
    if (!ready || !playback.isLoaded) return;
    if (playback.playing) {
      player.pause();
      return;
    }
    if (playback.didJustFinish) void player.seekTo(0);
    player.play();
  }

  return (
    <View style={styles.audioPlayer}>
      <Pressable
        disabled={!ready || !playback.isLoaded}
        onPress={togglePlayback}
        accessibilityRole="button"
        accessibilityLabel={playback.playing ? "Jeda pesan suara" : "Putar pesan suara"}
        style={[styles.audioPlayButton, (!ready || !playback.isLoaded) && styles.sendDisabled]}
      >
        {playback.isBuffering ? <ActivityIndicator color="#FFFFFF" size="small" /> :
          <Text style={styles.audioPlayText}>{playback.playing ? "Ⅱ" : "▶"}</Text>}
      </Pressable>
      <View style={styles.audioProgress}>
        <Text style={styles.audioName}>Pesan suara</Text>
        <Text style={styles.audioDuration}>
          {formatAudioTime(playback.currentTime)} / {formatAudioTime(playback.duration)}
        </Text>
        {!!error && <Text style={styles.audioError}>{error}</Text>}
        {!!playback.error && <Text style={styles.audioError}>Audio tidak dapat diputar.</Text>}
      </View>
    </View>
  );
}

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, refresh } = useAuth();
  const [data, setData] = useState<DetailPayload | null>(null);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [streamConnected, setStreamConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedMessage, setSelectedMessage] = useState<MessageItem | null>(null);
  const [messageMenuOpen, setMessageMenuOpen] = useState(false);
  const [conversationMenuOpen, setConversationMenuOpen] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [destinations, setDestinations] = useState<ConversationListItem[]>([]);
  const [forwardLoading, setForwardLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceBusyRef = useRef(false);
  const voiceRecordingRef = useRef(false);
  const voiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const voiceRecorderState = useAudioRecorderState(voiceRecorder, 250);
  const cursorRef = useRef<string | null>(null);
  const streamRef = useRef<EventSource<"pesan" | "hadir" | "sambung" | "heartbeat" | "done"> | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await mobileApi<DetailPayload>("/api/pesan/" + encodeURIComponent(id));
      setData(result);
      const latest = result.pesan[result.pesan.length - 1];
      cursorRef.current = latest ? latest.dibuatPada + "|" + latest.id : null;
      await mobileApi<{ ok: true }>("/api/pesan/" + encodeURIComponent(id) + "/baca", { method: "POST" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Percakapan belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [id, refresh]);

  const poll = useCallback(async () => {
    if (!id || loading) return;
    try {
      const params = new URLSearchParams();
      if (cursorRef.current) params.set("setelah", cursorRef.current);
      if (text.trim()) params.set("mengetik", "1");

      const result = await mobileApi<{
        ok: true;
        pesan: MessageItem[];
        kursor: string | null;
        hadir: Presence[];
        belumBaca: number;
      }>("/api/pesan/" + encodeURIComponent(id) + "/status?" + params.toString());

      setPresence(result.hadir);
      if (result.pesan.length) {
        await load(true);
      } else if (result.kursor) {
        cursorRef.current = result.kursor;
      }
    } catch (cause) {
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
      // The next poll retries transient network failures; manual refresh exposes a visible error.
    }
  }, [id, loading, text, load, refresh]);

  useEffect(() => { void load(); }, [load]);

  // Persistent SSE is the primary message/presence transport. It is closed
  // while the app is backgrounded and reopened when the app becomes active.
  useFocusEffect(useCallback(() => {
    let disposed = false;
    let source: EventSource<"pesan" | "hadir" | "sambung" | "heartbeat" | "done"> | null = null;
    let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;

    const connect = async () => {
      const token = await readMobileToken();
      const context = await readMobileContext();
      if (disposed || !token || !id) return;
      if (AppState.currentState !== "active") return;

      source = new EventSource<"pesan" | "hadir" | "sambung" | "heartbeat" | "done">(
        API_ORIGIN + "/api/pesan/stream?percakapan=" + encodeURIComponent(id),
        {
          headers: {
            Authorization: "Bearer " + token,
            ...(context ? { "X-SB-Context": context } : {})
          },
          timeout: 0,
          timeoutBeforeConnection: 500,
          pollingInterval: 5000
        }
      );
      streamRef.current = source;

      source.addEventListener("open", () => {
        if (!disposed) setStreamConnected(true);
      });
      source.addEventListener("sambung", () => {
        if (!disposed) setStreamConnected(true);
      });
      source.addEventListener("pesan", (event) => {
        if (disposed || !event.data) return;
        try {
          const payload = JSON.parse(event.data) as { percakapanId?: string };
          if (payload.percakapanId === id) void load(true);
        } catch {
          void load(true);
        }
      });
      source.addEventListener("hadir", (event) => {
        if (disposed || !event.data) return;
        try {
          const next = JSON.parse(event.data) as Presence;
          if (!next.userId) return;
          setPresence((current) => [
            ...current.filter((person) => person.userId !== next.userId),
            next
          ]);
        } catch {
          // A malformed presence delta does not interrupt the stream.
        }
      });
      source.addEventListener("error", () => {
        if (!disposed) setStreamConnected(false);
      });
      source.addEventListener("done", () => {
        if (!disposed) setStreamConnected(false);
      });
    };

    void connect();
    appStateSubscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        if (source) source.open();
        else void connect();
      } else {
        source?.close();
        setStreamConnected(false);
      }
    });

    return () => {
      disposed = true;
      appStateSubscription?.remove();
      source?.removeAllEventListeners();
      source?.close();
      if (streamRef.current === source) streamRef.current = null;
      setStreamConnected(false);
    };
  }, [id, load]));

  // Polling is only a fallback while SSE is disconnected.
  useFocusEffect(useCallback(() => {
    if (streamConnected) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void poll();
    }, 5000);
    return () => clearInterval(timer);
  }, [poll, streamConnected]));

  // Typing presence is a short authenticated heartbeat, not a message poll.
  useEffect(() => {
    if (!id || !text.trim() || !streamConnected) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ mengetik: "1" });
      if (cursorRef.current) params.set("setelah", cursorRef.current);
      try {
        const result = await mobileApi<{
          ok: true;
          pesan: MessageItem[];
          kursor: string | null;
          hadir: Presence[];
        }>("/api/pesan/" + encodeURIComponent(id) + "/status?" + params.toString());
        if (cancelled) return;
        setPresence(result.hadir);
        if (result.pesan.length) void load(true);
        else if (result.kursor) cursorRef.current = result.kursor;
      } catch {
        // The SSE connection remains the source for messages and presence.
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, text, streamConnected, load]);

  if (status === "signed-out") return <Redirect href="/login" />;

  const conversation = data?.percakapan;
  const title = conversation?.jenis === "pribadi"
    ? (conversation.lawan?.nama ?? "Percakapan")
    : (conversation?.judul ?? "Grup");
  const otherPresence = conversation?.lawan
    ? presence.find((person) => person.userId === conversation.lawan?.userId)
    : undefined;
  const typing = otherPresence?.mengetik ?? conversation?.lawan?.mengetik ?? false;
  const online = otherPresence?.online ?? conversation?.lawan?.online ?? false;

  const send = async () => {
    const isi = text.trim();
    if (!isi || sending || !id) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/kirim", {
        method: "POST",
        body: JSON.stringify({ isi })
      });
      setText("");
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum terkirim.");
    } finally {
      setSending(false);
    }
  };

  const beginVoiceNote = useCallback(async () => {
    if (!id || sending || voiceBusyRef.current || voiceRecorderState.isRecording) return;
    setError("");
    setNotice("");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError("Izin mikrofon ditolak. Aktifkan izin mikrofon di Pengaturan perangkat.");
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await voiceRecorder.prepareToRecordAsync();
      voiceRecorder.record();
      voiceRecordingRef.current = true;
      setNotice("Merekam pesan suara. Tekan tombol berhenti untuk mengirim; batas 60 detik.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Perekaman suara belum dapat dimulai.");
      try { await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch { /* no-op */ }
    }
  }, [id, sending, voiceRecorder, voiceRecorderState.isRecording]);

  const finishVoiceNote = useCallback(async (automatic = false) => {
    if (!id || voiceBusyRef.current) return;
    voiceBusyRef.current = true;
    setVoiceBusy(true);
    setError("");
    setNotice(automatic ? "Batas 60 detik tercapai. Mengirim pesan suara..." : "Mengirim pesan suara...");
    try {
      await voiceRecorder.stop();
      const uri = voiceRecorder.uri;
      if (!uri) throw new Error("Berkas rekaman tidak ditemukan. Coba rekam kembali.");

      const extension = uri.toLowerCase().endsWith(".3gp") ? "3gp" : "m4a";
      const mime = extension === "3gp" ? "audio/3gpp" : "audio/mp4";
      const form = new FormData();
      form.append("isi", "");
      form.append("lampiran", {
        uri,
        name: "pesan-suara-" + Date.now() + "." + extension,
        type: mime
      } as unknown as Blob);

      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/kirim", {
        method: "POST",
        body: form
      });
      await load(true);
      setNotice("Pesan suara terkirim.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan suara belum berhasil dikirim.");
      setNotice("");
    } finally {
      voiceRecordingRef.current = false;
      try { await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch { /* no-op */ }
      voiceBusyRef.current = false;
      setVoiceBusy(false);
    }
  }, [id, voiceRecorder, load]);

  useEffect(() => {
    if (voiceRecorderState.isRecording && voiceRecorderState.durationMillis >= 60_000) {
      void finishVoiceNote(true);
    }
  }, [voiceRecorderState.isRecording, voiceRecorderState.durationMillis, finishVoiceNote]);

  useEffect(() => {
    return () => {
      if (voiceRecordingRef.current) {
        voiceRecordingRef.current = false;
        void voiceRecorder.stop().catch(() => undefined);
      }
    };
  }, [voiceRecorder]);

  const reactToMessage = async (emoji: string | null) => {
    if (!selectedMessage || !id) return;
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pesan/" + encodeURIComponent(selectedMessage.id) + "/reaksi", {
        method: "POST",
        body: JSON.stringify({ emoji })
      });
      setMessageMenuOpen(false);
      setSelectedMessage(null);
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reaksi belum dapat disimpan.");
    } finally {
      setActionBusy(false);
    }
  };

  const togglePin = async () => {
    if (!selectedMessage || !id) return;
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pin", {
        method: selectedMessage.dipin ? "DELETE" : "POST",
        body: JSON.stringify({ pesanId: selectedMessage.id })
      });
      setMessageMenuOpen(false);
      setSelectedMessage(null);
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sematan belum dapat diperbarui.");
    } finally {
      setActionBusy(false);
    }
  };

  const openForward = async () => {
    setMessageMenuOpen(false);
    setForwardOpen(true);
    setForwardLoading(true);
    setError("");
    try {
      const result = await mobileApi<{ ok: true; percakapan: ConversationListItem[] }>("/api/pesan?tab=semua");
      setDestinations(result.percakapan.filter((item) => item.id !== id && !item.arsip));
    } catch (cause) {
      setForwardOpen(false);
      setError(cause instanceof Error ? cause.message : "Daftar tujuan belum dapat dimuat.");
    } finally {
      setForwardLoading(false);
    }
  };

  const forwardTo = async (targetId: string) => {
    if (!selectedMessage || !id) return;
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pesan/" + encodeURIComponent(selectedMessage.id) + "/teruskan", {
        method: "POST",
        body: JSON.stringify({ kePercakapanId: targetId })
      });
      setForwardOpen(false);
      setSelectedMessage(null);
      setNotice("Pesan berhasil diteruskan.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum dapat diteruskan.");
    } finally {
      setActionBusy(false);
    }
  };

  const toggleMute = async () => {
    if (!conversation || !id) return;
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ bisu: !conversation.sayaBisu })
      });
      setConversationMenuOpen(false);
      await load(true);
      setNotice(conversation.sayaBisu ? "Notifikasi percakapan diaktifkan kembali." : "Percakapan dibisukan.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pengaturan percakapan belum dapat diperbarui.");
    } finally {
      setActionBusy(false);
    }
  };

  const archiveConversation = async () => {
    if (!id) return;
    setActionBusy(true);
    setError("");
    try {
      const restoring = Boolean(data?.percakapan.sayaArsip);
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/arsip", {
        method: restoring ? "DELETE" : "POST"
      });
      setConversationMenuOpen(false);
      if (restoring) {
        await load(true);
        setNotice("Percakapan dikembalikan ke kotak masuk.");
      } else {
        router.back();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Percakapan belum dapat diarsipkan.");
    } finally {
      setActionBusy(false);
    }
  };

  const presenceLabel = conversation?.jenis === "grup" || conversation?.jenis === "komunitas"
    ? (conversation.anggota.filter((person) => !person.keluar).length + " anggota")
    : typing ? "Sedang mengetik..." : online ? (streamConnected ? "Online" : "Online · status terakhir") : streamConnected ? "Offline" : "Menyambungkan...";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.headerSub}>{presenceLabel}</Text>
        </View>
        <Pressable onPress={() => void load()} accessibilityRole="button" accessibilityLabel="Perbarui percakapan" style={styles.headerAction}>
          <Text style={styles.headerActionText}>↻</Text>
        </Pressable>
        <Pressable onPress={() => setConversationMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Pengaturan percakapan" style={styles.headerAction}>
          <Text style={styles.headerActionText}>⋯</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.messages}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
          keyboardShouldPersistTaps="handled"
        >
          {loading && !data ? (
            <View style={styles.loading}>
              <ActivityIndicator color={theme.color.forest} />
              <Text style={styles.meta}>Memuat percakapan...</Text>
            </View>
          ) : data?.pesan.length ? data.pesan.map((message) => (
            message.jenis === "sistem" ? (
              <View key={message.id} style={styles.systemMessage}>
                <Text style={styles.systemText}>{message.isi}</Text>
              </View>
            ) : (
              <Pressable
                key={message.id}
                onLongPress={() => {
                  setSelectedMessage(message);
                  setMessageMenuOpen(true);
                }}
                delayLongPress={320}
                accessibilityRole="button"
                accessibilityLabel={"Menu pesan dari " + message.pengirimNama}
                style={[styles.messageRow, message.milikSaya && styles.myMessageRow]}
              >
                <View style={[styles.bubble, message.milikSaya ? styles.myBubble : styles.otherBubble]}>
                  {!message.milikSaya && <Text style={styles.sender}>{message.pengirimNama}</Text>}
                  {message.ditarik ? (
                    <Text style={styles.deleted}>Pesan ditarik</Text>
                  ) : message.dihapus ? (
                    <Text style={styles.deleted}>Pesan dihapus</Text>
                  ) : message.jenis === "teks" ? (
                    <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>{message.isi}</Text>
                  ) : (
                    <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>
                      {message.jenis === "suara" ? "Pesan suara" : message.jenis === "gambar" ? "Foto" : "Dokumen"}
                    </Text>
                  )}
                  {message.teruskanDari ? <Text style={styles.forwarded}>Diteruskan dari {message.teruskanDari}</Text> : null}
                  {message.lampiran.map((attachment) => (
                    attachment.mime.startsWith("audio/")
                      ? <VoiceAttachmentPlayer key={attachment.id} attachment={attachment} />
                      : <Text key={attachment.id} style={styles.attachment}>Lampiran: {attachment.nama}</Text>
                  ))}
                  {!!message.reaksi.length && (
                    <View style={styles.reactions}>
                      {message.reaksi.map((reaction) => (
                        <Text key={reaction.emoji} style={[styles.reaction, reaction.olehSaya && styles.reactionMine]}>
                          {reaction.emoji} {reaction.jumlah}
                        </Text>
                      ))}
                    </View>
                  )}
                  {message.dipin ? <Text style={styles.pinned}>Disematkan</Text> : null}
                  <Text style={[styles.time, message.milikSaya && styles.myTime]}>
                    {new Date(message.dibuatPada).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                </View>
              </Pressable>
            )
          )) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Mulai percakapan</Text>
              <Text style={styles.meta}>Kirim pesan pertama untuk memulai komunikasi.</Text>
            </View>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Tulis pesan..."
            placeholderTextColor={theme.color.muted}
            multiline
            maxLength={4000}
            style={styles.input}
            editable={!sending}
            accessibilityLabel="Isi pesan"
          />
          <Pressable
            onPress={() => voiceRecorderState.isRecording ? void finishVoiceNote() : void beginVoiceNote()}
            disabled={sending || voiceBusy}
            accessibilityRole="button"
            accessibilityLabel={voiceRecorderState.isRecording ? "Berhenti dan kirim pesan suara" : "Rekam pesan suara"}
            style={[styles.voiceButton, voiceRecorderState.isRecording && styles.voiceButtonRecording, (sending || voiceBusy) && styles.sendDisabled]}
          >
            {voiceBusy ? <ActivityIndicator color={theme.color.forest} size="small" /> :
              <Text style={styles.voiceButtonText}>{voiceRecorderState.isRecording ? "■" : "●"}</Text>}
          </Pressable>
          <Pressable
            onPress={() => void send()}
            disabled={!text.trim() || sending || voiceRecorderState.isRecording || voiceBusy}
            accessibilityRole="button"
            accessibilityLabel="Kirim pesan"
            style={[styles.send, (!text.trim() || sending || voiceRecorderState.isRecording || voiceBusy) && styles.sendDisabled]}
          >
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.sendText}>↑</Text>}
          </Pressable>
        </View>
        <Text style={styles.transportNote}>Pesan suara dapat direkam dan diputar. Pesan dan kehadiran memakai SSE; polling 5 detik hanya menjadi fallback. Unggah foto/dokumen dan push native belum diaktifkan.</Text>
      </KeyboardAvoidingView>

      <Modal visible={messageMenuOpen} transparent animationType="fade" onRequestClose={() => setMessageMenuOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.actionSheet}>
            <Text style={styles.sheetTitle}>Aksi pesan</Text>
            <Text style={styles.sheetPreview} numberOfLines={2}>
              {selectedMessage?.isi || (selectedMessage?.jenis === "suara" ? "Pesan suara" : "Lampiran")}
            </Text>
            <Text style={styles.sheetLabel}>Reaksi</Text>
            <View style={styles.reactionChoices}>
              {REACTIONS.map((emoji) => {
                const current = selectedMessage?.reaksi.find((item) => item.emoji === emoji);
                return (
                  <Pressable key={emoji} disabled={actionBusy} onPress={() => void reactToMessage(current?.olehSaya ? null : emoji)} style={[styles.emojiButton, current?.olehSaya && styles.emojiButtonActive]}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable disabled={actionBusy || !selectedMessage || selectedMessage.jenis === "sistem" || selectedMessage.ditarik} onPress={() => void togglePin()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{selectedMessage?.dipin ? "Lepas sematan" : "Sematkan pesan"}</Text>
            </Pressable>
            <Pressable disabled={actionBusy || !selectedMessage || selectedMessage.jenis === "sistem" || selectedMessage.ditarik} onPress={() => void openForward()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Teruskan ke percakapan lain</Text>
            </Pressable>
            <Pressable onPress={() => setMessageMenuOpen(false)} style={styles.sheetCancel}>
              <Text style={styles.sheetCancelText}>Tutup</Text>
            </Pressable>
            {actionBusy ? <ActivityIndicator color={theme.color.forest} /> : null}
          </View>
        </View>
      </Modal>

      <Modal visible={forwardOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setForwardOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.sheetTitle}>Teruskan pesan</Text>
              <Text style={styles.meta}>Pilih percakapan tujuan</Text>
            </View>
            <Pressable onPress={() => setForwardOpen(false)}><Text style={styles.closeText}>Tutup</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.destinationList}>
            {forwardLoading ? <ActivityIndicator color={theme.color.forest} /> : destinations.map((item) => (
              <Pressable key={item.id} disabled={actionBusy} onPress={() => void forwardTo(item.id)} style={styles.destination}>
                <View style={styles.destinationAvatar}>
                  <Text style={styles.destinationAvatarText}>{(item.judul ?? item.lawanNama ?? "S").slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={styles.destinationCopy}>
                  <Text style={styles.destinationName}>{item.judul ?? item.lawanNama ?? "Percakapan"}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{item.pratinjau}</Text>
                </View>
                {actionBusy ? <ActivityIndicator color={theme.color.forest} /> : <Text style={styles.chevron}>›</Text>}
              </Pressable>
            ))}
            {!forwardLoading && !destinations.length ? <Text style={styles.meta}>Belum ada percakapan lain sebagai tujuan.</Text> : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={conversationMenuOpen} transparent animationType="fade" onRequestClose={() => setConversationMenuOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.actionSheet}>
            <Text style={styles.sheetTitle}>Pengaturan percakapan</Text>
            <Pressable disabled={actionBusy || !conversation} onPress={() => void toggleMute()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{conversation?.sayaBisu ? "Aktifkan notifikasi" : "Bisukan percakapan"}</Text>
            </Pressable>
            <Pressable disabled={actionBusy} onPress={() => void archiveConversation()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{conversation?.sayaArsip ? "Kembalikan ke kotak masuk" : "Arsipkan percakapan"}</Text>
            </Pressable>
            <Pressable onPress={() => setConversationMenuOpen(false)} style={styles.sheetCancel}>
              <Text style={styles.sheetCancelText}>Tutup</Text>
            </Pressable>
            {actionBusy ? <ActivityIndicator color={theme.color.forest} /> : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9, backgroundColor: theme.color.surface, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  back: { width: 36, height: 38, alignItems: "center", justifyContent: "center" },
  backText: { color: theme.color.forest, fontSize: 30, lineHeight: 34 },
  headerCopy: { flex: 1, marginLeft: 5 },
  headerTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  headerSub: { color: theme.color.muted, fontSize: 9, marginTop: 3 },
  headerAction: { width: 35, height: 38, alignItems: "center", justifyContent: "center" },
  headerActionText: { color: theme.color.forest, fontSize: 20, fontWeight: "800" },
  messages: { padding: 15, paddingBottom: 22, flexGrow: 1, justifyContent: "flex-end" },
  loading: { flex: 1, padding: 35, alignItems: "center", justifyContent: "center", gap: 10 },
  messageRow: { width: "100%", flexDirection: "row", justifyContent: "flex-start", marginBottom: 9 },
  myMessageRow: { justifyContent: "flex-end" },
  bubble: { maxWidth: "84%", borderRadius: 17, paddingHorizontal: 13, paddingVertical: 10 },
  myBubble: { backgroundColor: theme.color.forest, borderBottomRightRadius: 5 },
  otherBubble: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderBottomLeftRadius: 5 },
  sender: { color: theme.color.primary, fontSize: 9, fontWeight: "800", marginBottom: 5 },
  messageText: { color: theme.color.ink, fontSize: 12, lineHeight: 18 },
  myMessageText: { color: "#FFFFFF" },
  deleted: { color: theme.color.muted, fontSize: 11, fontStyle: "italic" },
  attachment: { color: theme.color.primary, fontSize: 10, marginTop: 6 },
  forwarded: { color: theme.color.muted, fontSize: 9, fontStyle: "italic", marginTop: 5 },
  reactions: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 7 },
  reaction: { color: theme.color.inkSoft, backgroundColor: theme.color.surfaceSoft, overflow: "hidden", borderRadius: 9, paddingHorizontal: 7, paddingVertical: 4, fontSize: 9 },
  reactionMine: { color: theme.color.forest, borderWidth: 1, borderColor: theme.color.primary },
  pinned: { color: theme.color.gold, fontSize: 8, fontWeight: "800", marginTop: 6 },
  time: { color: theme.color.muted, fontSize: 8, alignSelf: "flex-end", marginTop: 6 },
  myTime: { color: "#D1E8DD" },
  systemMessage: { alignSelf: "center", backgroundColor: theme.color.surfaceSoft, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 11 },
  systemText: { color: theme.color.muted, fontSize: 9 },
  empty: { alignItems: "center", justifyContent: "center", padding: 30 },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 7 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 16 },
  error: { color: theme.color.danger, fontSize: 10, marginVertical: 10 },
  notice: { color: theme.color.primary, fontSize: 10, fontWeight: "700", textAlign: "center", marginVertical: 6 },
  composer: { flexDirection: "row", alignItems: "flex-end", padding: 11, backgroundColor: theme.color.surface, borderTopWidth: 1, borderTopColor: theme.color.border, gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 110, backgroundColor: theme.color.canvas, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, paddingHorizontal: 13, paddingVertical: 10, fontSize: 12, color: theme.color.ink },
  send: { width: 44, height: 44, backgroundColor: theme.color.forest, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  voiceButton: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center" },
  voiceButtonRecording: { borderColor: theme.color.danger, backgroundColor: "#FDECEA" },
  voiceButtonText: { color: theme.color.forest, fontSize: 16, fontWeight: "900" },
  audioPlayer: { minWidth: 190, maxWidth: 250, flexDirection: "row", alignItems: "center", gap: 9, padding: 8, marginTop: 7, borderRadius: 12, backgroundColor: theme.color.surfaceSoft },
  audioPlayButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: theme.color.forest, alignItems: "center", justifyContent: "center" },
  audioPlayText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  audioProgress: { flex: 1 },
  audioName: { color: theme.color.ink, fontSize: 9, fontWeight: "800" },
  audioDuration: { color: theme.color.muted, fontSize: 8, marginTop: 3 },
  audioError: { color: theme.color.danger, fontSize: 8, marginTop: 3 },
  sendDisabled: { opacity: 0.42 },
  sendText: { color: "#FFFFFF", fontSize: 23, fontWeight: "800" },
  transportNote: { color: theme.color.muted, fontSize: 8, textAlign: "center", paddingHorizontal: 12, paddingBottom: 5, backgroundColor: theme.color.surface },
  modalBackdrop: { flex: 1, backgroundColor: "#00000066", justifyContent: "flex-end" },
  actionSheet: { backgroundColor: theme.color.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 28 },
  sheetTitle: { color: theme.color.ink, fontSize: 16, fontWeight: "900" },
  sheetPreview: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 16, marginTop: 7, marginBottom: 13 },
  sheetLabel: { color: theme.color.muted, fontSize: 9, fontWeight: "800", marginBottom: 8 },
  reactionChoices: { flexDirection: "row", justifyContent: "space-between", gap: 6, marginBottom: 12 },
  emojiButton: { width: 43, height: 43, borderRadius: 13, backgroundColor: theme.color.canvas, alignItems: "center", justifyContent: "center" },
  emojiButtonActive: { backgroundColor: theme.color.primarySoft, borderWidth: 1, borderColor: theme.color.primary },
  emojiText: { fontSize: 20 },
  sheetAction: { minHeight: 48, justifyContent: "center", borderTopWidth: 1, borderTopColor: theme.color.border },
  sheetActionText: { color: theme.color.ink, fontSize: 12, fontWeight: "700" },
  sheetCancel: { minHeight: 45, borderRadius: 13, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center", marginTop: 9 },
  sheetCancelText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  modalSafe: { flex: 1, backgroundColor: theme.color.canvas },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 18, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  closeText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  destinationList: { padding: 15, gap: 8 },
  destination: { minHeight: 66, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 11, gap: 10 },
  destinationAvatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  destinationAvatarText: { color: theme.color.forest, fontSize: 16, fontWeight: "900" },
  destinationCopy: { flex: 1 },
  destinationName: { color: theme.color.ink, fontSize: 11, fontWeight: "800", marginBottom: 4 },
  chevron: { color: theme.color.muted, fontSize: 22 }
});
