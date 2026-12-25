import { isLang } from "@/lib/i18n";
import { searchPeople } from "@/lib/person";
import { getExplore } from "@/lib/tmdb";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const lang = params.get("lang");
  if (q.length < 2 || !isLang(lang)) return Response.json([]);
  try {
    const search = async (kind: "film" | "series") => (await getExplore(lang, { kind, q, sort: "populer", page: 1 })).films.map((item) => item.title);
    const [films, series, people] = await Promise.all([search("film"), search("series"), searchPeople(q)]);
    // Selang-seling, supaya judul serial tidak selalu kalah tempat.
    const titles = films.flatMap((title, i) => (series[i] ? [title, series[i]] : [title])).concat(series.slice(films.length));
    // Dua kata yang cocok dengan awal nama hampir pasti mencari orangnya, bukan film dokumenter tentangnya.
    const named = q.includes(" ") && people[0]?.name.toLowerCase().startsWith(q.toLowerCase());
    titles.splice(named ? 0 : 2, 0, ...people.slice(0, 2).map((person) => person.name));
    return Response.json([...new Set(titles)].slice(0, 6));
  } catch {
    // Saran hanya pelengkap; pencarian tetap bisa dikirim.
    return Response.json([], { status: 502 });
  }
}
