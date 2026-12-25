import { SERVICES_COOKIE, TIME_COOKIE } from "@/lib/cookies";
import { t, type Lang } from "@/lib/i18n";
import { MOODS, SERIES_TIMES, SERVICES, TIMES, tonightHref, type SeriesQuery, type TonightQuery } from "@/lib/query";
import { Chip, ChipGroup } from "./chip";

type Props = { lang: Lang } & ({ kind: "film"; query: TonightQuery } | { kind: "series"; query: SeriesQuery });

export function Controls({ lang, kind, query }: Props) {
  const { filters, series } = t(lang);
  const to = (change: Partial<TonightQuery | SeriesQuery>) => tonightHref(lang, { ...query, set: 0, ...change } as TonightQuery, kind === "series" ? "/series" : "");
  const toggle = (id: string) => (query.on.includes(id) ? query.on.filter((s) => s !== id) : [...query.on, id]);

  return (
    <section aria-label={kind === "series" ? series.title : t(lang).tonight.title} className="grid gap-x-10 gap-y-6 border-b border-line bg-panel px-4 py-6 sm:px-8 lg:grid-cols-[2fr_3fr_3fr]">
      <ChipGroup label={filters.time}>
        {kind === "series" ? (
          SERIES_TIMES.map((time) => (
            <Chip key={time} href={to({ time })} remember={[TIME_COOKIE, [time]]} active={query.time === time}>{series.times[time]}</Chip>
          ))
        ) : (
          <>
            {TIMES.map((time) => (
              <Chip key={time} href={to({ time })} active={query.time === time}>{filters.times[time]}</Chip>
            ))}
            <Chip href={to({ time: undefined })} active={!query.time}>{filters.any}</Chip>
          </>
        )}
      </ChipGroup>
      <ChipGroup label={filters.mood}>
        {MOODS.map((mood) => (
          <Chip key={mood} href={to({ mood })} active={query.mood === mood}>{filters.moods[mood]}</Chip>
        ))}
        <Chip href={to({ mood: undefined })} active={!query.mood}>{filters.any}</Chip>
      </ChipGroup>
      <ChipGroup label={filters.on}>
        {SERVICES.map(({ id, name }) => (
          <Chip key={id} href={to({ on: toggle(id) })} remember={[SERVICES_COOKIE, toggle(id)]} active={query.on.includes(id)}>{name}</Chip>
        ))}
        <Chip href={to({ on: [] })} remember={[SERVICES_COOKIE, []]} active={query.on.length === 0}>{filters.any}</Chip>
      </ChipGroup>
    </section>
  );
}
