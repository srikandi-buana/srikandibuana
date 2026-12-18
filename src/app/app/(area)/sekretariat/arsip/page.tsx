import type { Metadata } from "next";
import Link from "next/link";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  PageHeader,
  SummaryStrip,
} from "@/components/ui";
import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { formatDateID } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import {
  archiveHref,
  loadDocumentArchive,
  type ArchiveKind,
  type ArchiveRow,
  type QueryExecutor,
} from "@/lib/document-archive";

export const metadata: Metadata = { title: "Arsip Dokumen Terpusat" };

const KIND_LABEL: Record<ArchiveKind, string> = {
  dokumen: "Dokumen",
  surat: "Surat",
  notulen: "Notulen",
  berkas: "Berkas",
};

const KIND_TONE: Record<ArchiveKind, Tone> = {
  dokumen: "info",
  surat: "accent",
  notulen: "neutral",
  berkas: "warning",
};

function ResultsTable({ rows }: { rows: ArchiveRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.08em] text-muted">
            <th className="px-4 py-2 font-semibold">Jenis</th>
            <th className="px-4 py-2 font-semibold">Referensi</th>
            <th className="px-4 py-2 font-semibold">Judul / Perihal</th>
            <th className="px-4 py-2 font-semibold">Kategori</th>
            <th className="px-4 py-2 font-semibold">Tanggal</th>
            <th className="px-4 py-2 font-semibold">Pemilik / Pengampu</th>
            <th className="px-4 py-2 font-semibold">Status</th>
            <th className="px-4 py-2 font-semibold">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.kind}-${row.targetId ?? row.referenceNo ?? row.title}`} className="border-b border-line/60 last:border-0">
              <td className="px-4 py-2"><Badge tone={KIND_TONE[row.kind]}>{KIND_LABEL[row.kind]}</Badge></td>
              <td className="px-4 py-2 font-mono text-[10px] text-muted2">{row.referenceNo ?? "—"}</td>
              <td className="px-4 py-2">
                <div className="text-ink2">{row.title}</div>
                {row.meta ? <div className="text-[10px] text-muted">{row.meta}</div> : null}
              </td>
              <td className="px-4 py-2 text-ink2">{row.category}</td>
              <td className="px-4 py-2 text-ink2">{row.date ? formatDateID(row.date, "short") : "—"}</td>
              <td className="px-4 py-2 text-muted2">{row.owner || "—"}</td>
              <td className="px-4 py-2">
                <span className="inline-flex flex-wrap items-center gap-1">
                  <Badge tone="neutral">{row.status}</Badge>
                  {row.fileCount > 0 ? <span className="text-[9px] text-muted2">{row.fileCount} berkas</span> : null}
                </span>
              </td>
              <td className="px-4 py-2">
                <Link href={archiveHref(row)} className="sb-btn sb-btn-outline !h-7 !px-2 !text-[10px]">Buka</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ArsipTerpusatPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; jenis?: string; tahun?: string }>;
}) {
  const identity = await requireIdentity("secretariat:read");
  const params = await searchParams;
  const sql = getV9Sql();
  const executor: QueryExecutor = async (strings, ...values) => ({
    rows: rowsFromResult<Record<string, unknown>>(await sql(strings, ...values)),
  });

  const q = String(params?.q ?? "").trim().slice(0, 120);
  const jenisRaw = String(params?.jenis ?? "").trim();
  const jenis = (["dokumen", "surat", "notulen", "berkas"] as const).includes(jenisRaw as ArchiveKind)
    ? (jenisRaw as ArchiveKind)
    : "";
  const tahunRaw = String(params?.tahun ?? "").trim();
  const tahun = /^\d{4}$/.test(tahunRaw) ? Number(tahunRaw) : null;

  let result: Awaited<ReturnType<typeof loadDocumentArchive>> | null = null;
  let unavailable = false;
  try {
    result = await loadDocumentArchive(
      executor,
      { organizationId: identity.organizationId, q, kind: jenis, year: tahun },
      {
        userId: identity.userId,
        field: identity.field ?? null,
        filesRead: can(identity, "files:read"),
        filesManage: can(identity, "files:manage"),
      },
    );
  } catch (reason) {
    unavailable = true;
    console.warn("[document-archive] archive unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Arsip dokumen terpusat"
        description="Indeks dan pencarian lintas sumber — dokumen register, surat masuk/keluar, notulen rapat, dan berkas Pusat Berkas — dalam satu tempat."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/app/sekretariat/dokumen" className="sb-btn sb-btn-outline">Register dokumen</Link>
            <Badge tone={unavailable ? "warning" : "success"}>{unavailable ? "Sumber data tidak tersedia" : "Indeks terhubung"}</Badge>
          </div>
        }
      />

      {unavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Indeks arsip belum dapat dimuat">
            Sumber data arsip sedang tidak tersedia. Hasil pencarian disembunyikan sampai koneksi pulih.
          </Notice>
        </div>
      ) : null}

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label htmlFor="q" className="text-[11px] font-semibold text-ink2">Cari</label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          maxLength={120}
          placeholder="Judul, nomor, referensi, atau keterangan…"
          className="h-8 w-64 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2"
        />
        <label htmlFor="jenis" className="text-[11px] font-semibold text-ink2">Jenis</label>
        <select id="jenis" name="jenis" defaultValue={jenis} className="h-8 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2">
          <option value="">Semua jenis</option>
          <option value="dokumen">Dokumen</option>
          <option value="surat">Surat</option>
          <option value="notulen">Notulen</option>
          <option value="berkas">Berkas</option>
        </select>
        <label htmlFor="tahun" className="text-[11px] font-semibold text-ink2">Tahun</label>
        <input
          id="tahun"
          name="tahun"
          defaultValue={tahunRaw}
          inputMode="numeric"
          pattern="\d{4}"
          maxLength={4}
          placeholder="Semua"
          className="h-8 w-20 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2"
        />
        <button type="submit" className="sb-btn sb-btn-primary">Cari arsip</button>
      </form>

      {result ? (
        <>
          <div className="mt-4">
            <SummaryStrip
              title="Hasil indeks arsip"
              subtitle={`${result.rows.length} baris ditampilkan${q ? ` untuk pencarian "${q}"` : ""}${tahun ? ` · tahun ${tahun}` : ""}.`}
              items={[
                { label: "Dokumen", value: String(result.counts.dokumen), note: "Register dokumen sekretariat", href: "#hasil", action: "Lihat hasil" },
                { label: "Surat", value: String(result.counts.surat), note: "Surat masuk & keluar", href: "#hasil", action: "Lihat hasil" },
                { label: "Notulen", value: String(result.counts.notulen), note: "Notulen rapat", href: "#hasil", action: "Lihat hasil" },
                { label: "Berkas", value: String(result.counts.berkas), note: "Sesuai lingkup kewenangan", href: "#hasil", action: "Lihat hasil" },
              ]}
            />
          </div>

          {result.truncated ? (
            <div className="mt-4">
              <Notice tone="info" title="Hasil dipotong">
                Lebih dari 100 baris cocok. Persempit pencarian dengan kata kunci, jenis, atau tahun untuk melihat sisanya.
              </Notice>
            </div>
          ) : null}

          <div id="hasil" className="mt-6">
            <Card>
              <CardHeader
                title="Indeks arsip"
                subtitle="Diurut dari yang terbaru. Kolom tautan membuka halaman sumber masing-masing."
              />
              {result.rows.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="Tidak ada hasil"
                    body="Tidak ada arsip yang cocok dengan pencarian ini. Coba kata kunci lain, lepas filter jenis/tahun, atau pastikan Anda memiliki kewenangan membaca sumbernya."
                  />
                </div>
              ) : (
                <ResultsTable rows={result.rows} />
              )}
            </Card>
          </div>
        </>
      ) : null}

      <div className="mt-6">
        <Card>
          <CardHeader title="Kontrol indeks" />
          <div className="space-y-2 px-4 pb-4 text-[11px] text-muted">
            <p>Indeks menggabungkan empat sumber: <strong>dokumen register</strong> (dengan jumlah berkas revisi), <strong>surat masuk/keluar</strong>, <strong>notulen rapat</strong>, dan <strong>berkas Pusat Berkas</strong> yang berada dalam lingkup kewenangan Anda.</p>
            <p>Berkas pribadi (lingkup diri sendiri) hanya tampil untuk pemiliknya; berkas bidang mengikuti bidang Anda; berkas organisasi membutuhkan izin baca berkas. Lampiran yang melekat pada dokumen yang belum final/publik tetap tampil lewat entri dokumennya, bukan sebagai berkas ganda.</p>
            <p>Pencarian bersifat literal (kata % dan _ dicari apa adanya) dan mencakup judul, nomor, referensi, serta keterangan/notulen. Arsip bersifat baca — pengelolaan dilakukan di halaman sumber masing-masing.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
