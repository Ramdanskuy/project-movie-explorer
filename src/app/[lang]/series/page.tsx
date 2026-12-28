import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { Message } from "@/components/message";
import { ContinueSeries } from "@/components/my-series";
import { Tonight } from "@/components/tonight";
import { Controls } from "@/components/tonight-controls";
import { FOLLOWING_COOKIE, parseIds, SERVICES_COOKIE, SKIP_SERIES_COOKIE, TIME_COOKIE } from "@/lib/cookies";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { parseSeries, tonightHref, writeFilter } from "@/lib/query";
import { togetherReady } from "@/lib/room";
import { primary, secondary } from "@/lib/styles";
import { getSeriesFor, readRated } from "@/lib/taste";

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = t(await getLang()).series;
  return { title, description };
}

async function Picks({ lang, searchParams }: { lang: Lang; searchParams: PageProps<"/[lang]/series">["searchParams"] }) {
  const jar = await cookies();
  const ids = (name: string) => parseIds(jar.get(name)?.value);
  const query = parseSeries(await searchParams, ids(SERVICES_COOKIE), ids(TIME_COOKIE)[0]);
  const { picks, next } = await getSeriesFor(lang, query, new Set(ids(SKIP_SERIES_COOKIE).map(Number)), readRated(jar, "series"));
  const { tonight, series } = t(lang);
  const to = (change: Partial<typeof query>) => tonightHref(lang, { ...query, ...change }, "/series");
  const more = next !== null ? { href: to({ set: next }), label: tonight.more } : query.set > 0 ? { href: to({ set: 0 }), label: tonight.restart } : null;
  const controls = <Controls lang={lang} kind="series" query={query} />;

  return (
    <>
      <ContinueSeries lang={lang} minutes={Number(query.time)} expected={Math.min(ids(FOLLOWING_COOKIE).length, 3)} />
      {picks.length === 0 ? (
        <>
          <Message title={series.emptyTitle} body={tonight.emptyBody}>
            {more && <Link href={more.href} className={primary}>{more.label}</Link>}
            <Link href={to({ mood: undefined, on: [], set: 0 })} className={`${secondary} hover:bg-ink hover:text-ground`}>{tonight.reset}</Link>
          </Message>
          {controls}
        </>
      ) : (
        <Tonight key={picks.map((pick) => pick.id).join()} kind="series" picks={picks} lang={lang} controls={controls} more={more} together={togetherReady()} filter={writeFilter(query)} />
      )}
    </>
  );
}

export default async function Page({ searchParams }: PageProps<"/[lang]/series">) {
  const lang = await getLang();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="field-blue wait min-h-[calc(100dvh-13rem)] bg-field" />}>
      <Picks lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}
