"use client";

import { useSyncExternalStore } from "react";
import type { Lang } from "./i18n";

const STEP = 15;
let shift = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  const timer = setInterval(listener, 30_000);
  return () => {
    listeners.delete(listener);
    clearInterval(timer);
  };
}

/** Menit sejak tengah malam, dibulatkan ke atas per 5 menit, ditambah geseran pengguna. */
function getStart() {
  const now = new Date();
  return Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5 + shift;
}

/** null saat dirender di server, karena jam pengguna belum diketahui. */
export const useStart = () => useSyncExternalStore(subscribe, getStart, () => null);

export function moveStart(direction: 1 | -1) {
  // Film tidak bisa dimulai di masa lalu, dan lebih dari 12 jam bukan lagi "malam ini".
  shift = Math.min(Math.max(shift + direction * STEP, 0), 12 * 60);
  emit();
}

export const canStartEarlier = () => shift > 0;

export function formatClock(minutes: number, lang: Lang) {
  const total = minutes % 1440;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(total / 60))}${lang === "id" ? "." : ":"}${two(total % 60)}`;
}
