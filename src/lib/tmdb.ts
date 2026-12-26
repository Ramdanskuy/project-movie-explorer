import "server-only";
import { cacheLife } from "next/cache";
import { GENRES, type Lang } from "./i18n";
import { SERVICES, type ExploreQuery, type Mood, type TonightQuery } from "./query";

export const REGION = "ID";
// Judul selalu diminta dalam bahasa Inggris. Tanpa terjemahan Indonesia, TMDB memberi judul
// dalam bahasa asli filmnya, yang sering tidak dikenal penonton di sini.
export const LANGUAGE = "en-US";
export const SET_SIZE = 10;
const MIN_PICKS = 5;
const MAX_SETS = 6;

// Suasana bukan data TMDB; ini terjemahan kasar lewat genre ("|" berarti salah satu, "," berarti semua).
export const MOOD_GENRES: Record<Mood, { with: string; without?: string }> = {
  santai: { with: "35|10751|16", without: "27,53" },
  seru: { with: "28|12", without: "27" },
  tegang: { with: "53|27" },
  haru: { with: "18", without: "27,53,28,80" },
  mikir: { with: "9648|878|99", without: "27,35,10751" },
};

export type Raw = {
  id: number;
  title: string;
  original_title: string;
  original_language: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date?: string;
  vote_average: number;
  vote_count: number;
  overview: string;
  adult?: boolean;
  genre_ids?: number[];
};
export type RawSeries = Omit<Raw, "title" | "original_title" | "release_date"> & { name: string; original_name: string; first_air_date?: string };
type RawPage = { results: Raw[]; total_pages: number; total_results: number };
type RawProvider = { provider_id: number; provider_name: string };
type RawOffers = { link?: string } & Partial<Record<"flatrate" | "free" | "ads" | "rent" | "buy", RawProvider[]>>;
/** Bagian detail yang bentuknya sama untuk film dan serial. */
export type RawExtras = {
  genres: { id: number; name: string }[];
  videos: { results: { key: string; site: string; type: string; official: boolean; iso_639_1: string }[] };
  translations: { translations: { iso_639_1: string; data: { overview: string } }[] };
  "watch/providers": { results: Record<string, RawOffers> };
};
type RawDetail = Raw & RawExtras & {
  runtime: number | null;
  credits: { cast: Named[]; crew: (Named & { job: string })[] };
  recommendations: { results: Raw[] };
};

/** Orang yang bisa dibuka halamannya. */
export type Named = { id: number; name: string };
export const toNamed = ({ id, name }: Named): Named => ({ id, name });

export type FilmCard = { id: number; title: string; year: string; poster: string | null; rating: number | null };
/** Hanya untuk serial: episode yang muat malam ini. `runtime` film lalu berisi jumlah durasinya. */
export type Plan = { count: number; seasons: number; season: number; from: number; each: number; ahead: (number | null)[] };
export type Pick = FilmCard & { backdrop: string | null; runtime: number | null; overview: string; genres: string[]; services: string[]; reason?: string; plan?: Plan };
export type Film = Pick & {
  votes: number;
  overviewInEnglish: boolean;
  release: string;
  directors: Named[];
  cast: Named[];
  trailer?: string;
  offers: { link?: string; stream: string[]; free: string[]; rent: string[]; buy: string[] };
  similar: FilmCard[];
};
export type FilmPage = { films: FilmCard[]; page: number; pages: number };

class TmdbError extends Error {}

