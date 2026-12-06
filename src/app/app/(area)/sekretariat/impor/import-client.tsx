"use client";

import { useRef, useState, useTransition } from "react";
import { Card, CardHeader, Notice } from "@/components/ui";
import {
  analyzeSecretariatImport,
  registerImportedLetterWithFile,
  registerImportedMeetingWithFile,
} from "@/app/actions/secretariat-import";
import type { SecretariatImportDraft } from "@/lib/secretariat-import";

type Kind = SecretariatImportDraft["kind"];

interface FieldState {
  number: string;
  letterDate: string;
  subject: string;
  counterpart: string;
  assignee: string;
  meetingTitle: string;
  meetingDate: string;
  timeLabel: string;
  location: string;
  meetingType: "pengurus" | "bidang" | "anggota";
  meetingDescription: string;
  documentTitle: string;
  documentDescription: string;
}

function toFields(draft: SecretariatImportDraft): FieldState {
  return {
    number: draft.number,
    letterDate: draft.letterDate,
    subject: draft.subject,
    counterpart: draft.counterpart,
    assignee: draft.assignee,
    meetingTitle: draft.meetingTitle,
    meetingDate: draft.meetingDate,
    timeLabel: draft.timeLabel,
    location: draft.location,
    meetingType: draft.meetingType,
    meetingDescription: draft.meetingDescription,
    documentTitle: draft.documentTitle,
    documentDescription: draft.documentDescription,
  };
}

const EMPTY: FieldState = {
  number: "",
  letterDate: "",
  subject: "",
  counterpart: "",
  assignee: "Sekretaris",
  meetingTitle: "",
  meetingDate: "",
  timeLabel: "",
  location: "",
  meetingType: "anggota",
  meetingDescription: "",
  documentTitle: "",
  documentDescription: "",
};

