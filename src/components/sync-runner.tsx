"use client";

import { useEffect } from "react";
import { seriesStore } from "@/lib/my-series";
import { hasChanges, schedule, syncNow } from "@/lib/sync";
import { isLinked, readSync } from "@/lib/sync-state";
import { filmStore } from "@/lib/watchlist";

/** Kembali ke aplikasi memicu dua peristiwa sekaligus; cukup satu permintaan. */
const PAUSE = 3000;

/** Menyamakan daftar saat aplikasi dibuka atau kembali dilihat, setelah ada perubahan, dan sebelum ditinggalkan. */
export function SyncRunner() {
  useEffect(() => {
    const changed = () => hasChanges() && schedule();
    const visit = () => {
      if (!isLinked()) return;
      if (document.visibilityState === "hidden") {
        if (hasChanges()) syncNow(true);
      } else if (hasChanges() || Date.now() - (readSync()?.last ?? 0) > PAUSE) syncNow();
    };
    const online = () => isLinked() && syncNow();
    const stops = [filmStore.subscribe(changed), seriesStore.subscribe(changed)];
    document.addEventListener("visibilitychange", visit);
    window.addEventListener("focus", visit);
    window.addEventListener("online", online);
    visit();
    return () => {
      stops.forEach((stop) => stop());
      document.removeEventListener("visibilitychange", visit);
      window.removeEventListener("focus", visit);
      window.removeEventListener("online", online);
    };
  }, []);
  return null;
}
