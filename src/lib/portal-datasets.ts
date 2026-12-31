import { getV9Sql, rowsFromResult } from "@/lib/db";
import { formatIDR } from "@/lib/format";

/**
 * Dataset Portal Eksternal — pembatasan batas akses penerima.
 *
 * Hanya tiga dataset yang boleh dibagikan ke penerima eksternal (program,
 * statistik agregat, katalog produk publik). Pemuat dataset HANYA menyentuh
 * tabel yang di-whitelist dan tidak pernah membawa data pribadi anggota,
 * kas, jurnal, atau dokumen internal.
 */

export type PortalDatasetKey = "program" | "statistik" | "katalog";

export const DATASET_INFO: Record<
  PortalDatasetKey,
  { label: string; description: string }
> = {
  program: {
    label: "Program & kegiatan",
    description: "Daftar program beserta status, periode, dan jumlah kegiatan terlaksana.",
  },
  statistik: {
    label: "Statistik kelembagaan",
    description: "Rekapitulasi agregat keanggotaan dan kegiatan — tanpa data pribadi.",
  },
  katalog: {
    label: "Katalog produk",
    description: "Produk yang dipublikasikan organisasi untuk konsumsi eksternal.",
  },
};

export const DATASET_KEYS = Object.keys(DATASET_INFO) as PortalDatasetKey[];

export const AUDIENCE_LABEL: Record<string, string> = {
  government_viewer: "Pemerintah & Dinas",
  ngo_viewer: "NGO & Lembaga Pendamping",
  partner_viewer: "Mitra & Mitra Usaha",
};

export interface PortalGrantRow {
  id: string;
  dataset: PortalDatasetKey;
  audience: string;
  purpose: string;
  valid_from: string;
  valid_until: string | null;
  status: "active" | "revoked";
  created_at: string;
}

export interface PortalDatasetPanel {
  dataset: PortalDatasetKey;
  label: string;
  description: string;
  kepala: string[];
  baris: string[][];
  catatan: string;
}

export async function daftarGrantPortal(organizationId: string): Promise<PortalGrantRow[]> {
  const sql = getV9Sql();
  return rowsFromResult<PortalGrantRow>(await sql`
    SELECT id::text, dataset, audience, purpose,
      to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
      to_char(valid_until, 'YYYY-MM-DD') AS valid_until,
      status, to_char(created_at, 'YYYY-MM-DD') AS created_at
    FROM v9.portal_dataset_grants
    WHERE organization_id = ${organizationId}
    ORDER BY created_at DESC, id
  `);
}

/** Grant yang berlaku untuk penerima: sesuai khalayak, aktif, dan dalam masa berlaku. */
export async function daftarGrantAktifPortal(
  organizationId: string,
  audience: string,
): Promise<PortalGrantRow[]> {
  const sql = getV9Sql();
  return rowsFromResult<PortalGrantRow>(await sql`
    SELECT id::text, dataset, audience, purpose,
      to_char(valid_from, 'YYYY-MM-DD') AS valid_from,
      to_char(valid_until, 'YYYY-MM-DD') AS valid_until,
      status, to_char(created_at, 'YYYY-MM-DD') AS created_at
    FROM v9.portal_dataset_grants
    WHERE organization_id = ${organizationId}
      AND audience = ${audience}
      AND status = 'active'
      AND valid_from <= CURRENT_DATE
      AND (valid_until IS NULL OR valid_until >= CURRENT_DATE)
    ORDER BY dataset, created_at DESC, id
  `);
}

const STATUS_PROGRAM_LABEL: Record<string, string> = {
  draft: "Draf",
  planned: "Direncanakan",
  active: "Aktif",
  completed: "Selesai",
  paused: "Dijeda",
  cancelled: "Dibatalkan",
};

const STATUS_ANGGOTA_LABEL: Record<string, string> = {
  pending: "Menunggu verifikasi",
  active: "Aktif",
  inactive: "Tidak aktif",
  left: "Keluar",
  archived: "Diarsipkan",
};

