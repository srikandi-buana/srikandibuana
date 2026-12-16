import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import sanitizeHtml from "sanitize-html";
import QRCode from "qrcode";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import type { GeneratedDocumentContent } from "@/lib/secretariat-templates";

export const dynamic = "force-dynamic";
const PRINT_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
} as const;
const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char] as string));
const safeRichText = (value: string) => sanitizeHtml(value, {
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "blockquote"],
  allowedAttributes: {},
  disallowedTagsMode: "discard",
});
const missing = () => new NextResponse("Tautan cetak tidak valid, kedaluwarsa, atau sudah digunakan.", { status: 404, headers: PRINT_HEADERS });

type PrintRow = {
  organization_id: string; reference_no: string; number: string | null; title: string;
  document_date: string; visibility: string; status: "draft" | "final"; finalized_by: string | null;
  finalized_at: string | null; generation_id: string; generation_revision: number;
  content_sha256: string; content_json: GeneratedDocumentContent; file_name: string | null;
  file_sha256: string | null; file_mime: string | null; file_revision: number | null;
  organization_name: string; organization_address: string | null;
  signers: Array<{ id: string; role: "chair" | "secretary"; name: string; signed_at: string; token: string; is_current: boolean }>;
};

function renderDocument(row: PrintRow, qrData: string | null) {
  const content = row.content_json;
  const values = new Map((content.groups ?? []).flatMap((group) => group.fields.map((field) => [field.key, field.value] as const)));
  const text = (key: string) => values.get(key) ?? "";
  const renderValue = (value: string) => /<\/?[a-z][\s\S]*>/i.test(value)
    ? safeRichText(value)
    : escapeHtml(value).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
  const letterFields = [
    ["Tanggal", row.document_date], ["Nomor", row.number || "Belum ditetapkan"],
    ["Lampiran", text("lampiran") || "—"], ["Perihal", text("perihal") || row.title],
  ].map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
  const body = [text("salam_pembuka"), text("isi_surat")].filter(Boolean).map((value) => `<div class="prose">${renderValue(value)}</div>`).join("");
  const signer = (role: "secretary" | "chair", caption: string, label: string) => {
    const entry = row.signers.find((item) => item.role === role && item.is_current);
    return `<section class="sign"><p>${escapeHtml(caption)}</p><p>${escapeHtml(label)}</p><div class="signspace"></div><strong>${escapeHtml(entry?.name || "Nama pejabat sesuai peran aktif")}</strong>${entry ? `<small>Ditandatangani digital · ${escapeHtml(entry.signed_at)}</small>` : ""}</section>`;
  };
  const finalVerified = row.status === "final" && row.signers.some((item) => item.role === "secretary" && item.is_current) && row.signers.some((item) => item.role === "chair" && item.is_current) && !!qrData;
  const verificationOrigin = new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN || "https://srikandibuana.vercel.app");
  if (verificationOrigin.protocol !== "https:" || verificationOrigin.username || verificationOrigin.password) throw new Error("Invalid verification origin");
  const verificationHref = `${verificationOrigin.origin}/verifikasi-surat/${row.signers.find((item) => item.role === "chair" && item.is_current)?.token ?? ""}`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(row.title)} — ${escapeHtml(row.reference_no)}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#eef0ed;color:#1d2920;font:14px/1.55 Arial,sans-serif}.toolbar{position:sticky;top:0;background:#173c2b;color:#fff;padding:12px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px}.toolbar button{border:0;border-radius:8px;background:#fff;color:#173c2b;padding:10px 16px;font-weight:700}.toolbar span{font-size:12px}.sheet{background:#fff;width:210mm;min-height:297mm;margin:18px auto;padding:22mm 22mm 18mm;box-shadow:0 5px 25px #0002}.draft{border:2px solid #b86a16;color:#8a4d08;text-align:center;font-weight:800;letter-spacing:2px;padding:6px;margin:-8mm 0 12mm}.letterhead{text-align:center;border-bottom:3px double #243d2d;padding-bottom:10mm;margin-bottom:12mm}.letterhead h1{font-size:19px;margin:0 0 3px}.letterhead p{margin:0;color:#47574c}.date{text-align:right;margin:0 0 8mm}.facts{display:grid;grid-template-columns:75px 1fr;gap:4px 10px;margin-bottom:12mm}.facts dt{font-weight:700}.facts dd{margin:0}.address{margin:0 0 12mm}.address p{margin:0}.body{min-height:105mm}.prose{white-space:normal;margin:0 0 5mm}.prose p{margin:0 0 4mm}.prose ul,.prose ol{margin:2mm 0 4mm;padding-left:7mm}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:15mm;margin-top:22mm;text-align:center;break-inside:avoid}.sign p{margin:0}.signspace{height:26mm}.sign strong{display:block;text-decoration:underline}.sign small{display:block;font-size:9px}.qr{display:flex;gap:10mm;align-items:center;border-top:1px solid #888;padding-top:5mm;margin-top:10mm;font-size:9px;overflow-wrap:anywhere}.qr img{width:30mm;height:30mm}.trace{text-align:center;color:#56645a;font-size:9px;margin-top:10mm}.print-note{font-size:11px;color:#58655c;margin-top:7mm}.filehash{font-family:monospace;overflow-wrap:anywhere}.warning{color:#8a4d08;font-weight:700}@page{size:A4;margin:0}@media print{body{background:#fff}.toolbar{display:none}.sheet{box-shadow:none;margin:0;width:210mm;min-height:297mm;page-break-after:always}.sheet:last-child{page-break-after:auto}.print-note{display:none}}
  </style></head><body><div class="toolbar"><span>Pratinjau cetak · Tautan sementara dan sekali pakai</span><button onclick="window.print()">Cetak / Simpan PDF</button></div><main class="sheet">${finalVerified ? "" : '<div class="draft">DRAF — BELUM DISAHKAN</div>'}<header class="letterhead"><p>Dokumen Sekretariat</p><h1>${escapeHtml(content.organization.shortName || content.organization.legalName || row.organization_name)}</h1>${content.organization.legalName && content.organization.legalName !== content.organization.shortName ? `<p>${escapeHtml(content.organization.legalName)}</p>` : ""}${content.organization.address ? `<p>${escapeHtml(content.organization.address)}</p>` : ""}</header><p class="date">${escapeHtml(row.document_date)}</p><dl class="facts">${letterFields}</dl><section class="address"><p>Yth.</p><p><strong>${escapeHtml(text("tujuan") || "Penerima belum diisi")}</strong></p>${text("alamat_tujuan") ? `<p>${renderValue(text("alamat_tujuan"))}</p>` : ""}</section><section class="body">${body}</section><footer class="signatures">${signer("secretary", "Penyusun,", "Sekretaris")}${signer("chair", "Penanggung Jawab,", "Ketua")}</footer>${finalVerified ? `<section class="qr"><img src="${qrData}" alt="QR verifikasi"><div><strong>Dokumen disahkan melalui alur organisasi</strong><p>${row.signers.filter((item) => item.is_current).map((item) => `${escapeHtml(item.name)} — ${item.role === "secretary" ? "Sekretaris (Penyusun)" : "Ketua (Penanggung Jawab)"} · ${escapeHtml(item.signed_at)}`).join("<br>")}</p><p>Verifikasi: <a href="${escapeHtml(verificationHref)}">${escapeHtml(verificationHref)}</a></p><p>SHA-256 isi: ${escapeHtml(row.content_sha256.trim())}</p><p class="filehash">SHA-256 PDF terlampir: ${escapeHtml(row.file_sha256?.trim() ?? "")}</p><p>Bukan tanda tangan elektronik tersertifikasi atau bukti surat telah diterima tujuan.</p></div></section>` : `<p class="print-note warning">Belum ditandatangani secara berurutan oleh Sekretaris (Penyusun) dan Ketua (Penanggung Jawab). Jangan gunakan sebagai surat resmi.</p>`}<p class="trace">${escapeHtml(row.reference_no)} · Revisi generator ${Number(row.generation_revision)} · Berkas ${escapeHtml(row.file_name ?? "belum diunggah")} · Akses ${escapeHtml(row.visibility)}</p><p class="print-note">Menyimpan PDF pada perangkat tidak mengunggah atau mengirimkannya kepada penerima. Berkas yang akan disahkan harus diunggah melalui aplikasi sebelum tanda tangan.</p></main></body></html>`;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return missing();
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return missing();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const sql = getV9Sql();
    const row = rowsFromResult<PrintRow>(await sql`
      WITH claimed AS MATERIALIZED (
        UPDATE v9.secretariat_document_print_grants
        SET consumed_at = now()
        WHERE token_hash = ${tokenHash} AND document_id = ${id}::uuid
          AND consumed_at IS NULL AND expires_at > now()
        RETURNING organization_id, document_id, generation_id, file_revision, file_sha256
      ), latest_generation AS MATERIALIZED (
        SELECT generation.* FROM v9.secretariat_document_generations AS generation
        INNER JOIN claimed ON claimed.generation_id = generation.id
        WHERE generation.document_id = claimed.document_id
          AND generation.id = (SELECT id FROM v9.secretariat_document_generations
            WHERE document_id = claimed.document_id ORDER BY revision_no DESC LIMIT 1)
      ), current_file AS MATERIALIZED (
        SELECT file.sha256, file.file_name, file.mime_type, file.revision_no,
          CASE WHEN file.asset_id IS NULL THEN true ELSE asset.status = 'active' END AS active
        FROM v9.secretariat_document_files AS file
        LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
        INNER JOIN claimed ON claimed.document_id = file.document_id
        ORDER BY file.revision_no DESC LIMIT 1
      )
      SELECT document.organization_id::text AS organization_id, document.reference_no, document.number,
        document.title, document.document_date::text AS document_date, document.visibility,
        document.status, document.finalized_by::text AS finalized_by, document.finalized_at::text AS finalized_at,
        generation.id::text AS generation_id, generation.revision_no AS generation_revision,
        generation.content_sha256, generation.content_json,
        current_file.file_name, current_file.sha256 AS file_sha256, current_file.mime_type AS file_mime,
        current_file.revision_no AS file_revision,
        organization.legal_name AS organization_name, organization.address AS organization_address,
        COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'id', endorsement.id::text, 'role', endorsement.signer_role, 'name', endorsement.signer_name,
          'signed_at', endorsement.signed_at::text, 'token', endorsement.verification_token,
          'is_current', endorsement.generation_id = generation.id
            AND endorsement.content_sha256 = generation.content_sha256
            AND (endorsement.document_snapshot - 'file_sha256') = jsonb_build_object(
              'number', document.number, 'title', document.title, 'document_date', document.document_date,
              'visibility', document.visibility, 'reference_no', document.reference_no)
            AND current_file.active = true
            AND endorsement.document_snapshot->>'file_sha256' = btrim(current_file.sha256)
            AND (endorsement.signer_role <> 'chair' OR
              (document.finalized_by = endorsement.signer_user_id AND document.finalized_at = endorsement.signed_at))
        ) ORDER BY endorsement.signed_at)
        FROM v9.secretariat_document_endorsements AS endorsement
        WHERE endorsement.document_id = document.id AND endorsement.generation_id = generation.id), '[]'::jsonb) AS signers
      FROM claimed
      INNER JOIN v9.secretariat_documents AS document ON document.id = claimed.document_id
      INNER JOIN latest_generation AS generation ON true
      LEFT JOIN current_file ON true
      INNER JOIN v9.organizations AS organization ON organization.id = document.organization_id AND organization.status = 'active'
      WHERE document.status <> 'arsip' AND document.visibility <> 'publik'
        AND claimed.file_revision IS NOT DISTINCT FROM current_file.revision_no
        AND claimed.file_sha256 IS NOT DISTINCT FROM current_file.sha256
        AND generation.template_code = 'TPL-KEL'
        AND generation.content_json->'source'->>'kind' = 'letter'
      LIMIT 1
    `)[0];
    if (!row) return missing();
    const signatures = row.signers;
    const finalValid = row.status === "final" && signatures.some((entry) => entry.role === "secretary" && entry.is_current) &&
      signatures.some((entry) => entry.role === "chair" && entry.is_current);
    let qrData: string | null = null;
    if (finalValid) {
      const chair = signatures.find((entry) => entry.role === "chair" && entry.is_current);
      if (chair) {
        const verificationOrigin = new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN || "https://srikandibuana.vercel.app");
        if (verificationOrigin.protocol !== "https:" || verificationOrigin.username || verificationOrigin.password) throw new Error("Invalid verification origin");
        qrData = await QRCode.toDataURL(`${verificationOrigin.origin}/verifikasi-surat/${chair.token}`, { errorCorrectionLevel: "M", width: 240, margin: 4 });
      }
    }
    const safeRow = { ...row, signers: signatures } as PrintRow;
    return new NextResponse(renderDocument(safeRow, qrData), { status: 200, headers: { ...PRINT_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
  } catch {
    return missing();
  }
}
