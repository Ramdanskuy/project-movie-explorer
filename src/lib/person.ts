import "server-only";
import { cacheLife } from "next/cache";
import type { Lang } from "./i18n";
import type { Kind } from "./query";
import { asFilm, LANGUAGE, REGION, tmdb, toCard, type FilmCard, type Raw, type RawSeries } from "./tmdb";

/** Bidang karya yang punya bagian sendiri. `other` dipakai untuk bidang utama lain, misalnya musik. */
export const FIELDS = ["directing", "acting", "writing", "producing", "other"] as const;
export type Field = (typeof FIELDS)[number];
export type Work = FilmCard & { kind: Kind; date: string; role?: string };
export type PersonCard = { id: number; name: string; photo: string | null; department: string };
export type Person = PersonCard & {
  born: string;
  died: string;
  /** Umur sekarang; null bila sudah meninggal atau tanggal lahirnya tidak ada. */
  age: number | null;
  place: string;
  bio: string;
  bioInEnglish: boolean;
  backdrop: string | null;
  /** Bidang utamanya lebih dulu; karyanya urut dari yang paling dikenal. */
  works: { field: Field; list: Work[] }[];
  /** ID film yang bisa ditonton di Indonesia, dari yang paling dikenal. */
  watchable: number[];
};

type Credit = { character?: string; job?: string; department?: string; order?: number; episode_count?: number; genre_ids: number[] };
type RawCredit = Credit & ((Raw & { media_type: "movie" }) | (RawSeries & { media_type: "tv" }));
type RawPerson = {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department: string | null;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  combined_credits: { cast: RawCredit[]; crew: RawCredit[] };
  translations: { translations: { iso_639_1: string; data: { biography: string } }[] };
};

const JOBS: Record<string, Field> = {
  Director: "directing", Creator: "directing", "Co-Director": "directing",
  Writer: "writing", Screenplay: "writing", Story: "writing", Teleplay: "writing", "Original Story": "writing", Novel: "writing", Characters: "writing",
  Producer: "producing", "Executive Producer": "producing", "Co-Producer": "producing",
};
const MAIN_FIELD: Record<string, Field> = { Directing: "directing", Acting: "acting", Writing: "writing", Production: "producing" };
const TALK_GENRES = [10763, 10764, 10767]; // Berita, acara realitas, dan gelar wicara.
const NOT_A_ROLE = /\b(self|himself|herself|themselves)\b|archive footage/i;
const MAIN_ROLE = 0.3;

function readAge(born: string) {
  const birth = new Date(born);
  const now = new Date();
  const passed = now.getUTCMonth() * 100 + now.getUTCDate() >= birth.getUTCMonth() * 100 + birth.getUTCDate();
  return now.getUTCFullYear() - birth.getUTCFullYear() - (passed ? 0 : 1);
}

/** Seberapa besar bagian orang ini, supaya bintang tamu satu episode tidak mengalahkan peran utama. */
function weight({ media_type, order = 0, episode_count = 1, job, character = "" }: RawCredit) {
  if (job === "Creator") return 1;
  if (media_type === "tv") return Math.min(episode_count / 10, 1);
  if (job) return 1;
  return /uncredited/i.test(character) || order >= 20 ? 0.1 : order >= 10 ? MAIN_ROLE : 1;
}

/** Karya di satu bidang tanpa pengulangan, dari yang paling dikenal. */
function rank(credits: RawCredit[], lang: Lang) {
  const best = new Map<string, { raw: RawCredit; share: number }>();
  for (const raw of credits) {
    const key = raw.media_type + raw.id;
    const share = weight(raw);
    if (share > (best.get(key)?.share ?? 0)) best.set(key, { raw, share });
  }
  return [...best.values()]
    .sort((a, b) => b.raw.vote_count * b.share - a.raw.vote_count * a.share)
    .map(({ raw, share }) => {
      const film = raw.media_type === "tv" ? asFilm(raw) : raw;
      const kind: Kind = raw.media_type === "tv" ? "series" : "film";
      const role = raw.character?.split(" / ")[0].replace(/\s*\((voice|uncredited)\)/gi, "").trim();
      const work: Work = { ...toCard(film, lang), kind, date: film.release_date ?? "", ...(role && { role }) };
      return { work, main: share >= MAIN_ROLE, backdrop: raw.backdrop_path };
    });
}

