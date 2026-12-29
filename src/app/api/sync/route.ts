import { databaseReady } from "@/lib/redis";
import { bad, failed, json, readJson } from "@/lib/sync-http";
import { clearMember, exchange, leaveGroup, readGroup, readMember, writeMember } from "@/lib/sync-server";

/** Grup perangkat ini, dibaca setelah masuk dengan akun dan sebelum daftarnya digabung. */
export async function GET() {
  if (!databaseReady()) return bad(400);
  try {
    const member = await readMember();
    const group = member && (await readGroup(member));
    return group ? json({ ...group, now: Date.now() }) : bad(404);
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!databaseReady() || !body) return bad(400);
  const member = await readMember();
  if (!member) return bad(404);
  try {
    const reply = await exchange(member, body, Date.now());
    if (!reply) {
      await clearMember();
      return bad(404);
    }
    if (reply === "other") return bad(409);
    await writeMember(member); // Memperpanjang masa berlaku cookie.
    return json(reply);
  } catch (error) {
    return failed(error);
  }
}

export async function DELETE() {
  const member = await readMember();
  try {
    if (member && databaseReady()) await leaveGroup(member);
    await clearMember();
    return json({});
  } catch (error) {
    return failed(error);
  }
}
