/**
 * subscription-plans.ts — Definisi paket langganan & modul premium (langkah 52).
 *
 * Sumber kebenaran tunggal untuk paywall modul: tier menentukan modul premium
 * mana yang terbuka. Harga/billing belum ada di sini (penagihan dikelola manual;
 * halaman harga = langkah 54). Rujukan: dokumen induk Gelombang M + PR langkah 52.
 *
 * Catatan jujur: paywall ini BATAS KOMERSIAL di sisi server (aksi/rute menolak
 * dengan alasan terbuka). BATAS KEAMANAN tetap hak akses per peran (can(...)).
 */

export type TierKey = "dasar" | "pro" | "lembaga";
export type PremiumModuleKey = "ai" | "bank" | "mobile";

export interface PremiumModuleDef {
  key: PremiumModuleKey;
  label: string;
  deskripsi: string;
}

/** Modul premium yang di-paywall (sesuai Paradigma Baru: AI, integrasi bank, mobile). */
export const PREMIUM_MODULES: Record<PremiumModuleKey, PremiumModuleDef> = {
  ai: {
    key: "ai",
    label: "Modul AI",
    deskripsi: "Tanya Srikandi, draf laporan AI, dan analitik cerdas.",
  },
  bank: {
    key: "bank",
    label: "Integrasi bank",
    deskripsi: "Impor mutasi bank, pencocokan otomatis, dan rekonsiliasi.",
  },
  mobile: {
    key: "mobile",
    label: "Aplikasi mobile",
    deskripsi: "Aplikasi anggota & pengurus di ponsel (bootstrap /api/mobile).",
  },
};

export interface SubscriptionPlanDef {
  key: TierKey;
  label: string;
  tagline: string;
  modules: readonly PremiumModuleKey[];
}

/** Paket bertingkat: Dasar (KWT kecil) → Pro (multi-bidang) → Lembaga (donor/pemerintah). */
export const SUBSCRIPTION_PLANS: Record<TierKey, SubscriptionPlanDef> = {
  dasar: {
    key: "dasar",
    label: "Dasar",
    tagline: "Operasi inti satu organisasi — untuk KWT kecil.",
    modules: [],
  },
  pro: {
    key: "pro",
    label: "Pro",
    tagline: "Multi-bidang: modul AI + integrasi bank.",
    modules: ["ai", "bank"],
  },
  lembaga: {
    key: "lembaga",
    label: "Lembaga",
    tagline: "Lembaga/donor/pemerintah: semua modul termasuk aplikasi mobile.",
    modules: ["ai", "bank", "mobile"],
  },
};

export const TIER_URUT: readonly TierKey[] = ["dasar", "pro", "lembaga"];

export function isTierKey(value: string): value is TierKey {
  return value === "dasar" || value === "pro" || value === "lembaga";
}

export function isPremiumModuleKey(value: string): value is PremiumModuleKey {
  return value === "ai" || value === "bank" || value === "mobile";
}

/** Modul premium yang terbuka pada sebuah tier (progresif: dasar ⊂ pro ⊂ lembaga). */
export function modulesFor(tier: TierKey): readonly PremiumModuleKey[] {
  return SUBSCRIPTION_PLANS[tier].modules;
}

export function modulTermasuk(tier: TierKey, moduleKey: PremiumModuleKey): boolean {
  return SUBSCRIPTION_PLANS[tier].modules.includes(moduleKey);
}
