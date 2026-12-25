import { isLang } from "@/lib/i18n";
import { getExplore } from "@/lib/tmdb";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const lang = params.get("lang");
  if (q.length < 2 || !isLang(lang)) return Response.json([]);
  try {
    const { films } = await getExplore(lang, { q, sort: "populer", page: 1 });
    return Response.json([...new Set(films.map((film) => film.title))].slice(0, 6));
  } catch {
    // Saran hanya pelengkap; pencarian tetap bisa dikirim.
    return Response.json([], { status: 502 });
  }
}
