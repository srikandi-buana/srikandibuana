/**
 * test-document-archive.mjs — Arsip Dokumen terpusat (langkah 34). Menguji
 * src/lib/document-archive.ts terhadap skema NYATA PGlite: indeks lintas
 * empat sumber (dokumen register + surat + notulen + berkas), pencarian
 * literal yang aman (escape %/_), filter jenis & tahun, jumlah berkas per
 * dokumen, dan aturan lingkup kewenangan berkas seperti halaman Pusat Berkas.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");

/* ── 1. Skema nyata + pemuat ── */
const db = new PGlite();
await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0006_secretariat_meetings_minutes_attendance.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0043_shared_cloudinary_file_service.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const { loadDocumentArchive, archiveHref, archiveLikePattern } = await import(moduleUrl(read("../src/lib/document-archive.ts")));
const executor = async (strings, ...params) => {
  const text = strings.reduce((acc, part, i) => acc + (i ? `$${i}` : "") + part, "");
  return { rows: (await db.query(text, params)).rows };
};
assert.equal(archiveLikePattern("100%_x"), "%100\\%\\_x%");
console.log("PASS 1/4 skema nyata (0005+0006+0008+0043) termuat + escape pola literal");

/* ── 2. Fikstur: dokumen+berkas revisi, surat, notulen, berkas ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const userA = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('sekretaris-arsip@example.test','x','active') RETURNING id")).rows[0].id;
const userB = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staf-arsip@example.test','x','active') RETURNING id")).rows[0].id;

const sha = "a".repeat(64);
const buatDokumen = (title, category, date, number, visibility, status) =>
  db.query(
    "INSERT INTO v9.secretariat_documents(organization_id,number,title,category,document_date,owner_label,visibility,status,created_by,finalized_by,finalized_at) VALUES($1,$2,$3,$4,$5,'Sekretariat',$6,$7,$8,$9,CASE WHEN $7='final' THEN now() ELSE NULL END) RETURNING id",
    [org, number, title, category, date, visibility, status, userA, status === "final" ? userA : null],
  ).then((r) => r.rows[0].id);
const buatBerkasDokumen = (documentId, revisionNo, fileName) =>
  db.query("INSERT INTO v9.secretariat_document_files(document_id,revision_no,file_name,mime_type,size_bytes,sha256,file_data,uploaded_by) VALUES($1,$2,$3,'application/pdf',1024,$4,decode('00','hex'),$5)", [documentId, revisionNo, fileName, sha, userA]);

const doc1 = await buatDokumen("Laporan Keuangan Semester I 2026", "Laporan", "2026-06-15", "001/LAP/2026", "internal", "final");
await buatBerkasDokumen(doc1, 1, "laporan-v1.pdf");
await buatBerkasDokumen(doc1, 2, "laporan-v2.pdf");
const doc2 = await buatDokumen("Nota Kesepahaman Koperasi 2027", "Publikasi", "2027-01-10", "002/MOU/2027", "publik", "draft");
const doc3 = await buatDokumen("Promo 100% Alat Tulis", "SOP", "2026-03-03", "003/SOP/2026", "internal", "draft");

await db.query("INSERT INTO v9.secretariat_letters(organization_id,direction,number,subject,counterpart,letter_date,assignee_label,created_by) VALUES($1,'masuk','005/UND/2026','Undangan Rapat Anggota Tahunan 2026','Dinas Koperasi','2026-05-01','Sekretaris',$2)", [org, userA]);

const rapat = (await db.query("INSERT INTO v9.secretariat_meetings(organization_id,title,meeting_type,meeting_date,location,status,completed_at,created_by) VALUES($1,'Rapat Anggota Tahunan 2026','anggota','2026-04-20','Aula','completed',now(),$2) RETURNING id", [org, userA])).rows[0].id;
await db.query("INSERT INTO v9.secretariat_minutes(meeting_id,status,opening_notes,discussion_notes,closing_notes,prepared_by_label,prepared_by,finalized_by,finalized_at) VALUES($1,'final','Dibuka pukul 09.00','Pembahasan laporan keuangan dan program 2027','Ditutup','Notulis Uji',$2,$2,now())", [rapat, userA]);

let assetUrut = 0;
const buatAset = (fileName, category, scopeKind, uploadedBy) => {
  assetUrut += 1;
  return db.query("INSERT INTO v9.file_assets(organization_id,uploaded_by,category,scope_kind,file_name,mime_type,size_bytes,sha256,cloudinary_asset_id,cloudinary_public_id,cloudinary_resource_type,cloudinary_version) VALUES($1,$2,$3,$4,$5,'application/pdf',2048,$6,$7,$8,'raw',1) RETURNING id", [org, uploadedBy, category, scopeKind, fileName, sha, `aset-uji-${assetUrut}`, `pub-uji-${assetUrut}`]).then((r) => r.rows[0].id);
};
const asetOrg = await buatAset("Panduan Operasional Koperasi.pdf", "Panduan", "organization", userA);
const asetPribadi = await buatAset("Catatan Pribadi Staf.txt", "Catatan", "self", userB);
// Aset yang melekat pada dokumen DRAFT — hanya tampil lewat entri dokumennya.
const asetDokumen = await buatAset("Draft MoU Mentah.docx", "Lampiran", "organization", userA);
await db.query("INSERT INTO v9.secretariat_document_files(document_id,revision_no,file_name,mime_type,size_bytes,sha256,file_data,uploaded_by,asset_id) VALUES($1,1,'draft-mou.docx','application/pdf',512,$2,decode('00','hex'),$3,$4)", [doc2, sha, userA, asetDokumen]);
console.log("PASS 2/4 fikstur: 3 dokumen (2 berkas+1 lampiran aset), 1 surat, 1 notulen, 2 berkas mandiri");

/* ── 3. Indeks gabungan + pencarian + filter ── */
const aksesA = { userId: userA, field: null, filesRead: true, filesManage: false };
const semua = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "", year: null }, aksesA);
assert.deepEqual(semua.counts, { dokumen: 3, surat: 1, notulen: 1, berkas: 1 }, "indeks gabungan lengkap; aset dokumen-draft & berkas pribadi tidak ikut");
const doc1Row = semua.rows.find((r) => r.title === "Laporan Keuangan Semester I 2026");
assert.match(doc1Row.referenceNo, /^DOC-\d{4}-\d{6}$/, "referensi dokumen DOC-YYYY-NNNNNN");
assert.match(doc1Row.meta, /001\/LAP\/2026/, "nomor surat/dokumen tampil di meta");
assert.equal(doc1Row.fileCount, 2, "jumlah berkas revisi terhitung");
assert.equal(doc1Row.kind, "dokumen");

