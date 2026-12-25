import "server-only";
import { cacheLife } from "next/cache";
import { GENRES, type Lang } from "./i18n";
import type { ExploreQuery, Mood, TonightQuery } from "./query";

const REGION = "ID";
// Judul selalu diminta dalam bahasa Inggris. Tanpa terjemahan Indonesia, TMDB memberi judul
// dalam bahasa asli filmnya, yang sering tidak dikenal penonton di sini.
const LANGUAGE = "en-US";
const SET_SIZE = 10;

// Suasana bukan data TMDB; ini terjemahan kasar lewat genre ("|" berarti salah satu, "," berarti semua).
const MOOD_GENRES: Record<Mood, { with: string; without?: string }> = {
  santai: { with: "35|10751|16", without: "27,53" },
  seru: { with: "28|12", without: "27" },
  tegang: { with: "53|27" },
  haru: { with: "18", without: "27,53,28,80" },
  mikir: { with: "9648|878|99", without: "27,35,10751" },
};

type Raw = {
  id: number;
  title: string;
  original_title: string;
  original_language: string;
  poster_path: string | null;
  release_date?: string;
  vote_average: number;
  vote_count: number;
  overview: string;
};
type RawPage = { results: Raw[]; total_pages: number; total_results: number };
type RawProvider = { provider_id: number; provider_name: string };
type RawOffers = { link?: string } & Partial<Record<"flatrate" | "free" | "ads" | "rent" | "buy", RawProvider[]>>;
type RawDetail = Raw & {
  runtime: number | null;
  genres: { id: number; name: string }[];
  credits: { cast: { name: string }[]; crew: { name: string; job: string }[] };
  videos: { results: { key: string; site: string; type: string; official: boolean; iso_639_1: string }[] };
  recommendations: { results: Raw[] };
  translations: { translations: { iso_639_1: string; data: { overview: string } }[] };
  "watch/providers": { results: Record<string, RawOffers> };
};

export type FilmCard = { id: number; title: string; year: string; poster: string | null; rating: number | null };
export type Pick = FilmCard & { runtime: number | null; overview: string; genres: string[]; services: string[] };
export type Film = Pick & {
  votes: number;
  overviewInEnglish: boolean;
  release: string;
  directors: string[];
  cast: string[];
  trailer?: string;
  offers: { link?: string; stream: string[]; free: string[]; rent: string[]; buy: string[] };
  similar: FilmCard[];
};
export type FilmPage = { films: FilmCard[]; page: number; pages: number };

class TmdbError extends Error {}

