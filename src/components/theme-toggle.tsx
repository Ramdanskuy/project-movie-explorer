"use client";

import { Moon, Sun } from "lucide-react";

function toggle() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--ground"));
  try {
    localStorage.setItem("movie-explorer:theme", theme);
  } catch {
    // Penyimpanan diblokir: tema tetap berganti untuk kunjungan ini.
  }
}

export function ThemeToggle({ label }: { label: string }) {
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className="grid size-11 place-items-center hover:text-accent">
      <Moon className="size-5 in-data-[theme=dark]:hidden" aria-hidden />
      <Sun className="hidden size-5 in-data-[theme=dark]:block" aria-hidden />
    </button>
  );
}
