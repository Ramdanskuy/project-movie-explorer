import "server-only";
import { cacheLife } from "next/cache";
import { GENRES, t, type Lang } from "./i18n";
import { SERVICES, type TonightQuery } from "./query";
import { discoverTonight, getFilm, getTonight, LANGUAGE, MIN_MINUTES, MIN_RATING, MIN_VOTES, MOOD_GENRES, SET_SIZE, tmdb, toCard, toPick, type Film, type Named, type Pick, type Raw } from "./tmdb";

/**
 * Selera dibaca dari film yang dinilai suka atau kurang suka. Kandidatnya film dari orang yang sama, dari genre yang disukai,
 * dan rekomendasi TMDB. Hanya sekitar seperlima rekomendasi TMDB ada di layanan Indonesia, jadi semuanya diperiksa lagi.
 */
export type Rated = { liked: number[]; disliked: number[] };

const MAX_RATED = 8;
const MAX_CHECK = 16; // Tiap kandidat berarti satu permintaan detail ke TMDB.
const PER_SET = 5; // Sisanya tetap film populer, supaya pilihannya tidak itu-itu saja.
const LEADS = 3;

type Seen = { id: number; title: string; genres: number[]; directors: number[]; cast: number[]; similar: { id: number; genres: number[] }[] };

/** Ciri satu film yang sudah dinilai. */
async function getSeen(lang: Lang, id: number): Promise<Seen | null> {
  "use cache";
  cacheLife("days");

  type RawSeen = Raw & {
    genres: { id: number }[];
    credits: { cast: Named[]; crew: (Named & { job: string })[] };
    recommendations: { results: Raw[] };
  };
  const raw = await tmdb<RawSeen>(`/movie/${id}`, { language: LANGUAGE, append_to_response: "credits,recommendations" });
  return raw && {
    id,
    title: toCard(raw, lang).title,
    genres: raw.genres.map((genre) => genre.id),
    directors: raw.credits.crew.filter((person) => person.job === "Director").map((person) => person.id),
    cast: raw.credits.cast.slice(0, LEADS).map((person) => person.id),
    similar: raw.recommendations.results
      .filter((film) => film.vote_count >= MIN_VOTES && film.vote_average >= MIN_RATING)
      .map((film) => ({ id: film.id, genres: film.genre_ids ?? [] })),
  };
}

/** Nilai tiap genre dari -1 sampai 1. Satu film saja belum cukup untuk yakin, jadi bobotnya ditahan. */
function weighGenres(liked: Seen[], disliked: Seen[]) {
  const share = (films: Seen[], genre: number) => films.filter((film) => film.genres.includes(genre)).length / (films.length + 1);
  return new Map([...liked, ...disliked].flatMap((film) => film.genres).map((genre) => [genre, share(liked, genre) - share(disliked, genre)]));
}

/** Rekomendasi TMDB tidak bisa disaring, jadi syarat Malam ini diperiksa sendiri. */
function fits(film: Film, { time, mood, on }: TonightQuery, lang: Lang) {
  const has = (list?: string) => (list ?? "").split(/[|,]/).some((id) => film.genres.includes(GENRES[Number(id)]?.[lang]));
  const mine = SERVICES.filter((s) => on.includes(s.id)).map((s) => s.name.toLowerCase());
  return film.runtime !== null && film.runtime >= MIN_MINUTES && (!time || film.runtime <= Number(time))
    && film.votes >= MIN_VOTES && (film.rating ?? 0) >= MIN_RATING
    && (!mood || (has(MOOD_GENRES[mood].with) && !has(MOOD_GENRES[mood].without)))
    && (mine.length > 0 ? film.services.some((name) => mine.some((own) => name.toLowerCase().includes(own))) : film.services.length > 0);
}

