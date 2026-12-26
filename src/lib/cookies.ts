/** Cookie yang ditulis di browser dan dibaca server saat memilih film. Isinya daftar ID dipisah titik. */
export const SERVICES_COOKIE = "layanan";
export const SKIP_COOKIE = "lewati";
/** Judul yang dinilai suka dan kurang suka, dari yang terbaru. */
export const RATED_COOKIES = { film: ["suka", "kurang"], series: ["suka-serial", "kurang-serial"] } as const;
/** Selera terbaru sudah cukup, dan setiap judul menambah satu permintaan ke TMDB. */
export const MAX_RATED = 8;
export const SKIP_SERIES_COOKIE = "lewati-serial";
/** Serial yang sedang diikuti, paling banyak tiga. Server hanya memakai jumlahnya untuk menyediakan tempat. */
export const FOLLOWING_COOKIE = "lanjut";
export const TIME_COOKIE = "waktu-serial";

export const parseIds = (value: string | undefined) => (value ? value.split(".") : []);

export function writeIds(name: string, ids: (string | number)[]) {
  const age = ids.length > 0 ? 365 * 86_400 : 0;
  document.cookie = `${name}=${ids.join(".")}; path=/; max-age=${age}; samesite=lax`;
}

export function writeRated(kind: keyof typeof RATED_COOKIES, entries: { id: number; at?: number; taste?: string }[]) {
  const latest = [...entries].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const [liked, disliked] = RATED_COOKIES[kind];
  for (const [cookie, taste] of [[liked, "suka"], [disliked, "kurang"]])
    writeIds(cookie, latest.filter((e) => e.taste === taste).slice(0, MAX_RATED).map((e) => e.id));
}

/** Isi cookie di browser. Halaman yang disimpan di server terdekat tidak bisa membacanya di server. */
export const readCookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

/** Safari menghapus cookie dari JavaScript setelah 7 hari, jadi masa berlakunya diperpanjang tiap kunjungan. */
export function renewIds(name: string) {
  const value = readCookie(name);
  if (value) writeIds(name, parseIds(value));
}
