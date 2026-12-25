"use client";

import { SKIP_COOKIE, writeIds } from "./cookies";
import { createStore } from "./store";
import { rankFilm } from "./sync-items";

export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean; hidden?: boolean; at?: number };

const EMPTY: Entry[] = [];
const MAX_SKIP = 400; // Batas ukuran cookie sekitar 4 KB; yang dibuang adalah tanda terlama.

const skip = (entries: Entry[]) => writeIds(SKIP_COOKIE, entries.filter((e) => e.seen || e.hidden).slice(0, MAX_SKIP).map((e) => e.id));
export const filmStore = createStore<Entry>("movie-explorer:watchlist", rankFilm, skip);
const { read, find, put, remove, useEntries } = filmStore;

/** Menyalin ID film yang sudah ditonton atau disembunyikan ke cookie supaya server bisa melewatinya. */
export const syncSkipped = () => skip(read());

export const useWatchlist = () => useEntries() ?? EMPTY;

export const removeEntry = remove;

const toEntry = ({ id, title, year, poster, runtime }: Omit<Entry, "seen">) => ({ id, title, year, poster, runtime });

export const saveEntry = (film: Omit<Entry, "seen">, seen: boolean) => put({ ...toEntry(film), seen });

/** Berhenti menyarankan film ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideEntry(film: Omit<Entry, "seen">) {
  const before = find(film.id);
  put({ ...toEntry(film), seen: false, hidden: true });
  return () => (before ? put(before) : removeEntry(film.id));
}
