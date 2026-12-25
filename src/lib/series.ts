import "server-only";
import { cacheLife } from "next/cache";
import { AHEAD, fit, LONGEST, sum, type Episode, type Season } from "./episodes";
import { TV_GENRES, type Lang } from "./i18n";
import type { Mood, SeriesQuery } from "./query";
import { asFilm, collect, day, LANGUAGE, REGION, readOffers, readTrailer, tmdb, toCard, type Film, type Pick, type RawExtras, type RawSeries } from "./tmdb";

// Genre serial di TMDB berbeda dari genre film: tidak ada horor atau thriller.
const MOOD_GENRES: Record<Mood, { with: string; without?: string }> = {
  santai: { with: "35|10751|16", without: "80,9648,10762" },
  seru: { with: "10759" },
  tegang: { with: "9648|80", without: "35,10751" },
  haru: { with: "18", without: "10759,80,9648,10765,35" },
  mikir: { with: "99|9648|10765", without: "35,10751,16" },
};

type RawEpisode = { episode_number: number; name: string; runtime: number | null; air_date: string | null };
type RawSeason = { episodes: RawEpisode[] };
type RawDetail = RawSeries & RawExtras & {
  created_by: { name: string }[];
  aggregate_credits: { cast: { name: string }[] };
  recommendations: { results: RawSeries[] };
  status: string;
  seasons: { season_number: number; episode_count: number; air_date: string | null }[];
  "season/1"?: RawSeason;
};

export type Series = Omit<Film, "directors" | "runtime"> & {
  creators: string[];
  /** Nomor musim yang sudah tayang, tanpa episode spesial. */
  seasons: number[];
  first: Season;
  ended: boolean;
};

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Hanya episode yang sudah tayang. Durasi yang kosong diisi durasi lazim di musim yang sama. */
function readEpisodes(raw: RawSeason | null | undefined): Episode[] {
  const today = day(0);
  const aired = (raw?.episodes ?? []).filter((e) => (e.air_date ? e.air_date <= today : e.runtime !== null));
  const known = aired.flatMap((e) => (e.runtime ? [e.runtime] : []));
  const usual = known.length > 0 ? median(known) : null;
  return aired.map((e) => ({ n: e.episode_number, name: /^(Episode|Folge) \d+$/.test(e.name) ? "" : e.name, minutes: e.runtime || usual }));
}

export async function getSeason(id: number, number: number): Promise<Season | null> {
  "use cache";
  cacheLife("hours");

  const raw = await tmdb<RawSeason>(`/tv/${id}/season/${number}`, { language: LANGUAGE });
  return raw && { number, episodes: readEpisodes(raw) };
}

export async function getSeries(lang: Lang, id: number): Promise<Series | null> {
  "use cache";
  cacheLife("hours");

  const raw = await tmdb<RawDetail>(`/tv/${id}`, {
    language: LANGUAGE,
    append_to_response: "season/1,aggregate_credits,videos,recommendations,watch/providers,translations",
    include_video_language: "id,en,null",
  });
  if (!raw) return null;

  const today = day(0);
  const seasons = raw.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0 && s.air_date && s.air_date <= today).map((s) => s.season_number);
  const start = seasons[0] ?? 1;
  const first = start === 1 ? { number: 1, episodes: readEpisodes(raw["season/1"]) } : await getSeason(id, start);
  const local = raw.translations.translations.find((tr) => tr.iso_639_1 === lang)?.data.overview;
  const { offers, services } = readOffers(raw);

  return {
    ...toCard(asFilm(raw), lang),
    backdrop: raw.backdrop_path,
    votes: raw.vote_count,
    overview: local || raw.overview,
    overviewInEnglish: lang !== "en" && !local && raw.overview !== "",
    release: raw.first_air_date ?? "",
    genres: raw.genres.map((g) => TV_GENRES[g.id]?.[lang] ?? g.name),
    creators: raw.created_by.map((c) => c.name).slice(0, 4),
    cast: raw.aggregate_credits.cast.slice(0, 6).map((c) => c.name),
    trailer: readTrailer(raw),
    services,
    offers,
    similar: raw.recommendations.results.slice(0, 10).map((item) => toCard(asFilm(item), lang)),
    seasons: seasons.length > 0 ? seasons : [start],
    first: first ?? { number: start, episodes: [] },
    ended: raw.status === "Ended" || raw.status === "Canceled",
  };
}

async function discoverSeries({ mood, on }: { mood?: Mood; on: string[] }, page: number) {
  "use cache";
  cacheLife("hours");

  const genres = mood && MOOD_GENRES[mood];
  const raw = await tmdb<{ results: RawSeries[]; total_results: number }>("/discover/tv", {
    language: LANGUAGE,
    include_adult: "false",
    watch_region: REGION,
    with_watch_monetization_types: "flatrate|free|ads",
    with_watch_providers: on.join("|") || undefined,
    with_genres: genres?.with,
    without_genres: genres?.without,
    // Dokumenter, miniseri, dan serial berskenario; tanpa berita, gelar wicara, dan acara realitas.
    with_type: "0|2|4",
    "vote_count.gte": 200,
    "vote_average.gte": 7,
    // Urutan "popularity" dipenuhi serial kriminal ratusan episode; jumlah suara lebih dekat ke serial yang dikenal.
    sort_by: "vote_count.desc",
    page,
  });
  return { ids: (raw?.results ?? []).map((item) => item.id), total: raw?.total_results ?? 0 };
}

/** Serial yang minimal satu episode pertamanya muat. Durasi TMDB per serial sering kosong, jadi dihitung dari episodenya. */
export function getTonightSeries(lang: Lang, { set, time, ...filters }: SeriesQuery, skip: Set<number>) {
  return collect(set, skip, (page) => discoverSeries(filters, page), async (id): Promise<Pick | null> => {
    const series = await getSeries(lang, id);
    if (!series) return null;
    const { first, seasons, title, year, poster, backdrop, rating, overview, genres, services } = series;
    const minutes = first.episodes.map((e) => e.minutes);
    // Musim pertama yang pendek bisa habis dalam satu malam.
    if (seasons[1] && sum(minutes) < LONGEST) minutes.push(...((await getSeason(id, seasons[1]))?.episodes ?? []).map((e) => e.minutes));
    const { count, total } = fit(minutes, Number(time));
    if (count === 0) return null;
    const plan = { count, seasons: seasons.length, season: first.number, from: first.episodes[0].n, each: Math.round(total / count), ahead: minutes.slice(0, AHEAD) };
    return { id, title, year, poster, backdrop, rating, overview, genres, services, runtime: total, plan };
  });
}
