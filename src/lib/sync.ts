"use client";

import { useSyncExternalStore } from "react";
import { seriesStore } from "./my-series";
import { CLOCK_SLACK, MAX_BATCH, type Group, type SyncReply } from "./sync-items";
import { FRESH, readAccount, readSync, subscribeSync, writeAccount, writeSync, type SyncState } from "./sync-state";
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

      const res = await post("/api/sync", { v: state.v, g: state.group, f, s }, keepalive);
      const moved = () => readSync()?.group !== state.group; // Pindah grup saat menunggu jawaban: mulai lagi dengan grup yang baru.
      // Grupnya sudah terhapus, atau tab lain masuk dengan akun. Daftar di perangkat ini tetap ada.
      if (res.status === 404 || res.status === 409) return moved() ? schedule(0) : forget();
      if (!res.ok) throw new Error(String(res.status));
      const reply = (await res.json()) as SyncReply;
      const latest = readSync();
      if (!latest) return; // Diputuskan saat menunggu jawaban.
      if (moved()) return schedule(0);
      if (reply.account) writeAccount(reply.group);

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
      writeSync({ v: reply.v, known, devices: reply.devices, group: reply.group, account: reply.account, skew: reply.now - Date.now(), last: Date.now() });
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

function begin(now: number, group: string, account = false) {
  writeSync({ ...FRESH, group, account, skew: now - Date.now() });
  if (account) writeAccount(group);
  filmStore.settle(now);
  seriesStore.settle(now);
  return syncNow();
}

export type SyncError = "wrong" | "limit" | "full" | "failed";
const reason = (status: number): SyncError => (status === 404 ? "wrong" : status === 429 ? "limit" : status === 409 ? "full" : "failed");

/** Membuat kode sambung. Perangkat ini langsung ikut tersambung. */
export async function openCode(): Promise<{ code: string; seconds: number } | SyncError> {
  try {
    const res = await post("/api/sync/pair", { g: readSync()?.group });
    if (!res.ok) return reason(res.status);
    const { code, seconds, created, group, now } = (await res.json()) as { code: string; seconds: number; created: boolean; group: string; now: number };
    if (created || !readSync()) await begin(now, group);
    return { code, seconds };
  } catch {
    return "failed";
  }
}

export async function joinWith(code: string): Promise<SyncError | null> {
  try {
    const res = await post("/api/sync/join", { code });
    if (!res.ok) return reason(res.status);
    const { now, group } = (await res.json()) as { now: number; group: string };
    await begin(now, group);
    return null;
  } catch {
    return "failed";
  }
}

/**
 * Menyelesaikan masuk dengan Google, setelah browser kembali dari sana.
 * Mengembalikan "ask" bila daftar di perangkat ini berasal dari akun lain dan pengguna belum memilih.
 */
export async function enterAccount(choice?: "merge" | "replace"): Promise<SyncError | "ask" | null> {
  try {
    const res = await fetch("/api/sync");
    if (!res.ok) return "failed";
    const { group, account, now } = (await res.json()) as Group & { now: number };
    const before = readAccount();
    const filled = filmStore.read().length + seriesStore.read().length > 0;
    if (!choice && filled && before && before !== group) {
      forget(); // Tidak ada yang dikirim sampai pengguna memilih.
      return "ask";
    }
    if (choice === "replace") clearLists();
    await begin(now, group, account);
    return null;
  } catch {
    return "failed";
  }
}

function clearLists() {
  filmStore.clear();
  seriesStore.clear();
}

/** Keluar dan mengosongkan perangkat ini. Dibatalkan bila masih ada perubahan yang belum sampai ke akun. */
export async function leaveAndClear(): Promise<SyncError | null> {
  await syncNow();
  const state = readSync();
  if (!state || state.failed || hasChanges()) return "failed";
  const failure = await disconnect();
  if (failure) return failure;
  clearLists();
  writeAccount(null);
  return null;
}

const change = async (action: "others" | "delete") => (await post("/api/sync/account", { action, g: readSync()?.group })).ok;

/** Mengeluarkan semua perangkat lain dari akun ini. */
export async function evictOthers(): Promise<SyncError | null> {
  try {
    if (!(await change("others"))) return "failed";
    const state = readSync();
    if (state) writeSync({ ...state, devices: 1 });
    return null;
  } catch {
    return "failed";
  }
}

/** Menghapus akun dari server. Daftar di perangkat ini tetap ada, dan tidak lagi dianggap milik akun mana pun. */
export async function deleteAccount(): Promise<SyncError | null> {
  try {
    if (!(await change("delete"))) return "failed";
    forget();
    writeAccount(null);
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
