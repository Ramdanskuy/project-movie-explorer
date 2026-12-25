import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { isLang, type Lang } from "./i18n";

export async function getLang(): Promise<Lang> {
  const value = await lang();
  if (!isLang(value)) notFound();
  return value;
}