export function ImportClient() {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [fields, setFields] = useState<FieldState>(EMPTY);
  const [draft, setDraft] = useState<SecretariatImportDraft | null>(null);
  const [kind, setKind] = useState<Kind>("tidak-dikenal");
  const [error, setError] = useState("");

  const set = (key: keyof FieldState, value: string) => setFields((prev) => ({ ...prev, [key]: value }));

  const analyze = () => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    setError("");
    startTransition(async () => {
      const result = await analyzeSecretariatImport(data);
      if (!result.ok || !result.draft) {
        setDraft(null);
        setError(result.error ?? "Dokumen tidak dapat dianalisis.");
        return;
      }
      setDraft(result.draft);
      setKind(result.draft.kind);
      setFields(toFields(result.draft));
    });
  };

  const register = kind === "materi-rapat" ? registerImportedMeetingWithFile : registerImportedLetterWithFile;
  const meetingFieldsVisible = kind === "surat-keluar" || kind === "materi-rapat" || kind === "tidak-dikenal";
  const letterFieldsVisible = kind === "surat-keluar" || kind === "tidak-dikenal";

  return (
    <form ref={formRef} action={register} className="mt-5 grid gap-5">
      <Card>
        <CardHeader
          title="1. Pilih berkas PDF"
          subtitle="Maksimal 3 MB. Teks hasil pindai gambar belum dapat dibaca mesin."
        />
        <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-file">
              Berkas PDF
            </label>
            <input
              id="import-file"
              name="file"
              type="file"
              accept="application/pdf"
              required
              className="sb-input"
            />
          </div>
          <button type="button" onClick={analyze} disabled={pending} className="sb-btn sb-btn-outline">
            {pending ? "Membaca…" : "Analisis dokumen"}
          </button>
        </div>
        {error ? (
          <div className="px-4 pb-4">
            <Notice tone="danger" title="Analisis gagal">{error}</Notice>
          </div>
        ) : null}
      </Card>

      {draft ? (
        <>
          <Card>
            <CardHeader
              title="2. Periksa hasil pembacaan"
              subtitle={
                kind === "surat-keluar"
                  ? "Dokumen terbaca sebagai surat keluar. Rincian acara dalam surat diusulkan sekaligus sebagai agenda rapat terkait."
                  : kind === "materi-rapat"
                    ? "Dokumen terbaca sebagai bahan pertemuan. Pendaftaran membuat agenda rapat dan arsip dokumen."
                    : "Format dokumen belum dikenali otomatis. Pilih jenis pendaftaran lalu lengkapi isian secara manual."
              }
            />
            <div className="grid gap-3 p-4">
              {draft.missing.length ? (
                <Notice tone="warning" title="Isian belum terbaca">
                  {`Bagian berikut tidak ditemukan otomatis dan perlu diisi manual: ${draft.missing.join(", ")}.`}
                </Notice>
              ) : null}
              <Notice tone="info" title="Kualifikasi">
                {draft.notes.join(" ")}
              </Notice>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-kind">
                  Jenis pendaftaran
                </label>
                <select
                  id="import-kind"
                  className="sb-input"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as Kind)}
                >
                  <option value="surat-keluar">Surat keluar (+ agenda rapat bila ada rincian acara)</option>
                  <option value="materi-rapat">Bahan pertemuan (agenda rapat + arsip)</option>
                </select>
              </div>
            </div>
          </Card>

          {letterFieldsVisible ? (
            <Card>
              <CardHeader title="3a. Isian surat keluar" subtitle="Nomor resmi bersifat opsional; kebijakan penomoran dipegang Sekretariat." />
              <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-number">Nomor surat</label>
                  <input id="import-number" name="number" maxLength={100} className="sb-input" value={fields.number} onChange={(e) => set("number", e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-letter-date">Tanggal surat</label>
                  <input id="import-letter-date" name="letter_date" type="date" className="sb-input" value={fields.letterDate} onChange={(e) => set("letterDate", e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-assignee">Penanggung jawab</label>
                  <input id="import-assignee" name="assignee" required minLength={2} maxLength={120} className="sb-input" value={fields.assignee} onChange={(e) => set("assignee", e.target.value)} />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-subject">Hal/perihal</label>
                  <input id="import-subject" name="subject" required minLength={3} maxLength={300} className="sb-input" value={fields.subject} onChange={(e) => set("subject", e.target.value)} />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-counterpart">Tujuan surat</label>
                  <input id="import-counterpart" name="counterpart" required minLength={2} maxLength={200} className="sb-input" value={fields.counterpart} onChange={(e) => set("counterpart", e.target.value)} />
                </div>
              </div>
            </Card>
          ) : null}

          {meetingFieldsVisible ? (
            <Card>
              <CardHeader
                title={letterFieldsVisible ? "3b. Agenda rapat terkait (opsional)" : "3. Isian agenda rapat"}
                subtitle="Kosongkan judul dan tanggal bila dokumen tidak merujuk acara."
              />
              <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className="sm:col-span-2 xl:col-span-3">
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-meeting-title">Nama rapat</label>
                  <input id="import-meeting-title" name="meeting_title" maxLength={300} className="sb-input" value={fields.meetingTitle} onChange={(e) => set("meetingTitle", e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-meeting-date">Tanggal</label>
                  <input id="import-meeting-date" name="meeting_date" type="date" className="sb-input" value={fields.meetingDate} onChange={(e) => set("meetingDate", e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-meeting-type">Jenis rapat</label>
                  <select id="import-meeting-type" name="meeting_type" className="sb-input" value={fields.meetingType} onChange={(e) => set("meetingType", e.target.value as FieldState["meetingType"])}>
                    <option value="pengurus">Rapat pengurus</option>
                    <option value="bidang">Rapat bidang</option>
                    <option value="anggota">Rapat anggota</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-time">Waktu</label>
                  <input id="import-time" name="time_label" maxLength={80} className="sb-input" value={fields.timeLabel} onChange={(e) => set("timeLabel", e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-location">Tempat</label>
                  <input id="import-location" name="location" maxLength={300} className="sb-input" value={fields.location} onChange={(e) => set("location", e.target.value)} />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-meeting-description">Pokok pembahasan</label>
                  <textarea id="import-meeting-description" name="meeting_description" maxLength={4000} rows={4} className="sb-input" value={fields.meetingDescription} onChange={(e) => set("meetingDescription", e.target.value)} />
                </div>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="4. Arsip dokumen" subtitle="PDF asli disimpan sebagai berkas arsip dengan status draf; finalisasi dilakukan di halaman Arsip Dokumen." />
            <div className="grid gap-3 p-4">
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-doc-title">Judul dokumen</label>
                <input id="import-doc-title" name="document_title" required minLength={3} maxLength={300} className="sb-input" value={fields.documentTitle} onChange={(e) => set("documentTitle", e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-ink2" htmlFor="import-doc-description">Keterangan</label>
                <textarea id="import-doc-description" name="document_description" maxLength={4000} rows={3} className="sb-input" value={fields.documentDescription} onChange={(e) => set("documentDescription", e.target.value)} />
              </div>
              <div>
                <button type="submit" disabled={pending} className="sb-btn sb-btn-primary">
                  {pending ? "Menyimpan…" : kind === "materi-rapat" ? "Daftarkan agenda rapat + arsip" : "Daftarkan surat + arsip"}
                </button>
              </div>
            </div>
          </Card>
        </>
      ) : null}
    </form>
  );
}
