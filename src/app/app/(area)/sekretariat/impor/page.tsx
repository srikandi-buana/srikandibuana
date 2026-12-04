import type { Metadata } from "next";
import { Notice, PageHeader } from "@/components/ui";
import { ImportClient } from "./import-client";

export const metadata: Metadata = {
  title: "Impor Dokumen — Sekretariat",
};

const MESSAGES: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
  created: { tone: "success", text: "Dokumen terimpor terdaftar. Periksa daftar surat, rapat, dan arsip dokumen." },
  invalid: { tone: "danger", text: "Isian impor tidak valid. Periksa kembali formulir dan berkas PDF." },
  duplicate: { tone: "warning", text: "Tidak didaftarkan: nomor surat sudah terdaftar untuk arah yang sama." },
  error: { tone: "danger", text: "Impor belum dapat disimpan. Periksa koneksi dan coba lagi." },
};

export default async function ImporDokumenPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; message?: string }>;
}) {
  const { result, message } = await searchParams;
  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Impor dokumen"
        description="Unggah PDF surat atau bahan pertemuan. Sistem membaca isinya dan menyiapkan draf isian untuk Anda periksa sebelum didaftarkan ke register surat, agenda rapat, dan arsip dokumen."
      />
      {result && MESSAGES[result] ? (
        <div className="mb-4">
          <Notice tone={MESSAGES[result].tone} title="Hasil impor">
            {message || MESSAGES[result].text}
          </Notice>
        </div>
      ) : null}
      <ImportClient />
    </div>
  );
}
