"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { GoogleButton } from "@/components/google-button";
import { formatClock } from "@/lib/clock";
import { t, type Lang } from "@/lib/i18n";
import { primary, secondary } from "@/lib/styles";
import { disconnect, enterAccount, joinWith, leaveAndClear, openCode, syncNow, useSync, type SyncError } from "@/lib/sync";

type Open = { code: string; until: number; devices: number };
type Task = "code" | "join" | "leave" | "enter";
const CHECK = 4000;

/** `google` berarti masuk dengan akun Google sudah disiapkan di server. */
export function SyncPanel({ lang, google }: { lang: Lang; google: boolean }) {
  const dict = t(lang).sync;
  const { google: words, errors } = dict;
  const state = useSync();
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState<Task | null>(null);
  /** Pertanyaan yang sedang dijawab: daftar milik akun lain, atau nasib daftar saat keluar. */
  const [ask, setAsk] = useState<"other" | "leave" | null>(null);
  const section = useRef<HTMLElement>(null);
  const [error, setError] = useState<string | null>(null);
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

  // Kembali dari Google. Penandanya langsung dibuang dari alamat, supaya memuat ulang halaman tidak mengulanginya.
  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get("masuk");
    if (!result) return;
    url.searchParams.delete("masuk");
    history.replaceState(history.state, "", url);
    (async () => {
      const outcome = result === "ok" ? await enterAccount() : null;
      if (outcome === "ask") setAsk("other");
      else if (result === "ok" && !outcome) setDone(words.merged);
      else if (result === "batal") setDone(words.cancelled);
      else setError(result === "batas" ? errors.limit : words.failed);
      section.current?.scrollIntoView({ block: "center" });
    })();
  }, [words, errors]);

  if (state === undefined) return null;

  async function run(kind: Task, action: () => Promise<SyncError | null>, message = "") {
    setBusy(kind);
    setError(null);
    setDone("");
    const failure = await action();
    setBusy(null);
    setError(failure && dict.errors[failure]);
    if (failure) return;
    setAsk(null);
    setDone(message);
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
  const leave = () => run("leave", async () => { setOpen(null); return disconnect(); }, state?.account ? words.left : dict.left);
  const cancel = () => run("leave", disconnect, words.cancelled);
  const clear = () => run("leave", leaveAndClear, words.cleared);
  const enter = (choice: "merge" | "replace") =>
    run("enter", async () => { const outcome = await enterAccount(choice); return outcome === "ask" ? "failed" : outcome; }, choice === "merge" ? words.merged : words.replaced);
  const wait = (kind: typeof busy) => (busy === kind ? "wait" : undefined);
  const last = state?.last ? new Date(state.last) : null;
  const button = (label: string, onClick: () => void, kind: Task, main = false) => (
    <button type="button" onClick={onClick} disabled={busy !== null} className={main ? primary : `${secondary} hover:bg-ink hover:text-ground`}><span className={wait(kind)}>{label}</span></button>
  );

  return (
    <section ref={section} aria-labelledby="sinkron" className="mx-4 mt-16 border-t border-line pt-8 sm:mx-8">
      <h2 id="sinkron" className="board text-3xl uppercase">{dict.title}</h2>
      {ask ? (
        <div className="mt-4">
          <p className="max-w-[60ch] text-lg">{ask === "other" ? words.other : words.leaveBody}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {ask === "other" ? (
              <>
                {button(words.replace, () => enter("replace"), "enter", true)}
                {button(words.merge, () => enter("merge"), "enter")}
                {button(words.cancel, cancel, "leave")}
              </>
            ) : (
              <>
                {button(words.keep, leave, "leave", true)}
                {button(words.clear, clear, "leave")}
                {button(words.stay, () => setAsk(null), "leave")}
              </>
            )}
          </div>
        </div>
      ) : open && !joined ? (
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
          <p className="text-lg font-semibold">{state.account ? words.signedIn(devices) : dict.devices(devices)}</p>
          <p className="mt-1 max-w-[60ch] text-muted">
            {state.failed ? dict.offline : last ? `${dict.last} ${formatClock(last.getHours() * 60 + last.getMinutes(), lang)}` : dict.first}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {button(dict.add, showCode, "code", devices < 2 && !state.account)}
            {state.account ? button(words.leave, () => { setDone(""); setAsk("leave"); }, "leave") : button(dict.leave, leave, "leave")}
          </div>
          {google && !state.account && (
            <div className="mt-8">
              <p className="mb-3 max-w-[60ch]">{words.upgrade}</p>
              <GoogleButton label={words.button} lang={lang} />
            </div>
          )}
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-[60ch] text-lg">{google ? words.body : dict.body}</p>
          {google && (
            <div className="mt-6">
              <GoogleButton label={words.button} lang={lang} />
              <p className="mt-3 max-w-[60ch] text-sm text-muted">{words.note}</p>
              <p className="mt-8 max-w-[60ch] text-lg">{words.orCode}</p>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-8 md:flex-row md:gap-16">
            <div>
              <p className="mb-2 font-semibold">{dict.firstDevice}</p>
              {button(dict.create, showCode, "code", !google)}
            </div>
            <form onSubmit={join}>
              <label htmlFor="kode-sambung" className="mb-2 block font-semibold">{dict.haveCode}</label>
              <div className="flex gap-3">
                <input id="kode-sambung" name="kode" required minLength={8} maxLength={10} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="h-12 w-44 min-w-0 border-2 border-ink bg-transparent px-3 text-lg font-semibold tracking-wider uppercase" />
                <button type="submit" disabled={busy !== null} className={`${secondary} hover:bg-ink hover:text-ground`}><span className={wait("join")}>{dict.join}</span></button>
              </div>
            </form>
          </div>
          <p className="mt-6 max-w-[70ch] text-sm text-muted">{google ? words.privacy : dict.privacy}</p>
        </>
      )}
      <p role="status" className="mt-4 font-semibold empty:hidden">{joined ? dict.joined : done}</p>
      {error && <p role="alert" className="mt-4 font-semibold">{error}</p>}
    </section>
  );
}
