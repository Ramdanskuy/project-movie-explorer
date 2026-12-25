import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Chip, ChipGroup } from "@/components/chip";
import { FilmGrid, GridSkeleton } from "@/components/film-grid";
import { secondary } from "@/lib/styles";
import { SearchForm } from "@/components/search-form";
import { GENRES, t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { href, parseExplore, SORTS, type ExploreQuery } from "@/lib/query";
import { getExplore } from "@/lib/tmdb";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).explore.title };
}

async function Results({ lang, searchParams }: { lang: Lang; searchParams: PageProps<"/[lang]/explore">["searchParams"] }) {
  const query = parseExplore(await searchParams);
  const { q, sort, genre } = query;
  const { films, page, pages } = await getExplore(lang, query);
  const dict = t(lang).explore;
  const to = (change: Partial<ExploreQuery>) => href(`/${lang}/explore`, q ? { q, ...change } : { sort, genre, ...change });

  return (
    <div className="px-4 pt-8 sm:px-8 sm:pt-12">
      <h1 className="board text-5xl uppercase wrap-break-word sm:text-7xl">{q ? `${dict.results} “${q}”` : dict.title}</h1>
      <div className="mt-6 max-w-xl lg:hidden">
        <SearchForm key={q} lang={lang} initial={q} />
      </div>
      {q ? (
        <Link href={`/${lang}/explore`} className="mt-4 inline-block py-2 font-semibold underline">{dict.clear}</Link>
      ) : (
        <div className="mt-8 grid gap-6">
          <ChipGroup label={dict.sort}>
            {SORTS.map((item) => (
              <Chip key={item} href={to({ sort: item, genre: item === "tren" ? undefined : genre })} active={sort === item}>{dict.sorts[item]}</Chip>
            ))}
          </ChipGroup>
          <ChipGroup label={dict.genre}>
            <Chip href={to({ genre: undefined })} active={!genre}>{dict.all}</Chip>
            {Object.entries(GENRES).map(([id, name]) => (
              <Chip key={id} href={to({ genre: Number(id), sort: sort === "tren" ? "populer" : sort })} active={genre === Number(id)}>{name[lang]}</Chip>
            ))}
          </ChipGroup>
        </div>
      )}

      <div className="mt-10">
        {films.length > 0 ? (
          <FilmGrid films={films} lang={lang} />
        ) : (
          <div className="py-8">
            <h2 className="board text-3xl uppercase">{dict.empty}</h2>
            <p className="mt-3 text-lg text-muted">{dict.emptyBody}</p>
          </div>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label={dict.page} className="mt-12 flex flex-wrap items-center gap-4">
          {page > 1 && <Link href={to({ page: page - 1 })} className={`${secondary} hover:bg-ink hover:text-ground`}>{dict.prev}</Link>}
          <p className="tabular-nums">{dict.page} {page} / {pages}</p>
          {page < pages && <Link href={to({ page: page + 1 })} className={`${secondary} hover:bg-ink hover:text-ground`}>{dict.next}</Link>}
        </nav>
      )}
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/[lang]/explore">) {
  const lang = await getLang();
  return (
    <Suspense fallback={<GridSkeleton label={t(lang).loading} />}>
      <Results lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}
