// Generates compact Indonesian administrative-region JSON files from the
// @nusawilayah/data devDependency (Kepmendagri 2025 + PT Pos codes) into
// src/data/wilayah/. The four output files are committed so dev, tests and
// production builds are deterministic without runtime dependencies; re-run
// this script (npm run data:wilayah) when the upstream dataset changes.
//
// Output shapes (arrays keep the payloads small):
//   provinsi.json  [ [kode, nama], ... ]
//   kabupaten.json [ [kode, nama, kodeInduk], ... ]
//   kecamatan.json [ [kode, nama, kodeInduk], ... ]
//   desa.json      [ [kode, nama, kodePos, kodeInduk], ... ]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../node_modules/@nusawilayah/data/dist/", import.meta.url));
const outDir = fileURLToPath(new URL("../src/data/wilayah/", import.meta.url));

const read = (rel) => JSON.parse(readFileSync(source + rel, "utf8"));
mkdirSync(outDir, { recursive: true });

const provinsi = read("provinsi.json");
const kabupaten = [];
const kecamatan = [];
const desa = [];

for (const [provCode] of provinsi) {
  for (const [kode, nama] of read(`kabupaten/${provCode}.json`)) {
    kabupaten.push([kode, nama, provCode]);
    for (const [kecCode, kecName] of read(`kecamatan/${kode}.json`)) {
      kecamatan.push([kecCode, kecName, kode]);
      for (const [desaCode, desaName, kodePos] of read(`desa/${kecCode}.json`)) {
        desa.push([desaCode, desaName, kodePos ?? "", kecCode]);
      }
    }
  }
}

const write = (name, data, label) => {
  writeFileSync(outDir + name, JSON.stringify(data));
  console.log(`${label}: ${data.length} entri → src/data/wilayah/${name}`);
};

write("provinsi.json", provinsi, "provinsi");
write("kabupaten.json", kabupaten, "kabupaten/kota");
write("kecamatan.json", kecamatan, "kecamatan");
write("desa.json", desa, "desa/kelurahan");
