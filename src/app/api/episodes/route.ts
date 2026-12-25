import { MAX_CHECK, type Checked, type Place } from "@/lib/episodes";
import { findNext } from "@/lib/series";
import { bad, json, readJson } from "@/lib/sync-http";

const PARALLEL = 8;
const whole = (value: unknown, max: number) => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max;
const isPlace = (p: Place | null) => Boolean(p) && whole(p!.id, 999_999_999) && whole(p!.season, 9999) && whole(p!.episode, 9999);

/** Memeriksa serial yang sudah habis ditonton. Daftarnya dikirim lewat isi permintaan, bukan alamat, supaya tidak tercatat di log. */
export async function POST(request: Request) {
  const list = (await readJson(request))?.list;
  if (!Array.isArray(list) || list.length > MAX_CHECK || !list.every(isPlace)) return bad(400);

  const found: Checked[] = [];
  for (let i = 0; i < list.length; i += PARALLEL) {
    const checks = (list as Place[]).slice(i, i + PARALLEL).map(async (place) => ({ id: place.id, ...(await findNext(place)) }));
    // Serial yang gagal diperiksa tidak ikut di jawaban, jadi dicoba lagi nanti.
    for (const check of await Promise.allSettled(checks)) if (check.status === "fulfilled") found.push(check.value);
  }
  return json(found);
}
