// Shown instantly while a dashboard route loads its data on the server,
// so navigation gives feedback instead of appearing frozen.
export default function DashboardLoading() {
  return (
    <main className="mx-auto max-w-5xl p-6 sm:p-10" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando…</span>
      <div className="h-4 w-20 animate-pulse rounded bg-surface-strong" />
      <div className="mt-4 h-8 w-56 animate-pulse rounded bg-surface-strong" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="space-y-3 rounded-xl border bg-background p-5">
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface-strong" />
            <div className="h-6 w-1/3 animate-pulse rounded bg-surface-strong" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface" />
          </div>
        ))}
      </div>
    </main>
  );
}
