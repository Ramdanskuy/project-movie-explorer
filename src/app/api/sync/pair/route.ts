import { callerIp, databaseReady } from "@/lib/redis";
import { bad, failed, json, readJson } from "@/lib/sync-http";
import { allowed, CODE_SECONDS, openPairing, readMember, writeMember } from "@/lib/sync-server";

/** Membuat kode sekali pakai untuk menyambungkan perangkat lain. */
export async function POST(request: Request) {
  if (!databaseReady() || !(await readJson(request))) return bad(400);
  try {
    if (!(await allowed("buat", callerIp(request.headers), 20, 3600))) return bad(429);
    const { code, member, created } = await openPairing(await readMember());
    await writeMember(member);
    return json({ code, created, now: Date.now(), seconds: CODE_SECONDS });
  } catch (error) {
    return failed(error);
  }
}
