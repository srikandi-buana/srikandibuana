import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/auth-context";
import { hasAnyPermission } from "@/api";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { BadgePill, Card, InfoBanner, PageHeader, Screen, SectionHeader } from "@/ui";

type ModuleItem = {
  key: string;
  icon: "doc" | "task" | "org" | "agenda" | "workspace" | "shield" | "profile";
  title: string;
  body: string;
  permission: string[];
  status: "Tersedia" | "Fondasi";
  href: string;
  actionLabel: string;
};

const MODULES: ModuleItem[] = [
  {
    key: "secretariat",
    icon: "doc",
    title: "Sekretariat",
    body: "Register dokumen dan surat masuk/keluar, daftarkan dan edit draf, unggah revisi, susun draf template surat keluar, serta catat tindak lanjut surat dasar sesuai izin. Pengesahan/pengiriman otomatis dan alur rapat belum tersedia di mobile.",
    permission: ["secretariat:read", "secretariat:*"],
    status: "Fondasi",
    href: "/secretariat",
    actionLabel: "Buka register"
  },
  {
    key: "finance",
    icon: "task",
    title: "Keuangan",
    body: "Pencatatan dan pelaporan keuangan. Tugas keuangan yang ditugaskan ke akun Anda tersedia di mobile.",
    permission: ["finance:read", "finance:*"],
    status: "Fondasi",
    href: "/tasks?field=keuangan",
    actionLabel: "Lihat tugas"
  },
  {
    key: "field",
    icon: "org",
    title: "Bidang & program",
    body: "Rencana kerja, kegiatan, tugas, dan laporan bidang sesuai penugasan Anda.",
    permission: ["field:read", "field:pertanian:read", "field:pelatihan:read", "field:usaha:read", "field:organisasi:read"],
    status: "Fondasi",
    href: "/tasks",
    actionLabel: "Lihat tugas"
  },
  {
    key: "pos",
    icon: "agenda",
    title: "POS & usaha",
    body: "Katalog dan layanan usaha. Transaksi POS operasional menyusul setelah endpoint mobile tersedia.",
    permission: ["pos:sell", "catalog:read"],
    status: "Fondasi",
    href: "/products",
    actionLabel: "Buka katalog"
  },
  {
    key: "org",
    icon: "workspace",
    title: "Pengelolaan organisasi",
    body: "Penugasan, keanggotaan, dan koordinasi operasional. Direktori anggota tersedia di mobile.",
    permission: ["organization:read", "organization:*", "approval:read"],
    status: "Fondasi",
    href: "/directory",
    actionLabel: "Buka direktori"
  },
  {
    key: "approvals",
    icon: "task",
    title: "Antrean persetujuan",
    body: "Tinjau dan putuskan jurnal, pengajuan keanggotaan, dan rencana bidang sesuai izin akun.",
    permission: ["approval:read", "finance:journal:approve", "field:organisasi:review", "organization:team:approve"],
    status: "Tersedia",
    href: "/approvals",
    actionLabel: "Tinjau antrean"
  },
  {
    key: "system",
    icon: "shield",
    title: "Konsol sistem",
    body: "Konfigurasi teknis dan administrasi sistem. Pengaturan akun dan sesi tersedia di mobile.",
    permission: ["*"],
    status: "Fondasi",
    href: "/settings",
    actionLabel: "Buka pengaturan"
  }
];

