/** Pemformatan waktu chat (jam, tanggal pemisah, waktu relatif kehadiran). */

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function jamMenit(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}`;
}

export function kunciTanggal(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function labelTanggal(iso: string): string {
  const d = new Date(iso);
  const sekarang = new Date();
  const kemarin = new Date(sekarang);
  kemarin.setDate(kemarin.getDate() - 1);
  const teksTanggal = `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  if (kunciTanggal(iso) === kunciTanggal(sekarang.toISOString())) return `Hari ini, ${teksTanggal}`;
  if (kunciTanggal(iso) === kunciTanggal(kemarin.toISOString())) return `Kemarin, ${teksTanggal}`;
  return `${HARI[d.getDay()]}, ${teksTanggal}`;
}

export function waktuDaftar(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const sekarang = new Date();
  if (kunciTanggal(iso) === kunciTanggal(sekarang.toISOString())) return jamMenit(iso);
  const kemarin = new Date(sekarang);
  kemarin.setDate(kemarin.getDate() - 1);
  if (kunciTanggal(iso) === kunciTanggal(kemarin.toISOString())) return "Kemarin";
  const selisihHari = Math.floor((sekarang.getTime() - d.getTime()) / 86_400_000);
  if (selisihHari < 7) return HARI[d.getDay()];
  return `${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)}`;
}

export function labelTerakhirDilihat(iso: string | null): string {
  if (!iso) return "Terakhir dilihat baru saja";
  const selisih = Date.now() - Date.parse(iso);
  if (selisih < 60_000) return "Terakhir dilihat baru saja";
  if (selisih < 3_600_000) return `Terakhir dilihat ${Math.floor(selisih / 60_000)} menit lalu`;
  if (kunciTanggal(iso) === kunciTanggal(new Date().toISOString())) {
    return `Terakhir dilihat pukul ${jamMenit(iso)}`;
  }
  return `Terakhir dilihat ${waktuDaftar(iso)}`;
}

export function ukuranBerkas(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
