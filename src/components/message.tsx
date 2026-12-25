export function Message({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="px-4 py-16 sm:px-8 sm:py-24">
      <h1 className="board max-w-[16ch] text-5xl uppercase sm:text-7xl">{title}</h1>
      <p className="mt-5 max-w-[60ch] text-lg text-muted">{body}</p>
      {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
    </section>
  );
}

