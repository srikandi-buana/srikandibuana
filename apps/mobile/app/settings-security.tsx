import { useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import {
  aturKunciBiometrik,
  autentikasiBiometrik,
  bacaKunciBiometrik,
  infoBiometrik,
  type InfoBiometrik,
} from "@/biometrik";
import { theme } from "@/theme";
import { Card, ErrorNotice, PageHeader, PrimaryButton, Screen } from "@/ui";

type FieldName = "currentPassword" | "newPassword" | "confirmPassword";
const labels: Record<FieldName, string> = {
  currentPassword: "Kata sandi saat ini",
  newPassword: "Kata sandi baru",
  confirmPassword: "Ulangi kata sandi baru",
};

export default function SecuritySettingsScreen() {
  const { status, refresh } = useAuth();
  const [values, setValues] = useState<Record<FieldName, string>>({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [visible, setVisible] = useState<Record<FieldName, boolean>>({ currentPassword: false, newPassword: false, confirmPassword: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [bio, setBio] = useState<InfoBiometrik | null>(null);
  const [kunciBio, setKunciBio] = useState(false);
  const [bioSibuk, setBioSibuk] = useState(false);
  const [bioPesan, setBioPesan] = useState("");

  useEffect(() => {
    void (async () => {
      setKunciBio(await bacaKunciBiometrik());
      setBio(await infoBiometrik());
    })();
  }, []);

  async function ubahKunciBio() {
    if (bioSibuk) return;
    setBioSibuk(true);
    setBioPesan("");
    const target = !kunciBio;
    const hasil = await autentikasiBiometrik(target ? "Aktifkan kunci biometrik" : "Matikan kunci biometrik");
    if (!hasil.ok) {
      setBioPesan(hasil.pesan);
      setBioSibuk(false);
      return;
    }
    await aturKunciBiometrik(target);
    setKunciBio(target);
    setBioPesan(
      target
        ? `Kunci biometrik aktif. Aplikasi meminta verifikasi ${bio?.label.toLowerCase() ?? "biometrik"} saat dibuka atau kembali dari latar belakang.`
        : "Kunci biometrik dinonaktifkan.",
    );
    setBioSibuk(false);
  }

  if (status === "signed-out") return <Redirect href="/login" />;
  function update(field: FieldName, value: string) { setValues((current) => ({ ...current, [field]: value })); }
  function toggle(field: FieldName) { setVisible((current) => ({ ...current, [field]: !current[field] })); }

  async function save() {
    if (saving) return;
    setError(""); setMessage("");
    if (!values.currentPassword) { setError("Masukkan kata sandi saat ini."); return; }
    if (values.newPassword.length < 12 || values.newPassword.length > 256) {
      setError("Kata sandi baru harus berisi 12–256 karakter."); return;
    }
    if (values.newPassword !== values.confirmPassword) { setError("Konfirmasi kata sandi baru tidak sama."); return; }
    if (values.newPassword === values.currentPassword) { setError("Gunakan kata sandi baru yang berbeda dari kata sandi saat ini."); return; }
    setSaving(true);
    try {
      const result = await mobileApi<{ ok: true; pesan: string; revokedSessions: number }>("/api/mobile/account/password", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setMessage(`Kata sandi berhasil diperbarui. ${result.revokedSessions} sesi perangkat lain dicabut.`);
      setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setVisible({ currentPassword: false, newPassword: false, confirmPassword: false });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kata sandi belum dapat diperbarui.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSaving(false); }
  }

  return <Screen>
    <PageHeader eyebrow="KEAMANAN AKUN" title="Ubah kata sandi" subtitle="Perbarui kata sandi dengan verifikasi kata sandi saat ini." onBack={() => router.back()} />
    <Card style={styles.card}>
      {(["currentPassword", "newPassword", "confirmPassword"] as FieldName[]).map((field) => <View key={field} style={styles.field}>
        <Text style={styles.label}>{labels[field]}</Text>
        <View style={styles.inputWrap}>
          <TextInput
            value={values[field]}
            onChangeText={(value) => update(field, value)}
            secureTextEntry={!visible[field]}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType={field === "currentPassword" ? "password" : "newPassword"}
            autoComplete={field === "currentPassword" ? "current-password" : "new-password"}
            returnKeyType={field === "confirmPassword" ? "done" : "next"}
            onSubmitEditing={field === "confirmPassword" ? () => void save() : undefined}
            maxLength={256}
            style={styles.input}
            placeholder={labels[field]}
            placeholderTextColor={theme.color.muted}
          />
          <Pressable onPress={() => toggle(field)} accessibilityRole="button" accessibilityLabel={visible[field] ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} hitSlop={8} style={styles.visibility}>
            <Text style={styles.visibilityText}>{visible[field] ? "Sembunyikan" : "Lihat"}</Text>
          </Pressable>
        </View>
      </View>)}
      <Text style={styles.note}>Gunakan 12–256 karakter dan jangan gunakan kembali kata sandi saat ini. Pastikan perangkat lain yang tidak dikenal keluar setelah perubahan.</Text>
    </Card>
    {!!error ? <ErrorNotice message={error} /> : null}
    {!!message ? <Text accessibilityRole="status" style={styles.success}>{message}</Text> : null}
    <PrimaryButton label={saving ? "Memperbarui..." : "Perbarui kata sandi"} onPress={() => void save()} disabled={saving} loading={saving} />
    <Text style={styles.sessionNote}>Sesi perangkat ini tetap aktif. Sesi lain dicabut setelah kata sandi berhasil diubah.</Text>
    <Card style={styles.card}>
      <Text style={styles.label}>KUNCI BIOMETRIK</Text>
      <Text style={styles.note}>
        {bio
          ? bio.tersedia && bio.terdaftar
            ? `Kunci aplikasi dengan ${bio.label} saat dibuka atau kembali dari latar belakang. Kunci/PIN perangkat tetap dapat dipakai sebagai cadangan, dan kunci ini hanya berlaku di perangkat ini.`
            : bio.pesan
          : "Memeriksa ketersediaan biometrik perangkat…"}
      </Text>
      {bio && bio.tersedia && bio.terdaftar ? (
        <>
          <PrimaryButton
            label={bioSibuk ? "Memeriksa..." : kunciBio ? "Nonaktifkan kunci biometrik" : "Aktifkan kunci biometrik"}
            onPress={() => void ubahKunciBio()}
            disabled={bioSibuk}
            loading={bioSibuk}
          />
          {bioPesan ? <Text accessibilityRole="status" style={kunciBio ? styles.success : styles.note}>{bioPesan}</Text> : null}
        </>
      ) : null}
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  card: { gap: 15 }, field: { gap: 6 }, label: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  inputWrap: { minHeight: 46, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, backgroundColor: "#FBFDFC", paddingLeft: 11, paddingRight: 10 },
  input: { minHeight: 44, flex: 1, color: theme.color.ink, fontSize: 12 }, visibility: { minHeight: 36, justifyContent: "center", paddingHorizontal: 4 }, visibilityText: { color: theme.color.primary, fontSize: 9, fontWeight: "800" },
  note: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 2 },
  success: { color: theme.color.forest, backgroundColor: theme.color.primarySoft, padding: 12, borderRadius: 11, fontSize: 11, lineHeight: 17, marginTop: 12 },
  sessionNote: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 12 },
});
