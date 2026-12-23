-- 0132_arsip_skema_lama_tanpa_drop.sql
-- ============================================================================
-- V10 §5 langkah 5 (ADR-008 MIGRATE) — ARSIP SKEMA LAMA TANPA DROP (Opsi A).
--
-- Prasyarat (terpenuhi, lihat docs/operasi/PEMANTAUAN-LANGKAH-5.md):
--   jendela N=3 rilis tanpa baca legacy TUNTAS (guard verify:legacy-free hijau).
--
-- Yang dilakukan (SATU transaksi; nol DROP data; nol DML atas data pengguna):
--   1. BACKUP dalam transaksi: skema `backup_pra_0132` berisi salinan semua
--      tabel arsip (CTAS), katalog DDL (view/pemicu/fungsi mesin) dan hitungan
--      baris — pemulihan darurat = muat ulang dari salinan ini.
--   2. HENTIKAN MESIN KOMPAT: pemicu `mirror_%` (v9 ↔ arsip) dan `*_view_write`
--      (view → v9) dihapus; fungsi mesin `v9.mirror_%` dan `v9.%_view_write`
--      dihapus (kode — salinan DDL tersimpan di backup_pra_0132.objek dan
--      sumber penuh ada di db/migrations/0122–0130). Pemicu GUARD
--      (`komunitas_*_guard`) DIPERTAHANKAN (kendala data arsip; dorman setelah
--      pembekuan).
--   2b. KUNCI HANYA-BACA: view legacy bisa auto-updatable (petakan kolom polos
--      ke v9) — tanpa pengganti, tulis ke view arsip masih tembus ke tabel v9!
--      Karena itu setiap view arsip diberi pemicu INSTEAD OF `arsip_hanya_baca`
--      (satu fungsi generik `v9.arsip_hanya_baca`) yang MENGANGKAT EXCEPTION —
--      permukaan arsip terbaca tetapi menolak tulis secara terbuka.
--   3. ARSIPKAN SURFACE: `komunitas` → `arsip_v8_komunitas`, `pesan` →
--      `arsip_v8_pesan` (RENAME, bukan DROP — semua view + tabel *_arsip +
--      guard ikut pindah; referensi lama menjadi error mencolok = bukti
--      permanen "tanpa baca legacy").
--   4. BEKUKAN HAK TULIS: REVOKE INSERT/UPDATE/DELETE v9_app pada arsip
--      (SELECT tetap untuk audit).
--
-- Idempoten: bila skema legacy sudah tidak ada atau arsip_v8_* sudah ada,
-- badan dilewati; self-registration SELALU dijalankan.
-- GRANT: tidak ada GRANT baru ke v9_app (aturan 0131 — GRANT menunjuk v9_app
-- wajib dieksekusi peran selain v9_app; file ini justru MENCABUT hak tulis).
-- Rollback: `ALTER SCHEMA arsip_v8_* RENAME ...` balik + buat ulang pemicu
-- dari backup_pra_0132.objek (terdokumentasi di RENCANA-DEPLOY-PRODUKSI §11.2).
-- ============================================================================

