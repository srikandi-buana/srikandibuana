#!/usr/bin/env node
// verify-migration-parity.mjs — gerbang parity rantai migrasi (ADR-004/007, V10 Fase 3).
//
// Aturan yang ditegakkan (V10_TECHNICAL_STANDARDS.md §5):
//   1. Setiap file db/migrations/*.sql tepat satu entri v9.schema_migrations
//      (satu arah: tidak ada file tanpa ledger; tidak ada ledger tanpa file).
//   2. Nama ledger == nama file (termasuk akhiran .sql) — anomali "0082 tanpa
//      .sql" tidak boleh terulang.
//   3. Opsional --ledger <file>: diff daftar nama ledger produksi (satu nama
//      per baris, hasil `SELECT name FROM v9.schema_migrations`) vs file repo.
//      Dipakai runbook rilis untuk membuktikan produksi == rantai migrasi.
//
// Pakai: node scripts/verify-migration-parity.mjs [--ledger /path/nama-ledger.txt]
// Exit 0 = paritas lolos; exit 1 = ada gap (cetak diff dua arah).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { freshInstallSql, freshMigrationFiles } from './fresh-install-schema.mjs';

const migrationDir = new URL('../db/migrations/', import.meta.url);
const files = readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();

const ledgerArgIdx = process.argv.indexOf('--ledger');
const ledgerExportPath = ledgerArgIdx >= 0 ? process.argv[ledgerArgIdx + 1] : null;

const diff = (left, right) => left.filter((name) => !new Set(right).has(name));

// --- 1+2. Ledger hasil rantai penuh == daftar file, semua berakhiran .sql ---
const db = new PGlite();
try {
  const migrations = freshMigrationFiles();
  await db.exec(freshInstallSql('a'.repeat(64), migrations));
  const result = await db.query('SELECT name FROM v9.schema_migrations ORDER BY name');
  const ledger = result.rows.map((row) => String(row.name));

  const tanpaLedger = diff(files, ledger);
  const tanpaFile = diff(ledger, files);
  const tanpaEkstensi = ledger.filter((name) => !name.endsWith('.sql'));

  assert.deepEqual(tanpaLedger, [], `File tanpa entri ledger: ${tanpaLedger.join(', ')}`);
  assert.deepEqual(tanpaFile, [], `Entri ledger tanpa file: ${tanpaFile.join(', ')}`);
  assert.deepEqual(tanpaEkstensi, [], `Nama ledger tanpa akhiran .sql: ${tanpaEkstensi.join(', ')}`);

  console.log(`OK rantai lokal: ${files.length} file = ${ledger.length} entri ledger, diff nol, semua .sql`);

  // --- 3. Diff terhadap ekspor ledger produksi (opsional) ---
  if (ledgerExportPath) {
    const produksi = readFileSync(ledgerExportPath, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .sort();
    const hanyaProduksi = diff(produksi, files);
    const hanyaRepo = diff(files, produksi);
    assert.deepEqual(hanyaProduksi, [], `Entri ledger produksi tanpa file di repo: ${hanyaProduksi.join(', ')}`);
    assert.deepEqual(hanyaRepo, [], `File repo tanpa entri ledger produksi: ${hanyaRepo.join(', ')}`);
    console.log(`OK produksi: ${produksi.length} entri == ${files.length} file, diff nol`);
  } else {
    console.log('(opsional) --ledger <file> untuk membandingkan ekspor ledger produksi');
  }
} finally {
  await db.close();
}