/** Mengembalikan null untuk 404. Kegagalan lain dilempar supaya tidak ikut tersimpan di cache. */
export async function tmdb<T>(path: string, params: Record<string, string | number | undefined>): Promise<T | null> {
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

export const toCard = (raw: Raw, lang: Lang): FilmCard => ({
  id: raw.id,
  title: lang === "id" && raw.original_language === "id" ? raw.original_title : raw.title || raw.original_title,
  year: raw.release_date?.slice(0, 4) ?? "",
  poster: raw.poster_path,
  rating: raw.vote_count > 0 ? raw.vote_average : null,
});

export const asFilm = ({ name, original_name, first_air_date, ...raw }: RawSeries): Raw => ({ ...raw, title: name, original_title: original_name, release_date: first_air_date });

const names = (list?: RawProvider[]) => (list ?? []).map((p) => p.provider_name);

export function readOffers(raw: RawExtras) {
  const offers = raw["watch/providers"].results[REGION] ?? {};
  const free = [...new Set([...names(offers.free), ...names(offers.ads)])];
  const stream = names(offers.flatrate);
  return { offers: { link: offers.link, stream, free, rent: names(offers.rent), buy: names(offers.buy) }, services: [...stream, ...free] };
}

export function readTrailer(raw: RawExtras) {
  const trailers = raw.videos.results.filter((v) => v.site === "YouTube" && v.type === "Trailer");
  return (trailers.find((v) => v.official) ?? trailers[0])?.key;
}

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

  return {
    ...toCard(raw, lang),
    backdrop: raw.backdrop_path,
    votes: raw.vote_count,
    runtime: raw.runtime || null,
    overview: local || raw.overview,
    overviewInEnglish: lang !== "en" && !local && raw.overview !== "",
    release: raw.release_date ?? "",
    genres: raw.genres.map((g) => GENRES[g.id]?.[lang] ?? g.name),
    directors: raw.credits.crew.filter((c) => c.job === "Director").map(toNamed),
    cast: raw.credits.cast.slice(0, 6).map(toNamed),
    trailer: readTrailer(raw),
    ...readOffers(raw),
    similar: raw.recommendations.results.slice(0, 10).map((item) => toCard(item, lang)),
  };
}

export const toPick = ({ id, title, year, poster, backdrop, rating, runtime, overview, genres, services }: Film): Pick =>
  ({ id, title, year, poster, backdrop, rating, runtime, overview, genres, services });

/** Film menurut ID, dengan urutan yang sama. Yang sudah dihapus dari TMDB dilewati. */
export async function getPicks(lang: Lang, ids: number[]): Promise<Pick[]> {
  return (await Promise.all(ids.map((id) => getFilm(lang, id)))).flatMap((film) => (film ? [toPick(film)] : []));
}

export const MIN_VOTES = 300;
export const MIN_RATING = 6.5;
export const MIN_MINUTES = 60;

/** Satu halaman TMDB (20 film) untuk pilihan malam ini, bisa dipersempit ke orang atau genre tertentu. */
export async function discoverTonight({ time, mood, on }: Omit<TonightQuery, "set">, page: number, only: { people?: number[]; genres?: number[] } = {}) {
  "use cache";
  cacheLife("hours");

  const genres = mood && MOOD_GENRES[mood];
  const raw = await tmdb<RawPage>("/discover/movie", {
    language: LANGUAGE,
    include_adult: "false",
    watch_region: REGION,
    with_watch_monetization_types: "flatrate|free|ads",
    with_watch_providers: on.join("|") || undefined,
    with_genres: only.genres?.join(",") || genres?.with,
    without_genres: genres?.without,
    with_people: only.people?.join("|"),
    "with_runtime.gte": MIN_MINUTES,
    "with_runtime.lte": time,
    "vote_count.gte": MIN_VOTES,
    "vote_average.gte": MIN_RATING,
    sort_by: "popularity.desc",
    page,
  });
  const films = (raw?.results ?? []).map(({ id, genre_ids }) => ({ id, genres: genre_ids ?? [] }));
  return { films, ids: films.map((film) => film.id), total: raw?.total_results ?? 0 };
}

/**
 * Satu set pilihan tanpa ID di `skip` (sudah ditonton atau disembunyikan). Bila sisanya terlalu sedikit, set berikutnya ikut diambil.
 * `load` mengembalikan null untuk judul yang tidak cocok. `next` adalah set untuk "pilihan baru", atau null bila sudah habis.
 */
