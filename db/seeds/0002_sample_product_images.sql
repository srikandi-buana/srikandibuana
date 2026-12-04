-- DATA CONTOH (lanjutan 0001): galeri foto produk — mockup kemasan + foto isi.
-- Berkas gambar berada di public/images/produk/. Sunting caption/alt bila perlu.

INSERT INTO v9.business_product_images (organization_id, field_key, product_id, image_path, alt_text, caption, position, created_by)
SELECT '608ca078-8e53-40c3-aa90-bc32c2bf5757', 'usaha', product.id, s.image_path, s.alt_text, s.caption, s.position,
       'e9bdf031-515b-41ce-b3e2-570bdfe4291e'
FROM v9.business_products AS product
INNER JOIN (
  SELECT 'SB-KRK-001' AS sku, '/images/produk/keripik-pisang-manis-gintung-kemasan.jpg' AS image_path, 'Mockup kemasan Keripik Pisang Manis Gintung dengan label dan kode QR' AS alt_text, 'Kemasan 175 g — label dilengkapi QR menuju halaman produk.' AS caption, 0 AS position
  UNION ALL SELECT 'SB-KRK-001', '/images/produk/keripik-pisang-manis-gintung-isi.jpg', 'Keripik pisang manis dalam mangkuk bambu', 'Isi kemasan: keripik pisang kepok renyah.', 1
  UNION ALL SELECT 'SB-SBL-002', '/images/produk/sambal-terasi-rumahan-kemasan.jpg', 'Mockup kemasan Sambal Terasi Rumahan dalam botol kaca berlabel dan kode QR', 'Kemasan 200 g — botol kaca dengan label QR.', 0
  UNION ALL SELECT 'SB-SBL-002', '/images/produk/sambal-terasi-rumahan-isi.jpg', 'Sambal terasi dalam botol terbuka dengan cabai segar', 'Isi kemasan: sambal terasi rumahan.', 1
  UNION ALL SELECT 'SB-SYR-003', '/images/produk/paket-sayur-segar-musiman-kemasan.jpg', 'Paket sayur segar dibungkus kertas kraft dengan label QR', 'Paket 2 kg — dibungkus kraft siap antar.', 0
  UNION ALL SELECT 'SB-SYR-003', '/images/produk/paket-sayur-segar-musiman-isi.jpg', 'Aneka sayur segar dalam keranjang bambu', 'Isi paket menyesuaikan panen minggu ini.', 1
  UNION ALL SELECT 'SB-TLR-004', '/images/produk/telur-ayam-kampung-kemasan.jpg', 'Telur ayam kampung dalam wadah bambu berpita label QR', '10 butir — wadah bambu dengan label QR.', 0
  UNION ALL SELECT 'SB-TLR-004', '/images/produk/telur-ayam-kampung-isi.jpg', 'Telur ayam kampung dalam nampan bambu', 'Isi kemasan: telur ayam kampung segar.', 1
  UNION ALL SELECT 'SB-JHI-005', '/images/produk/serbuk-jahe-instan-kemasan.jpg', 'Mockup kemasan Serbuk Jahe Instan dalam pouch kraft berlabel QR', '250 g — pouch kraft dengan label QR.', 0
  UNION ALL SELECT 'SB-JHI-005', '/images/produk/serbuk-jahe-instan-isi.jpg', 'Serbuk jahe dengan jahe segar dan segelas wedang hangat', 'Isi kemasan: serbuk jahe instan.', 1
) AS s ON s.sku = product.sku
WHERE product.organization_id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'
  AND NOT EXISTS (
    SELECT 1 FROM v9.business_product_images AS prior
    WHERE prior.product_id = product.id AND prior.image_path = s.image_path
  );
