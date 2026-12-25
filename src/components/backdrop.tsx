/**
 * Banner film yang dicetak ke cat baliho. Induknya harus `relative` di dalam bidang `isolate bg-field`.
 * `hidden` memuat gambarnya lebih dulu tanpa menampilkannya.
 * Mode multiply hanya bisa menggelapkan cat; batas gelapnya diatur --print di globals.css.
 */
export function Backdrop({ src, hidden }: { src: string | null; hidden?: boolean }) {
  if (!src) return null;
  const url = (width: number) => `https://image.tmdb.org/t/p/w${width}${src}`;
  return (
    // Ukuran banner TMDB berbeda dari ukuran poster, jadi tidak lewat loader next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url(780)}
      srcSet={`${url(780)} 780w, ${url(1280)} 1280w`}
      sizes="(min-width: 768px) 70vw, 100vw"
      alt=""
      className={`pointer-events-none absolute inset-0 -z-10 size-full object-cover opacity-(--print) mix-blend-multiply grayscale ${hidden ? "invisible" : ""}`}
    />
  );
}