const cariKeuangan = await loadDocumentArchive(executor, { organizationId: org, q: "keuangan", kind: "", year: null }, aksesA);
assert.equal(cariKeuangan.rows.length, 2, "pencarian 'keuangan' menyentuh judul dokumen + catatan notulen");
assert.deepEqual(cariKeuangan.rows.map((r) => r.kind).sort(), ["dokumen", "notulen"]);

const cariNomor = await loadDocumentArchive(executor, { organizationId: org, q: "005/UND", kind: "", year: null }, aksesA);
assert.equal(cariNomor.rows.length, 1);
assert.equal(cariNomor.rows[0].kind, "surat");

const cariLiteral = await loadDocumentArchive(executor, { organizationId: org, q: "100%", kind: "", year: null }, aksesA);
assert.equal(cariLiteral.rows.length, 1, "tanda % pengguna dicari literal, bukan wildcard");
assert.equal(cariLiteral.rows[0].title, "Promo 100% Alat Tulis");

const hanyaSurat = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "surat", year: null }, aksesA);
assert.equal(hanyaSurat.rows.length, 1);
assert.equal(hanyaSurat.rows[0].kind, "surat");

const tahun2026 = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "", year: 2026 }, aksesA);
assert.equal(tahun2026.rows.length, 5, "2026: doc1+doc3+surat+notulen+berkas (dibuat 2026)");
const tahun2027 = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "", year: 2027 }, aksesA);
assert.equal(tahun2027.rows.length, 1);
assert.equal(tahun2027.rows[0].title, "Nota Kesepahaman Koperasi 2027");
console.log("PASS 3/4 indeks: kueri bebas/angka/literal %, filter jenis & tahun, file_count benar");

/* ── 4. Lingkup kewenangan berkas + kawat halaman ── */
const tanpaBerkas = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "", year: null }, { ...aksesA, filesRead: false });
assert.equal(tanpaBerkas.counts.berkas, 0, "tanpa izin files:read cabang berkas kosong");
assert.equal(tanpaBerkas.counts.dokumen, 3, "sumber lain tetap tampil");

const aksesB = { userId: userB, field: null, filesRead: true, filesManage: false };
const milikB = await loadDocumentArchive(executor, { organizationId: org, q: "", kind: "berkas", year: null }, aksesB);
assert.deepEqual(milikB.rows.map((r) => r.title).sort(), ["Catatan Pribadi Staf.txt", "Panduan Operasional Koperasi.pdf"], "pemilik melihat berkas pribadinya + berkas organisasi");

const barisDokumen = semua.rows.find((r) => r.kind === "dokumen");
assert.equal(archiveHref(barisDokumen), `/app/sekretariat/dokumen/${barisDokumen.targetId}`);
assert.equal(archiveHref(semua.rows.find((r) => r.kind === "surat")), "/app/sekretariat/ekspedisi");
assert.equal(archiveHref(semua.rows.find((r) => r.kind === "notulen")), "/app/sekretariat/notulen");

const page = read("../src/app/app/(area)/sekretariat/arsip/page.tsx");
assert.match(page, /loadDocumentArchive/, "halaman memakai pemuat arsip");
assert.match(page, /requireIdentity\("secretariat:read"\)/, "halaman dijaga izin secretariat:read");
assert.match(read("../src/config/apps.ts"), /href: "\/app\/sekretariat\/arsip"/, "nav sekretariat memuat Arsip Terpusat");
assert.match(read("../src/app/app/(area)/sekretariat/dokumen/page.tsx"), /href="\/app\/sekretariat\/arsip"/, "register dokumen menautkan arsip terpusat");
console.log("PASS 4/4 lingkup berkas: self hanya pemilik, files:read wajib, kawat halaman & nav terhubung");
