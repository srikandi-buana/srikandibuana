/** /api/pesan/preferensi — preferensi chat (bagian 08/09/10 Pengaturan). */
import { PREFERENSI_AWAL, muatPreferensi, simpanPreferensi, type PreferensiPesan } from "@/lib/pesan";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  return jsonSukses({ preferensi: await muatPreferensi(penjaga.identity.userId) });
}

export async function PUT(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;

  let body: Partial<PreferensiPesan>;
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }

  const izinkanBoolean = (v: unknown) => v === true || v === "true" || v === "on" || v === 1;
  const nilai: Partial<PreferensiPesan> = {};
  const boolKeys: (keyof PreferensiPesan)[] = [
    "tampilkanStatusOnline", "tampilkanTerakhirDilihat", "tandaBaca", "indikatorMengetik",
    "notifikasiPesan", "notifikasiGrup", "notifikasiPermintaan", "pratinjauPesan",
    "suaraNotifikasi", "emailRingkasan",
  ];
  for (const key of boolKeys) {
    if (key in body) (nilai as Record<string, unknown>)[key] = izinkanBoolean(body[key]);
  }
  if (typeof body.izinPermintaanPesan === "string" && ["semua", "diikuti", "tidak_ada"].includes(body.izinPermintaanPesan)) {
    nilai.izinPermintaanPesan = body.izinPermintaanPesan;
  }
  if (typeof body.izinPengikut === "string" && ["semua", "tidak_ada"].includes(body.izinPengikut)) {
    nilai.izinPengikut = body.izinPengikut;
  }

  const simpan = await simpanPreferensi(penjaga.identity.userId, nilai);
  return jsonSukses({ preferensi: simpan, dasar: PREFERENSI_AWAL });
}
