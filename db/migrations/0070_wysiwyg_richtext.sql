-- 0070_wysiwyg_richtext.sql
-- WYSIWYG (Tiptap): konversi konten lama (teks biasa) menjadi HTML paragraf
-- ringan sesuai format penyimpanan editor. Idempoten — nilai yang sudah
-- berupa HTML tidak diubah; kolus berteknisi (impor, alamat, daftar path,
-- catatan pendek) sengaja tidak disentuh.

CREATE OR REPLACE FUNCTION v9.richtext_from_plain(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $fn$
  SELECT CASE
    WHEN t IS NULL OR btrim(t) = '' THEN t
    WHEN t ~ '<(p|br|h2|h3|h4|ul|ol|li|blockquote|strong|em|u|s|code|pre|hr|a)([[:space:]>])' THEN t
    ELSE (
      SELECT '<p>' || replace(replace(x.e, E'\n\n', '</p><p>'), E'\n', '<br>') || '</p>'
      FROM (
        SELECT replace(replace(replace(btrim(t), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') AS e
      ) x
    )
  END;
$fn$;

-- ------------------------------------------------------------------
-- Kolom teks biasa (form kini memakai RichTextEditor)
-- ------------------------------------------------------------------
UPDATE komunitas.topik SET isi = v9.richtext_from_plain(isi);
UPDATE komunitas.balasan SET isi = v9.richtext_from_plain(isi);
UPDATE komunitas.pengumuman SET isi = v9.richtext_from_plain(isi);
UPDATE komunitas.agenda SET deskripsi = v9.richtext_from_plain(deskripsi);

UPDATE v9.secretariat_minutes SET
  opening_notes = v9.richtext_from_plain(opening_notes),
  discussion_notes = v9.richtext_from_plain(discussion_notes),
  closing_notes = v9.richtext_from_plain(closing_notes);
UPDATE v9.secretariat_meeting_decisions SET decision_text = v9.richtext_from_plain(decision_text);
UPDATE v9.secretariat_documents SET description = v9.richtext_from_plain(description);

UPDATE v9.field_programs SET objective = v9.richtext_from_plain(objective);
UPDATE v9.field_workplans SET
  objective = v9.richtext_from_plain(objective),
  review_note = v9.richtext_from_plain(review_note);
UPDATE v9.field_tasks SET description = v9.richtext_from_plain(description);
UPDATE v9.field_activities SET description = v9.richtext_from_plain(description);
UPDATE v9.field_applications SET mandate = v9.richtext_from_plain(mandate);

UPDATE v9.business_products SET
  description = v9.richtext_from_plain(description),
  farmer_story = v9.richtext_from_plain(farmer_story);
UPDATE v9.business_product_lots SET notes = v9.richtext_from_plain(notes);
UPDATE v9.business_orders SET
  customer_note = v9.richtext_from_plain(customer_note),
  internal_note = v9.richtext_from_plain(internal_note);
UPDATE v9.business_partners SET relationship_summary = v9.richtext_from_plain(relationship_summary);
UPDATE v9.business_opportunities SET description = v9.richtext_from_plain(description);

UPDATE v9.agriculture_visits SET
  findings = v9.richtext_from_plain(findings),
  recommendations = v9.richtext_from_plain(recommendations);
UPDATE v9.agriculture_harvests SET note = v9.richtext_from_plain(note);

UPDATE v9.finance_accounts SET note = v9.richtext_from_plain(note);
UPDATE v9.finance_budgets SET notes = v9.richtext_from_plain(notes);

UPDATE v9.training_sessions SET description = v9.richtext_from_plain(description);

UPDATE v9.website_pages SET content = v9.richtext_from_plain(content);
UPDATE v9.website_page_revisions SET content = v9.richtext_from_plain(content);

-- ------------------------------------------------------------------
-- JSON Studio: pengaturan situs publik (hero & profil)
-- ------------------------------------------------------------------
-- COALESCE(..., 'null'::jsonb): to_jsonb(NULL) menghasilkan SQL NULL dan
-- jsonb_set bersifat strict, sehingga kunci yang tidak ada akan membuat seluruh
-- ekspresi NULL (menabrak NOT NULL setting_value). Dengan COALESCE, kunci yang
-- absen tetap tidak disentuh (create_missing=false).
UPDATE v9.system_settings
SET setting_value = jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(setting_value,
            '{hero,description}', COALESCE(to_jsonb(v9.richtext_from_plain(setting_value #>> '{hero,description}')), 'null'::jsonb), false),
          '{profileContent,intro}', COALESCE(to_jsonb(v9.richtext_from_plain(setting_value #>> '{profileContent,intro}')), 'null'::jsonb), false),
        '{profileContent,vision}', COALESCE(to_jsonb(v9.richtext_from_plain(setting_value #>> '{profileContent,vision}')), 'null'::jsonb), false),
      '{profileContent,galleryIntro}', COALESCE(to_jsonb(v9.richtext_from_plain(setting_value #>> '{profileContent,galleryIntro}')), 'null'::jsonb), false)
WHERE setting_key = 'public_site';

-- ------------------------------------------------------------------
-- JSON Studio: kebijakan publik (ringkasan dokumen & isi bagian)
-- ------------------------------------------------------------------
UPDATE v9.system_settings
SET setting_value = jsonb_set(setting_value, '{documents}',
      (
        SELECT COALESCE(jsonb_agg(
          (doc - 'sections')
          || jsonb_build_object('summary', v9.richtext_from_plain(doc->>'summary'))
          || jsonb_build_object('sections', COALESCE(
               (SELECT jsonb_agg(
                  sec || jsonb_build_object('body', v9.richtext_from_plain(sec->>'body'))
                )
                FROM jsonb_array_elements(COALESCE(doc->'sections', '[]'::jsonb)) sec),
               '[]'::jsonb))
        ), '[]'::jsonb)
        FROM jsonb_array_elements(setting_value->'documents') doc
      ), false)
WHERE setting_key = 'public_policies'
  AND setting_value ? 'documents';

-- ------------------------------------------------------------------
-- JSON dokumen dinas: catatan distribusi & nilai field template
-- ------------------------------------------------------------------
UPDATE v9.secretariat_document_generations
SET content_json = jsonb_set(content_json, '{distribution,note}',
      to_jsonb(v9.richtext_from_plain(content_json #>> '{distribution,note}')), false)
WHERE content_json #>> '{distribution,note}' IS NOT NULL;

UPDATE v9.secretariat_document_generations
SET content_json = jsonb_set(content_json, '{groups}',
      (
        SELECT COALESCE(jsonb_agg(
          g || jsonb_build_object('fields', COALESCE(
            (SELECT jsonb_agg(
               CASE WHEN f->>'type' = 'date' THEN f
                    ELSE f || jsonb_build_object('value', v9.richtext_from_plain(f->>'value')) END
             )
             FROM jsonb_array_elements(COALESCE(g->'fields', '[]'::jsonb)) f),
            '[]'::jsonb))
        ), '[]'::jsonb)
        FROM jsonb_array_elements(content_json->'groups') g
      ), false)
WHERE content_json ? 'groups';

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0070_wysiwyg_richtext.sql', 'sha256:v9-wysiwyg-richtext-20261208')
ON CONFLICT (name) DO NOTHING;
