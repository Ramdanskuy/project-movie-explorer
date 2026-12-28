import "server-only";
import { cacheLife } from "next/cache";
import { MAX_RATED, parseIds, RATED_COOKIES } from "./cookies";
import { GENRES, t, TV_GENRES, type Lang } from "./i18n";
import { SERVICES, type Kind, type SeriesQuery, type TonightQuery } from "./query";
import * as tv from "./series";
import * as film from "./tmdb";
import { LANGUAGE, SET_SIZE, tmdb, toPick, type Named, type Pick, type Raw, type RawSeries } from "./tmdb";

/**
 * Selera dibaca dari judul yang dinilai suka atau kurang suka. Kandidatnya dari orang yang sama, genre yang disukai, dan rekomendasi TMDB.
 * Rekomendasi itu tidak bisa disaring, dan di layanan Indonesia hanya ada sekitar seperlima film dan separuh serialnya, jadi semuanya diperiksa lagi.
 */
export type Rated = { liked: number[]; disliked: number[] };

const MAX_CHECK = 16; // Tiap kandidat berarti satu permintaan detail ke TMDB.
const PER_SET = 5; // Sisanya tetap judul populer, supaya pilihannya tidak itu-itu saja.
const LEADS = 3;
const NOT_A_STORY = [10763, 10764, 10767]; // Berita, acara realitas, dan gelar wicara.

type Brief = { id: number; genres: number[] };
/** Ciri satu judul yang sudah dinilai. `makers` adalah sutradara film atau pembuat serial. */
type Seen = Brief & { title: string; makers: number[]; cast: number[]; similar: Brief[] };
/** Ciri satu calon. Nama genrenya sudah diterjemahkan. */
type Subject = { id: number; genres: string[]; makers: Named[]; cast: Named[]; rating: number | null };
/** Calon yang ditemukan, dengan nilai tambah dari tiap sumber yang memuatnya. */
type Candidates = Map<number, { genres: number[]; bonus: number }>;
type Picks = { picks: Pick[]; next: number | null };

export function readRated(jar: { get(name: string): { value: string } | undefined }, kind: Kind): Rated {
  const [liked, disliked] = RATED_COOKIES[kind].map((name) => parseIds(jar.get(name)?.value).map(Number).filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_RATED));
  return { liked, disliked };
}

async function getSeenFilm(lang: Lang, id: number): Promise<Seen | null> {
  "use cache";
  cacheLife("days");

  type RawSeen = Raw & { genres: { id: number }[]; credits: { cast: Named[]; crew: (Named & { job: string })[] }; recommendations: { results: Raw[] } };
  const raw = await tmdb<RawSeen>(`/movie/${id}`, { language: LANGUAGE, append_to_response: "credits,recommendations" });
  return raw && {
    id,
    title: film.toCard(raw, lang).title,
    genres: raw.genres.map((genre) => genre.id),
    makers: raw.credits.crew.filter((person) => person.job === "Director").map((person) => person.id),
    cast: raw.credits.cast.slice(0, LEADS).map((person) => person.id),
    similar: brief(raw.recommendations.results, film.MIN_VOTES, film.MIN_RATING),
  };
}

async function getSeenSeries(lang: Lang, id: number): Promise<Seen | null> {
  "use cache";
  cacheLife("days");

  type RawSeen = RawSeries & { genres: { id: number }[]; created_by: Named[]; aggregate_credits: { cast: Named[] }; recommendations: { results: RawSeries[] } };
  const raw = await tmdb<RawSeen>(`/tv/${id}`, { language: LANGUAGE, append_to_response: "aggregate_credits,recommendations" });
  return raw && {
    id,
    title: film.toCard(film.asFilm(raw), lang).title,
    genres: raw.genres.map((genre) => genre.id),
    makers: raw.created_by.map((person) => person.id),
    cast: raw.aggregate_credits.cast.slice(0, LEADS).map((person) => person.id),
    similar: brief(raw.recommendations.results, tv.MIN_VOTES, tv.MIN_RATING).filter(({ genres }) => !genres.some((genre) => NOT_A_STORY.includes(genre))),
  };
}

