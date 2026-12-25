import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";
import type { Film, Named } from "@/lib/tmdb";

function Offers({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="grid gap-x-6 border-b border-line py-3 sm:grid-cols-[8rem_1fr]">
      <dt className="font-semibold">{label}</dt>
      <dd>{names.join(", ")}</dd>
    </div>
  );
}

/** Sinopsis, fakta, dan tempat menonton; sama untuk film dan serial. */
export function TitleDetails({ item, facts, lang }: {
  item: Pick<Film, "overview" | "overviewInEnglish" | "offers">;
  facts: (readonly [label: string, value: React.ReactNode])[];
  lang: Lang;
}) {
  const dict = t(lang).film;
  const { offers } = item;
  const available = [offers.stream, offers.free, offers.rent, offers.buy].some((list) => list.length > 0);
  return (
    <div className="grid gap-x-16 gap-y-12 px-4 pt-12 sm:px-8 lg:grid-cols-[1fr_minmax(20rem,30%)]">
      <div>
        <p className="max-w-[65ch] text-lg leading-relaxed">{item.overview || dict.noOverview}</p>
        {item.overviewInEnglish && <p className="mt-3 text-sm text-muted">{dict.englishOverview}</p>}
        <dl className="mt-8 border-t border-line">
          {facts.filter(([, value]) => value).map(([label, value]) => (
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
  );
}

/** Nama yang membuka halaman karyanya. */
export function People({ people, lang }: { people: Named[]; lang: Lang }) {
  if (people.length === 0) return null;
  return (
    <span className="-my-2.5 flex flex-wrap gap-x-5">
      {people.map(({ id, name }) => (
        <Link key={id} href={`/${lang}/person/${id}`} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:decoration-2">{name}</Link>
      ))}
    </span>
  );
}

export const longDate = (date: string, lang: Lang) =>
  date && new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
