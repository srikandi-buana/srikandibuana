"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Btn, Modal } from "@/components/act";
import { listEditorMedia, type EditorMediaItem } from "@/app/actions/editor-media";
import { sanitizeRichHtml } from "@/lib/rich-text";

export type UkuranGambar = "sb-img-sm" | "sb-img-md" | "sb-img-lg";
export type PosisiGambar = "sb-img-left" | "sb-img-center" | "sb-img-right";

export interface OpsiGambar {
  src: string;
  alt: string;
  caption: string;
  size: UkuranGambar;
  align: PosisiGambar;
}

const ukuranLabel: Record<UkuranGambar, string> = {
  "sb-img-sm": "Kecil",
  "sb-img-md": "Sedang",
  "sb-img-lg": "Penuh",
};
const posisiLabel: Record<PosisiGambar, string> = {
  "sb-img-left": "Kiri",
  "sb-img-center": "Tengah",
  "sb-img-right": "Kanan",
};

/* ------------------------------------------------------------------ */
/* Pemotong gambar (pan + zoom, bingkai tetap)                          */
/* ------------------------------------------------------------------ */
function PemotongGambar({
  urlSumber,
  rasio,
  onBatal,
  onGunakan,
}: {
  urlSumber: string;
  rasio: number | null;
  onBatal: () => void;
  onGunakan: (blob: Blob) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gambarRef = useRef<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [geser, setGeser] = useState({ x: 0, y: 0 });
  const [siap, setSiap] = useState(false);
  const seret = useRef<{ x: number; y: number; gx: number; gy: number } | null>(null);

  const lebarBingkai = 420;
  const tinggiBingkai = rasio ? Math.round(lebarBingkai / rasio) : Math.round(lebarBingkai * 0.66);

  const gambarUlang = useCallback(() => {
    const canvas = canvasRef.current;
    const img = gambarRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const skala = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight) * zoom;
    const w = img.naturalWidth * skala;
    const h = img.naturalHeight * skala;
    ctx.drawImage(img, (canvas.width - w) / 2 + geser.x, (canvas.height - h) / 2 + geser.y, w, h);
  }, [zoom, geser]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      gambarRef.current = img;
      setSiap(true);
    };
    img.src = urlSumber;
  }, [urlSumber]);

  useEffect(() => {
    if (siap) gambarUlang();
  }, [siap, gambarUlang]);

  const potong = () => {
    const canvas = canvasRef.current;
    const img = gambarRef.current;
    if (!canvas || !img) return;
    const skalaHasil = 2;
    const keluaran = document.createElement("canvas");
    keluaran.width = canvas.width * skalaHasil;
    keluaran.height = canvas.height * skalaHasil;
    const ctx = keluaran.getContext("2d");
    if (!ctx) return;
    const skala = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight) * zoom;
    const w = img.naturalWidth * skala * skalaHasil;
    const h = img.naturalHeight * skala * skalaHasil;
    ctx.drawImage(
      img,
      (keluaran.width - w) / 2 + geser.x * skalaHasil,
      (keluaran.height - h) / 2 + geser.y * skalaHasil,
      w,
      h,
    );
    keluaran.toBlob(
      (blob) => {
        if (blob) onGunakan(blob);
      },
      img.src.endsWith(".png") ? "image/png" : "image/jpeg",
      0.92,
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={lebarBingkai}
          height={tinggiBingkai}
          className="max-w-full cursor-move rounded-lg border border-line"
          onPointerDown={(event) => {
            (event.target as HTMLCanvasElement).setPointerCapture(event.pointerId);
            seret.current = { x: event.clientX, y: event.clientY, gx: geser.x, gy: geser.y };
          }}
          onPointerMove={(event) => {
            if (!seret.current) return;
            setGeser({
              x: seret.current.gx + (event.clientX - seret.current.x),
              y: seret.current.gy + (event.clientY - seret.current.y),
            });
          }}
          onPointerUp={() => {
            seret.current = null;
          }}
        />
      </div>
      <label className="flex items-center gap-2 text-[11px] font-semibold text-ink2">
        Perbesar
        <input
          type="range"
          min={1}
          max={3}
          step={0.02}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          className="flex-1"
        />
      </label>
      <p className="text-[10.5px] text-muted">Geser gambar di bawah bingkai untuk mengatur bagian yang dipakai.</p>
      <div className="flex justify-end gap-2">
        <Btn type="button" size="sm" onClick={onBatal}>
          Batal
        </Btn>
        <Btn type="button" size="sm" variant="primary" onClick={potong}>
          Gunakan potongan
        </Btn>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog gambar: unggah + potong + pustaka + opsi                       */
/* ------------------------------------------------------------------ */
export function DialogGambar({
  open,
  onClose,
  awal,
  onSimpan,
  judul,
}: {
  open: boolean;
  onClose: () => void;
  awal: OpsiGambar | null;
  onSimpan: (opsi: OpsiGambar) => void;
  judul: string;
}) {
  const [tab, setTab] = useState<"unggah" | "pustaka">("unggah");
  const [daftar, setDaftar] = useState<EditorMediaItem[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [mengunggah, setMengunggah] = useState(false);
  const [modePotong, setModePotong] = useState(false);
  const [pratinjau, setPratinjau] = useState<string | null>(null);
  const berkasTertunda = useRef<File | Blob | null>(null);
  const objectUrl = useRef<string | null>(null);

  const [src, setSrc] = useState<string>(awal?.src ?? "");
  const [alt, setAlt] = useState(awal?.alt ?? "");
  const [caption, setCaption] = useState(awal?.caption ?? "");
  const [size, setSize] = useState<UkuranGambar>(awal?.size ?? "sb-img-md");
  const [align, setAlign] = useState<PosisiGambar>(awal?.align ?? "sb-img-center");

  useEffect(() => {
    if (!open) return;
    setSrc(awal?.src ?? "");
    setAlt(awal?.alt ?? "");
    setCaption(awal?.caption ?? "");
    setSize(awal?.size ?? "sb-img-md");
    setAlign(awal?.align ?? "sb-img-center");
    setGalat(null);
    setModePotong(false);
    berkasTertunda.current = null;
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    }
    setPratinjau(null);
    if (tab === "pustaka" && daftar === null) {
      listEditorMedia("image").then((items) => setDaftar(items));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pilihBerkas = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setGalat("Berkas harus berupa gambar (JPEG, PNG, WebP, atau GIF).");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setGalat("Ukuran gambar maksimal 3 MB.");
      return;
    }
    setGalat(null);
    berkasTertunda.current = file;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setPratinjau(objectUrl.current);
  };

  const unggahLaluSimpan = async () => {
    const berkas = berkasTertunda.current;
    if (!berkas) return;
    setMengunggah(true);
    setGalat(null);
    try {
      const form = new FormData();
      form.append("file", berkas, "gambar-konten");
      form.append("category", "content-image");
      form.append("scope_kind", "self");
      const res = await fetch("/api/files", { method: "POST", body: form });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setGalat(data.error ?? "Unggah gagal. Coba lagi.");
        return;
      }
      onSimpan({ src: `/api/public-media/${data.id}`, alt, caption, size, align });
      onClose();
    } catch {
      setGalat("Unggah gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setMengunggah(false);
    }
  };

  const simpan = () => {
    if (berkasTertunda.current) {
      void unggahLaluSimpan();
      return;
    }
    if (!src) {
      setGalat("Pilih atau unggah gambar terlebih dahulu.");
      return;
    }
    onSimpan({ src, alt, caption, size, align });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={judul}
      width={640}
      footer={
        <>
          <Btn type="button" onClick={onClose}>
            Batal
          </Btn>
          <Btn type="button" variant="primary" loading={mengunggah} onClick={simpan}>
            {awal ? "Simpan perubahan" : "Sisipkan gambar"}
          </Btn>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex gap-1 rounded-lg bg-paper p-1">
          {(["unggah", "pustaka"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                if (t === "pustaka" && daftar === null) listEditorMedia("image").then((items) => setDaftar(items));
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-[11.5px] font-semibold ${
                tab === t ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {t === "unggah" ? "Unggah baru" : "Dari pustaka"}
            </button>
          ))}
        </div>

        {modePotong && pratinjau ? (
          <PemotongGambar
            urlSumber={pratinjau}
            rasio={null}
            onBatal={() => setModePotong(false)}
            onGunakan={(blob) => {
              berkasTertunda.current = blob;
              if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
              objectUrl.current = URL.createObjectURL(blob);
              setPratinjau(objectUrl.current);
              setModePotong(false);
            }}
          />
        ) : null}

        {!modePotong && tab === "unggah" ? (
          <div className="space-y-2">
            <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-line bg-paper/60 px-4 py-5 text-center hover:border-primary-700">
              <span className="text-[12px] font-semibold text-ink">Klik untuk memilih gambar</span>
              <span className="text-[10.5px] text-muted">JPEG/PNG/WebP/GIF · maksimal 3 MB</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(event) => pilihBerkas(event.target.files?.[0] ?? null)}
              />
            </label>
            {pratinjau ? (
              <div className="flex items-start gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pratinjau} alt="Pratinjau" className="h-24 w-24 rounded-lg border border-line object-cover" />
                <Btn type="button" size="sm" onClick={() => setModePotong(true)}>
                  Potong gambar
                </Btn>
              </div>
            ) : null}
          </div>
        ) : null}

        {!modePotong && tab === "pustaka" ? (
          <div className="max-h-64 overflow-y-auto">
            {daftar === null ? (
              <p className="p-4 text-center text-[11px] text-muted">Memuat pustaka…</p>
            ) : daftar.length === 0 ? (
              <p className="p-4 text-center text-[11px] text-muted">Belum ada gambar di pustaka. Unggah lewat tab “Unggah baru”.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {daftar.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSrc(`/api/public-media/${item.id}`);
                      berkasTertunda.current = null;
                      if (objectUrl.current) {
                        URL.revokeObjectURL(objectUrl.current);
                        objectUrl.current = null;
                      }
                      setPratinjau(null);
                    }}
                    className={`overflow-hidden rounded-lg border-2 ${
                      src === `/api/public-media/${item.id}` ? "border-primary-700" : "border-line hover:border-primary-700/50"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/public-media/${item.id}`} alt={item.file_name} className="h-20 w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {!modePotong ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink2">Teks alternatif (pembaca layar)</span>
              <input value={alt} maxLength={180} onChange={(event) => setAlt(event.target.value)} className="sb-input" placeholder="Deskripsi singkat gambar" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink2">Keterangan (tampil di bawah gambar)</span>
              <input value={caption} maxLength={300} onChange={(event) => setCaption(event.target.value)} className="sb-input" placeholder="Opsional" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink2">Ukuran</span>
              <select value={size} onChange={(event) => setSize(event.target.value as UkuranGambar)} className="sb-input">
                {(Object.keys(ukuranLabel) as UkuranGambar[]).map((k) => (
                  <option key={k} value={k}>{ukuranLabel[k]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink2">Posisi</span>
              <select value={align} onChange={(event) => setAlign(event.target.value as PosisiGambar)} className="sb-input">
                {(Object.keys(posisiLabel) as PosisiGambar[]).map((k) => (
                  <option key={k} value={k}>{posisiLabel[k]}</option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {galat ? (
          <p role="alert" className="text-[11px] font-semibold text-danger">
            {galat}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog lampiran berkas                                              */
/* ------------------------------------------------------------------ */
export function DialogLampiran({
  open,
  onClose,
  onSimpan,
}: {
  open: boolean;
  onClose: () => void;
  onSimpan: (nama: string, href: string) => void;
}) {
  const [daftar, setDaftar] = useState<EditorMediaItem[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [mengunggah, setMengunggah] = useState(false);

  useEffect(() => {
    if (!open) return;
    setGalat(null);
    if (daftar === null) listEditorMedia("file").then((items) => setDaftar(items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const unggah = async (file: File | null) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setGalat("Ukuran berkas maksimal 3 MB.");
      return;
    }
    setMengunggah(true);
    setGalat(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("category", "content-attachment");
      form.append("scope_kind", "self");
      const res = await fetch("/api/files", { method: "POST", body: form });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setGalat(data.error ?? "Unggah gagal.");
        return;
      }
      onSimpan(file.name, `/api/files/${data.id}`);
      onClose();
    } catch {
      setGalat("Unggah gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setMengunggah(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Sisipkan lampiran berkas" width={560}>
      <div className="space-y-3">
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-line bg-paper/60 px-4 py-4 text-center hover:border-primary-700">
          <span className="text-[12px] font-semibold text-ink">Unggah berkas baru</span>
          <span className="text-[10.5px] text-muted">Maksimal 3 MB · akses mengikuti aturan Berkas</span>
          <input type="file" className="hidden" onChange={(event) => void unggah(event.target.files?.[0] ?? null)} />
        </label>
        {daftar && daftar.length ? (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-ink2">Atau pilih dari pustaka</p>
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {daftar.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSimpan(item.file_name, `/api/files/${item.id}`);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left hover:border-primary-700/60 hover:bg-paper"
                >
                  <span aria-hidden="true">📎</span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink">{item.file_name}</span>
                  <span className="shrink-0 text-[10px] text-muted">{Math.max(1, Math.round(item.bytes / 1024))} KB</span>
                </button>
              ))}
            </div>
          </div>
        ) : daftar ? (
          <p className="text-[11px] text-muted">Belum ada berkas lampiran di pustaka.</p>
        ) : null}
        {galat ? (
          <p role="alert" className="text-[11px] font-semibold text-danger">
            {galat}
          </p>
        ) : null}
        {mengunggah ? <p className="text-[11px] text-muted">Mengunggah…</p> : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog sumber HTML                                                  */
/* ------------------------------------------------------------------ */
export function DialogSumber({
  open,
  onClose,
  htmlAwal,
  onTerapkan,
}: {
  open: boolean;
  onClose: () => void;
  htmlAwal: string;
  onTerapkan: (html: string) => void;
}) {
  const [teks, setTeks] = useState(htmlAwal);
  const [galat, setGalat] = useState<string | null>(null);
  const tutup = onClose;

  useEffect(() => {
    if (open) {
      setTeks(htmlAwal);
      setGalat(null);
    }
  }, [open, htmlAwal]);

  return (
    <Modal
      open={open}
      onClose={tutup}
      title="Sumber HTML"
      width={680}
      description="Edit mentah isi konten. Semua tag di luar daftar izin akan dibuang otomatis saat diterapkan."
      footer={
        <>
          <Btn type="button" onClick={tutup}>
            Batal
          </Btn>
          <Btn
            type="button"
            variant="primary"
            onClick={() => {
              try {
                onTerapkan(sanitizeRichHtml(teks));
                tutup();
              } catch {
                setGalat("HTML tidak dapat diterapkan.");
              }
            }}
          >
            Terapkan
          </Btn>
        </>
      }
    >
      <textarea
        value={teks}
        onChange={(event) => setTeks(event.target.value)}
        rows={14}
        spellCheck={false}
        className="sb-input w-full font-mono text-[11px] leading-relaxed"
      />
      {galat ? (
        <p role="alert" className="mt-2 text-[11px] font-semibold text-danger">
          {galat}
        </p>
      ) : null}
    </Modal>
  );
}
