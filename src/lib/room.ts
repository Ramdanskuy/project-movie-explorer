import "server-only";
import type { Lang } from "./i18n";
import { readFilter, readSeriesFilter, toKind, type Kind } from "./query";
import { databaseReady, digest, isCode, makeCode, redis } from "./redis";
import { filmSource, getTogetherFor, seriesSource, type Rated } from "./taste";

/**
 * Ruang nonton bareng di Upstash Redis. Satu ruang adalah satu hash yang terhapus sendiri setelah 24 jam:
 * - `jenis`: "series" untuk ruang serial. Tanpa itu isinya film; satu ruang tidak pernah mencampur keduanya.
 * - `films`: ID judul dari pembuat ruang, dan `saring`: pilihan waktu, suasana, dan layanannya. Tanpa `saring`, selera tidak bisa dicocokkan.
 * - `v:<id pemilih>`: judul yang ditandai orang itu.
 * - `s:<id pemilih>`: selera orang itu, berisi judul yang disukai, kurang disukai, dan dilewati, dipisah tanda hubung.
 * - `cocok`: judul tambahan yang cocok untuk semua, masing-masing `id:alasan,alasan`. `versi` naik setiap ada selera masuk.
 */
export const VOTER_COOKIE = "suara";
export const MAX_FILMS = 10;
export const MAX_EXTRA = 5;
const MAX_VOTERS = 50;
const MAX_TASTES = 8; // Tiap orang bisa membawa 16 judul, dan tiap judul berarti satu permintaan ke TMDB.
const ROOM_SECONDS = 24 * 3600;
const ROOMS_PER_HOUR = 20;

/** Suara orang lain dihitung terpisah, supaya pilihan sendiri bisa langsung tampil tanpa menunggu server. */
export type Votes = { others: Record<number, number>; voters: number; tastes: number };
type Extra = { id: number; because: number[] };
export type Room = Votes & { kind: Kind; films: number[]; extra: Extra[]; mine: number[]; filter?: string; shared: boolean };
type Fields = Map<string, string>;

export const togetherReady = databaseReady;
export { isCode };

const key = (code: string) => `bareng:${code}`;
export const isVoter = (id: string | undefined): id is string => /^[0-9a-f-]{36}$/.test(id ?? "");
export const readIds = (ids: unknown[], max = MAX_FILMS) => [...new Set(ids.map(Number).filter((id) => Number.isInteger(id) && id > 0 && id < 1e9))].slice(0, max);

function toFields(reply: unknown): Fields | null {
  if (!Array.isArray(reply) || reply.length === 0) return null;
  return new Map(Array.from({ length: reply.length / 2 }, (_, i) => [String(reply[2 * i]), String(reply[2 * i + 1])]));
}

const split = (ids: string | undefined, by = ".") => (ids ? ids.split(by).map(Number) : []);
const tastesOf = (fields: Fields) => [...fields].filter(([name]) => name.startsWith("s:"));

function parse(fields: Fields | null, me: string | undefined): Room | null {
  if (!fields) return null;
  const films = split(fields.get("films"));
  const extra = (fields.get("cocok") || undefined)?.split(".").map((entry) => {
    const [id, because] = entry.split(":");
    return { id: Number(id), because: split(because, ",") };
  }) ?? [];
  const room: Room = { kind: toKind(fields.get("jenis")), films, extra, mine: [], others: {}, voters: 0, tastes: tastesOf(fields).length, filter: fields.get("saring"), shared: fields.has(`s:${me}`) };
  const known = new Set([...films, ...extra.map(({ id }) => id)]);
  for (const [name, ids] of fields) {
    if (!name.startsWith("v:")) continue;
    const valid = split(ids).filter((id) => known.has(id));
    if (name === `v:${me}`) room.mine = valid;
    else if (valid.length > 0) {
      room.voters++;
      for (const id of valid) room.others[id] = (room.others[id] ?? 0) + 1;
    }
  }
  return room;
}

/** Mengembalikan null bila alamat IP yang sama sudah membuat terlalu banyak ruang. */
export async function createRoom(kind: Kind, films: number[], filter: string | null, ip: string) {
  const code = makeCode();
  const limit = `bareng-batas:${digest(ip).slice(0, 24)}`;
  const script = `
    local n = redis.call('INCR', KEYS[2])
    if n == 1 then redis.call('EXPIRE', KEYS[2], 3600) end
    if n > tonumber(ARGV[3]) then return 0 end
    redis.call('HSET', KEYS[1], 'films', ARGV[1])
    if ARGV[4] ~= '' then redis.call('HSET', KEYS[1], 'saring', ARGV[4]) end
    if ARGV[5] == 'series' then redis.call('HSET', KEYS[1], 'jenis', ARGV[5]) end
    redis.call('EXPIRE', KEYS[1], ARGV[2])
    return 1`;
  const made = await redis("EVAL", script, 2, key(code), limit, films.join("."), ROOM_SECONDS, ROOMS_PER_HOUR, filter ?? "", kind);
  return Number(made) === 1 ? code : null;
}

