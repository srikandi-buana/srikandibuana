import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import Constants from "expo-constants";
import { useAuth } from "@/auth-context";
import { API_ORIGIN } from "@/api";
import { registerPushToken, unregisterPushToken } from "@/push";
import { readSplashSoundEnabled, writeSplashSoundEnabled } from "@/preferences";
import { theme } from "@/theme";
import { BadgePill, Card, InfoBanner, PageHeader, RowLink, Screen, SectionHeader } from "@/ui";

export default function SettingsScreen() {
  const { identity, status, error, refresh, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushRegistered, setPushRegistered] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [splashSoundEnabled, setSplashSoundEnabled] = useState(true);
  const [splashSoundMessage, setSplashSoundMessage] = useState("");
  const pushBuildAvailable = Platform.OS !== "android" || Constants.expoConfig?.extra?.androidPushEnabled === true;

  useEffect(() => {
    void readSplashSoundEnabled().then(setSplashSoundEnabled);
  }, []);

  if (status === "signed-out") return <Redirect href="/login" />;

  async function updateSplashSound(enabled: boolean) {
    const previous = splashSoundEnabled;
    setSplashSoundEnabled(enabled);
    setSplashSoundMessage("");
    try {
      await writeSplashSoundEnabled(enabled);
    } catch {
      setSplashSoundEnabled(previous);
      setSplashSoundMessage("Preferensi suara belum dapat disimpan di perangkat ini.");
    }
  }

  async function checkSession() {
    setChecking(true);
    setMessage("");
    try {
      await refresh();
      setMessage("Sesi berhasil diperiksa. Status akun diperbarui dari server.");
    } catch {
      setMessage("Sesi belum dapat diperiksa. Periksa koneksi perangkat.");
    } finally {
      setChecking(false);
    }
  }

  async function open(path: string) {
    try { await Linking.openURL(API_ORIGIN + path); }
    catch { setMessage("Halaman belum dapat dibuka. Coba akses melalui browser."); }
  }

  async function enablePush() {
    if (pushBusy) return;
    setPushBusy(true); setPushMessage("");
    try {
      const result = await registerPushToken();
      if (result.ok) {
        setPushRegistered(true);
        setPushMessage(result.delivery === "unverified"
          ? "Token perangkat tersimpan. Pengiriman push belum terverifikasi pada perangkat ini; lakukan uji notifikasi setelah konfigurasi FCM/APNs."
          : "Token perangkat berhasil didaftarkan.");
      } else {
        setPushRegistered(false);
        setPushMessage(result.message);
      }
    } finally { setPushBusy(false); }
  }

  async function disablePush() {
    if (pushBusy) return;
    setPushBusy(true); setPushMessage("");
    try {
      const revoked = await unregisterPushToken();
      if (revoked) {
        setPushRegistered(false);
        setPushMessage("Pendaftaran push pada perangkat ini berhasil dicabut.");
      } else {
        setPushMessage("Server belum mengonfirmasi pencabutan token. Periksa koneksi, lalu coba kembali.");
      }
    } finally { setPushBusy(false); }
  }

  async function exit() {
    setBusy(true);
    setMessage("");
    try {
      await signOut();
      router.replace("/login");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Sesi belum dapat ditutup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="PENGATURAN"
        title="Pengaturan akun"
        subtitle="Pusat pengelolaan akun, keamanan, privasi, dan sesi perangkat."
        onBack={() => router.back()}
      />

      <SectionHeader title="Sesi & perangkat" />
      <Card tone="forest" style={styles.sessionCard}>
        <View style={styles.statusRow}>
          <View style={[styles.dot, status === "signed-in" ? styles.online : styles.offline]} />
          <Text style={styles.statusTitle}>{status === "signed-in" ? "Sesi terverifikasi" : status === "offline" ? "Mode koneksi terbatas" : "Memuat sesi"}</Text>
        </View>
        <Text style={styles.name}>{identity?.name ?? "Pengguna Srikandi Buana"}</Text>
        <Text style={styles.role}>{identity?.role ?? "Identitas belum tersedia"}</Text>
        <Text style={styles.scope}>{identity?.scope ?? "Lingkup akses belum dimuat"}</Text>
        <Pressable disabled={checking} onPress={() => void checkSession()} style={({ pressed }) => [styles.checkButton, pressed && styles.pressed]} accessibilityRole="button">
          {checking ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.checkText}>Periksa sesi sekarang</Text>}
        </Pressable>
        {!!message && <Text style={styles.message}>{message}</Text>}
        {!!error && <Text style={styles.error}>{error}</Text>}
      </Card>

      <SectionHeader title="Data pribadi" subtitle="Kelola data profil yang dapat Anda perbarui sendiri." />
      <SettingItem
        title="Edit profil"
        body="Ubah nama, foto, dan informasi profil yang diizinkan."
        status="Aktif"
        onPress={() => router.push("/profile/edit")}
      />
      <SettingItem
        title="Tentang & CV"
        body="Kelola ringkasan diri, pendidikan, pengalaman, dan keterampilan."
        status="Aktif"
        onPress={() => router.push("/profile/cv")}
      />
      <SettingItem
        title="Informasi kontak & alamat"
        body="Perbarui nomor telepon, alamat, wilayah, dan kode pos pada profil Anda."
        status="Aktif"
        onPress={() => router.push("/profile/edit")}
      />
      <SettingItem
        title="Keamanan & kata sandi"
        body="Ubah kata sandi dengan verifikasi saat ini dan pencabutan sesi perangkat lain."
        status="Aktif"
        onPress={() => router.push("/settings-security" as never)}
      />

      <SectionHeader title="Preferensi" />
      <View style={styles.soundPreference}>
        <View style={styles.itemCopy}>
          <Text style={styles.itemTitle}>Suara pembuka</Text>
          <Text style={styles.itemBody}>Nada singkat saat logo aplikasi tampil. Mengikuti mode senyap perangkat.</Text>
          {!!splashSoundMessage && <Text style={styles.soundPreferenceMessage}>{splashSoundMessage}</Text>}
        </View>
        <Switch
          value={splashSoundEnabled}
          onValueChange={(value) => void updateSplashSound(value)}
          accessibilityLabel="Suara pembuka aplikasi"
          trackColor={{ false: "#C8D2CD", true: "#78B6A0" }}
          thumbColor={splashSoundEnabled ? theme.color.forest : "#F8FAF9"}
        />
      </View>
      <SettingItem
        title="Preferensi notifikasi & privasi"
        body="Atur notifikasi pesan, pratinjau, status online, tanda baca, dan siapa yang dapat menghubungi."
        status="Aktif"
        onPress={() => router.push("/settings-notifications" as never)}
      />
      <SettingItem
        title="Kotak masuk notifikasi"
        body="Tinjau tugas aktif, pesan belum dibaca, dan permintaan pesan."
        status="Aktif"
        onPress={() => router.push("/notifications")}
      />
      <SectionHeader title="Push perangkat" subtitle="Izin push opsional—tidak diminta otomatis saat masuk." />
      <Card style={styles.pushCard}>
        <Text style={styles.pushTitle}>{!pushBuildAvailable ? "Push sementara dinonaktifkan" : pushRegistered ? "Token perangkat terdaftar" : "Pemberitahuan di perangkat ini"}</Text>
        <Text style={styles.pushBody}>{pushBuildAvailable
          ? "Jika diaktifkan, token perangkat didaftarkan pada akun Anda. Pengiriman tetap bergantung pada kredensial FCM/APNs dan konfigurasi server; kotak masuk dalam aplikasi tetap tersedia."
          : "Pendaftaran push belum diaktifkan untuk build ini sampai konfigurasi Firebase dan pengiriman notifikasi teruji bersama di perangkat. Kotak masuk dalam aplikasi tetap tersedia."}</Text>
        <View style={styles.pushButtons}>
          <Pressable disabled={pushBusy || !pushBuildAvailable} onPress={() => void enablePush()} style={({ pressed }) => [styles.pushButton, styles.pushButtonPrimary, pressed && styles.pressed, (pushBusy || !pushBuildAvailable) && styles.disabled]} accessibilityRole="button" accessibilityState={{ disabled: pushBusy || !pushBuildAvailable }}>
            {pushBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.pushButtonPrimaryText}>{!pushBuildAvailable ? "Push sementara nonaktif" : pushRegistered ? "Daftarkan ulang" : "Aktifkan push"}</Text>}
          </Pressable>
          {pushRegistered ? <Pressable disabled={pushBusy} onPress={() => void disablePush()} style={({ pressed }) => [styles.pushButton, styles.pushButtonSecondary, pressed && styles.pressed, pushBusy && styles.disabled]} accessibilityRole="button"><Text style={styles.pushButtonSecondaryText}>Matikan di perangkat ini</Text></Pressable> : null}
        </View>
        {!!pushMessage ? <Text accessibilityRole="status" style={styles.pushMessage}>{pushMessage}</Text> : null}
      </Card>
      <SettingItem
        title="Tampilan"
        body="Mode terang/gelap mengikuti sistem (dukungan penuh menyusul)."
        status="Fondasi"
        onPress={() => setMessage("Dukungan tema gelap penuh akan diaktifkan pada tahap fondasi UI berikutnya.")}
      />

      <SectionHeader title="Privasi & kebijakan" />
      <RowLink icon="doc" title="Syarat & Ketentuan" body="Ketentuan penggunaan layanan." onPress={() => void open("/syarat")} />
      <RowLink icon="shield" title="Kebijakan Privasi" body="Pengelolaan data dan privasi." onPress={() => void open("/kebijakan/privasi")} />
      <RowLink icon="doc" title="Hak data & penutupan akun" body="Tinjau cara mengajukan akses, koreksi, atau penghapusan data." onPress={() => void open("/kebijakan/hak-data-pribadi")} />
      <RowLink icon="message" title="Ajukan permintaan hak data / hapus akun" body="Buka kanal resmi organisasi untuk mengajukan permintaan data pribadi atau penutupan akun." onPress={() => void open("/kontak?tujuan=privasi")} />

      <SectionHeader title="Ruang kerja" />
      <RowLink icon="workspace" title="Penugasan & ruang kerja" body="Pilih konteks peran aktif yang diberikan server." onPress={() => router.push("/workspace")} />
      <RowLink icon="profile" title="Lihat profil" body="Lihat data profil yang tercatat." onPress={() => router.push("/profile")} />

      <View style={styles.noteWrap}>
        <InfoBanner
          tone="neutral"
          title="Keamanan sesi"
          body="Token perangkat disimpan di penyimpanan aman sistem operasi. Server memvalidasi sesi, peran, dan izin pada setiap permintaan. Token tidak ditampilkan di layar."
        />
      </View>

      <Card style={styles.buildInfo}>
        <Text style={styles.buildTitle}>Srikandi Buana Mobile</Text>
        <Text style={styles.buildText}>Versi {Constants.expoConfig?.version ?? "1.0.0"}</Text>
        <Text style={styles.buildText}>Paket: {Constants.expoConfig?.android?.package ?? "id.srikandibuana.mobile"}</Text>
        <Text style={styles.buildText}>Push native: pendaftaran token manual; delivery perlu konfigurasi FCM/APNs</Text>
      </Card>

      <Pressable disabled={busy} onPress={() => void exit()} style={({ pressed }) => [styles.signOut, pressed && styles.pressed, busy && styles.disabled]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={theme.color.danger} /> : <Text style={styles.signOutText}>Keluar dari perangkat ini</Text>}
      </Pressable>
    </Screen>
  );
}

