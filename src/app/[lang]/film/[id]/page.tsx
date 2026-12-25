import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Backdrop } from "@/components/backdrop";
import { TimeBoard } from "@/components/clock";
import { FilmGrid } from "@/components/film-grid";
import { SaveButton, SeenButton, SeenStamp } from "@/components/list-buttons";
import { Poster } from "@/components/poster";
import { Trailer } from "@/components/trailer";
import { field, titleSize } from "@/lib/styles";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { getFilm } from "@/lib/tmdb";

type Params = PageProps<"/[lang]/film/[id]">["params"];

async function load(lang: Lang, params: Params) {
  const { id } = await params;
  const film = /^\d{1,9}$/.test(id) ? await getFilm(lang, Number(id)) : null;
  if (!film) notFound();
  return film;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/film/[id]">): Promise<Metadata> {
  const film = await load(await getLang(), params);
  const title = film.year ? `${film.title} (${film.year})` : film.title;
  return {
    title,
    description: film.overview.slice(0, 160),
    openGraph: { title, images: film.poster ? [`https://image.tmdb.org/t/p/w780${film.poster}`] : [] },
  };
}

function Offers({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[8rem_1fr]">
      <dt className="font-semibold">{label}</dt>
      <dd>{names.join(", ")}</dd>
    </div>
  );
}

async function Detail({ lang, params }: { lang: Lang; params: Params }) {
  const film = await load(lang, params);
  const dict = t(lang).film;
  const { offers } = film;
  const available = [offers.stream, offers.free, offers.rent, offers.buy].some((list) => list.length > 0);
  const release = film.release && new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(film.release));
  const facts = [
    [dict.director, film.directors.join(", ")],
    [dict.cast, film.cast.join(", ")],
    [dict.genres, film.genres.join(", ")],
    [dict.release, release],
  ].filter(([, value]) => value);

  return (
    <article>
      <div className={`${field(film.id)} relative isolate bg-field text-on-field md:grid md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)]`}>
        <div className="relative flex flex-col justify-between gap-8 px-4 py-6 sm:px-8 sm:py-9">
          <Backdrop src={film.backdrop} />
          <div>
            <h1 className={`board max-w-[14ch] uppercase wrap-break-word ${titleSize(film.title)}`}>{film.title}</h1>
            <p className="mt-4 text-lg font-semibold">
              {[film.year, film.runtime ? `${film.runtime} ${dict.minutes}` : dict.unknownRuntime, film.rating ? `${dict.rating} ${film.rating.toFixed(1)} (${film.votes.toLocaleString(lang)} ${dict.votes})` : dict.unrated].filter(Boolean).join(" · ")}
            </p>
          </div>
          {film.runtime && <TimeBoard runtime={film.runtime} lang={lang} />}
          <div className="flex flex-wrap gap-3">
            <SaveButton film={film} lang={lang} />
            <SeenButton film={film} lang={lang} />
          </div>
        </div>
        <div className="relative">
          <Poster src={film.poster} title={film.title} sizes="(min-width: 768px) 30vw, 100vw" eager className="aspect-2/3 w-full" />
          <SeenStamp id={film.id} lang={lang} />
        </div>
      </div>

      <div className="grid gap-x-16 gap-y-12 px-4 pt-12 sm:px-8 lg:grid-cols-[1fr_minmax(20rem,30%)]">
        <div>
          <p className="max-w-[65ch] text-lg leading-relaxed">{film.overview || dict.noOverview}</p>
          {film.overviewInEnglish && <p className="mt-3 text-sm text-muted">{dict.englishOverview}</p>}
          <dl className="mt-8 border-t border-line">
            {facts.map(([label, value]) => (
              <div key={label} className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[8rem_1fr]">
                <dt className="font-semibold">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <section aria-labelledby="layanan">
          <h2 id="layanan" className="board text-3xl uppercase">{dict.where}</h2>
          {available ? (
            <>
              <dl className="mt-4 border-t border-line">
                <Offers label={dict.stream} names={offers.stream} />
                <Offers label={dict.free} names={offers.free} />
                <Offers label={dict.rent} names={offers.rent} />
                <Offers label={dict.buy} names={offers.buy} />
              </dl>
              {offers.link && <a href={offers.link} className="mt-4 inline-block py-2 font-semibold underline">{dict.openWhere}</a>}
              <p className="text-sm text-muted">{dict.justwatch}</p>
            </>
          ) : (
            <p className="mt-4 text-muted">{dict.nowhere}</p>
          )}
        </section>
      </div>

      {film.trailer && (
        <section aria-labelledby="trailer" className="px-4 pt-16 sm:px-8">
          <h2 id="trailer" className="board mb-5 text-4xl uppercase">{dict.trailerTitle}</h2>
          <Trailer videoKey={film.trailer} title={film.title} lang={lang} />
        </section>
      )}
      {film.similar.length > 0 && (
        <section aria-labelledby="serupa" className="px-4 pt-16 sm:px-8">
          <h2 id="serupa" className="board mb-5 text-4xl uppercase">{dict.similar}</h2>
          <FilmGrid films={film.similar} lang={lang} />
        </section>
      )}
    </article>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/film/[id]">) {
  const lang = await getLang();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="wait min-h-dvh bg-line" />}>
      <Detail lang={lang} params={params} />
    </Suspense>
  );
}
