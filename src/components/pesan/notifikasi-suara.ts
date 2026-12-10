/**
 * Nada notifikasi pesan — disintesis Web Audio (tanpa aset biner), meniru
 * nada pendek aplikasi pesan modern. Dapat dimatikan lewat preferensi
 * `suaraNotifikasi` (bagian 10. Komunikasi di Pengaturan).
 */
let konteks: AudioContext | null = null;

export function mainkanNadaPesan(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    konteks = konteks ?? new Ctor();
    if (konteks.state === "suspended") void konteks.resume();
    const ctx = konteks;
    const sekarang = ctx.currentTime;
    const nada: [number, number, number][] = [
      [659.25, 0, 0.16],
      [880, 0.1, 0.22],
    ];
    for (const [frekuensi, mulai, durasi] of nada) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frekuensi;
      gain.gain.setValueAtTime(0.0001, sekarang + mulai);
      gain.gain.exponentialRampToValueAtTime(0.16, sekarang + mulai + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, sekarang + mulai + durasi);
      osc.connect(gain).connect(ctx.destination);
      osc.start(sekarang + mulai);
      osc.stop(sekarang + mulai + durasi + 0.03);
    }
  } catch {
    /* audio tidak tersedia — diamkan */
  }
}
