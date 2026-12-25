"use client";

import { FOLLOWING_COOKIE, SKIP_SERIES_COOKIE, writeIds } from "./cookies";
import { createStore } from "./store";
import { rankSeries } from "./sync-items";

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
  /** Ada episode baru setelah semuanya ditonton. Hilang begitu posisinya diubah. */
  news?: "baru" | "dilihat";
  at?: number;
};
type Basic = Pick<Following, "id" | "title" | "year" | "poster">;

const EMPTY: Following[] = [];
const MAX_SKIP = 400;

function sync(entries: Following[]) {
  writeIds(SKIP_SERIES_COOKIE, entries.slice(0, MAX_SKIP).map((e) => e.id));
  writeIds(FOLLOWING_COOKIE, entries.filter((e) => !e.hidden && !e.done).map((e) => e.id).slice(0, 3));
}
export const seriesStore = createStore<Following>("movie-explorer:series", rankSeries, sync);
const { read, find, put, remove, patch, useEntries } = seriesStore;

export const syncSeries = () => sync(read());

export const useFollowing = () => useEntries() ?? EMPTY;
/** Sama, tetapi null selama isinya belum dibaca dari perangkat. */
export const useFollowingOrNull = useEntries;

const basic = ({ id, title, year, poster }: Basic): Basic => ({ id, title, year, poster });

export const unfollow = remove;
export const findFollowing = find;
export const restore = (id: number, before: Following | undefined) => (before ? put(before) : unfollow(id));

export const follow = (series: Basic, at: Pick<Following, "season" | "episode" | "ahead" | "done">) => put({ ...basic(series), ...at });

/** Memperbarui durasi episode berikutnya tanpa mengubah urutan daftar. */
export const refresh = patch;

/** Berhenti menyarankan serial ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideSeries(series: Basic) {
  const before = find(series.id);
  put({ ...basic(series), season: 1, episode: 1, ahead: [], hidden: true });
  return () => restore(series.id, before);
}
