import "server-only";
import { createHash, randomInt } from "node:crypto";

const config = () => ({ url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN });
/** Tanpa database, nonton bareng dan sinkron tidak ditampilkan. */
export const databaseReady = () => Boolean(config().url && config().token);

export async function redis(...command: (string | number)[]): Promise<unknown> {
  const { url, token } = config();
  if (!url || !token) throw new Error("Database belum diatur. Lihat .env.example.");
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(5000),
  });
  const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
  if (!res.ok || !body || body.error) throw new Error(`Redis ${res.status} ${body?.error ?? ""}`.trim());
  return body.result;
}

// Tanpa huruf dan angka yang mirip, supaya kodenya bisa dibacakan.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const makeCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const isCode = (code: string) => /^[a-z2-9]{8}$/.test(code);

export const digest = (text: string) => createHash("sha256").update(text).digest("hex");
export const callerIp = (headers: Headers) => headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "lokal";
