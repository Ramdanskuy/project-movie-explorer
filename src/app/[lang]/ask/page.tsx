import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AskForm } from "@/components/ask-form";
import { Message } from "@/components/message";
import { Tonight } from "@/components/tonight";
import { ACCESS_COOKIE, accessFor, askReady, isAllowed } from "@/lib/access";
import { ask } from "@/lib/ask";
import { parseIds, SERVICES_COOKIE, SKIP_COOKIE } from "@/lib/cookies";
import { GENRES, isLang, t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { href, SERVICES } from "@/lib/query";
import { togetherReady } from "@/lib/room";
import { primary, secondary } from "@/lib/styles";
import { readRated } from "@/lib/taste";
import type { Wish } from "@/lib/tmdb";

type Params = PageProps<"/[lang]/ask">["searchParams"];

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).ask.link, robots: { index: false } };
}

async function unlock(form: FormData) {
  "use server";
  const lang = isLang(form.get("lang")) ? form.get("lang") : "id";
  const access = accessFor(String(form.get("code") ?? ""));
  if (access)
    (await cookies()).set(ACCESS_COOKIE, access, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 365 * 86_400,
      path: "/",
    });
  redirect(access ? `/${lang}/ask` : `/${lang}/ask?wrong=1`);
}

function Locked({ lang, wrong }: { lang: Lang; wrong: boolean }) {
  const dict = t(lang).ask;
  return (
    <Message title={dict.link} body={dict.locked}>
      <form action={unlock} className="w-full max-w-md">
        <input type="hidden" name="lang" value={lang} />
        <label htmlFor="kode" className="mb-2 block font-semibold">{dict.code}</label>
        <div className="flex gap-3">
          <input
            id="kode"
            name="code"
            type="password"
            required
            autoComplete="current-password"
            aria-invalid={wrong}
            aria-describedby={wrong ? "kode-salah" : undefined}
            className="h-12 min-w-0 flex-1 border-2 border-ink bg-panel px-3 text-lg"
          />
          <button type="submit" className={primary}>{dict.enter}</button>
        </div>
        {wrong && <p id="kode-salah" role="alert" className="mt-3 font-semibold">{dict.wrong}</p>}
      </form>
    </Message>
  );
}

function summary(lang: Lang, wish: Wish) {
  const dict = t(lang);
  const genre = (id: number) => GENRES[id][lang];
  const language = wish.language && new Intl.DisplayNames([lang], { type: "language" }).of(wish.language);
  const parts = [
    ...wish.genres.map(genre),
    wish.like && `${dict.ask.like} ${wish.like}`,
    wish.person,
    language && `${dict.language.toLowerCase()} ${language}`,
    wish.maxMinutes && `${dict.ask.upTo} ${wish.maxMinutes} ${dict.film.minutes}`,
    wish.fromYear && `${dict.ask.from} ${wish.fromYear}`,
    wish.toYear && `${dict.ask.until} ${wish.toYear}`,
    wish.avoid.length > 0 && `${dict.ask.without} ${wish.avoid.map(genre).join(", ")}`,
    ...SERVICES.filter((s) => wish.on.includes(s.id)).map((s) => s.name),
  ].filter(Boolean);
  return parts.join(" · ") || dict.ask.anything;
}

async function Result({ lang, q, not }: { lang: Lang; q: string; not: string[] }) {
  // Next.js menyiapkan halaman lebih awal; AI baru boleh dipanggil saat ada permintaan sungguhan.
  await connection();
  const jar = await cookies();
  const skip = new Set([...parseIds(jar.get(SKIP_COOKIE)?.value), ...not].map(Number));
  const on = SERVICES.map((s) => s.id).filter((id) => parseIds(jar.get(SERVICES_COOKIE)?.value).includes(id));
  const answer = await ask(lang, q, on, skip, readRated(jar, "film"));
  const dict = t(lang).ask;
  const understood = "wish" in answer && (
    <p className="mt-4 max-w-[80ch]"><strong>{dict.understood}:</strong> {summary(lang, answer.wish)}</p>
  );

  if (answer.kind !== "picks")
    return (
      <>
        <Message title={dict[answer.kind].title} body={dict[answer.kind].body}>
          <Link href={`/${lang}`} className={`${secondary} hover:bg-ink hover:text-ground`}>{dict.back}</Link>
        </Message>
        <AskForm lang={lang} initial={q}>{understood}</AskForm>
      </>
    );

  const seen = [...not, ...answer.picks.map((film) => film.id)].slice(-60);
  return (
    <Tonight
      picks={answer.picks}
      lang={lang}
      together={togetherReady()}
      controls={
        <AskForm lang={lang} initial={q}>
          {understood}
          {answer.reach !== "mine" && (answer.reach === "all" || answer.wish.on.length > 0) && <p className="mt-2 max-w-[80ch]">{dict.relaxed[answer.reach]}</p>}
        </AskForm>
      }
      more={{ href: href(`/${lang}/ask`, { q, not: seen.join(".") }), label: dict.more }}
    />
  );
}

async function Content({ lang, searchParams }: { lang: Lang; searchParams: Params }) {
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  if (!isAllowed((await cookies()).get(ACCESS_COOKIE)?.value)) return <Locked lang={lang} wrong={text("wrong") !== ""} />;

  const dict = t(lang).ask;
  const q = text("q").trim().slice(0, 200);
  const not = parseIds(text("not")).filter((id) => /^\d{1,9}$/.test(id)).slice(-60);
  if (q.length < 3)
    return (
      <>
        <h1 className="board px-4 pt-12 pb-8 text-5xl uppercase sm:px-8 sm:pt-20 sm:text-7xl">{dict.title}</h1>
        <AskForm lang={lang}>
          <ul className="mt-5 flex flex-wrap gap-2">
            {dict.examples.map((example) => (
              <li key={example}>
                <Link href={href(`/${lang}/ask`, { q: example })} prefetch={false} className="inline-flex min-h-11 items-center border-2 border-line px-3.5 py-2 font-semibold hover:border-ink">{example}</Link>
              </li>
            ))}
          </ul>
        </AskForm>
      </>
    );

  // Kunci baru membuat layar tunggu tampil lagi untuk setiap permintaan.
  return (
    <Suspense key={`${q}|${not.join()}`} fallback={<Waiting label={dict.choosing} />}>
      <Result lang={lang} q={q} not={not} />
    </Suspense>
  );
}

function Waiting({ label }: { label: string }) {
  return (
    <div role="status" className="field-blue min-h-[calc(100dvh-13rem)] bg-field px-4 py-6 text-on-field sm:px-8 sm:py-9">
      <p className="board wait text-[3rem] uppercase sm:text-[4.5rem]">{label}</p>
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/[lang]/ask">) {
  const lang = await getLang();
  if (!askReady()) notFound();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="min-h-[calc(100dvh-13rem)]" />}>
      <Content lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}
