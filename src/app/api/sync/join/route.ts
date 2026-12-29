import { callerIp, databaseReady } from "@/lib/redis";
import { bad, failed, json, readJson } from "@/lib/sync-http";
import { allowed, groupMark, joinGroup, leaveGroup, readMember, writeMember } from "@/lib/sync-server";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!databaseReady() || !body) return bad(400);
  const code = String(body.code ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  try {
    if (!(await allowed("sambung", callerIp(request.headers), 10, 600))) return bad(429);
    const member = await joinGroup(code);
    if (!member) return bad(404);
    if (member === "full") return bad(409);
    const before = await readMember();
    await writeMember(member);
    if (before) await leaveGroup(before).catch(() => {}); // Sisa sambungan lama; tidak boleh menggagalkan yang baru.
    return json({ group: groupMark(member), now: Date.now() });
  } catch (error) {
    return failed(error);
  }
}
