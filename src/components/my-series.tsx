"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { fit } from "@/lib/episodes";
import { t, type Lang } from "@/lib/i18n";
import { unfollow, useFollowingOrNull, type Following } from "@/lib/my-series";
import { EndTime } from "./clock";
import { Poster } from "./poster";

function Tonight({ entry, lang, minutes }: { entry: Following; lang: Lang; minutes: number }) {
  const { count, total } = fit(entry.ahead, minutes);
  if (count === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 font-semibold">
      <span>{t(lang).series.count(count)}</span>
      <EndTime runtime={total} lang={lang} />
    </span>
  );
}

/**
 * Serial yang sedang diikuti, paling atas di halaman Serial. Isinya hanya ada di perangkat,
 * jadi server menyediakan `expected` tempat kosong supaya baliho di bawahnya tidak bergeser.
 */
export function ContinueSeries({ lang, minutes, expected }: { lang: Lang; minutes: number; expected: number }) {
  const dict = t(lang).series;
  const entries = useFollowingOrNull()?.filter((e) => !e.hidden && !e.done).slice(0, 3);
  if ((entries?.length ?? expected) === 0) return null;
  return (
    <section aria-labelledby="lanjut" className="border-b border-line px-4 py-5 sm:px-8">
      <h2 id="lanjut" className="board text-3xl uppercase">{dict.continue}</h2>
      <ul className="mt-4 grid gap-x-8 gap-y-3 lg:grid-cols-3">
        {entries?.map((entry) => (
          <li key={entry.id}>
            <Link href={`/${lang}/series/${entry.id}`} className="grid h-24 grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-4 bg-panel pr-3 hover:bg-ink hover:text-ground">
              <Poster src={entry.poster} title="" sizes="64px" className="h-24 w-16" />
              <span className="min-w-0">
                <span className="board block truncate text-2xl uppercase">{entry.title}</span>
                <span className="mt-1 block">{dict.at(entry.season, entry.episode)}</span>
                <Tonight entry={entry} lang={lang} minutes={minutes} />
              </span>
            </Link>
          </li>
        )) ?? Array.from({ length: expected }, (_, i) => <li key={i} className="wait h-24 bg-line" />)}
      </ul>
    </section>
  );
}

/** Semua serial di perangkat ini, untuk halaman Watchlist. */
export function SeriesRows({ entries, lang }: { entries: Following[]; lang: Lang }) {
  const dict = t(lang);
  const groups = [
    [dict.series.mine, entries.filter((e) => !e.hidden && !e.done)],
    [dict.series.finished, entries.filter((e) => !e.hidden && e.done)],
    [dict.series.hiddenList, entries.filter((e) => e.hidden)],
  ] as const;
  return groups.map(([title, list]) => list.length > 0 && (
    <section key={title} className="mt-12">
      <h2 className="board text-3xl uppercase">{title}</h2>
      <ul className="mt-4 border-t border-line">
        {list.map((entry) => (
          <li key={entry.id} className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 border-b border-line sm:gap-x-6">
            <Poster src={entry.poster} title="" sizes="64px" className="h-24 w-16" />
            <div className="min-w-0 py-3">
              <Link href={`/${lang}/series/${entry.id}`} className="board text-2xl uppercase hover:underline">{entry.title}</Link>
              <p className="mt-1 text-muted">{[entry.year, !entry.hidden && !entry.done && dict.series.at(entry.season, entry.episode)].filter(Boolean).join(" · ")}</p>
              {entry.hidden && <button type="button" onClick={() => unfollow(entry.id)} className="py-2 font-semibold underline">{dict.list.unhide}</button>}
            </div>
            {!entry.hidden && (
              <button type="button" onClick={() => unfollow(entry.id)} aria-label={`${dict.list.remove} ${entry.title}`} title={dict.list.remove} className="grid size-11 place-items-center hover:bg-ink hover:text-ground">
                <X className="size-5" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  ));
}
