import "server-only";
import { createHash, randomInt } from "node:crypto";

/**
 * Ruang nonton bareng di Upstash Redis. Satu ruang adalah satu hash yang terhapus sendiri setelah 24 jam:
 * `films` berisi ID film, dan setiap pemilih punya satu isian `v:<id pemilih>` berisi film yang ditandainya.
 */
export const VOTER_COOKIE = "suara";
export const MAX_FILMS = 10;
const MAX_VOTERS = 50;
const ROOM_SECONDS = 24 * 3600;
const ROOMS_PER_HOUR = 20;
// Tanpa huruf dan angka yang mirip, supaya kodenya bisa dibacakan.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** Suara orang lain dihitung terpisah, supaya pilihan sendiri bisa langsung tampil tanpa menunggu server. */
export type Votes = { others: Record<number, number>; voters: number };
export type Room = Votes & { films: number[]; mine: number[] };

const config = () => ({ url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN });
export const togetherReady = () => Boolean(config().url && config().token);

async function redis(...command: (string | number)[]): Promise<unknown> {
  const { url, token } = config();
  if (!url || !token) throw new Error("Database nonton bareng belum diatur. Lihat .env.example.");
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

const key = (code: string) => `bareng:${code}`;
export const isCode = (code: string) => /^[a-z2-9]{8}$/.test(code);
export const isVoter = (id: string | undefined): id is string => /^[0-9a-f-]{36}$/.test(id ?? "");
export const readIds = (ids: unknown[]) => [...new Set(ids.map(Number).filter((id) => Number.isInteger(id) && id > 0 && id < 1e9))].slice(0, MAX_FILMS);

function parse(reply: unknown, me: string | undefined): Room | null {
  if (!Array.isArray(reply) || reply.length === 0) return null;
  const room: Room = { films: [], mine: [], others: {}, voters: 0 };
  const ballots: [string, number[]][] = [];
  for (let i = 0; i < reply.length; i += 2) {
    const ids = String(reply[i + 1]).split(".").map(Number);
    if (reply[i] === "films") room.films = ids;
    else ballots.push([String(reply[i]), ids]);
  }
  for (const [name, ids] of ballots) {
    const valid = ids.filter((id) => room.films.includes(id));
    if (name === `v:${me}`) room.mine = valid;
    else {
      room.voters++;
      for (const id of valid) room.others[id] = (room.others[id] ?? 0) + 1;
    }
  }
  return room;
}

/** Mengembalikan null bila alamat IP yang sama sudah membuat terlalu banyak ruang. */
export async function createRoom(films: number[], ip: string) {
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const limit = `bareng-batas:${createHash("sha256").update(ip).digest("hex").slice(0, 24)}`;
  const script = `
    local n = redis.call('INCR', KEYS[2])
    if n == 1 then redis.call('EXPIRE', KEYS[2], 3600) end
    if n > tonumber(ARGV[3]) then return 0 end
    redis.call('HSET', KEYS[1], 'films', ARGV[1])
    redis.call('EXPIRE', KEYS[1], ARGV[2])
    return 1`;
  const made = await redis("EVAL", script, 2, key(code), limit, films.join("."), ROOM_SECONDS, ROOMS_PER_HOUR);
  return Number(made) === 1 ? code : null;
}

export async function readRoom(code: string, me?: string) {
  return isCode(code) ? parse(await redis("HGETALL", key(code)), me) : null;
}

/** Satu skrip, supaya ruang yang sudah terhapus tidak hidup lagi dan batas pemilih tidak terlewati. */
export async function vote(code: string, me: string, ids: number[]): Promise<Room | "full" | null> {
  const script = `
    if redis.call('EXISTS', KEYS[1]) == 0 then return {} end
    if ARGV[2] == '' then
      redis.call('HDEL', KEYS[1], ARGV[1])
    elseif redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 and redis.call('HLEN', KEYS[1]) > tonumber(ARGV[3]) then
      return 'full'
    else
      redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
    end
    return redis.call('HGETALL', KEYS[1])`;
  const reply = await redis("EVAL", script, 1, key(code), `v:${me}`, ids.join("."), MAX_VOTERS);
  return reply === "full" ? "full" : parse(reply, me);
}
