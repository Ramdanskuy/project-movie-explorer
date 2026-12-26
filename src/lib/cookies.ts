/** Cookie yang ditulis di browser dan dibaca server saat memilih film. Isinya daftar ID dipisah titik. */
export const SERVICES_COOKIE = "layanan";
export const SKIP_COOKIE = "lewati";
/** Film yang dinilai suka atau kurang suka, dari yang terbaru. */
export const LIKED_COOKIE = "suka";
export const DISLIKED_COOKIE = "kurang";
export const SKIP_SERIES_COOKIE = "lewati-serial";
/** Serial yang sedang diikuti, paling banyak tiga. Server hanya memakai jumlahnya untuk menyediakan tempat. */
export const FOLLOWING_COOKIE = "lanjut";
export const TIME_COOKIE = "waktu-serial";

export const parseIds = (value: string | undefined) => (value ? value.split(".") : []);

export function writeIds(name: string, ids: (string | number)[]) {
  const age = ids.length > 0 ? 365 * 86_400 : 0;
  document.cookie = `${name}=${ids.join(".")}; path=/; max-age=${age}; samesite=lax`;
}

/** Isi cookie di browser. Halaman yang disimpan di server terdekat tidak bisa membacanya di server. */
export const readCookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

/** Safari menghapus cookie dari JavaScript setelah 7 hari, jadi masa berlakunya diperpanjang tiap kunjungan. */
export function renewIds(name: string) {
  const value = readCookie(name);
  if (value) writeIds(name, parseIds(value));
}
