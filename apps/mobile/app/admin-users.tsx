import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MobileApiError, hasPermission, mobileApi, type MobileIdentity } from "@/api";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";
import { Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen, SectionHeader } from "@/ui";

type UserRow = {
  userId: string;
  email: string;
  status: "invited" | "active" | "suspended" | "disabled";
  personName: string | null;
  membershipStatus: string | null;
  roles: string[];
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  isSelf: boolean;
};

type UsersResponse = {
  ok: boolean;
  users: UserRow[];
  summary: { total: number; active: number; suspended: number; disabled: number; invited: number };
};

type StatusResponse = { ok: boolean; message: string; status: string; revokedSessions: number };

const LABEL_STATUS: Record<UserRow["status"], string> = {
  invited: "Diundang",
  active: "Aktif",
  suspended: "Ditangguhkan",
  disabled: "Dinonaktifkan",
};

const WARNA_STATUS: Record<UserRow["status"], { bg: string; fg: string }> = {
  invited: { bg: theme.color.goldSoft, fg: theme.color.gold },
  active: { bg: theme.color.primarySoft, fg: theme.color.success },
  suspended: { bg: theme.color.dangerBg, fg: theme.color.danger },
  disabled: { bg: theme.color.surfaceSoft, fg: theme.color.muted },
};

const AKSI: Array<{ status: Exclude<UserRow["status"], "invited">; label: string }> = [
  { status: "active", label: "Aktifkan" },
  { status: "suspended", label: "Tangguhkan" },
  { status: "disabled", label: "Nonaktifkan" },
];

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super User (Pendiri)",
  platform_admin: "Administrator Platform",
  organization_admin: "Administrator Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
  cashier: "Kasir POS",
  member: "Anggota",
};

