-- 0130 — Perbaikan `v9.preferensi_view_write` (bug pra-ada sejak 0129).
-- Cabang INSERT merujuk `NEW.updated_at` — kolom tabel v9, BUKAN kolom view
-- (`pesan.preferensi` mengekspos nama lama `diperbarui_pada`). Akibat: setiap
-- INSERT/UPSERT lewat view `pesan.preferensi` gagal dengan
-- `record "new" has no field "updated_at"` (dibuktikan pada pohon bersih
-- main@5423030 — `test:pesan-e2e` "Preferensi 200" 500 sebelum PR ini).
-- Perbaikan: rujuk `NEW.diperbarui_pada` (nama kolom view). CREATE OR REPLACE
-- idempoten; tidak menyentuh data; trigger tidak diubah.

CREATE OR REPLACE FUNCTION v9.preferensi_view_write()
RETURNS trigger AS $preferensi_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.diperbarui_pada := COALESCE(NEW.diperbarui_pada, now());
    BEGIN
      INSERT INTO v9.messages_preferences (user_id, request_permission, follower_permission,
        show_online_status, show_last_seen, read_receipts, typing_indicators,
        message_notifications, group_notifications, request_notifications,
        push_notifications, message_previews, notification_sound, email_digest, updated_at)
      VALUES (NEW.user_id,
        COALESCE(NEW.izin_permintaan_pesan, 'semua'), COALESCE(NEW.izin_pengikut, 'semua'),
        COALESCE(NEW.tampilkan_status_online, true), COALESCE(NEW.tampilkan_terakhir_dilihat, true),
        COALESCE(NEW.tanda_baca, true), COALESCE(NEW.indikator_mengetik, true),
        COALESCE(NEW.notifikasi_pesan, true), COALESCE(NEW.notifikasi_grup, true),
        COALESCE(NEW.notifikasi_permintaan, true), COALESCE(NEW.notifikasi_push, true),
        COALESCE(NEW.pratinjau_pesan, true), COALESCE(NEW.suara_notifikasi, true),
        COALESCE(NEW.email_ringkasan, false), NEW.diperbarui_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_preferences SET
      request_permission = NEW.izin_permintaan_pesan, follower_permission = NEW.izin_pengikut,
      show_online_status = NEW.tampilkan_status_online, show_last_seen = NEW.tampilkan_terakhir_dilihat,
      read_receipts = NEW.tanda_baca, typing_indicators = NEW.indikator_mengetik,
      message_notifications = NEW.notifikasi_pesan, group_notifications = NEW.notifikasi_grup,
      request_notifications = NEW.notifikasi_permintaan, push_notifications = NEW.notifikasi_push,
      message_previews = NEW.pratinjau_pesan, notification_sound = NEW.suara_notifikasi,
      email_digest = NEW.email_ringkasan, updated_at = NEW.diperbarui_pada
    WHERE user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_preferences WHERE user_id = OLD.user_id;
  RETURN OLD;
END;
$preferensi_view_write$ LANGUAGE plpgsql;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0130_fix_preferensi_view_write.sql', 'sha256:fix-preferensi-view-write-20261130')
ON CONFLICT (name) DO NOTHING;
