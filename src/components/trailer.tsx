"use client";

import { Play } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { primary } from "@/lib/styles";

export function Trailer({ videoKey, title, lang }: { videoKey: string; title: string; lang: Lang }) {
  const dict = t(lang).film;
  const [playing, setPlaying] = useState(false);
  // Halaman yang ditinggalkan hanya disembunyikan Next.js, jadi pemutarnya dibuang supaya tidak terus berbunyi di balik layar.
  useLayoutEffect(() => () => setPlaying(false), []);
  if (!playing)
    return (
      <>
        <button type="button" onClick={() => setPlaying(true)} className={primary}>
          <Play className="size-5" aria-hidden />
          {dict.trailer}
        </button>
        <p className="mt-3 text-sm text-muted">{dict.trailerNote}</p>
      </>
    );
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoKey)}?autoplay=1`}
      title={`${dict.trailerTitle}: ${title}`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      className="aspect-video w-full max-w-4xl bg-ink"
    />
  );
}
