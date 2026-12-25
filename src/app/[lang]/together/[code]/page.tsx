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
import { readRoom, togetherReady, VOTER_COOKIE } from "@/lib/room";
import { primary } from "@/lib/styles";
import { getPicks } from "@/lib/tmdb";

type Params = PageProps<"/[lang]/together/[code]">["params"];

const load = cache(async (lang: Lang, code: string) => {
  await connection();
  const room = await readRoom(code, (await cookies()).get(VOTER_COOKIE)?.value);
  return room && { room, films: await getPicks(lang, room.films) };
});

// Judul, gambar, dan daftar film ini tampil sebagai pratinjau saat tautannya dikirim lewat WhatsApp.
export async function generateMetadata({ params }: PageProps<"/[lang]/together/[code]">): Promise<Metadata> {
  const lang = await getLang();
  const dict = t(lang).together;
  const { code } = await params;
  const films = togetherReady() ? ((await load(lang, code).catch(() => null))?.films ?? []) : [];
  const image = films.find((film) => film.backdrop)?.backdrop;
  const description = [films.map((film) => film.title).slice(0, 4).join(", "), dict.preview].filter(Boolean).join(". ");
  return {
    title: dict.name,
    description,
    robots: { index: false },
    openGraph: { title: dict.name, description, images: image ? [`https://image.tmdb.org/t/p/w780${image}`] : [] },
  };
}

async function Room({ lang, params }: { lang: Lang; params: Params }) {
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
  return <Together films={films} lang={lang} code={code} initial={{ others: room.others, voters: room.voters }} initialMine={room.mine} />;
}

export default async function Page({ params }: PageProps<"/[lang]/together/[code]">) {
  const lang = await getLang();
  if (!togetherReady()) notFound();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="min-h-[calc(100dvh-13rem)]" />}>
      <Room lang={lang} params={params} />
    </Suspense>
  );
}
