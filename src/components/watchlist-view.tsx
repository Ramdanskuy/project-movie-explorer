"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { t, type Lang } from "@/lib/i18n";
import { isWanted, removeEntry, saveEntry, toggleWanted, useWatchlist, type Entry } from "@/lib/watchlist";
import { useFollowing } from "@/lib/my-series";
import { useSync } from "@/lib/sync";
import { EndTime } from "./clock";
import { FilmTaste, SeenStamp } from "./list-buttons";
import { Message } from "./message";
import { primary } from "@/lib/styles";
import { SeriesRows } from "./my-series";
import { SyncPanel } from "./sync-panel";
import { Poster } from "./poster";

function Rows({ title, note, entries, lang }: { title: string; note?: string; entries: Entry[]; lang: Lang }) {
  const dict = t(lang);
  if (entries.length === 0) return null;
  return (
    <section className="mt-12">
      <h2 className="board text-3xl uppercase">{title}</h2>
      {note && <p className="mt-2 max-w-[65ch] text-muted">{note}</p>}
      <ul className="mt-4 border-t border-line">
        {entries.map((entry) => {
          const done = entry.seen && !entry.again;
          return (
          <li key={entry.id} className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-4 border-b border-line sm:grid-cols-[4rem_1fr_auto_auto] sm:gap-x-6">
            <Poster src={entry.poster} title="" sizes="64px" className="h-24 w-16" />
            <div className="min-w-0 py-3">
              <Link href={`/${lang}/film/${entry.id}`} className="board text-2xl uppercase hover:underline">{entry.title}</Link>
              <p className="mt-1 flex flex-wrap gap-x-3 text-muted">
                <span>{[entry.year, entry.runtime ? `${entry.runtime} ${dict.film.minutes}` : dict.film.unknownRuntime].filter(Boolean).join(" · ")}</span>
                {isWanted(entry) && <EndTime runtime={entry.runtime} lang={lang} />}
                {entry.again && <SeenStamp id={entry.id} lang={lang} small />}
              </p>
              <button type="button" onClick={() => (entry.hidden ? removeEntry(entry.id) : saveEntry(entry, !done))} className="py-2 font-semibold underline">
                {entry.hidden ? dict.list.unhide : done ? dict.list.unmarkSeen : dict.list.markSeen}
              </button>
            </div>
            {done && (
              <div className="max-sm:col-span-3 max-sm:row-start-2 max-sm:pt-1 max-sm:pb-4">
                <FilmTaste id={entry.id} title={entry.title} lang={lang} />
              </div>
            )}
            {!entry.hidden && <button type="button" onClick={() => (entry.again ? toggleWanted(entry) : removeEntry(entry.id))} aria-label={`${dict.list.remove} ${entry.title}`} title={dict.list.remove} className="col-start-3 row-start-1 grid size-11 sm:col-start-4 place-items-center hover:bg-ink hover:text-ground">
              <X className="size-5" aria-hidden />
            </button>}
          </li>
          );
        })}
      </ul>
    </section>
  );
}

export function WatchlistView({ lang, sync, google }: { lang: Lang; sync: boolean; google: boolean }) {
  const entries = useWatchlist();
  const series = useFollowing();
  const linked = Boolean(useSync());
  const dict = t(lang).list;
  if (entries.length === 0 && series.length === 0)
    return (
      <>
        <Message title={dict.emptyTitle} body={dict.emptyBody}>
          <Link href={`/${lang}`} className={primary}>{dict.emptyAction}</Link>
        </Message>
        {sync && <SyncPanel key="sinkron" lang={lang} google={google} />}
      </>
    );
  const want = entries.filter(isWanted).sort((a, b) => (a.runtime ?? Infinity) - (b.runtime ?? Infinity));
  return (
    <>
      <div className="px-4 pt-8 sm:px-8 sm:pt-12">
        <h1 className="board text-5xl uppercase sm:text-7xl">{dict.title}</h1>
        <p className="mt-3 text-muted">{linked ? dict.noteSynced : dict.note}</p>
        <Link href={`/${lang}/watchlist/log`} className="mt-2 inline-flex min-h-11 items-center font-semibold underline">{t(lang).log.title}</Link>
        <SeriesRows entries={series} lang={lang} />
        <Rows title={dict.want} entries={want} lang={lang} />
        <Rows title={dict.done} note={entries.some((e) => e.taste) ? undefined : dict.rateNote} entries={entries.filter((e) => e.seen && !e.again)} lang={lang} />
        <Rows title={dict.hidden} entries={entries.filter((e) => e.hidden)} lang={lang} />
      </div>
      {sync && <SyncPanel key="sinkron" lang={lang} google={google} />}
    </>
  );
}