export async function readRoom(code: string, me?: string) {
  return isCode(code) ? parse(toFields(await redis("HGETALL", key(code))), me) : null;
}

/** Satu skrip, supaya ruang yang sudah terhapus tidak hidup lagi dan batas pemilih tidak terlewati. */
export async function vote(code: string, me: string, ids: number[]): Promise<Room | "full" | null> {
  const script = `
    if redis.call('EXISTS', KEYS[1]) == 0 then return {} end
    if ARGV[2] == '' then
      redis.call('HDEL', KEYS[1], ARGV[1])
    else
      if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then
        local voters = 0
        for _, name in ipairs(redis.call('HKEYS', KEYS[1])) do
          if string.sub(name, 1, 2) == 'v:' then voters = voters + 1 end
        end
        if voters >= tonumber(ARGV[3]) then return 'full' end
      end
      redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
    end
    return redis.call('HGETALL', KEYS[1])`;
  const reply = await redis("EVAL", script, 1, key(code), `v:${me}`, ids.join("."), MAX_VOTERS);
  return reply === "full" ? "full" : parse(toFields(reply), me);
}

/**
 * Menyimpan selera seseorang dan memperbarui judul tambahannya. Yang belum menilai apa pun diwakili judul yang ditandainya di ruang ini.
 * `read` membaca seleranya menurut jenis ruang, yang baru diketahui setelah ruangnya dibuka.
 * Bila selera orang lain masuk selagi judulnya dicari, pencarian diulang dengan selera itu. Judul tambahan yang sudah mendapat suara tidak dibuang.
 */
export async function shareTaste(code: string, me: string, lang: Lang, read: (kind: Kind) => { rated: Rated; skip: number[] }): Promise<Room | "full" | "empty" | null> {
  const script = `
    if redis.call('EXISTS', KEYS[1]) == 0 then return {} end
    if (redis.call('HGET', KEYS[1], 'versi') or '0') ~= ARGV[3] then return 'stale' end
    redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
    redis.call('HINCRBY', KEYS[1], 'versi', 1)
    local voted, have, out = {}, {}, {}
    local all = redis.call('HGETALL', KEYS[1])
    for i = 1, #all, 2 do
      if string.sub(all[i], 1, 2) == 'v:' then
        for id in string.gmatch(all[i + 1], '%d+') do voted[id] = true end
      end
    end
    local function add(list, onlyVoted)
      for entry in string.gmatch(list, '[^.]+') do
        local id = string.match(entry, '^%d+')
        if #out < tonumber(ARGV[5]) and not have[id] and (voted[id] or not onlyVoted) then
          have[id] = true
          out[#out + 1] = entry
        end
      end
    end
    add(redis.call('HGET', KEYS[1], 'cocok') or '', true)
    add(ARGV[4], false)
    redis.call('HSET', KEYS[1], 'cocok', table.concat(out, '.'))
    return redis.call('HGETALL', KEYS[1])`;

  for (let attempt = 0; attempt < MAX_TASTES; attempt++) {
    const fields = toFields(await redis("HGETALL", key(code)));
    const filter = fields?.get("saring");
    if (!fields || filter === undefined) return null;
    const kind = toKind(fields.get("jenis"));
    const { rated, skip } = read(kind);
    const mine = [rated.liked, rated.disliked, skip].map((ids) => ids.join(".")).join("-");
    fields.set(`s:${me}`, mine);
    const tastes = tastesOf(fields);
    if (tastes.length > MAX_TASTES) return "full";

    const seen = new Set(split(fields.get("films")));
    const group = new Map<string, Rated>();
    for (const [name, value] of tastes) {
      const [liked, disliked, skipped] = value.split("-").map((ids) => split(ids));
      for (const id of [...liked, ...disliked, ...skipped]) seen.add(id);
      const taste = liked.length + disliked.length > 0 ? { liked, disliked } : { liked: split(fields.get(`v:${name.slice(2)}`)), disliked: [] };
      if (taste.liked.length + taste.disliked.length > 0) group.set(name, taste);
    }
    if (!group.has(`s:${me}`)) return "empty";
    const source = kind === "series" ? seriesSource(lang, readSeriesFilter(filter)) : filmSource(lang, readFilter(filter));
    const extra = group.size > 1 ? await getTogetherFor(lang, source, seen, [...group.values()], MAX_EXTRA) : [];

    const entries = extra.map(({ id, because }) => `${id}:${because.join(",")}`).join(".");
    const reply = await redis("EVAL", script, 1, key(code), `s:${me}`, mine, fields.get("versi") ?? "0", entries, MAX_EXTRA);
    if (reply !== "stale") return parse(toFields(reply), me);
  }
  throw new Error("Selera lain terus masuk bersamaan.");
}
