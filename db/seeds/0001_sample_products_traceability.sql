-- DATA CONTOH — produk tertelusur KWT Srikandi Buana (Horizon 1).
-- Tujuan: menggugah fitur cerita petani + QR kemasan dengan isi realistis yang
-- masuk akal untuk Dusun Gintung, Kaliwungu Selatan, dan SIAP disunting pengurus
-- menjadi kenyataan lapangan (nama, harga, cerita, label mitra). Bukan data
-- final; hapus atau ubah bila tidak sesuai. Tidak ada klaim sertifikasi.

INSERT INTO v9.business_products (
  organization_id, field_key, sku, slug, product_name, category_label,
  product_kind, unit_label, selling_price, cost_estimate, description,
  producer_label, origin_label, farmer_story, partner_labels,
  status, publication_status, track_stock,
  published_by, published_at, created_by, updated_by
)
SELECT
  '608ca078-8e53-40c3-aa90-bc32c2bf5757', 'usaha', s.sku, s.slug, s.product_name, s.category_label,
  'physical', s.unit_label, s.selling_price, s.cost_estimate, s.description,
  'KWT Srikandi Buana', s.origin_label, s.farmer_story, s.partner_labels,
  'active', 'published', true,
  'e9bdf031-515b-41ce-b3e2-570bdfe4291e', now(), 'e9bdf031-515b-41ce-b3e2-570bdfe4291e', 'e9bdf031-515b-41ce-b3e2-570bdfe4291e'
FROM (VALUES
  ('SB-KRK-001', 'keripik-pisang-manis-gintung', 'Keripik Pisang Manis Gintung', 'Camilan olahan',
   '175 g', 18000, 12500,
   'Keripik pisang kepok manis, digoreng harian tanpa pengawet. Renyah, manisnya pas, cocok untuk camilan keluarga dan buah tangan.',
   'Pekarangan warga Dusun Gintung, Kaliwungu Selatan',
   'Pisang kepok kami tanam di pekarangan rumah, dirawat bersama oleh ibu-ibu anggota kelompok. Setiap panen, pisang diolah di dapur bersama pada pagi hari — digoreng tipis, dibumbui manis, lalu dikemas hari itu juga. Dari kebun kecil di halaman rumah, camilan ini membantu menambah biaya sekolah anak-anak kami.',
   ARRAY['Pendampingan kader pangan dusun', 'Kemitraan warung sekitar']::text[]),
  ('SB-SBL-002', 'sambal-terasi-rumahan', 'Sambal Terasi Rumahan', 'Bumbu & olahan',
   '200 g', 20000, 13000,
   'Sambal terasi pedas gurih ala dapur rumahan. Cabai dari kebun kelompok, terasi pilihan, dimasak dalam kuali kecil per minggu.',
   'Kebun sayur dan dapur anggota KWT Srikandi Buana',
   'Cabai kami tanam di bedeng kecil milik anggota, dipetik saat merah penuh. Sambal ini dimasak seminggu dua kali dalam jumlah terbatas supaya selalu segar. Resepnya turun-temurun dari dapur ibu-ibu kami di Dusun Gintung — tanpa pengawet, dengan rasa yang tidak kami kurangi apa adanya.',
   ARRAY['Pendampingan kader pangan dusun']::text[]),
  ('SB-SYR-003', 'paket-sayur-segar-musiman', 'Paket Sayur Segar Musiman', 'Sayur segar',
   'paket 2 kg', 25000, 17000,
   'Paket sayur musiman hasil kebun kelompok: bayam, kangkung, sawi, tomat, dan cabai. Isi menyesuaikan panen minggu ini.',
   'Kebun sayur kelompok KWT Srikandi Buana',
   'Sayur ini datang dari kebun kelompok yang kami garap bergiliran. Panen dilakukan pagi hari, lalu sayur langsung disortir dan dikemas tanpa menginap di tengkulak. Isi paket selalu kami kabarkan lebih dulu — apa yang tumbuh baik minggu ini, itulah yang kami kirim.',
   ARRAY[]::text[]),
  ('SB-TLR-004', 'telur-ayam-kampung', 'Telur Ayam Kampung', 'Protein segar',
   '10 butir', 35000, 25000,
   'Telur ayam kampung hasil ternak pekarangan. Butir segar, kuning telur pekat, dikumpulkan harian.',
   'Ternak pekarangan anggota KWT Srikandi Buana',
   'Ayam kampung kami pelihara di kolong pekarangan dengan pakan alami dan sisa dapur. Setiap pagi telur dikumpulkan langsung dari kandang. Kami menjualnya segar apa adanya — tanpa penyimpanan lama — supaya sampai di meja dapur Anda dalam kondisi terbaik.',
   ARRAY[]::text[]),
  ('SB-JHI-005', 'serbuk-jahe-instan', 'Serbuk Jahe Instan', 'Minuman olahan',
   '250 g', 22000, 15000,
   'Serbuk jahe instan hangat dan legendaris untuk cuaca hujan Semarang. Jahe emprit dijemur, digiling, dicampur gula aren secukupnya.',
   'Kebun jahe anggota KWT Srikandi Buana',
   'Jahe emprit kami tanam di lahan sempit di sela rumah — tanaman yang tidak rewel dan selalu ada. Setelah panen, jahe dijemur, digiling halus, lalu dicampur gula aren. Satu sendok dengan air hangat sudah cukup untuk menghangatkan badan setelah seharian bekerja.',
   ARRAY['Kemitraan warung sekitar']::text[])
) AS s (sku, slug, product_name, category_label, unit_label, selling_price, cost_estimate,
        description, origin_label, farmer_story, partner_labels)
ON CONFLICT DO NOTHING;

INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
SELECT
  '608ca078-8e53-40c3-aa90-bc32c2bf5757',
  'e9bdf031-515b-41ce-b3e2-570bdfe4291e',
  'business_product.created',
  'business_product',
  product.id::text,
  jsonb_build_object('sku', product.sku, 'product_name', product.product_name,
    'status', product.status, 'publication_status', product.publication_status,
    'origin_label', product.origin_label, 'partner_labels', product.partner_labels,
    'note', 'data contoh Horizon 1')
FROM v9.business_products AS product
WHERE product.organization_id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'
  AND product.sku LIKE 'SB-%'
  AND NOT EXISTS (
    SELECT 1 FROM v9.audit_events AS prior
    WHERE prior.action = 'business_product.created'
      AND prior.entity_id = product.id::text
  );
