import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { mobileApi, MobileApiError } from "@/api";
import { theme } from "@/theme";
import { Avatar, BadgePill, Card, ErrorNotice, InfoBanner, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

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

function statusTone(status: string | null | undefined): "success" | "warning" | "danger" | "neutral" {
  if (status === "active") return "success";
  if (status === "pending") return "warning";
  if (status === "suspended" || status === "left") return "danger";
  return "neutral";
}

export default function ProfileScreen() {
  const { status, refresh } = useAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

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
  const name = member?.preferredName ?? data?.profile.name ?? "Nama belum tersedia";
  const label = member?.membershipStatus ? (membershipLabel[member.membershipStatus] ?? member.membershipStatus) : "Belum terdaftar sebagai anggota";

  return (
    <Screen refreshing={loading && !!data} onRefresh={() => void load()}>
      <PageHeader
        eyebrow="IDENTITAS"
        title="Profil"
        subtitle="Informasi identitas dan status keanggotaan Anda. Halaman ini hanya untuk melihat data."
        onBack={() => router.back()}
      />

      {loading && !data ? (
        <LoadingState label="Memuat profil..." />
      ) : (
        <>
          <Card style={styles.identityCard}>
            <Avatar label={name} size={72} />
            <Text style={styles.name}>{name}</Text>
            {!!member?.legalName && member.legalName !== member.preferredName ? (
              <Text style={styles.legalName}>{member.legalName}</Text>
            ) : null}
            <Text style={styles.role}>{data?.profile.role ?? "Pengguna"}</Text>
            <View style={styles.badgeRow}>
              <BadgePill label={label} tone={statusTone(member?.membershipStatus)} />
            </View>
          </Card>

          <SectionHeader title="Kartu anggota digital" subtitle="Ringkasan identitas keanggotaan yang tercatat." />
          <Card tone="forest" style={styles.memberCard}>
            <View style={styles.memberCardTop}>
              <View>
                <Text style={styles.cardOrg}>SRIKANDI BUANA</Text>
                <Text style={styles.cardTitle}>Kartu Anggota</Text>
              </View>
              <BadgePill label={label} tone={statusTone(member?.membershipStatus)} />
            </View>
            <Text style={styles.cardName}>{member?.preferredName ?? data?.profile.name ?? "—"}</Text>
            <Text style={styles.cardNumber}>
              {member?.memberNumber ? `No. Anggota: ${member.memberNumber}` : "Nomor anggota belum diterbitkan"}
            </Text>
            {member?.memberNumber ? (
              <Pressable
                style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                onPress={async () => {
                  await Clipboard.setStringAsync(member.memberNumber ?? "");
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Text style={styles.copyBtnText}>{copied ? "Nomor disalin" : "Salin nomor anggota"}</Text>
              </Pressable>
            ) : null}
            <View style={styles.cardDivider} />
            <View style={styles.cardMetaRow}>
              <View style={styles.cardMetaItem}>
                <Text style={styles.cardMetaLabel}>Status</Text>
                <Text style={styles.cardMetaValue}>{label}</Text>
              </View>
              <View style={styles.cardMetaItem}>
                <Text style={styles.cardMetaLabel}>Bergabung</Text>
                <Text style={styles.cardMetaValue}>{member?.joinedOn ?? "—"}</Text>
              </View>
            </View>
          </Card>

          <SectionHeader title="Data anggota" />
          <Card style={styles.details}>
            <Detail label="Nama legal" value={member?.legalName ?? "Belum tersedia"} />
            <Detail label="Nama panggilan" value={member?.preferredName ?? "Belum diisi"} />
            <Detail label="Peran aktif" value={data?.profile.role ?? "Belum tersedia"} />
            <Detail label="ID anggota (sistem)" value={data?.profile.memberId ?? "—"} />
            <Detail label="Wilayah/desa" value={member?.village ?? "Belum tercatat"} />
            <Detail label="Tanggal bergabung" value={member?.joinedOn ?? "Belum tercatat"} last />
          </Card>

          <View style={styles.noteWrap}>
            <InfoBanner
              tone="neutral"
              title="Profil bersifat lihat-saja"
              body="Perubahan data pribadi dan informasi kontak dilakukan melalui Pengaturan. Halaman ini menampilkan data yang sudah tercatat di sistem."
            />
          </View>

          <Pressable style={({ pressed }) => [styles.settingsLink, pressed && styles.pressed]} onPress={() => router.push("/settings")} accessibilityRole="button">
            <Text style={styles.settingsLinkText}>Buka Pengaturan</Text>
          </Pressable>
        </>
      )}

      {data?.availability.member === false ? (
        <View style={styles.noteWrap}>
          <InfoBanner tone="warning" title="Data keanggotaan terbatas" body="Sebagian data keanggotaan belum dapat dimuat saat ini." />
        </View>
      ) : null}

      {!!error && <ErrorNotice message={error} onRetry={() => void load()} />}
    </Screen>
  );
}

function Detail({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.detail, last && styles.detailLast]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  identityCard: { alignItems: "center", paddingVertical: 24, paddingHorizontal: 18 },
  name: { color: theme.color.ink, fontSize: 20, fontWeight: "800", marginTop: 14, textAlign: "center" },
  legalName: { color: theme.color.muted, fontSize: 11, marginTop: 4, textAlign: "center" },
  role: { color: theme.color.primary, fontSize: 12, fontWeight: "700", marginTop: 8 },
  badgeRow: { marginTop: 12 },
  memberCard: { padding: 20 },
  memberCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  cardOrg: { color: "#E8C46B", fontSize: 9, fontWeight: "800", letterSpacing: 1.6 },
  cardTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", marginTop: 6 },
  cardName: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 24 },
  cardNumber: { color: "#D8E9E2", fontSize: 12, marginTop: 6 },
  copyBtn: { alignSelf: "flex-start", marginTop: 12, backgroundColor: "#FFFFFF1A", borderWidth: 1, borderColor: "#FFFFFF33", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  copyBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  cardDivider: { height: 1, backgroundColor: "#FFFFFF22", marginTop: 18, marginBottom: 14 },
  cardMetaRow: { flexDirection: "row", gap: 16 },
  cardMetaItem: { flex: 1 },
  cardMetaLabel: { color: "#BFD7CC", fontSize: 10, marginBottom: 4 },
  cardMetaValue: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  details: { paddingHorizontal: 16, paddingVertical: 4 },
  detail: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  detailLast: { borderBottomWidth: 0 },
  detailLabel: { color: theme.color.muted, fontSize: 10, marginBottom: 5 },
  detailValue: { color: theme.color.ink, fontSize: 13, fontWeight: "700", lineHeight: 19 },
  noteWrap: { marginTop: 16 },
  settingsLink: { marginTop: 14, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: theme.color.borderStrong, backgroundColor: theme.color.surface, alignItems: "center", justifyContent: "center" },
  settingsLinkText: { color: theme.color.forest, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.84 }
});
