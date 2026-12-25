"use client";

import { useSyncExternalStore } from "react";
import { SKIP_COOKIE, writeIds } from "./cookies";

export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean; hidden?: boolean };

const KEY = "movie-explorer:watchlist";
const EMPTY: Entry[] = [];
const MAX_SKIP = 400; // Batas ukuran cookie sekitar 4 KB; yang dibuang adalah tanda terlama.
let raw: string | null = null;
let entries = EMPTY;
const listeners = new Set<() => void>();

function read(): Entry[] {
  let next: string | null = null;
  try {
    next = localStorage.getItem(KEY);
  } catch {
    return entries; // Penyimpanan diblokir browser; pakai data di memori.
  }
  if (next !== raw) {
    raw = next;
    try {
      const parsed = JSON.parse(next ?? "[]");
      entries = Array.isArray(parsed) ? parsed : EMPTY;
    } catch {
      entries = EMPTY;
    }
  }
  return entries;
}

function write(next: Entry[]) {
  entries = next;
  try {
    raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
  } catch {
    // Penyimpanan penuh atau diblokir: perubahan tetap berlaku sampai halaman ditutup.
  }
  syncSkipped();
  listeners.forEach((listener) => listener());
}

/** Menyalin ID film yang sudah ditonton atau disembunyikan ke cookie supaya server bisa melewatinya. */
export function syncSkipped() {
  writeIds(SKIP_COOKIE, read().filter((e) => e.seen || e.hidden).slice(0, MAX_SKIP).map((e) => e.id));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useWatchlist = () => useSyncExternalStore(subscribe, read, () => EMPTY);

export const removeEntry = (id: number) => write(read().filter((e) => e.id !== id));

const put = (entry: Entry) => write([entry, ...read().filter((e) => e.id !== entry.id)]);
const toEntry = ({ id, title, year, poster, runtime }: Omit<Entry, "seen">) => ({ id, title, year, poster, runtime });

export const saveEntry = (film: Omit<Entry, "seen">, seen: boolean) => put({ ...toEntry(film), seen });

/** Berhenti menyarankan film ini. Mengembalikan fungsi untuk memulihkan keadaan sebelumnya. */
export function hideEntry(film: Omit<Entry, "seen">) {
  const before = read().find((e) => e.id === film.id);
  put({ ...toEntry(film), seen: false, hidden: true });
  return () => (before ? put(before) : removeEntry(film.id));
}
