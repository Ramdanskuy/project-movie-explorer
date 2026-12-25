"use client";

import Link, { useLinkStatus } from "next/link";
import { writeIds } from "@/lib/cookies";

function Label({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "wait" : undefined}>{children}</span>;
}

/**
 * Pilihan yang aktif diblok penuh; memakai tautan supaya setiap gabungan punya URL.
 * `remember` berisi cookie dan nilainya, untuk pilihan yang diingat sampai kunjungan berikutnya.
 */
export function Chip({ href, active, remember, children }: { href: string; active: boolean; remember?: [cookie: string, ids: string[]]; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={remember && (() => writeIds(...remember))}
      aria-current={active ? "true" : undefined}
      className="inline-flex min-h-11 items-center border-2 border-line px-3.5 font-semibold whitespace-nowrap hover:border-ink aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-on-accent"
    >
      <Label>{children}</Label>
    </Link>
  );
}

export function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <p aria-hidden className="mb-2 font-semibold">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
