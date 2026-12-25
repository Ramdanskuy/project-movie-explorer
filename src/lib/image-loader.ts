"use client";

const POSTER_WIDTHS = [92, 154, 185, 342, 500, 780];

/** `src` adalah path TMDB, misalnya "/abc.jpg". */
export default function tmdbImage({ src, width }: { src: string; width: number }) {
  const size = POSTER_WIDTHS.find((w) => w >= width) ?? 780;
  return `https://image.tmdb.org/t/p/w${size}${src}`;
}
