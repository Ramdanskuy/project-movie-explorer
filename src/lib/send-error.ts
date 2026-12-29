/** Satu kunjungan cukup melaporkan sedikit galat; yang sama tidak dikirim dua kali. */
const MAX = 3;
const sent = new Set<string>();

/** Melaporkan galat di browser ke server. Alamat halamannya disederhanakan di server. */
export function sendError(error: unknown) {
  const message = (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(0, 500);
  if (sent.has(message) || sent.size >= MAX) return;
  sent.add(message);
  void fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, page: location.pathname }), keepalive: true }).catch(() => {});
}
