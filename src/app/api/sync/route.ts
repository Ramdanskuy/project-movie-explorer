import { databaseReady } from "@/lib/redis";
import { bad, failed, json, readJson } from "@/lib/sync-http";
import { clearMember, exchange, leaveGroup, readMember, writeMember } from "@/lib/sync-server";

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
