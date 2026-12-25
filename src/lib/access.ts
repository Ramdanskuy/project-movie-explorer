import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Asisten memakai jatah gratis Gemini. Syaratnya melarang aplikasi yang terbuka untuk pengguna di bawah 18 tahun
 * atau pengguna di Eropa, jadi fitur ini hanya untuk orang yang diberi kode.
 */
export const ACCESS_COOKIE = "akses";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

// Kode pendek mudah ditebak, dan tidak ada pembatas percobaan.
const code = () => (process.env.ASK_CODE && process.env.ASK_CODE.length >= 12 ? process.env.ASK_CODE : undefined);

export const askReady = () => Boolean(process.env.GEMINI_API_KEY && code());

/** Cookie menyimpan hash, jadi kode aslinya tidak tertinggal di browser dan mengganti kode mencabut semua akses. */
export function accessFor(typed: string) {
  const value = hash(typed.trim());
  return isAllowed(value) ? value : null;
}

export function isAllowed(cookie: string | undefined) {
  const secret = code();
  if (!cookie || !secret || !askReady()) return false;
  const [a, b] = [Buffer.from(cookie), Buffer.from(hash(secret))];
  return a.length === b.length && timingSafeEqual(a, b);
}