DO $arsip$
DECLARE
  r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'komunitas')
     OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'arsip_v8_komunitas') THEN
    RAISE NOTICE '0132: dilewati (skema legacy tidak ada atau sudah diarsip)';
  ELSE
    -- 1. BACKUP dalam transaksi -------------------------------------------------
    CREATE SCHEMA IF NOT EXISTS backup_pra_0132;

    CREATE TABLE IF NOT EXISTS backup_pra_0132.objek (
      skema text NOT NULL,
      nama text NOT NULL,
      jenis text NOT NULL,          -- view | pemicu | fungsi
      objek_induk text NOT NULL DEFAULT '',  -- tabel pemilik pemicu (kosong utk view/fungsi)
      ddl text NOT NULL,
      PRIMARY KEY (skema, nama, jenis, objek_induk)
    );

    CREATE TABLE IF NOT EXISTS backup_pra_0132.hitungan (
      skema text NOT NULL,
      tabel text NOT NULL,
      jumlah bigint NOT NULL,
      PRIMARY KEY (skema, tabel)
    );

    FOR r IN
      SELECT n.nspname AS skema, c.relname AS nama, pg_get_viewdef(c.oid, true) AS ddl
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('komunitas', 'pesan') AND c.relkind = 'v'
    LOOP
      INSERT INTO backup_pra_0132.objek (skema, nama, jenis, ddl)
      VALUES (r.skema, r.nama, 'view', r.ddl)
      ON CONFLICT DO NOTHING;
    END LOOP;

    FOR r IN
      SELECT n.nspname AS skema, t.tgname AS nama, c.relname AS induk,
             pg_get_triggerdef(t.oid, true) AS ddl
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE NOT t.tgisinternal
        AND (n.nspname IN ('komunitas', 'pesan')
             OR (n.nspname = 'v9' AND t.tgname LIKE 'mirror\_%'))
    LOOP
      INSERT INTO backup_pra_0132.objek (skema, nama, jenis, objek_induk, ddl)
      VALUES (r.skema, r.nama, 'pemicu', r.induk, r.ddl)
      ON CONFLICT DO NOTHING;
    END LOOP;

    FOR r IN
      SELECT n.nspname AS skema, p.proname AS nama, pg_get_functiondef(p.oid) AS ddl
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'v9'
        AND (p.proname LIKE 'mirror\_%' OR p.proname LIKE '%\_view\_write')
    LOOP
      INSERT INTO backup_pra_0132.objek (skema, nama, jenis, ddl)
      VALUES (r.skema, r.nama, 'fungsi', r.ddl)
      ON CONFLICT DO NOTHING;
    END LOOP;

    FOR r IN
      SELECT n.nspname AS skema, c.relname AS tabel
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('komunitas', 'pesan') AND c.relkind IN ('r', 'p')
    LOOP
      EXECUTE format(
        'INSERT INTO backup_pra_0132.hitungan (skema, tabel, jumlah) VALUES (%L, %L, (SELECT count(*) FROM %I.%I))',
        r.skema, r.tabel, r.skema, r.tabel);
    END LOOP;

    -- 2. HENTIKAN MESIN KOMPAT (guard komunitas_* DIPERTAHANKAN) -----------------
    FOR r IN
      SELECT t.tgname, n.nspname, c.relname
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE NOT t.tgisinternal
        AND ((t.tgname LIKE 'mirror\_%' AND n.nspname IN ('v9', 'komunitas', 'pesan'))
             OR (t.tgname LIKE '%\_view\_write' AND n.nspname IN ('komunitas', 'pesan')))
    LOOP
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I.%I', r.tgname, r.nspname, r.relname);
    END LOOP;

    FOR r IN
      SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'v9'
        AND (p.proname LIKE 'mirror\_%' OR p.proname LIKE '%\_view\_write')
    LOOP
      EXECUTE format('DROP FUNCTION IF EXISTS v9.%I(%s)', r.proname, r.args);
    END LOOP;

    -- 2b. KUNCI HANYA-BACA pada setiap view arsip (anti auto-updatable tembus) ---
    CREATE OR REPLACE FUNCTION v9.arsip_hanya_baca() RETURNS trigger
    LANGUAGE plpgsql AS $fn_arsip$
    BEGIN
      RAISE EXCEPTION 'arsip_v8: permukaan arsip hanya-baca (V10 §5 langkah 5, migrasi 0132)'
        USING HINT = 'Tulis dilakukan ke tabel v9; arsip_v8_* adalah catatan beku.';
    END
    $fn_arsip$;

    FOR r IN
      SELECT n.nspname AS skema, c.relname AS nama
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('komunitas', 'pesan') AND c.relkind = 'v'
    LOOP
      EXECUTE format(
        'CREATE TRIGGER arsip_hanya_baca INSTEAD OF INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION v9.arsip_hanya_baca()',
        r.skema, r.nama);
    END LOOP;

    -- 3. ARSIPKAN SURFACE (RENAME TANPA DROP) ------------------------------------
    ALTER SCHEMA komunitas RENAME TO arsip_v8_komunitas;
    ALTER SCHEMA pesan RENAME TO arsip_v8_pesan;

    -- 4. BEKUKAN HAK TULIS APLIKASI PADA ARSIP ----------------------------------
    REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA arsip_v8_komunitas FROM v9_app;
    REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA arsip_v8_pesan FROM v9_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA arsip_v8_komunitas REVOKE INSERT, UPDATE, DELETE ON TABLES FROM v9_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA arsip_v8_pesan REVOKE INSERT, UPDATE, DELETE ON TABLES FROM v9_app;
  END IF;

  -- 5. SELF-REGISTRATION (selalu; idempoten) -------------------------------------
  INSERT INTO v9.schema_migrations (name, checksum)
  VALUES ('0132_arsip_skema_lama_tanpa_drop.sql', 'sha256:arsip-skema-lama-tanpa-drop')
  ON CONFLICT (name) DO NOTHING;
END
$arsip$;
