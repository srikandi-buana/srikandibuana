import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  Notice,
  PageHeader,
} from "@/components/ui";
import { FinancePeriodControls } from "@/components/finance-period-controls";
import { FinanceYearEndClosing } from "@/components/finance-year-end-closing";
import {
  FinanceReportSigners,
  type SignerSeatValue,
  type SignerUserOption,
} from "@/components/finance-report-signers";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";

export const metadata: Metadata = { title: "Kontrol Akuntansi" };

const resultMessages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
  "signer-config-saved": { tone: "success", text: "Konfigurasi penandatangan laporan formal tersimpan." },
  "signer-config-invalid": { tone: "warning", text: "Isi label peran dan akun penandatangan untuk setiap kursi yang dipakai." },
  "signer-config-blocked": { tone: "danger", text: "Konfigurasi penandatangan belum dapat disimpan. Periksa koneksi atau log aplikasi." },
};

const implementedControls = [
  {
    title: "Validasi jurnal berpasangan",
    detail: "Saat pengajuan dan posting, database memeriksa minimal dua baris, akun aktif dan dapat diposting, total debit-kredit seimbang dan positif, serta total header cocok dengan rincian jurnal.",
  },
  {
    title: "Pemisahan pembuat dan pemeriksa",
    detail: "Jurnal tidak dapat disetujui oleh pembuatnya sendiri. Tindakan persetujuan memerlukan identitas pemeriksa yang berbeda.",
  },
  {
    title: "Alur status terkendali",
    detail: "Transisi dibatasi: draf → diajukan → disetujui atau ditolak; draf yang ditolak dapat dibuka kembali; hanya jurnal disetujui yang dapat diposting.",
  },
  {
    title: "Jurnal terposting tidak dapat diubah",
    detail: "Jurnal posted dan barisnya dilindungi. Koreksi dilakukan melalui jurnal pembalik, bukan mengedit atau menghapus histori.",
  },
  {
    title: "Jurnal penutup tahunan",
    detail: "Saldo pendapatan & beban ditutup ke Saldo Dana Operasional (3-1100) lewat satu jurnal TUTUP-YYYY per tahun, tepat satu per tahun, mengikuti alur persetujuan yang sama (penyetuju ≠ pembuat). Terpisah dari penguncian periode.",
  },
  {
    title: "Idempotensi dan presisi nominal",
    detail: "Idempotency key unik per organisasi disimpan di database. Kolom nominal memakai numeric(18,2), bukan floating-point.",
  },
  {
    title: "Perlindungan bagan akun",
    detail: "Kode dan sifat akun dikunci setelah dipakai dalam jurnal. Akun yang memiliki histori posted tidak dapat diarsipkan atau dihapus.",
  },
  {
    title: "Jejak audit",
    detail: "Setiap perubahan status jurnal tercatat otomatis bersama perubahan status, termasuk aktor, referensi, nilai, dan keputusan yang relevan.",
  },
  {
    title: "Lampiran bukti transaksi",
    detail: "Setiap jurnal dapat memuat bukti berkas (PDF/gambar/Word/Excel) atau tautan luar dengan keterangan. Bukti melekat pada jurnal, tidak dapat diubah, dan tidak dapat dilepas setelah jurnal terposting.",
  },
  {
    title: "Pengesahan laporan keuangan formal",
    detail: "Laporan diajukan dengan angka yang dibekukan sebagai snapshot, lalu ditandatangani penandatangan yang dikonfigurasi pengurus sesuai keputusan Bab 28. Setelah seluruh tanda tangan terkumpul, laporan berstatus sah dan angkanya tidak berubah.",
  },
];

export default async function KeuanganPengaturanPage({ searchParams }: {
  searchParams?: Promise<{ result?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const search = await searchParams;
  const result = search?.result ? resultMessages[search.result] : undefined;

  let signerUsers: SignerUserOption[] = [];
  let signerSeats: SignerSeatValue[] = [];
  try {
    const sql = getV9Sql();
    const [userResult, seatResult] = await Promise.all([
      sql`
        SELECT account.id::text AS id,
          COALESCE(person.full_name, account.email) AS name
        FROM v9.user_accounts AS account
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE account.organization_id = ${identity.organizationId}
        ORDER BY name
        LIMIT 200
      `,
      sql`
        SELECT position, role_label, signer_user_id::text AS signer_user_id
        FROM v9.finance_report_signers
        WHERE organization_id = ${identity.organizationId}
        ORDER BY position
      `,
    ]);
    signerUsers = rowsFromResult<SignerUserOption>(userResult);
    signerSeats = rowsFromResult<SignerSeatValue>(seatResult);
  } catch (reason) {
    console.warn("[finance-settings] Signer configuration unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title="Kontrol akuntansi"
        description="Ringkasan aturan yang benar-benar dijalankan sistem, beserta konfigurasi tata kelola laporan."
        actions={<Badge tone="success">Aturan sistem</Badge>}
      />

      {result ? <div className="mb-4"><Notice tone={result.tone} title="Kontrol akuntansi">{result.text}</Notice></div> : null}

      <FinanceReportSigners
        canConfigure={can(identity, "finance:journal:approve")}
        users={signerUsers}
        seats={signerSeats}
      />

      <FinancePeriodControls identity={identity} result={search?.result} />

      <FinanceYearEndClosing identity={identity} result={search?.result} />

      <div className="grid items-start gap-4 xl:grid-cols-[1.35fr_0.9fr]">
        <Card>
          <CardHeader
            title="Kontrol yang sudah diterapkan"
            subtitle="Dijalankan dan dijaga langsung oleh sistem"
            action={<ShieldCheck size={16} className="text-[var(--sb-success)]" />}
          />
          <div className="divide-y divide-line">
            {implementedControls.map((item) => (
              <article key={item.title} className="flex gap-3 px-4 py-3.5">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--sb-success-bg)] text-[var(--sb-success)]">
                  <CheckCircle2 size={15} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[12.5px] font-semibold text-ink">{item.title}</h2>
                    <Badge tone="success">Diterapkan</Badge>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{item.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Akses modul" />
            <div className="divide-y divide-line">
              <Link href="/app/keuangan/jurnal" className="flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper">
                Jurnal & persetujuan <ArrowRight size={13} />
              </Link>
              <Link href="/app/keuangan/bagan-akun" className="flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper">
                Bagan akun <ArrowRight size={13} />
              </Link>
              <Link href="/app/keuangan/neraca-saldo" className="flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper">
                Neraca saldo <ArrowRight size={13} />
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4">
        <Notice tone="warning" title="Status teknis ini bukan pengesahan kebijakan organisasi">
          Kontrol teknis ini menjaga integritas jurnal. Kontrol tersebut tidak menggantikan keputusan organisasi
          tentang bagan akun final, pengakuan pendapatan/beban, periode fiskal, dana terbatas, perpajakan,
          atau pengesahan laporan.
        </Notice>
      </div>
    </div>
  );
}