/** Pilihan malam ini, dengan film yang paling dekat dengan selera lebih dulu. Tanpa penilaian, sama seperti `getTonight`. */
export async function getTonightFor(lang: Lang, query: TonightQuery, skip: Set<number>, rated: Rated): Promise<{ picks: Pick[]; next: number | null }> {
  const popular = getTonight(lang, query, skip);
  const load = async (ids: number[]) => (await Promise.all(ids.slice(0, MAX_RATED).map((id) => getSeen(lang, id)))).filter((film) => film !== null);
  const personal = Promise.all([load(rated.liked), load(rated.disliked)]).then(([liked, disliked]) => findPersonal(lang, query, skip, liked, disliked));
  // Selera hanya mempertajam urutan; bila gagal dibaca, pilihan biasa tetap tampil.
  const [{ picks, next }, found] = await Promise.all([popular, personal.catch((error) => {
    console.error("Selera:", error instanceof Error ? error.message : error);
    return null;
  })]);
  if (!found) return { picks, next };

  const mine = found.films.slice(query.set * PER_SET, (next ?? query.set + 1) * PER_SET);
  const taken = new Set(found.films.map(({ film }) => film.id));
  const others = (await Promise.all(picks.filter((pick) => !taken.has(pick.id)).map((pick) => getFilm(lang, pick.id)))).filter((film) => film !== null);
  const all = [...mine, ...others.map(found.judge)].sort((a, b) => b.score - a.score);
  return { picks: all.slice(0, SET_SIZE).map(({ film, like }) => ({ ...toPick(film), ...(like && { reason: t(lang).tonight.because(like) }) })), next };
}

async function findPersonal(lang: Lang, query: TonightQuery, skip: Set<number>, liked: Seen[], disliked: Seen[]) {
  if (liked.length + disliked.length === 0) return null;
  const weights = weighGenres(liked, disliked);
  const affinity = (genres: number[]) => (genres.length > 0 ? genres.reduce((sum, genre) => sum + (weights.get(genre) ?? 0), 0) / genres.length : 0);
  const similarTo = (films: Seen[], id: number) => films.filter((film) => film.similar.some((s) => s.id === id));

  /** Seberapa dekat sebuah film dengan selera, dan film kesukaan yang paling menjelaskannya. */
  function judge(film: Film) {
    const genres = Object.keys(GENRES).map(Number).filter((id) => film.genres.includes(GENRES[id][lang]));
    const links = liked.map((seen) => ({
      title: seen.title,
      points: (seen.similar.some((s) => s.id === film.id) ? 2 : 0)
        + (film.directors.some((person) => seen.directors.includes(person.id)) ? 2 : 0)
        + (film.cast.some((person) => seen.cast.includes(person.id)) ? 1 : 0),
    })).filter(({ points }) => points > 0).sort((a, b) => b.points - a.points);
    const score = 4 * affinity(genres) + Math.min(links.reduce((sum, { points }) => sum + points, 0), 5)
      - 2 * Math.min(similarTo(disliked, film.id).length, 1) + ((film.rating ?? 7) - 7) / 2;
    return { film, score, like: links[0]?.title };
  }

  const people = [...new Set(liked.flatMap((film) => [...film.directors, ...film.cast]))];
  const favourites = [...weights].filter(([, weight]) => weight > 0.25).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([genre]) => genre);
  const everySet = { time: query.time, mood: query.mood, on: query.on };
  const [byPeople, byGenre] = await Promise.all([
    people.length > 0 ? discoverTonight(everySet, 1, { people }) : null,
    // Suasana yang dipilih sudah menentukan genrenya.
    favourites.length > 0 && !query.mood ? discoverTonight(everySet, 1, { genres: favourites }) : null,
  ]);

  const known = new Set([...liked, ...disliked].map((film) => film.id));
  const candidates = new Map<number, number>();
  const add = (films: { id: number; genres: number[] }[], bonus: number) => films.forEach(({ id, genres }) => {
    if (!skip.has(id) && !known.has(id)) candidates.set(id, (candidates.get(id) ?? 4 * affinity(genres)) + bonus);
  });
  add(byPeople?.films ?? [], 1);
  add(byGenre?.films ?? [], 0);
  for (const film of liked) add(film.similar, 2);

  const best = [...candidates].sort((a, b) => b[1] - a[1]).slice(0, MAX_CHECK).map(([id]) => id);
  const checked = (await Promise.all(best.map((id) => getFilm(lang, id)))).filter((film) => film !== null && fits(film, query, lang)) as Film[];
  return { judge, films: vary(checked.map(judge).filter(({ score }) => score > 0)) };
}

/** Menyelingi film dari kesukaan yang berbeda, supaya satu judul tidak menguasai seluruh pilihan. */
function vary<T extends { score: number; like?: string }>(films: T[]) {
  const rest = [...films];
  const used = new Map<string | undefined, number>();
  const order: T[] = [];
  while (rest.length > 0) {
    const worth = (film: T) => film.score - 1.5 * (used.get(film.like) ?? 0);
    const best = rest.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    rest.splice(rest.indexOf(best), 1);
    used.set(best.like, (used.get(best.like) ?? 0) + 1);
    order.push(best);
  }
  return order;
}
