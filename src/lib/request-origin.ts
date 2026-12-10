/**
 * Pemeriksaan CSRF same-origin untuk mutasi berkas.
 *
 * Header `Origin` harus cocok dengan host yang dituju klien (Host /
 * X-Forwarded-Host). Membandingkan terhadap `request.url` tidak andal: pada
 * dev server `request.url` dapat memakai host internal (mis. `localhost`)
 * sementara browser mengirim `127.0.0.1` — padahal keduanya tujuan yang sama.
 * Kedua header host dicoba karena lapisan proxy dapat menambahkan
 * X-Forwarded-Host selain Host asli dari klien.
 */
export function isSameOrigin(origin: string | null, hosts: Array<string | null>): boolean {
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host.trim().toLowerCase();
  } catch {
    return false;
  }
  return hosts.some((host) => !!host && host.trim().toLowerCase() === originHost);
}
