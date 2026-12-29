import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { PRIVACY } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang()).legal.privacy };
}

export default async function Page() {
  const lang = await getLang();
  return <LegalPage lang={lang} title={t(lang).legal.privacy} doc={PRIVACY[lang]} />;
}
