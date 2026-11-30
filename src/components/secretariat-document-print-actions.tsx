"use client";

import { Printer, Save, FilePlus2, FileCheck2 } from "lucide-react";
import { useFormStatus } from "react-dom";

export function GeneratorSubmitButton({ revision }: { revision: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-disabled={pending} className="sb-btn sb-btn-primary shrink-0" aria-live="polite">
    {revision ? <Save size={14} /> : <FilePlus2 size={14} />}
    {pending ? "Menyimpan ke register…" : revision ? "Simpan revisi isi" : "Buat draf & buka hasil"}
  </button>;
}

export function DocumentPrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="sb-btn sb-btn-primary">
      <Printer size={14} /> Cetak / Simpan PDF
    </button>
  );
}

export function EndorseDocumentButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={disabled || pending} className="sb-btn sb-btn-primary min-h-11" aria-live="polite"><FileCheck2 size={14} />{pending ? "Mengesahkan…" : "Sahkan & buat QR verifikasi"}</button>;
}
