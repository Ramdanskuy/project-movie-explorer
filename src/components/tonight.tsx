"use client";

import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { field, secondary, titleSize } from "@/lib/styles";
import { t, type Lang } from "@/lib/i18n";
import type { Pick } from "@/lib/tmdb";
import { EndTime, TimeBoard } from "./clock";
import { SaveButton, SeenStamp } from "./list-buttons";
import { Poster } from "./poster";

export function Tonight({ picks, lang, controls, more }: {
  picks: Pick[];
  lang: Lang;
  controls: React.ReactNode;
  more: { href: string; label: string } | null;
}) {
  const dict = t(lang);
  const [{ index, previous }, setView] = useState<{ index: number; previous: number | null }>({ index: 0, previous: null });
  const top = useRef<HTMLElement>(null);
  const film = picks[index];
  const show = (next: number) => setView({ index: next, previous: index });

  return (
    <>
      <section ref={top} aria-labelledby="judul" className={`${field(index)} relative overflow-hidden bg-field text-on-field md:grid md:min-h-[min(38rem,calc(100dvh-13rem))] md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)]`}>
        <div className="flex flex-col justify-between gap-8 px-4 py-6 sm:px-8 sm:py-9">
          <div aria-live="polite">
            <h1 id="judul" className={`board max-w-[14ch] uppercase wrap-break-word ${titleSize(film.title)}`}>{film.title}</h1>
            <p className="mt-4 text-lg font-semibold">
              {[film.year, film.runtime && `${film.runtime} ${dict.film.minutes}`, film.rating && `${dict.film.rating} ${film.rating.toFixed(1)}`, film.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
            </p>
            {film.services.length > 0 && <p className="mt-1 text-lg">{film.services.slice(0, 3).join(", ")}</p>}
          </div>
          <div className="grid grid-cols-[14.5rem_1fr] gap-x-4 sm:grid-cols-[17rem_1fr] md:block">
            <TimeBoard runtime={film.runtime} lang={lang} />
            <Poster src={film.poster} title={film.title} sizes="(min-width: 768px) 1px, 40vw" className="-mr-4 h-full max-h-80 min-h-44 max-[350px]:hidden sm:-mr-8 md:hidden" />
          </div>
          <div className="flex flex-wrap gap-3">
            {picks.length > 1 && (
              <button type="button" onClick={() => show((index + 1) % picks.length)} className="inline-flex min-h-12 items-center gap-2 bg-act px-5 font-bold text-on-act hover:bg-on-field hover:text-field">
                <RefreshCw className="size-5" aria-hidden />
                {dict.tonight.next}
              </button>
            )}
            <Link href={`/${lang}/film/${film.id}`} className={`${secondary} hover:bg-on-field hover:text-field`}>
              {dict.tonight.detail}
              <ArrowRight className="size-5" aria-hidden />
            </Link>
            <SaveButton film={film} lang={lang} />
          </div>
        </div>
        <div className="relative max-md:hidden">
          <Poster src={film.poster} title={film.title} sizes="(min-width: 768px) 30vw, 1px" eager className="size-full" />
          <SeenStamp id={film.id} lang={lang} />
        </div>
        {previous !== null && (
          <span key={`${previous}-${index}`} aria-hidden className={`repaint ${field(previous)} pointer-events-none absolute inset-0 [--old:var(--field)]`}>
            <i /><i /><i /><i />
          </span>
        )}
      </section>

      {controls}

      <section aria-labelledby="lain" className="px-4 pt-14 sm:px-8">
        <h2 id="lain" className="board text-4xl uppercase">{dict.tonight.list}</h2>
        <ol className="mt-5 border-t border-line">
          {picks.map((item, i) => (
            <li key={item.id} className="border-b border-line">
              <button
                type="button"
                aria-current={i === index ? "true" : undefined}
                onClick={() => {
                  if (i !== index) show(i);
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
                      <SeenStamp id={item.id} lang={lang} small />
                    </span>
                  </span>
                  <span className="hidden truncate sm:block">{item.services[0]}</span>
                  <span className="mt-1 flex gap-x-3 font-semibold sm:mt-0 sm:block sm:pr-4 sm:text-right">
                    <span className="block tabular-nums">{item.runtime ? `${item.runtime} ${dict.film.minutes}` : dict.film.unknownRuntime}</span>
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
    </>
  );
}
