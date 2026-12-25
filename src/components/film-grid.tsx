import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";
import type { Kind } from "@/lib/query";
import type { FilmCard } from "@/lib/tmdb";
import { EndTime } from "./clock";
import { SeenStamp } from "./list-buttons";
import { Poster } from "./poster";

/** `kind` per judul dipakai bila film dan serial tampil bersama; `note` adalah baris keterangan tambahan. */
type GridFilm = FilmCard & { kind?: Kind; note?: string; runtime?: number | null };

export function FilmGrid({ films, lang, kind = "film", stamped }: { films: GridFilm[]; lang: Lang; kind?: Kind; stamped?: boolean }) {
  const dict = t(lang).film;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 sm:gap-x-6 lg:grid-cols-5">
      {films.map((film) => (
        <li key={(film.kind ?? kind) + film.id}>
          <Link href={`/${lang}/${film.kind ?? kind}/${film.id}`} className="group relative block">
            <Poster src={film.poster} title={film.title} sizes="(min-width: 1024px) 19vw, (min-width: 640px) 24vw, 48vw" className="aspect-2/3 outline-accent group-hover:outline-4" />
            {stamped && (film.kind ?? kind) === "film" && <span className="absolute top-3 left-0 z-1 flex"><SeenStamp id={film.id} lang={lang} small /></span>}
            <span className="mt-3 block leading-snug font-semibold group-hover:underline">{film.title}</span>
            <span className="mt-0.5 block text-sm text-muted">
              {[film.year, film.rating ? `${dict.rating} ${film.rating.toFixed(1)}` : dict.unrated].filter(Boolean).join(" · ")}
            </span>
            {film.runtime && <span className="flex flex-wrap gap-x-2 text-sm text-muted"><span>{film.runtime} {dict.minutes}</span> <EndTime runtime={film.runtime} lang={lang} /></span>}
            {film.note && <span className="mt-0.5 line-clamp-2 text-sm">{film.note}</span>}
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
