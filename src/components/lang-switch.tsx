"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LANGS, t, type Lang } from "@/lib/i18n";

export function LangSwitch({ lang }: { lang: Lang }) {
  const path = usePathname();
  const query = useSearchParams().toString();
  return (
    <div role="group" aria-label={t(lang).language} className="flex">
      {LANGS.map((code) => (
        <Link
          key={code}
          href={`/${code}${path.slice(3)}${query && `?${query}`}`}
          hrefLang={code}
          aria-current={code === lang ? "true" : undefined}
          className="grid h-11 w-9 sm:w-10 place-items-center text-sm font-semibold text-muted uppercase hover:text-ink aria-[current=true]:text-ink aria-[current=true]:underline"
        >
          {code}
        </Link>
      ))}
    </div>
  );
}
