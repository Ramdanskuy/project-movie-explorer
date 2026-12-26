"use client";

import { SKIP_COOKIE, writeIds, writeRated } from "./cookies";
import { dayOf } from "./log";
import { createStore } from "./store";
import { rankFilm, type Taste } from "./sync-items";
import { clock } from "./sync-state";

/** `taste` dan `watched` hanya ada pada film yang sudah ditonton. `watched` adalah tanggalnya, kosong bila tidak diketahui. */
export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean; hidden?: boolean; taste?: Taste; watched?: string; at?: number };

const EMPTY: Entry[] = [];
const MAX_SKIP = 400; // Batas ukuran cookie sekitar 4 KB; yang dibuang adalah tanda terlama.

function skip(entries: Entry[]) {
  writeIds(SKIP_COOKIE, entries.filter((e) => e.seen || e.hidden).slice(0, MAX_SKIP).map((e) => e.id));
  writeRated("film", entries.filter((e) => e.seen));
}
export const filmStore = createStore<Entry>("movie-explorer:watchlist", rankFilm, skip);
const { read, find, put, remove, change, useEntries } = filmStore;

/** Menyalin ID film yang ditonton, disembunyikan, dan dinilai ke cookie supaya server bisa memilih film yang tepat. */
export const syncSkipped = () => skip(read());

export const useWatchlist = () => useEntries() ?? EMPTY;
/** Sama, tetapi null selama isinya belum dibaca dari perangkat. */
export const useWatchlistOrNull = useEntries;

export const removeEntry = remove;

const toEntry = ({ id, title, year, poster, runtime }: Omit<Entry, "seen">) => ({ id, title, year, poster, runtime });

export const saveEntry = (film: Omit<Entry, "seen">, seen: boolean) => put({ ...toEntry(film), seen, ...(seen && { watched: dayOf(clock()) }) });

export const rate = (id: number, taste: Taste | undefined) => change(id, { taste });
export const setWatched = (id: number, watched: string | undefined) => change(id, { watched });

/** Berhenti menyarankan film ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideEntry(film: Omit<Entry, "seen">) {
  const before = find(film.id);
  put({ ...toEntry(film), seen: false, hidden: true });
  return () => (before ? put(before) : removeEntry(film.id));
}