const brief = (list: Omit<Raw, "title" | "original_title" | "release_date">[], votes: number, rating: number): Brief[] =>
  list.filter((item) => item.vote_count >= votes && item.vote_average >= rating).map((item) => ({ id: item.id, genres: item.genre_ids ?? [] }));

/** Judul yang sudah dihapus dari TMDB dilewati. */
const loadSeen = async (ids: number[], load: (id: number) => Promise<Seen | null>) => (await Promise.all(ids.map(load))).filter((seen) => seen !== null);

/** Judul film yang dinilai, untuk diceritakan ke asisten. */
export async function getRatedTitles(lang: Lang, { liked, disliked }: Rated) {
  const titles = async (ids: number[]) => (await loadSeen(ids, (id) => getSeenFilm(lang, id))).map((seen) => seen.title);
  const [likes, dislikes] = await Promise.all([titles(liked), titles(disliked)]);
  return { liked: likes, disliked: dislikes };
}

type Names = Record<number, Record<Lang, string>>;

/** Syarat yang tidak bisa disaring TMDB pada rekomendasi: layanan dan suasana. */
function suits({ genres, services }: { genres: string[]; services: string[] }, on: string[], mood: { with: string; without?: string } | undefined, names: Names, lang: Lang) {
  const has = (list?: string) => (list ?? "").split(/[|,]/).some((id) => genres.includes(names[Number(id)]?.[lang]));
  const mine = SERVICES.filter((s) => on.includes(s.id)).map((s) => s.name.toLowerCase());
  return (!mood || (has(mood.with) && !has(mood.without)))
    && (mine.length > 0 ? services.some((name) => mine.some((own) => name.toLowerCase().includes(own))) : services.length > 0);
}

/** Cara membaca satu jenis tontonan: film atau serial. */
export type Source = {
  names: Names;
  seen: (id: number) => Promise<Seen | null>;
  /** Calon yang sudah disaring TMDB, beserta nilai tambahnya. */
  discover: (people: number[], genres: number[]) => Promise<{ list: Brief[]; bonus: number }[]>;
  /** Calon yang benar-benar memenuhi pilihan pengguna. */
  check: (id: number) => Promise<Pick | null>;
  describe: (id: number) => Promise<Subject | null>;
};

/** Pilihan malam ini, dengan film yang paling dekat dengan selera lebih dulu. Tanpa penilaian, sama seperti `getTonight`. */
export function getTonightFor(lang: Lang, query: TonightQuery, skip: Set<number>, rated: Rated): Promise<Picks> {
  return personalize(lang, query.set, skip, rated, film.getTonight(lang, query, skip), filmSource(lang, query));
}

export function filmSource(lang: Lang, { time, mood, on }: Omit<TonightQuery, "set">): Source {
  const filters = { time, mood, on };
  return {
    names: GENRES,
    seen: (id) => getSeenFilm(lang, id),
    discover: (people, genres) => Promise.all([
      ...(people.length > 0 ? [film.discoverTonight(filters, 1, { people }).then(({ films }) => ({ list: films, bonus: 1 }))] : []),
      // Suasana yang dipilih sudah menentukan genrenya.
      ...(genres.length > 0 && !mood ? [film.discoverTonight(filters, 1, { genres }).then(({ films }) => ({ list: films, bonus: 0 }))] : []),
    ]),
    async check(id) {
      const item = await film.getFilm(lang, id);
      const good = item && item.votes >= film.MIN_VOTES && (item.rating ?? 0) >= film.MIN_RATING
        && item.runtime !== null && item.runtime >= film.MIN_MINUTES && (!time || item.runtime <= Number(time))
        && suits(item, on, mood && film.MOOD_GENRES[mood], GENRES, lang);
      return good ? toPick(item) : null;
    },
    async describe(id) {
      const item = await film.getFilm(lang, id);
      return item && { ...item, makers: item.directors };
    },
  };
}

/**
 * Judul yang cocok untuk semua peserta nonton bareng, beserta judul kesukaan yang menjelaskannya.
 * Nilai peserta yang paling tidak cocok dihitung lebih berat, supaya judul yang dihindari satu orang tidak naik karena kesukaan yang lain.
 */
