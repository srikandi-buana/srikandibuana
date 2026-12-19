import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MobileApiError, hasPermission, mobileApi, type MobileIdentity } from "@/api";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";
import { Card, EmptyState, ErrorNotice, LoadingState, PageHeader, Screen } from "@/ui";

type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string | null;
  occurredAt: string;
  afterState: Record<string, unknown> | null;
};

type AuditResponse = { ok: boolean; events: AuditRow[] };

const LABEL_AKSI: Record<string, string> = {
  "user.account.status.changed": "Status akun diubah",
  "user.password.changed": "Kata sandi diubah",
  "user.sessions.revoked": "Sesi perangkat dicabut",
  "member.activated": "Keanggotaan diaktifkan",
  "member.deactivated": "Keanggotaan dinonaktifkan",
};

const LABEL_ENTITAS: Record<string, string> = {
  user_account: "Akun pengguna",
  membership: "Keanggotaan",
  person: "Orang",
};

function teksKeadaan(state: Record<string, unknown> | null): string {
  if (!state) return "";
  const bagian: string[] = [];
  if (typeof state.status === "string") bagian.push(`status ${state.status}`);
  if (typeof state.reason === "string" && state.reason) bagian.push(`alasan: ${state.reason}`);
  if (typeof state.sessions_revoked === "number" && state.sessions_revoked > 0) {
    bagian.push(`${state.sessions_revoked} sesi dicabut`);
  }
  return bagian.join(" · ");
}

/** Jejak audit organisasi untuk super admin: siapa, apa, kapan. */
export default function AdminAuditScreen() {
  const { identity } = useAuth();
  const [data, setData] = useState<AuditResponse | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  const bolehBaca = hasPermission(identity as MobileIdentity | null, "membership:activate");

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      setData(await mobileApi<AuditResponse>("/api/mobile/admin/audit?limit=30"));
    } catch (cause) {
      setGalat(cause instanceof MobileApiError ? cause.message : "Log audit belum dapat dimuat.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    if (bolehBaca) void muat();
  }, [bolehBaca, muat]);

  if (!bolehBaca) {
    return (
      <Screen>
        <PageHeader eyebrow="SUPER ADMIN" title="Log Audit" />
        <ErrorNotice message="Log audit hanya tersedia untuk akun dengan kewenangan keanggotaan." />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="SUPER ADMIN"
        title="Log Audit"
        subtitle="Jejak perubahan penting yang tercatat sistem, terbaru lebih dahulu."
      />
      {galat ? <ErrorNotice message={galat} /> : null}
      {memuat && !data ? <LoadingState label="Memuat log audit…" /> : null}
      {data && data.events.length === 0 ? (
        <EmptyState title="Belum ada peristiwa" body="Belum ada perubahan yang tercatat untuk organisasi ini." />
      ) : null}
      {data?.events.map((row) => {
        const keadaan = teksKeadaan(row.afterState);
        return (
          <Card key={row.id}>
            <View style={styles.baris}>
              <Text style={styles.aksi}>{LABEL_AKSI[row.action] ?? row.action}</Text>
              <Text style={styles.waktu}>{row.occurredAt.replace("T", " ").slice(0, 16)}</Text>
            </View>
            <Text style={styles.detail}>
              {row.actorName ?? "Sistem"} · {LABEL_ENTITAS[row.entityType] ?? row.entityType}
            </Text>
            {keadaan ? <Text style={styles.keadaan}>{keadaan}</Text> : null}
          </Card>
        );
      })}
      <Text style={styles.catatan}>
        Log ini bersifat permanen — perubahan yang tercatat tidak dapat dihapus dari aplikasi.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  baris: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  aksi: { flex: 1, fontSize: 14, fontWeight: "700", color: theme.color.ink },
  waktu: { fontSize: 11, color: theme.color.muted },
  detail: { fontSize: 12, color: theme.color.inkSoft, marginTop: 4 },
  keadaan: {
    fontSize: 12, color: theme.color.inkSoft, marginTop: 6,
    backgroundColor: theme.color.surfaceSoft, borderRadius: 8, padding: 8,
  },
  catatan: { fontSize: 12, color: theme.color.muted, lineHeight: 18, marginTop: 4 },
});
