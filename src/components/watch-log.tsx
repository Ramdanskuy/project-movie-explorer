"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { dayOf, isDay, monthsOf, report } from "@/lib/log";
import { forgetMonth, useFollowingOrNull } from "@/lib/my-series";
import { MAX_GENRE_TITLES } from "@/lib/query";
import { primary, secondary } from "@/lib/styles";
import { setWatched, useWatchlistOrNull, type Entry } from "@/lib/watchlist";
import { Message } from "./message";
import { Poster } from "./poster";

const noon = (day: string) => new Date(`${day}T12:00:00`);
const step = "grid size-12 place-items-center border-2 border-ink hover:bg-ink hover:text-ground disabled:pointer-events-none disabled:opacity-40";
const row = "grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line sm:gap-x-6";

/** Genre yang paling sering, setelah ada cukup judul untuk dibandingkan. */
function TopGenres({ lang, film, series }: { lang: Lang; film: number[]; series: number[] }) {
  const [found, setFound] = useState<{ key: string; genres: string[] } | null>(null);
  const key = JSON.stringify({ lang, film: film.slice(0, MAX_GENRE_TITLES), series: series.slice(0, MAX_GENRE_TITLES) });
  const enough = film.length + series.length >= 3;
  useEffect(() => {
    if (!enough) return;
    const abort = new AbortController();
    fetch("/api/genres", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal: abort.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((genres: string[]) => setFound({ key, genres }))
      .catch(() => {}); // Tanpa genre, catatannya tetap lengkap.
    return () => abort.abort();
  }, [key, enough]);
  if (!enough) return null;
  const genres = found?.key === key ? found.genres : [];
  return <p className="mt-3 min-h-7 text-lg">{genres.length > 0 && <>{t(lang).log.genres} <strong>{genres.join(", ")}</strong></>}</p>;
}

function FilmRow({ entry, lang }: { entry: Entry; lang: Lang }) {
  const dict = t(lang);
  const words = dict.log;
  /** Tanggal hari ini selama tanggalnya sedang diubah. */
  const [today, setToday] = useState<string | null>(null);
  const editing = today !== null;
  const id = useId();

  function save(form: FormData) {
    const day = form.get("day");
    if (isDay(day)) setWatched(entry.id, day);
    setToday(null);
  }

  return (
    <li className={row}>
      <Poster src={entry.poster} title="" sizes="64px" className="h-24 w-16" />
      <div className="min-w-0 py-3">
        <Link href={`/${lang}/film/${entry.id}`} className="board text-2xl uppercase hover:underline">{entry.title}</Link>
        <p className="mt-1 text-muted">{[entry.year, entry.runtime ? `${entry.runtime} ${dict.film.minutes}` : dict.film.unknownRuntime].filter(Boolean).join(" · ")}</p>
      </div>
      <button type="button" aria-expanded={editing} onClick={() => setToday(editing ? null : dayOf(Date.now()))} className="min-h-11 text-right font-semibold underline">
        {entry.watched ? (
          <>
            <span className="sr-only">{words.changeDate(entry.title)}: </span>
            {new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }).format(noon(entry.watched))}
          </>
        ) : (
          <>{words.addDate}<span className="sr-only"> {entry.title}</span></>
        )}
      </button>
      {editing && (
        <form action={save} className="col-span-3 flex flex-wrap items-end gap-3 pt-3 pb-5">
          <div>
            <label htmlFor={id} className="mb-1.5 block font-semibold">{words.date}</label>
            <input id={id} name="day" type="date" required min="1900-01-01" max={today} defaultValue={entry.watched ?? today} className="h-12 border-2 border-ink bg-panel px-3" />
          </div>
          <button type="submit" className={primary}>{words.save}</button>
          {entry.watched && (
            <button type="button" onClick={() => setWatched(entry.id, undefined)} className={`${secondary} hover:bg-ink hover:text-ground`}>{words.noDate}</button>
          )}
        </form>
      )}
    </li>
  );
}

