/**
 * subscription.ts — Pembaca langganan organisasi + gerbang modul premium (langkah 52).
 *
 * Prinsip jujur:
 * - Tanpa catatan langganan = tier `dasar` (modul premium terkunci sampai diberi hak).
 * - Lingkungan tanpa tabel langganan (migrasi 0120 belum dipasang, mis. rantai tes
 *   lama) = gerbang TIDAK mengunci apa pun (sentinel `sistemLanggananTidakAktif`),
 *   karena memasang paywall pada sistem yang tidak memuat modelnya adalah klaim palsu.
 * - `masa_tenggang` = modul premium tetap berjalan (peringatan), `berakhir` atau
 *   lewat `valid_until` = modul premium terkunci; operasi inti TIDAK PERNAH dikunci.
 * - Paywall = batas komersial; batas keamanan tetap hak akses per peran (can(...)).
 */

import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  modulTermasuk,
  PREMIUM_MODULES,
  SUBSCRIPTION_PLANS,
  type PremiumModuleKey,
  type TierKey,
} from "@/config/subscription-plans";

export type LanggananStatus = "aktif" | "masa_tenggang" | "berakhir";

export interface LanggananOrganisasi {
  tier: TierKey;
  status: LanggananStatus;
  validFrom: string;
  validUntil: string | null;
  grantReason: string;
}

export interface HasilCekModul {
  ok: boolean;
  alasan: string;
  peringatan?: string;
  tier: TierKey;
  status: LanggananStatus;
}

const DEFAULT_DASAR: LanggananOrganisasi = {
  tier: "dasar",
  status: "aktif",
  validFrom: "",
  validUntil: null,
  grantReason: "",
};

/** Tabel langganan tidak ada di lingkungan ini (migrasi 0120 belum dipasang). */
export function sistemLanggananTidakAktif(reason: unknown): boolean {
  if (!(reason instanceof Error)) return false;
  return (
    reason.message.includes("organization_subscriptions") &&
    reason.message.includes("does not exist")
  );
}

function tanggalJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

/**
 * Muat langganan organisasi. Tanpa baris = `dasar` (default jujur).
 * Melempar error lain apa adanya; hanya "tabel tidak ada" yang ditangkap sebagai
 * sistem langganan tidak aktif (dikembalikan `null`).
 */
export async function muatLangganan(organizationId: string): Promise<LanggananOrganisasi | null> {
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{
      tier: string; status: string; valid_from: string; valid_until: string | null; grant_reason: string;
    }>(await sql`
      SELECT tier, status, valid_from::text AS valid_from, valid_until::text AS valid_until, grant_reason
      FROM v9.organization_subscriptions
      WHERE organization_id = ${organizationId}::uuid
      LIMIT 1
    `);
    const baris = rows[0];
    if (!baris) return { ...DEFAULT_DASAR, grantReason: "" };
    return {
      tier: baris.tier as TierKey,
      status: baris.status as LanggananStatus,
      validFrom: baris.valid_from,
      validUntil: baris.valid_until,
      grantReason: baris.grant_reason,
    };
  } catch (reason) {
    if (sistemLanggananTidakAktif(reason)) return null;
    throw reason;
  }
}

/**
 * Cek apakah modul premium boleh dipakai organisasi.
 * `ok: false` disertai alasan terbuka yang bisa ditampilkan apa adanya ke pengguna.
 */