export async function collect(
  set: number,
  skip: Set<number>,
  discover: (page: number) => Promise<{ ids: number[]; total: number }>,
  load: (id: number) => Promise<Pick | null>,
): Promise<{ picks: Pick[]; next: number | null }> {
  const picks: Pick[] = [];
  let next: number | null = set;

  for (let tries = 0; next !== null && tries < MAX_SETS && picks.length < MIN_PICKS; tries++) {
    // Satu halaman TMDB dibagi menjadi dua set pilihan.
    const { ids, total } = await discover(Math.floor(next / 2) + 1);
    const offset = (next % 2) * SET_SIZE;
    const fresh = ids.slice(offset, offset + SET_SIZE).filter((id) => !skip.has(id) && !picks.some((p) => p.id === id));

    // Daftar TMDB tidak memuat durasi dan layanan, jadi detail tiap judul perlu diambil.
    picks.push(...(await Promise.all(fresh.map(load))).filter((pick) => pick !== null));
    next = (next + 1) * SET_SIZE < total ? next + 1 : null;
  }
  return { picks, next };
}

export function getTonight(lang: Lang, { set, ...filters }: TonightQuery, skip: Set<number>) {
  const limit = Number(filters.time ?? Infinity);
  return collect(set, skip, (page) => discoverTonight(filters, page), async (id) => {
    const film = await getFilm(lang, id);
    // Filter durasi TMDB ikut mencocokkan versi rilis lain, jadi durasinya diperiksa lagi di sini.
    return !film || (filters.time && (film.runtime === null || film.runtime > limit)) ? null : toPick(film);
  });
}

/** Permintaan bebas yang sudah diterjemahkan menjadi saringan. */
export type Wish = {
  genres: number[];
  avoid: number[];
  maxMinutes: number | null;
  fromYear: number | null;
  toYear: number | null;
  language: string | null;
  on: string[];
  like: string | null;
  person: string | null;
};
/** Seberapa jauh pencarian dilonggarkan: layanan pengguna, semua layanan di Indonesia, atau semua film. */
export type Reach = "mine" | "stream" | "all";

const ENOUGH = 3;
const MAX_DETAILS = 16;

/** Kandidat film untuk sebuah permintaan, yang paling pas lebih dulu. */
async function searchWish(wish: Wish, reach: Reach) {
  "use cache";
  cacheLife("hours");

  const { genres, avoid, maxMinutes, fromYear, toYear, language, on, like, person } = wish;
  const find = async (kind: "movie" | "person", query: string | null) =>
    query ? (await tmdb<{ results: { id: number }[] }>(`/search/${kind}`, { language: LANGUAGE, include_adult: "false", query }))?.results[0]?.id : undefined;
  const [liked, people] = await Promise.all([find("movie", like), find("person", person)]);
  // Lebih baik kosong daripada menyodorkan film orang lain.
  if (person && !people) return [];

  // Film dari satu orang atau satu bahasa jumlahnya sedikit, jadi syarat jumlah suaranya lebih longgar.
  const votes = people || language ? 30 : 300;
  const discover = (withGenres: string) =>
    tmdb<RawPage>("/discover/movie", {
      language: LANGUAGE,
      include_adult: "false",
      watch_region: reach === "all" ? undefined : REGION,
      with_watch_monetization_types: reach === "all" ? undefined : "flatrate|free|ads",
      with_watch_providers: reach === "mine" ? on.join("|") || undefined : undefined,
      with_genres: withGenres || undefined,
      without_genres: avoid.join(",") || undefined,
      with_people: people,
      with_original_language: language ?? undefined,
      "with_runtime.gte": 60,
      "with_runtime.lte": maxMinutes ?? undefined,
      "primary_release_date.gte": fromYear ? `${fromYear}-01-01` : undefined,
      "primary_release_date.lte": toYear ? `${toYear}-12-31` : day(0),
      "vote_count.gte": votes,
      "vote_average.gte": 6,
      sort_by: "popularity.desc",
    });
  const pages = await Promise.all([
    liked ? tmdb<RawPage>(`/movie/${liked}/recommendations`, { language: LANGUAGE }) : null,
    // Tanpa genre atau nama, "mirip film X" hanya bisa dijawab dari rekomendasinya.
    liked && !people && genres.length === 0 ? null : discover(genres.join(",")),
    genres.length > 1 ? discover(genres.join("|")) : null,
  ]);
  // Rekomendasi TMDB tidak bisa disaring, jadi semua hasil diperiksa lagi di sini.
  const fits = (raw: Raw) => {
    const year = Number(raw.release_date?.slice(0, 4));
    return !raw.adult && raw.id !== liked && raw.vote_count >= 30 && !raw.genre_ids?.some((id) => avoid.includes(id))
      && (!fromYear || year >= fromYear) && (!toYear || year <= toYear) && (!language || raw.original_language === language);
  };
  return [...new Set(pages.flatMap((page) => page?.results ?? []).filter(fits).map((raw) => raw.id))];
}

