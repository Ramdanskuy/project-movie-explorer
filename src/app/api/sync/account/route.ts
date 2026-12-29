import { databaseReady } from "@/lib/redis";
import { bad, failed, json, readJson } from "@/lib/sync-http";
import { clearMember, deleteAccount, evictOthers, groupMark, readMember } from "@/lib/sync-server";

/** Mengeluarkan perangkat lain, atau menghapus akun beserta semua isinya. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!databaseReady() || !body || (body.action !== "others" && body.action !== "delete")) return bad(400);
  const member = await readMember();
  if (!member) return bad(404);
  // Tab lama tidak boleh menghapus akun yang baru masuk di tab lain.
  if (body.g !== groupMark(member)) return bad(409);
  try {
    const done = await (body.action === "delete" ? deleteAccount : evictOthers)(member);
    if (!done) return bad(404);
    if (body.action === "delete") await clearMember();
    return json({});
  } catch (error) {
    return failed(error);
  }
}
