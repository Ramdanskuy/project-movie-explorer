"use client";

import Form from "next/form";
import { Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { t, type Lang } from "@/lib/i18n";

const KEY = "movie-explorer:searches";

function recent(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function remember(query: string) {
  try {
    const rest = recent().filter((q) => q.toLowerCase() !== query.toLowerCase());
    localStorage.setItem(KEY, JSON.stringify([query, ...rest].slice(0, 5)));
  } catch {
    // Riwayat hanya pelengkap.
  }
}

export function SearchForm({ lang, initial = "" }: { lang: Lang; initial?: string }) {
  const dict = t(lang).search;
  const listId = useId();
  const [value, setValue] = useState(initial);
  const [options, setOptions] = useState<string[]>([]);
  const query = value.trim();

  useEffect(() => {
    if (query.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?lang=${lang}&q=${encodeURIComponent(query)}`, { signal: abort.signal });
        if (res.ok) setOptions(await res.json());
      } catch {
        // Dibatalkan oleh ketikan berikutnya, atau saran gagal dimuat.
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, lang]);

  return (
    <Form
      action={`/${lang}/explore`}
      role="search"
      className="flex border-2 border-ink bg-panel"
      onSubmit={(event) => (query ? remember(query) : event.preventDefault())}
    >
      <input
        type="search"
        name="q"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={() => query.length < 2 && setOptions(recent())}
        list={listId}
        maxLength={100}
        autoComplete="off"
        aria-label={dict.label}
        placeholder={dict.label}
        className="h-10 min-w-0 flex-1 bg-transparent px-3 text-ellipsis placeholder:text-muted focus-visible:outline-offset-4"
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <button type="submit" aria-label={dict.submit} className="grid w-11 place-items-center bg-ink text-ground hover:bg-accent hover:text-on-accent">
        <Search className="size-5" aria-hidden />
      </button>
    </Form>
  );
}
