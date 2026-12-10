import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router } from "expo-router";
import Constants from "expo-constants";
import { useAuth } from "@/auth-context";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";

export default function SettingsScreen() {
  const { identity, status, error, refresh, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function checkSession() {
    setChecking(true); setMessage("");
    try { await refresh(); setMessage("Pemeriksaan sesi selesai. Status terbaru dimuat dari server."); }
    catch { setMessage("Sesi belum dapat diperiksa. Periksa koneksi perangkat."); }
    finally { setChecking(false); }
  }
  async function open(path: string) {
    try { await Linking.openURL(API_ORIGIN + path); }
    catch { setMessage("Halaman resmi belum dapat dibuka. Coba akses melalui browser."); }
  }
  async function exit() {
    setBusy(true);
    try { await signOut(); router.replace("/login"); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "Sesi belum dapat ditutup."); }
    finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>KEAMANAN DAN PREFERENSI</Text>
        <Text style={styles.title}>Pengaturan akun</Text>
        <Text style={styles.subtitle}>Kelola sesi perangkat dan akses kebijakan akun Anda.</Text>

        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, status === "signed-in" ? styles.online : styles.offline]} />
            <Text style={styles.statusTitle}>{status === "signed-in" ? "Sesi terverifikasi" : status === "offline" ? "Mode koneksi terbatas" : "Memuat sesi"}</Text>
          </View>
          <Text style={styles.name}>{identity?.name ?? "Pengguna Srikandi Buana"}</Text>
          <Text style={styles.role}>{identity?.role ?? "Identitas belum tersedia"}</Text>
          <Text style={styles.scope}>{identity?.scope ?? "Lingkup akses belum dimuat"}</Text>
          <Pressable disabled={checking} onPress={() => void checkSession()} style={styles.checkButton}>
            {checking ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.checkText}>Periksa sesi sekarang</Text>}
          </Pressable>
          {!!message && <Text style={styles.message}>{message}</Text>}
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>

        <Text style={styles.section}>Ruang kerja dan identitas</Text>
        <Pressable onPress={() => router.push("/workspace")} style={styles.item}>
          <View style={styles.itemCopy}><Text style={styles.itemTitle}>Penugasan dan ruang kerja</Text><Text style={styles.itemBody}>Pilih role aktif yang diberikan server.</Text></View><Text style={styles.arrow}>›</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/profile")} style={styles.item}>
          <View style={styles.itemCopy}><Text style={styles.itemTitle}>Profil dan keanggotaan</Text><Text style={styles.itemBody}>Lihat data profil yang tercatat di V9.</Text></View><Text style={styles.arrow}>›</Text>
        </Pressable>

        <Text style={styles.section}>Privasi dan kebijakan</Text>
        <Pressable onPress={() => void open("/syarat")} style={styles.item}>
          <View style={styles.itemCopy}><Text style={styles.itemTitle}>Syarat & Ketentuan</Text><Text style={styles.itemBody}>Ketentuan penggunaan layanan.</Text></View><Text style={styles.arrow}>↗</Text>
        </Pressable>
        <Pressable onPress={() => void open("/privasi")} style={styles.item}>
          <View style={styles.itemCopy}><Text style={styles.itemTitle}>Kebijakan Privasi</Text><Text style={styles.itemBody}>Pengelolaan data dan privasi anggota.</Text></View><Text style={styles.arrow}>↗</Text>
        </Pressable>

        <View style={styles.securityNote}>
          <Text style={styles.noteTitle}>Keamanan sesi</Text>
          <Text style={styles.noteBody}>Token perangkat disimpan di penyimpanan aman sistem operasi. Server tetap memvalidasi sesi, role, dan permission pada setiap permintaan. Token tidak ditampilkan di layar.</Text>
        </View>
        <View style={styles.buildInfo}>
          <Text style={styles.buildTitle}>Srikandi Buana Mobile</Text>
          <Text style={styles.buildText}>Versi {Constants.expoConfig?.version ?? "1.0.0"}</Text>
          <Text style={styles.buildText}>Notifikasi push native belum diaktifkan pada build ini.</Text>
        </View>
        <Pressable disabled={busy} onPress={() => void exit()} style={[styles.signOut, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color={theme.color.danger} /> : <Text style={styles.signOutText}>Keluar dari perangkat ini</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 32 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 27, fontWeight: "900", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 7 },
  statusCard: { backgroundColor: theme.color.forestDeep, borderRadius: 18, padding: 17, marginTop: 21 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 }, online: { backgroundColor: "#61C79A" }, offline: { backgroundColor: theme.color.gold },
  statusTitle: { color: "#DDEDE5", fontSize: 9, fontWeight: "800" },
  name: { color: "#FFFFFF", fontSize: 16, fontWeight: "900", marginTop: 13 },
  role: { color: "#E8C46B", fontSize: 11, fontWeight: "800", marginTop: 5 },
  scope: { color: "#D8E9E2", fontSize: 9, marginTop: 4 },
  checkButton: { minHeight: 41, backgroundColor: "#FFFFFF22", borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 15 },
  checkText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  message: { color: "#E8C46B", fontSize: 9, lineHeight: 14, marginTop: 10 },
  error: { color: "#FFD9D5", fontSize: 9, lineHeight: 14, marginTop: 8 },
  section: { color: theme.color.ink, fontSize: 13, fontWeight: "900", marginTop: 24, marginBottom: 10 },
  item: { minHeight: 65, flexDirection: "row", alignItems: "center", backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 8 },
  itemCopy: { flex: 1 }, itemTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  itemBody: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  arrow: { color: theme.color.primary, fontSize: 18, paddingHorizontal: 4 },
  securityNote: { padding: 15, backgroundColor: theme.color.primarySoft, borderRadius: 14, marginTop: 10 },
  noteTitle: { color: theme.color.forest, fontSize: 11, fontWeight: "900" },
  noteBody: { color: theme.color.inkSoft, fontSize: 9, lineHeight: 15, marginTop: 6 },
  buildInfo: { paddingVertical: 15, alignItems: "center" },
  buildTitle: { color: theme.color.ink, fontSize: 10, fontWeight: "800" }, buildText: { color: theme.color.muted, fontSize: 9, marginTop: 4 },
  signOut: { minHeight: 47, borderWidth: 1, borderColor: "#E9C9C5", backgroundColor: "#FFF6F5", borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 4 },
  signOutText: { color: theme.color.danger, fontSize: 11, fontWeight: "900" }, disabled: { opacity: 0.5 }
});
