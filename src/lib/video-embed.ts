/**
 * Penerjemah tautan video pembelajaran ke URL sematan (embed) yang aman.
 * Hanya YouTube dan Vimeo yang diizinkan — sumber lain mengembalikan `null`
 * dan ditampilkan sebagai tautan biasa, bukan iframe.
 */

const MAX_URL = 500;

function isHttpUrl(value: string): URL | null {
  if (value.length < 8 || value.length > MAX_URL) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed : null;
  } catch {
    return null;
  }
}

/** ID video YouTube dari berbagai bentuk tautan (watch, youtu.be, shorts, embed). */
function youtubeId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = parsed.pathname.slice(1).split("/")[0];
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    const v = parsed.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "v") && /^[A-Za-z0-9_-]{6,20}$/.test(parts[1] ?? "")) {
      return parts[1];
    }
  }
  return null;
}

function vimeoId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  const start = parts[0] === "video" ? 1 : 0;
  return /^\d{6,12}$/.test(parts[start] ?? "") ? parts[start] : null;
}

/**
 * URL sematan aman (youtube-nocookie / player.vimeo) untuk tautan video, atau
 * `null` bila sumbernya bukan YouTube/Vimeo yang dikenal.
 */
export function videoEmbedSrc(url: string): string | null {
  const parsed = isHttpUrl(url.trim());
  if (!parsed) return null;
  const youtube = youtubeId(parsed);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube}`;
  const vimeo = vimeoId(parsed);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}`;
  return null;
}

/** Tautan video layak disimpan: URL http(s) valid dengan panjang wajar. */
export function isPlausibleVideoUrl(url: string): boolean {
  return isHttpUrl(url.trim()) !== null;
}
