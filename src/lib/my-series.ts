"use client";

import { FOLLOWING_COOKIE, SKIP_SERIES_COOKIE, writeIds } from "./cookies";
import { createStore } from "./store";

/**
 * Serial yang diikuti di perangkat ini. `season` dan `episode` menunjuk episode berikutnya yang akan ditonton,
 * dan `ahead` berisi durasi beberapa episode mulai dari situ supaya daftar bisa menghitung tanpa memuat musimnya.
 */
export type Following = {
  id: number;
  title: string;
  year: string;
  poster: string | null;
  season: number;
  episode: number;
  ahead: (number | null)[];
  done?: boolean;
  hidden?: boolean;
};
type Basic = Pick<Following, "id" | "title" | "year" | "poster">;

const EMPTY: Following[] = [];
const MAX_SKIP = 400;

function sync(entries: Following[]) {
  writeIds(SKIP_SERIES_COOKIE, entries.slice(0, MAX_SKIP).map((e) => e.id));
  writeIds(FOLLOWING_COOKIE, entries.filter((e) => !e.hidden && !e.done).map((e) => e.id).slice(0, 3));
}
const { read, write, useEntries } = createStore<Following>("movie-explorer:series", sync);

export const syncSeries = () => sync(read());

export const useFollowing = () => useEntries() ?? EMPTY;
/** Sama, tetapi null selama isinya belum dibaca dari perangkat. */
export const useFollowingOrNull = useEntries;

const basic = ({ id, title, year, poster }: Basic): Basic => ({ id, title, year, poster });
const put = (entry: Following) => write([entry, ...read().filter((e) => e.id !== entry.id)]);

export const unfollow = (id: number) => write(read().filter((e) => e.id !== id));
export const findFollowing = (id: number) => read().find((e) => e.id === id);
export const restore = (id: number, before: Following | undefined) => (before ? put(before) : unfollow(id));

export const follow = (series: Basic, at: Pick<Following, "season" | "episode" | "ahead" | "done">) => put({ ...basic(series), ...at });

/** Memperbarui durasi episode berikutnya tanpa mengubah urutan daftar. */
export const refresh = (id: number, at: Pick<Following, "season" | "episode" | "ahead" | "done">) =>
  write(read().map((e) => (e.id === id ? { ...e, ...at } : e)));

/** Berhenti menyarankan serial ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideSeries(series: Basic) {
  const before = findFollowing(series.id);
  put({ ...basic(series), season: 1, episode: 1, ahead: [], hidden: true });
  return () => restore(series.id, before);
}
