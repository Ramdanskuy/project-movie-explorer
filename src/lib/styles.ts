const FIELDS = ["field-blue", "field-red", "field-green", "field-yellow"] as const;
export const field = (n: number) => FIELDS[n % FIELDS.length];

/** Judul panjang, atau yang memuat kata panjang, turun satu tingkat supaya muat di balihonya. */
export function titleSize(title: string) {
  const longestWord = Math.max(...title.split(/\s+/).map((word) => word.length));
  if (title.length <= 14 && longestWord <= 9) return "text-[4rem] sm:text-[6rem] xl:text-[8.5rem]";
  if (title.length <= 30 && longestWord <= 12) return "text-[3rem] sm:text-[4.5rem] xl:text-[6.5rem]";
  return "text-[2.5rem] sm:text-[3.5rem] xl:text-[4.5rem]";
}

export const primary =
  "inline-flex min-h-12 items-center gap-2 bg-accent px-5 font-bold text-on-accent hover:bg-ink hover:text-ground";
export const secondary = "inline-flex min-h-12 items-center gap-2 border-2 border-current px-4 font-semibold";
