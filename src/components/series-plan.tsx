"use client";

import { Bookmark, BookmarkCheck, Check } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { readCookie, TIME_COOKIE, writeIds } from "@/lib/cookies";
import { AHEAD, fit, LONGEST, sum, type Episode } from "@/lib/episodes";
import { t, type Lang } from "@/lib/i18n";
import { findFollowing, follow, refresh, restore, unfollow, useFollowingOrNull, type Following } from "@/lib/my-series";
import { parseSeriesTime, SERIES_TIMES, type SeriesTime } from "@/lib/query";
import type { Series } from "@/lib/series";
import { field, secondary, titleSize } from "@/lib/styles";
import { Backdrop } from "./backdrop";
import { EndTime, TimeBoard } from "./clock";
import { SeriesTaste } from "./list-buttons";
import { NewStamp } from "./my-series";
import { Poster } from "./poster";

const useRememberedTime = () => useSyncExternalStore(() => () => {}, () => parseSeriesTime(readCookie(TIME_COOKIE)), () => parseSeriesTime(undefined));

type Loaded = Record<number, Episode[] | "failed">;
const ROWS = 12;

/** Mencari episode berikutnya. Setelah akhir musim, lanjut ke musim berikutnya; setelah musim terakhir, `done`. */
function locate(at: Pick<Following, "season" | "episode">, seasons: number[], loaded: Loaded) {
  let { season, episode } = at;
  for (;;) {
    const episodes = loaded[season];
    if (!Array.isArray(episodes)) return { season, episodes: [], index: -1, done: false };
    const index = episodes.findIndex((e) => e.n >= episode);
    if (index >= 0) return { season, episodes, index, done: false };
    const next = seasons.find((n) => n > season);
    if (next === undefined) return { season, episodes, index: -1, done: true };
    season = next;
    episode = 0;
  }
}

type Slot = { season: number; n: number; minutes: number | null };

/** Episode berikutnya secara berurutan, melewati batas musim bila sisa musimnya pendek. `missing` adalah musim yang masih perlu dimuat. */
function lineUp({ season, episodes, index }: ReturnType<typeof locate>, seasons: number[], loaded: Loaded): { slots: Slot[]; missing?: number } {
  const slots: Slot[] = [];
  if (index < 0) return { slots };
  for (let list = episodes.slice(index); ; ) {
    for (const { n, minutes } of list) slots.push({ season, n, minutes });
    const next = seasons.find((n) => n > season);
    if (next === undefined || slots.length >= AHEAD || sum(slots.map((s) => s.minutes)) >= LONGEST) break;
    const more = loaded[next];
    if (more === undefined) return { slots, missing: next };
    if (more === "failed") break;
    season = next;
    list = more;
  }
  return { slots: slots.slice(0, AHEAD) };
}

