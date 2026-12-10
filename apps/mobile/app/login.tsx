import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { theme } from "@/theme";

const API_ORIGIN =
  process.env.EXPO_PUBLIC_SRIKANDI_API_URL?.replace(/\/+$/, "") ??
  "https://srikandibuana.vercel.app";
const SESSION_KEY = "sb_mobile_session";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!email.trim() || !password) {
      setError("Masukkan email dan kata sandi.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(API_ORIGIN + "/api/mobile/session", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password })
      });
      const body = await response.json().catch(() => ({})) as {
        token?: string;
        pesan?: string;
      };
      if (!response.ok) {
        throw new Error(
          typeof body.pesan === "string"
            ? body.pesan
            : "Layanan masuk aplikasi belum tersedia. Periksa koneksi atau hubungi pengelola."
        );
      }
      if (!body.token || body.token.length < 40) {
        throw new Error("Server tidak mengembalikan token sesi perangkat yang valid.");
      }
      await SecureStore.setItemAsync(SESSION_KEY, body.token);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>S</Text>
            </View>
            <View>
              <Text style={styles.brandName}>Srikandi Buana</Text>
              <Text style={styles.brandCaption}>RUANG TUMBUH BERSAMA</Text>
            </View>
          </View>

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>APLIKASI MOBILE</Text>
            <Text style={styles.title}>Selamat datang kembali.</Text>
            <Text style={styles.subtitle}>
              Masuk ke ruang komunitas dan operasional Srikandi Buana.
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="nama@email.com"
              placeholderTextColor={theme.color.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              style={styles.input}
              editable={!busy}
              accessibilityLabel="Alamat email"
            />

            <Text style={[styles.label, styles.passwordLabel]}>Kata sandi</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Masukkan kata sandi"
              placeholderTextColor={theme.color.muted}
              secureTextEntry
              autoCapitalize="none"
              textContentType="password"
              style={styles.input}
              editable={!busy}
              accessibilityLabel="Kata sandi"
              onSubmitEditing={() => void submit()}
              returnKeyType="go"
            />

            {!!error && (
              <View style={styles.errorBox} accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Masuk ke Srikandi Buana"
              disabled={busy}
              onPress={() => void submit()}
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                busy && styles.buttonDisabled
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Masuk</Text>
              )}
            </Pressable>

            <Text style={styles.note}>
              Akun dan kewenangan tetap menggunakan identitas organisasi V9.2.
            </Text>
          </View>

          <View style={styles.footer}>
            <View style={styles.footerLine} />
            <Text style={styles.footerText}>
              Satu identitas · Satu ekosistem · Banyak ruang kerja
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 34,
    paddingBottom: 26,
    justifyContent: "space-between"
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: theme.color.forest,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: theme.color.gold
  },
  brandMarkText: { color: "#FFFFFF", fontSize: 27, fontWeight: "800" },
  brandName: { color: theme.color.ink, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },
  brandCaption: { color: theme.color.gold, fontSize: 9, fontWeight: "800", letterSpacing: 1.6, marginTop: 2 },
  hero: { marginTop: 72, marginBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  title: { color: theme.color.ink, fontSize: 34, lineHeight: 40, fontWeight: "800", letterSpacing: -1.2, marginTop: 13 },
  subtitle: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 23, marginTop: 12, maxWidth: 310 },
  form: {
    backgroundColor: theme.color.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.color.border,
    padding: 20
  },
  label: { color: theme.color.ink, fontSize: 12, fontWeight: "700", marginBottom: 8 },
  passwordLabel: { marginTop: 18 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 14,
    backgroundColor: theme.color.canvas,
    color: theme.color.ink,
    paddingHorizontal: 15,
    fontSize: 15
  },
  errorBox: { backgroundColor: "#FDECEA", padding: 12, borderRadius: 12, marginTop: 16 },
  errorText: { color: theme.color.danger, fontSize: 12, lineHeight: 18 },
  button: {
    minHeight: 54,
    borderRadius: 15,
    backgroundColor: theme.color.forest,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22
  },
  buttonPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 15, letterSpacing: 0.2 },
  note: { color: theme.color.muted, fontSize: 11, lineHeight: 16, textAlign: "center", marginTop: 16 },
  footer: { alignItems: "center", marginTop: 44 },
  footerLine: { width: 42, height: 3, borderRadius: 4, backgroundColor: theme.color.gold, marginBottom: 12 },
  footerText: { color: theme.color.muted, fontSize: 10, letterSpacing: 0.2 }
});
