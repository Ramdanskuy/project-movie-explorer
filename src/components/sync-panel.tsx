"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { formatClock } from "@/lib/clock";
import { t, type Lang } from "@/lib/i18n";
import { primary, secondary } from "@/lib/styles";
import { disconnect, joinWith, openCode, syncNow, useSync, type SyncError } from "@/lib/sync";

type Open = { code: string; until: number; devices: number };
const CHECK = 4000;

export function SyncPanel({ lang }: { lang: Lang }) {
  const dict = t(lang).sync;
  const state = useSync();
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState<"code" | "join" | "leave" | null>(null);
  const [error, setError] = useState<SyncError | null>(null);
  const [done, setDone] = useState("");
  const devices = state?.devices ?? 1;
  const joined = open !== null && devices > open.devices;

  // Selama kodenya tampil, tunggu perangkat lain masuk.
  useEffect(() => {
    if (!open || joined) return;
    const timer = setInterval(() => {
      if (Date.now() > open.until) setOpen(null);
      else if (document.visibilityState === "visible") syncNow();
    }, CHECK);
    return () => clearInterval(timer);
  }, [open, joined]);

  if (state === undefined) return null;

  async function run(kind: "code" | "join" | "leave", action: () => Promise<SyncError | null>, message = "") {
    setBusy(kind);
    setError(null);
    setDone("");
    const failure = await action();
    setBusy(null);
    setError(failure);
    if (!failure) setDone(message);
  }
  const showCode = () =>
    run("code", async () => {
      const result = await openCode();
      if (typeof result === "string") return result;
      setOpen({ code: result.code, until: Date.now() + result.seconds * 1000, devices });
      return null;
    });
  // Bukan `action`, karena React akan mengosongkan kolomnya walaupun kodenya salah ketik.
  const join = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("kode") ?? "");
    run("join", () => joinWith(code), dict.joined);
  };
  const leave = () => run("leave", async () => { setOpen(null); return disconnect(); }, dict.left);
  const wait = (kind: typeof busy) => (busy === kind ? "wait" : undefined);
  const last = state?.last ? new Date(state.last) : null;

  return (
    <section aria-labelledby="sinkron" className="mx-4 mt-16 border-t border-line pt-8 sm:mx-8">
      <h2 id="sinkron" className="board text-3xl uppercase">{dict.title}</h2>
      {open && !joined ? (
        <div className="mt-4">
          <p className="max-w-[60ch] text-lg">{dict.enter}</p>
          <p className="board mt-4 inline-block bg-white px-5 py-3 text-[2.75rem] tracking-wide text-[#10142b] uppercase sm:text-[4.25rem]" aria-label={[...open.code].join(" ")}>
            {open.code.slice(0, 4)} {open.code.slice(4)}
          </p>
          <p className="mt-3 text-muted">{dict.expires}</p>
          <button type="button" onClick={() => setOpen(null)} className={`${secondary} mt-5 hover:bg-ink hover:text-ground`}>{dict.close}</button>
        </div>
      ) : state ? (
        <div className="mt-4">
          <p className="text-lg font-semibold">{dict.devices(devices)}</p>
          <p className="mt-1 max-w-[60ch] text-muted">
            {state.failed ? dict.offline : last ? `${dict.last} ${formatClock(last.getHours() * 60 + last.getMinutes(), lang)}` : dict.first}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={showCode} disabled={busy !== null} className={devices > 1 ? `${secondary} hover:bg-ink hover:text-ground` : primary}><span className={wait("code")}>{dict.add}</span></button>
            <button type="button" onClick={leave} disabled={busy !== null} className={`${secondary} hover:bg-ink hover:text-ground`}><span className={wait("leave")}>{dict.leave}</span></button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-[60ch] text-lg">{dict.body}</p>
          <div className="mt-6 flex flex-col gap-8 md:flex-row md:gap-16">
            <div>
              <p className="mb-2 font-semibold">{dict.firstDevice}</p>
              <button type="button" onClick={showCode} disabled={busy !== null} className={primary}><span className={wait("code")}>{dict.create}</span></button>
            </div>
            <form onSubmit={join}>
              <label htmlFor="kode-sambung" className="mb-2 block font-semibold">{dict.haveCode}</label>
              <div className="flex gap-3">
                <input id="kode-sambung" name="kode" required minLength={8} maxLength={10} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="h-12 w-44 min-w-0 border-2 border-ink bg-transparent px-3 text-lg font-semibold tracking-wider uppercase" />
                <button type="submit" disabled={busy !== null} className={`${secondary} hover:bg-ink hover:text-ground`}><span className={wait("join")}>{dict.join}</span></button>
              </div>
            </form>
          </div>
          <p className="mt-6 max-w-[70ch] text-sm text-muted">{dict.privacy}</p>
        </>
      )}
      <p role="status" className="mt-4 font-semibold empty:hidden">{joined ? dict.joined : done}</p>
      {error && <p role="alert" className="mt-4 font-semibold">{dict.errors[error]}</p>}
    </section>
  );
}
