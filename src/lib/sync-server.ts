import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { AHEAD } from "./episodes";
import { isDay, isMonth, MAX_MONTHS, type MonthLog } from "./log";
import type { Following } from "./my-series";
import { digest, isCode, makeCode, redis } from "./redis";
import { CLOCK_SLACK, MAX_BATCH, order, ORDER_LENGTH, rankFilm, rankSeries, TASTES, type Group, type Item, type SyncReply, type Taste } from "./sync-items";
import type { Entry } from "./watchlist";

/**
 * Sinkron tanpa akun di Upstash Redis. Satu grup perangkat adalah satu hash:
 * `f:<id>` dan `s:<id>` berisi catatan film dan serial, `d:<id>` waktu perangkat itu terakhir dipakai (dalam detik),
 * dan `v` naik setiap ada perubahan. `a` menandai grup milik akun: tidak kedaluwarsa, dan tetap ada walaupun semua perangkatnya keluar.
 * `e` naik saat perangkat lain dikeluarkan, supaya kode sambung yang dibuat sebelumnya tidak bisa dipakai masuk lagi.
 * Kunci grup hanya ada di cookie httpOnly; database hanya menyimpan sidiknya, kecuali 10 menit saat kode sambung berlaku.
 */
const COOKIE = "sinkron";
const GROUP_SECONDS = 180 * 86_400;
export const CODE_SECONDS = 600;
const MAX_RECORDS = 5000;
const MAX_DEVICES = 10;
const DAY_SECONDS = 86_400;
const VERSION_LENGTH = 10;

type Member = { secret: string; device: string };
const groupKey = (secret: string) => `sinkron:${digest(secret)}`;
const codeKey = (code: string) => `sinkron-kode:${digest(code)}`;
export const groupMark = ({ secret }: Member) => digest(`penanda:${secret}`).slice(0, 12);

