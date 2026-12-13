"use client";

/**
 * Workspace Pesan — kotak masuk + ruang percakapan (desktop 3 area, mobile
 * layar penuh). Mengikuti rancangan referensi dengan identitas Srikandi Buana.
 * Data sepenuhnya dari /api/pesan/* (badge & isi = data nyata, tanpa angka
 * statis). Sinkronisasi: polling adaptif (lihat lib/pesan + route /status) —
 * jeda saat tab tersembunyi, langsung saat fokus.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle, Archive, ArrowLeft, Bell, BellOff, Check, CheckCheck, ChevronRight, Clock,
  Edit3, Images, Link2, MessageCircle, MoreHorizontal, Palette, Paperclip, Plus, Reply,
  Eraser, Search, Send, Settings, SmilePlus, Trash2, User, UserPlus, UserX, Users, X, Forward, Pin, PinOff } from "lucide-react";
import { Avatar } from "@/components/ui";
import type {
  DetailPercakapan, LampiranPesan, PesanChatItem, PercakapanRingkas, PermintaanPesanItem, PreferensiPesan, PinnedPesan,
} from "@/lib/pesan";
import { jamMenit, kunciTanggal, labelTanggal, labelTerakhirDilihat, ukuranBerkas, waktuDaftar } from "./format-waktu";
import { PemainSuara } from "./pemain-suara";
import { RekamSuara } from "./rekam-suara";
import { BarisReaksi } from "./aksi-pesan";
import { saranPertanyaan } from "@/lib/asisten-srikandi";
import { DialogTeruskan } from "./dialog-teruskan";
import { mainkanNadaPesan } from "./notifikasi-suara";

interface AnggotaDirektori {
  userId: string;
  nama: string;
  avatarUrl: string | null;
}

interface Props {
  identitasUserId: string;
  awalId?: string | null;
  kepada?: string | null;
}

type TabKotak = "semua" | "belum" | "pribadi" | "grup" | "arsip";

/** Pilihan wallpaper ruang percakapan — warna latar area pesan. */
const DINDING = [
  { id: "bawaan", label: "Bawaan", warna: "#eef7f2" },
  { id: "hijau", label: "Hijau muda", warna: "#dcefe3" },
  { id: "krem", label: "Krem", warna: "#f6efe1" },
  { id: "biru", label: "Biru langit", warna: "#e2edf7" },
  { id: "ungu", label: "Ungu lembut", warna: "#ebe7f5" },
  { id: "gelap", label: "Gelap", warna: "#22303a" },
] as const;

function warnaDinding(id: string): string {
  return DINDING.find((d) => d.id === id)?.warna ?? DINDING[0].warna;
}

async function ambilJson<T>(url: string, opsi?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...opsi });
  const data = (await res.json()) as T & { ok?: boolean; pesan?: string };
  if (!res.ok) throw new Error(data.pesan ?? `Permintaan gagal (${res.status})`);
  return data;
}

