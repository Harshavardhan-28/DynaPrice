import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16 text-slate-100">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/80 p-10 shadow-2xl">
        <p className="text-sm uppercase tracking-[0.2em] text-emerald-400">DynaPrice</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Dynamic Pricing Intelligence</h1>
        <p className="mt-4 text-slate-300">
          Analyze customer sentiment from uploaded reviews and generate data-backed pricing suggestions.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/dashboard"
            className="rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Open Dashboard
          </Link>
          <Link
            href="/agents"
            className="rounded-lg border border-cyan-400 px-5 py-3 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-400/10"
          >
            Open Agents UI
          </Link>
        </div>
      </div>
    </main>
  );
}
