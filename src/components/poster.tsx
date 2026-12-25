"use client";

import Image from "next/image";

/** Tanpa ini browser menggambar ikon gambar rusak di atas judul penggantinya. */
const display = (visibility: "hidden" | "") => (event: React.SyntheticEvent<HTMLImageElement>) => {
  event.currentTarget.style.visibility = visibility;
};

/** Poster TMDB. Bila gambarnya tidak ada, gagal, atau lama dimuat, judul film mengisi bidangnya. */
export function Poster({ src, title, sizes, eager, className = "" }: {
  src: string | null;
  title: string;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    <span className={`relative block overflow-hidden bg-line ${className}`}>
      {/* Letaknya di belakang gambar, dan baru muncul setelah sejenak supaya tidak berkedip saat gambarnya cepat. */}
      <span aria-hidden className={`board absolute inset-0 grid place-items-center p-2 text-center text-lg text-ink uppercase ${src ? "late" : ""}`}>
        {title}
      </span>
      {src && <Image src={src} alt="" fill sizes={sizes} className="object-cover" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} onError={display("hidden")} onLoad={display("")} />}
    </span>
  );
}