export function PesanWorkspace({ identitasUserId, awalId = null, kepada = null }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKotak>("semua");
  const [cari, setCari] = useState("");
  const [daftar, setDaftar] = useState<PercakapanRingkas[]>([]);
  const [infoAsisten, setInfoAsisten] = useState<{ percakapanId: string; baru: boolean } | null>(null);
  const [permintaan, setPermintaan] = useState<PermintaanPesanItem[]>([]);
  const [belumBaca, setBelumBaca] = useState({ pesan: 0, permintaan: 0 });
  const [aktifId, setAktifId] = useState<string | null>(awalId);
  const [detail, setDetail] = useState<DetailPercakapan | null>(null);
  const [pesan, setPesan] = useState<PesanChatItem[]>([]);
  const [kursor, setKursor] = useState<string | null>(null);
  const [adaLagi, setAdaLagi] = useState(false);
  const [muatRiwayat, setMuatRiwayat] = useState(false);
  const [draft, setDraft] = useState("");
  const [balasKe, setBalasKe] = useState<PesanChatItem | null>(null);
  const [kirimGagal, setKirimGagal] = useState(false);
  const [sedangKirim, setSedangKirim] = useState(false);
  const [mengetikLawan, setMengetikLawan] = useState(false);
  const [preferensi, setPreferensi] = useState<PreferensiPesan | null>(null);
  const [dialogBaru, setDialogBaru] = useState(false);
  const [dialogGrup, setDialogGrup] = useState(false);
  const [cariAnggota, setCariAnggota] = useState("");
  const [daftarAnggota, setDaftarAnggota] = useState<AnggotaDirektori[]>([]);
  const [pilihanGrup, setPilihanGrup] = useState<AnggotaDirektori[]>([]);
  const [namaGrup, setNamaGrup] = useState("");
  const [fotoGrup, setFotoGrup] = useState<File | null>(null);
  const [panelMedia, setPanelMedia] = useState(false);
  const [panelWallpaper, setPanelWallpaper] = useState(false);
  const [dinding, setDinding] = useState<string>("bawaan");
  const [menuPesan, setMenuPesan] = useState<string | null>(null);
  const [suntingId, setSuntingId] = useState<string | null>(null);
  const [suntingTeks, setSuntingTeks] = useState("");
  const [panelCari, setPanelCari] = useState(false);
  const [cariPesan, setCariPesan] = useState("");
  const [hasilCari, setHasilCari] = useState<PesanChatItem[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [pinnedBar, setPinnedBar] = useState<PinnedPesan | null>(null);
  const [dialogTeruskan, setDialogTeruskan] = useState<PesanChatItem | null>(null);
  const [hadirLawan, setHadirLawan] = useState<{ online: boolean; mengetik: boolean } | null>(null);

  const akhirRef = useRef<HTMLDivElement | null>(null);
  const draftRef = useRef(draft);
  const mengetikRef = useRef(false);
  const kursorRef = useRef<string | null>(kursor);
  draftRef.current = draft;
  kursorRef.current = kursor;

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    let hasil = daftar;
    if (tab === "belum") hasil = hasil.filter((p) => p.belumBaca > 0);
    if (tab === "pribadi") hasil = hasil.filter((p) => p.jenis === "pribadi");
    if (tab === "grup") hasil = hasil.filter((p) => p.jenis === "grup" || p.jenis === "komunitas");
    if (tab === "arsip") hasil = hasil.filter((p) => p.arsip);
    else hasil = hasil.filter((p) => !p.arsip);
    if (q) {
      hasil = hasil.filter(
        (p) => (p.judul ?? p.lawanNama ?? "").toLowerCase().includes(q) || p.pratinjau.toLowerCase().includes(q),
      );
    }
    return hasil;
  }, [daftar, tab, cari]);

  const muatKotak = useCallback(async () => {
    try {
      const data = await ambilJson<{
        percakapan: PercakapanRingkas[]; permintaan: PermintaanPesanItem[];
        asisten?: { percakapanId: string; baru: boolean } | null; ok: boolean;
      }>("/api/pesan?arsip=1");
      setDaftar(data.percakapan);
      setPermintaan(data.permintaan.filter((p) => p.status === "menunggu"));
      if (data.asisten) setInfoAsisten(data.asisten);
    } catch {
      /* jaringan sementara gagal — polling berikutnya memuat ulang */
    }
  }, []);

  const muatBadge = useCallback(async () => {
    try {
      const data = await ambilJson<{ pesan: number; permintaan: number; ok: boolean }>("/api/pesan/unread");
      setBelumBaca({ pesan: data.pesan, permintaan: data.permintaan });
    } catch {
      /* diamkan */
    }
  }, []);

  const muatPreferensi = useCallback(async () => {
    try {
      const data = await ambilJson<{ preferensi: PreferensiPesan; ok: boolean }>("/api/pesan/preferensi");
      setPreferensi(data.preferensi);
    } catch {
      /* diamkan */
    }
  }, []);

  const bukaPercakapan = useCallback(
    async (id: string, opsi: { dorong?: boolean } = {}) => {
      setAktifId(id);
      setGalat(null);
      setPanelCari(false);
      setHasilCari(null);
      setMuatRiwayat(true);
      try {
        const data = await ambilJson<{
          percakapan: DetailPercakapan;
          pesan: PesanChatItem[];
          kursor: string | null;
          adaLagi: boolean;
          ok: boolean;
        }>(`/api/pesan/${id}`);
        setDetail(data.percakapan);
        setPesan(data.pesan);
        setKursor(data.kursor);
        setAdaLagi(data.adaLagi);
        setHadirLawan(null);
        ambilJson<{ pinned: PinnedPesan | null; ok: boolean }>(`/api/pesan/${id}/pin`)
          .then((d) => setPinnedBar(d.pinned))
          .catch(() => setPinnedBar(null));
        // Tandai dibaca (hanya bila preferensi tanda_baca aktif — dihormati server).
        void fetch(`/api/pesan/${id}/baca`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }).catch(() => undefined);
        void muatKotak();
        void muatBadge();
        if (opsi.dorong !== false) router.replace(`/app/pesan/${id}`, { scroll: false });
      } catch {
        setGalat("Percakapan tidak dapat dimuat.");
      } finally {
        setMuatRiwayat(false);
      }
    },
    [muatKotak, muatBadge, router],
  );

  // Buka awal: ?kepada= (dari profil/direktori) atau id dari rute.
  useEffect(() => {
    let batal = false;
    async function awal() {
      if (kepada) {
        try {
          const data = await ambilJson<{ percakapanId: string; ok: boolean }>("/api/pesan", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kepada }),
          });
          if (!batal && data.percakapanId) void bukaPercakapan(data.percakapanId);
        } catch {
          if (!batal) setGalat("Percakapan baru tidak dapat dibuka.");
        }
      } else if (awalId) {
        void bukaPercakapan(awalId, { dorong: false });
      }
    }
    void awal();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void muatKotak();
    void muatBadge();
    void muatPreferensi();
  }, [muatKotak, muatBadge, muatPreferensi]);

  // Polling adaptif percakapan aktif (4 dtk saat terlihat; berhenti saat tersembunyi).
  useEffect(() => {
    if (!aktifId) return;
    let berhenti = false;
    let jeda = 4000;
    const siklus = async () => {
      if (berhenti) return;
      if (document.hidden) {
        setTimeout(siklus, jeda);
        return;
      }
      try {
        const k = kursorRef.current;
        const param = new URLSearchParams();
        if (k) param.set("setelah", k);
        if (mengetikRef.current) param.set("mengetik", "1");
        const data = await ambilJson<{
          pesan: PesanChatItem[];
          kursor: string | null;
          hadir: { userId: string; online: boolean; terakhirDilihat: string | null; mengetik: boolean; terakhirBacaPada: string | null }[];
          belumBaca: number;
          ok: boolean;
        }>(`/api/pesan/${aktifId}/status?${param.toString()}`);
        if (berhenti) return;
        jeda = 4000;
        if (data.pesan.length > 0) {
          setPesan((lama) => {
            const ada = new Set(lama.map((p) => p.id));
            const baru = data.pesan.filter((p) => !ada.has(p.id));
            if (baru.length === 0) return lama;
            const masuk = baru.filter((p) => !p.milikSaya);
            if (masuk.length > 0 && preferensi?.suaraNotifikasi !== false && !document.hidden) {
              mainkanNadaPesan();
            }
            return [...lama, ...baru];
          });
          // Pesan baru tampil → tandai dibaca bila ruang chat terbuka.
          if (data.pesan.some((p) => !p.milikSaya)) {
            void fetch(`/api/pesan/${aktifId}/baca`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: "{}",
            }).catch(() => undefined);
          }
          void muatBadge();
        }
        if (data.kursor) setKursor(data.kursor);
        setMengetikLawan(data.hadir.some((h) => h.mengetik));
        setDetail((lama) => {
          if (!lama) return lama;
          const hadir = new Map(data.hadir.map((h) => [h.userId, h]));
          return {
            ...lama,
            lawan: lama.lawan
              ? {
                  ...lama.lawan,
                  online: hadir.get(lama.lawan.userId)?.online ?? lama.lawan.online,
                  terakhirDilihat: hadir.get(lama.lawan.userId)?.terakhirDilihat ?? lama.lawan.terakhirDilihat,
                  mengetik: hadir.get(lama.lawan.userId)?.mengetik ?? lama.lawan.mengetik,
                }
              : lama.lawan,
          };
        });
      } catch {
        jeda = Math.min(jeda * 2, 60000);
      }
      setTimeout(siklus, jeda);
    };
    const tunda = setTimeout(siklus, 800);
    return () => {
      berhenti = true;
      clearTimeout(tunda);
    };
  }, [aktifId, preferensi, muatBadge]);

  // Polling kotak masuk (20 dtk) + langsung saat jendela kembali fokus.
  useEffect(() => {
    const fokus = () => {
      void muatKotak();
      void muatBadge();
    };
    window.addEventListener("focus", fokus);
    const timer = setInterval(() => {
      if (!document.hidden) {
        void muatKotak();
        void muatBadge();
      }
    }, 20000);
    return () => {
      window.removeEventListener("focus", fokus);
      clearInterval(timer);
    };
  }, [muatKotak, muatBadge]);

  // Koneksi persisten (SSE) — peristiwa pesan/hadir dikirim dari server;
  // polling di atas tetap menjadi fallback bila SSE putus (dedup by id).
  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    let sse: EventSource | null = null;
    let mati = false;
    try {
      sse = new EventSource(`/api/pesan/stream${aktifId ? `?percakapan=${aktifId}` : ""}`);
    } catch {
      return; // fallback: polling
    }
    const segarkanTertunda = debounceSatuDetik(() => {
      void muatKotak();
      void muatBadge();
    });
    sse.addEventListener("pesan", (ev) => {
      if (mati) return;
      try {
        const data = JSON.parse((ev as MessageEvent<string>).data) as { percakapanId: string };
        segarkanTertunda();
        if (aktifId && data.percakapanId === aktifId && !document.hidden) {
          void ambilJson<{ pesan: PesanChatItem[]; ok: boolean }>(`/api/pesan/${aktifId}`).then((d) => {
            setPesan((lama) => {
              const ada = new Set(lama.map((x) => x.id));
              const baru = d.pesan.filter((x) => !ada.has(x.id));
              return baru.length ? [...lama, ...baru] : lama;
            });
          }).catch(() => undefined);
        }
      } catch { /* data tidak valid — abaikan */ }
    });
    sse.addEventListener("hadir", (ev) => {
      if (mati) return;
      try {
        const data = JSON.parse((ev as MessageEvent<string>).data) as { online: boolean; mengetik: boolean };
        setHadirLawan({ online: data.online, mengetik: data.mengetik });
        setMengetikLawan(data.mengetik);
      } catch { /* abaikan */ }
    });
    sse.onerror = () => {
      // EventSource mencoba menyambung ulang sendiri; polling tetap jalan.
    };
    return () => {
      mati = true;
      sse?.close();
    };
  }, [aktifId, muatKotak, muatBadge]);

  useEffect(() => {
    if (menuPesan) return;
    akhirRef.current?.scrollIntoView({ block: "end" });
  }, [pesan.length, mengetikLawan, menuPesan]);

  function tandaiMengetik() {
    mengetikRef.current = true;
    setTimeout(() => {
      mengetikRef.current = false;
    }, 4000);
  }

  // Sapaan otomatis pengguna baru: buka percakapan Asisten Srikandi Buana
  // begitu kotak masuk pertama kali menyiapkannya (sekali saja).
  useEffect(() => {
    if (infoAsisten?.baru && !aktifId) {
      void bukaPercakapan(infoAsisten.percakapanId);
    }
  }, [infoAsisten, aktifId, bukaPercakapan]);

  async function kirim(lampiranPaksa?: File[], teksPaksa?: string) {
    const lampiranUntukKirim = lampiranPaksa ?? lampiranTertunda;
    const isi = (teksPaksa ?? draft).trim();
    if ((!isi && !lampiranUntukKirim.length) || !aktifId || sedangKirim) return;
    setSedangKirim(true);
    setKirimGagal(false);
    const optimistik: PesanChatItem = {
      id: `lokal-${Date.now()}`,
      percakapanId: aktifId,
      pengirimId: identitasUserId,
      pengirimNama: "Saya",
      jenis: lampiranUntukKirim.length > 0 ? (lampiranUntukKirim.every((l) => l.type.startsWith("image/")) ? "gambar" : lampiranUntukKirim.every((l) => l.type.startsWith("audio/")) ? "suara" : "dokumen") : "teks",
      isi,
      dibuatPada: new Date().toISOString(),
      diubahPada: null,
      dihapus: false,
      ditarik: false,
      balasKe: balasKe ? { id: balasKe.id, isi: balasKe.isi, pengirimNama: balasKe.pengirimNama } : null,
      lampiran: [],
      milikSaya: true,
      statusSaya: null,
      reaksi: [],
      dipin: false,
      teruskanDari: null,
    };
    setPesan((lama) => [...lama, optimistik]);
    if (!teksPaksa) setDraft("");
    const lampiranKirim = lampiranUntukKirim;
    if (!lampiranPaksa) setLampiranTertunda([]);
    const balasKirim = balasKe?.id ?? null;
    setBalasKe(null);
    try {
      const form = new FormData();
      form.set("isi", isi);
      if (balasKirim) form.set("balasKe", balasKirim);
      for (const file of lampiranKirim) form.append("lampiran", file);
      const res = await fetch(`/api/pesan/${aktifId}/kirim`, { method: "POST", body: form });
      const data = (await res.json()) as { ok: boolean; pesanId?: string; pesan?: string };
      if (!res.ok || !data.ok) throw new Error(data.pesan ?? "Gagal mengirim");
      setPesan((lama) => lama.filter((p) => p.id !== optimistik.id));
      // Muat ulang ekor thread agar id asli + lampiran tampil benar.
      const segar = await ambilJson<{
        pesan: PesanChatItem[]; kursor: string | null; adaLagi: boolean; ok: boolean;
      }>(`/api/pesan/${aktifId}`);
      setPesan(segar.pesan);
      if (segar.kursor) setKursor(segar.kursor);
      void muatKotak();
      void muatBadge();
    } catch {
      // Pertahankan teks agar tidak hilang — tawarkan coba lagi.
      setPesan((lama) => lama.filter((p) => p.id !== optimistik.id));
      setDraft(isi);
      if (lampiranKirim.length) setLampiranTertunda(lampiranKirim);
      setBalasKe(balasKe);
      setKirimGagal(true);
    } finally {
      setSedangKirim(false);
    }
  }

  const [lampiranTertunda, setLampiranTertunda] = useState<File[]>([]);

  async function muatLebih() {
    if (!aktifId || !kursor || muatRiwayat) return;
    setMuatRiwayat(true);
    try {
      const data = await ambilJson<{ pesan: PesanChatItem[]; kursor: string | null; adaLagi: boolean; ok: boolean }>(
        `/api/pesan/${aktifId}?sebelum=${encodeURIComponent(kursor)}`,
      );
      setPesan((lama) => [...data.pesan, ...lama]);
      setKursor(data.kursor);
      setAdaLagi(data.adaLagi);
    } finally {
      setMuatRiwayat(false);
    }
  }

  async function aksiPermintaan(id: string, aksi: "terima" | "tolak" | "blokir") {
    try {
      await ambilJson("/api/pesan/permintaan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ permintaanId: id, aksi }),
      });
      void muatKotak();
      void muatBadge();
      if (aksi === "terima") {
        const item = permintaan.find((p) => p.id === id);
        if (item) void bukaPercakapan(item.percakapanId);
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Aksi gagal.");
    }
  }

  async function simpanSetelanPercakapan(nilai: { arsip?: boolean; bisu?: boolean }) {
    if (!aktifId) return;
    try {
      const data = await ambilJson<{ percakapan: DetailPercakapan; ok: boolean }>(`/api/pesan/${aktifId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(nilai),
      });
      setDetail(data.percakapan);
      void muatKotak();
    } catch {
      setGalat("Perubahan tidak dapat disimpan.");
    }
  }

  async function kosongkanRiwayat() {
    if (!aktifId) return;
    if (!window.confirm("Hapus percakapan ini? Seluruh riwayat akan dikosongkan dari tampilan Anda. Lawan bicara tidak terpengaruh.")) return;
    try {
      await ambilJson(`/api/pesan/${aktifId}/bersihkan`, { method: "POST" });
      setPesan([]);
      setKursor(null);
      setAdaLagi(false);
      void muatKotak();
      void muatBadge();
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Sapu bersih gagal.");
    }
  }

  async function keluarGrup() {
    if (!aktifId || !detail || detail.jenis !== "grup") return;
    try {
      await ambilJson(`/api/pesan/${aktifId}`, { method: "DELETE" });
      setAktifId(null);
      setDetail(null);
      setPesan([]);
      router.replace("/app/pesan", { scroll: false });
      void muatKotak();
      void muatBadge();
    } catch {
      setGalat("Gagal keluar dari grup.");
    }
  }

  async function blokirLawan() {
    if (!detail?.lawan) return;
    try {
      await ambilJson("/api/pesan/blokir", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: detail.lawan.userId, aksi: "blokir" }),
      });
      setGalat("Pengguna telah diblokir. Pesan baru tidak akan dapat dikirim.");
    } catch {
      setGalat("Gagal memblokir pengguna.");
    }
  }

  async function aksiPesan(p: PesanChatItem, mode: "edit" | "tarik" | "hapus_saya" | "balas" | "salin" | "teruskan" | "sematkan" | "lepas_sematan") {
    setMenuPesan(null);
    if (mode === "balas") {
      setBalasKe(p);
      return;
    }
    if (mode === "salin") {
      try {
        await navigator.clipboard.writeText(p.isi);
      } catch {
        /* clipboard tidak tersedia */
      }
      return;
    }
    if (!aktifId) return;
    if (mode === "teruskan") {
      setDialogTeruskan(p);
      return;
    }
    if (mode === "sematkan" || mode === "lepas_sematan") {
      try {
        await ambilJson(`/api/pesan/${aktifId}/pin`, {
          method: mode === "sematkan" ? "POST" : "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ pesanId: p.id }),
        });
        setPinnedBar(
          mode === "sematkan"
            ? { pesanId: p.id, isi: p.isi.slice(0, 140), pengirimNama: p.pengirimNama, olehNama: "Anda", dibuatPada: new Date().toISOString() }
            : null,
        );
        setPesan((lama) => lama.map((x) => (x.id === p.id ? { ...x, dipin: mode === "sematkan" } : x)));
      } catch (e) {
        setGalat(e instanceof Error ? e.message : "Gagal mengubah sematan.");
      }
      return;
    }
    if (mode === "edit") {
      setSuntingId(p.id);
      setSuntingTeks(p.isi);
      return;
    }
    try {
      await ambilJson(`/api/pesan/${aktifId}/pesan/${p.id}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (mode === "hapus_saya") {
        setPesan((lama) => lama.filter((x) => x.id !== p.id));
      } else {
        setPesan((lama) =>
          lama.map((x) => (x.id === p.id ? { ...x, ditarik: true, isi: "", lampiran: [] } : x)),
        );
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Tindakan gagal.");
    }
  }

  async function reaksiPesan(p: PesanChatItem, emoji: string | null) {
    if (!aktifId) return;
    setPesan((daftar) =>
      daftar.map((x) => {
        if (x.id !== p.id) return x;
        let reaksi = x.reaksi
          .map((r) => (r.olehSaya ? { ...r, jumlah: r.jumlah - 1, olehSaya: false } : { ...r }))
          .filter((r) => r.jumlah > 0);
        if (emoji) {
          const ada = reaksi.find((r) => r.emoji === emoji);
          if (ada) {
            ada.jumlah += 1;
            ada.olehSaya = true;
          } else {
            reaksi.push({ emoji, jumlah: 1, olehSaya: true });
          }
        }
        return { ...x, reaksi };
      }),
    );
    try {
      await ambilJson(`/api/pesan/${aktifId}/pesan/${p.id}/reaksi`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Reaksi gagal tersimpan.");
    }
  }

  async function ubahArsip() {
    if (!aktifId) return;
    const sekarang = daftar.find((x) => x.id === aktifId)?.arsip ?? false;
    try {
      await ambilJson(`/api/pesan/${aktifId}/arsip`, {
        method: sekarang ? "DELETE" : "POST",
      });
      setDaftar((lama) => lama.map((x) => (x.id === aktifId ? { ...x, arsip: !sekarang } : x)));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengubah arsip.");
    }
  }

  async function bukaGrupKomunitas() {
    try {
      const data = await ambilJson<{ percakapanId: string; ok: boolean }>("/api/pesan/komunitas", {
        method: "POST",
      });
      void muatKotak();
      void bukaPercakapan(data.percakapanId, { dorong: true });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Grup komunitas hanya untuk anggota komunitas.");
    }
  }

  async function simpanSunting(p: PesanChatItem) {
    if (!aktifId) return;
    try {
      await ambilJson(`/api/pesan/${aktifId}/pesan/${p.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isi: suntingTeks }),
      });
      setPesan((lama) =>
        lama.map((x) => (x.id === p.id ? { ...x, isi: suntingTeks, diubahPada: new Date().toISOString() } : x)),
      );
      setSuntingId(null);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Suntingan gagal.");
    }
  }

  async function cariAnggotaDirektori(q: string) {
    setCariAnggota(q);
    try {
      const data = await ambilJson<{ anggota: AnggotaDirektori[]; ok: boolean }>(
        `/api/pesan/direktori?q=${encodeURIComponent(q)}`,
      );
      setDaftarAnggota(data.anggota);
    } catch {
      /* diamkan */
    }
  }

  // Wallpaper ruang percakapan — preferensi tersimpan di perangkat ini.
  useEffect(() => {
    try {
      const v = window.localStorage.getItem("sb-dinding-chat");
      if (v) setDinding(v);
    } catch {
      // penyimpanan lokal tidak tersedia — gunakan bawaan
    }
  }, []);

  useEffect(() => {
    if (dialogBaru || dialogGrup) void cariAnggotaDirektori("");
  }, [dialogBaru, dialogGrup]);

  async function mulaiDengan(userId: string) {
    try {
      const data = await ambilJson<{ percakapanId: string; ok: boolean }>("/api/pesan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kepada: userId }),
      });
      setDialogBaru(false);
      void bukaPercakapan(data.percakapanId);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Percakapan tidak dapat dibuka.");
    }
  }

  async function buatGrupBaru() {
    if (!namaGrup.trim() || pilihanGrup.length === 0) return;
    try {
      const data = await ambilJson<{ percakapanId: string; ok: boolean }>("/api/pesan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ judul: namaGrup.trim(), anggota: pilihanGrup.map((p) => p.userId) }),
      });
      if (fotoGrup) {
        const form = new FormData();
        form.set("foto", fotoGrup);
        await fetch(`/api/pesan/${data.percakapanId}`, { method: "PATCH", body: form }).catch(() => undefined);
      }
      setDialogGrup(false);
      setNamaGrup("");
      setPilihanGrup([]);
      setFotoGrup(null);
      void bukaPercakapan(data.percakapanId);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Grup tidak dapat dibuat.");
    }
  }

  async function ubahFotoGrup(file: File) {
    if (!aktifId || detail?.sayaPeran !== "admin") return;
    const form = new FormData();
    form.set("foto", file);
    try {
      const data = await ambilJson<{ percakapan: DetailPercakapan; ok: boolean }>(`/api/pesan/${aktifId}`, {
        method: "PATCH",
        body: form,
      });
      setDetail(data.percakapan);
    } catch {
      setGalat("Foto grup gagal disimpan.");
    }
  }

  async function kelolaAnggotaGrup(userId: string, aksi: "tambah" | "keluarkan") {
    if (!aktifId) return;
    try {
      await ambilJson(`/api/pesan/${aktifId}/anggota`, {
        method: aksi === "tambah" ? "POST" : "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const segar = await ambilJson<{ percakapan: DetailPercakapan; ok: boolean }>(`/api/pesan/${aktifId}`);
      setDetail(segar.percakapan);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Tindakan anggota gagal.");
    }
  }

  async function cariDalamPercakapan(q: string) {
    setCariPesan(q);
    if (!aktifId || !q.trim()) {
      setHasilCari(null);
      return;
    }
    try {
      const data = await ambilJson<{ pesan: PesanChatItem[]; ok: boolean }>(
        `/api/pesan/${aktifId}?cari=${encodeURIComponent(q)}`,
      );
      setHasilCari(data.pesan);
    } catch {
      setHasilCari([]);
    }
  }

  // ===== Render =====
  const judulPanel = detail
    ? detail.jenis === "komunitas"
      ? detail.judul ?? "Grup Komunitas"
      : detail.jenis === "grup"
        ? detail.judul ?? "Grup"
        : detail.lawan?.nama ?? "Percakapan"
    : "";

  return (
    <div className="flex h-[calc(100dvh-140px)] min-h-[520px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_10px_40px_-28px_rgba(4,71,51,0.4)]">
      {/* AREA 2 — daftar percakapan */}
      <aside
        className={`flex w-full shrink-0 flex-col border-r border-line sm:w-[320px] lg:w-[352px] ${aktifId ? "hidden sm:flex" : "flex"}`}
      >
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h1 className="font-display text-2xl font-semibold text-ink">Pesan</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDialogBaru(true)}
              title="Pesan baru"
              aria-label="Pesan baru"
              className="grid h-9 w-9 place-items-center rounded-full bg-primary-700 text-white shadow-sm transition hover:bg-primary-800"
            >
              <Plus size={18} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setDialogGrup(true)}
              title="Buat grup"
              aria-label="Buat grup"
              className="grid h-9 w-9 place-items-center rounded-full border border-line text-ink2 transition hover:border-primary-300 hover:text-primary-800"
            >
              <UserPlus size={17} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void bukaGrupKomunitas()}
              title="Grup percakapan anggota komunitas"
              aria-label="Grup komunitas"
              className="grid h-9 w-9 place-items-center rounded-full border border-line text-ink2 transition hover:border-primary-300 hover:text-primary-800"
            >
              <Users size={17} aria-hidden />
            </button>
          </div>
        </div>

        <div className="px-4 pt-1">
          <label className="relative block">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted2" aria-hidden />
            <input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari percakapan…"
              className="w-full rounded-full border border-transparent bg-[#f1f3f6] py-2 pl-9 pr-3 text-[12.5px] text-ink outline-none transition focus:border-primary-400 focus:bg-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5 px-4 py-3">
          {([["semua", "Semua"], ["belum", "Belum dibaca"], ["pribadi", "Pribadi"], ["grup", "Grup"], ["arsip", "Arsip"]] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition ${
                tab === key
                  ? "bg-primary-700 text-white shadow-sm"
                  : "text-ink2 hover:bg-primary-50"
              }`}
            >
              {label}
              {key === "belum" && belumBaca.pesan > 0 && (
                <span className={`ml-1.5 rounded-full px-1.5 text-[10px] ${tab === key ? "bg-white/20" : "bg-[var(--sb-primary-100)] text-primary-800"}`}>
                  {belumBaca.pesan}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Permintaan pesan */}
        {permintaan.length > 0 && (
          <div className="mx-4 mb-2 rounded-xl border border-[var(--sb-primary-200)] bg-[var(--sb-primary-50)] p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-primary-900">
              <MessageCircle size={13} aria-hidden /> Permintaan Pesan ({permintaan.length})
            </div>
            <div className="space-y-1.5">
              {permintaan.slice(0, 3).map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white/80 p-2">
                  <Avatar name={p.pengirimNama} size={30} photoSrc={p.pengirimAvatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-semibold text-ink">{p.pengirimNama}</div>
                    <div className="truncate text-[10.5px] text-muted">{p.pratinjau || "Pesan baru"}</div>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => aksiPermintaan(p.id, "terima")} className="sb-btn sb-btn-primary min-h-7 px-2 text-[10.5px]">Terima</button>
                    <button type="button" onClick={() => aksiPermintaan(p.id, "tolak")} className="sb-btn sb-btn-outline min-h-7 px-2 text-[10.5px]">Tolak</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto pb-3">
          {tersaring.length === 0 ? (
            <p className="px-6 py-8 text-center text-[12px] text-muted">
              {tab === "belum" ? "Tidak ada pesan belum dibaca." : "Belum ada percakapan. Mulai dengan tombol Pesan baru."}
            </p>
          ) : (
            tersaring.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => void bukaPercakapan(p.id)}
                className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition ${
                  aktifId === p.id ? "bg-[var(--sb-primary-50)]" : "hover:bg-paper"
                }`}
              >
                <Avatar name={p.judul ?? p.lawanNama ?? "Percakapan"} size={42} photoSrc={p.fotoUrl} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-ink">{p.judul ?? p.lawanNama ?? "Percakapan"}</span>
                    <span className="shrink-0 text-[10.5px] text-muted2">{waktuDaftar(p.waktu)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[11.5px] ${p.belumBaca > 0 ? "font-semibold text-ink" : "text-muted"}`}>
                      {p.mengetik ? "Sedang mengetik…" : p.pratinjau}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {p.bisu && <BellOff size={12} className="text-muted2" aria-hidden />}
                      {p.belumBaca > 0 && (
                        <span className="grid min-w-[18px] place-items-center rounded-full bg-[var(--sb-primary-700)] px-1 text-[10px] font-bold text-white">
                          {p.belumBaca}
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Bilah navigasi bawah kotak masuk — mengikuti rancangan referensi. */}
        <nav className="flex shrink-0 border-t border-line bg-white pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 sm:hidden" aria-label="Navigasi utama">
          <Link href="/app/pesan" className="flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold text-primary-700">
            <MessageCircle size={19} aria-hidden /> Pesan
          </Link>
          <Link href="/app/komunitas" className="flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold text-muted transition hover:text-ink">
            <Users size={19} aria-hidden /> Komunitas
          </Link>
          <Link href="/app/profil" className="flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold text-muted transition hover:text-ink">
            <User size={19} aria-hidden /> Profil
          </Link>
        </nav>
      </aside>

      {/* AREA 3 — ruang chat */}
      <section className={`flex min-w-0 flex-1 flex-col ${aktifId ? "flex" : "hidden sm:flex"}`}>
        {!aktifId || !detail ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-[var(--sb-primary-50)]">
              <MessageCircle size={28} className="text-primary-700" aria-hidden />
            </div>
            <h2 className="font-display text-lg font-semibold text-ink">Selamat datang di Pesan</h2>
            <p className="max-w-xs text-[12.5px] leading-relaxed text-muted">
              Pilih percakapan di sebelah kiri, atau mulai percakapan baru dengan sesama anggota.
              Semua pesan bersifat pribadi hanya untuk peserta percakapan.
            </p>
            <button type="button" onClick={() => setDialogBaru(true)} className="sb-btn sb-btn-primary min-h-9 px-4 text-[12px]">
              Mulai percakapan
            </button>
          </div>
        ) : (
          <>
            {/* Header chat */}
            <header className="flex items-center gap-2.5 border-b border-line px-3 py-2.5 sm:px-4">
              <button
                type="button"
                onClick={() => {
                  setAktifId(null);
                  setDetail(null);
                  router.replace("/app/pesan", { scroll: false });
                }}
                className="sb-btn sb-btn-ghost min-h-8 w-8 shrink-0 px-0 sm:hidden"
                aria-label="Kembali ke kotak masuk"
              >
                <ArrowLeft size={17} aria-hidden />
              </button>
              <Avatar
                name={judulPanel}
                size={38}
                photoSrc={detail.fotoUrl ?? detail.lawan?.avatarUrl ?? null}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold text-ink">
                  {judulPanel}
                  {detail.jenis === "grup" && (
                    <span className="ml-1.5 text-[11px] font-normal text-muted">
                      {detail.anggota.filter((a) => !a.keluar).length} anggota
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-muted">
                  {detail.jenis === "grup" ? (
                    detail.sayaPeran === "admin" ? "Anda admin grup" : "Grup pesan"
                  ) : mengetikLawan ? (
                    <span className="text-primary-700">Sedang mengetik…</span>
                  ) : (hadirLawan?.online ?? detail.lawan?.online) && (detail.lawan?.tampilkanOnline ?? true) ? (
                    <span className="text-primary-700">Sedang daring</span>
                  ) : detail.lawan && detail.lawan.tampilkanTerakhirDilihat ? (
                    labelTerakhirDilihat(detail.lawan.terakhirDilihat)
                  ) : (
                    "Anggota"
                  )}
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuPesan(menuPesan === "menu-aksi" ? null : "menu-aksi")}
                    className="sb-btn sb-btn-ghost min-h-8 w-8 px-0"
                    aria-label="Menu percakapan"
                  >
                    <MoreHorizontal size={16} aria-hidden />
                  </button>
                  {menuPesan === "menu-aksi" && (
                    <>
                    <button type="button" aria-label="Tutup menu percakapan" className="fixed inset-0 z-30 cursor-default bg-black/35 sm:bg-transparent" onClick={() => setMenuPesan(null)} />
                    <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-line bg-white pb-[max(env(safe-area-inset-bottom),10px)] pt-2 shadow-[0_-12px_34px_rgba(4,71,51,0.18)] sm:absolute sm:right-0 sm:top-full sm:z-40 sm:mt-1.5 sm:w-64 sm:rounded-xl sm:border sm:pb-1.5 sm:shadow-lg">
                      <div className="mx-auto mb-1.5 h-1 w-10 rounded-full bg-line sm:hidden" />
                      {detail.lawan && (
                        <Link
                          href={`/app/anggota/profil/${detail.lawan.userId}`}
                          onClick={() => setMenuPesan(null)}
                          className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                        >
                          <User size={16} className="text-ink2" aria-hidden /> Lihat profil
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => { setMenuPesan(null); setPanelMedia(true); }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Images size={16} className="text-ink2" aria-hidden /> Media, tautan, dan dokumen
                        <ChevronRight size={14} className="ml-auto text-muted2" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMenuPesan(null); setPanelCari(true); }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Search size={16} className="text-ink2" aria-hidden /> Cari dalam percakapan
                      </button>
                      <div className="flex w-full items-center gap-3 px-5 py-2.5 text-[12.5px] text-ink">
                        {detail.sayaBisu ? <BellOff size={16} className="text-ink2" aria-hidden /> : <Bell size={16} className="text-ink2" aria-hidden />}
                        Bisukan notifikasi
                        <button
                          type="button"
                          role="switch"
                          aria-checked={detail.sayaBisu}
                          aria-label="Bisukan notifikasi"
                          onClick={() => void simpanSetelanPercakapan({ bisu: !detail.sayaBisu })}
                          className={`ml-auto h-5 w-9 shrink-0 rounded-full p-0.5 transition ${detail.sayaBisu ? "bg-primary-700" : "bg-line"}`}
                        >
                          <span className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${detail.sayaBisu ? "translate-x-4" : ""}`} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setMenuPesan(null); setPanelWallpaper(true); }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Palette size={16} className="text-ink2" aria-hidden /> Wallpaper
                        <ChevronRight size={14} className="ml-auto text-muted2" aria-hidden />
                      </button>
                      <div className="my-1 border-t border-line" />
                      <button
                        type="button"
                        onClick={() => { setMenuPesan(null); void kosongkanRiwayat(); }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-red-700 hover:bg-red-50"
                      >
                        <Trash2 size={16} aria-hidden /> Hapus percakapan
                      </button>
                      <div className="my-1 border-t border-line" />
                      <button
                        type="button"
                        onClick={() => {
                          setMenuPesan(null);
                          void simpanSetelanPercakapan({ arsip: !detail.sayaArsip });
                        }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Archive size={14} aria-hidden />
                        {detail.sayaArsip ? "Keluarkan dari arsip" : "Arsipkan (keluar dari kotak masuk)"}
                      </button>
                      <Link
                        href="/app/pengaturan"
                        onClick={() => setMenuPesan(null)}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Settings size={14} aria-hidden /> Pengaturan pesan
                      </Link>
                      {detail.jenis === "grup" && detail.sayaPeran === "admin" && (
                        <label className="flex w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper">
                          <Edit3 size={14} aria-hidden /> Ganti foto grup
                          <input
                            type="file"
                            accept="image/*"
                            aria-label="Ganti foto grup"
                            className="hidden"
                            onChange={(e) => {
                              setMenuPesan(null);
                              const file = e.target.files?.[0];
                              if (file) void ubahFotoGrup(file);
                            }}
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuPesan(null);
                          void ubahArsip();
                        }}
                        className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-ink hover:bg-paper"
                      >
                        <Archive size={14} aria-hidden />
                        {daftar.find((x) => x.id === aktifId)?.arsip ? "Batalkan arsip" : "Arsipkan percakapan"}
                      </button>
                      {detail.jenis === "komunitas" ? null : detail.jenis === "grup" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuPesan(null);
                            if (window.confirm("Keluar dari grup ini?")) void keluarGrup();
                          }}
                          className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={14} aria-hidden /> Keluar dari grup
                        </button>
                      ) : (
                        <>
                          {detail.lawan && (
                            <button
                              type="button"
                              onClick={() => {
                                setMenuPesan(null);
                                if (window.confirm(`Blokir ${detail.lawan?.nama}?`)) void blokirLawan();
                              }}
                              className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-[12.5px] text-red-700 hover:bg-red-50"
                            >
                              <UserX size={14} aria-hidden /> Blokir pengguna
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    </>
                  )}
                </div>
              </div>
            </header>

            {/* Sematan (pin) */}
            {pinnedBar && (
              <div className="flex items-center gap-2 border-b border-line bg-[var(--sb-primary-50)] px-4 py-2">
                <Pin size={13} className="shrink-0 text-primary-700" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold text-primary-800">Disematkan · {pinnedBar.pengirimNama}</div>
                  <div className="truncate text-[11px] text-ink2">{pinnedBar.isi || "Lampiran"}</div>
                </div>
                <button
                  type="button"
                  aria-label="Lepas sematan"
                  onClick={() => {
                    const p = pesan.find((x) => x.id === pinnedBar.pesanId);
                    if (p) void aksiPesan(p, "lepas_sematan");
                    else setPinnedBar(null);
                  }}
                  className="text-muted transition hover:text-ink"
                >
                  <PinOff size={13} />
                </button>
              </div>
            )}

            {/* Pencarian dalam percakapan */}
            {panelCari && (
              <div className="flex items-center gap-2 border-b border-line bg-paper px-4 py-2">
                <Search size={14} className="text-muted2" aria-hidden />
                <input
                  autoFocus
                  value={cariPesan}
                  onChange={(e) => void cariDalamPercakapan(e.target.value)}
                  placeholder="Cari isi pesan…"
                  className="flex-1 bg-transparent text-[12px] text-ink outline-none"
                />
                <button type="button" onClick={() => { setPanelCari(false); setHasilCari(null); }} aria-label="Tutup pencarian">
                  <X size={14} className="text-muted2" aria-hidden />
                </button>
              </div>
            )}
            {hasilCari && (
              <div className="max-h-40 overflow-y-auto border-b border-line bg-white px-4 py-2">
                {hasilCari.length === 0 ? (
                  <p className="py-2 text-[11.5px] text-muted">Tidak ada pesan yang cocok.</p>
                ) : (
                  hasilCari.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setHasilCari(null);
                        setPanelCari(false);
                      }}
                      className="block w-full truncate py-1 text-left text-[11.5px] text-ink2 hover:text-primary-800"
                    >
                      <span className="font-semibold">{h.pengirimNama}:</span> {h.isi}
                    </button>
                  ))
                )}
              </div>
            )}

            {galat && (
              <div className="flex items-center gap-2 border-b border-line bg-red-50 px-4 py-2 text-[11.5px] text-red-800">
                <AlertCircle size={14} aria-hidden /> {galat}
                <button type="button" onClick={() => setGalat(null)} className="ml-auto" aria-label="Tutup pesan galat">
                  <X size={13} aria-hidden />
                </button>
              </div>
            )}

            {/* Area pesan */}
            <div className={`flex-1 space-y-1.5 px-3 py-4 sm:px-5 ${menuPesan ? "overflow-hidden" : "overflow-y-auto"}`} style={{ backgroundColor: warnaDinding(dinding) }}>
              {adaLagi && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => void muatLebih()}
                    className="rounded-full border border-line bg-white px-3 py-1 text-[11px] font-semibold text-ink2 hover:border-primary-300"
                  >
                    {muatRiwayat ? "Memuat…" : "Muat pesan sebelumnya"}
                  </button>
                </div>
              )}
              {pesan.map((p, i) => {
                const tglIni = kunciTanggal(p.dibuatPada);
                const tglSebelum = i > 0 ? kunciTanggal(pesan[i - 1].dibuatPada) : null;
                return (
                  <div key={p.id}>
                    {tglIni !== tglSebelum && (
                      <div className="my-3 text-center">
                        <span className="rounded-full bg-white/95 px-3 py-1 text-[10.5px] font-semibold text-muted shadow-sm">
                          {labelTanggal(p.dibuatPada)}
                        </span>
                      </div>
                    )}
                    <GelembungPesan
                      p={p}
                      tampilPengirim={detail.jenis === "grup" || detail.jenis === "komunitas"}
                      sedangSunting={suntingId === p.id}
                      suntingTeks={suntingTeks}
                      setSuntingTeks={setSuntingTeks}
                      simpanSunting={() => void simpanSunting(p)}
                      batalSunting={() => setSuntingId(null)}
                      menuTerbuka={menuPesan === p.id}
                      setMenu={(v) => setMenuPesan(v ? p.id : null)}
                      aksi={(mode) => void aksiPesan(p, mode)}
                      onReaksi={(emoji) => void reaksiPesan(p, emoji)}
                    />
                  </div>
                );
              })}
              {mengetikLawan && (
                <div className="flex items-center gap-2 pl-1">
                  <div className="rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[11.5px] italic text-muted shadow-sm">
                    <span className="mr-1 tracking-widest text-muted2">···</span>
                    {detail.lawan?.nama ?? "Lawan bicara"} sedang mengetik…
                  </div>
                </div>
              )}
              <div ref={akhirRef} />
            </div>

            {/* Balas chip */}
            {balasKe && (
              <div className="flex items-start gap-2 border-t border-line bg-white px-4 py-2">
                <div className="min-w-0 flex-1 rounded-lg border-l-4 border-[var(--sb-primary)] bg-paper px-2.5 py-1.5">
                  <div className="text-[10.5px] font-semibold text-primary-800">Balas {balasKe.pengirimNama}</div>
                  <div className="truncate text-[11px] text-muted">{balasKe.isi || "Lampiran"}</div>
                </div>
                <button type="button" onClick={() => setBalasKe(null)} aria-label="Batal balas">
                  <X size={15} className="text-muted2" aria-hidden />
                </button>
              </div>
            )}

            {/* Lampiran tertunda */}
            {lampiranTertunda.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-line bg-white px-4 py-2">
                {lampiranTertunda.map((file, idx) => (
                  <span key={`${file.name}-${idx}`} className="flex items-center gap-1.5 rounded-lg bg-paper px-2 py-1 text-[11px] text-ink2">
                    <Paperclip size={12} aria-hidden /> {file.name.slice(0, 28)} ({ukuranBerkas(file.size)})
                    <button
                      type="button"
                      onClick={() => setLampiranTertunda((lama) => lama.filter((_, i) => i !== idx))}
                      aria-label={`Hapus lampiran ${file.name}`}
                    >
                      <X size={12} aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Saran pertanyaan — khusus percakapan dengan Asisten Srikandi Buana */}
            {infoAsisten?.percakapanId === aktifId && (
              <div className="flex flex-wrap gap-1.5 border-t border-line bg-white px-3 pb-1 pt-2 sm:px-4">
                {saranPertanyaan().map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void kirim(undefined, s)}
                    disabled={sedangKirim}
                    className="rounded-full border border-line bg-paper px-2.5 py-1 text-[11px] text-primary-800 hover:border-primary-400 hover:bg-primary-50 disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <div className="relative border-t border-line bg-white px-3 py-2.5 sm:px-4">
              {kirimGagal && (
                <div className="mb-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-1.5 text-[11px] text-red-800">
                  <AlertCircle size={13} aria-hidden /> Pesan gagal dikirim.
                  <button type="button" onClick={() => void kirim()} className="font-semibold underline">
                    Coba lagi
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <RekamSuara
                  onKirim={(file) => void kirim([file])}
                  onBatal={() => undefined}
                  disabled={sedangKirim || suntingId !== null}
                />
                <div className="flex min-h-[42px] flex-1 items-end gap-1 rounded-[22px] border border-line bg-white px-2.5 py-1 shadow-sm transition focus-within:border-primary-400">
                  <textarea
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      tandaiMengetik();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void kirim();
                      }
                    }}
                    rows={1}
                    placeholder="Tulis pesan…"
                    aria-label="Tulis pesan"
                    className="max-h-28 min-h-[30px] flex-1 resize-none bg-transparent px-1 py-1.5 text-[12.5px] leading-relaxed text-ink outline-none"
                  />
                  <label className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink2 transition hover:bg-paper hover:text-ink" title="Lampirkan berkas">
                    <Paperclip size={17} aria-hidden />
                    <input
                      type="file"
                      multiple
                      accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                      aria-label="Lampirkan berkas"
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        if (files.length) setLampiranTertunda((lama) => [...lama, ...files].slice(0, 5));
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void kirim()}
                  disabled={!draft.trim() && lampiranTertunda.length === 0}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-700 text-white transition hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Kirim pesan"
                >
                  {sedangKirim ? <Clock size={16} className="animate-pulse" aria-hidden /> : <Send size={16} aria-hidden />}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Dialog Pesan baru */}
      {dialogBaru && (
        <DialogSeleksi
          judul="Pesan baru"
          aksiUtama="Mulai chat"
          cariAnggota={cariAnggota}
          setCariAnggota={(q) => void cariAnggotaDirektori(q)}
          daftarAnggota={daftarAnggota.filter((a) => a.userId !== identitasUserId)}
          pilihan={[]}
          onPilih={(a) => void mulaiDengan(a.userId)}
          onTutup={() => setDialogBaru(false)}
        />
      )}

      {/* Dialog Buat grup */}
      {dialogTeruskan && (
        <DialogTeruskan
          percakapan={daftar}
          percakapanSekarang={aktifId}
          onTutup={() => setDialogTeruskan(null)}
          onPilih={async (tujuanId) => {
            try {
              await ambilJson(`/api/pesan/${dialogTeruskan.percakapanId}/pesan/${dialogTeruskan.id}/teruskan`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ kePercakapanId: tujuanId }),
              });
              setDialogTeruskan(null);
              void muatKotak();
            } catch (e) {
              setGalat(e instanceof Error ? e.message : "Gagal meneruskan pesan.");
            }
          }}
        />
      )}
      {dialogGrup && (
        <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4">
          <div className="my-0 flex h-dvh w-full max-w-none flex-col overflow-y-auto rounded-none border border-line bg-white p-4 shadow-xl sm:my-6 sm:h-auto sm:max-h-[85dvh] sm:max-w-md sm:rounded-2xl sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-ink">Buat grup</h2>
              <button type="button" onClick={() => setDialogGrup(false)} aria-label="Tutup">
                <X size={18} className="text-muted2" aria-hidden />
              </button>
            </div>
            <label className="mb-2 block">
              <span className="sb-label">Nama grup</span>
              <input
                value={namaGrup}
                onChange={(e) => setNamaGrup(e.target.value)}
                maxLength={120}
                placeholder="Misal: Kelompok Wanita Tani"
                className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12.5px] text-ink outline-none focus:border-primary-400"
              />
            </label>
            <label className="mb-2 block">
              <span className="sb-label">Foto grup (opsional)</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFotoGrup(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-[11.5px] text-muted"
              />
            </label>
            <div className="mb-2">
              <span className="sb-label">Anggota ({pilihanGrup.length})</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {pilihanGrup.map((p) => (
                  <span key={p.userId} className="flex items-center gap-1 rounded-full bg-[var(--sb-primary-50)] px-2 py-1 text-[11px] text-primary-900">
                    {p.nama}
                    <button type="button" onClick={() => setPilihanGrup((l) => l.filter((x) => x.userId !== p.userId))} aria-label={`Hapus ${p.nama}`}>
                      <X size={11} aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            </div>
            <input
              value={cariAnggota}
              onChange={(e) => void cariAnggotaDirektori(e.target.value)}
              placeholder="Cari anggota…"
              className="mb-2 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12px] text-ink outline-none focus:border-primary-400"
            />
            <div className="mb-3 max-h-40 overflow-y-auto rounded-xl border border-line">
              {daftarAnggota
                .filter((a) => a.userId !== identitasUserId && !pilihanGrup.some((p) => p.userId === a.userId))
                .map((a) => (
                  <button
                    key={a.userId}
                    type="button"
                    onClick={() => setPilihanGrup((l) => [...l, a])}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-paper"
                  >
                    <Avatar name={a.nama} size={28} photoSrc={a.avatarUrl} />
                    <span className="text-[12px] text-ink">{a.nama}</span>
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => void buatGrupBaru()}
              disabled={!namaGrup.trim() || pilihanGrup.length === 0}
              className="sb-btn sb-btn-primary w-full disabled:opacity-50"
            >
              Buat grup
            </button>
          </div>
        </div>
      )}
      {panelMedia && <DialogMedia pesan={pesan} onTutup={() => setPanelMedia(false)} />}
      {panelWallpaper && (
        <DialogWallpaper
          nilai={dinding}
          onPilih={(id) => {
            setDinding(id);
            try {
              window.localStorage.setItem("sb-dinding-chat", id);
            } catch {
              // penyimpanan lokal tidak tersedia
            }
          }}
          onTutup={() => setPanelWallpaper(false)}
        />
      )}
    </div>
  );
}

function debounceSatuDetik(aksi: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(aksi, 1000);
  };
}

// ===== Gelembung pesan =====

function GelembungPesan({
  p,
  tampilPengirim,
  sedangSunting,
  suntingTeks,
  setSuntingTeks,
  simpanSunting,
  batalSunting,
  menuTerbuka,
  setMenu,
  aksi,
  onReaksi,
}: {
  p: PesanChatItem;
  tampilPengirim: boolean;
  sedangSunting: boolean;
  suntingTeks: string;
  setSuntingTeks: (v: string) => void;
  simpanSunting: () => void;
  batalSunting: () => void;
  menuTerbuka: boolean;
  setMenu: (v: boolean) => void;
  aksi: (mode: "edit" | "tarik" | "hapus_saya" | "balas" | "salin" | "teruskan" | "sematkan" | "lepas_sematan") => void;
  onReaksi: (emoji: string | null) => void;
}) {
  // Menu titik tiga selalu tampil DI ATAS pesan, tertambat pada layar
  // (portal posisi-tetap). Selama menu terbuka, latar belakang tidak dapat
  // digulir sehingga menu tidak ikut bergerak/tenggelam.
  const bungkusRef = useRef<HTMLDivElement | null>(null);
  const [posisiMenu, setPosisiMenu] = useState<{ kiri: number; atas?: number; dasar?: number; tinggi: number } | null>(null);

  useEffect(() => {
    if (!menuTerbuka) return;
    const cegahGulir = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-menu-pesan]")) return;
      e.preventDefault();
    };
    const tombol = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("wheel", cegahGulir, { passive: false });
    document.addEventListener("touchmove", cegahGulir, { passive: false });
    document.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("wheel", cegahGulir);
      document.removeEventListener("touchmove", cegahGulir);
      document.removeEventListener("keydown", tombol);
    };
  }, [menuTerbuka, setMenu]);

  const waktu = Date.now() - Date.parse(p.dibuatPada);
  const bolehEdit = p.milikSaya && p.jenis === "teks" && !p.ditarik && !p.dihapus && waktu < 15 * 60_000;
  const bolehTarik = p.milikSaya && !p.ditarik && !p.dihapus && waktu < 24 * 60 * 60_000;

  if (p.jenis === "sistem") {
    return (
      <div className="my-2 text-center">
        <span className="rounded-full bg-white/80 px-3 py-1 text-[10.5px] text-muted">{p.isi}</span>
      </div>
    );
  }

  return (
    <div className={`group flex items-end gap-2 ${p.milikSaya ? "justify-end" : "justify-start"}`}>
      <div ref={bungkusRef} className={`relative max-w-[min(78%,640px)] ${p.milikSaya ? "order-1" : ""}`}>
        {tampilPengirim && !p.milikSaya && (
          <div className="mb-0.5 pl-1 text-[10.5px] font-semibold text-primary-800">{p.pengirimNama}</div>
        )}
        {p.teruskanDari && (
          <div className="mb-1 flex items-center gap-1 text-[10px] italic text-muted">
            <Forward size={11} aria-hidden /> Diteruskan dari {p.teruskanDari}
          </div>
        )}
        {p.dipin && (
          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-primary-700">
            <Pin size={11} aria-hidden /> Disematkan
          </div>
        )}
        {p.balasKe && (
          <div className="mb-1 rounded-lg border-l-4 border-[var(--sb-primary)] bg-white/70 px-2.5 py-1.5 text-[11px] text-ink2">
            <div className="font-semibold">{p.balasKe.pengirimNama}</div>
            <div className="truncate opacity-80">{p.balasKe.isi || "Lampiran"}</div>
          </div>
        )}
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed shadow-sm ${
            p.ditarik || p.dihapus
              ? "rounded-bl-md border border-line bg-white text-muted"
              : p.milikSaya
                ? "rounded-br-md bg-[#d9fdd3] text-[#111b21]"
                : "rounded-bl-md border border-line bg-white text-ink"
          }`}
        >
          {p.ditarik ? (
            <span className="italic opacity-70">Pesan telah ditarik</span>
          ) : p.dihapus ? (
            <span className="italic opacity-70">Pesan dihapus</span>
          ) : sedangSunting ? (
            <div className="flex flex-col gap-1.5">
              <textarea
                value={suntingTeks}
                onChange={(e) => setSuntingTeks(e.target.value)}
                rows={2}
                className="w-full resize-none rounded-lg border border-line bg-white px-2 py-1 text-[12px] text-ink outline-none"
              />
              <div className="flex gap-1.5">
                <button type="button" onClick={simpanSunting} className="sb-btn sb-btn-primary min-h-7 px-2 text-[10.5px]">Simpan</button>
                <button type="button" onClick={batalSunting} className="sb-btn sb-btn-outline min-h-7 px-2 text-[10.5px]">Batal</button>
              </div>
            </div>
          ) : (
            <>
              {p.jenis === "suara" && p.lampiran.length > 0 ? (
                <PemainSuara src={`${p.lampiran[0].url}?disposition=inline`} milikSaya={false} />
              ) : null}
              {p.isi && <p className="whitespace-pre-wrap break-words">{p.isi}</p>}
              {p.lampiran.length > 0 && (
                <div className={`mt-1.5 space-y-1.5 ${p.milikSaya ? "" : ""}`}>
                  {p.lampiran.map((l) => (
                    <LampiranKartu key={l.id} l={l} milikSaya={p.milikSaya} />
                  ))}
                </div>
              )}
            </>
          )}
          <div className="mt-1 flex items-center justify-end gap-1 text-[9.5px] text-muted2">
            {p.diubahPada && !p.ditarik && <span className="italic">diubah</span>}
            <span>{jamMenit(p.dibuatPada)}</span>
            {p.milikSaya && p.statusSaya === "dibaca" && <CheckCheck size={13} className="text-[#53bdeb]" aria-label="Dibaca" />}
            {p.milikSaya && p.statusSaya === "terkirim" && <CheckCheck size={13} aria-label="Terkirim" />}
            {p.milikSaya && !p.statusSaya && !p.ditarik && <Check size={13} aria-label="Mengirim" />}
          </div>
        </div>

        {p.reaksi.length > 0 && (
          <BarisReaksi reaksi={p.reaksi} onReaksi={(emoji) => void onReaksi(emoji)} gelap={false} />
        )}

        {/* Aksi pesan — menu titik tiga tampil DI ATAS isi pesan */}
        <div className={`absolute top-1/2 -translate-y-1/2 ${p.milikSaya ? "-left-8" : "-right-8"} opacity-70 transition hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100`}>
          <button
            type="button"
            onClick={(e) => {
              if (menuTerbuka) {
                setMenu(false);
                return;
              }
              const r = bungkusRef.current?.getBoundingClientRect() ?? e.currentTarget.getBoundingClientRect();
              const lebarMenu = 176;
              const kiri = Math.min(Math.max(r.left, 12), Math.max(12, window.innerWidth - lebarMenu - 12));
              const ruangAtas = r.top - 16;
              setPosisiMenu(
                ruangAtas >= 220
                  ? { kiri, dasar: window.innerHeight - r.top + 8, tinggi: ruangAtas }
                  : { kiri, atas: r.bottom + 8, tinggi: Math.max(160, window.innerHeight - r.bottom - 16) },
              );
              setMenu(true);
            }}
            className="grid h-6 w-6 place-items-center rounded-full bg-white text-muted2 shadow-sm"
            aria-label="Menu pesan"
          >
            <MoreHorizontal size={13} aria-hidden />
          </button>
        </div>
        {menuTerbuka && posisiMenu && typeof document !== "undefined" &&
          createPortal(
            <>
              <button type="button" aria-label="Tutup menu pesan" className="fixed inset-0 z-[60] cursor-default" onClick={() => setMenu(false)} />
              <div
                data-menu-pesan
                className="fixed z-[61] w-44 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg"
                style={{ left: posisiMenu.kiri, top: posisiMenu.atas, bottom: posisiMenu.dasar, maxHeight: posisiMenu.tinggi }}
              >
                <div className="flex items-center justify-between gap-0.5 border-b border-line px-2 py-1.5">
                  {["👍", "❤️", "😂", "😮", "😢", "🙏"].map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => {
                        setMenu(false);
                        void onReaksi(e);
                      }}
                      className="text-[15px] transition hover:scale-125"
                      aria-label={`Reaksi ${e}`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => { setMenu(false); aksi("balas"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink hover:bg-paper">
                  <Reply size={12} aria-hidden /> Balas
                </button>
                <button type="button" onClick={() => { setMenu(false); aksi("teruskan"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink hover:bg-paper">
                  <Forward size={12} aria-hidden /> Teruskan
                </button>
                <button type="button" onClick={() => { setMenu(false); aksi(p.dipin ? "lepas_sematan" : "sematkan"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink hover:bg-paper">
                  {p.dipin ? <PinOff size={12} aria-hidden /> : <Pin size={12} aria-hidden />}
                  {p.dipin ? "Lepas sematan" : "Sematkan"}
                </button>
                {!p.ditarik && p.isi && (
                  <button type="button" onClick={() => { setMenu(false); aksi("salin"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink hover:bg-paper">
                    <SmilePlus size={12} aria-hidden /> Salin teks
                  </button>
                )}
                {bolehEdit && (
                  <button type="button" onClick={() => { setMenu(false); aksi("edit"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink hover:bg-paper">
                    <Edit3 size={12} aria-hidden /> Ubah (15 mnt)
                  </button>
                )}
                {bolehTarik && (
                  <button type="button" onClick={() => { setMenu(false); aksi("tarik"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-red-700 hover:bg-red-50">
                    <Trash2 size={12} aria-hidden /> Tarik pesan
                  </button>
                )}
                <button type="button" onClick={() => { setMenu(false); aksi("hapus_saya"); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-red-700 hover:bg-red-50">
                  <X size={12} aria-hidden /> Hapus untuk saya
                </button>
              </div>
            </>,
            document.body,
          )}
      </div>
    </div>
  );
}

function LampiranKartu({ l, milikSaya }: { l: LampiranPesan; milikSaya: boolean }) {
  if (l.mime.startsWith("image/")) {
    return (
      <a href={l.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${l.url}?disposition=inline`}
          alt={l.nama}
          className="max-h-64 w-full rounded-xl object-cover"
          loading="lazy"
        />
      </a>
    );
  }
  return (
    <a
      href={l.url}
      target="_blank"
      rel="noreferrer"
      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] ${
        milikSaya ? "border-[var(--sb-primary-200)] bg-white/60 text-ink2" : "border-line bg-paper text-ink2"
      }`}
    >
      <Paperclip size={14} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{l.nama}</span>
      <span className="shrink-0 opacity-70">{ukuranBerkas(l.ukuran)}</span>
    </a>
  );
}

function DialogSeleksi({
  judul,
  aksiUtama: _aksiUtama,
  cariAnggota,
  setCariAnggota,
  daftarAnggota,
  pilihan: _pilihan,
  onPilih,
  onTutup,
}: {
  judul: string;
  aksiUtama: string;
  cariAnggota: string;
  setCariAnggota: (q: string) => void;
  daftarAnggota: AnggotaDirektori[];
  pilihan: AnggotaDirektori[];
  onPilih: (a: AnggotaDirektori) => void;
  onTutup: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4">
      <div className="my-0 flex h-dvh w-full max-w-none flex-col overflow-y-auto rounded-none border border-line bg-white p-4 shadow-xl sm:my-6 sm:h-auto sm:max-h-[85dvh] sm:max-w-md sm:rounded-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink">{judul}</h2>
          <button type="button" onClick={onTutup} aria-label="Tutup">
            <X size={18} className="text-muted2" aria-hidden />
          </button>
        </div>
        <input
          value={cariAnggota}
          onChange={(e) => setCariAnggota(e.target.value)}
          placeholder="Cari nama anggota…"
          className="mb-2 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12px] text-ink outline-none focus:border-primary-400"
        />
        <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
          {daftarAnggota.length === 0 ? (
            <p className="px-3 py-4 text-center text-[11.5px] text-muted">Tidak ada anggota yang cocok.</p>
          ) : (
            daftarAnggota.map((a) => (
              <button
                key={a.userId}
                type="button"
                onClick={() => onPilih(a)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-paper"
              >
                <Avatar name={a.nama} size={32} photoSrc={a.avatarUrl} />
                <span className="text-[12.5px] text-ink">{a.nama}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ===== Dialog media, tautan, dan dokumen =====

function DialogMedia({ pesan, onTutup }: { pesan: PesanChatItem[]; onTutup: () => void }) {
  const gambar = pesan.flatMap((p) => p.lampiran.filter((l) => l.mime.startsWith("image/")));
  const berkas = pesan.flatMap((p) => p.lampiran.filter((l) => !l.mime.startsWith("image/")));
  const tautan = [
    ...new Set(pesan.flatMap((p) => [...p.isi.matchAll(/https?:\/\/[^\s<>"')]+/g)].map((m) => m[0]))),
  ];
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4">
      <div className="my-0 flex h-dvh w-full max-w-none flex-col overflow-y-auto rounded-none border border-line bg-white p-4 shadow-xl sm:my-6 sm:h-auto sm:max-h-[85dvh] sm:max-w-lg sm:rounded-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink">Media, tautan, dan dokumen</h2>
          <button type="button" onClick={onTutup} aria-label="Tutup">
            <X size={18} className="text-muted2" aria-hidden />
          </button>
        </div>
        {gambar.length === 0 && berkas.length === 0 && tautan.length === 0 ? (
          <p className="px-2 py-8 text-center text-[12px] text-muted">
            Belum ada media, tautan, atau dokumen di percakapan ini.
          </p>
        ) : (
          <div className="space-y-4">
            {gambar.length > 0 && (
              <section>
                <h3 className="mb-2 text-[11.5px] font-semibold text-ink2">Gambar</h3>
                <div className="grid grid-cols-3 gap-2">
                  {gambar.map((l) => (
                    <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${l.url}?disposition=inline`} alt={l.nama} className="aspect-square w-full object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              </section>
            )}
            {berkas.length > 0 && (
              <section>
                <h3 className="mb-2 text-[11.5px] font-semibold text-ink2">Dokumen</h3>
                <ul className="space-y-1.5">
                  {berkas.map((l) => (
                    <li key={l.id}>
                      <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[11.5px] text-ink2 hover:bg-paper">
                        <Paperclip size={14} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{l.nama}</span>
                        <span className="shrink-0 text-muted">{ukuranBerkas(l.ukuran)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {tautan.length > 0 && (
              <section>
                <h3 className="mb-2 text-[11.5px] font-semibold text-ink2">Tautan</h3>
                <ul className="space-y-1.5">
                  {tautan.map((t) => (
                    <li key={t}>
                      <a href={t} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[11.5px] text-primary-800 hover:bg-paper">
                        <Link2 size={14} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{t}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ===== Dialog wallpaper =====

function DialogWallpaper({
  nilai,
  onPilih,
  onTutup,
}: {
  nilai: string;
  onPilih: (id: string) => void;
  onTutup: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4">
      <div className="my-0 flex h-dvh w-full max-w-none flex-col overflow-y-auto rounded-none border border-line bg-white p-4 shadow-xl sm:my-6 sm:h-auto sm:max-h-[85dvh] sm:max-w-sm sm:rounded-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink">Wallpaper</h2>
          <button type="button" onClick={onTutup} aria-label="Tutup">
            <X size={18} className="text-muted2" aria-hidden />
          </button>
        </div>
        <p className="mb-3 text-[11.5px] text-muted">Pilih warna latar ruang percakapan di perangkat ini.</p>
        <div className="grid grid-cols-2 gap-2.5">
          {DINDING.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onPilih(d.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12px] transition ${
                nilai === d.id ? "border-primary-700 bg-primary-50 font-semibold text-ink" : "border-line text-ink2 hover:bg-paper"
              }`}
            >
              <span className="h-8 w-8 shrink-0 rounded-full border border-line" style={{ backgroundColor: d.warna }} />
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
