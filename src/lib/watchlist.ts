"use client";

import { SKIP_COOKIE, writeIds, writeRated } from "./cookies";
import { dayOf } from "./log";
import { createStore } from "./store";
import { rankFilm, type Taste } from "./sync-items";
import { clock } from "./sync-state";

/** `taste`, `watched`, dan `again` hanya ada pada film yang sudah ditonton. `watched` adalah tanggalnya, kosong bila tidak diketahui; `again` berarti mau ditonton lagi. */
export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean; hidden?: boolean; taste?: Taste; watched?: string; again?: boolean; at?: number };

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

/** Ada di daftar "Mau ditonton". */
export const isWanted = (e: Entry) => !e.hidden && (!e.seen || Boolean(e.again));

const toEntry = ({ id, title, year, poster, runtime }: Omit<Entry, "seen">) => ({ id, title, year, poster, runtime });

/** Menandai ditonton memakai tanggal hari ini. Penilaian dari tontonan sebelumnya tetap. */
export function saveEntry(film: Omit<Entry, "seen">, seen: boolean) {
  const taste = seen ? find(film.id)?.taste : undefined;
  put({ ...toEntry(film), seen, ...(seen && { watched: dayOf(clock()) }), ...(taste && { taste }) });
}
/** Memasukkan ke atau mengeluarkan dari "Mau ditonton". Nilai dan tanggal film yang sudah ditonton tidak tersentuh. */
export function toggleWanted(film: Omit<Entry, "seen">) {
  const entry = find(film.id);
  if (entry?.seen) change(film.id, { again: entry.again ? undefined : true });
  else if (entry && !entry.hidden) remove(film.id);
  else saveEntry(film, false);
}

export const rate = (id: number, taste: Taste | undefined) => change(id, { taste });
export const setWatched = (id: number, watched: string | undefined) => change(id, { watched });

/** Berhenti menyarankan film ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideEntry(film: Omit<Entry, "seen">) {
  const before = find(film.id);
  put({ ...toEntry(film), seen: false, hidden: true });
  return () => (before ? put(before) : removeEntry(film.id));
}
