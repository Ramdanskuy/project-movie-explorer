import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { Message } from "@/components/message";
import { Together } from "@/components/together";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { readSeriesFilter } from "@/lib/query";
import { readRoom, togetherReady, VOTER_COOKIE, type Room } from "@/lib/room";
import { getSeries, getSeriesPicks } from "@/lib/series";
import { primary } from "@/lib/styles";
import { getFilm, getPicks, type Pick } from "@/lib/tmdb";

type Params = PageProps<"/[lang]/together/[code]">["params"];

const timeOf = (room: Room) => readSeriesFilter(room.filter ?? "").time;
const picksOf = (lang: Lang, room: Room, ids: number[]) => (room.kind === "series" ? getSeriesPicks(lang, ids, timeOf(room)) : getPicks(lang, ids));

const load = cache(async (lang: Lang, code: string) => {
  await connection();
  const room = await readRoom(code, (await cookies()).get(VOTER_COOKIE)?.value);
  return room && { room, films: await picksOf(lang, room, room.films) };
});

// Judul, gambar, dan daftarnya tampil sebagai pratinjau saat tautannya dikirim lewat WhatsApp.
export async function generateMetadata({ params }: PageProps<"/[lang]/together/[code]">): Promise<Metadata> {
  const lang = await getLang();
  const { code } = await params;
  const loaded = togetherReady() ? await load(lang, code).catch(() => null) : null;
  const dict = { ...t(lang).together, ...(loaded?.room.kind === "series" && t(lang).series.together) };
  const films = loaded?.films ?? [];
  const image = films.find((film) => film.backdrop)?.backdrop;
  const description = [films.map((film) => film.title).slice(0, 4).join(", "), dict.preview].filter(Boolean).join(". ");
  return {
    title: dict.name,
    description,
    robots: { index: false },
    openGraph: { title: dict.name, description, images: image ? [`https://image.tmdb.org/t/p/w780${image}`] : [] },
  };
}

/** Judul tambahan, dengan judul kesukaan peserta sebagai alasannya. */
async function getExtra(lang: Lang, room: Room): Promise<Pick[]> {
  const dict = t(lang).together;
  // Serial kesukaan bisa saja tidak muat di waktunya, jadi judulnya tidak diambil lewat rencana episode.
  const find = room.kind === "series" ? getSeries : getFilm;
  const [films, sources] = await Promise.all([
    picksOf(lang, room, room.extra.map(({ id }) => id)),
    Promise.all([...new Set(room.extra.flatMap(({ because }) => because))].map((id) => find(lang, id))),
  ]);
  return films.map((film) => {
    const because = room.extra.find(({ id }) => id === film.id)?.because ?? [];
    const titles = because.flatMap((id) => sources.find((source) => source?.id === id)?.title ?? []);
    return titles.length > 0 ? { ...film, reason: dict.because(titles.join(` ${dict.and} `)) } : film;
  });
}

async function Content({ lang, params }: { lang: Lang; params: Params }) {
  const { code } = await params;
  const loaded = await load(lang, code);
  const dict = t(lang);
  if (!loaded || loaded.films.length === 0)
    return (
      <Message title={dict.together.closedTitle} body={dict.together.closedBody}>
        <Link href={`/${lang}`} className={primary}>{dict.list.emptyAction}</Link>
      </Message>
    );
  const { films, room } = loaded;
  return (
    <Together
      kind={room.kind}
      time={timeOf(room)}
      films={films}
      extra={await getExtra(lang, room)}
      lang={lang}
      code={code}
      initial={{ others: room.others, voters: room.voters, tastes: room.tastes, extra: room.extra.map(({ id }) => id) }}
      initialMine={room.mine}
      canMatch={room.filter !== undefined}
      initialShared={room.shared}
    />
  );
}

export default async function Page({ params }: PageProps<"/[lang]/together/[code]">) {
  const lang = await getLang();
  if (!togetherReady()) notFound();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="min-h-[calc(100dvh-13rem)]" />}>
      <Content lang={lang} params={params} />
    </Suspense>
  );
}
