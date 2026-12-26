import type { Following } from "./my-series";
import type { Entry } from "./watchlist";

/** Hitungan catatan tontonan. Tanpa akses ke browser, jadi bisa diuji langsung. */

/** Satu bulan menonton satu serial, misalnya ["2026-12", 5, 230]: lima episode, 230 menit. */
export type MonthLog = [month: string, episodes: number, minutes: number];
export const MAX_MONTHS = 240;

const two = (n: number) => String(n).padStart(2, "0");
/** Tanggal menurut jam pengguna, misalnya "2026-12-26". Disimpan sebagai teks supaya tidak bergeser di zona waktu lain. */
export function dayOf(time: number) {
  const date = new Date(time);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
export const monthOf = (day: string) => day.slice(0, 7);

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^(19|20)\d\d-\d\d-\d\d$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}
export const isMonth = (value: unknown): value is string => typeof value === "string" && isDay(`${value}-01`);

export function addEpisodes(log: MonthLog[] = [], month: string, episodes: number, minutes: number): MonthLog[] {
  const [, before = 0, length = 0] = log.find(([m]) => m === month) ?? [];
  return [...log.filter(([m]) => m !== month), [month, before + episodes, length + minutes]];
}

/** Bulan yang ada catatannya, dari yang terbaru. */
export function monthsOf(films: Entry[], series: Following[]) {
  const months = [...films.flatMap((f) => (f.seen && f.watched ? [monthOf(f.watched)] : [])), ...series.flatMap((s) => (s.log ?? []).map(([month]) => month))];
  return [...new Set(months)].sort().reverse();
}

/** Isi catatan satu masa: bulan ("2026-12") atau tahun ("2026"). */
export function report(films: Entry[], series: Following[], period: string) {
  const seen = films.filter((f) => f.seen && f.watched?.startsWith(period)).sort((a, b) => b.watched!.localeCompare(a.watched!) || (b.at ?? 0) - (a.at ?? 0));
  const shows = series.flatMap((entry) => {
    const own = (entry.log ?? []).filter(([month]) => month.startsWith(period));
    const total = (i: 1 | 2) => own.reduce((sum, log) => sum + log[i], 0);
    return own.length > 0 ? [{ entry, episodes: total(1), minutes: total(2) }] : [];
  }).sort((a, b) => b.episodes - a.episodes);
  return {
    films: seen,
    series: shows,
    episodes: shows.reduce((sum, s) => sum + s.episodes, 0),
    minutes: seen.reduce((sum, f) => sum + (f.runtime ?? 0), 0) + shows.reduce((sum, s) => sum + s.minutes, 0),
  };
}
