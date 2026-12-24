# E2E Produksi Berkelanjutan — Rutin Pemantauan Kesehatan

> V10 · 2026-12-24. Dasar: `DAFTAR-PRIORITAS-TERBUKA.md` #10 ("e2e produksi
> berkelanjutan") + aturan "build success ≠ aplikasi sehat" & "setiap angka
> dashboard = query yang bisa ditelusuri".

## 1. Apa yang dijalankan

`scripts/smoke-produksi.mjs --url <produksi> --menyeluruh --json` — **READ-ONLY,
GET saja, tanpa kredensial, tanpa tulis data**:

| Cek | Ekspektasi |
|---|---|
| `GET /api/healthz` | 200, mulai `ok ` (probe DB) |
| `GET /` · `GET /masuk` | 200 HTML utuh |
| `GET /api/wilayah?level=provinces` | 200 JSON |
| `GET /gabung` | 200 HTML (boleh dialihkan ke `/masuk?mode=daftar` — perilaku sah) |
| `GET /komunitas` | 200/307, berisi |
| `GET /forum` | 200 HTML (boleh dialihkan ke `/masuk` — forum butuh login) |
| `GET /masuk` memuat `Lupa sandi?` | affordance reset sandi hadir (sakelar klien; **bukan** rute `/lupa-sandi` — rute itu tidak ada di implementasi, dibuktikan fetch nyata 2026-12-24) |
| `GET /verifikasi-surat/<64 hex nol>` | 200/404 dengan halaman jujur "Kode tidak ditemukan" — **bukan 500** |
| `GET /api/public-site/banner` | 200/404 |

Exit 0 = semua lolos · exit 1 = ada gagal (daftar lengkap) · exit 2 = tanpa target.
Keluaran `--json` = mesin-baca untuk pemantauan.

## 2. Rutinnya

`.github/workflows/e2e-produksi.yml` — **terjadwal tiap 6 jam** (`cron: 43 */6 * * *`)
+ `workflow_dispatch` manual. Gagal = **run merah di Actions** (sumber kejadian
nyata, bukan notifikasi hiasan). Pola ini konsisten dengan
`keep-supabase-awake.yml` yang sudah menjadwalkan ping produksi per jam.

## 3. Alternatif yang dibandingkan

| Opsi | Isi | Kelebihan | Kekurangan |
|---|---|---|---|
| **A (dipilih)** | GitHub Actions terjadwal menjalankan smoke read-only | Nol perubahan produksi; terlihat di repo; gratis (repo publik); konsisten dgn keep-supabase-awake | Bergantung pada jadwal GitHub (bisa meleset beberapa menit) |
| B | Vercel Cron → endpoint health khusus | Terintegrasi Vercel | **Mengubah konfigurasi produksi → butuh izin terpisah**; Hobby terbatas |
| C | Manual tiap rilis saja (status quo) | Sederhana | Tidak berkelanjutan — jendela buta antar rilis |

## 4. Saat merah (runbook ringkas)

1. Buka run Actions → lihat cek mana yang gagal + detail status/ms.
2. Cek manual: `npm run smoke:produksi -- --url https://srikandibuana.vercel.app --menyeluruh`.
3. Cek deploy terakhir (Vercel) + `/api/healthz`; bila DB → lihat `RENCANA-DEPLOY-PRODUKSI.md`.
4. **Jangan** "memperbaiki" dengan mengubah asersi — asersi = kontrak; perubahan kontrak
   = PR tersendiri dengan alasan.

## 5. Ledger jendela N=3 (§5 langkah 5)

Pemantauan per-rilis tetap tercatat di `PEMANTAUAN-LANGKAH-5.md` §7 — rutin ini
melengkapi (bukti berkala antar rilis), bukan menggantikan.
