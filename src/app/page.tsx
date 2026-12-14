export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col px-6 py-10 sm:px-10">
      <header className="border-b border-border pb-6">
        <p className="text-xl font-semibold tracking-tight">Discfolio</p>
      </header>
      <section className="flex flex-1 flex-col justify-center py-16">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">
          Your music, in one place
        </p>
        <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">
          Make room for your collection.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
          Discfolio is a starting point for tracking your physical music
          collection and finding prices for LPs and CDs.
        </p>
        <p className="mt-8 text-sm text-muted">
          Collection tracking and price search are coming later.
        </p>
      </section>
      <footer className="border-t border-border pt-6 text-sm text-muted">
        {/* oxlint-disable-next-line nextjs/no-html-link-for-pages -- This is an API endpoint, not a page. */}
        <a className="hover:text-foreground" href="/api/health">
          Check application health
        </a>
      </footer>
    </main>
  );
}
