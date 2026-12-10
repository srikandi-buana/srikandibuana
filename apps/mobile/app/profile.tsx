import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";

type ProfilePayload = {
  ok: true;
  profile: { name: string; memberId: string; role: string; roleKey: string };
  member: {
    personId: string; legalName: string; preferredName: string | null; memberNumber: string | null;
    village: string | null; membershipId: string | null; membershipStatus: string | null; joinedOn: string | null;
  } | null;
  availability: { member: boolean };
};

const membershipLabel: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Tidak aktif",
  left: "Tidak lagi terdaftar",
  suspended: "Ditangguhkan"
};

export default function ProfileScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setData(await mobileApi<ProfilePayload>("/api/mobile/home")); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  const member = data?.member;
  const label = member?.membershipStatus ? (membershipLabel[member.membershipStatus] ?? member.membershipStatus) : "Belum terdaftar sebagai anggota";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>IDENTITAS ORGANISASI</Text>
        <Text style={styles.title}>Profil</Text>
        <Text style={styles.subtitle}>Informasi identitas dan status keanggotaan yang tercatat di Srikandi Buana.</Text>

        {loading && !data ? <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View> : (
          <>
            <View style={styles.card}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(member?.preferredName ?? data?.profile.name ?? "S").slice(0,1).toUpperCase()}</Text></View>
              <Text style={styles.name}>{member?.preferredName ?? data?.profile.name ?? "Nama belum tersedia"}</Text>
              {!!member?.legalName && member.legalName !== member.preferredName && <Text style={styles.legalName}>{member.legalName}</Text>}
              <Text style={styles.role}>{data?.profile.role ?? "Pengguna"}</Text>
            </View>

            <View style={styles.statusCard}>
              <Text style={styles.statusLabel}>STATUS KEANGGOTAAN</Text>
              <Text style={styles.statusValue}>{label}</Text>
              {member?.memberNumber ? <Text style={styles.memberNo}>Nomor anggota: {member.memberNumber}</Text> : <Text style={styles.memberNo}>Belum ada nomor anggota yang diterbitkan.</Text>}
            </View>

            <Text style={styles.section}>Data anggota</Text>
            <View style={styles.details}>
              <Detail label="Nama legal" value={member?.legalName ?? "Belum tersedia"} />
              <Detail label="Nama panggilan" value={member?.preferredName ?? "Belum diisi"} />
              <Detail label="Wilayah/desa" value={member?.village ?? "Belum tercatat"} />
              <Detail label="Tanggal bergabung" value={member?.joinedOn ?? "Belum tercatat"} />
              <Detail label="ID keanggotaan" value={member?.membershipId ? "Terverifikasi" : "Belum diterbitkan"} last />
            </View>
            <Text style={styles.readonly}>{data?.availability.member === false ? "Data keanggotaan belum dapat dimuat. " : ""}Halaman profil hanya untuk melihat data. Perubahan data pribadi dilakukan melalui Pengaturan setelah alur edit profil mobile tersedia.</Text>
          </>
        )}

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Coba lagi</Text></Pressable></View>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Detail({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return <View style={[styles.detail, last && styles.detailLast]}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { padding: 22, paddingTop: 18, paddingBottom: 30 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 12, lineHeight: 19, marginTop: 8 },
  card: { alignItems: "center", backgroundColor: theme.color.surface, borderRadius: 19, borderWidth: 1, borderColor: theme.color.border, padding: 24, marginTop: 22 },
  avatar: { width: 68, height: 68, borderRadius: 24, backgroundColor: theme.color.forestDeep, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: theme.color.gold },
  avatarText: { color: "#FFFFFF", fontSize: 27, fontWeight: "900" },
  name: { color: theme.color.ink, fontSize: 16, fontWeight: "900", marginTop: 13 },
  legalName: { color: theme.color.muted, fontSize: 10, marginTop: 4 },
  role: { color: theme.color.primary, fontSize: 10, fontWeight: "800", marginTop: 7 },
  statusCard: { backgroundColor: theme.color.forestDeep, borderRadius: 17, padding: 16, marginTop: 13 },
  statusLabel: { color: "#E8C46B", fontSize: 8, fontWeight: "900", letterSpacing: 1.4 },
  statusValue: { color: "#FFFFFF", fontSize: 17, fontWeight: "900", marginTop: 7 },
  memberNo: { color: "#D8E9E2", fontSize: 10, marginTop: 5 },
  section: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 25, marginBottom: 11 },
  details: { backgroundColor: theme.color.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, paddingHorizontal: 15 },
  detail: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  detailLast: { borderBottomWidth: 0 },
  detailLabel: { color: theme.color.muted, fontSize: 9 },
  detailValue: { color: theme.color.ink, fontSize: 11, fontWeight: "700", marginTop: 5 },
  readonly: { color: theme.color.muted, fontSize: 9, lineHeight: 15, marginTop: 15 },
  loading: { padding: 35, alignItems: "center" },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 15 },
  errorText: { color: theme.color.ink, fontSize: 10 },
  retry: { color: theme.color.forest, fontSize: 10, fontWeight: "800", marginTop: 8 }
});
