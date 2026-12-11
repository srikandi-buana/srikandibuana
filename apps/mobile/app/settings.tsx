import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import Constants from "expo-constants";
import { useAuth } from "@/auth-context";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";
import { BadgePill, Card, InfoBanner, PageHeader, RowLink, Screen, SectionHeader } from "@/ui";

export default function SettingsScreen() {
  const { identity, status, error, refresh, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (status === "signed-out") return <Redirect href="/login" />;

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

      <SectionHeader title="Data pribadi" subtitle="Pengelolaan data profil akan dipusatkan di sini." />
      <SettingItem
        title="Edit profil"
        body="Ubah nama, foto, dan informasi profil yang diizinkan."
        status="Menyusul"
        onPress={() => router.push("/profile")}
      />
      <SettingItem
        title="Informasi kontak"
        body="Kelola email/nomor kontak sesuai kebijakan akun."
        status="Menyusul"
        onPress={() => void open("/app/pengaturan")}
      />
      <SettingItem
        title="Keamanan & kata sandi"
        body="Kelola kata sandi dan keamanan akun melalui kanal aman."
        status="Web"
        onPress={() => void open("/app/pengaturan/keamanan")}
      />

      <SectionHeader title="Preferensi" />
      <SettingItem
        title="Notifikasi"
        body="Pusat notifikasi aktif saat dibuka. Push native (pesan & tugas) sudah dikirim dari server; aktif setelah migrasi DB, FCM, dan build APK baru."
        status="Fondasi"
        onPress={() => router.push("/notifications")}
      />
      <SettingItem
        title="Tampilan"
        body="Mode terang/gelap mengikuti sistem (dukungan penuh menyusul)."
        status="Fondasi"
        onPress={() => setMessage("Dukungan tema gelap penuh akan diaktifkan pada tahap fondasi UI berikutnya.")}
      />

      <SectionHeader title="Privasi & kebijakan" />
      <RowLink icon="doc" title="Syarat & Ketentuan" body="Ketentuan penggunaan layanan." onPress={() => void open("/syarat")} />
      <RowLink icon="shield" title="Kebijakan Privasi" body="Pengelolaan data dan privasi." onPress={() => void open("/privasi")} />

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
        <Text style={styles.buildText}>Push native Android: siap (butuh migrasi DB + FCM + build baru)</Text>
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