/** Film dan episode yang ditonton, per bulan. Isinya hanya ada di perangkat, jadi semuanya disusun di browser. */
export function WatchLog({ lang }: { lang: Lang }) {
  const dict = t(lang);
  const words = dict.log;
  const films = useWatchlistOrNull();
  const series = useFollowingOrNull();
  const [picked, setPicked] = useState<string | null>(null);
  const [unfolded, setUnfolded] = useState<boolean | null>(null);
  if (!films || !series) return <div role="status" aria-label={dict.loading} className="min-h-[calc(100dvh-13rem)]" />;

  const months = monthsOf(films, series);
  const undated = films.filter((f) => f.seen && !f.watched);
  if (months.length === 0 && undated.length === 0)
    return (
      <Message title={words.emptyTitle} body={words.emptyBody}>
        <Link href={`/${lang}`} className={primary}>{dict.list.emptyAction}</Link>
      </Message>
    );

  // Bulan yang dipilih bisa hilang saat tanggal film terakhirnya diubah.
  const at = Math.max(months.indexOf(picked ?? ""), 0);
  const month = months[at];
  const now = month ? report(films, series, month) : null;
  const year = month?.slice(0, 4);
  const whole = year && months.filter((m) => m.startsWith(year)).length > 1 ? report(films, series, year) : null;

  return (
    <div className="px-4 pt-8 sm:px-8 sm:pt-12">
      <h1 className="board text-5xl uppercase sm:text-7xl">{words.title}</h1>

      {now && (
        <section aria-labelledby="bulan" className="mt-8">
          <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-5">
            <button type="button" className={step} disabled={at >= months.length - 1} onClick={() => setPicked(months[at + 1])} aria-label={words.older}><ChevronLeft className="size-6" aria-hidden /></button>
            <h2 id="bulan" aria-live="polite" className="board text-center text-3xl uppercase sm:min-w-[9em] sm:text-4xl">
              {new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" }).format(noon(`${month}-01`))}
            </h2>
            <button type="button" className={step} disabled={at === 0} onClick={() => setPicked(months[at - 1])} aria-label={words.newer}><ChevronRight className="size-6" aria-hidden /></button>
          </div>
          <p className="board mt-8 text-5xl text-balance uppercase sm:text-7xl">{words.duration(now.minutes)}</p>
          <p className="mt-3 text-lg font-semibold">{words.counts(now.films.length, now.episodes)}</p>
          <TopGenres lang={lang} film={now.films.map((f) => f.id)} series={now.series.map(({ entry }) => entry.id)} />
          {whole && <p className="mt-1 text-muted">{words.year(year!)} {words.counts(whole.films.length, whole.episodes)}, {words.duration(whole.minutes)}.</p>}

          <ul className="mt-8 border-t border-line">
            {now.films.map((entry) => <FilmRow key={entry.id} entry={entry} lang={lang} />)}
            {now.series.map(({ entry, episodes, minutes }) => (
              <li key={`serial-${entry.id}`} className={row}>
                <Poster src={entry.poster} title="" sizes="64px" className="h-24 w-16" />
                <div className="min-w-0 py-3">
                  <Link href={`/${lang}/series/${entry.id}`} className="board text-2xl uppercase hover:underline">{entry.title}</Link>
                  <p className="mt-1 text-muted">{[dict.series.count(episodes), minutes > 0 && words.duration(minutes)].filter(Boolean).join(" · ")}</p>
                </div>
                <button type="button" onClick={() => forgetMonth(entry.id, month)} aria-label={words.forget(entry.title)} title={words.forget(entry.title)} className="grid size-11 place-items-center hover:bg-ink hover:text-ground">
                  <X className="size-5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {undated.length > 0 && (
        <details className="mt-12" open={unfolded ?? !now} onToggle={(event) => setUnfolded(event.currentTarget.open)}>
          <summary className="board cursor-pointer py-2 text-3xl uppercase">{words.undated} ({undated.length})</summary>
          <p className="mt-2 max-w-[65ch] text-muted">{words.undatedNote}</p>
          <ul className="mt-4 border-t border-line">
            {undated.map((entry) => <FilmRow key={entry.id} entry={entry} lang={lang} />)}
          </ul>
        </details>
      )}
      <p className="mt-10 max-w-[65ch] text-sm text-muted">{words.note}</p>
    </div>
  );
}
