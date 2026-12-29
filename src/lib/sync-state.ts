"use client";

/**
 * Keadaan sinkron di perangkat ini. `known` berisi waktu ubah yang sudah diketahui server, jadi hanya perubahan baru yang dikirim.
 * `group` adalah penanda grupnya, dan `account` berarti grup itu milik akun Google.
 * `skew` adalah selisih jam server dan jam perangkat, supaya jam yang salah setel tidak selalu menang atau kalah.
 */
export type SyncState = { v: number; known: Record<string, number>; skew: number; last: number | null; devices: number; group?: string; account?: boolean; failed?: boolean };

const KEY = "movie-explorer:sync";
export const FRESH: SyncState = { v: 0, known: {}, skew: 0, last: null, devices: 1 };
let raw: string | null = null;
let state: SyncState | null = null;
const listeners = new Set<() => void>();

/** null berarti perangkat ini tidak tersambung. */
export function readSync(): SyncState | null {
  try {
    const next = localStorage.getItem(KEY);
    if (next !== raw) {
      raw = next;
      state = next ? { ...FRESH, ...JSON.parse(next) } : null;
    }
  } catch {
    // Tanpa penyimpanan tidak ada yang perlu disinkronkan.
  }
  return state;
}

export function writeSync(next: SyncState | null) {
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Akan dicoba lagi pada sinkron berikutnya.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSync(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Akun yang terakhir dipakai di perangkat ini. Daftar di sini berasal darinya, jadi akun lain harus bertanya dulu. */
const ACCOUNT_KEY = "movie-explorer:account";
export function readAccount() {
  try {
    return localStorage.getItem(ACCOUNT_KEY);
  } catch {
    return null;
  }
}
export function writeAccount(group: string | null) {
  try {
    if (group) localStorage.setItem(ACCOUNT_KEY, group);
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // Penyimpanan diblokir: daftarnya juga tidak tersimpan, jadi tidak ada yang bisa tercampur.
  }
}

export const isLinked = () => readSync() !== null;
export const clock = () => Date.now() + (readSync()?.skew ?? 0);
