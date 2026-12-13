import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuth } from "@/auth-context";
import { API_ORIGIN } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!email.trim() || !password) {
      setError("Masukkan email dan kata sandi untuk melanjutkan.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signIn(email, password);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  async function openForgotPassword() {
    try {
      await Linking.openURL(API_ORIGIN + "/lupa-kata-sandi");
    } catch {
      setError("Halaman pemulihan kata sandi belum dapat dibuka. Coba lagi beberapa saat.");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
          <View style={styles.top}>
            <Image
              source={require("../assets/wordmark-alpha.png")}
              style={styles.wordmark}
              resizeMode="contain"
              accessibilityLabel="Logo Srikandi Buana"
            />
          </View>

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>APLIKASI MOBILE</Text>
            <Text style={styles.title}>Selamat datang kembali.</Text>
            <Text style={styles.subtitle}>
              Masuk untuk mengakses ruang komunitas, aktivitas, dan layanan organisasi Anda.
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
              autoComplete="email"
              style={styles.input}
              editable={!busy}
              accessibilityLabel="Alamat email"
              returnKeyType="next"
            />

            <View style={styles.passwordRow}>
              <Text style={styles.label}>Kata sandi</Text>
              <Pressable onPress={openForgotPassword} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.linkSmall}>Lupa kata sandi?</Text>
              </Pressable>
            </View>
            <View style={styles.passwordWrap}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Masukkan kata sandi"
                placeholderTextColor={theme.color.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                textContentType="password"
                autoComplete="password"
                style={styles.passwordInput}
                editable={!busy}
                accessibilityLabel="Kata sandi"
                onSubmitEditing={() => void submit()}
                returnKeyType="go"
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                style={styles.showToggle}
              >
                <Text style={styles.showToggleText}>{showPassword ? "Tutup" : "Lihat"}</Text>
              </Pressable>
            </View>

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
              style={({ pressed }) => [styles.buttonWrap, pressed && styles.buttonPressed, busy && styles.buttonDisabled]}
            >
              <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Masuk</Text>}
              </LinearGradient>
            </Pressable>

            <Text style={styles.note}>
              Sesi diverifikasi oleh server V9. Perangkat ini hanya menyimpan token sesi secara aman.
            </Text>
          </View>

          <View style={styles.footer}>
            <View style={styles.footerLine} />
            <Text style={styles.footerText}>Satu identitas · Satu ekosistem · Banyak ruang kerja</Text>
            <View style={styles.registerRow}>
              <Text style={styles.registerPrompt}>Belum memiliki akun?</Text>
              <Pressable onPress={() => router.push("/register")} accessibilityRole="button">
                <Text style={styles.registerLink}>Daftar sekarang</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28, justifyContent: "space-between" },
  top: { paddingTop: 8 },
  wordmark: { width: 240, height: 82, alignSelf: "flex-start" },
  hero: { marginTop: 28, marginBottom: 28 },
  eyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 2 },
  title: { color: theme.color.ink, fontSize: 34, lineHeight: 40, fontWeight: "800", letterSpacing: -1.2, marginTop: 12 },
  subtitle: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 23, marginTop: 12, maxWidth: 320 },
  form: {
    backgroundColor: theme.color.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.color.border,
    padding: 20,
    shadowColor: "#10231C",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2
  },
  label: { color: theme.color.ink, fontSize: 12, fontWeight: "700", marginBottom: 8 },
  passwordRow: { marginTop: 18, marginBottom: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  linkSmall: { color: theme.color.primary, fontSize: 11, fontWeight: "700" },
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
  passwordWrap: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 14,
    backgroundColor: theme.color.canvas,
    flexDirection: "row",
    alignItems: "center"
  },
  passwordInput: { flex: 1, minHeight: 52, color: theme.color.ink, paddingHorizontal: 15, fontSize: 15 },
  showToggle: { paddingHorizontal: 14, paddingVertical: 10 },
  showToggleText: { color: theme.color.primary, fontSize: 12, fontWeight: "700" },
  errorBox: { backgroundColor: "#FDECEA", padding: 12, borderRadius: 12, marginTop: 16, borderWidth: 1, borderColor: "#F3D4D1" },
  errorText: { color: theme.color.danger, fontSize: 12, lineHeight: 18 },
  buttonWrap: { marginTop: 22, borderRadius: 16, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  button: { minHeight: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  buttonPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 15, letterSpacing: 0.2 },
  note: { color: theme.color.muted, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 16 },
  footer: { alignItems: "center", marginTop: 36 },
  footerLine: { width: 42, height: 3, borderRadius: 4, backgroundColor: theme.color.gold, marginBottom: 12 },
  footerText: { color: theme.color.muted, fontSize: 10, letterSpacing: 0.2, textAlign: "center" },
  registerRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16 },
  registerPrompt: { color: theme.color.muted, fontSize: 12 },
  registerLink: { color: theme.color.primary, fontSize: 12, fontWeight: "800" }
});
