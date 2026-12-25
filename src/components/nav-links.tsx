"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type Lang } from "@/lib/i18n";

export function NavLinksStatic({ lang, path }: { lang: Lang; path?: string }) {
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
      className="py-2.5 font-semibold whitespace-nowrap text-muted decoration-3 underline-offset-8 hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline"
    >
      {label}
    </Link>
  ));
}

export const NavLinks = ({ lang }: { lang: Lang }) => <NavLinksStatic lang={lang} path={usePathname()} />;