/** `airs` adalah tanggal tayang episode berikutnya yang sudah siap dibaca. */
export function SeriesPlan({ series, lang, airs, children }: { series: Series; lang: Lang; airs: string | null; children: React.ReactNode }) {
  const { series: dict, film, filters, list, tonight, error } = t(lang);
  const { first, seasons } = series;
  const entries = useFollowingOrNull();
  const entry = entries?.find((e) => e.id === series.id && !e.hidden);
  const remembered = useRememberedTime();
  const [picked, setTime] = useState<SeriesTime | null>(null);
  const time = picked ?? remembered;
  const [loaded, setLoaded] = useState<Loaded>({ [first.number]: first.episodes });
  const [view, setView] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [undo, setUndo] = useState<{ before: Following | undefined; text: string } | null>(null);

  const place = locate(entry ?? { season: first.number, episode: 0 }, seasons, loaded);
  const shown = view ?? place.season;
  const { slots, missing: upcoming } = lineUp(place, seasons, loaded);
  const next = slots[0];
  const ahead = slots.map((s) => s.minutes);
  const { count, total } = fit(ahead, Number(time));
  const nothing = first.episodes.length === 0 && seasons.length <= 1;

  const ready = entries !== null && loaded[place.season] !== undefined && upcoming === undefined;
  const missing = [place.season, upcoming, shown].find((n) => n !== undefined && loaded[n] === undefined);
  useEffect(() => {
    if (missing === undefined) return;
    const abort = new AbortController();
    fetch(`/api/series/${series.id}/${missing}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.json() : "failed"))
      .catch(() => "failed")
      .then((episodes: Episode[] | "failed") => !abort.signal.aborted && setLoaded((old) => ({ ...old, [missing]: episodes })));
    return () => abort.abort();
  }, [missing, series.id]);

  // Episode baru bisa tayang sejak kunjungan terakhir, jadi catatan di perangkat disamakan dengan data terbaru.
  const latest = ready && (place.done || next) ? JSON.stringify({ season: place.season, episode: next?.n ?? entry?.episode, ahead, done: place.done }) : null;
  const news = Boolean(entry?.news);
  const finished = Boolean(entry?.done);
  const noted = entry && JSON.stringify({ season: entry.season, episode: entry.episode, ahead: entry.ahead, done: Boolean(entry.done) });
  useEffect(() => {
    if (!latest || !noted || latest === noted) return;
    // Data halaman ini bisa lebih lama daripada pemeriksaan yang menemukan episode baru.
    if (place.done && news) return;
    refresh(series.id, { ...JSON.parse(latest), ...(finished && !place.done && { news: "dilihat" }) });
  }, [latest, noted, series.id, place.done, news, finished]);

  const change = (text: string, action: () => void) => {
    setUndo({ before: findFollowing(series.id), text });
    action();
  };

  function watched(n: number) {
    const last = slots[n - 1];
    // Bila itu episode terakhir musimnya, `locate` meneruskan ke musim berikutnya.
    const target = slots[n] ?? { season: last.season, n: last.n + 1 };
    setView(null);
    setShowAll(false);
    change(dict.marked, () => follow(series, { season: target.season, episode: target.n, ahead: ahead.slice(n) }, { episodes: n, minutes: sum(ahead.slice(0, n)) }));
  }

  const episodes = loaded[shown];
  const current = shown === place.season ? place.index : -1;
  const start = showAll ? 0 : Math.max(0, current - 1);
  const rows = Array.isArray(episodes) ? episodes.slice(start, showAll ? undefined : start + ROWS) : [];
  const Icon = entry ? BookmarkCheck : Bookmark;
  const step = Math.max(count, 1);
  // Rencana malam ini, dikelompokkan per musim.
  const parts = seasons.flatMap((season) => {
    const own = slots.slice(0, step).filter((s) => s.season === season);
    return own.length > 0 ? [dict.range(season, own[0].n, own[own.length - 1].n)] : [];
  });

  return (
    <>
      <div className={`${field(series.id)} relative isolate bg-field text-on-field md:grid md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)]`}>
        <div className="relative flex flex-col justify-between gap-8 px-4 py-6 sm:px-8 sm:py-9">
          <Backdrop src={series.backdrop} />
          <div>
            <h1 className={`board max-w-[14ch] uppercase wrap-break-word ${titleSize(series.title)}`}>{series.title}</h1>
            <p className="mt-4 text-lg font-semibold">
              {[series.year, dict.seasons(seasons.length), series.rating ? `${film.rating} ${series.rating.toFixed(1)} (${series.votes.toLocaleString(lang)} ${film.votes})` : film.unrated].filter(Boolean).join(" · ")}
            </p>
            {/* Sebelum catatan di perangkat terbaca, posisinya belum pasti. */}
            <div aria-live="polite" className={`mt-5 min-h-16 ${ready ? "" : "invisible"}`}>
              {nothing || place.done ? (
                <>
                  <p className="text-2xl font-bold">{nothing ? dict.nothing : dict.allDone}</p>
                  {!(place.done && series.ended) && <p className="mt-1 text-lg">{airs ? dict.airs(airs) : dict.allDoneBody}</p>}
                </>
              ) : next ? (
                <>
                  {news && <NewStamp lang={lang} className="mb-2 inline-block" />}
                  {count > 0 && <p className="text-2xl font-bold">{dict.fits(count)}</p>}
                  <p className={count > 0 ? "mt-1 text-lg" : "text-2xl font-bold"}>{parts.join(dict.then)}</p>
                  {count === 0 && <p className="mt-1 text-lg">{next.minutes ? dict.tooLong(next.minutes) : dict.unknown}</p>}
                </>
              ) : (
                <p className="text-lg">{dict.failed}</p>
              )}
            </div>
          </div>
          {next && (
            <div className="grid gap-5">
              <TimeBoard runtime={total || next.minutes} lang={lang} />
              <div role="group" aria-label={filters.time}>
                <p aria-hidden className="mb-1.5 font-semibold">{filters.time}</p>
                <div className="flex flex-wrap gap-2">
                  {SERIES_TIMES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={time === option}
                      onClick={() => {
                        setTime(option);
                        writeIds(TIME_COOKIE, [option]);
                      }}
                      className="min-h-11 border-2 border-on-field px-3.5 font-semibold hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field"
                    >
                      {dict.times[option]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {next && (
              <button type="button" onClick={() => watched(step)} className="inline-flex min-h-12 items-center gap-2 bg-act px-5 font-bold text-on-act hover:bg-on-field hover:text-field">
                <Check className="size-5" aria-hidden />
                {dict.watched(step)}
              </button>
            )}
            <button
              type="button"
              aria-pressed={Boolean(entry)}
              onClick={() => change(entry ? dict.removed : "", () => (entry ? unfollow(series.id) : follow(series, { season: place.season, episode: next?.n ?? 1, ahead })))}
              className={`${secondary} hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field`}
            >
              <Icon className="size-5" aria-hidden />
              {entry ? list.saved : list.save}
            </button>
            <p role="status" className="flex w-full items-center gap-3 font-semibold empty:hidden">
              {undo?.text && (
                <>
                  {undo.text}
                  <button type="button" className="min-h-11 font-bold underline" onClick={() => { restore(series.id, undo.before); setUndo(null); }}>{tonight.undo}</button>
                </>
              )}
            </p>
          </div>
          <SeriesTaste id={series.id} title={series.title} lang={lang} onField />
        </div>
        <Poster src={series.poster} title={series.title} sizes="(min-width: 768px) 30vw, 100vw" eager className="aspect-2/3 w-full md:aspect-auto md:h-full" />
      </div>

      {children}

      {!nothing && (
        <section aria-labelledby="episode" className="px-4 pt-16 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div>
              <h2 id="episode" className="board text-4xl uppercase">{dict.episodes}</h2>
              <p className="mt-2 text-muted">{dict.pick}</p>
            </div>
            {seasons.length > 1 && (
              <label className="flex items-center gap-3 font-semibold">
                {dict.season}
                <select
                  value={shown}
                  onChange={(event) => {
                    setView(Number(event.target.value));
                    setShowAll(false);
                  }}
                  className="h-12 border-2 border-ink bg-panel px-3"
                >
                  {seasons.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
          </div>

          {episodes === undefined && <p role="status" className="wait mt-6 text-lg">{dict.loading}</p>}
          {episodes === "failed" && (
            <p role="alert" className="mt-6 flex flex-wrap items-center gap-4 text-lg">
              {dict.failed}
              <button type="button" className="min-h-11 font-bold underline" onClick={() => setLoaded((old) => Object.fromEntries(Object.entries(old).filter(([n]) => Number(n) !== shown)))}>{error.retry}</button>
            </p>
          )}
          <ol className="mt-5 border-t border-line">
            {rows.map((episode, i) => {
              const index = start + i;
              const turn = slots.slice(0, count).findIndex((s) => s.season === shown && s.n === episode.n);
              const planned = turn >= 0;
              const seen = entry && (place.done || shown < place.season || (current >= 0 && index < current));
              return (
                <li key={episode.n} className="border-b border-line">
                  <button
                    type="button"
                    aria-current={index === current ? "true" : undefined}
                    onClick={() => change("", () => follow(series, { season: shown, episode: episode.n, ahead: [] }))}
                    className={`${field(series.id)} grid min-h-16 w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 text-left hover:bg-panel sm:gap-x-6 ${planned ? "bg-field text-on-field hover:bg-field" : ""}`}
                  >
                    <span className="board text-3xl tabular-nums">{episode.n}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{episode.name || `${dict.episode} ${episode.n}`}</span>
                      <span className={planned ? "" : "text-muted"}>{episode.minutes ? `${episode.minutes} ${film.minutes}` : film.unknownRuntime}</span>
                    </span>
                    <span className="text-right font-semibold">
                      {planned ? (
                        <EndTime runtime={sum(ahead.slice(0, turn + 1))} lang={lang} />
                      ) : seen ? (
                        <Check className="size-5 text-muted" role="img" aria-label={list.seen} />
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {Array.isArray(episodes) && rows.length < episodes.length && (
            <button type="button" onClick={() => setShowAll(true)} className={`${secondary} mt-6 hover:bg-ink hover:text-ground`}>{dict.showAll(episodes.length)}</button>
          )}
        </section>
      )}
    </>
  );
}