export default function WorkspaceScreen() {
  const { identity, status, switchContext } = useAuth();
  const [switching, setSwitching] = useState("");
  const [error, setError] = useState("");

  if (status === "signed-out") return <Redirect href="/login" />;

  const contexts = identity?.contexts ?? [];
  const visibleModules = MODULES.filter((m) => hasAnyPermission(identity, m.permission));

  async function select(assignmentId: string) {
    setSwitching(assignmentId);
    setError("");
    try {
      await switchContext(assignmentId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ruang kerja belum dapat diaktifkan.");
    } finally {
      setSwitching("");
    }
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="RUANG KERJA"
        title="Ruang kerja saya"
        subtitle="Akses modul operasional sesuai penugasan dan izin yang divalidasi server."
        onBack={() => router.back()}
      />

      <Card tone="forest" style={styles.current}>
        <Text style={styles.currentLabel}>KONTEKS AKTIF</Text>
        <Text style={styles.currentName}>{identity?.role ?? "Identitas belum dimuat"}</Text>
        <Text style={styles.currentScope}>{identity?.scope ?? "Periksa koneksi dan sesi akun."}</Text>
        {identity?.field ? <Text style={styles.currentField}>Bidang: {identity.field}</Text> : null}
      </Card>

      <SectionHeader title="Modul tersedia" subtitle="Modul tampil berdasarkan permission akun aktif." />
      {visibleModules.length > 0 ? (
        <View style={styles.moduleList}>
          {visibleModules.map((module) => (
            <Pressable
              key={module.key}
              accessibilityRole="button"
              accessibilityLabel={`${module.actionLabel} ${module.title}`}
              onPress={() => router.push(module.href as never)}
              style={({ pressed }) => [styles.moduleCard, pressed && styles.pressed]}
            >
              <IconBadge name={module.icon} />
              <View style={styles.moduleCopy}>
                <View style={styles.moduleTitleRow}>
                  <Text style={styles.moduleTitle}>{module.title}</Text>
                  <BadgePill label={module.status} tone={module.status === "Tersedia" ? "success" : "warning"} />
                </View>
                <Text style={styles.moduleBody}>{module.body}</Text>
                <View style={styles.moduleActionRow}>
                  <Text style={styles.moduleAction}>{module.actionLabel}</Text>
                  <AppIcon name="chevron" color={theme.color.primary} size={16} />
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Belum ada modul operasional khusus</Text>
          <Text style={styles.emptyBody}>
            Akun ini dapat menggunakan layanan umum seperti Beranda, Komunitas, Aktivitas, dan Profil. Modul organisasi akan muncul saat ada penugasan yang sesuai.
          </Text>
        </Card>
      )}

      <SectionHeader title="Penugasan & konteks" subtitle="Pindah konteks hanya ke penugasan yang dimiliki akun." />
      {contexts.length ? contexts.map((context) => {
        const active = context.assignmentId === identity?.assignmentId;
        return (
          <Pressable
            key={context.assignmentId}
            disabled={!!switching || active}
            onPress={() => void select(context.assignmentId)}
            accessibilityRole="button"
            accessibilityLabel={"Aktifkan konteks " + context.role}
            style={({ pressed }) => [styles.contextCard, active && styles.contextActive, pressed && styles.pressed]}
          >
            <View style={styles.contextCopy}>
              <Text style={[styles.contextRole, active && styles.activeText]}>{context.role}</Text>
              <Text style={[styles.contextScope, active && styles.activeSub]}>{context.scope}{context.field ? " · " + context.field : ""}</Text>
              <Text style={[styles.contextHome, active && styles.activeSub]}>{context.home}</Text>
            </View>
            {switching === context.assignmentId
              ? <ActivityIndicator color={theme.color.forest} />
              : <View style={[styles.contextStatusWrap, active && styles.contextStatusActive]}><Text style={[styles.contextStatus, active && styles.activeText]}>{active ? "Aktif" : "Pilih"}</Text></View>}
          </Pressable>
        );
      }) : (
        <Card>
          <Text style={styles.emptyBody}>Tidak ada penugasan aktif lain yang tersedia untuk akun ini.</Text>
        </Card>
      )}

      {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}

      <View style={styles.noteWrap}>
        <InfoBanner
          tone="neutral"
          title="Catatan fase ini"
          body="Ruang kerja menampilkan modul sesuai izin. Sekretariat mendukung register dokumen, pendaftaran draf, unggah revisi, finalisasi draf berkas-lengkap, arsip, register surat dengan status tindak lanjut dasar, dan penyusunan draf template surat keluar; semua perubahan dicatat server. Pengesahan/pengiriman otomatis dan alur rapat belum tersedia di mobile. Modul lain tetap dibatasi pada alur yang benar-benar terhubung ke server."
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  current: { padding: 20 },
  currentLabel: { color: "#E8C46B", fontSize: 9, letterSpacing: 1.5, fontWeight: "800" },
  currentName: { color: "#FFFFFF", fontSize: 20, fontWeight: "800", marginTop: 8 },
  currentScope: { color: "#D8E9E2", fontSize: 12, marginTop: 5, lineHeight: 18 },
  currentField: { color: "#D8E9E2", fontSize: 11, marginTop: 8 },
  moduleList: { gap: 10 },
  moduleCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 16,
    padding: 14
  },
  moduleCopy: { flex: 1, marginLeft: 12 },
  moduleTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  moduleTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", flex: 1 },
  moduleBody: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  moduleActionRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10 },
  moduleAction: { color: theme.color.primary, fontSize: 11, fontWeight: "800" },
  emptyCard: { padding: 18 },
  emptyTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800", marginBottom: 6 },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17 },
  contextCard: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    padding: 14,
    marginBottom: 10
  },
  contextActive: { borderColor: theme.color.forest, backgroundColor: theme.color.primarySoft },
  contextCopy: { flex: 1, paddingRight: 10 },
  contextRole: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  contextScope: { color: theme.color.inkSoft, fontSize: 11, marginTop: 5, lineHeight: 16 },
  contextHome: { color: theme.color.muted, fontSize: 10, marginTop: 4 },
  contextStatusWrap: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: theme.color.surfaceSoft },
  contextStatusActive: { backgroundColor: "#D6EAE2" },
  contextStatus: { color: theme.color.primary, fontSize: 10, fontWeight: "800" },
  activeText: { color: theme.color.forest },
  activeSub: { color: theme.color.forestDeep },
  pressed: { opacity: 0.84 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: 13, padding: 13, marginTop: 10 },
  errorText: { color: theme.color.ink, fontSize: 11, lineHeight: 16 },
  noteWrap: { marginTop: 18 }
});
