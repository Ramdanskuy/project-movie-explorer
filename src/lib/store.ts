"use client";

import { useSyncExternalStore } from "react";

/** Daftar yang tersimpan di localStorage dan sama di semua tab. */
export function createStore<T>(key: string, onChange: (entries: T[]) => void) {
  const empty: T[] = [];
  let raw: string | null = null;
  let entries = empty;
  const listeners = new Set<() => void>();

  function read(): T[] {
    let next: string | null = null;
    try {
      next = localStorage.getItem(key);
    } catch {
      return entries; // Penyimpanan diblokir browser; pakai data di memori.
    }
    if (next !== raw) {
      raw = next;
      try {
        const parsed = JSON.parse(next ?? "[]");
        entries = Array.isArray(parsed) ? parsed : empty;
      } catch {
        entries = empty;
      }
    }
    return entries;
  }

  function write(next: T[]) {
    entries = next;
    try {
      raw = JSON.stringify(next);
      localStorage.setItem(key, raw);
    } catch {
      // Penyimpanan penuh atau diblokir: perubahan tetap berlaku sampai halaman ditutup.
    }
    onChange(next);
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

  /** null saat dirender di server, karena isinya hanya ada di perangkat pengguna. */
  const useEntries = () => useSyncExternalStore<T[] | null>(subscribe, read, () => null);
  return { read, write, useEntries };
}
