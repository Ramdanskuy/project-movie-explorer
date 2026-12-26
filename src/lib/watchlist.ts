"use client";

import { DISLIKED_COOKIE, LIKED_COOKIE, SKIP_COOKIE, writeIds } from "./cookies";
import { createStore } from "./store";
import { rankFilm, type Taste } from "./sync-items";

/** `taste` hanya ada pada film yang sudah ditonton. */
export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean; hidden?: boolean; taste?: Taste; at?: number };

const EMPTY: Entry[] = [];
const MAX_SKIP = 400; // Batas ukuran cookie sekitar 4 KB; yang dibuang adalah tanda terlama.

const MAX_RATED = 8; // Selera terbaru sudah cukup, dan setiap film menambah satu permintaan ke TMDB.

function skip(entries: Entry[]) {
  writeIds(SKIP_COOKIE, entries.filter((e) => e.seen || e.hidden).slice(0, MAX_SKIP).map((e) => e.id));
  const latest = [...entries].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  for (const [cookie, taste] of [[LIKED_COOKIE, "suka"], [DISLIKED_COOKIE, "kurang"]] as const)
    writeIds(cookie, latest.filter((e) => e.seen && e.taste === taste).slice(0, MAX_RATED).map((e) => e.id));
}
export const filmStore = createStore<Entry>("movie-explorer:watchlist", rankFilm, skip);
const { read, find, put, remove, change, useEntries } = filmStore;

/** Menyalin ID film yang ditonton, disembunyikan, dan dinilai ke cookie supaya server bisa memilih film yang tepat. */
export const syncSkipped = () => skip(read());

export const useWatchlist = () => useEntries() ?? EMPTY;

export const removeEntry = remove;

const toEntry = ({ id, title, year, poster, runtime }: Omit<Entry, "seen">) => ({ id, title, year, poster, runtime });

export const saveEntry = (film: Omit<Entry, "seen">, seen: boolean) => put({ ...toEntry(film), seen });

export const rate = (id: number, taste: Taste | undefined) => change(id, { taste });

/** Berhenti menyarankan film ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideEntry(film: Omit<Entry, "seen">) {
  const before = find(film.id);
  put({ ...toEntry(film), seen: false, hidden: true });
  return () => (before ? put(before) : removeEntry(film.id));
}
