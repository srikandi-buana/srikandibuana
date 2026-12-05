"use client";

import { WorkflowGuide } from "@/components/workflow-guide";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Plus, ArrowRight, Inbox, Send, CheckCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  SummaryStrip,
  StatusBadge,
} from "@/components/ui";
import {
  Btn,
  Field,
  Modal,
  NoRows,
  SearchBox,
  SearchProvider,
  Select,
  Segmented,
  TextInput,
  useSearch,
  match,
} from "@/components/act";
import { formatDateID } from "@/lib/format";
import {
  advanceSecretariatLetter,
  registerSecretariatLetter,
} from "@/app/actions/secretariat-letters";

import { SecretariatLetterCorrection, LetterSubmitButton } from "@/components/secretariat-letter-correction";

type Direction = "masuk" | "keluar";
type LetterStatus = "baru" | "diproses" | "selesai";

export interface SecretariatLetter {
  id: string;
  reference_no: string;
  version: string;
  direction: Direction;
  number: string | null;
  subject: string;
  counterpart: string;
  date: string;
  status: LetterStatus;
  assignee: string;
  document_id: string | null;
}

export function SuratClient({
  initialRows,
  actorName,
  result,
  canWrite,
  canGenerateDocuments,
}: {
  initialRows: SecretariatLetter[];
  actorName: string;
  result?: string;
  canWrite: boolean;
  canGenerateDocuments: boolean;
}) {
  return (
    <SearchProvider>
      <Inner
        initialRows={initialRows}
        actorName={actorName}
        result={result}
        canWrite={canWrite}
        canGenerateDocuments={canGenerateDocuments}
      />
    </SearchProvider>
  );
}

