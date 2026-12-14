import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
      <div className="max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 2l20 20" />
            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
            <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
            <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
            <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
            <path d="M5 13a10 10 0 0 1 5.24-2.76" />
            <line x1="12" x2="12.01" y1="20" y2="20" />
          </svg>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          You&apos;re Currently Offline
        </h1>
        <p className="text-sm text-slate-400">
          This page hasn&apos;t been cached for offline use yet. If you&apos;ve
          already opened the POS terminal while online, you can return to it
          below.
        </p>
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
          <Link
            href="/pos"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--color-primary,#2563eb)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
          >
            Open POS Terminal
          </Link>
        </div>
      </div>
    </main>
  );
}
