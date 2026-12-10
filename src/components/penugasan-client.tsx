"use client";

/**
 * Komponen interaktif halaman Penugasan Peran:
 * - PilihPersonel — pencarian + penyaring daftar akun; pilih personel tanpa
 *   mengetik manual (data sudah terdaftar dari komunitas);
 * - IsiDataOrang — saran nama dari data komunitas (pencarian pintar) yang
 *   mengisi email & nomor WhatsApp otomatis saat nama dipilih.
 */
import { useMemo, useState } from "react";

export function PilihPersonel({
  akun,
  name,
  awal = "",
}: {
  akun: { id: string; label: string }[];
  name: string;
  awal?: string;
}) {
  const [cari, setCari] = useState("");
  const [pilih, setPilih] = useState(awal);
  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const daftar = q ? akun.filter((a) => a.label.toLowerCase().includes(q)) : akun;
    return daftar.slice(0, 60);
  }, [akun, cari]);
  return (
    <div className="mt-1 space-y-1.5">
      <input
        type="text"
        value={cari}
        onChange={(e) => setCari(e.target.value)}
        aria-label="Cari personel (nama atau email)"
        placeholder="Ketik untuk menyaring daftar…"
        className="sb-input !h-9 text-[11px]"
      />
      <input type="hidden" name={name} value={pilih} />
      <div className="max-h-40 overflow-y-auto rounded-[11px] border border-line">
        {tersaring.length === 0 ? (
          <p className="px-3 py-2.5 text-[11px] text-muted">Tidak ada personel yang cocok.</p>
        ) : (
          tersaring.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={pilih === a.id}
              onClick={() => setPilih(a.id)}
              className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] transition ${
                pilih === a.id ? "bg-[var(--sb-primary-50)] font-semibold text-primary-900" : "text-ink2 hover:bg-paper"
              }`}
            >
              {a.label}
            </button>
          ))
        )}
      </div>
      <p className="text-[10px] text-muted2">
        {pilih ? "Personel terpilih — tinggal pilih jabatan lalu simpan." : "Belum ada personel dipilih."}
      </p>
    </div>
  );
}

export function IsiDataOrang({
  orang,
  awalNama = "",
  awalEmail = "",
  awalTelepon = "",
}: {
  orang: { nama: string; email: string; telepon: string }[];
  awalNama?: string;
  awalEmail?: string;
  awalTelepon?: string;
}) {
  const [nama, setNama] = useState(awalNama);
  const [email, setEmail] = useState(awalEmail);
  const [telepon, setTelepon] = useState(awalTelepon);

  function ubahNama(nilai: string) {
    setNama(nilai);
    const cocok = orang.find((o) => o.nama.toLowerCase() === nilai.trim().toLowerCase());
    if (cocok) {
      setEmail(cocok.email);
      setTelepon(cocok.telepon);
    }
  }

  return (
    <div className="contents">
      <label className="block text-[11px] font-semibold text-ink2">
        Nama lengkap (wajib)
        <input
          name="nama"
          required
          minLength={3}
          maxLength={160}
          list="saran-nama-komunitas"
          value={nama}
          onChange={(e) => ubahNama(e.target.value)}
          className="sb-input mt-1 !h-9 text-[11px]"
          placeholder="Ketik nama — atau pilih dari data komunitas"
        />
      </label>
      <datalist id="saran-nama-komunitas">
        {orang.map((o) => (
          <option key={`${o.nama}-${o.email}`} value={o.nama}>
            {o.email}
          </option>
        ))}
      </datalist>
      <label className="block text-[11px] font-semibold text-ink2">
        Email (wajib)
        <input
          name="email"
          required
          type="email"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="sb-input mt-1 !h-9 text-[11px]"
          placeholder="nama@email.com"
        />
      </label>
      <label className="block text-[11px] font-semibold text-ink2">
        Nomor WhatsApp
        <input
          name="telepon"
          maxLength={20}
          value={telepon}
          onChange={(e) => setTelepon(e.target.value)}
          className="sb-input mt-1 !h-9 text-[11px]"
          placeholder="Opsional — untuk pencocokan data"
        />
      </label>
    </div>
  );
}
