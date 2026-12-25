import { NextResponse, type NextRequest } from "next/server";
import { isLang } from "@/lib/i18n";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isLang(pathname.split("/")[1])) return;

  const preferred = request.headers.get("accept-language")?.slice(0, 2).toLowerCase();
  const lang = preferred === "en" ? "en" : "id";
  const url = request.nextUrl.clone();
  url.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
