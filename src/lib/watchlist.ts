"use client";

import { useSyncExternalStore } from "react";

export type Entry = { id: number; title: string; year: string; poster: string | null; runtime: number | null; seen: boolean };

const KEY = "movie-explorer:watchlist";
const EMPTY: Entry[] = [];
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
  listeners.forEach((listener) => listener());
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

export function saveEntry(film: Omit<Entry, "seen">, seen: boolean) {
  const { id, title, year, poster, runtime } = film;
  write([{ id, title, year, poster, runtime, seen }, ...read().filter((e) => e.id !== id)]);
}
