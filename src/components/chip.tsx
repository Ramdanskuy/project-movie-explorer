"use client";

import Link, { useLinkStatus } from "next/link";

function Label({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "wait" : undefined}>{children}</span>;
}

/** Pilihan yang aktif diblok penuh; memakai tautan supaya setiap gabungan punya URL. */
export function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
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
