import { isLang } from "@/lib/i18n";
import { MAX_GENRE_TITLES } from "@/lib/query";
import { getSeries } from "@/lib/series";
import { bad, json, readJson } from "@/lib/sync-http";
import { getFilm } from "@/lib/tmdb";

const PARALLEL = 8;
const isIds = (list: unknown): list is number[] =>
  Array.isArray(list) && list.length <= MAX_GENRE_TITLES && list.every((id) => Number.isInteger(id) && id > 0 && id < 1e9);

/** Genre yang muncul di paling sedikit dua judul, paling banyak tiga. ID-nya dikirim lewat isi permintaan supaya tidak tercatat di log. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body || !isLang(body.lang) || !isIds(body.film) || !isIds(body.series)) return bad(400);
  const { lang, film, series } = body;

  const loads = [...film.map((id) => () => getFilm(lang, id)), ...series.map((id) => () => getSeries(lang, id))];
  const counts = new Map<string, number>();
  for (let i = 0; i < loads.length; i += PARALLEL)
    // Judul yang gagal dimuat cukup dilewati.
    for (const title of await Promise.allSettled(loads.slice(i, i + PARALLEL).map((load) => load())))
      if (title.status === "fulfilled") for (const genre of title.value?.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return json([...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([genre]) => genre));
}