export async function getPerson(lang: Lang, id: number): Promise<Person | null> {
  "use cache";
  cacheLife("days");

  const [raw, streaming] = await Promise.all([
    tmdb<RawPerson>(`/person/${id}`, { language: LANGUAGE, append_to_response: "combined_credits,translations" }),
    tmdb<{ results: Raw[] }>("/discover/movie", {
      language: LANGUAGE,
      include_adult: "false",
      with_people: id,
      watch_region: REGION,
      with_watch_monetization_types: "flatrate|free|ads",
      "with_runtime.gte": 40,
      sort_by: "vote_count.desc",
    }),
  ]);
  if (!raw) return null;

  const department = raw.known_for_department ?? "";
  const main = MAIN_FIELD[department] ?? "other";
  const { cast, crew } = raw.combined_credits;
  const kept = (c: RawCredit) => !c.adult && !(c.media_type === "tv" && c.genre_ids.some((g) => TALK_GENRES.includes(g)));
  const groups: Record<Field, RawCredit[]> = {
    acting: cast.filter((c) => kept(c) && !NOT_A_ROLE.test(c.character ?? "")),
    directing: [], writing: [], producing: [], other: [],
  };
  for (const credit of crew.filter(kept)) {
    const field = JOBS[credit.job ?? ""] ?? (main === "other" && credit.department === department ? "other" : undefined);
    if (field) groups[field].push(credit);
  }

  // Sutradara sering sekaligus penulis dan produser; satu judul cukup muncul di bidang yang paling utama.
  const claimed = new Set<string>();
  const ranked = [...FIELDS].sort((a, b) => Number(b === main) - Number(a === main)).map((field) => {
    const list = rank(groups[field], lang).filter(({ work }) => field === "acting" || !claimed.has(work.kind + work.id));
    if (field !== "acting") for (const { work } of list) claimed.add(work.kind + work.id);
    return { field, list };
  }).filter(({ list }) => list.length > 0);

  // Yang hanya diproduserinya jarang dianggap "film dia", kecuali itu memang bidang utamanya.
  const mainFilms = new Set(ranked.filter(({ field }) => field !== "producing" || field === main).flatMap(({ list }) => list.filter((w) => w.main && w.work.kind === "film").map((w) => w.work.id)));
  const local = raw.translations.translations.find((tr) => tr.iso_639_1 === lang)?.data.biography;

  return {
    id: raw.id,
    name: raw.name,
    photo: raw.profile_path,
    department,
    born: raw.birthday ?? "",
    died: raw.deathday ?? "",
    age: raw.birthday && !raw.deathday ? readAge(raw.birthday) : null,
    place: raw.place_of_birth ?? "",
    bio: local || raw.biography,
    bioInEnglish: lang !== "en" && !local && raw.biography !== "",
    backdrop: ranked[0]?.list.find((w) => w.backdrop)?.backdrop ?? null,
    works: ranked.map(({ field, list }) => ({ field, list: list.map((w) => w.work) })),
    watchable: (streaming?.results ?? []).map((film) => film.id).filter((film) => mainFilms.has(film)),
  };
}

/** Orang film yang dikenal. TMDB juga memuat ribuan nama tanpa foto dan karya, yang hanya mengganggu pencarian. */
export async function searchPeople(q: string): Promise<PersonCard[]> {
  "use cache";
  cacheLife("hours");

  type Found = Pick<RawPerson, "id" | "name" | "profile_path" | "known_for_department"> & { popularity: number; known_for: unknown[] };
  const raw = await tmdb<{ results: Found[] }>("/search/person", { language: LANGUAGE, include_adult: "false", query: q });
  return (raw?.results ?? [])
    .filter((p) => p.profile_path && p.known_for.length > 0 && p.popularity >= 0.5)
    .slice(0, 4)
    .map((p) => ({ id: p.id, name: p.name, photo: p.profile_path, department: p.known_for_department ?? "" }));
}
