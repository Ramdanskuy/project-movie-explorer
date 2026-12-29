import "server-only";
import { after } from "next/server";
import { databaseReady, redis } from "./redis";

/**
 * Hitungan galat per hari di Redis, karena log Vercel paket gratis hanya bertahan satu jam. Dibaca dengan `npm run galat`.
 * Yang disimpan hanya tempat, pesan, dan jumlahnya: tanpa alamat IP, cookie, isi daftar, atau alamat lengkap.
 */
const KEEP = 14 * 86_400;
const MAX_KINDS = 100;
/** Galat yang datang beruntun tidak boleh menghabiskan jatah database. */
const PER_MINUTE = 20;
let minute = 0;
let saved = 0;

const text = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Membuang bagian pesan yang bisa berisi data pengguna atau kunci. */
export function clean(message: string) {
  if (/not valid JSON|in JSON at|JSON input/.test(message)) return "Isinya bukan JSON yang sah"; // Pesan aslinya mengutip isi.
  return message
    .replace(/"[^"]*"/g, '"…"')
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1")
    .replace(/\S+@\S+|\b\d{1,3}(?:\.\d{1,3}){3}\b|[\w-]{24,}/g, "…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/** Tidak pernah melempar galat: pencatat yang gagal tidak boleh mengganggu halaman. */
export async function record(where: string, error: unknown) {
  // Galat saat build sudah terlihat di catatan build, dan galat saat mengembangkan terlihat di terminal.
  if (!databaseReady() || process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") return;
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, saved] = [now, 0];
  if (saved++ >= PER_MINUTE) return;

  const place = process.env.VERCEL_ENV === "production" ? "publik" : "lokal";
  const script = `
    local field = ARGV[1]
    if redis.call('HEXISTS', KEYS[1], field) == 0 and redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[2]) then field = 'Lainnya' end
    redis.call('HINCRBY', KEYS[1], field, 1)
    redis.call('EXPIRE', KEYS[1], ARGV[3])`;
  await redis("EVAL", script, 1, `galat:${place}:${new Date().toISOString().slice(0, 10)}`, `${where}: ${clean(text(error))}`, MAX_KINDS, KEEP).catch(() => {});
}

/** Untuk galat yang sudah ditangani. Dicatat setelah jawaban terkirim, supaya pengguna tidak menunggu. */
export function report(where: string, error: unknown) {
  console.error(`${where}:`, text(error));
  try {
    after(() => record(where, error));
  } catch {
    void record(where, error); // Di luar permintaan, `after` tidak tersedia.
  }
}
