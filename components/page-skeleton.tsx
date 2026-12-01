const outer =
  "mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6";

export function GridSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={outer}>
      <div className="h-8 w-64 animate-pulse rounded-md bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

const detailBars = ["w-3/4", "w-1/2", "w-2/3", "w-full", "w-1/3"];

export function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={outer}>
      <div className="h-32 w-full animate-pulse rounded-lg bg-muted" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="aspect-[4/3] animate-pulse rounded-lg bg-muted" />
        <div className="flex flex-col gap-3">
          {detailBars.map((w) => (
            <div key={w} className={`h-6 animate-pulse rounded-md bg-muted ${w}`} />
          ))}
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