export async function readMember(): Promise<Member | null> {
  const [, secret, device] = /^([\w-]{43})\.([0-9a-f]{12})$/.exec((await cookies()).get(COOKIE)?.value ?? "") ?? [];
  return secret ? { secret, device } : null;
}
export async function writeMember(member: Member) {
  (await cookies()).set(COOKIE, `${member.secret}.${member.device}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: GROUP_SECONDS, path: "/api/sync",
  });
}
export const clearMember = async () => (await cookies()).delete({ name: COOKIE, path: "/api/sync" });
const newDevice = () => randomBytes(6).toString("hex");
const unixNow = () => Math.floor(Date.now() / 1000);

/** Batas percobaan per alamat IP, supaya kode tidak bisa ditebak dan database tidak dibanjiri. */
export async function allowed(action: string, ip: string, times: number, seconds: number) {
  const script = `
    local n = redis.call('INCR', KEYS[1])
    if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
    return n`;
  return Number(await redis("EVAL", script, 1, `sinkron-batas:${action}:${digest(ip).slice(0, 24)}`, seconds)) <= times;
}

/**
 * Membuat kode sambung untuk grup perangkat ini, atau membuat grup baru bila belum ada.
 * Grup akun hanya dipakai bila browser menyebut penandanya, supaya daftarnya tidak masuk ke akun yang belum disetujui di perangkat ini.
 */
export async function openPairing(member: Member | null, mark: unknown) {
  const code = makeCode();
  const script = `
    if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then
      if ARGV[4] == '0' then return 0 end
      redis.call('HSET', KEYS[1], 'v', 0, ARGV[1], ARGV[6])
      redis.call('EXPIRE', KEYS[1], ARGV[5])
    elseif ARGV[7] == '0' and redis.call('HEXISTS', KEYS[1], 'a') == 1 then return 0
    end
    redis.call('SET', KEYS[2], ARGV[2] .. '.' .. (redis.call('HGET', KEYS[1], 'e') or '0'), 'EX', ARGV[3])
    return 1`;
  const open = (who: Member, create: boolean) =>
    redis("EVAL", script, 2, groupKey(who.secret), codeKey(code), `d:${who.device}`, who.secret, CODE_SECONDS, create ? 1 : 0, GROUP_SECONDS, unixNow(), create || groupMark(who) === mark ? 1 : 0);
  if (member && Number(await open(member, false)) === 1) return { code, member, created: false };
  const fresh = { secret: randomBytes(32).toString("base64url"), device: newDevice() };
  await open(fresh, true);
  if (member) await leaveGroup(member).catch(() => {});
  return { code, member: fresh, created: true };
}

/**
 * Mendaftarkan perangkat baru. Mengembalikan null bila grupnya sudah tidak ada; grup akun dibuat bila belum ada.
 * Grup yang penuh menolak perangkat baru, kecuali grup akun: di sana perangkat yang paling lama tidak dipakai dikeluarkan.
 */
async function addDevice(secret: string, toAccount: boolean, epoch = "0"): Promise<Member | "full" | null> {
  const member = { secret, device: newDevice() };
  const script = `
    if ARGV[4] == '1' then
      redis.call('HSETNX', KEYS[1], 'v', 0)
      redis.call('HSET', KEYS[1], 'a', 1)
      redis.call('PERSIST', KEYS[1])
    elseif (redis.call('HGET', KEYS[1], 'e') or '0') ~= ARGV[5] then return 0
    end
    local all, devices, account = redis.call('HGETALL', KEYS[1]), {}, false
    for i = 1, #all, 2 do
      if string.sub(all[i], 1, 2) == 'd:' then devices[#devices + 1] = {all[i], tonumber(all[i + 1])}
      elseif all[i] == 'a' then account = true end
    end
    if #devices == 0 and ARGV[4] == '0' then return 0 end
    local extra = #devices - tonumber(ARGV[2]) + 1
    if extra > 0 then
      if not account then return 2 end
      table.sort(devices, function(x, y) return x[2] < y[2] end)
      for i = 1, extra do redis.call('HDEL', KEYS[1], devices[i][1]) end
    end
    redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
    return 1`;
  const joined = Number(await redis("EVAL", script, 1, groupKey(secret), `d:${member.device}`, MAX_DEVICES, unixNow(), toAccount ? 1 : 0, epoch));
  return joined === 1 ? member : joined === 2 ? "full" : null;
}

/** Kode hanya bisa dipakai sekali. Mengembalikan null bila salah atau kedaluwarsa. */
export async function joinGroup(code: string) {
  const saved = isCode(code) ? await redis("GETDEL", codeKey(code)) : null;
  if (typeof saved !== "string") return null;
  const [secret, epoch] = saved.split(".");
  return addDevice(secret, false, epoch);
}

/** Grup akun tidak pernah penuh, jadi perangkatnya selalu diterima. */
export const joinAccount = async (secret: string) => (await addDevice(secret, true)) as Member;

/** Grup perangkat ini, atau null bila tidak lagi terdaftar. */
export async function readGroup(member: Member): Promise<Group | null> {
  const [device, account] = (await redis("HMGET", groupKey(member.secret), `d:${member.device}`, "a")) as (string | null)[];
  return device ? { group: groupMark(member), account: Boolean(account) } : null;
}

/** Perangkat terakhir yang keluar ikut menghapus salinan di server, kecuali salinan milik akun. */
export async function leaveGroup({ secret, device }: Member) {
  const script = `
    redis.call('HDEL', KEYS[1], ARGV[1])
    if redis.call('HEXISTS', KEYS[1], 'a') == 1 then return 1 end
    for _, field in ipairs(redis.call('HKEYS', KEYS[1])) do
      if string.sub(field, 1, 2) == 'd:' then return 1 end
    end
    redis.call('DEL', KEYS[1])
    return 0`;
  await redis("EVAL", script, 1, groupKey(secret), `d:${device}`);
}

/** Untuk HP yang hilang: hanya perangkat ini yang tetap terdaftar. Khusus akun, seperti `deleteAccount`. */
export async function evictOthers({ secret, device }: Member) {
  const script = `
    if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 or redis.call('HEXISTS', KEYS[1], 'a') == 0 then return 0 end
    for _, field in ipairs(redis.call('HKEYS', KEYS[1])) do
      if string.sub(field, 1, 2) == 'd:' and field ~= ARGV[1] then redis.call('HDEL', KEYS[1], field) end
    end
    return redis.call('HINCRBY', KEYS[1], 'e', 1)`;
  return Number(await redis("EVAL", script, 1, groupKey(secret), `d:${device}`)) > 0;
}

/** Menghapus salinan di server beserta semua perangkatnya. Daftar di tiap perangkat tidak disentuh. */
export async function deleteAccount({ secret, device }: Member) {
  const script = `
    if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 or redis.call('HEXISTS', KEYS[1], 'a') == 0 then return 0 end
    return redis.call('DEL', KEYS[1])`;
  return Number(await redis("EVAL", script, 1, groupKey(secret), `d:${device}`)) > 0;
}

// Isi kiriman berasal dari browser, jadi hanya bentuk yang dikenal yang disimpan dan diteruskan ke perangkat lain.
const isId = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0 && Number(value) < 1e9;
const count = (value: unknown, max: number) => (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max ? Number(value) : null);
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
type Loose = Record<string, unknown>;

const basic = (id: number, d: Loose) => ({
  id,
  title: text(d.title, 300),
  year: text(d.year, 4),
  poster: typeof d.poster === "string" && /^\/[\w.-]{1,80}$/.test(d.poster) ? d.poster : null,
});
const readFilm = (id: number, d: Loose): Entry => ({
  ...basic(id, d),
  runtime: count(d.runtime, 5000),
  seen: d.seen === true,
  ...(d.hidden === true && { hidden: true }),
  ...(d.seen === true && TASTES.includes(d.taste as Taste) && { taste: d.taste as Taste }),
  ...(d.seen === true && isDay(d.watched) && { watched: d.watched }),
  ...(d.seen === true && d.again === true && { again: true }),
});
function readLog(list: unknown): MonthLog[] {
  if (!Array.isArray(list)) return [];
  return list.slice(-MAX_MONTHS).flatMap((item): MonthLog[] => {
    const [month, episodes, minutes] = Array.isArray(item) ? [item[0], count(item[1], 9999), count(item[2], 99_999)] : [];
    return isMonth(month) && episodes && minutes !== null && minutes !== undefined ? [[month, episodes, minutes]] : [];
  });
}
function readSeries(id: number, d: Loose): Following | null {
  const season = count(d.season, 9998);
  const episode = count(d.episode, 9999);
  if (season === null || episode === null) return null;
  const log = readLog(d.log);
  return {
    ...basic(id, d),
    season,
    episode,
    ahead: Array.isArray(d.ahead) ? d.ahead.slice(0, AHEAD).map((m) => count(m, 5000)) : [],
    ...(d.done === true && { done: true }),
    ...(log.length > 0 && { log }),
    ...((d.news === "baru" || d.news === "dilihat") && { news: d.news }),
    ...(d.hidden === true ? { hidden: true } : TASTES.includes(d.taste as Taste) && { taste: d.taste as Taste }),
  };
}

function readItems<T>(list: unknown, now: number, read: (id: number, data: Loose) => T | null): Item<T>[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_BATCH).flatMap((raw: Loose | null): Item<T>[] => {
    if (!raw || !isId(raw.id) || !Number.isSafeInteger(raw.at) || Number(raw.at) < 0) return [];
    const at = Number(raw.at) > now + CLOCK_SLACK ? now : Number(raw.at);
    if (raw.data === null) return [{ id: raw.id, at, data: null }];
    const data = typeof raw.data === "object" ? read(raw.id, raw.data as Loose) : null;
    return data ? [{ id: raw.id, at, data }] : [];
  });
}

/**
 * Menyimpan perubahan perangkat ini dan mengambil perubahan sejak versi `since`, dalam satu skrip.
 * Setiap catatan hanya ditimpa oleh yang lebih baru. Mengembalikan null bila perangkat ini tidak lagi terdaftar,
 * atau "other" bila browser mengira masih di grup lain, misalnya tab lama setelah masuk dengan akun: tidak ada yang disimpan.
 */
export async function exchange(member: Member, body: Loose, now: number): Promise<SyncReply | "other" | null> {
  const { secret, device } = member;
  const group = groupMark(member);
  // Versi aplikasi sebelum ada akun belum mengirim penanda; itu hanya diterima di grup kode sambung.
  const marked = body.g !== undefined;
  if (marked && body.g !== group) return "other";
  const films = readItems(body.f, now, readFilm);
  const series = readItems(body.s, now, readSeries);
  const records = [
    ...films.flatMap((i) => [`f:${i.id}`, order(i, rankFilm), JSON.stringify(i.data)]),
    ...series.flatMap((i) => [`s:${i.id}`, order(i, rankSeries), JSON.stringify(i.data)]),
  ];
  const script = `
    local used = redis.call('HGET', KEYS[1], ARGV[1])
    if not used then return {} end
    local account = redis.call('HEXISTS', KEYS[1], 'a')
    if account == 1 and ARGV[6] == '0' then return {-1} end
    if tonumber(ARGV[5]) - tonumber(used) >= ${DAY_SECONDS} then redis.call('HSET', KEYS[1], ARGV[1], ARGV[5]) end
    local since, limit = tonumber(ARGV[2]), tonumber(ARGV[4])
    local v = tonumber(redis.call('HGET', KEYS[1], 'v')) or 0
    if since > v then since = 0 end
    local size, stored = redis.call('HLEN', KEYS[1]), {}
    for i = 7, #ARGV, 3 do
      local old = redis.call('HGET', KEYS[1], ARGV[i])
      if (not old and size < limit) or (old and ARGV[i + 1] > string.sub(old, 1, ${ORDER_LENGTH})) then
        if not old then size = size + 1 end
        redis.call('HSET', KEYS[1], ARGV[i], ARGV[i + 1] .. string.format('%0${VERSION_LENGTH}d', v + 1) .. ARGV[i + 2])
        stored[ARGV[i]] = true
      end
    end
    if next(stored) then v = redis.call('HINCRBY', KEYS[1], 'v', 1) end
    if account == 0 then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
    local all, out, devices = redis.call('HGETALL', KEYS[1]), {}, 0
    for i = 1, #all, 2 do
      local kind = string.sub(all[i], 1, 2)
      if kind == 'd:' then devices = devices + 1
      elseif (kind == 'f:' or kind == 's:') and not stored[all[i]] and tonumber(string.sub(all[i + 1], ${ORDER_LENGTH + 1}, ${ORDER_LENGTH + VERSION_LENGTH})) > since then
        out[#out + 1] = all[i]
        out[#out + 1] = all[i + 1]
      end
    end
    return {v, devices, out, account}`;
  const since = count(body.v, 1e9) ?? 0;
  const reply = await redis("EVAL", script, 1, groupKey(secret), `d:${device}`, since, GROUP_SECONDS, MAX_RECORDS, Math.floor(now / 1000), marked ? 1 : 0, ...records);
  if (!Array.isArray(reply) || reply.length === 0) return null;
  if (reply.length === 1) return "other";

  const result: SyncReply = { v: Number(reply[0]), devices: Number(reply[1]), group, account: reply[3] === 1, now, f: [], s: [] };
  const rows = reply[2] as string[];
  for (let i = 0; i < rows.length; i += 2) {
    const item = { id: Number(rows[i].slice(2)), at: Number(rows[i + 1].slice(0, 15)), data: JSON.parse(rows[i + 1].slice(ORDER_LENGTH + VERSION_LENGTH)) };
    result[rows[i][0] as "f" | "s"].push(item);
  }
  return result;
}
