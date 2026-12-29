import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FilmGrid } from "@/components/film-grid";
import { SeriesPlan } from "@/components/series-plan";
import { longDate, People, TitleDetails } from "@/components/title-details";
import { Trailer } from "@/components/trailer";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { getSeries, getTonightSeries } from "@/lib/series";

/** Sama seperti halaman film: hanya pilihan malam ini yang disimpan, dan tidak boleh membaca cookie. */
export async function generateStaticParams() {
  const { picks } = await getTonightSeries("id", { time: "120", on: [], set: 0 }, new Set());
  return picks.map(({ id }) => ({ id: String(id) }));
}

type Params = PageProps<"/[lang]/series/[id]">["params"];

async function load(lang: Lang, params: Params) {
  const { id } = await params;
  const series = /^\d{1,9}$/.test(id) ? await getSeries(lang, Number(id)) : null;
  if (!series) notFound();
  return series;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/series/[id]">): Promise<Metadata> {
  const series = await load(await getLang(), params);
  const title = series.year ? `${series.title} (${series.year})` : series.title;
  return {
    title,
    description: series.overview.slice(0, 160),
    openGraph: { title, images: series.poster ? [`https://image.tmdb.org/t/p/w780${series.poster}`] : [] },
  };
}

async function Detail({ lang, params }: { lang: Lang; params: Params }) {
  const series = await load(lang, params);
  const { film, series: dict } = t(lang);

  return (
    <article>
      <SeriesPlan series={series} lang={lang} airs={series.upcoming && (longDate(series.upcoming, lang) || null)}>
        <TitleDetails
          item={series}
          lang={lang}
          facts={[
            [dict.creators, series.creators.length > 0 && <People people={series.creators} lang={lang} />],
            [film.cast, series.cast.length > 0 && <People people={series.cast} lang={lang} />],
            [film.genres, series.genres.join(", ")],
            [dict.firstAired, longDate(series.release, lang)],
          ]}
        />
      </SeriesPlan>
      {series.trailer && (
        <section aria-labelledby="trailer" className="px-4 pt-16 sm:px-8">
          <h2 id="trailer" className="board mb-5 text-4xl uppercase">{film.trailerTitle}</h2>
          <Trailer videoKey={series.trailer} title={series.title} lang={lang} />
        </section>
      )}
      {series.similar.length > 0 && (
        <section aria-labelledby="serupa" className="px-4 pt-16 sm:px-8">
          <h2 id="serupa" className="board mb-5 text-4xl uppercase">{dict.similar}</h2>
          <FilmGrid films={series.similar} lang={lang} kind="series" />
        </section>
      )}
    </article>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/series/[id]">) {
  const lang = await getLang();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="wait min-h-dvh bg-line" />}>
      <Detail lang={lang} params={params} />
    </Suspense>
  );
}
