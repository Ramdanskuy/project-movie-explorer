import { GENRES } from "./i18n";

export type SearchParams = Record<string, string | string[] | undefined>;

export const TIMES = ["90", "120", "150"] as const;
export const MOODS = ["santai", "seru", "tegang", "haru", "mikir"] as const;
export const SORTS = ["tren", "populer", "rating", "baru", "segera"] as const;

/** Layanan dengan katalog Indonesia terbanyak di TMDB (dicek Desember 2026). */
export const SERVICES = [
  { id: "8", name: "Netflix" },
  { id: "119", name: "Prime Video" },
  { id: "1899", name: "HBO Max" },
  { id: "159", name: "Catchplay" },
  { id: "489", name: "Vidio" },
  { id: "576", name: "KlikFilm" },
] as const;

export type Time = (typeof TIMES)[number];
export type Mood = (typeof MOODS)[number];
export type Sort = (typeof SORTS)[number];

export type TonightQuery = { time?: Time; mood?: Mood; on: string[]; set: number };
export type ExploreQuery = { q: string; sort: Sort; genre?: number; page: number };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const pick = <T extends string>(list: readonly T[], value: string | undefined) => list.find((item) => item === value);
const int = (value: string | undefined, min: number, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : min;
};

/** Tanpa parameter `on`, dipakai layanan yang diingat dari kunjungan sebelumnya. */
export function parseTonight(params: SearchParams, remembered: string[]): TonightQuery {
  const on = one(params.on)?.split(",") ?? remembered;
  return {
    time: pick(TIMES, one(params.time)),
    mood: pick(MOODS, one(params.mood)),
    // Urutan tetap, supaya kombinasi yang sama memakai cache yang sama.
    on: SERVICES.filter((s) => on.includes(s.id)).map((s) => s.id),
    set: int(one(params.set), 0, 200),
  };
}

export function parseExplore(params: SearchParams): ExploreQuery {
  const genre = Number(one(params.genre));
  const validGenre = genre in GENRES ? genre : undefined;
  const sort = pick(SORTS, one(params.sort)) ?? (validGenre ? "populer" : "tren");
  return {
    q: (one(params.q) ?? "").trim().slice(0, 100),
    // Daftar tren TMDB tidak bisa disaring per genre.
    genre: sort === "tren" ? undefined : validGenre,
    sort,
    page: int(one(params.page), 1, 500),
  };
}

export function href(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, String(value));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

// "semua" ditulis jelas di URL supaya tidak tertukar dengan layanan yang diingat.
export const tonightHref = (lang: string, { time, mood, on, set }: TonightQuery) =>
  href(`/${lang}`, { time, mood, on: on.join(",") || "semua", set });
