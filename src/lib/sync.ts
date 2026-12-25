"use client";

import { useSyncExternalStore } from "react";
import { seriesStore } from "./my-series";
import { CLOCK_SLACK, MAX_BATCH, type SyncReply } from "./sync-items";
import { FRESH, readSync, subscribeSync, writeSync, type SyncState } from "./sync-state";
import { filmStore } from "./watchlist";

const DELAY = 1500;
const RETRY = 30_000;
let running = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** undefined saat dirender di server, null bila perangkat ini tidak tersambung. */
export const useSync = () => useSyncExternalStore<SyncState | null | undefined>(subscribeSync, readSync, () => undefined);

const post = (path: string, body: object, keepalive = false) =>
  fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive });

/** Catatan yang belum diketahui server. */
function pending({ known }: SyncState) {
  return {
    f: filmStore.items().filter((i) => known[`f${i.id}`] !== i.at),
    s: seriesStore.items().filter((i) => known[`s${i.id}`] !== i.at),
  };
}

export function hasChanges() {
  const state = readSync();
  if (!state) return false;
  const { f, s } = pending(state);
  return f.length + s.length > 0;
}

/** Mengirim perubahan perangkat ini dan mengambil perubahan perangkat lain. Aman dipanggil berulang. */
export async function syncNow(keepalive = false) {
  if (running) return; // Perubahan yang belum terbawa dikirim setelah permintaan ini selesai.
  running = true;
  clearTimeout(timer);
  try {
    for (let more = true; more; ) {
      const state = readSync();
      if (!state) return;
      const all = pending(state);
      const f = all.f.slice(0, MAX_BATCH);
      const s = all.s.slice(0, MAX_BATCH);
      more = all.f.length > f.length || all.s.length > s.length;

      const res = await post("/api/sync", { v: state.v, f, s }, keepalive);
      if (res.status === 404) return forget(); // Grupnya sudah terhapus; daftar di perangkat ini tetap ada.
      if (!res.ok) throw new Error(String(res.status));
      const reply = (await res.json()) as SyncReply;
      const latest = readSync();
      if (!latest) return; // Diputuskan saat menunggu jawaban.

      filmStore.settle(reply.now);
      seriesStore.settle(reply.now);
      filmStore.merge(reply.f);
      seriesStore.merge(reply.s);

      const known = { ...latest.known };
      const settled = (at: number) => (at > reply.now + CLOCK_SLACK ? reply.now : at);
      for (const i of f) known[`f${i.id}`] = settled(i.at);
      for (const i of s) known[`s${i.id}`] = settled(i.at);
      for (const i of reply.f) known[`f${i.id}`] = i.at;
      for (const i of reply.s) known[`s${i.id}`] = i.at;
      writeSync({ v: reply.v, known, devices: reply.devices, skew: reply.now - Date.now(), last: Date.now() });
    }
    if (hasChanges()) schedule();
  } catch {
    const state = readSync();
    if (state && !state.failed) writeSync({ ...state, failed: true });
    schedule(RETRY);
  } finally {
    running = false;
  }
}

export function schedule(delay = DELAY) {
  clearTimeout(timer);
  timer = setTimeout(syncNow, delay);
}

function forget() {
  writeSync(null);
  filmStore.clearGone();
  seriesStore.clearGone();
}

function begin(now: number) {
  writeSync({ ...FRESH, skew: now - Date.now() });
  filmStore.settle(now);
  seriesStore.settle(now);
  return syncNow();
}

export type SyncError = "wrong" | "limit" | "full" | "failed";
const reason = (status: number): SyncError => (status === 404 ? "wrong" : status === 429 ? "limit" : status === 409 ? "full" : "failed");

/** Membuat kode sambung. Perangkat ini langsung ikut tersambung. */
export async function openCode(): Promise<{ code: string; seconds: number } | SyncError> {
  try {
    const res = await post("/api/sync/pair", {});
    if (!res.ok) return reason(res.status);
    const { code, seconds, created, now } = (await res.json()) as { code: string; seconds: number; created: boolean; now: number };
    if (created || !readSync()) await begin(now);
    return { code, seconds };
  } catch {
    return "failed";
  }
}

export async function joinWith(code: string): Promise<SyncError | null> {
  try {
    const res = await post("/api/sync/join", { code });
    if (!res.ok) return reason(res.status);
    await begin(((await res.json()) as { now: number }).now);
    return null;
  } catch {
    return "failed";
  }
}

/** Berhenti menyamakan perangkat ini. Daftarnya tetap ada di sini. */
export async function disconnect(): Promise<SyncError | null> {
  try {
    const res = await fetch("/api/sync", { method: "DELETE" });
    if (!res.ok) return "failed";
    forget();
    return null;
  } catch {
    return "failed";
  }
}
