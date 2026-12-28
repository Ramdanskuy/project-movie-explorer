"use client";

import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RefreshCw, ThumbsDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { renewIds, SERVICES_COOKIE } from "@/lib/cookies";
import { field, primary, secondary, titleSize } from "@/lib/styles";
import { t, type Lang } from "@/lib/i18n";
import type { Pick } from "@/lib/tmdb";
import { hideSeries, syncSeries, useFollowing } from "@/lib/my-series";
import type { Kind } from "@/lib/query";
import { hideEntry, syncSkipped, useWatchlist } from "@/lib/watchlist";
import { Backdrop } from "./backdrop";
import { EndTime, TimeBoard } from "./clock";
import { FollowButton, SaveButton, SeenStamp } from "./list-buttons";
import { Message } from "./message";
import { Poster } from "./poster";
import { TogetherButton } from "./together-button";

function Headline({ film, lang, active }: { film: Pick; lang: Lang; active: boolean }) {
  const { film: dict, series } = t(lang);
  const { plan } = film;
  const length = plan ? `${series.seasons(plan.seasons)} · ${series.each(plan.each)}` : film.runtime && `${film.runtime} ${dict.minutes}`;
  const Title = active ? "h1" : "p";
  return (
    <div className={active ? "" : "invisible"} aria-hidden={!active}>
      <Title id={active ? "judul" : undefined} className={`board max-w-[14ch] text-balance uppercase wrap-break-word ${titleSize(film.title)}`}>{film.title}</Title>
      <p className="mt-4 text-lg font-semibold">
        {[film.year, length, film.rating && `${dict.rating} ${film.rating.toFixed(1)}`, film.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
      </p>
      {film.services.length > 0 && <p className="mt-1 text-lg">{film.services.slice(0, 3).join(", ")}</p>}
      {plan && <p className="mt-4 text-2xl font-bold">{series.fits(plan.count)}</p>}
      {film.reason && <p className="mt-4 max-w-[46ch] text-xl font-semibold text-pretty">{film.reason}</p>}
    </div>
  );
}

const square = "grid size-12 place-items-center";

export function Tonight({ kind = "film", picks, lang, controls, more, together, filter }: {
  kind?: Kind;
  picks: Pick[];
  lang: Lang;
  controls: React.ReactNode;
  more: { href: string; label: string } | null;
  together: boolean;
  /** Pilihan waktu, suasana, dan layanan, supaya judul tambahan di ruang nonton bareng ikut mematuhinya. */
  filter?: string;
}) {
  const dict = t(lang);
  const isSeries = kind === "series";
  const words = isSeries ? { ...dict.tonight, ...dict.series.tonight } : dict.tonight;
  const [view, setView] = useState<{ index: number; previous: number | null }>({ index: 0, previous: null });
  const [playing, setPlaying] = useState(true);
  const [onScreen, setOnScreen] = useState(true);
  const [undo, setUndo] = useState<{ index: number; restore: () => void } | null>(null);
  const top = useRef<HTMLElement>(null);
  const films = useWatchlist();
  const following = useFollowing();
  // Nomor film dan serial di TMDB bisa sama, jadi daftarnya tidak dicampur.
  const hidden = new Set((isSeries ? following : films).filter((e) => e.hidden).map((e) => e.id));
  // Film yang disembunyikan tetap di `picks` supaya urutan warna film lain tidak ikut bergeser.
  const visible = picks.map((_, i) => i).filter((i) => !hidden.has(picks[i].id));
  const index = visible.find((i) => i >= view.index) ?? visible[0] ?? 0;
  const { previous } = view;
  const film = picks[index];
  const several = visible.length > 1;
  const auto = several && playing;
  const beside = (step: 1 | -1) => visible[(visible.indexOf(index) + step + visible.length) % visible.length];
  const upcoming = beside(1);
  // Gambar film berikutnya ikut dimuat supaya sudah siap saat gilirannya tiba.
  const loaded = several ? [index, upcoming] : [index];
  const show = (next: number) => setView({ index: next, previous: index });
  const stop = () => setPlaying(false);

  function hide() {
    const restore = isSeries ? hideSeries(film) : hideEntry(film);
    if (several) show(upcoming);
    setUndo({ index, restore });
  }
  function bringBack() {
    if (!undo) return;
    undo.restore();
    show(undo.index);
    stop();
    setUndo(null);
  }

  useEffect(() => {
    renewIds(SERVICES_COOKIE);
    syncSkipped();
    syncSeries();
  }, []);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(timer);
  }, [undo]);

  const watch = useCallback((section: HTMLElement) => {
    top.current = section;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const notice = (
    <div role="status" className="fixed inset-x-4 z-20 max-sm:top-3 sm:right-auto sm:bottom-4 sm:left-8">
      {undo && (
        <p className="flex items-center justify-between gap-4 bg-ink py-1.5 pr-1.5 pl-4 text-ground">
          <span><strong>{picks[undo.index].title}</strong> {words.hidden}</span>
          <button type="button" onClick={bringBack} className="min-h-11 shrink-0 px-3 font-bold underline hover:bg-ground hover:text-ink">{words.undo}</button>
        </p>
      )}
    </div>
  );

  if (visible.length === 0)
    return (
      <>
        <Message title={words.goneTitle} body={words.goneBody}>
          {more && <Link href={more.href} className={primary}>{more.label}</Link>}
        </Message>
        {controls}
        {notice}
      </>
    );

  return (
    <>
      <section ref={watch} aria-labelledby="judul" className={`${field(index)} relative isolate overflow-hidden bg-field text-on-field md:grid md:min-h-[min(38rem,calc(100dvh-13rem))] md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)]`}>
        <div className="relative flex flex-col justify-between gap-8 px-4 py-6 sm:px-8 sm:py-9">
          {loaded.map((i) => <Backdrop key={picks[i].id} src={picks[i].backdrop} hidden={i !== index} />)}
          {/* Semua judul ditumpuk di sel yang sama supaya tinggi baliho tetap saat film berganti. */}
          <div aria-live={auto ? "off" : "polite"} className="grid *:[grid-area:1/1]">
            {picks.map((item, i) => <Headline key={item.id} film={item} lang={lang} active={i === index} />)}
          </div>
          <div data-hold onClick={stop} className="grid grid-cols-[14.5rem_1fr] gap-x-4 sm:grid-cols-[17rem_1fr] md:block">
            <TimeBoard runtime={film.runtime} lang={lang} quiet={auto} />
            <div className="relative -mr-4 h-full max-h-80 min-h-44 max-[350px]:hidden sm:-mr-8 md:hidden">
              {loaded.map((i) => (
                <Poster key={picks[i].id} src={picks[i].poster} title={picks[i].title} sizes="(min-width: 768px) 1px, 40vw" eager className={`absolute! inset-0 ${i === index ? "" : "invisible"}`} />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {several && (
              <div className="flex">
                <button type="button" onClick={() => show(beside(-1))} aria-label={words.previous} title={words.previous} className={`${square} bg-act text-on-act hover:bg-on-field hover:text-field`}>
                  <ChevronLeft className="size-6" aria-hidden />
                </button>
                <button type="button" onClick={() => show(upcoming)} className="ml-0.5 inline-flex min-h-12 items-center gap-1 bg-act pr-3 pl-5 font-bold text-on-act hover:bg-on-field hover:text-field">
                  {words.next}
                  <ChevronRight className="size-6" aria-hidden />
                </button>
                <button type="button" onClick={() => setPlaying(!playing)} aria-label={playing ? words.pause : words.play} title={playing ? words.pause : words.play} className={`${square} ml-3 border-2 border-current hover:bg-on-field hover:text-field motion-reduce:hidden`}>
                  {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
                </button>
              </div>
            )}
            <div data-hold onClick={stop} className="flex flex-wrap gap-3">
              <Link href={`/${lang}/${kind}/${film.id}`} prefetch={true} className={`${secondary} hover:bg-on-field hover:text-field`}>
                {words.detail}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
              {film.plan ? <FollowButton series={film} plan={film.plan} lang={lang} /> : <SaveButton film={film} lang={lang} />}
            </div>
            <button type="button" data-hold onClick={hide} aria-label={words.hide} title={words.hide} className={`${secondary} hover:bg-on-field hover:text-field max-sm:px-3`}>
              <ThumbsDown className="size-5" aria-hidden />
              <span className="max-sm:hidden">{words.hide}</span>
            </button>
          </div>
        </div>
        <div className="relative max-md:hidden">
          {loaded.map((i) => (
            <Poster key={picks[i].id} src={picks[i].poster} title={picks[i].title} sizes="(min-width: 768px) 30vw, 1px" eager className={`size-full ${i === index ? "" : "invisible absolute! inset-0"}`} />
          ))}
          {!isSeries && <SeenStamp id={film.id} lang={lang} />}
        </div>
        {several && (
          <span key={`waktu-${index}`} aria-hidden data-paused={!playing || !onScreen} onAnimationEnd={() => show(upcoming)} className="countdown absolute inset-x-0 bottom-0 h-1.5 bg-act" />
        )}
        {previous !== null && (
          <span key={`${previous}-${index}`} aria-hidden className={`repaint ${field(previous)} pointer-events-none absolute inset-0 [--old:var(--field)]`}>
            <i /><i /><i /><i />
          </span>
        )}
      </section>

      {controls}

      <section aria-labelledby="lain" className="px-4 pt-14 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <h2 id="lain" className="board text-4xl uppercase">{words.list}</h2>
          {together && several && <TogetherButton kind={kind} ids={visible.map((i) => picks[i].id)} lang={lang} filter={filter} />}
        </div>
        <ol className="mt-5 border-t border-line">
          {picks.map((item, i) => !hidden.has(item.id) && (
            <li key={item.id} className="border-b border-line">
              <button
                type="button"
                aria-current={i === index ? "true" : undefined}
                onClick={() => {
                  if (i !== index) show(i);
                  stop();
                  top.current?.scrollIntoView({ behavior: "smooth" });
                }}
                className={`${field(i)} group grid w-full grid-cols-[4rem_1fr] items-center gap-x-4 text-left hover:bg-field hover:text-on-field aria-[current=true]:bg-field aria-[current=true]:text-on-field sm:grid-cols-[4rem_1fr_12rem_9rem] sm:gap-x-6`}
              >
                <Poster src={item.poster} title="" sizes="64px" className="h-24 w-16" />
                <span className="min-w-0 py-3 sm:contents">
                  <span className="block min-w-0">
                    <span className="board block text-2xl uppercase">{item.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted group-hover:text-current group-aria-[current=true]:text-current">
                      {[item.year, item.genres[0]].filter(Boolean).join(" · ")}
                      {!isSeries && <SeenStamp id={item.id} lang={lang} small />}
                    </span>
                  </span>
                  <span className="hidden truncate sm:block">{item.services[0]}</span>
                  <span className="mt-1 flex gap-x-3 font-semibold sm:mt-0 sm:block sm:pr-4 sm:text-right">
                    <span className="block tabular-nums">{item.plan ? dict.series.count(item.plan.count) : item.runtime ? `${item.runtime} ${dict.film.minutes}` : dict.film.unknownRuntime}</span>
                    <EndTime runtime={item.runtime} lang={lang} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {more && (
          <Link href={more.href} className={`${secondary} mt-6 hover:bg-ink hover:text-ground`}>
            <RefreshCw className="size-5" aria-hidden />
            {more.label}
          </Link>
        )}
      </section>
      {notice}
    </>
  );
}
