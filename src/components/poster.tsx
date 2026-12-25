import Image from "next/image";

/** Poster TMDB. Bila gambarnya tidak ada, judul film mengisi bidangnya. */
export function Poster({ src, title, sizes, eager, className = "" }: {
  src: string | null;
  title: string;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <span className={`relative block overflow-hidden bg-line ${className}`}>
      {src ? (
        <Image src={src} alt="" fill sizes={sizes} className="object-cover" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} />
      ) : (
        <span aria-hidden className="board absolute inset-0 grid place-items-center p-2 text-center text-lg text-ink uppercase">
          {title}
        </span>
      )}
    </span>
  );
}