export async function getTogetherFor(lang: Lang, source: Source, skip: Set<number>, group: Rated[], count: number): Promise<{ id: number; because: number[] }[]> {
  const people = (await Promise.all(group.map(async ({ liked, disliked }) => {
    const [likes, dislikes] = await Promise.all([loadSeen(liked, source.seen), loadSeen(disliked, source.seen)]);
    if (likes.length + dislikes.length === 0) return [];
    const profile = readTaste(lang, likes, dislikes, source);
    return [{ ...profile, found: await profile.find(skip) }];
  }))).flat();
  if (people.length < 2) return [];

  const blend = (scores: number[]) => (Math.min(...scores) + scores.reduce((a, b) => a + b, 0) / scores.length) / 2;
  const all: Candidates = new Map(people.flatMap(({ found }) => [...found]));
  const best = [...all]
    .map(([id, { genres }]) => ({ id, score: blend(people.map(({ affinity, found }) => 4 * affinity(genres) + (found.get(id)?.bonus ?? 0))) }))
    .sort((a, b) => b.score - a.score).slice(0, MAX_CHECK);
  const checked = (await Promise.all(best.map(({ id }) => source.check(id)))).filter((pick) => pick !== null);
  const judged = await Promise.all(checked.map(async (pick) => {
    const views = await Promise.all(people.map(({ judge }) => judge(pick)));
    const because = [...new Set(views.flatMap(({ like }) => (like ? [like.id] : [])))].slice(0, 2);
    return { id: pick.id, because, score: blend(views.map(({ score }) => score)), like: because.join() };
  }));
  return vary(judged.filter(({ score }) => score > 0)).slice(0, count).map(({ id, because }) => ({ id, because }));
}

/** Sama seperti `getTonightFor`, untuk serial. */
export function getSeriesFor(lang: Lang, query: SeriesQuery, skip: Set<number>, rated: Rated): Promise<Picks> {
  return personalize(lang, query.set, skip, rated, tv.getTonightSeries(lang, query, skip), seriesSource(lang, query));
}

/** TMDB tidak bisa mencari serial menurut orang, jadi pembuat dan pemerannya hanya menambah nilai. */
export function seriesSource(lang: Lang, { time, mood, on }: Omit<SeriesQuery, "set">): Source {
  return {
    names: TV_GENRES,
    seen: (id) => getSeenSeries(lang, id),
    discover: async (_, genres) => (genres.length > 0 && !mood ? [{ list: (await tv.discoverSeries({ on }, 1, genres)).series, bonus: 0 }] : []),
    async check(id) {
      const item = await tv.getSeries(lang, id);
      const good = item && item.votes >= tv.MIN_VOTES && (item.rating ?? 0) >= tv.MIN_RATING && suits(item, on, mood && tv.MOOD_GENRES[mood], TV_GENRES, lang);
      return good ? tv.planSeries(lang, id, time) : null;
    },
    async describe(id) {
      const item = await tv.getSeries(lang, id);
      return item && { ...item, makers: item.creators };
    },
  };
}

async function personalize(lang: Lang, set: number, skip: Set<number>, rated: Rated, popular: Promise<Picks>, source: Source): Promise<Picks> {
  if (rated.liked.length + rated.disliked.length === 0) return popular;
  const personal = Promise.all([loadSeen(rated.liked, source.seen), loadSeen(rated.disliked, source.seen)])
    .then(([liked, disliked]) => (liked.length + disliked.length > 0 ? findPersonal(lang, skip, liked, disliked, source) : null))
    // Selera hanya mempertajam urutan; bila gagal dibaca, pilihan biasa tetap tampil.
    .catch((error) => {
      console.error("Selera:", error instanceof Error ? error.message : error);
      return null;
    });
  const [{ picks, next }, found] = await Promise.all([popular, personal]);
  if (!found) return { picks, next };

  const mine = found.list.slice(set * PER_SET, (next ?? set + 1) * PER_SET);
  const taken = new Set(found.list.map(({ pick }) => pick.id));
  const others = await Promise.all(picks.filter((pick) => !taken.has(pick.id)).map(found.judge));
  const best = [...mine, ...others].sort((a, b) => b.score - a.score).slice(0, SET_SIZE);
  return { picks: best.map(({ pick, like }) => (like ? { ...pick, reason: t(lang).tonight.because(like.title) } : pick)), next };
}

