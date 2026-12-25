"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, Check, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import type { Votes } from "@/lib/room";
import { field, primary, secondary } from "@/lib/styles";
import type { Pick } from "@/lib/tmdb";
import { Backdrop } from "./backdrop";
import { TimeBoard } from "./clock";
import { SaveButton } from "./list-buttons";
import { Message } from "./message";
import { Poster } from "./poster";

const POLL = 4000;

function ShareButton({ lang }: { lang: Lang }) {
  const dict = t(lang).together;
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const [link, setLink] = useState("");

  async function share() {
    const url = location.origin + location.pathname;
    setLink(url);
    // Menu bagikan dipakai di HP; di laptop menyalin tautan lebih cepat.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: dict.name, text: dict.preview, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 4000);
    } catch {
      setState("manual");
    }
  }

  return (
    <div>
      <button type="button" onClick={share} className={primary}>
        {state === "copied" ? <Check className="size-5" aria-hidden /> : <Share2 className="size-5" aria-hidden />}
        <span aria-live="polite">{state === "copied" ? dict.copied : dict.share}</span>
      </button>
      {state === "manual" && <p className="mt-3 break-all">{dict.copyThis} <strong className="select-all">{link}</strong></p>}
    </div>
  );
}

export function Together({ films, lang, code, initial, initialMine }: {
  films: Pick[];
  lang: Lang;
  code: string;
  initial: Votes;
  initialMine: number[];
}) {
  const dict = t(lang);
  const words = dict.together;
  const [others, setOthers] = useState(initial);
  const [mine, setMine] = useState(initialMine);
  const [problem, setProblem] = useState<"unsent" | "full" | "closed" | null>(null);
  // Pilihan yang belum sampai ke server. Hanya satu kiriman berjalan sekaligus, dan yang terakhir selalu menang.
  const unsent = useRef<number[] | null>(null);
  const busy = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      do {
        const ids = unsent.current;
        const res = await fetch(`/api/together/${code}`, ids ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) } : undefined);
        if (res.status === 404) return setProblem("closed");
        if (res.status === 409) {
          unsent.current = null;
          setMine([]);
          return setProblem("full");
        }
        if (!res.ok) throw new Error(String(res.status));
        setOthers(await res.json());
        if (ids) {
          if (unsent.current === ids) unsent.current = null;
          setProblem(null);
        }
      } while (unsent.current);
    } catch {
      // Pembacaan yang gagal cukup diulang; suara yang gagal perlu diberitahukan.
      if (unsent.current) setProblem("unsent");
    } finally {
      busy.current = false;
    }
  }, [code]);

  const closed = problem === "closed";
  useEffect(() => {
    if (closed) return;
    const tick = () => document.visibilityState === "visible" && void sync();
    const timer = setInterval(tick, POLL);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [sync, closed]);

  function toggle(id: number) {
    // Dua ketukan cepat bisa terjadi sebelum layar digambar ulang, jadi mulai dari pilihan yang paling baru.
    const now = unsent.current ?? mine;
    const next = now.includes(id) ? now.filter((m) => m !== id) : [...now, id];
    setMine(next);
    unsent.current = next;
    void sync();
  }

  if (closed)
    return (
      <Message title={words.closedTitle} body={words.closedBody}>
        <Link href={`/${lang}`} className={primary}>{dict.list.emptyAction}</Link>
      </Message>
    );

  const count = (id: number) => (others.others[id] ?? 0) + (mine.includes(id) ? 1 : 0);
  const voters = others.voters + (mine.length > 0 ? 1 : 0);
  const most = Math.max(...films.map((film) => count(film.id)));
  const top = most > 0 ? films.filter((film) => count(film.id) === most) : [];
  const leader = top.length > 0 ? top.reduce((best, film) => ((film.rating ?? 0) > (best.rating ?? 0) ? film : best)) : null;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="bareng" className="px-4 py-8 sm:px-8 sm:py-12">
        <h1 id="bareng" className="board text-5xl uppercase sm:text-6xl">{words.title}</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted">{words.body}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <ShareButton lang={lang} />
          <p aria-live="polite" className="font-semibold">
            {voters === 0 ? words.nobody : `${voters} ${voters === 1 ? words.voter : words.voters}`}
          </p>
        </div>
        <p role="status" className="mt-3 text-sm text-muted">{problem ? <strong className="text-base text-ink">{words[problem]}</strong> : words.note}</p>

        <ul className="mt-6 border-t border-line">
          {films.map((film, i) => {
            const chosen = mine.includes(film.id);
            const votes = count(film.id);
            return (
              <li key={film.id} className="border-b border-line">
                <button
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => toggle(film.id)}
                  className={`${field(i)} grid w-full scroll-mb-24 grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-4 text-left hover:bg-panel aria-pressed:bg-field aria-pressed:text-on-field`}
                >
                  <span className="relative self-stretch">
                    <Poster src={film.poster} title="" sizes="64px" className="h-full min-h-24 w-16" />
                    {leader?.id === film.id && <span className="board absolute inset-x-0 bottom-0 bg-[#ffc814] py-1 text-center text-xs text-[#10142b] uppercase">{words.leading}</span>}
                  </span>
                  <span className="min-w-0 py-3">
                    <span className="board block text-2xl uppercase wrap-break-word">{film.title}</span>
                    <span className={`mt-1 block ${chosen ? "" : "text-muted"}`}>
                      {[film.year, film.runtime && `${film.runtime} ${dict.film.minutes}`, film.genres[0], film.services[0]].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 pr-3 sm:pr-4">
                    <span className="board text-3xl tabular-nums" aria-label={`${votes} ${votes === 1 ? words.vote : words.votes}`}>{votes}</span>
                    <span aria-hidden className="grid size-8 place-items-center border-2 border-current">{chosen && <Check className="size-5" strokeWidth={3} />}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Di HP hasilnya ada di bawah daftar. Bilah ini menempel di tepi bawah layar selama daftarnya terlihat. */}
        {leader && (
          <a
            href="#hasil"
            className={`${field(films.indexOf(leader))} sticky bottom-0 z-1 -mx-4 -mb-8 flex min-h-16 items-center gap-4 border-t-2 border-ground bg-field px-4 py-3 text-on-field sm:-mx-8 sm:-mb-12 sm:px-8 lg:hidden`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {top.length > 1 ? words.tied : words.leading} · {most} {words.of} {voters} {voters === 1 ? words.person : words.people}
              </span>
              <span className="board mt-1 block truncate text-xl uppercase">{leader.title}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 font-semibold">
              {words.result}
              <ArrowDown className="size-5" aria-hidden />
            </span>
          </a>
        )}
      </section>

      {leader ? (
        <section id="hasil" aria-labelledby="teratas" className={`${field(films.indexOf(leader))} relative isolate bg-field text-on-field`}>
          <div className="relative flex flex-col gap-8 px-4 py-8 sm:px-8 sm:py-12 lg:sticky lg:top-0 lg:min-h-[calc(100dvh-4rem)] lg:justify-between">
            <Backdrop key={leader.id} src={leader.backdrop} />
            <div aria-live="polite">
              <p className="text-lg font-semibold">{words.leading} · {most} {most === 1 ? words.vote : words.votes}</p>
              <h2 id="teratas" className="board mt-3 max-w-[14ch] text-[3rem] text-balance uppercase wrap-break-word sm:text-[4rem]">{leader.title}</h2>
              <p className="mt-4 text-lg font-semibold">
                {[leader.year, leader.runtime && `${leader.runtime} ${dict.film.minutes}`, leader.rating && `${dict.film.rating} ${leader.rating.toFixed(1)}`, leader.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}
              </p>
              {leader.services.length > 0 && <p className="mt-1 text-lg">{leader.services.slice(0, 3).join(", ")}</p>}
              {top.length > 1 && <p className="mt-4 max-w-[46ch] font-semibold">{words.tie}</p>}
            </div>
            <TimeBoard runtime={leader.runtime} lang={lang} />
            <div className="flex flex-wrap gap-3">
              <Link href={`/${lang}/film/${leader.id}`} className={`${secondary} hover:bg-on-field hover:text-field`}>
                {dict.tonight.detail}
                <ArrowRight className="size-5" aria-hidden />
              </Link>
              <SaveButton film={leader} lang={lang} />
            </div>
          </div>
        </section>
      ) : (
        <section className="field-blue bg-field px-4 py-8 text-on-field sm:px-8 sm:py-12">
          <h2 className="board text-[3rem] uppercase sm:text-[4rem]">{words.waitingTitle}</h2>
          <p className="mt-4 max-w-[40ch] text-lg">{words.waitingBody}</p>
        </section>
      )}
    </div>
  );
}