export async function muatDatasetPortal(
  dataset: PortalDatasetKey,
  organizationId: string,
): Promise<PortalDatasetPanel> {
  const info = DATASET_INFO[dataset];
  const sql = getV9Sql();
  if (dataset === "program") {
    const rows = rowsFromResult<{
      reference_no: string;
      title: string;
      status: string;
      period_start: string | null;
      period_end: string | null;
      activity_count: number;
    }>(await sql`
      SELECT programs.reference_no, programs.title, programs.status,
        to_char(programs.period_start, 'YYYY-MM-DD') AS period_start,
        to_char(programs.period_end, 'YYYY-MM-DD') AS period_end,
        (SELECT count(*)::int FROM v9.field_activities AS kegiatan
          WHERE kegiatan.program_id = programs.id AND kegiatan.status = 'completed') AS activity_count
      FROM v9.field_programs AS programs
      WHERE programs.organization_id = ${organizationId}
        AND programs.status IN ('active', 'completed')
      ORDER BY programs.period_start DESC NULLS LAST, programs.reference_no
      LIMIT 25
    `);
    return {
      dataset,
      label: info.label,
      description: info.description,
      kepala: ["Referensi", "Program", "Status", "Periode", "Kegiatan selesai"],
      baris: rows.map((row) => [
        row.reference_no,
        row.title,
        STATUS_PROGRAM_LABEL[row.status] ?? row.status,
        `${row.period_start ?? "?"} s.d. ${row.period_end ?? "?"}`,
        String(row.activity_count),
      ]),
      catatan: `${rows.length} program ditampilkan.`,
    };
  }
  if (dataset === "statistik") {
    const anggota = rowsFromResult<{ status: string; total: number }>(await sql`
      SELECT status, count(*)::int AS total
      FROM v9.memberships
      WHERE organization_id = ${organizationId}
      GROUP BY status
    `);
    const kegiatan = rowsFromResult<{ total: number; selesai: number }>(await sql`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE status = 'completed')::int AS selesai
      FROM v9.field_activities
      WHERE organization_id = ${organizationId}
    `);
    const program = rowsFromResult<{ total: number }>(await sql`
      SELECT count(*)::int AS total
      FROM v9.field_programs
      WHERE organization_id = ${organizationId}
    `);
    const baris: string[][] = anggota.map((row) => [
      `Anggota — ${STATUS_ANGGOTA_LABEL[row.status] ?? row.status}`,
      String(row.total),
    ]);
    baris.push(["Program tercatat", String(program[0]?.total ?? 0)]);
    baris.push(["Kegiatan tercatat", String(kegiatan[0]?.total ?? 0)]);
    baris.push(["Kegiatan selesai", String(kegiatan[0]?.selesai ?? 0)]);
    return {
      dataset,
      label: info.label,
      description: info.description,
      kepala: ["Indikator", "Nilai"],
      baris,
      catatan: "Hanya rekapitulasi agregat. Data pribadi anggota tidak pernah dibagikan.",
    };
  }
  const rows = rowsFromResult<{
    product_name: string;
    category_label: string | null;
    unit_label: string;
    selling_price: string;
    producer_label: string | null;
  }>(await sql`
    SELECT product_name, category_label, unit_label, selling_price, producer_label
    FROM v9.business_products
    WHERE organization_id = ${organizationId}
      AND status = 'active'
      AND publication_status = 'published'
    ORDER BY product_name
    LIMIT 30
  `);
  return {
    dataset,
    label: info.label,
    description: info.description,
    kepala: ["Produk", "Kategori", "Satuan", "Harga", "Produsen"],
    baris: rows.map((row) => [
      row.product_name,
      row.category_label ?? "—",
      row.unit_label,
      formatIDR(Number(row.selling_price)),
      row.producer_label ?? "—",
    ]),
    catatan: `${rows.length} produk terpublikasi ditampilkan.`,
  };
}

export interface PortalActivityRow {
  action: string;
  occurred_at: string;
  dataset: string | null;
  audience: string | null;
}

/**
 * Aktivitas berbagi terakhir — 100% dari audit_events (portal_grant.created /
 * portal_grant.revoked). Tanpa simulasi; lingkup organisasi sendiri.
 */
export async function aktivitasBerbagiPortal(organizationId: string, batas = 5): Promise<PortalActivityRow[]> {
  const sql = getV9Sql();
  return rowsFromResult<PortalActivityRow>(await sql`
    SELECT event.action, to_char(event.occurred_at, 'YYYY-MM-DD"T"HH24:MI') AS occurred_at,
      COALESCE(event.after_state->>'dataset', event.before_state->>'dataset') AS dataset,
      COALESCE(event.after_state->>'audience', event.before_state->>'audience') AS audience
    FROM v9.audit_events AS event
    WHERE event.organization_id = ${organizationId}
      AND event.action IN ('portal_grant.created', 'portal_grant.revoked')
    ORDER BY event.occurred_at DESC
    LIMIT ${batas}
  `);
}

/**
 * Aktivitas khusus penerima — hanya kejadian grant yang menyentuh audiens
 * yang sama. Ini tidak membuka dataset, purpose, identitas pelaku, atau grant
 * milik khalayak lain; sumbernya tetap audit_events yang nyata.
 */
export async function aktivitasBerbagiPortalUntukPenerima(
  organizationId: string,
  audience: string,
  batas = 5,
): Promise<PortalActivityRow[]> {
  if (!Object.prototype.hasOwnProperty.call(AUDIENCE_LABEL, audience)) return [];
  const sql = getV9Sql();
  return rowsFromResult<PortalActivityRow>(await sql`
    SELECT event.action, to_char(event.occurred_at, 'YYYY-MM-DD"T"HH24:MI') AS occurred_at,
      COALESCE(event.after_state->>'dataset', event.before_state->>'dataset') AS dataset,
      COALESCE(event.after_state->>'audience', event.before_state->>'audience') AS audience
    FROM v9.audit_events AS event
    WHERE event.organization_id = ${organizationId}
      AND event.action IN ('portal_grant.created', 'portal_grant.revoked')
      AND event.entity_type = 'portal_dataset_grant'
      AND (
        event.after_state->>'audience' = ${audience}
        OR event.before_state->>'audience' = ${audience}
      )
    ORDER BY event.occurred_at DESC
    LIMIT ${batas}
  `);
}
