import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { accountReady, LOGIN_COOKIE, LOGIN_SECONDS, startLogin } from "@/lib/account";
import { bad } from "@/lib/sync-http";
import { LOGIN_PATH } from "@/lib/sync-items";

export async function GET({ nextUrl }: NextRequest) {
  if (!accountReady()) return bad(404);
  const lang = nextUrl.searchParams.get("lang") === "en" ? "en" : "id";
  const { url, state, verifier } = startLogin(nextUrl.origin);
  // Lax, karena Google mengembalikan pengguna lewat tautan dari situsnya.
  (await cookies()).set(LOGIN_COOKIE, `${state}.${verifier}.${lang}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: LOGIN_SECONDS, path: LOGIN_PATH,
  });
  return NextResponse.redirect(url, 303);
}
