import "server-only";
import { cacheLife } from "next/cache";
import { AHEAD, fit, LONGEST, sum, type Checked, type Episode, type Place, type Season } from "./episodes";
import { TV_GENRES, type Lang } from "./i18n";
import type { Mood, SeriesQuery } from "./query";
import { asFilm, collect, day, LANGUAGE, REGION, readOffers, readTrailer, tmdb, toCard, toNamed, type Film, type Named, type Pick, type RawExtras, type RawSeries } from "./tmdb";

// Genre serial di TMDB berbeda dari genre film: tidak ada horor atau thriller.
export const MOOD_GENRES: Record<Mood, { with: string; without?: string }> = {
  santai: { with: "35|10751|16", without: "80,9648,10762" },
  seru: { with: "10759" },
  tegang: { with: "9648|80", without: "35,10751" },
  haru: { with: "18", without: "10759,80,9648,10765,35" },
  mikir: { with: "99|9648|10765", without: "35,10751,16" },
};

type RawEpisode = { episode_number: number; name: string; runtime: number | null; air_date: string | null };
type RawSeason = { episodes: RawEpisode[] };
type RawAiring = {
  status: string;
  seasons: { season_number: number; episode_count: number; air_date: string | null }[];
  last_episode_to_air: { season_number: number } | null;
  next_episode_to_air: { air_date: string | null } | null;
};
type RawDetail = RawSeries & RawExtras & RawAiring & {
  created_by: Named[];
  aggregate_credits: { cast: Named[] };
  recommendations: { results: RawSeries[] };
  "season/1"?: RawSeason;
};

export type Series = Omit<Film, "directors" | "runtime"> & {
  creators: Named[];
  /** Nomor musim yang sudah tayang, tanpa episode spesial. */
  seasons: number[];
  first: Season;
  ended: boolean;
  /** Tanggal tayang episode berikutnya, bila sudah diumumkan. */
  upcoming: string | null;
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

/** Nomor musim yang sudah tayang, tanpa episode spesial. Tanggal musim kadang kosong, misalnya One Piece. */
function readSeasons({ seasons, last_episode_to_air: last }: RawAiring) {
  const today = day(0);
  const aired = (s: RawAiring["seasons"][number]) => (s.air_date ? s.air_date <= today : s.season_number <= (last?.season_number ?? 0));
  return seasons.filter((s) => s.season_number > 0 && s.episode_count > 0 && aired(s)).map((s) => s.season_number);
}
const hasEnded = ({ status }: RawAiring) => status === "Ended" || status === "Canceled";

async function getAiring(id: number) {
  "use cache";
  cacheLife("hours");

  const raw = await tmdb<RawAiring>(`/tv/${id}`, { language: LANGUAGE });
  return raw && { seasons: readSeasons(raw), ended: hasEnded(raw) };
}

/** Episode pertama yang sudah tayang mulai dari posisi itu, beserta durasi episode sesudahnya. */
export async function findNext({ id, season, episode }: Place): Promise<Omit<Checked, "id">> {
  const show = await getAiring(id);
  if (!show) return { ended: true, next: null }; // Dihapus dari TMDB.
  let next: Checked["next"] = null;
  for (const number of show.seasons.filter((n) => n >= season)) {
    const episodes = ((await getSeason(id, number))?.episodes ?? []).filter((e) => number > season || e.n >= episode);
    if (episodes.length === 0) continue;
    next ??= { season: number, episode: episodes[0].n, ahead: [] };
    next.ahead.push(...episodes.map((e) => e.minutes));
    if (next.ahead.length >= AHEAD || sum(next.ahead) >= LONGEST) break;
  }
  return { ended: show.ended, next: next && { ...next, ahead: next.ahead.slice(0, AHEAD) } };
}

export async function getSeries(lang: Lang, id: number): Promise<Series | null> {
  "use cache";
  // Sehari, bukan sejam: halaman serial yang tersimpan ditulis ulang mengikuti umur ini.
  // Kabar episode baru tidak ikut melambat, karena memakai getAiring dan getSeason.
  cacheLife("days");

  const raw = await tmdb<RawDetail>(`/tv/${id}`, {
    language: LANGUAGE,
    append_to_response: "season/1,aggregate_credits,videos,recommendations,watch/providers,translations",
    include_video_language: "id,en,null",
  });
  if (!raw) return null;

  const seasons = readSeasons(raw);
  const upcoming = raw.next_episode_to_air?.air_date;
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
    creators: raw.created_by.slice(0, 4).map(toNamed),
    cast: raw.aggregate_credits.cast.slice(0, 6).map(toNamed),
    trailer: readTrailer(raw),
    services,
    offers,
    similar: raw.recommendations.results.slice(0, 10).map((item) => toCard(asFilm(item), lang)),
    seasons: seasons.length > 0 ? seasons : [start],
    first: first ?? { number: start, episodes: [] },
    ended: hasEnded(raw),
    upcoming: upcoming && upcoming > day(0) ? upcoming : null,
  };
}

export const MIN_VOTES = 200;
export const MIN_RATING = 7;

export async function discoverSeries({ mood, on }: { mood?: Mood; on: string[] }, page: number, onlyGenres: number[] = []) {
  "use cache";
  cacheLife("hours");

  const genres = mood && MOOD_GENRES[mood];
  const raw = await tmdb<{ results: RawSeries[]; total_results: number }>("/discover/tv", {
    language: LANGUAGE,
    include_adult: "false",
    watch_region: REGION,
    with_watch_monetization_types: "flatrate|free|ads",
    with_watch_providers: on.join("|") || undefined,
    with_genres: onlyGenres.join(",") || genres?.with,
    without_genres: genres?.without,
    // Dokumenter, miniseri, dan serial berskenario; tanpa berita, gelar wicara, dan acara realitas.
    with_type: "0|2|4",
    "vote_count.gte": MIN_VOTES,
    "vote_average.gte": MIN_RATING,
    // Urutan "popularity" dipenuhi serial kriminal ratusan episode; jumlah suara lebih dekat ke serial yang dikenal.
    sort_by: "vote_count.desc",
    page,
  });
  const series = (raw?.results ?? []).map(({ id, genre_ids }) => ({ id, genres: genre_ids ?? [] }));
  return { series, ids: series.map((item) => item.id), total: raw?.total_results ?? 0 };
}

/** Rencana dari episode pertama, atau null bila tidak ada yang muat. Durasi TMDB per serial sering kosong, jadi dihitung dari episodenya. */
export async function planSeries(lang: Lang, id: number, time: SeriesQuery["time"]): Promise<Pick | null> {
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
}

/** Serial menurut ID, dengan urutan yang sama. Yang sudah dihapus dari TMDB atau tidak muat dilewati. */
export const getSeriesPicks = async (lang: Lang, ids: number[], time: SeriesQuery["time"]) =>
  (await Promise.all(ids.map((id) => planSeries(lang, id, time)))).filter((pick) => pick !== null);

export const getTonightSeries = (lang: Lang, { set, time, ...filters }: SeriesQuery, skip: Set<number>) =>
  collect(set, skip, (page) => discoverSeries(filters, page), (id) => planSeries(lang, id, time));
