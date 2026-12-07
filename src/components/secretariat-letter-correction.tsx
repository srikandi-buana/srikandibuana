"use client";

import { RichTextEditor } from "@/components/rich-text-editor";

import { useFormStatus } from 'react-dom';
import { correctSecretariatLetter } from '@/app/actions/secretariat-letter-corrections';
import type { SecretariatLetter } from '@/app/app/(area)/sekretariat/surat/surat-client';

export function LetterSubmitButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Menyimpan…' : children}</button>;
}

export function SecretariatLetterCorrection({ letter }: { letter: SecretariatLetter }) {
  return <form action={correctSecretariatLetter} className="space-y-3">
    <input type="hidden" name="id" value={letter.id} />
    <input type="hidden" name="version" value={letter.version} />
    <p className="text-xs leading-relaxed text-muted">Koreksi hanya untuk surat baru/diproses. Status, arah, dan referensi register tidak berubah. Naskah yang sudah dibuat tetap merupakan salinan revisi sebelumnya; periksa dan revisi naskah secara terpisah bila diperlukan.</p>
    <label className="block text-sm">Perihal<input required name="subject" minLength={3} maxLength={300} defaultValue={letter.subject} className="sb-input mt-1 w-full" /></label>
    <label className="block text-sm">{letter.direction === 'masuk' ? 'Pengirim' : 'Tujuan'}<input required name="counterpart" minLength={2} maxLength={200} defaultValue={letter.counterpart} className="sb-input mt-1 w-full" /></label>
    <label className="block text-sm">Nomor surat resmi<input name="number" maxLength={100} defaultValue={letter.number ?? ''} className="sb-input mt-1 w-full" /></label>
    <label className="block text-sm">Tanggal surat<input required type="date" name="letter_date" min="1900-01-01" defaultValue={letter.date} className="sb-input mt-1 w-full" /></label>
    <label className="block text-sm">Penanggung jawab<input required name="assignee" minLength={2} maxLength={120} defaultValue={letter.assignee} className="sb-input mt-1 w-full" /></label>
    <p className="text-xs text-muted">Nama PIC adalah label tindak lanjut, bukan pemberian akses atau notifikasi otomatis.</p>
    <label className="block text-sm">Alasan koreksi<RichTextEditor required name="reason" minLength={10} maxLength={1000} rows={3} className="w-full"  /></label>
    <LetterSubmitButton>Simpan koreksi & audit</LetterSubmitButton>
  </form>;
}
