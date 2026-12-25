import { getSeason } from "@/lib/series";

/** Episode satu musim, diambil saat pengguna pindah musim di halaman serial. */
export async function GET(_: Request, { params }: RouteContext<"/api/series/[id]/[season]">) {
  const { id, season } = await params;
  if (!/^\d{1,9}$/.test(id) || !/^\d{1,3}$/.test(season)) return new Response(null, { status: 404 });
  try {
    const found = await getSeason(Number(id), Number(season));
    return found ? Response.json(found.episodes, { headers: { "Cache-Control": "public, max-age=3600" } }) : new Response(null, { status: 404 });
  } catch (error) {
    console.error("Musim serial:", error instanceof Error ? error.message : error);
    return new Response(null, { status: 502 });
  }
}
