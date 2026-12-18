/**
 * public-transparency — data Laporan Transparansi Publik / Government Viewer
 * (langkah 31). Prinsip keamanan ("yang aman"):
 *
 *   1. Hanya laporan yang berstatus SAH (ratified) yang dipublikasikan —
 *      pengajuan menunggu/dibatalkan tidak pernah tampil.
 *   2. Angka yang ditampilkan berasal dari SNAPSHOT yang dibekukan saat
 *      laporan disahkan (0102) — tidak ada kueri langsung ke jurnal/transaksi.
 *   3. Tanda tangan ditampilkan sebagai LABEL KURSI saja (mis. "Ketua") —
 *      tanpa nama pribadi, email, atau identitas akun.
 *   4. Batas jumlah baris; tanpa kolom internal (catatan pembatalan,
 *      alasan, pembuat, dsb.).
 *
 * Executor kueri disuntikkan agar dapat diuji terhadap skema nyata.
 */

export interface PublicReportSignature {
  position: number;
  role_label: string;
  signed_at: string;
}

export interface PublicReportAccount {
  account_code: string;
  account_name: string;
  balance: string;
}

export interface PublicTransparencyReport {
  reference_no: string;
  title: string;
  date_start: string;
  date_end: string;
  ratified_at: string;
  summary: {
    revenue_total: string;
    expense_total: string;
    surplus: string;
    posted_journal_count: number;
  };
  revenues: PublicReportAccount[];
  expenses: PublicReportAccount[];
  signatures: PublicReportSignature[];
  closing: {
    reference_no: string;
    status: "closed" | "reopened";
    closed_at: string;
  } | null;
}

export interface QueryExecutor {
  (strings: TemplateStringsArray, ...params: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export const PUBLIC_TRANSPARENCY_MAX_REPORTS = 24;

interface SnapshotShape {
  summary?: {
    revenue_total?: string;
    expense_total?: string;
    surplus?: string;
    posted_journal_count?: number;
  };
  revenues?: { account_code?: string; account_name?: string; balance?: string }[];
  expenses?: { account_code?: string; account_name?: string; balance?: string }[];
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function accountRows(rows: unknown): PublicReportAccount[] {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 200).map((row) => {
    const item = (row ?? {}) as Record<string, unknown>;
    return {
      account_code: text(item.account_code),
      account_name: text(item.account_name),
      balance: text(item.balance, "0"),
    };
  });
}

/**
 * Memuat daftar laporan keuangan yang telah disahkan beserta angka beku dan
 * label kursi penandatangan — aman untuk konsumsi publik.
 */
export async function loadPublicTransparency(
  executor: QueryExecutor,
): Promise<PublicTransparencyReport[]> {
  const ratificationResult = await executor`
    SELECT
      ratification.reference_no,
      ratification.title,
      ratification.date_start::text AS date_start,
      ratification.date_end::text AS date_end,
      to_char(ratification.ratified_at, 'YYYY-MM-DD') AS ratified_at,
      ratification.snapshot,
      ratification.id::text AS id
    FROM v9.finance_report_ratifications AS ratification
    WHERE ratification.status = 'ratified'
    ORDER BY ratification.ratified_at DESC
    LIMIT ${PUBLIC_TRANSPARENCY_MAX_REPORTS}
  `;
  const reports = ratificationResult.rows as unknown as (Record<string, unknown> & {
    id: string;
    snapshot: SnapshotShape | string;
  })[];
  if (reports.length === 0) return [];

  const ids = reports.map((row) => row.id);
  const signatureResult = await executor`
    SELECT
      signature.ratification_id::text AS ratification_id,
      signature.position,
      signature.role_label,
      to_char(signature.signed_at, 'YYYY-MM-DD') AS signed_at
    FROM v9.finance_report_signatures AS signature
    WHERE signature.ratification_id = ANY(${ids}::uuid[])
    ORDER BY signature.position
  `;
  const closingResult = await executor`
    SELECT DISTINCT ON (closing.ratification_id)
      closing.ratification_id::text AS ratification_id,
      closing.reference_no,
      closing.status,
      to_char(closing.closed_at, 'YYYY-MM-DD') AS closed_at
    FROM v9.finance_book_closings AS closing
    WHERE closing.ratification_id = ANY(${ids}::uuid[])
    ORDER BY closing.ratification_id, closing.created_at DESC
  `;

  const signaturesByReport = new Map<string, PublicReportSignature[]>();
  for (const row of signatureResult.rows as unknown as Record<string, unknown>[]) {
    const key = text(row.ratification_id);
    const list = signaturesByReport.get(key) ?? [];
    list.push({
      position: Number(row.position ?? 0),
      role_label: text(row.role_label),
      signed_at: text(row.signed_at),
    });
    signaturesByReport.set(key, list);
  }
  const closingByReport = new Map<string, PublicTransparencyReport["closing"]>();
  for (const row of closingResult.rows as unknown as Record<string, unknown>[]) {
    closingByReport.set(text(row.ratification_id), {
      reference_no: text(row.reference_no),
      status: text(row.status) === "reopened" ? "reopened" : "closed",
      closed_at: text(row.closed_at),
    });
  }

  return reports.map((row) => {
    let snapshot: SnapshotShape = {};
    if (typeof row.snapshot === "string") {
      try {
        snapshot = JSON.parse(row.snapshot) as SnapshotShape;
      } catch {
        snapshot = {};
      }
    } else if (row.snapshot && typeof row.snapshot === "object") {
      snapshot = row.snapshot as SnapshotShape;
    }
    const summary = snapshot.summary ?? {};
    return {
      reference_no: text(row.reference_no),
      title: text(row.title),
      date_start: text(row.date_start),
      date_end: text(row.date_end),
      ratified_at: text(row.ratified_at),
      summary: {
        revenue_total: text(summary.revenue_total, "0"),
        expense_total: text(summary.expense_total, "0"),
        surplus: text(summary.surplus, "0"),
        posted_journal_count: Number(summary.posted_journal_count ?? 0),
      },
      revenues: accountRows(snapshot.revenues),
      expenses: accountRows(snapshot.expenses),
      signatures: signaturesByReport.get(row.id) ?? [],
      closing: closingByReport.get(row.id) ?? null,
    };
  });
}