/** Manajemen pengguna untuk super admin: cari akun, ubah status dengan alasan. */
export default function AdminUsersScreen() {
  const { identity } = useAuth();
  const [kata, setKata] = useState("");
  const [data, setData] = useState<UsersResponse | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [alasan, setAlasan] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesan, setPesan] = useState("");

  const bolehKelola = hasPermission(identity as MobileIdentity | null, "membership:activate");

  const muat = useCallback(async (cari: string) => {
    setMemuat(true);
    setGalat("");
    try {
      const query = cari.trim() === "" ? "" : `?q=${encodeURIComponent(cari.trim())}`;
      const hasil = await mobileApi<UsersResponse>(`/api/mobile/admin/users${query}`);
      setData(hasil);
    } catch (cause) {
      setGalat(cause instanceof MobileApiError ? cause.message : "Daftar pengguna belum dapat dimuat.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    if (bolehKelola) void muat("");
  }, [bolehKelola, muat]);

  async function ubahStatus(target: UserRow, status: (typeof AKSI)[number]["status"]) {
    const isi = alasan.trim();
    if (isi.length < 3) {
      setPesan("Alasan perubahan wajib diisi (3–500 karakter).");
      return;
    }
    setMenyimpan(true);
    setPesan("");
    try {
      const hasil = await mobileApi<StatusResponse>("/api/mobile/admin/users/status", {
        method: "POST",
        body: JSON.stringify({ userId: target.userId, status, reason: isi }),
      });
      const sesi = hasil.revokedSessions > 0 ? ` ${hasil.revokedSessions} sesi perangkat dicabut.` : "";
      setPesan(`${hasil.message}${sesi}`);
      setTerbuka(null);
      setAlasan("");
      await muat(kata);
    } catch (cause) {
      setPesan(cause instanceof MobileApiError ? cause.message : "Perubahan status belum dapat disimpan.");
    } finally {
      setMenyimpan(false);
    }
  }

  if (!bolehKelola) {
    return (
      <Screen>
        <PageHeader eyebrow="SUPER ADMIN" title="Manajemen Pengguna" />
        <ErrorNotice message="Manajemen pengguna hanya tersedia untuk akun dengan kewenangan keanggotaan." />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="SUPER ADMIN"
        title="Manajemen Pengguna"
        subtitle="Cari akun, periksa status, dan ubah status dengan alasan yang tercatat."
      />

      {data ? (
        <View style={styles.ringkasan}>
          {([
            ["Aktif", data.summary.active],
            ["Ditangguhkan", data.summary.suspended],
            ["Dinonaktifkan", data.summary.disabled],
            ["Diundang", data.summary.invited],
          ] as Array<[string, number]>).map(([label, jumlah]) => (
            <View key={label} style={styles.chip}>
              <Text style={styles.chipTeks}>{label}: {jumlah}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.cari}>
        <TextInput
          style={styles.inputCari}
          placeholder="Cari nama atau email…"
          placeholderTextColor={theme.color.muted}
          value={kata}
          onChangeText={setKata}
          onSubmitEditing={() => void muat(kata)}
          returnKeyType="search"
          autoCapitalize="none"
        />
        <Pressable accessibilityRole="button" style={styles.tombolCari} onPress={() => void muat(kata)}>
          <Text style={styles.tombolCariTeks}>Cari</Text>
        </Pressable>
      </View>

      {pesan ? <Text style={styles.pesan}>{pesan}</Text> : null}
      {galat ? <ErrorNotice message={galat} /> : null}
      {memuat && !data ? <LoadingState label="Memuat daftar pengguna…" /> : null}

      {data && data.users.length === 0 ? (
        <EmptyState title="Tidak ada akun" body="Tidak ada akun yang cocok dengan pencarian ini." />
      ) : null}

      {data?.users.map((row) => {
        const warna = WARNA_STATUS[row.status];
        const dilindungi = row.isSuperAdmin || row.isSelf;
        return (
          <Card key={row.userId}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setTerbuka(terbuka === row.userId ? null : row.userId);
                setAlasan("");
                setPesan("");
              }}
            >
              <View style={styles.baris}>
                <View style={styles.identitas}>
                  <Text style={styles.nama}>{row.personName ?? row.email}</Text>
                  <Text style={styles.email}>{row.email}</Text>
                  <Text style={styles.peran}>
                    {(row.roles.length ? row.roles.map((k) => ROLE_LABEL[k] ?? k).join(" · ") : "Tanpa peran aktif")}
                    {row.isSelf ? " · Anda" : ""}
                  </Text>
                </View>
                <View style={[styles.status, { backgroundColor: warna.bg }]}>
                  <Text style={[styles.statusTeks, { color: warna.fg }]}>{LABEL_STATUS[row.status]}</Text>
                </View>
              </View>
            </Pressable>

            {terbuka === row.userId ? (
              <View style={styles.panel}>
                {dilindungi ? (
                  <Text style={styles.lindungi}>
                    {row.isSuperAdmin
                      ? "Akun Super User (Pendiri) dilindungi — tidak dapat diubah dari aplikasi."
                      : "Anda tidak dapat mengubah status akun sendiri."}
                  </Text>
                ) : (
                  <>
                    <Text style={styles.label}>Alasan perubahan (wajib, tercatat di log audit)</Text>
                    <TextInput
                      style={styles.inputAlasan}
                      placeholder="Misalnya: melanggar tata tertib, permintaan sendiri…"
                      placeholderTextColor={theme.color.muted}
                      value={alasan}
                      onChangeText={setAlasan}
                      multiline
                      maxLength={500}
                    />
                    <View style={styles.aksi}>
                      {AKSI.map((aksi) => (
                        <Pressable
                          key={aksi.status}
                          accessibilityRole="button"
                          disabled={menyimpan || row.status === aksi.status}
                          style={[
                            styles.tombol,
                            row.status === aksi.status && styles.tombolNonaktif,
                            aksi.status === "active" && styles.tombolUtama,
                          ]}
                          onPress={() => void ubahStatus(row, aksi.status)}
                        >
                          <Text style={[styles.tombolTeks, aksi.status === "active" && styles.tombolTeksUtama]}>
                            {aksi.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </Card>
        );
      })}

      <SectionHeader title="Catatan" />
      <Text style={styles.catatan}>
        Setiap perubahan status mencatat pelaku, alasan, dan status sebelumnya ke log audit, lalu mencabut sesi
        perangkat akun yang ditangguhkan/dinonaktifkan agar perubahan berlaku seketika.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  ringkasan: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { backgroundColor: theme.color.surfaceSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipTeks: { fontSize: 12, color: theme.color.inkSoft, fontWeight: "600" },
  cari: { flexDirection: "row", gap: 8, marginBottom: 12 },
  inputCari: {
    flex: 1, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border,
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: theme.color.ink,
  },
  tombolCari: { backgroundColor: theme.color.forest, borderRadius: 12, paddingHorizontal: 16, justifyContent: "center" },
  tombolCariTeks: { color: theme.color.white, fontWeight: "700" },
  pesan: { fontSize: 13, color: theme.color.success, marginBottom: 8, fontWeight: "600" },
  baris: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  identitas: { flex: 1, gap: 2 },
  nama: { fontSize: 15, fontWeight: "700", color: theme.color.ink },
  email: { fontSize: 13, color: theme.color.inkSoft },
  peran: { fontSize: 12, color: theme.color.muted },
  status: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusTeks: { fontSize: 12, fontWeight: "700" },
  panel: { marginTop: 12, gap: 8 },
  lindungi: { fontSize: 13, color: theme.color.danger, backgroundColor: theme.color.dangerBg, borderRadius: 10, padding: 10 },
  label: { fontSize: 12, fontWeight: "600", color: theme.color.inkSoft },
  inputAlasan: {
    minHeight: 64, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border,
    borderRadius: 10, padding: 10, fontSize: 14, color: theme.color.ink, textAlignVertical: "top",
  },
  aksi: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tombol: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: theme.color.surfaceSoft },
  tombolUtama: { backgroundColor: theme.color.forest },
  tombolNonaktif: { opacity: 0.45 },
  tombolTeks: { fontSize: 13, fontWeight: "700", color: theme.color.ink },
  tombolTeksUtama: { color: theme.color.white },
  catatan: { fontSize: 12, color: theme.color.muted, lineHeight: 18 },
});
