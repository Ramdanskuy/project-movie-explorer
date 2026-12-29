"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Message } from "@/components/message";
import { primary } from "@/lib/styles";
import { isLang, t } from "@/lib/i18n";
import { sendError } from "@/lib/send-error";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const { lang } = useParams();
  useEffect(() => {
    // Galat dari server membawa `digest` dan sudah dicatat di sana.
    if (!(error instanceof Error && "digest" in error)) sendError(error);
  }, [error]);
  const dict = t(isLang(lang) ? lang : "id").error;
  return (
    <Message title={dict.title} body={dict.body}>
      <button type="button" onClick={() => retry()} className={primary}>{dict.retry}</button>
    </Message>
  );
}
