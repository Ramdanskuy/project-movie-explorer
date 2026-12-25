"use client";

import { useEffect } from "react";
import { checkEpisodes } from "@/lib/new-episodes";

/** Memeriksa episode baru saat aplikasi dibuka atau kembali dilihat. */
export function EpisodeRunner() {
  useEffect(() => {
    const visit = () => {
      if (document.visibilityState === "visible") checkEpisodes();
    };
    visit();
    document.addEventListener("visibilitychange", visit);
    return () => document.removeEventListener("visibilitychange", visit);
  }, []);
  return null;
}
