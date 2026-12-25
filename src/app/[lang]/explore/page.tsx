import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Chip, ChipGroup } from "@/components/chip";
import { FilmGrid, GridSkeleton } from "@/components/film-grid";
import { Poster } from "@/components/poster";
import { secondary } from "@/lib/styles";
import { SearchForm } from "@/components/search-form";
import { GENRES, t, TV_GENRES, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { href, KINDS, parseExplore, parseKind, SORTS, type ExploreQuery, type Kind } from "@/lib/query";
import { searchPeople, type PersonCard } from "@/lib/person";
import { getExplore, type FilmCard } from "@/lib/tmdb";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).nav.explore };
}

function Nothing({ lang }: { lang: Lang }) {
  const dict = t(lang).explore;
  return (
    <div className="py-8">
      <h2 className="board text-3xl uppercase">{dict.empty}</h2>
      <p className="mt-3 text-lg text-muted">{dict.emptyBody}</p>
    </div>
  );
}

const PREVIEW = 10;

/** Baris ringkas di atas film, supaya mencari nama orang langsung ketemu tanpa menggeser hasil judul jauh ke bawah. */
function People({ people, lang }: { people: PersonCard[]; lang: Lang }) {
  const dict = t(lang);
  if (people.length === 0) return null;
  return (
    <section aria-labelledby="orang" className="mt-8">
      <h2 id="orang" className="board mb-4 text-3xl uppercase">{dict.explore.people}</h2>
      <ul className="grid gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {people.map(({ id, name, photo, department }) => (
          <li key={id}>
            <Link href={`/${lang}/person/${id}`} className="group flex items-center gap-4 bg-panel pr-3">
              <Poster src={photo} title="" sizes="64px" className="h-20 w-14 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-semibold group-hover:underline">{name}</span>
                <span className="block text-sm text-muted">{dict.person.departments[department] ?? dict.person.crew}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Pencarian memeriksa film, serial, dan orang sekaligus, jadi pengguna tidak perlu tahu jenisnya lebih dulu. */
async function SearchResults({ lang, q }: { lang: Lang; q: string }) {
  const dict = t(lang).explore;
  const [people, ...found] = await Promise.all([
    searchPeople(q),
    ...KINDS.map(async (kind) => ({ kind, ...(await getExplore(lang, { kind, q, sort: "populer", page: 1 })) })),
  ]);
  const same = (films: FilmCard[]) => films.some((film) => film.title.toLowerCase() === q.toLowerCase());
  const filled = found.filter(({ films }) => films.length > 0);
  // Serial naik ke atas hanya bila judulnya persis dan tidak ada film dengan judul itu.
  if (filled.length > 1 && !same(filled[0].films) && same(filled[1].films)) filled.reverse();
  // Judul yang persis sama biasanya yang dicari, jadi nama orang turun ke bawah.
  const titleFirst = filled.some(({ films }) => same(films)) && !people.some((person) => person.name.toLowerCase() === q.toLowerCase());
  const all = (kind: Kind) => href(`/${lang}/explore`, { q, kind });

  return (
    <div className="px-4 pt-8 sm:px-8 sm:pt-12">
      <h1 className="board text-5xl uppercase wrap-break-word sm:text-7xl">{dict.results} “{q}”</h1>
      <div className="mt-6 max-w-xl lg:hidden">
        <SearchForm key={q} lang={lang} initial={q} />
      </div>
      <Link href={`/${lang}/explore`} className="mt-4 inline-block py-2 font-semibold underline">{dict.clear}</Link>
      {!titleFirst && <People people={people} lang={lang} />}
      {filled.length + people.length === 0 && <Nothing lang={lang} />}
      {filled.map(({ kind, films, pages }) => (
        <section key={kind} aria-labelledby={kind} className="mt-10">
          <h2 id={kind} className="board mb-5 text-4xl uppercase">{dict.kinds[kind]}</h2>
          <FilmGrid films={films.slice(0, PREVIEW)} lang={lang} kind={kind} />
          {(films.length > PREVIEW || pages > 1) && <Link href={all(kind)} className={`${secondary} mt-8 hover:bg-ink hover:text-ground`}>{dict.allOf[kind]}</Link>}
        </section>
      ))}
      {titleFirst && <People people={people} lang={lang} />}
    </div>
  );
}

async function Results({ lang, searchParams }: { lang: Lang; searchParams: PageProps<"/[lang]/explore">["searchParams"] }) {
  const params = await searchParams;
  const query = parseExplore(params);
  const { q, sort, genre } = query;
  const dict = t(lang).explore;
  if (q && !parseKind(params)) return <SearchResults lang={lang} q={q} />;

  const { films, page, pages } = await getExplore(lang, query);
  // Film adalah jenis bawaan saat menjelajah, tetapi pencarian tanpa jenis berarti keduanya.
  const kind = query.kind === "film" && !q ? undefined : query.kind;
  const to = (change: Partial<ExploreQuery>) => href(`/${lang}/explore`, q ? { q, kind, ...change } : { kind, sort, genre, ...change });

  return (
    <div className="px-4 pt-8 sm:px-8 sm:pt-12">
      <h1 className="board text-5xl uppercase wrap-break-word sm:text-7xl">{q ? `${dict.results} “${q}”` : query.kind === "series" ? dict.seriesTitle : dict.title}</h1>
      <div className="mt-6 max-w-xl lg:hidden">
        <SearchForm key={q} lang={lang} initial={q} />
      </div>
      {q ? (
        <Link href={href(`/${lang}/explore`, { q })} className="mt-4 inline-block py-2 font-semibold underline">{dict.both}</Link>
      ) : (
        <div className="mt-8 grid gap-6">
          <ChipGroup label={dict.kind}>
            {KINDS.map((item) => (
              <Chip key={item} href={href(`/${lang}/explore`, { kind: item === "film" ? undefined : item, sort })} active={query.kind === item}>{dict.kinds[item]}</Chip>
            ))}
          </ChipGroup>
          <ChipGroup label={dict.sort}>
            {SORTS.map((item) => (
              <Chip key={item} href={to({ sort: item, genre: item === "tren" ? undefined : genre })} active={sort === item}>{dict.sorts[item]}</Chip>
            ))}
          </ChipGroup>
          <ChipGroup label={dict.genre}>
            <Chip href={to({ genre: undefined })} active={!genre}>{dict.all}</Chip>
            {Object.entries(query.kind === "series" ? TV_GENRES : GENRES).map(([id, name]) => (
              <Chip key={id} href={to({ genre: Number(id), sort: sort === "tren" ? "populer" : sort })} active={genre === Number(id)}>{name[lang]}</Chip>
            ))}
          </ChipGroup>
        </div>
      )}

      <div className="mt-10">
        {films.length > 0 ? <FilmGrid films={films} lang={lang} kind={query.kind} /> : <Nothing lang={lang} />}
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
