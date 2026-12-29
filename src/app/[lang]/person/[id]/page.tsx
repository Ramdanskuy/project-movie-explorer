import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Backdrop } from "@/components/backdrop";
import { Chip, ChipGroup } from "@/components/chip";
import { FilmGrid, GridSkeleton } from "@/components/film-grid";
import { Poster } from "@/components/poster";
import { longDate } from "@/components/title-details";
import { parseIds, SERVICES_COOKIE, SKIP_COOKIE } from "@/lib/cookies";
import { t, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { FIELDS, getPerson, type Person, type Work } from "@/lib/person";
import { href, SERVICES } from "@/lib/query";
import { field as paint, secondary } from "@/lib/styles";
import { getPicks } from "@/lib/tmdb";

/** Hanya contoh ini yang disimpan per halaman, karena minimal satu wajib ada saat build. Sisanya seperti halaman film. */
export const generateStaticParams = () => [{ id: "525" }];

type Props = PageProps<"/[lang]/person/[id]">;
const PREVIEW = 10;

async function load(lang: Lang, params: Props["params"]) {
  const { id } = await params;
  const person = /^\d{1,9}$/.test(id) ? await getPerson(lang, Number(id)) : null;
  if (!person) notFound();
  return person;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang = await getLang();
  const { name, photo } = await load(lang, params);
  return {
    title: name,
    description: t(lang).person.description(name),
    openGraph: { title: name, images: photo ? [`https://image.tmdb.org/t/p/w780${photo}`] : [] },
  };
}

/** Isi yang bergantung pada alamat dan cookie. Di sekitarnya, halaman bisa langsung tampil dari simpanan. */
type PartProps = { person: Person; lang: Lang; searchParams: Props["searchParams"] };

async function readView(person: Person, searchParams: Props["searchParams"]) {
  const query = await searchParams;
  return { newest: query.sort === "baru", only: person.works.find(({ field }) => FIELDS.includes(field) && field === query.work) };
}

/** Film orang ini yang bisa langsung diputar, tanpa yang sudah ditonton. Layanan pengguna didahulukan. */
async function Tonight({ person, lang, searchParams }: PartProps) {
  if ((await readView(person, searchParams)).only) return null;
  const jar = await cookies();
  const skip = new Set(parseIds(jar.get(SKIP_COOKIE)?.value).map(Number));
  const on = parseIds(jar.get(SERVICES_COOKIE)?.value);
  const mine = SERVICES.filter((s) => on.includes(s.id)).map((s) => s.name.toLowerCase());
  const own = (services: string[]) => Number(services.some((name) => mine.some((m) => name.toLowerCase().includes(m))));

  const picks = (await getPicks(lang, person.watchable.filter((id) => !skip.has(id)))).filter((film) => film.services.length > 0);
  const films = picks.sort((a, b) => own(b.services) - own(a.services)).slice(0, PREVIEW);
  if (films.length === 0) return null;
  const dict = t(lang).person;
  return (
    <section aria-labelledby="malam-ini" className="px-4 pt-12 sm:px-8">
      <h2 id="malam-ini" className="board text-4xl uppercase">{dict.tonight}</h2>
      <p className="mt-2 mb-5 text-muted">{dict.tonightNote}</p>
      <FilmGrid films={films.map((film) => ({ ...film, note: film.services.join(", ") }))} lang={lang} />
    </section>
  );
}

async function Works({ person, lang, searchParams }: PartProps) {
  const { newest, only } = await readView(person, searchParams);
  const dict = t(lang).person;
  const base = `/${lang}/person/${person.id}`;
  const to = (change: { sort?: string; work?: string }) => href(base, { work: only?.field, sort: newest ? "baru" : undefined, ...change });

  return (
    <div className="px-4 pt-12 sm:px-8">
      {only && <Link href={href(base, { sort: newest ? "baru" : undefined })} className="mb-6 inline-block py-2 font-semibold underline">{dict.back(person.name)}</Link>}
      <ChipGroup label={dict.sort}>
        <Chip href={to({ sort: undefined })} active={!newest}>{dict.known}</Chip>
        <Chip href={to({ sort: "baru" })} active={newest}>{dict.newest}</Chip>
      </ChipGroup>
      {(only ? [only] : person.works).map(({ field, list }) => {
        const sorted = newest ? [...list].sort((a, b) => b.date.localeCompare(a.date)) : list;
        const shown = only ? sorted : sorted.slice(0, PREVIEW);
        return (
          <section key={field} aria-labelledby={field} className="mt-10">
            <h2 id={field} className="board mb-5 text-4xl uppercase">{field === "other" ? dict.departments[person.department] ?? dict.crew : dict.fields[field]}</h2>
            <FilmGrid films={shown.map((work) => ({ ...work, note: note(work, lang) }))} lang={lang} stamped />
            {list.length > shown.length && (
              <Link href={to({ work: field })} className={`${secondary} mt-8 hover:bg-ink hover:text-ground`}>{dict.all(list.length)}</Link>
            )}
          </section>
        );
      })}
    </div>
  );
}

async function Detail({ lang, params, searchParams }: { lang: Lang } & Pick<Props, "params" | "searchParams">) {
  const person = await load(lang, params);
  const { loading, person: dict } = t(lang);
  const parts = { person, lang, searchParams };

  return (
    <article>
      <Header person={person} lang={lang} />
      {person.watchable.length > 0 && (
        <Suspense fallback={<GridSkeleton label={loading} />}>
          <Tonight {...parts} />
        </Suspense>
      )}
      {person.works.length > 0 ? (
        <Suspense fallback={<GridSkeleton label={loading} />}>
          <Works {...parts} />
        </Suspense>
      ) : (
        <p className="px-4 pt-12 text-lg text-muted sm:px-8">{dict.empty}</p>
      )}
      {person.bio && (
        <section aria-labelledby="tentang" className="px-4 pt-16 sm:px-8">
          <h2 id="tentang" className="board mb-5 text-4xl uppercase">{dict.about(person.name)}</h2>
          <p className="max-w-[65ch] leading-relaxed whitespace-pre-line">{person.bio}</p>
          {person.bioInEnglish && <p className="mt-3 text-sm text-muted">{dict.englishBio}</p>}
        </section>
      )}
    </article>
  );
}

const note = ({ role }: Work, lang: Lang) => role && t(lang).person.as(role);

function Header({ person, lang }: { person: Person; lang: Lang }) {
  const dict = t(lang).person;
  const { born, died } = person;
  // Di HP namanya berbagi tempat dengan foto, jadi ukurannya mengikuti kata terpanjang.
  const longest = Math.max(...person.name.split(/[\s-]+/).map((word) => word.length));
  const size = longest <= 7 ? "text-[2.75rem]" : longest <= 9 ? "text-4xl" : "text-[1.75rem]";
  const life = died
    ? [born && longDate(born, lang), longDate(died, lang)].filter(Boolean).join(" – ")
    : person.age !== null && dict.age(person.age);
  return (
    <div className={`${paint(person.id)} relative isolate flex items-end gap-5 bg-field px-4 py-6 text-on-field sm:gap-10 sm:px-8 sm:py-9`}>
      <Backdrop src={person.backdrop} />
      <Poster src={person.photo} title={person.name} sizes="(min-width: 640px) 208px, 96px" eager className="aspect-2/3 w-24 shrink-0 sm:w-52" />
      <div className="min-w-0">
        <h1 className={`board max-w-[14ch] uppercase wrap-break-word sm:text-7xl xl:text-8xl ${size}`}>{person.name}</h1>
        <p className="mt-3 text-lg font-semibold">{[dict.departments[person.department] ?? dict.crew, life].filter(Boolean).join(" · ")}</p>
        {person.place && <p className="mt-1">{person.place}</p>}
      </div>
    </div>
  );
}

export default async function Page({ params, searchParams }: Props) {
  const lang = await getLang();
  return (
    <Suspense fallback={<div role="status" aria-label={t(lang).loading} className="wait min-h-dvh bg-line" />}>
      <Detail lang={lang} params={params} searchParams={searchParams} />
    </Suspense>
  );
}
