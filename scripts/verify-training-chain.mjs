#!/usr/bin/env node
/**
 * Verify D9 — rantai pelatihan & kebocoran draf (kontrak sumber):
 * pendaftaran (slot terbatas: registered|waitlisted) → kehadiran (enum hadir|
 * izin|sakit|alpa, perekam tercatat, audit training_attendance.*) → sertifikat
 * (izin terbit khusus, kelayakan kehadiran 'hadir', unik satu per pendaftaran,
 * audit training_certificate.issued). Materi belajar hanya status 'published'
 * (draf tidak pernah bocor ke kanal mobile).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const pelatihan = readFileSync(resolve("src/app/actions/training.ts"), "utf8");
const materi = readFileSync(resolve("src/app/api/mobile/materials/route.ts"), "utf8");

expect(pelatihan, /'registered' ELSE 'waitlisted'/,
  "pendaftaran: slot penuh → waitlisted, ada slot → registered (jujur)");
expect(pelatihan, /\["hadir","izin","sakit","alpa"\]/,
  "kehadiran memakai enum persis: hadir|izin|sakit|alpa");
expect(pelatihan, /attendance_recorded_by = \$\{identity\.userId\}/,
  "perekam kehadiran tercatat (attendance_recorded_by)");
expect(pelatihan, /training_attendance\./,
  "perubahan kehadiran berjejak audit training_attendance.*");
expect(pelatihan, /can\(identity, "field:pelatihan:certificate:issue"\)/,
  "penerbitan sertifikat dijaga izin khusus (field:pelatihan:certificate:issue)");
expect(pelatihan, /attendance_status = 'hadir'/,
  "kelayakan sertifikat berjangkar kehadiran 'hadir' (bukan klaim kosong)");
expect(pelatihan, /INSERT INTO v9\.training_certificates/,
  "sertifikat menjadi baris nyata (training_certificates), bukan PDF kosong");
expect(pelatihan, /training_certificate\.issued/,
  "penerbitan sertifikat berjejak audit training_certificate.issued");
expect(pelatihan, /certificate-exists/,
  "sertifikat unik per pendaftaran (duplikat ditolak jujur)");

expect(materi, /'published'/,
  "materi mobile: hanya status 'published' yang disajikan (draf tidak bocor)");
expect(materi, /training_tutorials/,
  "sumber materi = v9.training_tutorials (terikat skema, bukan file lepas)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-training-chain: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-training-chain: OK — rantai pendaftaran→kehadiran→sertifikat + materi published-only terkontrak");
