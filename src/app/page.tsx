export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col px-6 py-10 sm:px-10">
      <header className="border-b border-zinc-800 pb-6">
        <p className="text-xl font-semibold tracking-tight">Discfolio</p>
      </header>
      <section className="flex flex-1 flex-col justify-center py-16">
        <p className="text-sm font-medium uppercase tracking-widest text-emerald-400">
          Your music, in one place
        </p>
        <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">
          Make room for your collection.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-400">
          Discfolio is a starting point for tracking your physical music
          collection and finding prices for LPs and CDs.
        </p>
        <p className="mt-8 text-sm text-zinc-500">
          Collection tracking and price search are coming later.
        </p>
      </section>
      <footer className="border-t border-zinc-800 pt-6 text-sm text-zinc-500">
        <a className="hover:text-zinc-200" href="/api/health">
          Check application health
        </a>
      </footer>
    </main>
  );
}
