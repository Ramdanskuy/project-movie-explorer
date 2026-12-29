import { t, type Lang } from "@/lib/i18n";
import { CONTACT, LEGAL_DATE, type LegalDoc } from "@/lib/legal";

export function LegalPage({ lang, title, doc }: { lang: Lang; title: string; doc: LegalDoc }) {
  const date = new Date(`${LEGAL_DATE}T00:00:00Z`).toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { dateStyle: "long", timeZone: "UTC" });
  return (
    <article className="px-4 pt-8 sm:px-8 sm:pt-12">
      <h1 className="board text-5xl uppercase sm:text-7xl">{title}</h1>
      <p className="mt-3 text-muted">{t(lang).legal.updated} <time dateTime={LEGAL_DATE}>{date}</time></p>
      <p className="mt-6 max-w-[65ch] text-lg">{doc.intro}</p>
      {doc.sections.map(({ title, body, list }) => (
        <section key={title} className="mt-12 max-w-[65ch]">
          <h2 className="board text-3xl uppercase">{title}</h2>
          {body?.map((text) => <p key={text} className="mt-3">{text}</p>)}
          {list && (
            <dl className="mt-4 border-t border-line">
              {list.map(([name, text]) => (
                <div key={name} className="border-b border-line py-3">
                  <dt className="font-semibold">{name}</dt>
                  <dd className="mt-1 text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
      <a href={CONTACT} className="mt-2 inline-flex min-h-11 items-center font-semibold underline">GitHub Issues</a>
    </article>
  );
}
