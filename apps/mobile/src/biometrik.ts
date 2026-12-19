/**
 * Kunci biometrik perangkat (sidik jari / Face ID) untuk aplikasi mobile.
 *
 * Prinsip jujur: kunci ini melindungi akses aplikasi di perangkat ini saja.
 * Bila perangkat tidak punya sensor atau belum terdaftar, kami katakan
 * apa adanya — tidak pernah mengklaim "terkunci" bila tidak demikian.
 * Fallback kunci/PIN perangkat diizinkan (`disableDeviceFallback: false`)
 * agar pengguna tidak terkunci keluar dari akunnya sendiri.
 */
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

const KUNCI_PENYIMPANAN = "sb_v9_biometric_lock";

export type InfoBiometrik = {
  /** Perangkat punya sensor biometrik. */
  tersedia: boolean;
  /** Perangkat punya data biometrik yang terdaftar di sistem. */
  terdaftar: boolean;
  /** "Face ID", "Sidik jari", atau "Biometrik". */
  label: string;
  /** Penjelasan jujur bila tidak tersedia. */
  pesan: string;
};

export async function bacaKunciBiometrik(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(KUNCI_PENYIMPANAN)) === "1";
  } catch {
    return false;
  }
}

export async function aturKunciBiometrik(aktif: boolean): Promise<void> {
  try {
    if (aktif) await SecureStore.setItemAsync(KUNCI_PENYIMPANAN, "1");
    else await SecureStore.deleteItemAsync(KUNCI_PENYIMPANAN);
  } catch {
    /* gagal simpan = kunci tetap nonaktif; jangan klaim sebaliknya */
  }
}

export async function infoBiometrik(): Promise<InfoBiometrik> {
  try {
    const [punyaSensor, terdaftar, jenis] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const label = jenis.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ? "Face ID"
      : jenis.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        ? "Sidik jari"
        : "Biometrik";
    const pesan = !punyaSensor
      ? "Perangkat ini tidak memiliki sensor biometrik."
      : !terdaftar
        ? `Belum ada ${label.toLowerCase()} yang terdaftar di perangkat. Daftarkan lewat pengaturan sistem terlebih dahulu.`
        : "";
    return { tersedia: punyaSensor, terdaftar, label, pesan };
  } catch {
    return {
      tersedia: false,
      terdaftar: false,
      label: "Biometrik",
      pesan: "Status biometrik perangkat tidak dapat dibaca.",
    };
  }
}

export async function autentikasiBiometrik(alasan: string): Promise<{ ok: boolean; pesan: string }> {
  try {
    const hasil = await LocalAuthentication.authenticateAsync({
      promptMessage: alasan,
      cancelLabel: "Batal",
      disableDeviceFallback: false,
    });
    if (hasil.success) return { ok: true, pesan: "" };
    const pesan =
      hasil.error === "user_cancel" || hasil.error === "system_cancel"
        ? "Verifikasi dibatalkan."
        : "Verifikasi biometrik belum berhasil. Coba lagi atau gunakan kunci perangkat Anda.";
    return { ok: false, pesan };
  } catch {
    return { ok: false, pesan: "Verifikasi biometrik tidak tersedia saat ini." };
  }
}
