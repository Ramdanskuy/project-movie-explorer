import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";
import type { Kind } from "@/lib/query";
import type { FilmCard } from "@/lib/tmdb";
import { Poster } from "./poster";

export function FilmGrid({ films, lang, kind = "film" }: { films: FilmCard[]; lang: Lang; kind?: Kind }) {
  const dict = t(lang).film;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 sm:gap-x-6 lg:grid-cols-5">
      {films.map((film) => (
        <li key={film.id}>
          <Link href={`/${lang}/${kind}/${film.id}`} className="group block">
            <Poster src={film.poster} title={film.title} sizes="(min-width: 1024px) 19vw, (min-width: 640px) 24vw, 48vw" className="aspect-2/3 outline-accent group-hover:outline-4" />
            <span className="mt-3 block leading-snug font-semibold group-hover:underline">{film.title}</span>
            <span className="mt-0.5 block text-sm text-muted">
              {[film.year, film.rating ? `${dict.rating} ${film.rating.toFixed(1)}` : dict.unrated].filter(Boolean).join(" · ")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function GridSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="wait grid grid-cols-2 gap-x-4 gap-y-8 px-4 pt-10 sm:grid-cols-4 sm:gap-x-6 sm:px-8 lg:grid-cols-5">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="aspect-2/3 bg-line" />
      ))}
    </div>
  );
}