/** Nilai tiap genre dari -1 sampai 1. Satu judul saja belum cukup untuk yakin, jadi bobotnya ditahan. */
function weighGenres(liked: Seen[], disliked: Seen[]) {
  const share = (list: Seen[], genre: number) => list.filter((seen) => seen.genres.includes(genre)).length / (list.length + 1);
  return new Map([...liked, ...disliked].flatMap((seen) => seen.genres).map((genre) => [genre, share(liked, genre) - share(disliked, genre)]));
}

/** Selera satu orang: cara menilai sebuah judul, dan cara mencari calonnya. */
function readTaste(lang: Lang, liked: Seen[], disliked: Seen[], source: Source) {
  const weights = weighGenres(liked, disliked);
  const affinity = (genres: number[]) => (genres.length > 0 ? genres.reduce((total, genre) => total + (weights.get(genre) ?? 0), 0) / genres.length : 0);
  const genreIds = Object.keys(source.names).map(Number);

  /** Seberapa dekat sebuah calon dengan selera, dan judul kesukaan yang paling menjelaskannya. */
  async function judge(pick: Pick) {
    const subject = await source.describe(pick.id);
    if (!subject) return { pick, score: 0, like: undefined };
    const links = liked.map((seen) => ({
      seen,
      points: (seen.similar.some(({ id }) => id === pick.id) ? 2 : 0)
        + (subject.makers.some((person) => seen.makers.includes(person.id)) ? 2 : 0)
        + (subject.cast.some((person) => seen.cast.includes(person.id)) ? 1 : 0),
    })).filter(({ points }) => points > 0).sort((a, b) => b.points - a.points);
    const score = 4 * affinity(genreIds.filter((id) => subject.genres.includes(source.names[id][lang])))
      + Math.min(links.reduce((total, { points }) => total + points, 0), 5)
      - (disliked.some((seen) => seen.similar.some(({ id }) => id === pick.id)) ? 2 : 0) + ((subject.rating ?? 7) - 7) / 2;
    return { pick, score, like: links[0]?.seen as Seen | undefined };
  }

  async function find(skip: Set<number>) {
    const people = [...new Set(liked.flatMap((seen) => [...seen.makers, ...seen.cast]))];
    const favourites = [...weights].filter(([, weight]) => weight > 0.25).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([genre]) => genre);
    const known = new Set([...liked, ...disliked].map((seen) => seen.id));
    const candidates: Candidates = new Map();
    for (const { list, bonus } of [...await source.discover(people, favourites), ...liked.map((seen) => ({ list: seen.similar, bonus: 2 }))])
      for (const { id, genres } of list) if (!skip.has(id) && !known.has(id)) candidates.set(id, { genres, bonus: (candidates.get(id)?.bonus ?? 0) + bonus });
    return candidates;
  }

  return { affinity, judge, find };
}

async function findPersonal(lang: Lang, skip: Set<number>, liked: Seen[], disliked: Seen[], source: Source) {
  const { affinity, judge, find } = readTaste(lang, liked, disliked, source);
  const worth = ({ genres, bonus }: { genres: number[]; bonus: number }) => 4 * affinity(genres) + bonus;
  const best = [...await find(skip)].sort((a, b) => worth(b[1]) - worth(a[1])).slice(0, MAX_CHECK).map(([id]) => id);
  const checked = (await Promise.all(best.map(source.check))).filter((pick) => pick !== null);
  return { judge, list: vary((await Promise.all(checked.map(judge))).filter(({ score }) => score > 0)) };
}

/** Menyelingi judul dari kesukaan yang berbeda, supaya satu kesukaan tidak menguasai seluruh pilihan. */
function vary<T extends { score: number; like?: unknown }>(list: T[]) {
  const rest = [...list];
  const used = new Map<unknown, number>();
  const order: T[] = [];
  while (rest.length > 0) {
    const worth = (item: T) => item.score - 1.5 * (used.get(item.like) ?? 0);
    const best = rest.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    rest.splice(rest.indexOf(best), 1);
    used.set(best.like, (used.get(best.like) ?? 0) + 1);
    order.push(best);
  }
  return order;
}
