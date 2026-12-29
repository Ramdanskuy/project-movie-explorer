import { record } from "@/lib/errors";
import { callerIp, databaseReady } from "@/lib/redis";
import { bad, readJson } from "@/lib/sync-http";
import { allowed } from "@/lib/sync-server";

const PAGES = ["film", "series", "person", "together", "explore", "watchlist", "ask", "privacy", "terms"];

/** Galat yang terjadi di browser. Jawabannya selalu sama, karena browser tidak perlu tahu apakah laporannya disimpan. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body?.message !== "string" || !body.message.trim() || typeof body.page !== "string") return bad(400);
  if (!databaseReady()) return bad(204);
  const page = body.page.split("/")[2];
  try {
    // Kode ruang dan nomor judul tidak ikut dicatat.
    if (await allowed("galat", callerIp(request.headers), 20, 600)) await record(`Browser ${page ? (PAGES.includes(page) ? page : "lain") : "beranda"}`, body.message.slice(0, 500));
  } catch {
    // Database yang mati tidak perlu dilaporkan dari sini.
  }
  return bad(204);
}
