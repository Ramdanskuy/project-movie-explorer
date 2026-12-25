"use client";

import { MAX_CHECK, type Checked } from "./episodes";
import { findFollowing, refresh, seriesStore } from "./my-series";

const KEY = "movie-explorer:cek-episode";
const HOUR = 3_600_000;
const RETRY = HOUR / 6;
const AGAIN = 3 * HOUR;
/** Serial yang sudah tamat jarang sekali punya musim baru. */
const ENDED = 7 * 24 * HOUR;

/** Kapan tiap serial boleh diperiksa lagi. */
function readDue(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

/** Mencari episode baru untuk serial yang sudah habis ditonton, lalu mengembalikannya ke Lanjutkan. */
export async function checkEpisodes() {
  const now = Date.now();
  const finished = seriesStore.read().filter((e) => e.done && !e.hidden);
  const old = readDue();
  // Jadwal yang terlalu jauh berasal dari jam perangkat yang pernah salah.
  const waiting = (id: number) => old[id] > now && old[id] <= now + ENDED;
  const batch = finished.filter((e) => !waiting(e.id)).slice(0, MAX_CHECK);
  if (batch.length === 0) return;

  const due = Object.fromEntries(finished.flatMap((e) => (waiting(e.id) ? [[e.id, old[e.id]]] : [])));
  const save = () => localStorage.setItem(KEY, JSON.stringify(due));
  try {
    // Dicatat sebelum bertanya, supaya tab lain tidak ikut bertanya dan kegagalan tidak diulang terus.
    for (const { id } of batch) due[id] = now + RETRY;
    save();
    const list = batch.map(({ id, season, episode }) => ({ id, season, episode }));
    const res = await fetch("/api/episodes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ list }) });
    if (!res.ok) return;
    for (const { id, ended, next } of (await res.json()) as Checked[]) {
      due[id] = now + (ended ? ENDED : AGAIN);
      const asked = list.find((e) => e.id === id);
      const mine = findFollowing(id);
      // Posisinya bisa berubah selama menunggu jawaban.
      if (next && mine?.done && !mine.hidden && mine.season === asked?.season && mine.episode === asked.episode) refresh(id, { ...next, done: false, news: "baru" });
    }
    save();
  } catch {
    // Tidak ada jaringan atau penyimpanan diblokir; dicoba lagi pada kunjungan berikutnya.
  }
}

/** Tanda di menu hilang setelah kabarnya dilihat. Label di daftar tetap ada sampai episodenya ditonton. */
export function markNewsSeen() {
  for (const { id, news } of seriesStore.read()) if (news === "baru") refresh(id, { news: "dilihat" });
}
