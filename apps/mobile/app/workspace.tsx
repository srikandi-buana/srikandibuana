import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";

export default function WorkspaceScreen() {
  const { identity, status, switchContext } = useAuth();
  const [switching, setSwitching] = useState("");
  const [error, setError] = useState("");

  if (status === "signed-out") return <Redirect href="/login" />;

  const contexts = identity?.contexts ?? [];

  async function select(assignmentId: string) {
    setSwitching(assignmentId);
    setError("");
    try {
      await switchContext(assignmentId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ruang kerja belum dapat diaktifkan.");
    } finally {
      setSwitching("");
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>KONTEKS ORGANISASI</Text>
        <Text style={styles.title}>Ruang kerja</Text>
        <Text style={styles.subtitle}>Pilih penugasan aktif. Daftar ini berasal dari hak akses yang telah divalidasi oleh server.</Text>

        <View style={styles.current}>
          <Text style={styles.currentLabel}>KONTEKS AKTIF</Text>
          <Text style={styles.currentName}>{identity?.role ?? "Identitas belum dimuat"}</Text>
          <Text style={styles.currentScope}>{identity?.scope ?? "Periksa koneksi dan sesi akun."}</Text>
        </View>

        <Text style={styles.section}>Penugasan tersedia</Text>
        {contexts.length ? contexts.map((context) => {
          const active = context.assignmentId === identity?.assignmentId;
          return (
            <Pressable
              key={context.assignmentId}
              disabled={!!switching || active}
              onPress={() => void select(context.assignmentId)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.contextCard, active && styles.contextActive, pressed && styles.pressed]}
            >
              <View style={styles.contextCopy}>
                <Text style={[styles.contextRole, active && styles.activeText]}>{context.role}</Text>
                <Text style={[styles.contextScope, active && styles.activeSub]}>{context.scope}{context.field ? " · " + context.field : ""}</Text>
                <Text style={[styles.contextHome, active && styles.activeSub]}>{context.home}</Text>
              </View>
              {switching === context.assignmentId
                ? <ActivityIndicator color={theme.color.forest} />
                : <Text style={[styles.contextStatus, active && styles.activeText]}>{active ? "Aktif" : "Pilih"}</Text>}
            </Pressable>
          );
        }) : (
          <View style={styles.empty}><Text style={styles.emptyText}>Tidak ada penugasan aktif lain yang tersedia untuk akun ini.</Text></View>
        )}

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Kontrol akses</Text>
          <Text style={styles.noticeBody}>Mengganti konteks tidak menambah kewenangan. Server tetap memeriksa setiap izin dan lingkup data pada setiap permintaan.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 8 },
  current: { backgroundColor: theme.color.forestDeep, borderRadius: 18, padding: 17, marginTop: 21 },
  currentLabel: { color: "#E8C46B", fontSize: 8, letterSpacing: 1.5, fontWeight: "800" },
  currentName: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", marginTop: 8 },
  currentScope: { color: "#D8E9E2", fontSize: 10, marginTop: 4 },
  section: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 26, marginBottom: 11 },
  contextCard: { minHeight: 78, flexDirection: "row", alignItems: "center", borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, padding: 14, marginBottom: 9 },
  contextActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft },
  contextCopy: { flex: 1 },
  contextRole: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  contextScope: { color: theme.color.inkSoft, fontSize: 10, marginTop: 5 },
  contextHome: { color: theme.color.muted, fontSize: 9, marginTop: 4 },
  contextStatus: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  activeText: { color: theme.color.forest },
  activeSub: { color: theme.color.forestDeep },
  pressed: { opacity: 0.8 },
  empty: { backgroundColor: theme.color.surface, borderRadius: 15, padding: 17, borderWidth: 1, borderColor: theme.color.border },
  emptyText: { color: theme.color.muted, fontSize: 10, lineHeight: 16 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 13 },
  errorText: { color: theme.color.ink, fontSize: 10, lineHeight: 16 },
  notice: { padding: 15, backgroundColor: theme.color.surface, borderRadius: 15, borderWidth: 1, borderColor: theme.color.border, marginTop: 18 },
  noticeTitle: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  noticeBody: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 6 }
});
