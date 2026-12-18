import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDownLeft, ArrowUpRight, CalendarClock } from "lucide-react";
import { Badge, Card, CardHeader, Notice, PageHeader, SummaryStrip,
  EmptyInline,
} from "@/components/ui";
import { formatDateID } from "@/lib/format";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

export const metadata: Metadata = { title: "Agenda Surat & Ekspedisi" };

interface LetterRow {
  id: string;
  reference_no: string;
  direction: "masuk" | "keluar";
  number: string | null;
  subject: string;
  counterpart: string;
  date: string;
  status: "baru" | "diproses" | "selesai";
  assignee: string;
}

interface DispositionRow {
  id: string;
  disposition_no: number;
  assigned_label: string;
  instruction: string;
  due_date: string | null;
  status: "menunggu" | "dikerjakan" | "selesai";
  subject: string;
  reference_no: string;
}

const statusTone: Record<LetterRow["status"], "warning" | "info" | "success"> = {
  baru: "warning",
  diproses: "info",
  selesai: "success",
};

export default async function EkspedisiPage() {
  const identity = await requireIdentity("secretariat:read");
  let letters: LetterRow[];
  let dispositions: DispositionRow[];
  try {
  const sql = getV9Sql();
  const query = await sql`
    SELECT
      id::text AS id,
      reference_no,
      direction,
      number,
      subject,
      counterpart,
      letter_date::text AS date,
      status,
      assignee_label AS assignee
    FROM v9.secretariat_letters
    WHERE organization_id = ${identity.organizationId}
    ORDER BY letter_date DESC, created_at DESC
    LIMIT 500
  `;
  letters = rowsFromResult<LetterRow>(query);
  const dispositionQuery = await sql`
    SELECT
      disposition.id::text AS id,
      disposition.disposition_no,
      disposition.assigned_label,
      disposition.instruction,
      disposition.due_date::text AS due_date,
      disposition.status,
      letter.subject,
      letter.reference_no
    FROM v9.secretariat_letter_dispositions AS disposition
    INNER JOIN v9.secretariat_letters AS letter ON letter.id = disposition.letter_id
    WHERE disposition.organization_id = ${identity.organizationId}
      AND disposition.status <> 'selesai'
    ORDER BY disposition.due_date ASC NULLS LAST, disposition.disposed_at ASC
    LIMIT 100
  `;
  dispositions = rowsFromResult<DispositionRow>(dispositionQuery);
  } catch {
    console.warn("[secretariat-expedition] Register unavailable");
    return <div className="pb-10"><PageHeader eyebrow="Sekretariat" title="Pemantauan surat tidak dapat dimuat" description="Data gagal dibaca, bukan berarti register kosong." /><Notice tone="danger" title="Koneksi register gagal"><a href="/app/sekretariat/ekspedisi" className="underline">Muat ulang</a> untuk mencoba kembali.</Notice></div>;
  }
  const keluar = letters.filter((letter) => letter.direction === "keluar");
  const masuk = letters.filter((letter) => letter.direction === "masuk");
  const perluTindak = letters.filter((letter) => letter.status !== "selesai");

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Agenda surat & ekspedisi"
        description="Pemantauan maksimal 500 surat terbaru dari register Sekretariat. Status proses bukan bukti pengiriman atau penerimaan surat oleh tujuan."
        actions={<Link href="/app/sekretariat/surat" className="sb-btn sb-btn-outline">Buka register surat</Link>}
      />

      <div id="register-ekspedisi" className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Agenda ekspedisi — surat keluar" subtitle={`${keluar.length} catatan · diurutkan menurut tanggal`} />
          {keluar.length ? (
            <div className="divide-y divide-line">
              {keluar.map((letter) => (
                <div key={letter.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-ink">{letter.subject}</div>
                      <div className="mt-0.5 text-[11px] text-muted">Tujuan {letter.counterpart}</div>
                    </div>
                    <Badge tone={statusTone[letter.status]}>{letter.status}</Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10.5px] text-muted2">
                    <span>{letter.number ?? letter.reference_no}</span>
                    <span>{formatDateID(letter.date, "short")}</span>
                    <span>PIC {letter.assignee}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyInline>
              Belum ada surat keluar yang terdaftar.
            </EmptyInline>
          )}
        </Card>

        <Card>
          <CardHeader title="Tindak lanjut — surat masuk" subtitle={`${masuk.length} catatan · disposisi dan tindak lanjut`} />
          {masuk.length ? (
            <div className="divide-y divide-line">
              {masuk.map((letter) => (
                <div key={letter.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-ink">{letter.subject}</div>
                      <div className="mt-0.5 text-[11px] text-muted">Dari {letter.counterpart}</div>
                    </div>
                    <Badge tone={statusTone[letter.status]}>{letter.status}</Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-muted2">
                    <span className="font-mono">{letter.number ?? letter.reference_no}</span>
                    <span>Diterima {formatDateID(letter.date, "short")}</span>
                    <span>PIC {letter.assignee}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyInline>
              Belum ada surat masuk yang terdaftar.
            </EmptyInline>
          )}
        </Card>
      </div>

      <div id="tenggat-disposisi" className="mt-5">
        <Card>
          <CardHeader
            title="Tenggat disposisi"
            subtitle={`${dispositions.length} disposisi belum selesai · diurutkan menurut batas waktu`}
            action={<Link href="/app/sekretariat/surat" className="font-semibold text-primary-700 hover:underline">Kelola disposisi</Link>}
          />
          {dispositions.length ? (
            <div className="divide-y divide-line">
              {dispositions.map((item) => {
                const today = new Date().toISOString().slice(0, 10);
                const terlambat = item.due_date !== null && item.due_date < today;
                return (
                  <div key={item.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-ink">
                          #{item.disposition_no} → {item.assigned_label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted">{item.subject}</div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-muted2">{item.instruction}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.due_date ? (
                          <Badge tone={terlambat ? "danger" : "neutral"}>
                            Tenggat {formatDateID(item.due_date, "short")}{terlambat ? " · terlambat" : ""}
                          </Badge>
                        ) : null}
                        <Badge tone={item.status === "dikerjakan" ? "info" : "warning"}>{item.status}</Badge>
                      </div>
                    </div>
                    <div className="mt-1.5 font-mono text-[10.5px] text-muted2">{item.reference_no}</div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyInline>
              Belum ada disposisi yang menunggu tindak lanjut.
            </EmptyInline>
          )}
        </Card>
      </div>

      <div className="mt-5">
        <Notice tone="info" title="Nomor surat dan referensi register">
          Referensi internal dibuat oleh sistem untuk pelacakan. Nomor surat resmi tetap dicatat
          sesuai ketentuan penomoran organisasi, bukan dihasilkan dari format yang belum disahkan.
        </Notice>
      </div>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-muted2">
        <CalendarClock size={13} />
        Register dan pemantauan ini memakai sumber surat yang sama. Bukti penyerahan, nomor resi, dan penerimaan belum dicatat pada halaman ini.
      </div>

      <SummaryStrip
        title="Ringkasan ekspedisi"
        subtitle="Angka ringkas dengan arah tindak lanjut — proses dari register surat di atas."
        items={[
          { label: "Surat keluar", value: keluar.length, note: "Agenda ekspedisi", href: "#register-ekspedisi", action: "Buka agenda ekspedisi" },
          { label: "Surat masuk", value: masuk.length, note: "Perlu disposisi", href: "#register-ekspedisi", action: "Proses tindak lanjut" },
          { label: "Tenggat disposisi", value: dispositions.length, note: "Belum selesai", href: "#tenggat-disposisi", action: "Buka tenggat disposisi" },
          { label: "Belum selesai", value: perluTindak.length, note: "Baru atau diproses", href: "/app/sekretariat/surat", action: "Buka register surat" },
        ]}
      />
    </div>
  );
}
