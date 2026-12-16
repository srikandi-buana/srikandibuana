import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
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
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";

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
  balasKe?: { id: string; isi: string; pengirimNama: string } | null;
  statusSaya?: "terkirim" | "dibaca" | null;
  diubahPada?: string | null;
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
  const [attachmentBusyId, setAttachmentBusyId] = useState("");
  const [attachmentPreview, setAttachmentPreview] = useState<{ uri: string; nama: string; mime: string } | null>(null);
  const [messageMenuOpen, setMessageMenuOpen] = useState(false);
  const [conversationMenuOpen, setConversationMenuOpen] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [destinations, setDestinations] = useState<ConversationListItem[]>([]);
  const [forwardLoading, setForwardLoading] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [memberDirectory, setMemberDirectory] = useState<Array<{ userId: string; nama: string; avatarUrl: string | null }>>([]);
  const [memberDirectoryOpen, setMemberDirectoryOpen] = useState(false);
  const [memberBusy, setMemberBusy] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);
  const [editingMessage, setEditingMessage] = useState<MessageItem | null>(null);
  const [editText, setEditText] = useState("");
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MessageItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const voiceBusyRef = useRef(false);
  const voiceRecordingRef = useRef(false);
  const voiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const voiceRecorderState = useAudioRecorderState(voiceRecorder, 250);
  const cursorRef = useRef<string | null>(null);
  const streamRef = useRef<EventSource<"pesan" | "hadir" | "sambung" | "heartbeat" | "done"> | null>(null);
  const messagesScrollRef = useRef<ScrollViewInstance | null>(null);

  const scrollToLatestMessage = useCallback((animated = false) => {
    requestAnimationFrame(() => {
      messagesScrollRef.current?.scrollToEnd({ animated });
      // Re-run after the native layout pass so keyboard/composer height changes
      // cannot leave the last bubble tucked behind the input area.
      requestAnimationFrame(() => messagesScrollRef.current?.scrollToEnd({ animated: false }));
    });
  }, []);

  useEffect(() => {
    const keyboardEvents = Platform.OS === "ios"
      ? ["keyboardWillShow", "keyboardDidShow"] as const
      : ["keyboardDidShow"] as const;
    const subscriptions = keyboardEvents.map((eventName) =>
      Keyboard.addListener(eventName, () => scrollToLatestMessage())
    );
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [scrollToLatestMessage]);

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
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 1_000;
    const scheduleReconnect = () => {
      if (disposed || reconnectTimer || AppState.currentState !== "active") return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!disposed && AppState.currentState === "active") source?.open();
      }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
    };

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
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
        reconnectDelay = 1_000;
        if (!disposed) setStreamConnected(true);
      });
      source.addEventListener("sambung", () => {
        if (!disposed) {
          setStreamConnected(true);
          void load(true);
        }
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
      source.addEventListener("error", (event) => {
        if (!disposed) setStreamConnected(false);
        // react-native-sse retries HTTP responses, but not XHR network errors.
        if (event.type === "exception" || (event.type === "error" && event.xhrStatus === 0)) scheduleReconnect();
      });
      source.addEventListener("done", () => {
        if (!disposed) setStreamConnected(false);
        scheduleReconnect();
      });
    };

    void connect();
    appStateSubscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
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
      if (reconnectTimer) clearTimeout(reconnectTimer);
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
        body: JSON.stringify({ isi, balasKe: replyTo?.id ?? null })
      });
      setText("");
      setReplyTo(null);
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum terkirim.");
    } finally {
      setSending(false);
    }
  };

  const sendAttachment = async (file: { uri: string; name: string; mimeType: string }) => {
    if (!id || attachBusy) return;
    setAttachBusy(true);
    setAttachOpen(false);
    setError("");
    setNotice("Mengirim lampiran...");
    try {
      const form = new FormData();
      form.append("isi", text.trim());
      if (replyTo?.id) form.append("balasKe", replyTo.id);
      form.append("lampiran", {
        uri: file.uri,
        name: file.name,
        type: file.mimeType
      } as unknown as Blob);
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/kirim", {
        method: "POST",
        body: form
      });
      setText("");
      setReplyTo(null);
      await load(true);
      setNotice("Lampiran terkirim.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lampiran belum dapat dikirim.");
      setNotice("");
    } finally {
      setAttachBusy(false);
    }
  };

  const pickImage = async (source: "library" | "camera") => {
    try {
      const perm = source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("Izin akses foto/kamera belum diberikan.");
        return;
      }
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.82 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.82, selectionLimit: 1 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const name = asset.fileName || ("foto-" + Date.now() + ".jpg");
      const mime = asset.mimeType || "image/jpeg";
      await sendAttachment({ uri: asset.uri, name, mimeType: mime });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Foto belum dapat dipilih.");
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      await sendAttachment({
        uri: asset.uri,
        name: asset.name || ("dokumen-" + Date.now()),
        mimeType: asset.mimeType || "application/octet-stream"
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dokumen belum dapat dipilih.");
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

  const startReply = () => {
    if (!selectedMessage) return;
    setReplyTo(selectedMessage);
    setEditingMessage(null);
    setEditText("");
    setMessageMenuOpen(false);
  };

  const copyMessage = async () => {
    if (!selectedMessage?.isi) return;
    await Clipboard.setStringAsync(selectedMessage.isi);
    setMessageMenuOpen(false);
    setNotice("Pesan disalin.");
  };

  const startEdit = () => {
    if (!selectedMessage) return;
    setEditingMessage(selectedMessage);
    setEditText(selectedMessage.isi);
    setReplyTo(null);
    setMessageMenuOpen(false);
  };

  const saveEdit = async () => {
    if (!id || !editingMessage) return;
    const isi = editText.trim();
    if (!isi) {
      setError("Pesan tidak boleh kosong.");
      return;
    }
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pesan/" + encodeURIComponent(editingMessage.id), {
        method: "PATCH",
        body: JSON.stringify({ isi })
      });
      setEditingMessage(null);
      setEditText("");
      await load(true);
      setNotice("Pesan diperbarui.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum dapat diubah.");
    } finally {
      setActionBusy(false);
    }
  };

  const runSearch = async () => {
    if (!id) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    setError("");
    try {
      const result = await mobileApi<{ ok: true; pesan: MessageItem[] }>("/api/pesan/" + encodeURIComponent(id) + "?cari=" + encodeURIComponent(q));
      setSearchResults(result.pesan ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pencarian pesan belum dapat dilakukan.");
    } finally {
      setSearching(false);
    }
  };

  const openAttachment = async (attachment: VoiceAttachment) => {
    if (attachmentBusyId) return;
    setAttachmentBusyId(attachment.id);
    setError("");
    try {
      const token = await readMobileToken();
      const context = await readMobileContext();
      if (!token) throw new Error("Sesi perangkat berakhir. Masuk kembali untuk membuka lampiran.");

      const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      if (!directory) throw new Error("Penyimpanan sementara perangkat tidak tersedia.");
      const safeName = attachment.nama.replace(/[^\p{L}\p{N}._() -]/gu, "_").slice(0, 120) || "lampiran";
      const destination = `${directory}chat-${attachment.id}-${safeName}`;
      const url = attachment.url.startsWith("http") ? attachment.url : API_ORIGIN + attachment.url;
      const download = await FileSystem.downloadAsync(url, destination, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(context ? { "X-SB-Context": context } : {})
        }
      });
      if (download.status < 200 || download.status >= 300) {
        await FileSystem.deleteAsync(download.uri, { idempotent: true }).catch(() => undefined);
        if (download.status === 401) throw new Error("Sesi perangkat berakhir. Masuk kembali untuk membuka lampiran.");
        if (download.status === 404) throw new Error("Lampiran tidak ditemukan atau akses percakapan sudah tidak tersedia.");
        throw new Error("Unduhan lampiran gagal. Periksa koneksi lalu coba lagi.");
      }

      if (attachment.mime.startsWith("image/")) {
        setAttachmentPreview({ uri: download.uri, nama: attachment.nama, mime: attachment.mime });
      } else {
        if (!(await Sharing.isAvailableAsync())) throw new Error("Fitur berbagi/unduh tidak tersedia pada perangkat ini.");
        await Sharing.shareAsync(download.uri, { mimeType: attachment.mime, dialogTitle: `Buka atau simpan ${attachment.nama}` });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lampiran belum dapat diunduh.");
    } finally {
      setAttachmentBusyId("");
    }
  };

  const shareAttachmentPreview = async () => {
    if (!attachmentPreview) return;
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error("Fitur berbagi/unduh tidak tersedia pada perangkat ini.");
      await Sharing.shareAsync(attachmentPreview.uri, {
        mimeType: attachmentPreview.mime,
        dialogTitle: `Simpan ${attachmentPreview.nama}`
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lampiran belum dapat dibagikan.");
    }
  };

  const hideMessageForMe = async () => {
    if (!selectedMessage || !id) return;
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pesan/" + encodeURIComponent(selectedMessage.id), {
        method: "DELETE",
        body: JSON.stringify({ mode: "hapus_saya" })
      });
      setMessageMenuOpen(false);
      setSelectedMessage(null);
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesan belum dapat dihapus.");
    } finally {
      setActionBusy(false);
    }
  };

  const confirmUnsend = () => {
    const target = selectedMessage;
    if (!target || !id) return;
    setMessageMenuOpen(false);
    Alert.alert("Tarik pesan?", "Pesan akan ditarik untuk semua peserta percakapan.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Tarik",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setActionBusy(true);
            setError("");
            try {
              await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/pesan/" + encodeURIComponent(target.id), {
                method: "DELETE",
                body: JSON.stringify({ mode: "tarik" })
              });
              setSelectedMessage(null);
              await load(true);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Pesan belum dapat ditarik.");
            } finally {
              setActionBusy(false);
            }
          })();
        }
      }
    ]);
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

  const openGroupInfo = () => {
    setConversationMenuOpen(false);
    setRenameText(data?.percakapan.judul ?? "");
    setGroupInfoOpen(true);
  };

  const saveGroupName = async () => {
    if (!id) return;
    const judul = renameText.trim();
    if (!judul) { setError("Nama grup wajib diisi."); return; }
    setActionBusy(true);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ judul })
      });
      setRenameOpen(false);
      await load(true);
      setNotice("Nama grup diperbarui.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nama grup belum dapat diperbarui.");
    } finally {
      setActionBusy(false);
    }
  };

  const changeGroupPhoto = async () => {
    if (!id) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("Izin akses foto belum diberikan.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.82, selectionLimit: 1 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setActionBusy(true);
      setError("");
      setNotice("Mengunggah foto grup...");
      const form = new FormData();
      form.append("foto", {
        uri: asset.uri,
        name: asset.fileName || ("foto-grup-" + Date.now() + ".jpg"),
        type: asset.mimeType || "image/jpeg"
      } as unknown as Blob);
      await mobileApi("/api/pesan/" + encodeURIComponent(id), {
        method: "PATCH",
        body: form
      });
      await load(true);
      setNotice("Foto grup diperbarui.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Foto grup belum dapat diperbarui.");
      setNotice("");
    } finally {
      setActionBusy(false);
    }
  };

  const leaveGroup = async () => {
    if (!id) return;
    Alert.alert("Keluar dari grup?", "Anda akan keluar dari grup ini. Riwayat peserta lain tetap ada.", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: () => {
        void (async () => {
          setActionBusy(true);
          setError("");
          try {
            await mobileApi("/api/pesan/" + encodeURIComponent(id), { method: "DELETE" });
            setGroupInfoOpen(false);
            router.back();
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Belum dapat keluar dari grup.");
          } finally {
            setActionBusy(false);
          }
        })();
      }}
    ]);
  };

  const loadMemberDirectory = async () => {
    setMemberBusy("load");
    setError("");
    try {
      const result = await mobileApi<{ ok: true; anggota: Array<{ userId: string; nama: string; avatarUrl: string | null }> }>("/api/pesan/direktori");
      const existing = new Set((data?.percakapan.anggota ?? []).filter((a) => !a.keluar).map((a) => a.userId));
      setMemberDirectory((result.anggota ?? []).filter((p) => !existing.has(p.userId)));
      setMemberDirectoryOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Direktori anggota belum dapat dimuat.");
    } finally {
      setMemberBusy("");
    }
  };

  const addMember = async (userId: string) => {
    if (!id) return;
    setMemberBusy(userId);
    setError("");
    try {
      await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/anggota", {
        method: "POST",
        body: JSON.stringify({ userId })
      });
      setMemberDirectory((current) => current.filter((p) => p.userId !== userId));
      await load(true);
      setNotice("Anggota ditambahkan.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Anggota belum dapat ditambahkan.");
    } finally {
      setMemberBusy("");
    }
  };

  const removeMember = async (userId: string, nama: string) => {
    if (!id) return;
    Alert.alert("Keluarkan anggota?", `${nama} akan dikeluarkan dari grup ini.`, [
      { text: "Batal", style: "cancel" },
      { text: "Keluarkan", style: "destructive", onPress: () => {
        void (async () => {
          setMemberBusy(userId);
          setError("");
          try {
            await mobileApi("/api/pesan/" + encodeURIComponent(id) + "/anggota", {
              method: "DELETE",
              body: JSON.stringify({ userId })
            });
            await load(true);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Anggota belum dapat dikeluarkan.");
          } finally {
            setMemberBusy("");
          }
        })();
      }}
    ]);
  };

  const presenceLabel = conversation?.jenis === "grup" || conversation?.jenis === "komunitas"
    ? (conversation.anggota.filter((person) => !person.keluar).length + " anggota")
    : typing ? "Sedang mengetik..." : online ? (streamConnected ? "Online" : "Online · status terakhir") : streamConnected ? "Offline" : "Menyambungkan...";

  function dayLabel(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (sameDay) return "Hari ini";
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = d.getFullYear() === yesterday.getFullYear() && d.getMonth() === yesterday.getMonth() && d.getDate() === yesterday.getDate();
    if (isYesterday) return "Kemarin";
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }

  function isReadByOther(message: MessageItem): boolean {
    if (!message.milikSaya || !conversation?.lawan) return false;
    const lastRead = otherPresence?.terakhirBacaPada;
    if (!lastRead) return false;
    const readAt = Date.parse(lastRead);
    const sentAt = Date.parse(message.dibuatPada);
    return Number.isFinite(readAt) && Number.isFinite(sentAt) && readAt >= sentAt;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.back}>
          <AppIcon name="arrowLeft" color={theme.color.forest} size={24} />
        </Pressable>
        <Pressable
          style={styles.headerCenter}
          accessibilityRole="button"
          accessibilityLabel={conversation?.jenis === "grup" ? "Buka info grup" : "Info percakapan"}
          onPress={() => { if (conversation?.jenis === "grup") { setRenameText(conversation?.judul ?? ""); setGroupInfoOpen(true); } }}
        >
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>{(title || "S").slice(0,1).toUpperCase()}</Text>
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.headerSub} numberOfLines={1}>{presenceLabel}</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => { setSearchMode((v) => { const next = !v; if (!next) { setSearchQuery(""); setSearchResults(null); } return next; }); }} accessibilityRole="button" accessibilityLabel="Cari pesan" style={styles.headerAction}>
          <AppIcon name="search" color={theme.color.inkSoft} size={20} />
        </Pressable>
        <Pressable onPress={() => void load()} accessibilityRole="button" accessibilityLabel="Perbarui percakapan" style={styles.headerAction}>
          <AppIcon name="refresh" color={theme.color.inkSoft} size={20} />
        </Pressable>
        <Pressable onPress={() => setConversationMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Pengaturan percakapan" style={styles.headerAction}>
          <AppIcon name="more" color={theme.color.inkSoft} size={20} />
        </Pressable>
      </View>
      {searchMode ? (
        <View style={styles.searchBar}>
          <TextInput
            value={searchQuery}
            onChangeText={(v) => { setSearchQuery(v); if (!v.trim()) setSearchResults(null); }}
            placeholder="Cari pesan dalam percakapan..."
            placeholderTextColor={theme.color.muted}
            style={styles.searchInput}
            returnKeyType="search"
            onSubmitEditing={() => void runSearch()}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable onPress={() => void runSearch()} accessibilityRole="button" style={styles.searchBtnWrap}>
            <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchBtn}>
              <Text style={styles.searchBtnText}>{searching ? "..." : "Cari"}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      ) : null}
      {searchMode && searchResults ? (
        <View style={styles.searchResultsBar}>
          <Text style={styles.searchResultsText}>{searchResults.length} hasil ditemukan</Text>
          <Pressable onPress={() => { setSearchResults(null); setSearchQuery(""); }} accessibilityRole="button"><Text style={styles.searchClear}>Bersihkan</Text></Pressable>
        </View>
      ) : null}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          ref={messagesScrollRef}
          contentContainerStyle={styles.messages}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.color.forest} />}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          onContentSizeChange={() => scrollToLatestMessage()}
        >
          {loading && !data ? (
            <View style={styles.loading}>
              <ActivityIndicator color={theme.color.forest} />
              <Text style={styles.meta}>Memuat percakapan...</Text>
            </View>
          ) : (searchMode && searchResults) ? (
            searchResults.length ? searchResults.map((message) => (
              <View key={message.id} style={[styles.messageRow, message.milikSaya && styles.myMessageRow]}>
                <View style={[styles.bubble, message.milikSaya ? styles.myBubble : styles.otherBubble]}>
                  {!message.milikSaya ? <Text style={styles.sender}>{message.pengirimNama}</Text> : null}
                  <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>{message.isi || "(Pesan)"}</Text>
                  <View style={styles.metaRow}>
                    <Text style={[styles.time, message.milikSaya && styles.myTime]}>{new Date(message.dibuatPada).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</Text>
                  </View>
                </View>
              </View>
            )) : <View style={styles.empty}><Text style={styles.emptyTitle}>Tidak ada hasil</Text><Text style={styles.meta}>Coba kata kunci lain.</Text></View>
          ) : data?.pesan.length ? data.pesan.map((message, index) => {
            const prev = data.pesan[index - 1];
            const showDay = !prev || dayLabel(prev.dibuatPada) !== dayLabel(message.dibuatPada);
            const day = dayLabel(message.dibuatPada);
            const bubble = message.jenis === "sistem" ? (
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
                  {!message.milikSaya && (conversation?.jenis === "grup" || conversation?.jenis === "komunitas") ? <Text style={styles.sender}>{message.pengirimNama}</Text> : null}
                  {message.balasKe ? (
                    <View style={[styles.replyQuote, message.milikSaya ? styles.replyQuoteMine : styles.replyQuoteOther]}>
                      <Text style={[styles.replyQuoteName, message.milikSaya && styles.replyQuoteNameMine]} numberOfLines={1}>{message.balasKe.pengirimNama}</Text>
                      <Text style={[styles.replyQuoteText, message.milikSaya && styles.replyQuoteTextMine]} numberOfLines={2}>{message.balasKe.isi || "Pesan"}</Text>
                    </View>
                  ) : null}
                  {message.ditarik ? (
                    <Text style={[styles.deleted, message.milikSaya && styles.deletedMine]}>Pesan ditarik</Text>
                  ) : message.dihapus ? (
                    <Text style={[styles.deleted, message.milikSaya && styles.deletedMine]}>Pesan dihapus</Text>
                  ) : message.jenis === "teks" ? (
                    <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>{message.isi}</Text>
                  ) : (
                    <Text style={[styles.messageText, message.milikSaya && styles.myMessageText]}>
                      {message.jenis === "suara" ? "Pesan suara" : message.jenis === "gambar" ? "Foto" : "Dokumen"}
                    </Text>
                  )}
                  {message.teruskanDari ? <Text style={[styles.forwarded, message.milikSaya && styles.forwardedMine]}>Diteruskan dari {message.teruskanDari}</Text> : null}
                  {message.lampiran.map((attachment) => (
                    attachment.mime.startsWith("audio/")
                      ? <VoiceAttachmentPlayer key={attachment.id} attachment={attachment} />
                      : <Pressable key={attachment.id} disabled={!!attachmentBusyId} onPress={() => void openAttachment(attachment)} accessibilityRole="button" accessibilityLabel={`Buka atau unduh lampiran ${attachment.nama}`}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            {attachmentBusyId === attachment.id ? <ActivityIndicator color={message.milikSaya ? "#FFFFFF" : theme.color.forest} size="small" /> : <AppIcon name="doc" color={message.milikSaya ? "rgba(255,255,255,0.9)" : theme.color.forest} size={16} />}
                            <Text style={[styles.attachment, message.milikSaya && styles.attachmentMine, { marginTop: 0, flex: 1 }]} numberOfLines={1}>{attachment.nama} · Buka/unduh</Text>
                          </View>
                        </Pressable>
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
                  {message.dipin ? <Text style={[styles.pinned, message.milikSaya && styles.pinnedMine]}>📌 Disematkan</Text> : null}
                  <View style={styles.metaRow}>
                    <Text style={[styles.time, message.milikSaya && styles.myTime]}>
                      {message.diubahPada ? "diedit " : ""}{new Date(message.dibuatPada).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                    {message.milikSaya ? <Text style={[styles.receipt, isReadByOther(message) && styles.receiptRead]}>{isReadByOther(message) ? "✓✓" : "✓"}</Text> : null}
                  </View>
                </View>
              </Pressable>
            );
            return (
              <View key={message.id}>
                {showDay && day ? <View style={styles.dayWrap}><Text style={styles.dayText}>{day}</Text></View> : null}
                {bubble}
              </View>
            );
          }) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Mulai percakapan</Text>
              <Text style={styles.meta}>Kirim pesan pertama untuk memulai komunikasi.</Text>
            </View>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
        </ScrollView>

        {editingMessage ? (
          <View style={styles.replyBar}>
            <View style={styles.replyBarCopy}>
              <Text style={styles.replyBarLabel}>Edit pesan</Text>
              <Text style={styles.replyBarText} numberOfLines={1}>Pesan hanya dapat diubah dalam 15 menit.</Text>
            </View>
            <Pressable onPress={() => { setEditingMessage(null); setEditText(""); }} accessibilityRole="button" accessibilityLabel="Batalkan edit" style={styles.replyBarClose}>
              <AppIcon name="close" color={theme.color.inkSoft} size={18} />
            </Pressable>
          </View>
        ) : replyTo ? (
          <View style={styles.replyBar}>
            <View style={styles.replyBarCopy}>
              <Text style={styles.replyBarLabel}>Membalas {replyTo.pengirimNama}</Text>
              <Text style={styles.replyBarText} numberOfLines={1}>{replyTo.isi || (replyTo.jenis === "suara" ? "Pesan suara" : "Lampiran")}</Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} accessibilityRole="button" accessibilityLabel="Batalkan balasan" style={styles.replyBarClose}>
              <AppIcon name="close" color={theme.color.inkSoft} size={18} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.composer} onLayout={() => scrollToLatestMessage()}>
          {!editingMessage ? (
            <Pressable
              onPress={() => setAttachOpen(true)}
              disabled={sending || voiceBusy || attachBusy || voiceRecorderState.isRecording}
              accessibilityRole="button"
              accessibilityLabel="Lampirkan foto atau dokumen"
              style={[styles.attachButton, (sending || voiceBusy || attachBusy || voiceRecorderState.isRecording) && styles.sendDisabled]}
            >
              {attachBusy ? <ActivityIndicator color={theme.color.forest} size="small" /> : <AppIcon name="plus" color={theme.color.forest} size={20} />}
            </Pressable>
          ) : null}
          <TextInput
            value={editingMessage ? editText : text}
            onChangeText={editingMessage ? setEditText : setText}
            placeholder={editingMessage ? "Ubah pesan..." : "Tulis pesan..."}
            placeholderTextColor={theme.color.muted}
            multiline
            maxLength={4000}
            style={styles.input}
            editable={!sending && !attachBusy && !actionBusy}
            accessibilityLabel={editingMessage ? "Edit isi pesan" : "Isi pesan"}
          />
          {!editingMessage ? (
            <Pressable
              onPress={() => voiceRecorderState.isRecording ? void finishVoiceNote() : void beginVoiceNote()}
              disabled={sending || voiceBusy}
              accessibilityRole="button"
              accessibilityLabel={voiceRecorderState.isRecording ? "Berhenti dan kirim pesan suara" : "Rekam pesan suara"}
              style={[styles.voiceButton, voiceRecorderState.isRecording && styles.voiceButtonRecording, (sending || voiceBusy) && styles.sendDisabled]}
            >
              {voiceBusy ? <ActivityIndicator color={theme.color.forest} size="small" /> :
                <AppIcon name={voiceRecorderState.isRecording ? "stop" : "mic"} color={voiceRecorderState.isRecording ? "#D94A4A" : theme.color.forest} size={20} />}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => editingMessage ? void saveEdit() : void send()}
            disabled={editingMessage ? (!editText.trim() || actionBusy) : (!text.trim() || sending || voiceRecorderState.isRecording || voiceBusy)}
            accessibilityRole="button"
            accessibilityLabel={editingMessage ? "Simpan perubahan pesan" : "Kirim pesan"}
            style={[styles.sendWrap, (editingMessage ? (!editText.trim() || actionBusy) : (!text.trim() || sending || voiceRecorderState.isRecording || voiceBusy)) && styles.sendDisabled]}
          >
            <LinearGradient colors={["#11A06F", "#07845C"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.send}>
              {(editingMessage ? actionBusy : sending) ? <ActivityIndicator color="#FFFFFF" /> : <AppIcon name={editingMessage ? "check" : "send"} color="#FFFFFF" size={18} />}
            </LinearGradient>
          </Pressable>
        </View>
        <Text style={styles.transportNote}>{streamConnected ? "Percakapan tersambung langsung; polling menjadi cadangan." : "Percakapan memperbarui otomatis dan mencoba menyambung kembali."} Push native memerlukan konfigurasi FCM/APNs serta uji perangkat.</Text>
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
            <Pressable disabled={actionBusy || !selectedMessage || selectedMessage.jenis === "sistem" || selectedMessage.ditarik} onPress={startReply} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Balas</Text>
            </Pressable>
            <Pressable disabled={actionBusy || !selectedMessage?.isi} onPress={() => void copyMessage()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Salin</Text>
            </Pressable>
            {selectedMessage?.milikSaya && selectedMessage.jenis === "teks" && !selectedMessage.ditarik && !selectedMessage.dihapus ? (
              <Pressable disabled={actionBusy} onPress={startEdit} style={styles.sheetAction}>
                <Text style={styles.sheetActionText}>Edit</Text>
              </Pressable>
            ) : null}
            <Pressable disabled={actionBusy || !selectedMessage || selectedMessage.jenis === "sistem" || selectedMessage.ditarik} onPress={() => void togglePin()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{selectedMessage?.dipin ? "Lepas sematan" : "Sematkan pesan"}</Text>
            </Pressable>
            <Pressable disabled={actionBusy || !selectedMessage || selectedMessage.jenis === "sistem" || selectedMessage.ditarik} onPress={() => void openForward()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Teruskan</Text>
            </Pressable>
            {selectedMessage?.milikSaya && !selectedMessage.ditarik ? (
              <Pressable disabled={actionBusy} onPress={confirmUnsend} style={styles.sheetAction}>
                <Text style={[styles.sheetActionText, styles.sheetActionDanger]}>Tarik pesan</Text>
              </Pressable>
            ) : null}
            {selectedMessage?.milikSaya ? (
              <Pressable disabled={actionBusy} onPress={() => void hideMessageForMe()} style={styles.sheetAction}>
                <Text style={styles.sheetActionText}>Hapus untuk saya</Text>
              </Pressable>
            ) : null}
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
            {conversation?.jenis === "grup" ? (
              <Pressable disabled={actionBusy} onPress={openGroupInfo} style={styles.sheetAction}>
                <Text style={styles.sheetActionText}>Info grup & anggota</Text>
              </Pressable>
            ) : null}
            <Pressable disabled={actionBusy || !conversation} onPress={() => void toggleMute()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{conversation?.sayaBisu ? "Aktifkan notifikasi" : "Bisukan percakapan"}</Text>
            </Pressable>
            <Pressable disabled={actionBusy} onPress={() => void archiveConversation()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>{conversation?.sayaArsip ? "Kembalikan ke kotak masuk" : "Arsipkan percakapan"}</Text>
            </Pressable>
            {conversation?.jenis === "grup" ? (
              <Pressable disabled={actionBusy} onPress={() => { setConversationMenuOpen(false); leaveGroup(); }} style={styles.sheetAction}>
                <Text style={[styles.sheetActionText, styles.sheetActionDanger]}>Keluar dari grup</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setConversationMenuOpen(false)} style={styles.sheetCancel}>
              <Text style={styles.sheetCancelText}>Tutup</Text>
            </Pressable>
            {actionBusy ? <ActivityIndicator color={theme.color.forest} /> : null}
          </View>
        </View>
      </Modal>

      <Modal visible={groupInfoOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setGroupInfoOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.sheetTitle}>Info grup</Text>
              <Text style={styles.meta}>{conversation?.judul ?? "Grup"}</Text>
            </View>
            <Pressable onPress={() => setGroupInfoOpen(false)}><Text style={styles.closeText}>Tutup</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.destinationList}>
            <View style={styles.groupCard}>
              <Text style={styles.groupCardLabel}>NAMA GRUP</Text>
              <Text style={styles.groupCardName}>{conversation?.judul ?? "Grup"}</Text>
              {conversation?.sayaPeran === "admin" ? (
                <View style={styles.groupCardActions}>
                  <Pressable onPress={() => { setRenameText(conversation?.judul ?? ""); setRenameOpen(true); }} style={styles.smallBtn}><Text style={styles.smallBtnText}>Ubah nama</Text></Pressable>
                  <Pressable disabled={actionBusy} onPress={() => void changeGroupPhoto()} style={styles.smallBtn}><Text style={styles.smallBtnText}>{actionBusy ? "Memproses..." : "Ubah foto"}</Text></Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.groupSectionRow}>
              <Text style={styles.groupSectionTitle}>Anggota ({(conversation?.anggota ?? []).filter((a) => !a.keluar).length})</Text>
              {conversation?.sayaPeran === "admin" ? (
                <Pressable disabled={memberBusy === "load"} onPress={() => void loadMemberDirectory()} style={styles.smallBtn}>
                  <Text style={styles.smallBtnText}>{memberBusy === "load" ? "Memuat..." : "Tambah"}</Text>
                </Pressable>
              ) : null}
            </View>

            {(conversation?.anggota ?? []).filter((a) => !a.keluar).map((member) => {
              return (
                <View key={member.userId} style={styles.memberRow}>
                  <View style={styles.destinationAvatar}><Text style={styles.destinationAvatarText}>{member.nama.slice(0,1).toUpperCase()}</Text></View>
                  <View style={styles.destinationCopy}>
                    <Text style={styles.destinationName}>{member.nama}</Text>
                    <Text style={styles.meta}>{member.peran === "admin" ? "Admin grup" : "Anggota"}</Text>
                  </View>
                  {conversation?.sayaPeran === "admin" && member.peran !== "admin" ? (
                    <Pressable disabled={memberBusy === member.userId} onPress={() => removeMember(member.userId, member.nama)} style={styles.removeBtn}>
                      {memberBusy === member.userId ? <ActivityIndicator color={theme.color.danger} size="small" /> : <Text style={styles.removeBtnText}>Keluarkan</Text>}
                    </Pressable>
                  ) : null}
                </View>
              );
            })}

            <Pressable onPress={leaveGroup} style={styles.leaveBtn} accessibilityRole="button">
              <Text style={styles.leaveBtnText}>Keluar dari grup</Text>
            </Pressable>
            {!!error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={renameOpen} transparent animationType="fade" onRequestClose={() => setRenameOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.actionSheet}>
            <Text style={styles.sheetTitle}>Ubah nama grup</Text>
            <TextInput value={renameText} onChangeText={setRenameText} placeholder="Nama grup" placeholderTextColor={theme.color.muted} style={styles.renameInput} maxLength={120} />
            <Pressable disabled={actionBusy} onPress={() => void saveGroupName()} style={[styles.createGroupButtonWrap, actionBusy && styles.sendDisabled]}>
              <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.createGroupButton}>
                {actionBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.createGroupText}>Simpan</Text>}
              </LinearGradient>
            </Pressable>
            <Pressable onPress={() => setRenameOpen(false)} style={styles.sheetCancel}><Text style={styles.sheetCancelText}>Batal</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={memberDirectoryOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setMemberDirectoryOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View><Text style={styles.sheetTitle}>Tambah anggota</Text><Text style={styles.meta}>Pilih anggota aktif untuk dimasukkan ke grup.</Text></View>
            <Pressable onPress={() => setMemberDirectoryOpen(false)}><Text style={styles.closeText}>Tutup</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.destinationList}>
            {memberDirectory.length ? memberDirectory.map((person) => (
              <Pressable key={person.userId} disabled={memberBusy === person.userId} onPress={() => void addMember(person.userId)} style={styles.destination}>
                <View style={styles.destinationAvatar}><Text style={styles.destinationAvatarText}>{person.nama.slice(0,1).toUpperCase()}</Text></View>
                <View style={styles.destinationCopy}><Text style={styles.destinationName}>{person.nama}</Text></View>
                {memberBusy === person.userId ? <ActivityIndicator color={theme.color.forest} /> : <Text style={styles.addText}>Tambah</Text>}
              </Pressable>
            )) : <Text style={styles.meta}>Tidak ada anggota lain yang dapat ditambahkan.</Text>}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal visible={!!attachmentPreview} animationType="slide" onRequestClose={() => setAttachmentPreview(null)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <View style={styles.previewTitleWrap}><Text style={styles.sheetTitle} numberOfLines={1}>{attachmentPreview?.nama ?? "Pratinjau gambar"}</Text><Text style={styles.meta}>Lampiran percakapan</Text></View>
            <Pressable onPress={() => setAttachmentPreview(null)} accessibilityRole="button"><Text style={styles.closeText}>Tutup</Text></Pressable>
          </View>
          {attachmentPreview ? <Image source={{ uri: attachmentPreview.uri }} style={styles.attachmentPreviewImage} resizeMode="contain" /> : null}
          <View style={styles.previewFooter}>
            <Pressable onPress={() => void shareAttachmentPreview()} style={styles.previewSaveButton} accessibilityRole="button">
              <Text style={styles.previewSaveText}>Bagikan / simpan gambar</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>

      <Modal visible={attachOpen} transparent animationType="fade" onRequestClose={() => setAttachOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.actionSheet}>
            <Text style={styles.sheetTitle}>Kirim lampiran</Text>
            <Text style={styles.sheetPreview}>Pilih sumber lampiran. Pesan teks yang sudah diketik akan ikut dikirim.</Text>
            <Pressable disabled={attachBusy} onPress={() => void pickImage("library")} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Foto dari galeri</Text>
            </Pressable>
            <Pressable disabled={attachBusy} onPress={() => void pickImage("camera")} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Ambil foto</Text>
            </Pressable>
            <Pressable disabled={attachBusy} onPress={() => void pickDocument()} style={styles.sheetAction}>
              <Text style={styles.sheetActionText}>Pilih dokumen</Text>
            </Pressable>
            <Pressable onPress={() => setAttachOpen(false)} style={styles.sheetCancel}>
              <Text style={styles.sheetCancelText}>Batal</Text>
            </Pressable>
            {attachBusy ? <ActivityIndicator color={theme.color.forest} /> : null}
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
  headerAvatar: { width: 38, height: 38, borderRadius: 14, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center", marginLeft: 2 },
  headerAvatarText: { color: theme.color.forest, fontSize: 15, fontWeight: "900" },
  headerCenter: { flex: 1, flexDirection: "row", alignItems: "center", marginLeft: 2 },
  headerCopy: { flex: 1, marginLeft: 10 },
  headerTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  headerSub: { color: theme.color.muted, fontSize: 9, marginTop: 3 },
  headerAction: { width: 35, height: 38, alignItems: "center", justifyContent: "center" },
  searchBar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: theme.color.surface, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  searchInput: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.canvas, paddingHorizontal: 12, color: theme.color.ink, fontSize: 12 },
  searchBtnWrap: { borderRadius: 10, overflow: "hidden" },
  searchBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  searchBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  searchResultsBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingVertical: 8, backgroundColor: theme.color.primarySoft },
  searchResultsText: { color: theme.color.forest, fontSize: 10, fontWeight: "700" },
  searchClear: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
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
  time: { color: theme.color.muted, fontSize: 8 },
  myTime: { color: "#D1E8DD" },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 6 },
  receipt: { color: "#B8D6C9", fontSize: 9, fontWeight: "800" },
  receiptRead: { color: "#9FE3C7" },
  dayWrap: { alignItems: "center", marginVertical: 10 },
  dayText: { color: theme.color.muted, fontSize: 10, fontWeight: "700", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, overflow: "hidden" },
  replyQuote: { borderLeftWidth: 3, paddingLeft: 8, paddingVertical: 6, paddingRight: 8, borderRadius: 8, marginBottom: 8 },
  replyQuoteOther: { backgroundColor: theme.color.surfaceSoft, borderLeftColor: theme.color.primary },
  replyQuoteMine: { backgroundColor: "#FFFFFF1A", borderLeftColor: "#E8C46B" },
  replyQuoteName: { color: theme.color.primary, fontSize: 9, fontWeight: "800", marginBottom: 2 },
  replyQuoteNameMine: { color: "#F6DFA8" },
  replyQuoteText: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 14 },
  replyQuoteTextMine: { color: "#E7F3EE" },
  deletedMine: { color: "#D7EAE2" },
  forwardedMine: { color: "#D7EAE2" },
  attachmentMine: { color: "#F6DFA8" },
  pinnedMine: { color: "#F6DFA8" },
  systemMessage: { alignSelf: "center", backgroundColor: theme.color.surfaceSoft, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 11 },
  systemText: { color: theme.color.muted, fontSize: 9 },
  empty: { alignItems: "center", justifyContent: "center", padding: 30 },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 7 },
  meta: { color: theme.color.muted, fontSize: 10, lineHeight: 16 },
  error: { color: theme.color.danger, fontSize: 10, marginVertical: 10 },
  notice: { color: theme.color.primary, fontSize: 10, fontWeight: "700", textAlign: "center", marginVertical: 6 },
  composer: { flexDirection: "row", alignItems: "flex-end", padding: 10, backgroundColor: theme.color.surface, borderTopWidth: 1, borderTopColor: theme.color.border, gap: 8 },
  attachButton: { width: 42, height: 44, borderRadius: 14, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center" },
  attachButtonText: { color: theme.color.forest, fontSize: 22, fontWeight: "700", lineHeight: 24 },
  replyBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, backgroundColor: theme.color.surface, borderTopWidth: 1, borderTopColor: theme.color.border, borderLeftWidth: 4, borderLeftColor: theme.color.gold },
  replyBarCopy: { flex: 1, paddingRight: 10 },
  replyBarLabel: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  replyBarText: { color: theme.color.muted, fontSize: 11, marginTop: 3 },
  replyBarClose: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: theme.color.surfaceSoft },
  replyBarCloseText: { color: theme.color.ink, fontSize: 18, lineHeight: 20 },
  input: { flex: 1, minHeight: 44, maxHeight: 110, backgroundColor: theme.color.canvas, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15, paddingHorizontal: 13, paddingVertical: 10, fontSize: 12, color: theme.color.ink },
  sendWrap: { width: 44, height: 44, borderRadius: 14, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  send: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  voiceButton: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center" },
  voiceButtonRecording: { borderColor: theme.color.danger, backgroundColor: "#FDECEA" },
  voiceButtonText: { color: theme.color.forest, fontSize: 16, fontWeight: "900" },
  voiceButtonTextRecording: { color: theme.color.danger },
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
  sheetActionDanger: { color: theme.color.danger },
  sheetCancel: { minHeight: 45, borderRadius: 13, backgroundColor: theme.color.surfaceSoft, alignItems: "center", justifyContent: "center", marginTop: 9 },
  sheetCancelText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  modalSafe: { flex: 1, backgroundColor: theme.color.canvas },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 18, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  previewTitleWrap: { flex: 1, paddingRight: 12 },
  attachmentPreviewImage: { flex: 1, width: "100%", backgroundColor: "#101713" },
  previewFooter: { padding: 14, backgroundColor: theme.color.surface, borderTopWidth: 1, borderTopColor: theme.color.border },
  previewSaveButton: { minHeight: 46, borderRadius: 13, backgroundColor: theme.color.forest, alignItems: "center", justifyContent: "center" },
  previewSaveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  closeText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  destinationList: { padding: 15, gap: 8 },
  destination: { minHeight: 66, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 11, gap: 10 },
  destinationAvatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  destinationAvatarText: { color: theme.color.forest, fontSize: 16, fontWeight: "900" },
  destinationCopy: { flex: 1 },
  destinationName: { color: theme.color.ink, fontSize: 11, fontWeight: "800", marginBottom: 4 },
  chevron: { color: theme.color.muted, fontSize: 22 },
  groupCard: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 16, padding: 16 },
  groupCardLabel: { color: theme.color.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  groupCardName: { color: theme.color.ink, fontSize: 20, fontWeight: "800", marginTop: 8 },
  smallBtn: { alignSelf: "flex-start", marginTop: 12, backgroundColor: theme.color.primarySoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  groupCardActions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  smallBtnText: { color: theme.color.forest, fontSize: 11, fontWeight: "800" },
  groupSectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 10 },
  groupSectionTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  memberRow: { minHeight: 62, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, padding: 11, gap: 10 },
  removeBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: "#FFF2F0" },
  removeBtnText: { color: theme.color.danger, fontSize: 10, fontWeight: "800" },
  leaveBtn: { marginTop: 20, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: "#E9C9C5", backgroundColor: "#FFF6F5", alignItems: "center", justifyContent: "center" },
  leaveBtnText: { color: theme.color.danger, fontSize: 12, fontWeight: "800" },
  renameInput: { minHeight: 48, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, backgroundColor: theme.color.canvas, paddingHorizontal: 13, color: theme.color.ink, marginTop: 14, marginBottom: 14 },
  createGroupButtonWrap: { borderRadius: 13, overflow: "hidden" },
  createGroupButton: { minHeight: 48, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  createGroupText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  addText: { color: theme.color.primary, fontSize: 11, fontWeight: "800" }
});
