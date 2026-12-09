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
      // Ruang publik → lingkungan dashboard (2026-12-09): forum & produk pindah
      // ke dashboard (layaknya Komunitas); dokumen publik ke lingkup pengurus.
      // Detail produk /produk/[slug] + QR tetap publik untuk label ketertelusuran.
      { source: "/dokumen", destination: "/app/dokumen", permanent: false },
      { source: "/produk", destination: "/app/produk", permanent: false },
      { source: "/produk/pemesanan", destination: "/app/produk", permanent: false },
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
