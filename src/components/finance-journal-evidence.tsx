"use client";

import { useState } from "react";
import { Paperclip, ExternalLink, FileText, Trash2 } from "lucide-react";
import {
  attachFinanceJournalEvidence,
  removeFinanceJournalEvidence,
} from "@/app/actions/finance-evidence";

export interface JournalEvidenceRow {
  id: string;
  label: string;
  kind: "file" | "link";
  file_asset_id: string | null;
  file_name: string | null;
  mime_type: string | null;
  external_url: string | null;
  created_by_name: string;
  created_at: string;
}

export function FinanceJournalEvidence({
  journalId,
  canWrite,
  evidence,
}: {
  journalId: string;
  canWrite: boolean;
  evidence: JournalEvidenceRow[];
}) {
  const [mode, setMode] = useState<"file" | "link">("file");
  const [label, setLabel] = useState("");
  const [externalUrl, setExternalUrl] = useState("");

  return (
    <details className="mt-3 rounded-lg border border-line bg-paper">
      <summary className="cursor-pointer px-3 py-2.5 text-[10.5px] font-semibold text-primary-800">
        <span className="inline-flex items-center gap-1.5">
          <Paperclip size={12} /> Bukti transaksi
          <span className="font-normal text-muted2">{evidence.length} lampiran</span>
        </span>
      </summary>
      <div className="border-t border-line bg-white">
        {evidence.length ? (
          <ul className="divide-y divide-line">
            {evidence.map((item) => (
              <li key={item.id} className="flex items-start gap-2.5 px-3 py-2.5">
                <span className="mt-0.5 text-muted2">
                  {item.kind === "file" ? <FileText size={13} /> : <ExternalLink size={13} />}
                </span>
                <div className="min-w-0 flex-1">
                  {item.kind === "file" && item.file_asset_id ? (
                    <a
                      href={`/api/files/${item.file_asset_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="break-words text-[11px] font-medium text-primary-700 underline-offset-2 hover:underline"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <a
                      href={item.external_url ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="break-words text-[11px] font-medium text-primary-700 underline-offset-2 hover:underline"
                    >
                      {item.label}
                    </a>
                  )}
                  <div className="mt-0.5 text-[10px] text-muted2">
                    {item.kind === "file" ? item.file_name : item.external_url}
                    {" · "}{item.created_by_name} · {item.created_at}
                  </div>
                </div>
                {canWrite ? (
                  <form action={removeFinanceJournalEvidence}>
                    <input type="hidden" name="evidence_id" value={item.id} />
                    <button
                      type="submit"
                      className="rounded p-1 text-muted2 transition hover:bg-paper hover:text-danger"
                      title="Lepas bukti"
                    >
                      <Trash2 size={12} />
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-3 py-3 text-[10.5px] text-muted2">
            Belum ada bukti yang dilampirkan pada jurnal ini.
          </div>
        )}

        {canWrite ? (
          <form action={attachFinanceJournalEvidence} className="border-t border-line bg-paper px-3 py-3">
            <input type="hidden" name="journal_id" value={journalId} />
            <input type="hidden" name="mode" value={mode} />
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <button
                type="button"
                className={`rounded-full px-2.5 py-1 font-semibold ${mode === "file" ? "bg-primary-600 text-white" : "bg-white text-muted2 ring-1 ring-line"}`}
                onClick={() => setMode("file")}
              >
                Berkas
              </button>
              <button
                type="button"
                className={`rounded-full px-2.5 py-1 font-semibold ${mode === "link" ? "bg-primary-600 text-white" : "bg-white text-muted2 ring-1 ring-line"}`}
                onClick={() => setMode("link")}
              >
                Tautan
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor={`ev-label-${journalId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Keterangan bukti</label>
                <input
                  id={`ev-label-${journalId}`}
                  name="label"
                  required
                  minLength={3}
                  maxLength={180}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Contoh: Kuitansi pembelian pupuk"
                  className="sb-input !w-[210px] !py-1.5 text-[10.5px]"
                />
              </div>
              {mode === "file" ? (
                <div>
                  <label htmlFor={`ev-file-${journalId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Berkas (PDF/gambar/Word/Excel, maks 3 MiB)</label>
                  <input
                    id={`ev-file-${journalId}`}
                    name="file"
                    type="file"
                    required
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx"
                    className="block w-[240px] text-[10.5px] text-muted"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor={`ev-url-${journalId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Tautan bukti (https://…)</label>
                  <input
                    id={`ev-url-${journalId}`}
                    name="external_url"
                    required
                    maxLength={500}
                    value={externalUrl}
                    onChange={(event) => setExternalUrl(event.target.value)}
                    placeholder="https://…"
                    className="sb-input !w-[230px] !py-1.5 text-[10.5px]"
                  />
                </div>
              )}
              <button type="submit" className="sb-btn-primary !px-3 !py-1.5 text-[10.5px]">Lampirkan</button>
            </div>
            <p className="mt-2 text-[10px] text-muted2">
              Bukti melekat pada jurnal dan tidak dapat diubah; setelah jurnal terposting, lampiran juga tidak dapat dilepas.
            </p>
          </form>
        ) : null}
      </div>
    </details>
  );
}
