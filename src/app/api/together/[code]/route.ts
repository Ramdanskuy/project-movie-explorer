import { cookies } from "next/headers";
import { isCode, isVoter, readIds, readRoom, togetherReady, vote, VOTER_COOKIE, type Room } from "@/lib/room";

const reply = (room: Room | null) =>
  room ? Response.json({ others: room.others, voters: room.voters }, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 404 });

function failed(error: unknown) {
  console.error("Nonton bareng:", error instanceof Error ? error.message : error);
  return new Response(null, { status: 503 });
}

export async function GET(_: Request, { params }: RouteContext<"/api/together/[code]">) {
  const { code } = await params;
  const me = (await cookies()).get(VOTER_COOKIE)?.value;
  if (!togetherReady() || !isCode(code)) return new Response(null, { status: 404 });
  try {
    return reply(await readRoom(code, me));
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/together/[code]">) {
  const { code } = await params;
  if (!togetherReady() || !isCode(code)) return new Response(null, { status: 404 });
  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.ids)) return new Response(null, { status: 400 });

  const jar = await cookies();
  const known = jar.get(VOTER_COOKIE)?.value;
  const me = isVoter(known) ? known : crypto.randomUUID();
  try {
    const room = await vote(code, me, readIds(body.ids));
    if (room === "full") return new Response(null, { status: 409 });
    if (room && me !== known)
      jar.set(VOTER_COOKIE, me, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 30 * 86_400, path: "/" });
    return reply(room);
  } catch (error) {
    return failed(error);
  }
}
