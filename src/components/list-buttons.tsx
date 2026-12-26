"use client";

import { Bookmark, BookmarkCheck, Eye, EyeOff } from "lucide-react";
import { t, type Lang } from "@/lib/i18n";
import { secondary } from "@/lib/styles";
import { follow, unfollow, useFollowing } from "@/lib/my-series";
import type { Pick, Plan } from "@/lib/tmdb";
import { TASTES } from "@/lib/sync-items";
import { rate, removeEntry, saveEntry, useWatchlist, type Entry } from "@/lib/watchlist";

type Props = { film: Omit<Entry, "seen">; lang: Lang };

export function SaveButton({ film, lang }: Props) {
  const dict = t(lang).list;
  const entry = useWatchlist().find((e) => e.id === film.id);
  const saved = entry !== undefined && !entry.seen && !entry.hidden;
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button type="button" aria-pressed={saved} onClick={() => (saved ? removeEntry(film.id) : saveEntry(film, false))} className={`${secondary} hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field`}>
      <Icon className="size-5" aria-hidden />
      {saved ? dict.saved : dict.save}
    </button>
  );
}

/** Menyimpan serial berarti mengikutinya mulai dari episode pertama. */
export function FollowButton({ series, plan, lang }: { series: Pick; plan: Plan; lang: Lang }) {
  const dict = t(lang).list;
  const saved = useFollowing().some((e) => e.id === series.id && !e.hidden);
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
  const seen = useWatchlist().some((e) => e.id === film.id && e.seen);
  const Icon = seen ? EyeOff : Eye;
  return (
    <button type="button" onClick={() => (seen ? removeEntry(film.id) : saveEntry(film, true))} className={`${secondary} hover:bg-on-field hover:text-field`}>
      <Icon className="size-5" aria-hidden />
      {seen ? dict.unmarkSeen : dict.markSeen}
    </button>
  );
}

/** Penilaian satu ketukan untuk film yang sudah ditonton. Mengetuk pilihan yang sama membatalkannya. */
export function TasteButtons({ id, title, lang, onField }: { id: number; title: string; lang: Lang; onField?: boolean }) {
  const dict = t(lang).list;
  const entry = useWatchlist().find((e) => e.id === id);
  if (!entry?.seen) return null;
  const paint = onField
    ? "min-h-12 border-current hover:bg-on-field hover:text-field aria-pressed:bg-on-field aria-pressed:text-field"
    : "min-h-11 border-line hover:border-ink aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent";
  return (
    <div role="group" aria-label={`${dict.rate} ${title}`}>
      {onField && <p aria-hidden className="mb-2 text-lg font-semibold">{dict.rate}</p>}
      <div className="flex flex-wrap gap-2">
        {TASTES.map((taste) => (
          <button key={taste} type="button" aria-pressed={entry.taste === taste} onClick={() => rate(id, entry.taste === taste ? undefined : taste)} className={`border-2 px-3 font-semibold whitespace-nowrap ${paint}`}>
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
