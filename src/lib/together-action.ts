"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLang } from "./i18n";
import { readFilter, readSeriesFilter, toKind, writeFilter } from "./query";
import { callerIp } from "./redis";
import { createRoom, readIds, togetherReady } from "./room";

export type CreateState = "failed" | "limit" | null;

export async function createTogether(_: CreateState, form: FormData): Promise<CreateState> {
  const value = form.get("lang");
  const lang = isLang(value) ? value : "id";
  const ids = readIds(String(form.get("ids") ?? "").split("."));
  if (!togetherReady() || ids.length < 2) return "failed";
  const kind = toKind(form.get("kind"));
  const text = form.get("filter");
  const filter = typeof text === "string" ? writeFilter(kind === "series" ? readSeriesFilter(text) : readFilter(text)) : null;
  let code: string | null;
  try {
    code = await createRoom(kind, ids, filter, callerIp(await headers()));
  } catch (error) {
    console.error("Nonton bareng:", error instanceof Error ? error.message : error);
    return "failed";
  }
  if (!code) return "limit";
  redirect(`/${lang}/together/${code}`);
}