/** Mencari di layanan pengguna dulu, lalu melonggar bila filmnya kurang dari tiga. */
export async function getCandidates(lang: Lang, wish: Wish, skip: Set<number>): Promise<{ films: Pick[]; reach: Reach }> {
  const mine = SERVICES.filter((s) => wish.on.includes(s.id)).map((s) => s.name.toLowerCase());
  const films: Pick[] = [];
  const checked = new Set(skip);
  let reach: Reach = mine.length > 0 ? "mine" : "stream";

  for (const step of mine.length > 0 ? (["mine", "stream", "all"] as const) : (["stream", "all"] as const)) {
    reach = step;
    const ids = (await searchWish(wish, step)).filter((id) => !checked.has(id)).slice(0, MAX_DETAILS);
    for (const film of await Promise.all(ids.map((id) => getFilm(lang, id)))) {
      if (!film || (wish.maxMinutes && (film.runtime === null || film.runtime > wish.maxMinutes))) continue;
      if (step === "mine" && !film.services.some((name) => mine.some((own) => name.toLowerCase().includes(own)))) continue;
      if (step === "stream" && film.services.length === 0) continue;
      checked.add(film.id);
      films.push(toPick(film));
    }
    if (films.length >= ENOUGH) break;
  }
  return { films, reach };
}

export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export async function getExplore(lang: Lang, { kind, q, sort, genre, page }: ExploreQuery): Promise<FilmPage> {
  "use cache";
  cacheLife("hours");

  type AnyPage = Omit<RawPage, "results"> & { results: (Raw | RawSeries)[] };
  const type = kind === "series" ? "tv" : "movie";
  const date = kind === "series" ? "first_air_date" : "primary_release_date";
  const base = { language: LANGUAGE, include_adult: "false", page };
  const discover = (params: Record<string, string | number | undefined>) =>
    tmdb<AnyPage>(`/discover/${type}`, { ...base, with_genres: genre, ...params });

  let raw: AnyPage | null;
  if (q) raw = await tmdb<AnyPage>(`/search/${type}`, { ...base, query: q });
  else if (sort === "tren") raw = await tmdb<AnyPage>(`/trending/${type}/week`, base);
  else if (sort === "rating") raw = await discover({ sort_by: "vote_average.desc", "vote_count.gte": 1000 });
  else if (sort === "baru")
    raw = await discover({ sort_by: `${date}.desc`, [`${date}.lte`]: day(0), "vote_count.gte": 20 });
  else if (sort === "segera" && kind === "series")
    raw = await discover({ sort_by: "popularity.desc", "first_air_date.gte": day(1), "first_air_date.lte": day(180) });
  else if (sort === "segera")
    raw = await discover({ sort_by: "popularity.desc", region: REGION, "release_date.gte": day(1), "release_date.lte": day(180), with_release_type: "2|3" });
  else raw = await discover({ sort_by: "popularity.desc" });

  return { films: (raw?.results ?? []).map((item) => toCard("name" in item ? asFilm(item) : item, lang)), page, pages: Math.min(raw?.total_pages ?? 0, 500) };
}
