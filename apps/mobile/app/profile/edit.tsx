import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Card, ErrorNotice, LoadingState, PageHeader, PrimaryButton, Screen, SectionHeader } from "@/ui";

type EditableProfile = {
  personId: string; legalName: string; preferredName: string; phone: string; village: string;
  address: string; district: string; regency: string; province: string; postalCode: string; interests: string[];
};
type InterestOption = { key: string; label: string };
type Payload = { ok: true; profile: EditableProfile; interestOptions: InterestOption[] };
type EditableField = Exclude<keyof EditableProfile, "personId" | "legalName" | "interests">;
const fields: Array<{ key: EditableField; label: string; hint: string; maxLength: number; multiline?: boolean }> = [
  { key: "preferredName", label: "Nama panggilan", hint: "Nama tampilan", maxLength: 80 },
  { key: "phone", label: "Nomor WhatsApp", hint: "Contoh: 081234567890", maxLength: 20 },
  { key: "village", label: "Desa / kelurahan", hint: "Nama desa atau kelurahan", maxLength: 120 },
  { key: "address", label: "Alamat", hint: "Alamat tempat tinggal", maxLength: 250, multiline: true },
  { key: "district", label: "Kecamatan", hint: "Nama kecamatan", maxLength: 120 },
  { key: "regency", label: "Kabupaten / kota", hint: "Nama kabupaten atau kota", maxLength: 120 },
  { key: "province", label: "Provinsi", hint: "Nama provinsi", maxLength: 120 },
  { key: "postalCode", label: "Kode pos", hint: "5–10 digit", maxLength: 10 },
];

export default function EditProfileScreen() {
  const { status, refresh } = useAuth();
  const [profile, setProfile] = useState<EditableProfile | null>(null);
  const [options, setOptions] = useState<InterestOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await mobileApi<Payload>("/api/mobile/profile");
      setProfile(result.profile); setOptions(result.interestOptions);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);
  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  function update<K extends EditableField>(key: K, value: EditableProfile[K]) {
    setProfile((current) => current ? { ...current, [key]: value } : current);
  }
  function toggleInterest(key: string) {
    setProfile((current) => current ? {
      ...current,
      interests: current.interests.includes(key) ? current.interests.filter((item) => item !== key) : [...current.interests, key],
    } : current);
  }
  async function save() {
    if (!profile || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/profile", {
        method: "PATCH",
        body: JSON.stringify({
          preferredName: profile.preferredName, phone: profile.phone, village: profile.village,
          address: profile.address, district: profile.district, regency: profile.regency,
          province: profile.province, postalCode: profile.postalCode, interests: profile.interests,
        }),
      });
      setMessage(result.pesan);
      router.replace("/profile");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil belum dapat disimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSaving(false); }
  }

  return <Screen>
    <PageHeader eyebrow="DATA PRIBADI" title="Edit profil" subtitle="Perbarui informasi pribadi yang dapat Anda kelola sendiri." onBack={() => router.back()} />
    {loading ? <LoadingState label="Memuat profil..." /> : profile ? <>
      <Card style={styles.legalCard}>
        <Text style={styles.legalLabel}>Nama legal · tidak dapat diubah dari sini</Text>
        <Text style={styles.legalValue}>{profile.legalName}</Text>
      </Card>
      <SectionHeader title="Informasi pribadi" subtitle="Data ini hanya memperbarui profil Anda sendiri." />
      <Card style={styles.formCard}>
        {fields.map((field) => <View key={field.key} style={styles.field}>
          <Text style={styles.label}>{field.label}</Text>
          <TextInput
            value={profile[field.key]}
            onChangeText={(value) => update(field.key, value)}
            maxLength={field.maxLength}
            multiline={field.multiline}
            textAlignVertical={field.multiline ? "top" : "center"}
            placeholder={field.hint}
            placeholderTextColor={theme.color.muted}
            style={[styles.input, field.multiline && styles.multiline]}
          />
        </View>)}
      </Card>
      <SectionHeader title="Minat" subtitle="Pilih minat yang ingin dicatat pada profil Anda." />
      <View style={styles.interests}>{options.map((option) => {
        const selected = profile.interests.includes(option.key);
        return <Pressable key={option.key} onPress={() => toggleInterest(option.key)} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} style={[styles.interest, selected && styles.interestActive]}>
          <Text style={[styles.interestText, selected && styles.interestTextActive]}>{selected ? "✓ " : "＋ "}{option.label}</Text>
        </Pressable>;
      })}</View>
      {!!error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
      {!!message ? <Text accessibilityRole="status" style={styles.success}>{message}</Text> : null}
      <PrimaryButton label={saving ? "Menyimpan..." : "Simpan profil"} onPress={() => void save()} disabled={saving} loading={saving} />
      <Text style={styles.privacy}>Perubahan nama legal, nomor anggota, dan status keanggotaan tetap memerlukan proses administrasi organisasi.</Text>
    </> : <ErrorNotice message={error || "Profil tidak tersedia."} onRetry={() => void load()} />}
  </Screen>;
}

const styles = StyleSheet.create({
  legalCard: { backgroundColor: "#F4F6F5" }, legalLabel: { color: theme.color.muted, fontSize: 10, fontWeight: "700" },
  legalValue: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 5 }, formCard: { gap: 13 },
  field: { gap: 6 }, label: { color: theme.color.ink, fontSize: 11, fontWeight: "800" },
  input: { minHeight: 44, borderWidth: 1, borderColor: theme.color.border, borderRadius: 11, paddingHorizontal: 11, backgroundColor: "#FBFDFC", color: theme.color.ink, fontSize: 12 },
  multiline: { minHeight: 82, paddingVertical: 10 }, interests: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  interest: { minHeight: 36, justifyContent: "center", paddingHorizontal: 11, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  interestActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest }, interestText: { color: theme.color.inkSoft, fontSize: 10, fontWeight: "700" }, interestTextActive: { color: "#fff" },
  success: { color: theme.color.forest, fontSize: 12, marginBottom: 10 }, privacy: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 12, textAlign: "center" },
});
