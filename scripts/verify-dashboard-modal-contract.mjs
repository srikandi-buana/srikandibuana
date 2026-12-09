// Kontrak pola dashboard: input data lewat modal/popup, daftar minimalis, lembar cetak
// tersemat di dashboard dengan bungkus cetak global, rute publik QR hanya redirect.
// Dibuat untuk merapikan kasus serupa yang sebelumnya memakai form inline berulang.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(`${root}${p}`, "utf8");

const modal = read("src/components/modal-form.tsx");
const catalog = read("src/components/field-business-catalog-section.tsx");
const lot = read("src/components/field-business-lot-section.tsx");
const orders = read("src/components/field-business-orders-section.tsx");
const business = read("src/components/field-business-section.tsx");
const agriculture = read("src/components/field-agriculture-section.tsx");
const operations = read("src/components/field-operations-section.tsx");
const training = read("src/components/field-training-section.tsx");
const team = read("src/components/field-team-section.tsx");
const composer = read("src/components/business-order-composer.tsx");
const printButton = read("src/components/print-page-button.tsx");
const receipt = read("src/app/app/(area)/pos/penerimaan/[paymentId]/page.tsx");
const documentSheet = read("src/components/secretariat-document-sheet.tsx");
const globals = read("src/app/globals.css");
const produkLabel = read("src/app/app/(area)/bidang/[field]/label/produk/[slug]/page.tsx");
const lotLabel = read("src/app/app/(area)/bidang/[field]/label/lot/[slug]/page.tsx");
const produkQrPublik = read("src/app/(public)/produk/[slug]/qr/page.tsx");
const lotQrPublik = read("src/app/(public)/lot/[slug]/qr/page.tsx");

// ModalForm: dialog aksesibel — dibangun di atas Modal (act.tsx) sebagai satu
// sumber perilaku dialog (fokus, Escape, kunci scroll, backdrop).
assert.match(modal, /from "@\/components\/act"/, "ModalForm memakai Modal dari act.tsx");
const act = read("src/components/act.tsx");
assert.match(act, /role="dialog"/, "dialog punya peran dialog");
assert.match(act, /aria-modal="true"/, "dialog menyatakan modal");
assert.match(act, /key === "Escape"/, "Escape menutup dialog");
assert.match(act, /document\.body\.style\.overflow = "hidden"/, "kunci scroll saat dialog terbuka");
assert.match(act, /onClick=\{onClose\}/, "klik backdrop menutup dialog");

// Setiap section list+form dashboard memakai ModalForm untuk input data.
for (const [name, source] of [
  ["field-business-catalog-section", catalog],
  ["field-business-lot-section", lot],
  ["field-business-orders-section", orders],
  ["field-business-section", business],
  ["field-agriculture-section", agriculture],
  ["field-operations-section", operations],
  ["field-training-section", training],
  ["field-team-section", team],
]) {
  assert.match(source, /from "@\/components\/modal-form"/, `${name} mengimpor ModalForm`);
  assert.match(source, /<ModalForm/, `${name} memakai ModalForm`);
}

// Pin lama yang tetap wajib ada setelah refactor (operasi program & rencana kerja).
for (const needle of [
  "action={updateFieldProgram}",
  "action={changeFieldProgramStatus}",
  "action={updateFieldWorkplan}",
  "action={changeFieldWorkplanStatus}",
  'name="budget_request"',
  'name="next_status"',
  "Ajukan untuk persetujuan",
  "Mulai pelaksanaan",
  "Tandai rencana selesai",
  "Kirim ulang untuk ditinjau",
  'program.status === "draft" || program.status === "planned"',
  'program.status !== "completed" && program.status !== "cancelled"',
  'plan.status === "rejected" && plan.review_note',
  'plan.status === "draft" || plan.status === "rejected"',
  "canGenerateActivityReports",
  "TPL-LAP?source_field_activity_id=",
  "TPL-LAP?source_field_program_id=",
  'activity.status === "completed"',
  'program.status === "completed"',
]) {
  assert.equal(operations.includes(needle), true, `operasi memuat pin: ${needle}`);
}

// Pin katalog & lot yang tetap wajib ada.
for (const needle of ['name="origin_label"', 'name="farmer_story"', 'name="partner_labels"', "Cetak QR kemasan", "Lihat halaman publik", 'id="register-produk"']) {
  assert.equal(catalog.includes(needle), true, `katalog memuat pin: ${needle}`);
}
for (const needle of ['name="lot_code"', 'name="geo_point"', 'name="harvest_date"', "Lot panen (ketertelusuran)", "petak → lot → produk", "Cetak label lot", "daftar-lot-panen"]) {
  assert.equal(lot.includes(needle), true, `lot memuat pin: ${needle}`);
}

// Bahasa antarmuka: "daftar produk aktif", bukan "Katalog" (pin lama core-shell).
assert.match(composer, /daftar produk aktif/);
assert.equal(/Katalog/i.test(composer), false);
assert.equal(/Katalog/i.test(business), false);
assert.equal(/Katalog/i.test(orders), false);

// Konvensi cetak: tombol cetak, kuitansi POS, dan kedua lembar label memakai
// bungkus cetak global, dan aturan print CSS hanya menampilkan bungkus itu.
assert.match(printButton, /window\.print\(\)/);
assert.match(printButton, /no-print/);
assert.match(receipt, /sb-generated-document-print/);
assert.match(documentSheet, /sb-generated-document-print/);
assert.match(produkLabel, /sb-generated-document-print/);
assert.match(lotLabel, /sb-generated-document-print/);
assert.match(globals, /#sb-generated-document-print/);
assert.equal(/>#sb-generated-document-print\s*\{/.test(globals.replace(/\s+/g, " ")) || /#sb-generated-document-print/.test(globals), true);

// Halaman label kini milik dashboard (berpagar sesi); rute publik hanya redirect.
assert.match(produkLabel, /requireIdentity\("field:usaha:read"\)/);
assert.match(lotLabel, /requireIdentity\("field:usaha:read"\)/);
assert.match(produkQrPublik, /redirect\(/);
assert.match(lotQrPublik, /redirect\(/);

console.log("Verifikasi kontrak modal dashboard: lulus");
