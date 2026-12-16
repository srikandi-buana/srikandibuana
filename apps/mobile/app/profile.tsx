import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { API_ORIGIN, hasPermission, mobileApi, MobileApiError, readMobileToken } from "@/api";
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
type MediaPayload = { ok: true; profile: { avatarAssetId: string | null; bannerAssetId: string | null } };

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
  const { status, refresh, identity } = useAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [media, setMedia] = useState<{ avatarAssetId: string | null; bannerAssetId: string | null }>({ avatarAssetId: null, bannerAssetId: null });
  const [token, setToken] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);
  const [mediaMessage, setMediaMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [home, mediaResult, sessionToken] = await Promise.all([
        mobileApi<ProfilePayload>("/api/mobile/home"),
        mobileApi<MediaPayload>("/api/mobile/profile").catch(() => null),
        readMobileToken(),
      ]);
      setData(home);
      setMedia({ avatarAssetId: mediaResult?.profile.avatarAssetId ?? null, bannerAssetId: mediaResult?.profile.bannerAssetId ?? null });
      setToken(sessionToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil belum dapat dimuat.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setLoading(false); }
  }, [refresh]);

  useEffect(() => { void load(); }, [load]);
  if (status === "signed-out") return <Redirect href="/login" />;

  async function uploadMedia(kind: "avatar" | "banner") {
    if (uploading) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Izin foto diperlukan", "Izinkan akses ke galeri agar Anda dapat memilih gambar profil.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], allowsEditing: true, aspect: kind === "avatar" ? [1, 1] : [16, 9],
      quality: 0.86, selectionLimit: 1,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const fileName = asset.fileName || `${kind}-profil.${asset.mimeType === "image/png" ? "png" : asset.mimeType === "image/webp" ? "webp" : "jpg"}`;
    const mimeType = asset.mimeType || (fileName.toLowerCase().endsWith(".png") ? "image/png" : fileName.toLowerCase().endsWith(".webp") ? "image/webp" : "image/jpeg");
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", { uri: asset.uri, name: fileName, type: mimeType } as unknown as Blob);
    setUploading(kind); setMediaMessage(""); setError("");
    try {
      const result = await mobileApi<{ ok: true; pesan: string }>("/api/mobile/profile/media", { method: "POST", body: form });
      setMediaMessage(result.pesan);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gambar belum dapat diunggah.");
      if (cause instanceof MobileApiError && cause.status === 401) await refresh();
    } finally { setUploading(null); }
  }
  const canEditMedia = hasPermission(identity, "member:self");

  const member = data?.member;
  const name = member?.preferredName ?? data?.profile.name ?? "Nama belum tersedia";
  const label = member?.membershipStatus ? (membershipLabel[member.membershipStatus] ?? member.membershipStatus) : "Belum terdaftar sebagai anggota";

  return (
    <Screen refreshing={loading && !!data} onRefresh={() => void load()}>
      <PageHeader
        eyebrow="IDENTITAS"
        title="Profil"
        subtitle="Informasi identitas dan status keanggotaan Anda. Perbarui data pribadi yang diizinkan melalui Edit Profil."
        onBack={() => router.back()}
      />

      {loading && !data ? (
        <LoadingState label="Memuat profil..." />
      ) : (
        <>
          <Card style={styles.identityCard}>
            {media.avatarAssetId && token ? <Image source={{ uri: `${API_ORIGIN}/api/files/${media.avatarAssetId}?disposition=inline`, headers: { Authorization: `Bearer ${token}` } }} style={styles.avatarImage} /> : <Avatar label={name} size={72} />}
            <Text style={styles.name}>{name}</Text>
            {!!member?.legalName && member.legalName !== member.preferredName ? (
              <Text style={styles.legalName}>{member.legalName}</Text>
            ) : null}
            <Text style={styles.role}>{data?.profile.role ?? "Pengguna"}</Text>
            <View style={styles.badgeRow}>
              <BadgePill label={label} tone={statusTone(member?.membershipStatus)} />
            </View>
          </Card>

          {canEditMedia ? <Card style={styles.mediaCard}>
            <Text style={styles.mediaTitle}>Foto & banner profil</Text>
            {media.bannerAssetId && token ? <Image source={{ uri: `${API_ORIGIN}/api/files/${media.bannerAssetId}?disposition=inline`, headers: { Authorization: `Bearer ${token}` } }} style={styles.bannerImage} /> : <View style={styles.bannerPlaceholder}><Text style={styles.bannerPlaceholderText}>Banner profil belum dipasang</Text></View>}
            <View style={styles.mediaButtons}>
              <Pressable disabled={uploading !== null} onPress={() => void uploadMedia("avatar")} style={[styles.mediaButton, uploading === "avatar" && styles.mediaButtonDisabled]}>
                {uploading === "avatar" ? <ActivityIndicator color={theme.color.forest} size="small" /> : <Text style={styles.mediaButtonText}>{media.avatarAssetId ? "Ganti foto" : "Unggah foto"}</Text>}
              </Pressable>
              <Pressable disabled={uploading !== null} onPress={() => void uploadMedia("banner")} style={[styles.mediaButton, uploading === "banner" && styles.mediaButtonDisabled]}>
                {uploading === "banner" ? <ActivityIndicator color={theme.color.forest} size="small" /> : <Text style={styles.mediaButtonText}>{media.bannerAssetId ? "Ganti banner" : "Unggah banner"}</Text>}
              </Pressable>
            </View>
            <Text style={styles.mediaHint}>JPEG, PNG, atau WebP · maks. 3 MiB. Foto dapat dilihat anggota lain dalam organisasi.</Text>
            {!!mediaMessage && <Text style={styles.mediaSuccess}>{mediaMessage}</Text>}
          </Card> : null}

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
              title="Data legal dikelola organisasi"
              body="Nama panggilan, informasi kontak, alamat, dan minat dapat diperbarui sendiri. Nama legal, nomor anggota, dan status keanggotaan mengikuti proses administrasi organisasi."
            />
          </View>

          <Pressable style={({ pressed }) => [styles.settingsLink, pressed && styles.pressed]} onPress={() => router.push("/profile/edit")} accessibilityRole="button">
            <Text style={styles.settingsLinkText}>Edit profil pribadi</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.settingsLink, styles.cvLink, pressed && styles.pressed]} onPress={() => router.push("/profile/cv")} accessibilityRole="button">
            <Text style={styles.settingsLinkText}>Kelola Tentang & CV</Text>
          </Pressable>
          {hasPermission(identity, "member:self") ? <Pressable style={({ pressed }) => [styles.settingsLink, styles.cvLink, pressed && styles.pressed]} onPress={() => router.push("/contributions")} accessibilityRole="button">
            <Text style={styles.settingsLinkText}>Lihat kontribusi saya</Text>
          </Pressable> : null}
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
  avatarImage: { width: 72, height: 72, borderRadius: 26, backgroundColor: theme.color.primarySoft },
  mediaCard: { marginTop: 12 },
  mediaTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 10 },
  bannerImage: { width: "100%", height: 120, borderRadius: 12, backgroundColor: theme.color.primarySoft },
  bannerPlaceholder: { width: "100%", height: 82, borderRadius: 12, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  bannerPlaceholderText: { color: theme.color.muted, fontSize: 10 },
  mediaButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  mediaButton: { minHeight: 37, justifyContent: "center", alignItems: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.color.primarySoft },
  mediaButtonDisabled: { opacity: 0.6 },
  mediaButtonText: { color: theme.color.forest, fontSize: 10, fontWeight: "800" },
  mediaHint: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 9 },
  mediaSuccess: { color: theme.color.forest, fontSize: 10, marginTop: 7 },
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
  cvLink: { marginTop: 9 },
  pressed: { opacity: 0.84 }
});
