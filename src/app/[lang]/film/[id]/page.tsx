import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Backdrop } from "@/components/backdrop";
import { TimeBoard } from "@/components/clock";
import { FilmGrid } from "@/components/film-grid";
import { SaveButton, SeenButton, SeenStamp, FilmTaste } from "@/components/list-buttons";
import { Poster } from "@/components/poster";
import { longDate, People, TitleDetails } from "@/components/title-details";
import { Trailer } from "@/components/trailer";
import { field, titleSize } from "@/lib/styles";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { getFilm, getTonight } from "@/lib/tmdb";

/**
 * Film di pilihan malam ini dibuat saat build dan disimpan di server terdekat. Film lain disusun setiap kali dikunjungi,
 * tanpa disimpan per halaman (lihat next.config.ts). Halaman ini tidak boleh membaca cookie atau searchParams.
 */
export async function generateStaticParams() {
  const { picks } = await getTonight("id", { on: [], set: 0 }, new Set());
  return picks.map(({ id }) => ({ id: String(id) }));
}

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

async function Detail({ lang, params }: { lang: Lang; params: Params }) {
  const film = await load(lang, params);
  const dict = t(lang).film;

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
          <FilmTaste id={film.id} title={film.title} lang={lang} onField />
        </div>
        <div className="relative">
          <Poster src={film.poster} title={film.title} sizes="(min-width: 768px) 30vw, 100vw" eager className="aspect-2/3 w-full" />
          <SeenStamp id={film.id} lang={lang} />
        </div>
      </div>

      <TitleDetails
        item={film}
        lang={lang}
        facts={[
          [dict.director, film.directors.length > 0 && <People people={film.directors} lang={lang} />],
          [dict.cast, film.cast.length > 0 && <People people={film.cast} lang={lang} />],
          [dict.genres, film.genres.join(", ")],
          [dict.release, longDate(film.release, lang)],
        ]}
      />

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
