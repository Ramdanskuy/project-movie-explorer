"use client";

import { Minus, Plus } from "lucide-react";
import { canStartEarlier, formatClock, moveStart, useStart } from "@/lib/clock";
import { t, type Lang } from "@/lib/i18n";

/** Jam selesai bila film dimulai pada jam yang dipilih pengguna. */
export function EndTime({ runtime, lang }: { runtime: number | null; lang: Lang }) {
  const start = useStart();
  if (!runtime) return null;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {t(lang).tonight.end} {start === null ? "--" : formatClock(start + runtime, lang)}
    </span>
  );
}

const box = "board grid h-18 min-w-34 place-items-center bg-white px-3 text-[3.25rem] text-[#10142b] tabular-nums sm:h-22 sm:min-w-44 sm:text-[4.25rem]";
const step = "grid w-12 place-items-center border-2 border-on-field hover:bg-on-field hover:text-field disabled:pointer-events-none disabled:opacity-40";

/** `quiet`: jam selesai tidak dibacakan pembaca layar, untuk baliho yang berganti sendiri. */
export function TimeBoard({ runtime, lang, quiet }: { runtime: number | null; lang: Lang; quiet?: boolean }) {
  const dict = t(lang).tonight;
  const start = useStart();
  const end = start === null || !runtime ? null : start + runtime;

  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-4">
      <div>
        <dt className="mb-1.5 font-semibold">{dict.start}</dt>
        <dd className="flex">
          <button type="button" className={`${step} border-r-0`} onClick={() => moveStart(-1)} disabled={start === null || !canStartEarlier()} aria-label={dict.earlier}>
            <Minus className="size-5" aria-hidden />
          </button>
          <span className={box} aria-live="polite">{start === null ? "--" : formatClock(start, lang)}</span>
          <button type="button" className={`${step} border-l-0`} onClick={() => moveStart(1)} disabled={start === null} aria-label={dict.later}>
            <Plus className="size-5" aria-hidden />
          </button>
        </dd>
      </div>
      {runtime && (
        <div>
          <dt className="mb-1.5 font-semibold">
            {dict.end}
            {end !== null && end >= 1440 && ` ${dict.tomorrow}`}
          </dt>
          <dd className={box} aria-live={quiet ? "off" : "polite"}>{end === null ? "--" : formatClock(end, lang)}</dd>
        </div>
      )}
    </dl>
  );
}
