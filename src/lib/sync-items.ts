import type { Following } from "./my-series";
import type { Entry } from "./watchlist";

/** Satu catatan yang dikirim antarperangkat. `data` null berarti catatannya dihapus. */
export type Item<T> = { id: number; at: number; data: T | null };
export type Kind = "f" | "s";
/** Awal masuk dengan Google. Di bawah /api/sync, karena cookie sinkron hanya dikirim ke sana. */
export const LOGIN_PATH = "/api/sync/google";
export type Batch = { f: Item<Entry>[]; s: Item<Following>[] };
/** `group` adalah penanda grup perangkat. Dengan itu browser tahu daftarnya sedang disamakan dengan siapa, tetapi tidak bisa dipakai untuk masuk. */
export type Group = { group: string; account: boolean };
export type SyncReply = Batch & Group & { v: number; devices: number; now: number };

/** Penilaian film yang sudah ditonton. */
export const TASTES = ["suka", "biasa", "kurang"] as const;
export type Taste = (typeof TASTES)[number];

/** Catatan paling banyak dalam satu kiriman. Sisanya menyusul di kiriman berikutnya. */
export const MAX_BATCH = 300;
/** Jam perangkat yang lebih cepat dari server lebih dari ini dianggap salah setel. */
export const CLOCK_SLACK = 5 * 60_000;

/** Pemenang bila waktu ubahnya persis sama, misalnya catatan dari sebelum ada sinkron. Catatan terhapus bernilai 0. */
export const rankFilm = (e: Entry) => (e.seen ? 3 : e.hidden ? 1 : 2);
export const rankSeries = (e: Following) => (e.hidden ? 1 : e.season * 10_000 + e.episode);

export const ORDER_LENGTH = 23;
/** Kunci urut yang sama dipakai di browser dan server, jadi semua perangkat memilih pemenang yang sama. */
export const order = <T>({ at, data }: Item<T>, rank: (entry: T) => number) =>
  String(at).padStart(15, "0") + String(data ? rank(data) : 0).padStart(8, "0");
