import type { Metadata } from "next";
import { WatchLog } from "@/components/watch-log";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).log.title };
}

export default async function Page() {
  return <WatchLog lang={await getLang()} />;
}
