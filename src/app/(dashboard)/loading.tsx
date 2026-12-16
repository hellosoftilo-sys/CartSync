export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      {/* Header Skeleton */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="h-7 w-52 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-72 rounded bg-slate-200/80 dark:bg-slate-800/70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-9 w-32 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>

      {/* KPI Cards Skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-9 w-9 rounded-lg bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="mt-4 h-7 w-32 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-3 h-4 w-40 rounded bg-slate-100 dark:bg-slate-800/60" />
          </div>
        ))}
      </div>

      {/* Table / Chart Skeleton */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="h-9 w-64 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-9 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="h-4 w-1/4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-1/5 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-1/6 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
