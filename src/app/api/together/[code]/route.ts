import { cookies } from "next/headers";
import { parseIds, SKIP_COOKIE, SKIP_SERIES_COOKIE } from "@/lib/cookies";
import { isLang } from "@/lib/i18n";
import { isCode, isVoter, MAX_EXTRA, MAX_FILMS, readIds, readRoom, shareTaste, togetherReady, vote, VOTER_COOKIE, type Room } from "@/lib/room";
import { readRated } from "@/lib/taste";

const reply = (room: Room | null) =>
  room ? Response.json({ others: room.others, voters: room.voters, tastes: room.tastes, extra: room.extra.map(({ id }) => id) }, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 404 });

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
  // Isinya suara (`ids`), atau bahasa saat seseorang mengikutkan seleranya. Seleranya sendiri dibaca dari cookie.
  const taste = isLang(body?.taste) ? body.taste : null;
  if (!taste && !Array.isArray(body?.ids)) return new Response(null, { status: 400 });

  const jar = await cookies();
  const known = jar.get(VOTER_COOKIE)?.value;
  const me = isVoter(known) ? known : crypto.randomUUID();
  try {
    const room = taste
      ? await shareTaste(code, me, taste, (kind) => ({ rated: readRated(jar, kind), skip: readIds(parseIds(jar.get(kind === "series" ? SKIP_SERIES_COOKIE : SKIP_COOKIE)?.value), 400) }))
      : await vote(code, me, readIds(body.ids, MAX_FILMS + MAX_EXTRA));
    if (room === "full") return new Response(null, { status: 409 });
    if (room === "empty") return new Response(null, { status: 422 });
    if (room && me !== known)
      jar.set(VOTER_COOKIE, me, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 30 * 86_400, path: "/" });
    return reply(room);
  } catch (error) {
    return failed(error);
  }
}
