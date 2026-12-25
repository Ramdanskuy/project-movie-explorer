"use client";

import { useParams } from "next/navigation";
import { Message } from "@/components/message";
import { primary } from "@/lib/styles";
import { isLang, t } from "@/lib/i18n";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const { lang } = useParams();
  const dict = t(isLang(lang) ? lang : "id").error;
  return (
    <Message title={dict.title} body={dict.body}>
      <button type="button" onClick={() => retry()} className={primary}>{dict.retry}</button>
    </Message>
  );
}
