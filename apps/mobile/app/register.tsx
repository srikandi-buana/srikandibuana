import { useState } from "react";
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, setMobileContext, storeMobileToken } from "@/api";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { PageHeader } from "@/ui";

const INTERESTS = [
  { value: "komunitas", label: "Komunitas" }, { value: "kegiatan", label: "Kegiatan" },
  { value: "belajar", label: "Belajar" }, { value: "kontribusi", label: "Kontribusi" },
  { value: "relawan", label: "Relawan" }, { value: "lainnya", label: "Lainnya" }
] as const;
type RegistrationResponse = {
  ok?: boolean; token?: string; message?: string; pesan?: string;
  verificationMessage?: string; participationRef?: string | null; sessionCreated?: boolean;
};

export default function RegisterScreen() {
  const { refresh } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [interest, setInterest] = useState<(typeof INTERESTS)[number]["value"]>("komunitas");
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<RegistrationResponse | null>(null);

  async function openPolicy(path: "syarat" | "privasi") {
    const urlPath = path === "privasi" ? "/kebijakan/privasi" : "/syarat";
    try { await Linking.openURL(API_ORIGIN + urlPath); }
    catch { setError("Halaman kebijakan belum dapat dibuka. Coba akses melalui browser."); }
  }

  async function submit() {
    setError("");
    if (name.trim().length < 3) return setError("Nama lengkap minimal 3 karakter.");
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim())) return setError("Masukkan alamat email yang valid.");
    if (phone.trim() && (phone.trim().length < 8 || phone.trim().length > 20)) return setError("Nomor telepon tidak valid.");
    if (password.length < 12) return setError("Kata sandi minimal 12 karakter.");
    if (password !== confirmation) return setError("Ulangi kata sandi harus sama persis.");
    if (!accepted) return setError("Persetujuan Syarat & Ketentuan dan Kebijakan Privasi wajib disetujui.");

    setBusy(true);
    try {
      const response = await fetch(API_ORIGIN + "/api/mobile/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim(),
          interest, note: note.trim(), password, passwordConfirmation: confirmation,
          acceptTerms: accepted
        })
      }).catch(() => { throw new Error("Tidak dapat terhubung ke server. Periksa koneksi internet Anda."); });
      const payload = await response.json().catch(() => ({})) as RegistrationResponse;
      if (!response.ok || !payload.ok) throw new Error(payload.pesan ?? "Pendaftaran belum dapat diproses.");

      if (payload.token) {
        await setMobileContext(null);
        await storeMobileToken(payload.token);
        await refresh();
      }
      setResult(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pendaftaran belum dapat diproses.");
    } finally { setBusy(false); }
  }

  if (result) {
    return (
      <SafeAreaView style={styles.safe}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
        <ScrollView contentContainerStyle={styles.successContent}>
          <Image source={require("../assets/wordmark-alpha.png")} style={styles.wordmark} resizeMode="contain" />
          <View style={styles.successMark}><Text style={styles.successGlyph}>✓</Text></View>
          <Text style={styles.eyebrow}>PENDAFTARAN TERCATAT</Text>
          <Text style={styles.successTitle}>Akun Anda berhasil dibuat.</Text>
          <Text style={styles.successBody}>{result.message ?? "Pendaftaran berhasil diproses."}</Text>
          {result.participationRef ? (
            <View style={styles.reference}>
              <Text style={styles.referenceLabel}>NOMOR PENCATATAN PARTISIPASI</Text>
              <Text style={styles.referenceValue}>{result.participationRef}</Text>
            </View>
          ) : null}
          {result.verificationMessage ? (
            <View style={styles.verification}>
              <Text style={styles.verificationTitle}>Langkah verifikasi email</Text>
              <Text style={styles.verificationBody}>{result.verificationMessage}</Text>
            </View>
          ) : null}
          <Text style={styles.memberNote}>
            No ID anggota diterbitkan otomatis setelah tautan verifikasi email dikonsumsi. Pendaftaran ini belum menerbitkan No ID.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => router.replace(result.token ? "/(tabs)" : "/login")} style={styles.buttonWrap}>
            <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
              <Text style={styles.buttonText}>{result.token ? "Lanjut ke aplikasi" : "Masuk ke akun"}</Text>
            </LinearGradient>
          </Pressable>
          <Pressable onPress={() => router.replace("/login")} style={styles.secondaryButton}>
            <Text style={styles.secondaryText}>Kembali ke halaman masuk</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Image source={require("../assets/wordmark-alpha.png")} style={styles.wordmark} resizeMode="contain" />
          <PageHeader
            eyebrow="BERGABUNG DENGAN KAMI"
            title="Mulai bertumbuh bersama."
            subtitle="Buat akun untuk berpartisipasi dalam komunitas dan kegiatan Srikandi Buana."
            onBack={() => router.back()}
          />
          <View style={styles.form}>
            <Text style={styles.label}>Nama lengkap</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Nama sesuai identitas" placeholderTextColor={theme.color.muted} style={styles.input} autoCapitalize="words" textContentType="name" editable={!busy} maxLength={160} />
            <Text style={styles.label}>Email aktif</Text>
            <TextInput value={email} onChangeText={setEmail} placeholder="nama@email.com" placeholderTextColor={theme.color.muted} style={styles.input} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" editable={!busy} maxLength={254} />
            <Text style={styles.label}>Nomor telepon <Text style={styles.optional}>(opsional)</Text></Text>
            <TextInput value={phone} onChangeText={setPhone} placeholder="08xxxxxxxxxx" placeholderTextColor={theme.color.muted} style={styles.input} keyboardType="phone-pad" textContentType="telephoneNumber" editable={!busy} maxLength={20} />
            <Text style={styles.label}>Minat partisipasi</Text>
            <View style={styles.interestGrid}>
              {INTERESTS.map((item) => (
                <Pressable key={item.value} onPress={() => setInterest(item.value)} style={[styles.interestChip, interest === item.value && styles.interestChipActive]}>
                  <Text style={[styles.interestText, interest === item.value && styles.interestTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Catatan <Text style={styles.optional}>(opsional)</Text></Text>
            <TextInput value={note} onChangeText={setNote} placeholder="Ceritakan minat atau bentuk partisipasi Anda." placeholderTextColor={theme.color.muted} style={[styles.input, styles.noteInput]} multiline maxLength={1000} textAlignVertical="top" editable={!busy} />
            <View style={styles.formDivider} />
            <Text style={styles.label}>Kata sandi</Text>
            <TextInput value={password} onChangeText={setPassword} placeholder="Minimal 12 karakter" placeholderTextColor={theme.color.muted} style={styles.input} secureTextEntry textContentType="newPassword" editable={!busy} maxLength={256} />
            <Text style={styles.label}>Ulangi kata sandi</Text>
            <TextInput value={confirmation} onChangeText={setConfirmation} placeholder="Ulangi kata sandi" placeholderTextColor={theme.color.muted} style={styles.input} secureTextEntry textContentType="newPassword" editable={!busy} maxLength={256} />
            <Pressable onPress={() => setAccepted((current) => !current)} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} style={styles.consent}>
              <View style={[styles.checkbox, accepted && styles.checkboxActive]}>{accepted ? <Text style={styles.checkmark}>✓</Text> : null}</View>
              <Text style={styles.consentText}>Saya menyetujui Syarat & Ketentuan serta Kebijakan Privasi Srikandi Buana.</Text>
            </Pressable>
            <View style={styles.policyLinks}>
              <Pressable onPress={() => void openPolicy("syarat")}><Text style={styles.policyLink}>Baca Syarat & Ketentuan</Text></Pressable>
              <Pressable onPress={() => void openPolicy("privasi")}><Text style={styles.policyLink}>Kebijakan Privasi</Text></Pressable>
            </View>
            {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
            <Pressable disabled={busy} onPress={() => void submit()} style={[styles.buttonWrap, busy && styles.buttonDisabled]}>
              <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.button}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Buat akun</Text>}
              </LinearGradient>
            </Pressable>
            <Text style={styles.footnote}>Verifikasi email berlaku 48 jam dan sekali pakai. Setelah verifikasi, sistem menerbitkan keanggotaan aktif beserta No ID anggota otomatis.</Text>
          </View>
          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Sudah memiliki akun?</Text>
            <Pressable onPress={() => router.replace("/login")}><Text style={styles.loginLink}>Masuk</Text></Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas }, flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 30 },
  successContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 38, paddingBottom: 30, justifyContent: "center" },
  wordmark: { width: 220, height: 76, alignSelf: "flex-start" },
  heading: { marginTop: 30, marginBottom: 21 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 30, lineHeight: 36, fontWeight: "900", letterSpacing: -0.8, marginTop: 9 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 9 },
  form: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 22, padding: 17 },
  label: { color: theme.color.ink, fontSize: 11, fontWeight: "800", marginBottom: 7, marginTop: 13 },
  optional: { color: theme.color.muted, fontWeight: "500" },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.color.border, borderRadius: 12, backgroundColor: theme.color.canvas, color: theme.color.ink, paddingHorizontal: 13, fontSize: 13 },
  noteInput: { minHeight: 78, paddingTop: 12 },
  interestGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  interestChip: { borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.canvas, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 8 },
  interestChipActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft },
  interestText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" },
  interestTextActive: { color: theme.color.forest },
  formDivider: { height: 1, backgroundColor: theme.color.border, marginTop: 22, marginBottom: 7 },
  consent: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 18 },
  checkbox: { width: 19, height: 19, borderRadius: 5, borderWidth: 1, borderColor: theme.color.border, alignItems: "center", justifyContent: "center", marginTop: 1 },
  checkboxActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  checkmark: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  consentText: { flex: 1, color: theme.color.inkSoft, fontSize: 10, lineHeight: 16 },
  policyLinks: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 9, marginLeft: 29 },
  policyLink: { color: theme.color.primary, fontSize: 9, fontWeight: "800", textDecorationLine: "underline" },
  errorBox: { backgroundColor: "#FDECEA", borderRadius: 11, padding: 11, marginTop: 13 },
  errorText: { color: theme.color.danger, fontSize: 10, lineHeight: 15 },
  buttonWrap: { marginTop: 20, borderRadius: 16, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  button: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  buttonDisabled: { opacity: 0.6 }, buttonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  footnote: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 13 },
  loginRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 22 },
  loginText: { color: theme.color.muted, fontSize: 11 }, loginLink: { color: theme.color.primary, fontSize: 11, fontWeight: "900" },
  successMark: { width: 58, height: 58, borderRadius: 20, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center", marginTop: 38, marginBottom: 23 },
  successGlyph: { color: theme.color.forest, fontSize: 30, fontWeight: "900" },
  successTitle: { color: theme.color.ink, fontSize: 28, lineHeight: 34, fontWeight: "900", marginTop: 10 },
  successBody: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 11 },
  reference: { backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 13, padding: 14, marginTop: 18 },
  referenceLabel: { color: theme.color.muted, fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  referenceValue: { color: theme.color.ink, fontSize: 15, fontWeight: "900", marginTop: 6 },
  verification: { backgroundColor: theme.color.primarySoft, borderRadius: 13, padding: 14, marginTop: 13 },
  verificationTitle: { color: theme.color.forest, fontSize: 11, fontWeight: "900" },
  verificationBody: { color: theme.color.inkSoft, fontSize: 10, lineHeight: 16, marginTop: 6 },
  memberNote: { color: theme.color.muted, fontSize: 10, lineHeight: 16, marginTop: 17 },
  secondaryButton: { minHeight: 43, alignItems: "center", justifyContent: "center", marginTop: 8 },
  secondaryText: { color: theme.color.primary, fontSize: 10, fontWeight: "800" }
});
