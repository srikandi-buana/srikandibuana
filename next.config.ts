import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const config: NextConfig = {
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
  async redirects() {
    return [
      { source: "/pendaftaran/keanggotaan", destination: "/pendaftaran?langkah=keanggotaan", permanent: true },
      { source: "/pendaftaran/komunitas", destination: "/pendaftaran?langkah=daftar", permanent: true },
      { source: "/pendaftaran/mitra", destination: "/pendaftaran?langkah=mitra", permanent: true },
      // Ruang publik → lingkungan dashboard (2026-12-09): forum & dokumen pindah ke
      // dashboard; detail produk /produk/[slug] + QR tetap publik.
      // Keputusan user 2026-12-24 (#E7 = A): redirect /produk & /produk/pemesanan
      // DICABUT — etalase kembali publik sesuai mandat §4 (audit paparan: query hanya
      // produk active+published, tanpa harga pokok/stok/catatan). Redirect /dokumen
      // → /app/dokumen MASIH BERLAKU = keputusan terpisah (menunggu user, #E8).
      { source: "/dokumen", destination: "/app/dokumen", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/app/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      { source: "/:path*", headers: securityHeaders },
      { source: "/aktivasi-anggota/:path*", headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
      { source: "/verifikasi-surat/:path*", headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
    ];
  },
};

export default config;
