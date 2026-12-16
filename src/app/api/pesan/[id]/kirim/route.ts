/**
 * /api/pesan/[id]/kirim — kirim pesan (teks + lampiran foto/dokumen).
 * Aturan bisnis di lib/pesan-kirim (peserta, blokir, permintaan pesan,
 * rate-limit, anti-spam). Pengirim selalu dari sesi.
 */
import { isAllowedFile, kirimPesan, type LampiranKirim } from "@/lib/pesan-kirim";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const contentType = request.headers.get("content-type") ?? "";
  let isi = "";
  let balasKeId: string | null = null;
  const lampiran: LampiranKirim[] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    isi = typeof form.get("isi") === "string" ? String(form.get("isi")) : "";
    balasKeId = typeof form.get("balasKe") === "string" && form.get("balasKe") ? String(form.get("balasKe")) : null;
    for (const nilai of form.getAll("lampiran")) {
      if (nilai && typeof nilai === "object" && "arrayBuffer" in nilai) {
        const file = nilai as File;
        const bolehAudio = /^audio\//.test(file.type) && file.size > 0 && file.size <= 3 * 1024 * 1024;
        if (!isAllowedFile(file) && !bolehAudio) {
          return jsonGagal(400, "Jenis berkas tidak didukung (gambar, audio, PDF, atau dokumen umum).", "lampiran");
        }
        lampiran.push({
          nama: file.name.slice(0, 180),
          mime: file.type || "application/octet-stream",
          bytes: Buffer.from(await file.arrayBuffer()),
        });
      }
    }
  } else {
    let body: { isi?: string; balasKe?: string | null };
    try {
      body = await request.json();
    } catch {
      return jsonGagal(400, "Isi permintaan tidak valid.");
    }
    isi = typeof body.isi === "string" ? body.isi : "";
    balasKeId = body.balasKe ?? null;
  }

  const hasil = await kirimPesan({
    userId: identity.userId,
    percakapanId: id,
    isi,
    balasKeId,
    lampiran,
    organizationId: identity.organizationId,
  });

  if (!hasil.ok) {
    const status = hasil.kode === "rate_limit" || hasil.kode === "spam"
      ? 429
      : hasil.kode === "lampiran"
        ? 503
        : hasil.kode === "bukan_peserta" || hasil.kode === "diblokir" || hasil.kode === "ditolak"
          ? 403
          : hasil.kode === "tidak_ditemukan"
            ? 404
            : 400;
    return jsonGagal(status, hasil.pesan, hasil.kode);
  }
  return jsonSukses({ pesanId: hasil.pesanId, status: hasil.status });
}
