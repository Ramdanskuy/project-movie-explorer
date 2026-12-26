"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLang } from "./i18n";
import { readFilter, writeFilter } from "./query";
import { callerIp } from "./redis";
import { createRoom, readIds, togetherReady } from "./room";

export type CreateState = "failed" | "limit" | null;

export async function createTogether(_: CreateState, form: FormData): Promise<CreateState> {
  const value = form.get("lang");
  const lang = isLang(value) ? value : "id";
  const ids = readIds(String(form.get("ids") ?? "").split("."));
  if (!togetherReady() || ids.length < 2) return "failed";
  const filter = form.get("filter");
  let code: string | null;
  try {
    code = await createRoom(ids, typeof filter === "string" ? writeFilter(readFilter(filter)) : null, callerIp(await headers()));
  } catch (error) {
    console.error("Nonton bareng:", error instanceof Error ? error.message : error);
    return "failed";
  }
  if (!code) return "limit";
  redirect(`/${lang}/together/${code}`);
}
