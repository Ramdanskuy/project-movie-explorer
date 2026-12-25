import Link from "next/link";
import { Message } from "@/components/message";
import { primary } from "@/lib/styles";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export default async function NotFound() {
  const lang = await getLang();
  const dict = t(lang).notFound;
  return (
    <Message title={dict.title} body={dict.body}>
      <Link href={`/${lang}`} className={primary}>{dict.home}</Link>
    </Message>
  );
}
