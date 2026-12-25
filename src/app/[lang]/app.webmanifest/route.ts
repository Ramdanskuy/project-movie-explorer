import type { MetadataRoute } from "next";
import { isLang, t } from "@/lib/i18n";

/** Satu manifes per bahasa, supaya aplikasi yang dipasang terbuka di bahasa yang sama. */
export async function GET(_: Request, { params }: RouteContext<"/[lang]/app.webmanifest">) {
  const { lang } = await params;
  if (!isLang(lang)) return new Response(null, { status: 404 });
  const dict = t(lang);

  const manifest: MetadataRoute.Manifest = {
    id: "/", // Sama untuk kedua bahasa supaya tidak terpasang dua kali.
    name: "Movie Explorer",
    short_name: "Movie Explorer",
    description: dict.description,
    lang,
    start_url: `/${lang}`,
    scope: "/",
    display: "standalone",
    background_color: "#1746d1",
    theme_color: "#1746d1",
    categories: ["entertainment"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: dict.explore.title, url: `/${lang}/explore` },
      { name: dict.list.title, url: `/${lang}/watchlist` },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