function SettingItem({
  title,
  body,
  status,
  onPress
}: {
  title: string;
  body: string;
  status: "Aktif" | "Menyusul" | "Web" | "Fondasi";
  onPress: () => void;
}) {
  const tone = status === "Aktif" ? "success" : status === "Web" ? "info" : "warning";
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.item, pressed && styles.pressed]} accessibilityRole="button">
      <View style={styles.itemCopy}>
        <Text style={styles.itemTitle}>{title}</Text>
        <Text style={styles.itemBody}>{body}</Text>
      </View>
      <BadgePill label={status} tone={tone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sessionCard: { padding: 18 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  online: { backgroundColor: "#61C79A" },
  offline: { backgroundColor: theme.color.gold },
  statusTitle: { color: "#DDEDE5", fontSize: 10, fontWeight: "800" },
  name: { color: "#FFFFFF", fontSize: 18, fontWeight: "800", marginTop: 14 },
  role: { color: "#E8C46B", fontSize: 12, fontWeight: "700", marginTop: 5 },
  scope: { color: "#D8E9E2", fontSize: 10, marginTop: 5, lineHeight: 15 },
  checkButton: { minHeight: 44, backgroundColor: "#FFFFFF22", borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 16 },
  checkText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  message: { color: "#E8C46B", fontSize: 10, lineHeight: 15, marginTop: 10 },
  error: { color: "#FFD9D5", fontSize: 10, lineHeight: 15, marginTop: 8 },
  item: {
    minHeight: 74,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    gap: 10
  },
  soundPreference: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    gap: 10
  },
  soundPreferenceMessage: { color: theme.color.danger, fontSize: 10, lineHeight: 15, marginTop: 5 },
  pushCard: { padding: 15, marginBottom: 12 },
  pushTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  pushBody: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 5 },
  pushButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  pushButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  pushButtonPrimary: { backgroundColor: theme.color.forest, minWidth: 120 },
  pushButtonPrimaryText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  pushButtonSecondary: { backgroundColor: theme.color.surfaceSoft },
  pushButtonSecondaryText: { color: theme.color.danger, fontSize: 10, fontWeight: "800" },
  pushMessage: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 15, marginTop: 10 },
  itemCopy: { flex: 1 },
  itemTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  noteWrap: { marginTop: 8 },
  buildInfo: { padding: 16, alignItems: "center", marginTop: 16 },
  buildTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  buildText: { color: theme.color.muted, fontSize: 10, marginTop: 5 },
  signOut: { minHeight: 50, borderWidth: 1, borderColor: "#E9C9C5", backgroundColor: "#FFF6F5", borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 16 },
  signOutText: { color: theme.color.danger, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.84 },
  disabled: { opacity: 0.55 }
});
