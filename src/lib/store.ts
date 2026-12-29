"use client";

import { useSyncExternalStore } from "react";
import { CLOCK_SLACK, order, type Item } from "./sync-items";
import { clock, isLinked } from "./sync-state";

/** `at` adalah waktu perubahan terakhir. Catatan dari sebelum ada sinkron tidak memilikinya dan dianggap paling lama. */
export type Stamped = { id: number; at?: number };

const MAX_GONE = 300;

/**
 * Daftar yang tersimpan di localStorage dan sama di semua tab, urut dari perubahan terbaru.
 * `rank` menentukan pemenang bila waktu ubahnya sama, misalnya episode yang lebih jauh.
 */
export function createStore<T extends Stamped>(key: string, rank: (entry: T) => number, onChange: (entries: T[]) => void) {
  const goneKey = `${key}:gone`;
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

  /** Waktu penghapusan per ID, supaya perangkat lain ikut menghapus dan tidak mengembalikannya. */
  function readGone(): Record<string, number> {
    try {
      return JSON.parse(localStorage.getItem(goneKey) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }
  function writeGone(gone: Record<string, number>) {
    try {
      const latest = Object.entries(gone).sort((a, b) => b[1] - a[1]).slice(0, MAX_GONE);
      localStorage.setItem(goneKey, JSON.stringify(Object.fromEntries(latest)));
    } catch {
      // Tanpa catatan ini, penghapusan hanya berlaku di perangkat ini.
    }
  }

  const find = (id: number) => read().find((e) => e.id === id);
  // Selalu lebih baru dari versi sebelumnya, walaupun jam perangkatnya mundur.
  const stamp = (id: number) => Math.max(clock(), (find(id)?.at ?? 0) + 1, (readGone()[id] ?? 0) + 1);

  function put(entry: T) {
    write([{ ...entry, at: stamp(entry.id) }, ...read().filter((e) => e.id !== entry.id)]);
  }
  function remove(id: number) {
    if (isLinked()) writeGone({ ...readGone(), [id]: stamp(id) });
    write(read().filter((e) => e.id !== id));
  }
  /** Keputusan pengguna yang tidak memindahkan catatannya ke atas daftar. */
  function change(id: number, part: Partial<T>) {
    const at = stamp(id);
    write(read().map((e) => (e.id === id ? { ...e, ...part, at } : e)));
  }
  /** Perubahan turunan, bukan keputusan pengguna: kalah dari perubahan apa pun yang dibuat sesudah catatan itu. */
  function patch(id: number, change: Partial<T>) {
    write(read().map((e) => (e.id === id ? { ...e, ...change, at: (e.at ?? 0) + 1 } : e)));
  }

  function items(): Item<T>[] {
    const present = read().map((data) => ({ id: data.id, at: data.at ?? 0, data }));
    const ids = new Set(present.map((item) => item.id));
    const gone = Object.entries(readGone()).map(([id, at]) => ({ id: Number(id), at, data: null }));
    return [...present, ...gone.filter((item) => !ids.has(item.id))];
  }

  /** Menggabungkan catatan dari server. Untuk setiap ID, yang terakhir diubah yang dipakai. */
  function merge(remote: Item<T>[]) {
    const all = new Map(items().map((item) => [item.id, item]));
    let changed = false;
    for (const item of remote) {
      const mine = all.get(item.id);
      if (mine && order(item, rank) <= order(mine, rank)) continue;
      all.set(item.id, item);
      changed = true;
    }
    if (!changed) return;
    const list = [...all.values()];
    writeGone(Object.fromEntries(list.filter((item) => item.data === null).map((item) => [item.id, item.at])));
    write(list.flatMap((item) => (item.data ? [{ ...item.data, id: item.id, at: item.at }] : [])).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)));
  }

  /** Catatan bertanggal masa depan, akibat jam perangkat yang salah, dianggap baru saja diubah. */
  function settle(now: number) {
    const late = (at = 0) => at > now + CLOCK_SLACK;
    if (read().some((e) => late(e.at))) write(read().map((e) => (late(e.at) ? { ...e, at: now } : e)));
    const gone = readGone();
    if (Object.values(gone).some(late)) writeGone(Object.fromEntries(Object.entries(gone).map(([id, at]) => [id, late(at) ? now : at])));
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
  const clearGone = () => writeGone({});
  /** Mengosongkan perangkat ini saja. Dipanggil saat tidak tersambung, jadi tidak ikut menghapus di perangkat lain. */
  function clear() {
    clearGone();
    write([]);
  }
  return { read, find, put, remove, change, patch, items, merge, settle, clearGone, clear, subscribe, useEntries };
}