function Inner({
  initialRows,
  actorName,
  result,
  canWrite,
  canGenerateDocuments,
}: {
  initialRows: SecretariatLetter[];
  actorName: string;
  result?: string;
  canWrite: boolean;
  canGenerateDocuments: boolean;
}) {
  const { q } = useSearch();
  const [statusFilter, setStatusFilter] = useState("semua");
  const [dir, setDir] = useState<Direction>("masuk");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SecretariatLetter | null>(null);
  useEffect(() => {
    if (result) { setOpen(false); setEditing(null); }
  }, [result, initialRows]);

  const counts = {
    masuk: initialRows.filter((letter) => letter.direction === "masuk").length,
    keluar: initialRows.filter((letter) => letter.direction === "keluar").length,
  };
  const baru = initialRows.filter((letter) => letter.status === "baru").length;
  const diproses = initialRows.filter((letter) => letter.status === "diproses").length;
  const selesai = initialRows.filter((letter) => letter.status === "selesai").length;

  const list = useMemo(
    () =>
      initialRows
        .filter((letter) => letter.direction === dir)
        .filter((letter) => statusFilter === "semua" || letter.status === statusFilter)
        .filter((letter) =>
          match(
            `${letter.reference_no} ${letter.number ?? ""} ${letter.subject} ${letter.counterpart} ${letter.assignee}`,
            q,
          ),
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [initialRows, dir, q, statusFilter],
  );

  const messages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
    created: { tone: "success", text: "Registrasi surat berhasil disimpan dan tercatat pada audit." },
    corrected: { tone: "success", text: "Koreksi register disimpan bersama audit. Naskah yang sudah dibuat tidak diubah otomatis." },
    "correction-blocked": { tone: "warning", text: "Koreksi tidak disimpan: data berubah, isian sama, atau surat sudah selesai. Muat ulang sebelum mencoba kembali." },
    updated: { tone: "success", text: "Status surat berhasil diperbarui." },
    duplicate: { tone: "danger", text: "Nomor surat ini sudah tercatat untuk arah surat yang sama." },
    transition: { tone: "warning", text: "Status telah berubah atau transisi yang diminta tidak diperbolehkan." },
    invalid: { tone: "danger", text: "Data registrasi tidak valid. Periksa kembali isian." },
    unavailable: { tone: "danger", text: "Organisasi belum tersedia untuk menyimpan registrasi." },
    error: { tone: "danger", text: "Perubahan belum tersimpan. Periksa koneksi dan coba kembali." },
  };

  return (
    <div className="pb-10">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="sb-label mb-1.5">Sekretariat</div>
          <h1 className="font-display text-[24px] leading-tight font-semibold text-ink sm:text-[27px]">
            Surat masuk &amp; keluar
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted">
            Registrasi surat, penanggung jawab tindak lanjut, dan status penyelesaian. Nomor surat
            resmi mengikuti ketentuan penomoran organisasi.
          </p>
        </div>
        {canWrite ? (
          <Btn
            variant="primary"
            icon={<Plus size={15} />}
            onClick={() => setOpen(true)}
          >
            Registrasi surat
          </Btn>
        ) : null}
      </header>

      <WorkflowGuide
        title={dir === "masuk" ? "Alur penanganan surat masuk" : "Alur penyiapan surat keluar"}
        summary={dir === "masuk" ? "Catat surat yang diterima, tetapkan penanggung jawab, lalu tutup tindak lanjutnya." : "Catat surat yang akan dikirim, susun naskah pada template, kemudian pantau status pengirimannya."}
        steps={dir === "masuk" ? [
          { title: "Registrasi", owner: "Sekretariat", detail: "Catat tanggal, nomor surat sumber bila tersedia, pengirim, perihal, dan PIC." },
          { title: "Tindak lanjut", owner: "PIC surat", detail: "Ubah status dari Baru menjadi Diproses saat pekerjaan mulai dilakukan." },
          { title: "Penyelesaian", owner: "PIC / Sekretariat", detail: "Tutup surat sebagai Selesai setelah tindak lanjut benar-benar selesai." },
        ] : [
          { title: "Registrasi", owner: "Sekretariat", detail: "Catat tujuan, perihal, tanggal, nomor resmi bila sudah ditetapkan, dan PIC." },
          { title: "Susun naskah", owner: "Penyusun", detail: "Buka template surat keluar dari baris register untuk membuat naskah terhubung." },
          { title: "Kirim & tutup", owner: "PIC surat", detail: "Perbarui status setelah surat dikirim dan tindak lanjutnya selesai." },
        ]}
        input={dir === "masuk" ? "Tanggal diterima, nomor pada surat (bila ada), pengirim, perihal, dan nama penanggung jawab tindak lanjut." : "Tanggal surat, tujuan/penerima, perihal, PIC, serta nomor resmi sesuai tata naskah organisasi."}
        output={dir === "masuk" ? "Baris register dengan referensi internal, PIC, dan status Baru → Diproses → Selesai." : "Baris register dan referensi internal. Naskah resmi dibuat terpisah melalui template dan ditautkan ke surat."}
        note="Referensi internal bukan nomor surat resmi. Sistem tidak mengarang nomor surat; naskah yang sudah dibuat juga tidak berubah otomatis saat data register dikoreksi."
      />

      {result && messages[result] ? (
        <div
          role="status"
          className={`mb-4 rounded-[10px] border px-4 py-3 text-[12.5px] ${
            messages[result].tone === "success"
              ? "border-[#cbdcc1] bg-[#f2f7ee] text-[#38571a]"
              : messages[result].tone === "danger"
                ? "border-[#ecc9c3] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"
                : "border-line bg-paper text-ink2"
          }`}
        >
          {messages[result].text}
        </div>
      ) : null}

      <div id="daftar-surat" className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Direction>
          label="Arah surat"
          value={dir}
          onChange={setDir}
          options={[
            { key: "masuk", label: "Masuk", count: counts.masuk },
            { key: "keluar", label: "Keluar", count: counts.keluar },
          ]}
        />
        <label className="text-xs text-muted">Status surat
          <select aria-label="Status surat" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="sb-input ml-2 min-h-11">
            <option value="semua">Semua status</option><option value="baru">Baru</option><option value="diproses">Diproses</option><option value="selesai">Selesai</option>
          </select>
        </label>
        <SearchBox placeholder="Cari nomor, perihal, pengirim…" className="w-full sm:w-[320px]" />
      </div>

      <Card className="mt-4">
        <CardHeader
          title={dir === "masuk" ? "Surat masuk" : "Surat keluar"}
          subtitle="Maksimal 500 surat terbaru · pencarian dan ringkasan mengikuti data yang dimuat"
          action={<Badge tone="neutral">{list.length} baris</Badge>}
        />
        <div className="sb-scroll hidden md:block">
          <table className="sb-table min-w-[930px]">
            <thead>
              <tr>
                <th>Nomor / referensi</th>
                <th>Perihal</th>
                <th>{dir === "masuk" ? "Pengirim" : "Tujuan"}</th>
                <th>Tanggal</th>
                <th>PIC</th>
                <th>Status</th>
                <th>Naskah / koreksi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((letter) => (
                <tr key={letter.id}>
                  <td className="whitespace-nowrap">
                    <div className="font-mono text-[11.5px] text-muted">
                      {letter.number ?? "Nomor resmi belum diisi"}
                    </div>
                    <div className="mt-1 font-mono text-[9.5px] text-muted2">{letter.reference_no}</div>
                  </td>
                  <td className="font-medium text-ink">{letter.subject}</td>
                  <td className="text-muted">{letter.counterpart}</td>
                  <td className="whitespace-nowrap text-muted">{formatDateID(letter.date, "short")}</td>
                  <td>{letter.assignee}</td>
                  <td>
                    {canWrite && letter.status !== "selesai" ? (
                      <form action={advanceSecretariatLetter}>
                        <input type="hidden" name="id" value={letter.id} />
                        <input
                          type="hidden"
                          name="next"
                          value={letter.status === "baru" ? "diproses" : "selesai"}
                        />
                        <button
                          type="submit"
                          title={
                            letter.status === "baru"
                              ? "Tandai sedang diproses"
                              : "Tandai selesai"
                          }
                          className="inline-flex min-h-[32px] items-center rounded-full transition hover:opacity-80"
                        >
                          <StatusBadge
                            status={
                              letter.status === "baru"
                                ? "Baru"
                                : letter.status === "diproses"
                                  ? "Diproses"
                                  : "Selesai"
                            }
                          />
                        </button>
                      </form>
                    ) : (
                      <StatusBadge
                        status={
                          letter.status === "baru"
                            ? "Baru"
                            : letter.status === "diproses"
                              ? "Diproses"
                              : "Selesai"
                        }
                      />
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    {canWrite && letter.status !== "selesai" ? <button type="button" onClick={() => setEditing(letter)} className="mb-2 block min-h-11 font-semibold text-primary-700">Koreksi data</button> : null}
                    {canGenerateDocuments && letter.direction === "keluar" ? (
                      <Link
                        href={"/app/sekretariat/template/TPL-KEL?source_letter_id=" + letter.id}
                        className="font-semibold text-primary-700 hover:underline"
                      >
                        {letter.document_id ? "Buka naskah" : "Susun naskah"}
                      </Link>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-line md:hidden">
          {list.map(letter => <article key={letter.id} className="min-w-0 break-words p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">{letter.subject}</h2><Badge tone={letter.status === "selesai" ? "success" : "warning"}>{letter.status}</Badge></div>
            <p className="mt-1 text-xs text-muted">{letter.counterpart} · {formatDateID(letter.date, "short")}</p>
            <p className="mt-1 text-xs text-muted">{letter.number ?? "Nomor resmi belum diisi"} · {letter.reference_no}</p>
            <p className="mt-1 text-xs">PIC {letter.assignee}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canWrite && letter.status !== "selesai" ? <>
                <button type="button" onClick={() => setEditing(letter)} className="sb-btn sb-btn-outline min-h-11">Koreksi data</button>
                <form action={advanceSecretariatLetter}><input type="hidden" name="id" value={letter.id} /><input type="hidden" name="next" value={letter.status === "baru" ? "diproses" : "selesai"} /><LetterSubmitButton>{letter.status === "baru" ? "Mulai proses" : "Tandai selesai"}</LetterSubmitButton></form>
              </> : null}
              {canGenerateDocuments && letter.direction === "keluar" ? <Link href={"/app/sekretariat/template/TPL-KEL?source_letter_id=" + letter.id} className="sb-btn sb-btn-outline min-h-11">{letter.document_id ? "Buka naskah" : "Susun naskah"}</Link> : null}
            </div>
          </article>)}
        </div>
        {list.length === 0 ? <NoRows q={q} /> : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-4 py-2.5">
          <Badge tone="neutral">Nomor resmi tidak diada-adakan</Badge>
          <span className="text-[11px] text-muted">
            Referensi REG dibuat sistem; nomor surat resmi dapat diisi sesuai aturan organisasi.
          </span>
        </div>
      </Card>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Koreksi register surat" description="Perubahan memerlukan alasan dan tercatat dalam riwayat.">
        {editing ? <SecretariatLetterCorrection key={editing.id + editing.version} letter={editing} /> : null}
      </Modal>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Registrasi surat ${dir}`}
        description="Registrasi internal dibuat otomatis. Nomor resmi boleh diisi setelah diverifikasi."
        footer={
          <>
            <Btn variant="ghost" onClick={() => setOpen(false)}>Batal</Btn>

          </>
        }
      >
        <form id="secretariat-letter-form" action={registerSecretariatLetter} className="space-y-3">
          <input type="hidden" name="direction" value={dir} />
          <Field label="Perihal" required>
            {(id) => (
              <TextInput
                id={id}
                name="subject"
                required
                maxLength={300}
                placeholder="mis. Undangan rapat koordinasi desa"
              />
            )}
          </Field>
          <Field label={dir === "masuk" ? "Pengirim" : "Tujuan"} required>
            {(id) => (
              <TextInput
                id={id}
                name="counterpart"
                required
                maxLength={200}
                placeholder="mis. Dinas Pertanian Kab. Temanggung"
              />
            )}
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nomor surat resmi" hint="Isi setelah nomor diterima atau ditetapkan">
              {(id) => (
                <TextInput
                  id={id}
                  name="number"
                  maxLength={100}
                  placeholder="mis. 012/KWT-SB/XI/2026"
                />
              )}
            </Field>
            <Field label="Penanggung jawab" required>
              {(id) => (
                <Select id={id} name="assignee" defaultValue={actorName}>
                  {[actorName, "Sekretaris", "Ketua", "Bendahara", "Bidang Usaha", "Bidang Pertanian"]
                    .filter((value, index, values) => values.indexOf(value) === index)
                    .map((value) => <option key={value} value={value}>{value}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <Field label="Tanggal surat" hint="Kosongkan untuk tanggal lokal organisasi hari ini; tanggal pencatatan sistem tetap tersimpan terpisah.">
            {(id) => <TextInput id={id} type="date" name="letter_date" min="1900-01-01" />}
          </Field>
          <p className="text-[11px] text-muted2">Setiap pencatatan dan perubahan status masuk ke riwayat perubahan. Status selesai bukan bukti surat telah diterima tujuan; catat bukti penyerahan melalui prosedur organisasi.</p>
          <LetterSubmitButton>Simpan registrasi</LetterSubmitButton>
        </form>
      </Modal>

      <SummaryStrip
        title="Ringkasan surat"
        subtitle="Angka ringkas dengan arah tindak lanjut — proses dari daftar surat di atas."
        items={[
          { label: "Surat masuk", value: counts.masuk, note: "Catatan arah masuk", href: "#daftar-surat", action: "Tinjau surat masuk" },
          { label: "Surat keluar", value: counts.keluar, note: "Catatan arah keluar", href: "#daftar-surat", action: "Tinjau surat keluar" },
          { label: "Perlu ditindak", value: baru, note: "Status baru, belum diproses", href: "#daftar-surat", action: "Proses surat baru" },
          { label: "Selesai", value: selesai, note: `${diproses} sedang diproses`, href: "#daftar-surat", action: "Periksa surat selesai" },
        ]}
      />
    </div>
  );
}
