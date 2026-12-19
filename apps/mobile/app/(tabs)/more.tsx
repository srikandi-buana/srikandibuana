import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasAnyPermission, hasPermission } from "@/api";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { Avatar, InfoBanner, PageHeader, RowLink, Screen, SectionHeader } from "@/ui";

export default function MoreScreen() {
  const { identity, status, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canSecretariat = hasAnyPermission(identity, ["secretariat:read", "secretariat:*"]);
  const canFinance = hasAnyPermission(identity, ["finance:read", "finance:*"]);
  const canField = hasAnyPermission(identity, ["field:read", "field:pertanian:read", "field:pelatihan:read", "field:usaha:read", "field:organisasi:read"]);
  const canPos = hasAnyPermission(identity, ["pos:sell", "catalog:read"]);
  const canOrg = hasAnyPermission(identity, ["organization:read", "organization:*"]);
  const showWorkspace = Boolean(identity && (identity.contexts?.length > 1 || canSecretariat || canFinance || canField || canPos || canOrg || identity.roleKey !== "member"));

  async function exit() {
    setBusy(true);
    setError("");
    try {
      await signOut();
      router.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sesi belum dapat ditutup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="PUSAT AKUN"
        title="Lainnya"
        subtitle="Akses profil, pengaturan, ruang kerja, dan bantuan."
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Buka profil"
        onPress={() => router.push("/profile")}
        style={({ pressed }) => [styles.profileCard, pressed && styles.pressed]}
      >
        <Avatar label={identity?.name ?? "S"} size={52} />
        <View style={styles.profileCopy}>
          <Text style={styles.profileName}>{identity?.name ?? "Akun Srikandi Buana"}</Text>
          <Text style={styles.profileRole}>
            {identity ? identity.role : status === "offline" ? "Profil belum dapat diperbarui" : "Memuat identitas..."}
          </Text>
          {identity?.memberId ? <Text style={styles.profileMemberId}>{identity.memberId}</Text> : null}
        </View>
        <AppIcon name="chevron" color="#D4E6DE" />
      </Pressable>

      <SectionHeader title="Akun" />
      <RowLink icon="bell" title="Notifikasi" body="Pembaruan pesan, tugas, dan informasi penting." onPress={() => router.push("/notifications")} />
      <RowLink icon="task" title="Tugas saya" body="Lihat tugas aktif, tenggat, dan riwayat penyelesaian." onPress={() => router.push("/tasks")} />
      <RowLink icon="profile" title="Profil & kartu anggota" body="Lihat identitas dan status keanggotaan Anda." onPress={() => router.push("/profile")} />
      {hasPermission(identity, "member:self") ? <RowLink icon="task" title="Kontribusi saya" body="Lihat alokasi kontribusi yang sudah diposting ke keanggotaan Anda." onPress={() => router.push("/contributions")} /> : null}
      <RowLink icon="agenda" title="Absensi GPS" body="Check-in kehadiran dengan lokasi perangkat apa adanya." onPress={() => router.push("/checkin")} />
      <RowLink icon="directory" title="Materi belajar" body="Tutorial dan video pembelajaran yang dipublikasikan." onPress={() => router.push("/materials")} />
      {hasPermission(identity, "membership:activate") ? (
        <>
          <SectionHeader title="Super Admin" />
          <RowLink icon="profile" title="Manajemen pengguna" body="Cari akun, ubah status dengan alasan, dan lihat ringkasan." onPress={() => router.push("/admin-users")} />
          <RowLink icon="doc" title="Log audit" body="Jejak perubahan penting yang tercatat sistem." onPress={() => router.push("/admin-audit")} />
        </>
      ) : null}
      <RowLink icon="settings" title="Pengaturan" body="Sesi perangkat, privasi, dan preferensi akun." onPress={() => router.push("/settings")} />

      {showWorkspace ? (
        <>
          <SectionHeader title="Ruang kerja organisasi" subtitle="Modul tampil sesuai penugasan dan izin server." />
          <RowLink icon="workspace" title="Ruang kerja saya" body="Lihat konteks aktif dan modul yang tersedia." onPress={() => router.push("/workspace")} />
          {canSecretariat ? <RowLink icon="doc" title="Sekretariat" body="Register, draf dokumen, revisi, dan tugas sekretariat." onPress={() => router.push("/secretariat" as never)} /> : null}
          {canFinance ? <RowLink icon="task" title="Keuangan" body="Tugas dan pencatatan keuangan sesuai kewenangan." onPress={() => router.push("/tasks?field=keuangan" as never)} /> : null}
          {canField ? <RowLink icon="org" title="Bidang" body="Program, kegiatan, dan tugas bidang Anda." onPress={() => router.push("/tasks")} /> : null}
          {canPos ? <RowLink icon="agenda" title="POS & usaha" body="Katalog dan layanan usaha yang diizinkan." onPress={() => router.push("/products")} /> : null}
        </>
      ) : null}

      <SectionHeader title="Bantuan" />
      <RowLink icon="help" title="Pusat bantuan" body="Panduan penggunaan dan informasi kontak." onPress={() => router.push("/help")} />

      {!!error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        disabled={busy}
        accessibilityRole="button"
        onPress={() => void exit()}
        style={({ pressed }) => [styles.signOut, pressed && styles.pressed, busy && styles.disabled]}
      >
        <Text style={styles.signOutText}>{busy ? "Menutup sesi..." : "Keluar dari akun"}</Text>
      </Pressable>

      <InfoBanner
        tone="neutral"
        title="Akses berbasis kewenangan"
        body="Menu organisasi yang tampil mengikuti identitas, penugasan, dan izin yang divalidasi server. Menyembunyikan menu bukan satu-satunya kontrol keamanan."
      />
      <View style={styles.footerSpace} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.forestDeep,
    borderRadius: 20,
    padding: 16,
    marginBottom: 6,
    shadowColor: "#10231C",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3
  },
  profileCopy: { flex: 1, marginLeft: 14, marginRight: 8 },
  profileName: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  profileRole: { color: "#D8E9E2", fontSize: 11, lineHeight: 16, marginTop: 4 },
  profileMemberId: { color: "#E8C46B", fontSize: 10, fontWeight: "700", marginTop: 5 },
  pressed: { opacity: 0.86 },
  disabled: { opacity: 0.55 },
  error: { color: theme.color.danger, fontSize: 12, marginTop: 10, marginBottom: 4 },
  signOut: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9C9C5",
    backgroundColor: "#FFF6F5",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
    marginBottom: 14
  },
  signOutText: { color: theme.color.danger, fontSize: 13, fontWeight: "800" },
  footerSpace: { height: 8 }
});
