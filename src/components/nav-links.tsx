"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type Lang } from "@/lib/i18n";
import { useFollowing } from "@/lib/my-series";

export function NavLinksStatic({ lang, path, news }: { lang: Lang; path?: string; news?: boolean }) {
  const { nav } = t(lang);
  const items = [
    [`/${lang}`, nav.tonight],
    [`/${lang}/series`, nav.series],
    [`/${lang}/explore`, nav.explore],
    [`/${lang}/watchlist`, nav.watchlist],
  ];
  return items.map(([href, label]) => (
    <Link
      key={href}
      href={href}
      aria-current={path === href ? "page" : undefined}
      className="relative py-2.5 font-semibold whitespace-nowrap text-muted decoration-3 underline-offset-8 hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline"
    >
      {label}
      {news && href.endsWith("/series") && (
        <>
          <span aria-hidden className="absolute top-1.5 -right-2 size-2 bg-accent" />
          <span className="sr-only">, {nav.news}</span>
        </>
      )}
    </Link>
  ));
}

export function NavLinks({ lang }: { lang: Lang }) {
  const news = useFollowing().some((e) => e.news === "baru" && !e.hidden);
  return <NavLinksStatic lang={lang} path={usePathname()} news={news} />;
}
