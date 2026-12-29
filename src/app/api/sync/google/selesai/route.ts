import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { accountReady, finishLogin, LOGIN_COOKIE } from "@/lib/account";
import { callerIp } from "@/lib/redis";
import { bad } from "@/lib/sync-http";
import { LOGIN_PATH } from "@/lib/sync-items";
import { allowed, joinAccount, leaveGroup, readMember, writeMember } from "@/lib/sync-server";

/** Google mengembalikan pengguna ke sini. Hasilnya dibaca panel sinkron di halaman watchlist. */
export async function GET({ nextUrl, headers }: NextRequest) {
  if (!accountReady()) return bad(404);
  const jar = await cookies();
  const [state, verifier, lang] = (jar.get(LOGIN_COOKIE)?.value ?? "").split(".");
  jar.delete({ name: LOGIN_COOKIE, path: LOGIN_PATH });
  const back = (result: "ok" | "batal" | "batas" | "gagal") => NextResponse.redirect(new URL(`/${lang === "en" ? "en" : "id"}/watchlist?masuk=${result}`, nextUrl.origin), 303);

  const query = nextUrl.searchParams;
  const code = query.get("code");
  if (!state || query.get("state") !== state) return back("gagal");
  if (query.get("error") === "access_denied") return back("batal");
  if (!code) return back("gagal");
  try {
    // Longgar, karena satu Wi-Fi kampus bisa berbagi satu alamat IP.
    if (!(await allowed("masuk", callerIp(headers), 100, 600))) return back("batas");
    const member = await joinAccount(await finishLogin(nextUrl.origin, code, verifier));
    const before = await readMember();
    await writeMember(member);
    if (before) await leaveGroup(before).catch(() => {}); // Sambungan lama; tidak boleh menggagalkan yang baru.
    return back("ok");
  } catch (error) {
    console.error("Masuk:", error instanceof Error ? error.message : error);
    return back("gagal");
  }
}
