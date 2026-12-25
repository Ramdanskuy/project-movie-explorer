import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { AskForm } from "@/components/ask-form";
import { Chip, ChipGroup } from "@/components/chip";
import { Message } from "@/components/message";
import { Tonight } from "@/components/tonight";
import { ACCESS_COOKIE, isAllowed } from "@/lib/access";
import { parseIds, SKIP_COOKIE, SERVICES_COOKIE } from "@/lib/cookies";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { MOODS, parseTonight, SERVICES, TIMES, tonightHref, type TonightQuery } from "@/lib/query";
import { togetherReady } from "@/lib/room";
import { primary, secondary } from "@/lib/styles";
import { getTonight } from "@/lib/tmdb";

function Controls({ lang, query }: { lang: Lang; query: TonightQuery }) {
  const { filters } = t(lang);
  const to = (change: Partial<TonightQuery>) => tonightHref(lang, { ...query, set: 0, ...change });
  const toggle = (id: string) => (query.on.includes(id) ? query.on.filter((s) => s !== id) : [...query.on, id]);

  return (
    <section aria-label={t(lang).tonight.title} className="grid gap-x-10 gap-y-6 border-b border-line bg-panel px-4 py-6 sm:px-8 lg:grid-cols-[2fr_3fr_3fr]">
      <ChipGroup label={filters.time}>
        {TIMES.map((time) => (
          <Chip key={time} href={to({ time })} active={query.time === time}>{filters.times[time]}</Chip>
        ))}
        <Chip href={to({ time: undefined })} active={!query.time}>{filters.any}</Chip>
      </ChipGroup>
      <ChipGroup label={filters.mood}>
        {MOODS.map((mood) => (
          <Chip key={mood} href={to({ mood })} active={query.mood === mood}>{filters.moods[mood]}</Chip>
        ))}
        <Chip href={to({ mood: undefined })} active={!query.mood}>{filters.any}</Chip>
      </ChipGroup>
      <ChipGroup label={filters.on}>
        {SERVICES.map(({ id, name }) => (
          <Chip key={id} href={to({ on: toggle(id) })} services={toggle(id)} active={query.on.includes(id)}>{name}</Chip>
        ))}
        <Chip href={to({ on: [] })} services={[]} active={query.on.length === 0}>{filters.any}</Chip>
      </ChipGroup>
    </section>
  );
}

async function Picks({ lang, searchParams }: { lang: Lang; searchParams: PageProps<"/[lang]">["searchParams"] }) {
  const jar = await cookies();
  const query = parseTonight(await searchParams, parseIds(jar.get(SERVICES_COOKIE)?.value));
  const skip = new Set(parseIds(jar.get(SKIP_COOKIE)?.value).map(Number));
  const { picks, next: nextSet } = await getTonight(lang, query, skip);
  const dict = t(lang).tonight;
  const controls = (
    <>
      <Controls lang={lang} query={query} />
      {isAllowed(jar.get(ACCESS_COOKIE)?.value) && <AskForm lang={lang} />}
    </>
  );
  const next = nextSet !== null
    ? { href: tonightHref(lang, { ...query, set: nextSet }), label: dict.more }
    : query.set > 0
      ? { href: tonightHref(lang, { ...query, set: 0 }), label: dict.restart }
      : null;

  if (picks.length === 0)
    return (
      <>
        <Message title={dict.emptyTitle} body={dict.emptyBody}>
          {next && <Link href={next.href} className={primary}>{next.label}</Link>}
          <Link href={tonightHref(lang, { on: [], set: 0 })} className={`${secondary} hover:bg-ink hover:text-ground`}>{dict.reset}</Link>
        </Message>
        {controls}
      </>
    );

  return (
    <Tonight
      key={picks.map((film) => film.id).join()}
      picks={picks}
      lang={lang}
      controls={controls}
      more={next}
      together={togetherReady()}
    />
  );
}

export default async function Page({ searchParams }: PageProps<"/[lang]">) {
  const lang = await getLang();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="field-blue wait min-h-[calc(100dvh-13rem)] bg-field" />}>
      <Picks lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}
