import { redirect } from "next/navigation";

/**
 * Agenda kini menjadi ruang publik di /app/agenda (menu Komunitas).
 * Rute lama dipertahankan sebagai pengalihan untuk tautan lama.
 */
export default function AgendaAnggotaLamaPage() {
  redirect("/app/agenda");
}
