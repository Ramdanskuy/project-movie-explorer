"use client";

import { FOLLOWING_COOKIE, SKIP_SERIES_COOKIE, writeIds, writeRated } from "./cookies";
import { addEpisodes, dayOf, monthOf, type MonthLog } from "./log";
import { createStore } from "./store";
import { rankSeries, type Taste } from "./sync-items";
import { clock } from "./sync-state";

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
  taste?: Taste;
  /** Episode yang ditandai sudah ditonton, per bulan. */
  log?: MonthLog[];
  at?: number;
};
type Basic = Pick<Following, "id" | "title" | "year" | "poster">;

const EMPTY: Following[] = [];
const MAX_SKIP = 400;

function sync(entries: Following[]) {
  writeIds(SKIP_SERIES_COOKIE, entries.slice(0, MAX_SKIP).map((e) => e.id));
  writeIds(FOLLOWING_COOKIE, entries.filter((e) => !e.hidden && !e.done).map((e) => e.id).slice(0, 3));
  writeRated("series", entries);
}
export const seriesStore = createStore<Following>("movie-explorer:series", rankSeries, sync);
const { read, find, put, remove, change, patch, useEntries } = seriesStore;

export const syncSeries = () => sync(read());

export const useFollowing = () => useEntries() ?? EMPTY;
/** Sama, tetapi null selama isinya belum dibaca dari perangkat. */
export const useFollowingOrNull = useEntries;

const basic = ({ id, title, year, poster }: Basic): Basic => ({ id, title, year, poster });

export const unfollow = remove;
export const findFollowing = find;
/** Mengembalikan keadaan sebelumnya. Penilaian yang dibuat sesudahnya tidak ikut dibatalkan. */
export const restore = (id: number, before: Following | undefined) => (before ? put({ ...before, taste: find(id)?.taste ?? before.taste }) : unfollow(id));

/** Memindahkan posisi menonton. Penilaian dan catatannya tetap; `watched` adalah episode yang baru ditonton. */
export function follow(series: Basic, at: Pick<Following, "season" | "episode" | "ahead" | "done">, watched?: { episodes: number; minutes: number }) {
  const { taste, log: before } = find(series.id) ?? {};
  const log = watched ? addEpisodes(before, monthOf(dayOf(clock())), watched.episodes, watched.minutes) : before;
  put({ ...basic(series), ...at, ...(taste && { taste }), ...(log && { log }) });
}
/** Menghapus satu bulan dari catatan tontonan. Posisi menontonnya tetap. */
export const forgetMonth = (id: number, month: string) => change(id, { log: find(id)?.log?.filter(([m]) => m !== month) });

export const rateSeries = (id: number, taste: Taste | undefined) => change(id, { taste });
/** Penilaian baru ditawarkan setelah ada episode yang ditonton. */
export const hasStarted = (e: Following) => !e.hidden && Boolean(e.done || e.season > 1 || e.episode > 1);

/** Memperbarui durasi episode berikutnya tanpa mengubah urutan daftar. */
export const refresh = patch;

/** Berhenti menyarankan serial ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideSeries(series: Basic) {
  const before = find(series.id);
  put({ ...basic(series), season: 1, episode: 1, ahead: [], hidden: true });
  return () => restore(series.id, before);
}
