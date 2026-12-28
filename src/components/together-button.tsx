"use client";

import { Users } from "lucide-react";
import { useActionState } from "react";
import { t, type Lang } from "@/lib/i18n";
import type { Kind } from "@/lib/query";
import { secondary } from "@/lib/styles";
import { createTogether } from "@/lib/together-action";

export function TogetherButton({ kind, ids, lang, filter }: { kind: Kind; ids: number[]; lang: Lang; filter?: string }) {
  const dict = t(lang).together;
  const [state, action, pending] = useActionState(createTogether, null);
  return (
    <form action={action}>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="ids" value={ids.join(".")} />
      {filter !== undefined && <input type="hidden" name="filter" value={filter} />}
      <button type="submit" disabled={pending} className={`${secondary} hover:bg-ink hover:text-ground`}>
        <Users className="size-5" aria-hidden />
        <span className={pending ? "wait" : undefined}>{dict.invite}</span>
      </button>
      {state && <p role="alert" className="mt-2 font-semibold">{dict[state]}</p>}
    </form>
  );
}
