# V10_MOBILE_MIGRATION.md — Migrasi Legacy ke v9 (Dual-Read & Kompatibilitas)

**Fase:** 5 — `V10_MOBILE_*` (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Status dokumen:** AKTIF · **Basis:** ADR-008 (MIGRATE bertahap `komunitas.*` + `pesan.*` → `v9`) · Domain D8 · `V10_MOBILE_CONTRACTS.md`
**Status implementasi:** **BERJALAN** — pilot `komunitas.kategori` → `v9.forum_categories` lengkap Tahap A (`0122`: backfill + cermin legacy→v9; diuji `test:mobile-dual-read`) **dan Tahap B** (`0123`: view baca kunci kolom lama + cermin DUA ARAH + RESTRICT terjaga; diuji `test:mobile-dual-write`). Tahap C (kode menulis v9 langsung) berjalan per klaster mengikuti gerbang §5 — **batch 1 kategori ✅ + batch 2 topik+balasan ✅ + batch 3 sosial ✅ + batch 4 moderasi ✅ + batch 5 wadah ✅** (sisa: pesan trunk, pesan rest); **jangan menyamakan rencana dengan implementasi** (aturan #10).

---

## 0. Ringkasan keputusan

| Keputusan | Isi |
|---|---|
| Strategi | ADR-008: MIGRATE bertahap — tabel `v9` baru + **lapisan kompatibilitas** selama transisi, tanpa DROP (larangan #3/#8) |
| Lapisan kompatibilitas | **Opsi A: view baca** (lihat §2 — direkomendasikan) untuk baca lama; tulis selama transisi **tunggal-arah ke v9** dengan cermin ke legacy (trigger) |
| Invarian dual-read | **Data sama**: jumlah baris + kunci + urutan identik antara jalur baca legacy dan v9, diverifikasi otomatis per endpoint sebelum pemotongan |
| Gerbang | Setiap endpoint: **golden kontrak lulus sebelum & sesudah** pemindahan sumber + **paritas dual-read lulus** → baru boleh pindah |
| Pemotongan | Setelah **N rilis** (ditetapkan saat eksekusi; usulan awal N=2) tanpa baca legacy → schema lama **diarsipkan, TIDAK di-DROP**; rollback = arahkan view kembali |

## 1. Konteks (ADR-008)

Forum/chat lama masih dipakai **ratusan titik kode** web + seluruh kelompok rute mobile `forum/*`, `community/*`, `notifications` (push): **14 tabel `komunitas.*` + 14 tabel `pesan.*`** (inventaris DDL = `scripts/golden/legacy-schema-map.json`, diverifikasi uji `test:mobile-migration-map`). Target: tabel `v9` baru (`v9.forum_*`, `v9.community_*`, `v9.messages*`) dengan migrasi per endpoint.

## 2. Perbandingan lapisan kompatibilitas (≥2 alternatif)

| Aspek | **A: View baca (`komunitas.topik` → view ke `v9.forum_topics`)** | B: Dual-read di kode (if era, query ganda) | C: Cermin dua-arah (trigger dua arah) |
|---|---|---|---|
| Perubahan kode | Minimal — rute lama tak berubah | **Semua** rute lama menyentuh logika era | Minimal |
| Konsistensi | Satu sumber kebenaran (v9) | Dua sumber → risiko beda hasil | Dua sumber → konflik tulis ganda |
| Tulis selama transisi | Tulis ke v9 + trigger cermin legacy (satu arah, terkontrol) | Tulis ganda manual per aksi | Otomatis tapi **berisiko loop/konflik** |
| Risiko | Perubahan view = perubahan perilaku (diuji golden) | Regresi per titik kode (tak terlihat) | Sulit di-debug; melanggar prinsip sederhana |
| Rollback | Kembalikan definisi view | Ubah lagi semua kode | Sulit |
| **Keputusan** | **DIPILIH** (A) + cermin tulis satu-arah ke legacy selama transisi | Tidak | Tidak |

Catatan: bila naskah eksekusi menemukan view tak memadai (mis. tulisan kompleks), keputusan beralih ke B **per endpoint** dengan alasan tercatat — bukan diam-diam.

## 3. Peta pemindahan (sumber kebenaran mesin)

`scripts/golden/legacy-schema-map.json` — 28 tabel legacy → target `v9` (usulan nama; disahkan pada migrasi 0122+), dengan **kolom kunci** yang telah diverifikasi terhadap DDL nyata oleh `test:mobile-migration-map`. Contoh: `komunitas.topik` → `v9.forum_topics` · `pesan.pesan` → `v9.messages` · `pesan.langganan_push` → `v9.messages_push_subscriptions`. Aturan nama: `v9.forum_*` / `v9.community_*` / `v9.messages*` — penyimpangan ditolak uji.

## 4. Invarian dual-read (data sama)

Untuk setiap endpoint yang dipindahkan, **sebelum** view lama dialihkan:

1. **Paritas jumlah**: `count(*)` legacy-view = `count(*)` v9 per organisasi.
2. **Paritas kunci**: sampel baris (kunci + kolom kunci §3) identik (checksum per baris).
3. **Paritas urutan**: halaman pertama hasil baca lama = halaman pertama hasil baca baru (kontrak urutan endpoint).
4. Uji berjalan otomatis (`test:mobile-dual-read` — **menyusul bersama 0122+**; belum ada yang diuji sekarang, bukan uji yang sengaja ditinggalkan).

Selama transisi, **tulisan tunggal-arah ke v9** + trigger cermin ke legacy (agar pembaca legacy tak melihat data menyusut); cermin dihapus bersamaan arsip legacy.

## 5. Gerbang golden per endpoint (urutan eksekusi ADR-008)

```
1. Tabel v9 + trigger cermin tulis        → migrasi 0122+ (aditif, idempoten, self-registration; parity hijau)
2. Dual-read parity (data sama) lulus     → test:mobile-dual-read
3. Golden kontrak lulus (identik)         → test:mobile-golden-contract
4. Alihkan baca endpoint → v9 (view lama tetap untuk rollback)
5. Pantau N rilis tanpa baca legacy       → arsip schema lama (TANPA DROP)   [TUNTAS 2026-12 — N=3 hijau; arsip 0132 dieksekusi: komunitas/pesan → arsip_v8_* TANPA DROP, kunci hanya-baca 28 view]
```

Setiap langkah = PR terpisah dengan bukti uji; tidak ada langkah "sekalian" (larangan #9).

## 6. Risiko & rollback

| Risiko | Mitigasi |
|---|---|
| View berbeda perilaku dari tabel asli (trigger/urutan) | Uji paritas + golden sebelum alih; kontrak urutan didefinisikan per endpoint |
| Data legacy kotor (duplikat, NULL tak terduga) | Laporan kualitas data sebelum migrasi; jangan "membersihkan" diam-diam (aturan #2/#10) |
| Klien lama (versi app toko) | Kontrak GOLDEN identik — klien lama tetap berfungsi |
| Perubahan paralel web + mobile | Satu endpoint per PR; jangan ubah seluruh repo sekaligus (larangan #9) |
| Rollback | Kembalikan definisi view/arah baca ke legacy — data v9 tidak dihapus (aditif) |

## 7. Testing (ada + wajib)

✅ `test:mobile-migration-map` (paritas peta vs DDL legacy 28/28) · ✅ `test:mobile-golden-contract` (45 rute identik golden).
**Wajib menyusul saat 0122+ dimulai:** ✅ `test:mobile-dual-read` (paritas data lama/baru: backfill identik + cermin INSERT/UPDATE/DELETE + paritas akhir — pilot kategori PASS) + regresi golden setiap pemindahan + uji cermin tulis Tahap B (tulisan v9 terbaca legacy).

## 8. Sisa jujur

- Migrasi **BERJALAN**: pilot kategori **Tahap A ✅ (0122) + Tahap B ✅ (0123)**; inti forum ✅ (0124, Tahap A+B gabungan — topik+balasan); **lapisan sosial ✅ (0125, 5 tabel: anggota_komunitas, ikuti_kategori, ikuti_pengguna, favorit_profil, suka)** — pola view kunci kolom lama + arsip rename TANPA DROP + cermin dua arah; khusus 0125: 11 situs tulis `ON CONFLICT DO NOTHING` diubah ke `WHERE NOT EXISTS` (kompatibel tabel mentah & view; semantik do-nothing + RETURNING kosong saat skip dipertahankan). **lapisan moderasi ✅ (0126, 2 tabel: laporan→v9.forum_reports, laporan_akun→v9.community_account_reports)** — khusus 0126: situs INSERT laporan **bergantung exception** (catch nama index `laporan_*_pelapor_once`) → INSTEAD OF TIDAK menelan duplikat (exception digulungkan; nama index v9 = nama index arsip agar pesan cocok di dua dunia); laporan_akun `ON CONFLICT … WHERE status<>'selesai'` diubah ke `WHERE NOT EXISTS` + trigger telan unique_violation (do-nothing; setelah 'selesai' laporan baru boleh — unique parsial terjaga). **sisa klaster komunitas ✅ (0127, 4 tabel: pengumuman→v9.community_announcements, agenda→v9.community_agenda, lampiran→v9.forum_attachments, riwayat_sosial→v9.community_social_history)** — tanpa ON CONFLICT & tanpa guard legacy (diperiksa), INSTEAD OF polos, exception (mis. `lampiran_sumber_check`) menggulung; grant efektif tabel legacy = full CRUD (0067 DEFAULT PRIVILEGES), view diberi full CRUD 1:1. **batang PESAN ✅ (0128, 6 tabel: percakapan→v9.messages_threads, peserta→v9.messages_participants, pesan→v9.messages, pembaca→v9.messages_reads, lampiran→v9.messages_attachments, sembunyi→v9.messages_hidden)** — khusus 0128: **dua kontrak tulis dijaga** — (a) 8 situs `ON CONFLICT DO NOTHING` → `WHERE NOT EXISTS` + trigger telan unique_violation pada view percakapan/peserta/pembaca (RETURNING kosong saat skip dipertahankan — pola "pastikan percakapan" jatuh ke SELECT pemenang; situs bidang fallback-nya digabung: exception-atau-kosong → pemenang indeks); (b) 3 situs `ON CONFLICT DO UPDATE` (rejoin anggota, tanda-baca, sinkron anggota grup) → CTE `UPDATE … lalu INSERT … WHERE NOT EXISTS` (semantik upsert identik: `dibaca_pada = COALESCE(lama, now())`, `bergabung_pada` disegarkan, peran baris ada TIDAK ditimpa); pesan/lampiran/sembunyi exception menggulung seperti tabel mentah. **8 tabel pesan.* terakhir ✅ (0129: permintaan→v9.messages_requests [unique parsial "satu permintaan terbuka per percakapan" — RAISE identik tabel mentah], preferensi→v9.messages_preferences, blokir→v9.messages_blocks, kehadiran→v9.messages_presence, langganan_push→v9.messages_push_subscriptions [endpoint unik], email_ringkasan→v9.messages_email_digests [dedupe unik, state sentuh-kembali dipertahankan], reaksi→v9.messages_reactions, pin→v9.messages_pins)** — 14 situs patch: **6 situs luputan batch H** (ON CONFLICT pada view = error; uji batch H tak menangkapnya karena menguji pola di tabel mentah — sapuan `grep -A30 "INSERT INTO <schema>.<tabel>"` terbukti wajib) dikonversi ke `WHERE NOT EXISTS`/CTE (upsert percakapan pribadi & komunitas dengan RETURNING id kedua jalur + fallback pemenang, pembaca ×2, lampiran salinan teruskan, sembunyi) + 8 situs batch I (preferensi, kehadiran, email digest, blokir ×2, reaksi, pin, push → CTE UPDATE-then-INSERT untuk yang upsert); **seksi korektif 0129 memperbaiki tabrakan nama fungsi `v9.mirror_attachment_{to,from}_legacy` antara 0127 (komunitas.lampiran) dan 0128 (pesan.lampiran)** — CREATE OR REPLACE menimpa tubuh lintas domain → semua unggah lampiran kabar komunitas gagal (`record "new" has no field "message_id"`); fungsi pesan → `mirror_msg_attachment_*`, nama lama dipulihkan ke tubuh komunitas. **28/28 tabel migrated — Tahap A+B TUNTAS** (peta `scripts/golden/legacy-schema-map.json` status 'done'). **Tahap C dimulai (kode menulis & membaca v9 langsung) — batch 1 pilot kategori ✅**: 23 situs baca `komunitas.kategori` di 10 file src dialihkan ke `v9.forum_categories` (alias kolom `name AS nama` dst. → bentuk hasil & kode hilir identik; klaster ini tanpa situs tulis — data disemai migrasi), diuji `test:tahap-c-kategori` 6/6 (baca ekuivalen view↔v9 · tulis v9 langsung tercermin ke arsip+view · jalur rollback tulis-view tetap hidup · RESTRICT terjaga kedua dunia · paritas + ledger) + golden kontrak identik; **arah baru Tahap C terbukti: kode menulis v9 langsung → `mirror_forum_category_to_legacy` mengisi arsip → view lama membacanya**. **batch 2 klaster topik+balasan ✅ (Tahap C-2)**: 91 situs `komunitas.topik`/`komunitas.balasan` di 13 file src → `v9.forum_topics`/`v9.forum_replies` langsung (metode string-persis per pernyataan + parser sadar-literal SQL — `topik.`/`b.`/`t.` juga properti JS & alias tabel lain; proyeksi/RETURNING rename diberi `AS nama-lama` → konsumen JS nol-ubah) — diuji `test:tahap-c-topik` 7/7 (baca ekuivalen · tulis v9 langsung → arsip → view · rollback hidup · **guard moderasi penulis≠moderator di jalur v9** · RESTRICT · paritas + ledger) + golden identik; view lama tetap sebagai jalur rollback. **batch 3 klaster sosial ✅ (Tahap C-3)**: 115 situs 5 tabel (`anggota_komunitas`, `ikuti_kategori`, `ikuti_pengguna`, `favorit_profil`, `suka`) di 21 file src → `v9.community_members`/`community_*_follows`/`community_profile_favorites`/`forum_likes` langsung (binding alias per literal utuh + daftar persis kolom telanjang + `AS nama-lama`; literal campur dengan pesan.* terjaga) — diuji `test:tahap-c-sosial` 7/7 (ekuivalen · tulis v9 langsung → arsip → view · rollback · do-nothing · cascade · paritas komposit + ledger) + golden identik. **batch 4 klaster moderasi ✅ (Tahap C-4)**: 16 situs 2 tabel (`laporan`→`v9.forum_reports`, `laporan_akun`→`v9.community_account_reports`) di 6 file → tabel v9 langsung (string lock/audit historis dipertahankan) — diuji `test:tahap-c-moderasi` 6/6 (**kontrak exception 0126 terjaga di jalur v9**: nama index `laporan_*_pelapor_once`, guard lapor-diri-sendiri/handled_by/peninjau≠pelapor/moderator≠penulis; laporan_akun do-nothing+izin) + golden identik; **regresi Tahap C-2 pada `RETURNING id, topik_id` (alur lapor konten gagal senyap) ditemukan & diperbaiki di batch ini** (catatan jujur Langkah 65). **batch 5 klaster wadah ✅ (Tahap C-5)**: 21 situs 4 tabel (`pengumuman`→`v9.community_announcements`, `agenda`→`v9.community_agenda`, `lampiran`→`v9.forum_attachments`, `riwayat_sosial`→`v9.community_social_history`) di 5 file → tabel v9 langsung (soft-delete `aktif`↔`active` dua arah; CHECK aksi/target_jenis dikonfirmasi) — diuji `test:tahap-c-wadah` 7/7 (ekuivalen · tulis v9 langsung → arsip → view · soft-delete · rollback · cascade topik→lampiran · paritas + ledger) + golden identik. **batch 6 klaster pesan trunk ✅ (Tahap C-6)**: 173 situs 6 tabel (`percakapan`→`v9.messages_threads`, `peserta`→`v9.messages_participants`, `pesan`→`v9.messages`, `pembaca`→`v9.messages_reads`, `lampiran`→`v9.messages_attachments`, `sembunyi`→`v9.messages_hidden`) di 14 file → tabel v9 langsung (proyeksi/RETURNING rename diberi `AS nama-lama` — kunci baris JS & CTE utuh; binding alias per literal utuh + bare rename ter-gate trunk — kolom tabel rest ber-nama sama `reaksi.pesan_id`/`pin.percakapan_id`/`kehadiran.aktif_pada`/`permintaan.*` TIDAK tersentuh di literal campur) — diuji `test:tahap-c-pesan-trunk` 7/7 (penjaga sumber · ekuivalen 6 tabel · tulis v9 langsung → arsip → view · dua arah view↔v9 · rollback · cascade percakapan→turunan+arsip · paritas + ledger) + golden identik; **perbaikan bug pra-ada: migrasi 0130 mengoreksi `v9.preferensi_view_write` (cabang INSERT merujuk `NEW.updated_at` yang bukan kolom view → semua tulis lewat view `pesan.preferensi` gagal; dibuktikan di pohon bersih main@5423030 — `test:pesan-e2e` "Preferensi 200" 500 sebelum PR ini, kini hijau)**. **klaster pesan rest ✅ (Tahap C-7 — TAHPA C TUNTAS)**: 8 tabel (`permintaan`→`v9.messages_requests` [unique parsial terjaga], `preferensi`→`v9.messages_preferences`, `blokir`→`v9.messages_blocks`, `kehadiran`→`v9.messages_presence` [thread_id ON DELETE SET NULL], `langganan_push`→`v9.messages_push_subscriptions` [endpoint unik], `email_ringkasan`→`v9.messages_email_digests` [dedupe unik], `reaksi`→`v9.messages_reactions`, `pin`→`v9.messages_pins`) — 63 situs/10 file ke tabel v9 langsung (transform ter-skrip v4: proyeksi `AS nama-lama` + binding alias per literal utuh; bug urutan rename-alias ditemukan & diperbaiki — lihat Langkah 70); `scripts/test-tahap-c-pesan-rest.mjs` 7/7 + revisi harness `verify-mobile-push-opt-in` & `test-notifikasi-push` ke dunia pasca-C-7. Sisa: §5 langkah 5 (pantau N rilis tanpa baca legacy → arsip schema lama TANPA DROP). **Deploy produksi 2026-12 (Langkah 69): migrasi 0122–0131 diterapkan ke DB produksi (ledger 137=137 parity hijau); bug GRANT self-owner diperbaiki 0131; komunitas/pesan pulih di `srikandibuana.vercel.app`.**
- N rilis pemantauan = usulan awal (2) — **belum ditetapkan**, disahkan saat eksekusi dimulai.
- `pesan.langganan_push` membawa endpoint VAPID pihak ketiga — pemindahan harus mempertahankan nilai terenkripsi apa adanya (jangan mutasi rahasia).