/** Mengembalikan null untuk 404. Kegagalan lain dilempar supaya tidak ikut tersimpan di cache. */
async function tmdb<T>(path: string, params: Record<string, string | number | undefined>): Promise<T | null> {
  const token = process.env.TMDB_TOKEN;
  if (!token) throw new TmdbError("TMDB_TOKEN belum diisi. Lihat .env.example.");

  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));

  for (let retried = false; ; retried = true) {
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return (await res.json()) as T;
      if (res.status === 404) return null;
      // Kesalahan 4xx tidak akan sembuh dengan diulang, kecuali batas permintaan.
      if (retried || (res.status < 500 && res.status !== 429)) throw new TmdbError(`TMDB ${res.status} untuk ${path}`);
    } catch (error) {
      if (retried || error instanceof TmdbError) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

const toCard = (raw: Raw, lang: Lang): FilmCard => ({
  id: raw.id,
  title: lang === "id" && raw.original_language === "id" ? raw.original_title : raw.title || raw.original_title,
  year: raw.release_date?.slice(0, 4) ?? "",
  poster: raw.poster_path,
  rating: raw.vote_count > 0 ? raw.vote_average : null,
});

const names = (list?: RawProvider[]) => (list ?? []).map((p) => p.provider_name);

export async function getFilm(lang: Lang, id: number): Promise<Film | null> {
  "use cache";
  cacheLife("days");

  const raw = await tmdb<RawDetail>(`/movie/${id}`, {
    language: LANGUAGE,
    append_to_response: "credits,videos,recommendations,watch/providers,translations",
    include_video_language: "id,en,null",
  });
  if (!raw) return null;

  const local = raw.translations.translations.find((tr) => tr.iso_639_1 === lang)?.data.overview;
  const offers = raw["watch/providers"].results[REGION] ?? {};
  const free = [...new Set([...names(offers.free), ...names(offers.ads)])];
  const stream = names(offers.flatrate);
  const trailers = raw.videos.results.filter((v) => v.site === "YouTube" && v.type === "Trailer");

  return {
    ...toCard(raw, lang),
    votes: raw.vote_count,
    runtime: raw.runtime || null,
    overview: local || raw.overview,
    overviewInEnglish: lang !== "en" && !local && raw.overview !== "",
    release: raw.release_date ?? "",
    genres: raw.genres.map((g) => GENRES[g.id]?.[lang] ?? g.name),
    directors: raw.credits.crew.filter((c) => c.job === "Director").map((c) => c.name),
    cast: raw.credits.cast.slice(0, 6).map((c) => c.name),
    trailer: (trailers.find((v) => v.official) ?? trailers[0])?.key,
    services: [...stream, ...free],
    offers: { link: offers.link, stream, free, rent: names(offers.rent), buy: names(offers.buy) },
    similar: raw.recommendations.results.slice(0, 10).map((item) => toCard(item, lang)),
  };
}

export async function getTonight(lang: Lang, query: TonightQuery): Promise<{ picks: Pick[]; more: boolean }> {
  "use cache";
  cacheLife("hours");

  const mood = query.mood && MOOD_GENRES[query.mood];
  const params = {
    language: LANGUAGE,
    include_adult: "false",
    watch_region: REGION,
    with_watch_monetization_types: "flatrate|free|ads",
    with_watch_providers: query.on.join("|") || undefined,
    with_genres: mood?.with,
    without_genres: mood?.without,
    "with_runtime.gte": 60,
    "with_runtime.lte": query.time,
    "vote_count.gte": 300,
    "vote_average.gte": 6.5,
    sort_by: "popularity.desc",
  };

  // Satu halaman TMDB (20 film) dibagi menjadi dua set pilihan.
  const page = await tmdb<RawPage>("/discover/movie", { ...params, page: Math.floor(query.set / 2) + 1 });
  const offset = (query.set % 2) * SET_SIZE;
  const found = (page?.results ?? []).slice(offset, offset + SET_SIZE);

  // Daftar TMDB tidak memuat durasi dan layanan, jadi detail tiap film perlu diambil.
  const films = await Promise.all(found.map((raw) => getFilm(lang, raw.id)));
  const limit = Number(query.time ?? Infinity);
  const picks = films
    .filter((film) => film !== null)
    // Filter durasi TMDB ikut mencocokkan versi rilis lain, jadi durasinya diperiksa lagi di sini.
    .filter((film) => !query.time || (film.runtime !== null && film.runtime <= limit))
    .map(({ id, title, year, poster, rating, runtime, overview, genres, services }) => ({
      id, title, year, poster, rating, runtime, overview, genres, services,
    }));
  return { picks, more: (query.set + 1) * SET_SIZE < (page?.total_results ?? 0) };
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export async function getExplore(lang: Lang, { q, sort, genre, page }: ExploreQuery): Promise<FilmPage> {
  "use cache";
  cacheLife("hours");

  const base = { language: LANGUAGE, include_adult: "false", page };
  const discover = (params: Record<string, string | number | undefined>) =>
    tmdb<RawPage>("/discover/movie", { ...base, with_genres: genre, ...params });

  let raw: RawPage | null;
  if (q) raw = await tmdb<RawPage>("/search/movie", { ...base, query: q });
  else if (sort === "tren") raw = await tmdb<RawPage>("/trending/movie/week", base);
  else if (sort === "rating") raw = await discover({ sort_by: "vote_average.desc", "vote_count.gte": 1000 });
  else if (sort === "baru")
    raw = await discover({ sort_by: "primary_release_date.desc", "primary_release_date.lte": day(0), "vote_count.gte": 20 });
  else if (sort === "segera")
    raw = await discover({ sort_by: "popularity.desc", region: REGION, "release_date.gte": day(1), "release_date.lte": day(180), with_release_type: "2|3" });
  else raw = await discover({ sort_by: "popularity.desc" });

  return { films: (raw?.results ?? []).map((item) => toCard(item, lang)), page, pages: Math.min(raw?.total_pages ?? 0, 500) };
}
