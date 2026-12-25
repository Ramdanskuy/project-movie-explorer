/** `minutes` null berarti durasinya tidak ada di TMDB, bahkan sebagai perkiraan. */
export type Episode = { n: number; name: string; minutes: number | null };
export type Season = { number: number; episodes: Episode[] };

/** Posisi menonton yang dikirim untuk diperiksa, dan jawabannya. */
export type Place = { id: number; season: number; episode: number };
export type Checked = { id: number; ended: boolean; next: { season: number; episode: number; ahead: (number | null)[] } | null };
export const MAX_CHECK = 40;

/** Banyaknya durasi episode berikutnya yang disimpan; cukup untuk 3 jam episode pendek. */
export const AHEAD = 20;
/** Pilihan waktu terpanjang. Bila sisa musimnya lebih pendek dari ini, musim berikutnya ikut dihitung. */
export const LONGEST = 180;

export const sum = (minutes: (number | null)[]) => minutes.reduce<number>((total, length) => total + (length ?? 0), 0);

/** Berapa episode berturut-turut yang muat dalam `limit` menit. Setengah episode tidak dihitung. */
export function fit(minutes: (number | null)[], limit: number) {
  let count = 0;
  let total = 0;
  for (const length of minutes) {
    if (!length || total + length > limit) break;
    total += length;
    count++;
  }
  return { count, total };
}
