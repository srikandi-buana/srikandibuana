import "server-only";

import provinsiJson from "@/data/wilayah/provinsi.json";
import kabupatenJson from "@/data/wilayah/kabupaten.json";
import kecamatanJson from "@/data/wilayah/kecamatan.json";
import desaJson from "@/data/wilayah/desa.json";

/**
 * Data wilayah administrasi Indonesia (Kepmendagri 2025 + kode pos PT Pos),
 * dikompak dari @nusawilayah/data oleh scripts/build-wilayah-data.mjs.
 * Bentuk berkas: [ [kode, nama, (kodePos,) kodeInduk], ... ].
 */
export interface WilayahOption {
  code: string;
  name: string;
  postalCode?: string;
}

const provinsi = (provinsiJson as string[][]).map(([code, name]) => ({ code, name }));
const kabupaten = (kabupatenJson as string[][]).map(([code, name, parent]) => ({ code, name, parent }));
const kecamatan = (kecamatanJson as string[][]).map(([code, name, parent]) => ({ code, name, parent }));
const desa = (desaJson as string[][]).map(([code, name, postalCode, parent]) => ({
  code,
  name,
  postalCode: postalCode || undefined,
  parent,
}));

type Row = { code: string; name: string; postalCode?: string; parent?: string };

function childrenOf(rows: Row[], parentCode: string): WilayahOption[] {
  return rows
    .filter((row) => row.parent === parentCode)
    .map((row) => ({ code: row.code, name: row.name, ...(row.postalCode ? { postalCode: row.postalCode } : {}) }));
}

export function listProvinces(): WilayahOption[] {
  return provinsi.map(({ code, name }) => ({ code, name }));
}

export function listRegencies(provinceCode: string): WilayahOption[] {
  return childrenOf(kabupaten, provinceCode);
}

export function listDistricts(regencyCode: string): WilayahOption[] {
  return childrenOf(kecamatan, regencyCode);
}

export function listVillages(districtCode: string): WilayahOption[] {
  return childrenOf(desa, districtCode);
}

export const WILAYAH_CODE_PATTERN = /^\d{2}(\.\d{2})*$/;
