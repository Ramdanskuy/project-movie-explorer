"use client";

import Form from "next/form";
import { useFormStatus } from "react-dom";
import { primary } from "@/lib/styles";
import { t, type Lang } from "@/lib/i18n";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={`${primary} max-sm:justify-center`}><span className={pending ? "wait" : undefined}>{label}</span></button>;
}

export function AskForm({ lang, initial = "", children }: { lang: Lang; initial?: string; children?: React.ReactNode }) {
  const dict = t(lang).ask;
  return (
    <div className="border-b border-line bg-panel px-4 py-6 sm:px-8">
      <Form action={`/${lang}/ask`} prefetch={false}>
        <label htmlFor="maunya" className="mb-2 block font-semibold">{dict.label}</label>
        <div className="flex max-w-4xl flex-col gap-3 sm:flex-row">
          <input
            id="maunya"
            name="q"
            defaultValue={initial}
            required
            minLength={3}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="send"
            placeholder={dict.placeholder}
            aria-describedby="maunya-catatan"
            className="h-12 min-w-0 flex-1 border-2 border-ink bg-transparent px-3 text-lg placeholder:text-muted max-sm:flex-none"
          />
          <Submit label={dict.submit} />
        </div>
        <p id="maunya-catatan" className="mt-3 max-w-[70ch] text-sm text-muted">{dict.note}</p>
      </Form>
      {children}
    </div>
  );
}
