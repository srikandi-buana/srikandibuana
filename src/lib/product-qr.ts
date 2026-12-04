// QR produk untuk kemasan — Horizon 1 "cerita & QR".
// Setiap kode mengarah ke halaman publik produk; bukan sertifikat
// ketertelusuran maupun sertifikasi (kualifikasi jujur).

import QRCode from "qrcode";

export function productPublicUrl(slug: string): string {
  const raw =
    process.env.APP_URL ||
    process.env.DOCUMENT_VERIFICATION_ORIGIN ||
    "https://srikandibuana.vercel.app";
  const origin = new URL(raw);
  if (origin.protocol !== "https:" || origin.username || origin.password) {
    throw new Error("Product origin must be trusted HTTPS");
  }
  return `${origin.origin}/produk/${encodeURIComponent(slug)}`;
}

export async function productQrDataUrl(slug: string, size = 240): Promise<string> {
  return QRCode.toDataURL(productPublicUrl(slug), {
    errorCorrectionLevel: "M",
    width: size,
    margin: 4,
  });
}

export interface ProductQrLabelLines {
  name: string;
  origin: string;
  hint: string;
  footer: string;
}

export function lotPublicUrl(slug: string): string {
  const raw =
    process.env.APP_URL ||
    process.env.DOCUMENT_VERIFICATION_ORIGIN ||
    "https://srikandibuana.vercel.app";
  const origin = new URL(raw);
  if (origin.protocol !== "https:" || origin.username || origin.password) {
    throw new Error("Product origin must be trusted HTTPS");
  }
  return `${origin.origin}/lot/${encodeURIComponent(slug)}`;
}

export async function lotQrDataUrl(slug: string, size = 240): Promise<string> {
  return QRCode.toDataURL(lotPublicUrl(slug), {
    errorCorrectionLevel: "M",
    width: size,
    margin: 4,
  });
}

export interface LotQrLabelLines {
  code: string;
  product: string;
  harvest: string;
  hint: string;
  footer: string;
}

export function lotQrLabelLines(
  lotCode: string,
  productName: string,
  harvestLabel: string | null,
): LotQrLabelLines {
  return {
    code: lotCode.trim().slice(0, 40),
    product: productName.trim().slice(0, 60),
    harvest: harvestLabel && harvestLabel.trim() ? `Panen ${harvestLabel.trim()}` : "Panen tercatat kelompok",
    hint: "Pindai untuk riwayat lot panen",
    footer: "KWT Srikandi Buana",
  };
}

export function productQrLabelLines(productName: string, originLabel: string | null): ProductQrLabelLines {
  const name = productName.trim().slice(0, 80);
  return {
    name,
    origin: originLabel && originLabel.trim() ? `Asal: ${originLabel.trim().slice(0, 80)}` : "Asal: KWT Srikandi Buana",
    hint: "Pindai untuk cerita & asal produk",
    footer: "KWT Srikandi Buana",
  };
}