export async function cekModulLangganan(
  organizationId: string,
  moduleKey: PremiumModuleKey,
): Promise<HasilCekModul> {
  const langganan = await muatLangganan(organizationId);
  if (langganan === null) {
    // Sistem langganan tidak terpasang di lingkungan ini — jangan mengunci apa pun.
    return { ok: true, alasan: "", tier: "lembaga", status: "aktif" };
  }
  const plan = SUBSCRIPTION_PLANS[langganan.tier];
  const modul = PREMIUM_MODULES[moduleKey];
  const lewatTanggal =
    langganan.validUntil !== null && langganan.validUntil !== "" && langganan.validUntil < tanggalJakarta();

  if (langganan.status === "berakhir" || lewatTanggal) {
    return {
      ok: false,
      tier: langganan.tier,
      status: langganan.status,
      alasan:
        `Modul ${modul.label} terkunci karena langganan organisasi sudah berakhir` +
        (langganan.validUntil ? ` (berlaku sampai ${langganan.validUntil})` : "") +
        `. Operasi inti tetap dapat dipakai; hubungi pengelola platform untuk memperpanjang.`,
    };
  }

  if (!modulTermasuk(langganan.tier, moduleKey)) {
    return {
      ok: false,
      tier: langganan.tier,
      status: langganan.status,
      alasan:
        `Modul ${modul.label} termasuk paket ${SUBSCRIPTION_PLANS[paketTerendahUntuk(moduleKey)].label}. ` +
        `Langganan organisasi Anda saat ini paket ${plan.label}. Hubungi pengelola platform untuk menaikkan paket.`,
    };
  }

  if (langganan.status === "masa_tenggang") {
    return {
      ok: true,
      tier: langganan.tier,
      status: langganan.status,
      alasan: "",
      peringatan:
        `Langganan organisasi dalam masa tenggang` +
        (langganan.validUntil ? ` (berlaku sampai ${langganan.validUntil})` : "") +
        `. Modul premium masih dapat dipakai; segera selesaikan penagihan.`,
    };
  }

  return { ok: true, alasan: "", tier: langganan.tier, status: langganan.status };
}

/** Tier terendah yang memuat modul premium tertentu (untuk pesan "termasuk paket X"). */
export function paketTerendahUntuk(moduleKey: PremiumModuleKey): TierKey {
  for (const tier of ["dasar", "pro", "lembaga"] as const) {
    if (modulTermasuk(tier, moduleKey)) return tier;
  }
  return "lembaga";
}

/** Label paket untuk tampilan (mis. halaman Pengaturan). */
export function labelPaket(tier: TierKey): string {
  return SUBSCRIPTION_PLANS[tier].label;
}

export interface BarisLanggananOrganisasi {
  organizationId: string;
  nama: string;
  slug: string;
  statusOrganisasi: string;
  tier: TierKey;
  status: LanggananStatus;
  validFrom: string | null;
  validUntil: string | null;
  grantReason: string | null;
  grantedByName: string | null;
}

/** Daftar semua organisasi + langganan saat ini (tanpa baris = tampil `dasar`). */
export async function muatDaftarLangganan(): Promise<BarisLanggananOrganisasi[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    organization_id: string; nama: string; slug: string; status_organisasi: string;
    tier: string | null; status: string | null; valid_from: string | null; valid_until: string | null;
    grant_reason: string | null; granted_by_name: string | null;
  }>(await sql`
    SELECT o.id::text AS organization_id, o.legal_name AS nama, o.slug, o.status AS status_organisasi,
      s.tier, s.status, s.valid_from::text AS valid_from, s.valid_until::text AS valid_until,
      s.grant_reason, p.full_name AS granted_by_name
    FROM v9.organizations AS o
    LEFT JOIN v9.organization_subscriptions AS s ON s.organization_id = o.id
    LEFT JOIN v9.user_accounts AS u ON u.id = s.granted_by
    LEFT JOIN v9.people AS p ON p.id = u.person_id
    ORDER BY o.legal_name
  `);
  return rows.map((baris) => ({
    organizationId: baris.organization_id,
    nama: baris.nama,
    slug: baris.slug,
    statusOrganisasi: baris.status_organisasi,
    tier: (baris.tier ?? "dasar") as TierKey,
    status: (baris.status ?? "aktif") as LanggananStatus,
    validFrom: baris.valid_from,
    validUntil: baris.valid_until,
    grantReason: baris.grant_reason,
    grantedByName: baris.granted_by_name,
  }));
}
