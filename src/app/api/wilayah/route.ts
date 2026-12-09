import { NextResponse } from "next/server";
import {
  listDistricts,
  listProvinces,
  listRegencies,
  listVillages,
  WILAYAH_CODE_PATTERN,
  type WilayahOption,
} from "@/lib/wilayah";

export const runtime = "nodejs";

const EMPTY: WilayahOption[] = [];

/**
 * Daftar wilayah administrasi untuk formulir alamat lengkap (dropdown
 * bertingkat gaya alamat pengiriman). Data statis Kepmendagri 2025 + kode
 * pos — aman di-cache lama.
 *
 * GET /api/wilayah?level=provinces
 * GET /api/wilayah?level=regencies&parent=<kode provinsi>
 * GET /api/wilayah?level=districts&parent=<kode kabupaten/kota>
 * GET /api/wilayah?level=villages&parent=<kode kecamatan>
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const level = params.get("level") ?? "";
  const parent = params.get("parent") ?? "";

  let items: WilayahOption[] = EMPTY;
  if (level === "provinces") {
    items = listProvinces();
  } else if (level === "regencies" || level === "districts" || level === "villages") {
    if (!WILAYAH_CODE_PATTERN.test(parent)) {
      return NextResponse.json({ items: EMPTY }, { status: 400 });
    }
    items =
      level === "regencies"
        ? listRegencies(parent)
        : level === "districts"
          ? listDistricts(parent)
          : listVillages(parent);
  } else {
    return NextResponse.json({ items: EMPTY }, { status: 400 });
  }

  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400" } },
  );
}
