import type { Metadata } from "next";
import { Archivo, Passion_One } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { Suspense } from "react";
import { preconnect } from "react-dom";
import { EpisodeRunner } from "@/components/episode-runner";
import { LangSwitch } from "@/components/lang-switch";
import { NavLinks, NavLinksStatic } from "@/components/nav-links";
import { SearchForm } from "@/components/search-form";
import { SyncRunner } from "@/components/sync-runner";
import { ThemeToggle } from "@/components/theme-toggle";
import { askReady } from "@/lib/access";
import { LANGS, t } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import { databaseReady } from "@/lib/redis";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], variable: "--font-archivo" });
const passion = Passion_One({ subsets: ["latin", "latin-ext"], weight: ["400", "700"], variable: "--font-passion" });

/** Tautan cukup memuat kerangka halaman tujuannya. Alasan tidak memakai setelan global ada di next.config.ts. */
export const prefetch = "partial";

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: { default: `Movie Explorer: ${t(lang).tonight.title}`, template: "%s | Movie Explorer" },
    description: t(lang).description,
    manifest: `/${lang}/app.webmanifest`,
    appleWebApp: { title: "Movie Explorer" },
    // Bukti kepemilikan alamat di Google Search Console, syarat masuk dengan Google. Bukan rahasia, dan jangan dihapus.
    verification: { google: "XM9H8kOivjFSyQNThPRwumJa0yH9qcRxOwZWBizTS3k" },
  };
}

// Dijalankan sebelum halaman tampil supaya temanya tidak berkedip.
// theme-color mewarnai bilah status HP; nilainya sama dengan --ground di globals.css.
const themeScript = `try{var s=localStorage.getItem("movie-explorer:theme")}catch(e){}var d=s||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"),m=document.createElement("meta");document.documentElement.dataset.theme=d;m.name="theme-color";m.content=d==="dark"?"#10142b":"#eef2fb";document.head.append(m)`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const lang = await getLang();
  const dict = t(lang);
  preconnect("https://image.tmdb.org");

  return (
    <html lang={lang} className={`${archivo.variable} ${passion.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a href="#isi" className="sr-only z-10 bg-accent px-4 py-3 font-semibold text-on-accent focus:not-sr-only focus:absolute">
          {dict.skip}
        </a>
        <header className="flex flex-wrap items-center gap-x-2 lg:gap-x-6 xl:gap-x-8 px-4 py-2 sm:px-8 lg:h-16 lg:flex-nowrap lg:py-0">
          <Link href={`/${lang}`} className="board shrink-0 whitespace-nowrap py-2 text-2xl uppercase sm:text-[1.75rem]">
            Movie Explorer
          </Link>
          <nav aria-label={dict.nav.label} className="order-last flex w-full gap-4 max-[360px]:gap-2.5 max-[360px]:text-sm sm:gap-6 lg:order-none lg:w-auto">
            <Suspense fallback={<NavLinksStatic lang={lang} />}>
              <NavLinks lang={lang} />
            </Suspense>
            <Link href={`/${lang}/explore`} aria-label={dict.search.label} className="-mr-3 ml-auto grid size-11 shrink-0 place-items-center lg:hidden">
              <Search className="size-5" aria-hidden />
            </Link>
          </nav>
          <div className="-mr-3 ml-auto flex items-center gap-1 lg:mr-0">
            <div className="hidden w-56 lg:block xl:w-72">
              <SearchForm lang={lang} />
            </div>
            <Suspense fallback={<span className="w-20" />}>
              <LangSwitch lang={lang} />
            </Suspense>
            <ThemeToggle label={dict.theme} />
          </div>
        </header>
        <main id="isi" className="flex-1">
          {children}
        </main>
        <footer className="mt-20 border-t border-line px-4 py-8 text-sm text-muted sm:px-8">
          <p className="mb-6 max-w-[70ch] text-ink">{dict.description}</p>
          {/* Logo resmi: warna dan proporsinya tidak boleh diubah. */}
          <Image src="/tmdb.svg" alt="TMDB" width={123} height={16} unoptimized className="mb-4" />
          <p className="max-w-[70ch]">
            {dict.footer}{" "}
            <a href="https://www.themoviedb.org" className="font-semibold text-ink underline">
              themoviedb.org
            </a>
          </p>
          <nav aria-label={dict.legal.label} className="mt-2 flex flex-wrap gap-x-6 font-semibold text-ink">
            {askReady() && <Link href={`/${lang}/ask`} className="py-3 underline">{dict.ask.link}</Link>}
            <Link href={`/${lang}/privacy`} className="py-3 underline">{dict.legal.privacy}</Link>
            <Link href={`/${lang}/terms`} className="py-3 underline">{dict.legal.terms}</Link>
          </nav>
        </footer>
        <EpisodeRunner />
        {databaseReady() && <SyncRunner />}
      </body>
    </html>
  );
}
