import { useCallback, useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Card, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type Preferences = {
  izinPermintaanPesan: "semua" | "diikuti" | "tidak_ada";
  izinPengikut: "semua" | "tidak_ada";
  tampilkanStatusOnline: boolean; tampilkanTerakhirDilihat: boolean; tandaBaca: boolean; indikatorMengetik: boolean;
  notifikasiPesan: boolean; notifikasiGrup: boolean; notifikasiPermintaan: boolean; pratinjauPesan: boolean;
  suaraNotifikasi: boolean; emailRingkasan: boolean;
};
type Payload = { ok: true; preferensi: Preferences };

export default function NotificationPreferencesScreen() {
  const { status, refresh } = useAuth();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await mobileApi<Payload>("/api/pesan/preferensi");
      setPreferences(result.preferensi);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Preferensi belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);
  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    if (!preferences || saving) return;
    const previous = preferences;
    setPreferences({ ...preferences, [key]: value }); setSaving(String(key)); setError(""); setMessage("");
    try {
      const result = await mobileApi<Payload>("/api/pesan/preferensi", { method: "PUT", body: JSON.stringify({ [key]: value }) });
      setPreferences(result.preferensi); setMessage("Preferensi disimpan.");
    } catch (cause) {
      setPreferences(previous); setError(cause instanceof Error ? cause.message : "Preferensi belum tersimpan.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setSaving(null); }
  }

  return <Screen refreshing={loading && !!preferences} onRefresh={() => void load()}>
    <PageHeader eyebrow="PREFERENSI AKUN" title="Notifikasi & privasi" subtitle="Pengaturan disimpan ke preferensi pesan akun Anda." onBack={() => router.back()} />
    {loading && !preferences ? <LoadingState label="Memuat preferensi..." /> : preferences ? <>
      <SectionHeader title="Notifikasi pesan" subtitle="Mengatur pembaruan percakapan di kanal yang tersedia." />
      <Card style={styles.card}>
        <ToggleRow title="Pesan pribadi" body="Pemberitahuan percakapan satu lawan satu." value={preferences.notifikasiPesan} disabled={saving !== null} onChange={(value) => void update("notifikasiPesan", value)} />
        <ToggleRow title="Pesan grup" body="Pemberitahuan percakapan grup dan komunitas." value={preferences.notifikasiGrup} disabled={saving !== null} onChange={(value) => void update("notifikasiGrup", value)} />
        <ToggleRow title="Permintaan pesan" body="Pemberitahuan saat ada permintaan percakapan baru." value={preferences.notifikasiPermintaan} disabled={saving !== null} onChange={(value) => void update("notifikasiPermintaan", value)} />
        <ToggleRow title="Pratinjau pesan" body="Tampilkan cuplikan pesan pada ringkasan notifikasi." value={preferences.pratinjauPesan} disabled={saving !== null} onChange={(value) => void update("pratinjauPesan", value)} />
        <ToggleRow title="Suara notifikasi" body="Preferensi suara untuk notifikasi pesan." value={preferences.suaraNotifikasi} disabled={saving !== null} onChange={(value) => void update("suaraNotifikasi", value)} />
        <ToggleRow title="Ringkasan email" body="Izinkan ringkasan berkala melalui email (jika kanal tersedia)." value={preferences.emailRingkasan} disabled={saving !== null} onChange={(value) => void update("emailRingkasan", value)} last />
      </Card>

      <SectionHeader title="Privasi aktivitas" subtitle="Kontrol informasi aktivitas yang dibagikan dalam pesan." />
      <Card style={styles.card}>
        <ToggleRow title="Status online" body="Izinkan anggota melihat saat Anda online." value={preferences.tampilkanStatusOnline} disabled={saving !== null} onChange={(value) => void update("tampilkanStatusOnline", value)} />
        <ToggleRow title="Terakhir dilihat" body="Bagikan waktu aktivitas terakhir Anda." value={preferences.tampilkanTerakhirDilihat} disabled={saving !== null} onChange={(value) => void update("tampilkanTerakhirDilihat", value)} />
        <ToggleRow title="Tanda baca" body="Tampilkan status pesan telah dibaca." value={preferences.tandaBaca} disabled={saving !== null} onChange={(value) => void update("tandaBaca", value)} />
        <ToggleRow title="Indikator mengetik" body="Tampilkan saat Anda sedang mengetik." value={preferences.indikatorMengetik} disabled={saving !== null} onChange={(value) => void update("indikatorMengetik", value)} last />
      </Card>

      <SectionHeader title="Siapa yang dapat menghubungi" subtitle="Atur batas penerimaan permintaan pesan." />
      <Card style={styles.card}>
        <ChoiceRow title="Permintaan pesan dari" selected={preferences.izinPermintaanPesan} options={[{ key: "semua", label: "Semua" }, { key: "diikuti", label: "Yang saya ikuti" }, { key: "tidak_ada", label: "Tidak ada" }]} disabled={saving !== null} onSelect={(value) => void update("izinPermintaanPesan", value as Preferences["izinPermintaanPesan"])} />
        <ChoiceRow title="Pengikut dapat menghubungi" selected={preferences.izinPengikut} options={[{ key: "semua", label: "Ya" }, { key: "tidak_ada", label: "Tidak" }]} disabled={saving !== null} onSelect={(value) => void update("izinPengikut", value as Preferences["izinPengikut"])} last />
      </Card>
      {!!saving ? <Text style={styles.saving}>Menyimpan perubahan...</Text> : null}
      {!!message ? <Text accessibilityRole="status" style={styles.success}>{message}</Text> : null}
    </> : null}
    {!!error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}
    <Text style={styles.note}>Pengaturan perangkat dan izin sistem operasi tetap berlaku terpisah. Mematikan kanal pesan di sini tidak menghapus pesan atau menutup percakapan.</Text>
  </Screen>;
}

function ToggleRow({ title, body, value, disabled, onChange, last = false }: { title: string; body: string; value: boolean; disabled: boolean; onChange: (value: boolean) => void; last?: boolean }) {
  return <View style={[styles.toggleRow, last && styles.lastRow]}>
    <View style={styles.copy}><Text style={styles.title}>{title}</Text><Text style={styles.body}>{body}</Text></View>
    <Switch value={value} disabled={disabled} onValueChange={onChange} trackColor={{ false: "#D9E1DD", true: "#8CC7AE" }} thumbColor={value ? theme.color.forest : "#F8FAF9"} />
  </View>;
}
function ChoiceRow({ title, selected, options, disabled, onSelect, last = false }: { title: string; selected: string; options: Array<{ key: string; label: string }>; disabled: boolean; onSelect: (value: string) => void; last?: boolean }) {
  return <View style={[styles.choiceRow, last && styles.lastRow]}>
    <Text style={styles.title}>{title}</Text><View style={styles.options}>{options.map((option) => <Pressable key={option.key} disabled={disabled} onPress={() => onSelect(option.key)} style={[styles.option, selected === option.key && styles.optionActive, disabled && styles.disabled]}><Text style={[styles.optionText, selected === option.key && styles.optionTextActive]}>{option.label}</Text></Pressable>)}</View>
  </View>;
}

const styles = StyleSheet.create({
  card: { paddingVertical: 2, paddingHorizontal: 14 }, toggleRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  lastRow: { borderBottomWidth: 0 }, copy: { flex: 1 }, title: { color: theme.color.ink, fontSize: 12, fontWeight: "800" }, body: { color: theme.color.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  choiceRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.color.border }, options: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9 },
  option: { minHeight: 32, justifyContent: "center", paddingHorizontal: 10, borderWidth: 1, borderColor: theme.color.border, borderRadius: 999 }, optionActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest }, optionText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "700" }, optionTextActive: { color: "#fff" }, disabled: { opacity: 0.55 },
  saving: { color: theme.color.muted, fontSize: 10, textAlign: "center", marginTop: 10 }, success: { color: theme.color.forest, fontSize: 11, textAlign: "center", marginTop: 8 },
  note: { color: theme.color.muted, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 14 },
});
