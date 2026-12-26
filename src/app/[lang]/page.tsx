import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { AskForm } from "@/components/ask-form";
import { Message } from "@/components/message";
import { Tonight } from "@/components/tonight";
import { Controls } from "@/components/tonight-controls";
import { ACCESS_COOKIE, isAllowed } from "@/lib/access";
import { DISLIKED_COOKIE, LIKED_COOKIE, parseIds, SKIP_COOKIE, SERVICES_COOKIE } from "@/lib/cookies";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { parseTonight, tonightHref } from "@/lib/query";
import { togetherReady } from "@/lib/room";
import { primary, secondary } from "@/lib/styles";
import { getTonightFor } from "@/lib/taste";

async function Picks({ lang, searchParams }: { lang: Lang; searchParams: PageProps<"/[lang]">["searchParams"] }) {
  const jar = await cookies();
  const query = parseTonight(await searchParams, parseIds(jar.get(SERVICES_COOKIE)?.value));
  const ids = (cookie: string) => parseIds(jar.get(cookie)?.value).map(Number);
  const rated = { liked: ids(LIKED_COOKIE), disliked: ids(DISLIKED_COOKIE) };
  const { picks, next: nextSet } = await getTonightFor(lang, query, new Set(ids(SKIP_COOKIE)), rated);
  const dict = t(lang).tonight;
  const controls = (
    <>
      <Controls lang={lang} kind="film" query={query} />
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
