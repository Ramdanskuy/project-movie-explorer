import type { Metadata } from "next";
import { WatchlistView } from "@/components/watchlist-view";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { databaseReady } from "@/lib/redis";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).list.title };
}

export default async function Page() {
  return <WatchlistView lang={await getLang()} sync={databaseReady()} />;
}
