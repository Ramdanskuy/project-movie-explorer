"use client";

import { Bookmark, BookmarkCheck, Eye, EyeOff } from "lucide-react";
import { t, type Lang } from "@/lib/i18n";
import { secondary } from "@/lib/styles";
import { follow, hasStarted, rateSeries, unfollow, useFollowing } from "@/lib/my-series";
import type { Pick, Plan } from "@/lib/tmdb";
import { TASTES, type Taste } from "@/lib/sync-items";
import { isWanted, rate, removeEntry, saveEntry, toggleWanted, useWatchlist, type Entry } from "@/lib/watchlist";

type Props = { film: Omit<Entry, "seen">; lang: Lang };

export function SaveButton({ film, lang }: Props) {
  const dict = t(lang).list;
  const saved = useWatchlist().some((e) => e.id === film.id && isWanted(e));
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button type="button" aria-pressed={saved} onClick={() => toggleWanted(film)} className={`${secondary} hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field`}>
      <Icon className="size-5" aria-hidden />
      {saved ? dict.saved : dict.save}
    </button>
  );
}

/** Menyimpan serial berarti mengikutinya mulai dari episode pertama. Yang sudah berjalan hanya ditampilkan posisinya, supaya tidak terhapus. */
export function FollowButton({ series, plan, lang }: { series: Pick; plan: Plan; lang: Lang }) {
  const { list: dict, series: words } = t(lang);
  const entry = useFollowing().find((e) => e.id === series.id);
  if (entry && hasStarted(entry)) return <p className="flex min-h-12 items-center font-semibold">{entry.done ? words.allDone : words.yours(entry.season, entry.episode)}</p>;
  const saved = entry !== undefined && !entry.hidden;
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button type="button" aria-pressed={saved} onClick={() => (saved ? unfollow(series.id) : follow(series, { season: plan.season, episode: plan.from, ahead: plan.ahead }))} className={`${secondary} hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field`}>
      <Icon className="size-5" aria-hidden />
      {saved ? dict.saved : dict.save}
    </button>
  );
}

export function SeenButton({ film, lang }: Props) {
  const dict = t(lang).list;
  // Film yang mau ditonton lagi bisa ditandai lagi, dengan tanggal yang baru.
  const seen = useWatchlist().some((e) => e.id === film.id && e.seen && !e.again);
  const Icon = seen ? EyeOff : Eye;
  return (
    <button type="button" onClick={() => (seen ? removeEntry(film.id) : saveEntry(film, true))} className={`${secondary} hover:bg-on-field hover:text-field`}>
      <Icon className="size-5" aria-hidden />
      {seen ? dict.unmarkSeen : dict.markSeen}
    </button>
  );
}

type TasteProps = { id: number; title: string; lang: Lang; onField?: boolean };

export function FilmTaste(props: TasteProps) {
  const entry = useWatchlist().find((e) => e.id === props.id);
  return entry?.seen ? <TasteButtons {...props} label={t(props.lang).list.rate} value={entry.taste} onRate={rate} /> : null;
}

export function SeriesTaste(props: TasteProps) {
  const entry = useFollowing().find((e) => e.id === props.id);
  return entry && hasStarted(entry) ? <TasteButtons {...props} label={t(props.lang).series.rate} value={entry.taste} onRate={rateSeries} /> : null;
}

/** Penilaian satu ketukan. Mengetuk pilihan yang sama membatalkannya. */
function TasteButtons({ id, title, lang, onField, label, value, onRate }: TasteProps & { label: string; value?: Taste; onRate: (id: number, taste?: Taste) => void }) {
  const dict = t(lang).list;
  const paint = onField
    ? "min-h-12 border-current hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field"
    : "min-h-11 border-line hover:border-ink aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent";
  return (
    <div role="group" aria-label={`${label} ${title}`}>
      {onField && <p aria-hidden className="mb-2 text-lg font-semibold">{label}</p>}
      <div className="flex flex-wrap gap-2">
        {TASTES.map((taste) => (
          <button key={taste} type="button" aria-pressed={value === taste} onClick={() => onRate(id, value === taste ? undefined : taste)} className={`border-2 px-3 font-semibold whitespace-nowrap ${paint}`}>
            {dict.tastes[taste]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Cap di atas poster untuk film yang sudah ditonton. */
export function SeenStamp({ id, lang, small }: { id: number; lang: Lang; small?: boolean }) {
  const seen = useWatchlist().some((e) => e.id === id && e.seen);
  if (!seen) return null;
  return (
    <span className={`board bg-[#ffc814] text-[#10142b] uppercase ${small ? "px-1.5 py-1 text-sm" : "absolute top-6 left-0 z-1 px-4 py-2.5 text-2xl"}`}>
      {t(lang).list.seen}
    </span>
  );
}
